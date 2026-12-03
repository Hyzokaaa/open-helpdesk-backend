import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { EmailTemplate } from '../../../domain/entities/email-template';
import { WorkspaceEmailSettings } from '../../../domain/entities/workspace-email-settings';
import { EmailTemplateKind } from '../../../domain/email-template-kind';
import { EmailTemplateRepository, WorkspaceEmailSettingsRepository } from '../../../domain/repositories/email-template.repository';
import { EmailTemplateModel } from '../models/email-template.model';
import { WorkspaceEmailSettingsModel } from '../models/workspace-email-settings.model';

const toEntity = (m: EmailTemplateModel) => new EmailTemplate({
  id: m.id,
  workspaceId: m.workspaceId,
  mailboxId: m.mailboxId,
  kind: m.kind as EmailTemplateKind,
  lang: m.lang,
  subject: m.subject,
  headline: m.headline,
  body: m.body,
  before: m.before,
  after: m.after,
  updatedById: m.updatedById,
  updatedAt: m.updatedAt,
});

@Injectable()
export class TypeOrmEmailTemplateRepository implements EmailTemplateRepository {
  constructor(@InjectRepository(EmailTemplateModel) private readonly repository: Repository<EmailTemplateModel>) {}

  async findByWorkspace(workspaceId: string): Promise<EmailTemplate[]> {
    return (await this.repository.find({ where: { workspaceId }, order: { kind: 'ASC', lang: 'ASC' } })).map(toEntity);
  }

  async findFor(workspaceId: string, mailboxId: string | null, kind: EmailTemplateKind): Promise<EmailTemplate[]> {
    const rows = await this.repository.find({ where: { workspaceId, kind, mailboxId: mailboxId ?? IsNull() } });
    return rows.map(toEntity);
  }

  async save(template: EmailTemplate): Promise<void> {
    await this.repository.save({
      id: template.getId(),
      workspaceId: template.workspaceId,
      mailboxId: template.mailboxId,
      kind: template.kind,
      lang: template.lang,
      subject: template.subject,
      headline: template.headline,
      body: template.body,
      before: template.before,
      after: template.after,
      updatedById: template.updatedById,
    });
  }

  async delete(ids: string[]): Promise<void> {
    if (ids.length > 0) await this.repository.delete({ id: In(ids) });
  }
}

@Injectable()
export class TypeOrmWorkspaceEmailSettingsRepository implements WorkspaceEmailSettingsRepository {
  constructor(@InjectRepository(WorkspaceEmailSettingsModel) private readonly repository: Repository<WorkspaceEmailSettingsModel>) {}

  async find(workspaceId: string): Promise<WorkspaceEmailSettings | null> {
    const m = await this.repository.findOneBy({ workspaceId });
    return m ? new WorkspaceEmailSettings({ workspaceId: m.workspaceId, phone: m.phone, website: m.website, hours: m.hours, mailboxesWithOwnTemplates: m.mailboxesWithOwnTemplates }) : null;
  }

  async save(settings: WorkspaceEmailSettings): Promise<void> {
    await this.repository.save({
      workspaceId: settings.workspaceId,
      phone: settings.phone,
      website: settings.website,
      hours: settings.hours,
      mailboxesWithOwnTemplates: settings.mailboxesWithOwnTemplates,
    });
  }
}
