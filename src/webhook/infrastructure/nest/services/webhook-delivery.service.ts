import { Injectable, Logger } from '@nestjs/common';
import { TypeOrmWorkspaceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { WorkspaceFeature } from '../../../../workspace/domain/workspace-features';
import { WorkspaceFeatureAccess } from '../../../../workspace/infrastructure/nest/services/workspace-feature-access';
import { OnEvent } from '@nestjs/event-emitter';
import { createHmac } from 'crypto';
import { TypeOrmWebhookRepository } from '../../typeorm/repositories/typeorm-webhook.repository';
import { webhookUrlHost } from '../../../domain/webhook-url-host';
import { privateNetworkUrlsAllowed } from '../../../../shared/infrastructure/private-network';
import { publicHttpRequest } from '../../../../shared/infrastructure/public-http-request';
import { TypeOrmWorkspaceTicketStatusRepository } from '../../../../ticket-status/infrastructure/typeorm/repositories/typeorm-workspace-ticket-status.repository';
import { publicStatusName } from '../../../../ticket-status/domain/ticket-status-public-name';

interface BaseEvent {
  workspaceId: string;
  [key: string]: unknown;
}

/** A change between two workspace statuses: behaviours and ids. */
interface StatusMove {
  oldStatus: string;
  newStatus: string;
  oldStatusId?: string;
  newStatusId?: string;
}

@Injectable()
export class WebhookDeliveryService {
  private readonly logger = new Logger(WebhookDeliveryService.name);

  /** The request used when the installation keeps webhooks off its private network. */
  private readonly publicRequest = publicHttpRequest;

  constructor(
    private readonly webhookRepository: TypeOrmWebhookRepository,
    private readonly ticketStatusRepository: TypeOrmWorkspaceTicketStatusRepository,
    private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    private readonly features: WorkspaceFeatureAccess,
  ) {}

  @OnEvent('ticket.created')
  async onTicketCreated(event: BaseEvent & { assignedByDepartment?: true; departmentSkipped?: unknown; toldByRule?: unknown; oldMail?: true }): Promise<void> {
    const { assignedByDepartment: _assignedByDepartment, departmentSkipped: _departmentSkipped, toldByRule: _toldByRule, oldMail: _oldMail, ...data } = event;
    await this.deliver('ticket.created', data);
  }

  @OnEvent('ticket.statusChanged')
  async onTicketStatusChanged(event: BaseEvent & StatusMove & { quiet?: boolean; assigneeChange?: unknown; formerStatusName?: string }): Promise<void> {
    // quiet and assigneeChange only steer our own notifications; they are not part of the webhook payload
    const { quiet: _quiet, assigneeChange: _assigneeChange, formerStatusName, ...data } = event;
    const names = await this.statusNames(event);
    // The status it left was deleted along the change: its name came with the event
    if (formerStatusName) names.oldStatusName = formerStatusName;
    await this.deliver('ticket.statusChanged', { ...data, ...names });
  }

  @OnEvent('ticket.reopened')
  async onTicketReopened(event: BaseEvent & StatusMove): Promise<void> {
    await this.deliver('ticket.reopened', { ...event, ...(await this.statusNames(event)) });
  }

  /** The names of the statuses a ticket moved between, as the API gives them (never translated). */
  private async statusNames(event: StatusMove): Promise<{ oldStatusName: string; newStatusName: string }> {
    const name = async (id: string | undefined, behaviour: string) => {
      const status = id ? await this.ticketStatusRepository.findById(id) : null;
      return publicStatusName(status ?? { name: null, behaviour });
    };
    return { oldStatusName: await name(event.oldStatusId, event.oldStatus), newStatusName: await name(event.newStatusId, event.newStatus) };
  }

  @OnEvent('ticket.assigned')
  async onTicketAssigned(event: BaseEvent & { statusChange?: unknown; followsStatusChange?: boolean; fromTransfer?: boolean; fromTeamDeletion?: boolean }): Promise<void> {
    // These only steer our own notifications; they are not part of the webhook payload
    const { statusChange: _statusChange, followsStatusChange: _follows, fromTransfer: _fromTransfer, fromTeamDeletion: _fromTeamDeletion, ...data } = event;
    await this.deliver('ticket.assigned', data);
  }

  @OnEvent('ticket.updated')
  async onTicketUpdated(event: BaseEvent): Promise<void> {
    await this.deliver('ticket.updated', event);
  }

  @OnEvent('ticket.deleted')
  async onTicketDeleted(event: BaseEvent): Promise<void> {
    await this.deliver('ticket.deleted', event);
  }

  @OnEvent('comment.created')
  async onCommentCreated(event: BaseEvent & { internal?: boolean }): Promise<void> {
    // An internal note never leaves for an integration: one mirroring comments to customers would publish it
    if (event.internal) return;
    await this.deliver('comment.created', event);
  }

  private async deliver(eventType: string, data: BaseEvent): Promise<void> {
    try {
      // A deleted or suspended workspace sends nothing out, its webhooks included
      if (!(await this.workspaceRepository.findById(data.workspaceId))) return;
      const webhooks = await this.webhookRepository.findActiveByWorkspaceAndEvent(
        data.workspaceId,
        eventType,
      );
      // Without webhooks nothing goes out, and nothing waits to go out later
      if (webhooks.length === 0 || !(await this.features.isAvailable(data.workspaceId, WorkspaceFeature.WEBHOOKS))) return;

      for (const webhook of webhooks) {
        if (webhook.secretUnreadable) {
          this.logger.warn(`Webhook ${webhook.getId()} skipped: its signing secret can no longer be read (the encryption key changed); create it again`);
          continue;
        }
        this.sendWebhook(webhook.url, webhook.secret, eventType, data).catch((err) => {
          // Only the host: some URLs carry their secret in the path (Slack, Discord)
          this.logger.warn(`Webhook delivery failed for ${webhook.getId()} to ${webhookUrlHost(webhook.url)}: ${err.message}`);
        });
      }
    } catch (err) {
      this.logger.error(`Failed to process webhooks for event ${eventType}`, (err as Error).stack);
    }
  }

  private async sendWebhook(
    url: string,
    secret: string,
    eventType: string,
    data: unknown,
  ): Promise<void> {
    const body = JSON.stringify({ event: eventType, data, timestamp: new Date().toISOString() });
    const signature = createHmac('sha256', secret).update(body).digest('hex');

    const headers = {
      'Content-Type': 'application/json',
      'X-Webhook-Signature': signature,
      'X-Webhook-Event': eventType,
    };

    // Hosted: the address is checked when connecting, so a name cannot point inside after it was
    // saved, and redirects are not followed, since one could lead into the private network
    if (!privateNetworkUrlsAllowed()) {
      const response = await this.publicRequest(url, { method: 'POST', headers, body, timeoutMs: 10000, maxBytes: 64 * 1024 });
      if (response.status >= 300 && response.status < 400) {
        this.logger.warn(`Webhook to ${webhookUrlHost(url)} answered with a redirect, which is not followed`);
      } else if (response.status < 200 || response.status >= 300) {
        this.logger.warn(`Webhook to ${webhookUrlHost(url)} returned status ${response.status}`);
      }
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body,
        signal: controller.signal,
      });

      if (!response.ok) {
        this.logger.warn(`Webhook to ${webhookUrlHost(url)} returned status ${response.status}`);
      }
    } finally {
      clearTimeout(timeout);
    }
  }
}
