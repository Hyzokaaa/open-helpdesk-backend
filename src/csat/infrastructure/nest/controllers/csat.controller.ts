import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { Public } from '../../../../shared/nest/decorators/public.decorator';
import { CsatRating } from '../../../domain/enums/csat-rating.enum';
import { CsatResponse } from '../../../domain/entities/csat-response';
import { TypeOrmCsatResponseRepository } from '../../typeorm/repositories/typeorm-csat-response.repository';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';
import { DataSource } from 'typeorm';
import { WorkspaceWriteGateResolver } from '../../../../workspace/infrastructure/nest/services/workspace-write-gate.resolver';
import { WorkspaceWriteRefusedError } from '../../../../workspace/domain/workspace-write-gate';
import { CsatPageContext, csatConfirmPage, csatNotFoundPage, csatThanksPage } from '../csat-pages';

const VALID_RATINGS = Object.values(CsatRating);

function isRating(value: unknown): value is CsatRating {
  return typeof value === 'string' && VALID_RATINGS.includes(value as CsatRating);
}

@Controller('csat')
export class CsatController {
  constructor(
    @Inject() private readonly csatRepository: TypeOrmCsatResponseRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    private readonly dataSource: DataSource,
    @Inject() private readonly writeGate: WorkspaceWriteGateResolver,
  ) {}

  /**
   * The link in the survey email. It only shows the choice with a button to send it: mail filters
   * open every link of an email to scan it, and saving here would rate on the customer's behalf.
   */
  @Public()
  @Get(':token/:rating')
  async show(
    @Param('token') token: string,
    @Param('rating') rating: string,
    @Res() res: Response,
  ) {
    const survey = await this.liveSurvey(token);
    if (!survey) return this.notFound(res);
    const context = await this.pageContext(survey);
    if (survey.rating) return this.html(res, csatThanksPage(context, true));
    return this.html(res, csatConfirmPage(context, isRating(rating) ? rating : CsatRating.GOOD));
  }

  /** The button of that page; the first rating sent is the one kept. */
  @Public()
  @Post(':token/:rating')
  @HttpCode(200)
  async submit(
    @Param('token') token: string,
    @Body() body: { rating?: unknown } | undefined,
    @Res() res: Response,
  ) {
    const survey = await this.liveSurvey(token);
    if (!survey) return this.notFound(res);
    const context = await this.pageContext(survey);
    if (survey.rating) return this.html(res, csatThanksPage(context, true));

    const rating = body?.rating;
    if (!isRating(rating)) return this.html(res.status(400), csatConfirmPage(context, CsatRating.GOOD));

    // The installation may hold the workspace's data still (e.g. read-only): the answer is not kept,
    // and the page says the survey is not available rather than thanking for nothing
    try {
      await this.writeGate.ensureWritable().execute(survey.workspaceId);
    } catch (error) {
      if (error instanceof WorkspaceWriteRefusedError) return this.html(res.status(403), csatNotFoundPage(context.lang));
      throw error;
    }

    survey.rating = rating;
    survey.respondedAt = new Date();
    await this.csatRepository.update(survey);

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.CSAT_RATING_SUBMITTED,
      entityType: 'csat',
      entityId: survey.getId(),
      userId: null,
      // In the workspace's own log, tied to the ticket; the survey token is a credential and is not kept
      workspaceId: survey.workspaceId,
      metadata: { rating, ticketId: survey.ticketId },
      category: AuditCategory.TICKET,
      level: AuditLevel.INFO,
      source: 'portal',
    });

    return this.html(res, csatThanksPage(context, false));
  }

  /** A survey of a deleted workspace is gone with it; one of a suspended workspace is off with it. */
  private async liveSurvey(token: string): Promise<CsatResponse | null> {
    const survey = await this.csatRepository.findByToken(token);
    if (!survey) return null;
    const rows = await this.dataSource.query(`SELECT 1 FROM workspaces WHERE id = $1 AND "deletedAt" IS NULL AND "suspendedAt" IS NULL`, [survey.workspaceId]);
    return rows.length > 0 ? survey : null;
  }

  /** The pages speak the language the survey email was written in: the requester's. */
  private async pageContext(survey: CsatResponse): Promise<CsatPageContext> {
    const rows: { language: string | null; workspaceName: string | null; ticketName: string | null }[] = await this.dataSource.query(
      `SELECT u.language AS "language", w.name AS "workspaceName", t.name AS "ticketName"
         FROM tickets t
         JOIN workspaces w ON w.id = t."workspaceId"
         LEFT JOIN users u ON u.id = t."reporterId"
        WHERE t.id = $1`,
      [survey.ticketId],
    );
    const row = rows[0];
    return { lang: row?.language || 'en', workspaceName: row?.workspaceName ?? null, ticketName: row?.ticketName ?? null };
  }

  private notFound(res: Response) {
    return this.html(res.status(404), csatNotFoundPage('en'));
  }

  private html(res: Response, body: string) {
    return res.type('html').send(body);
  }
}
