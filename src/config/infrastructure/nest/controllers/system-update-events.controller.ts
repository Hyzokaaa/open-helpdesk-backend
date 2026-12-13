import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { Body, Controller, Headers, HttpCode, Inject, Post, Req, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Request } from 'express';
import { Public } from '../../../../shared/nest/decorators/public.decorator';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { NoticeService } from '../../../../notification/infrastructure/nest/services/notice.service';
import { AnnounceUpdate, UPDATE_FAILURES, UpdateEvent, UpdateFailure } from '../../../domain/services/update-announce';
import { isUpdateNoticeToken } from '../../../domain/services/update-notice-token';
import { TypeOrmSystemUpdateStateRepository } from '../../typeorm/repositories/typeorm-system-update-state.repository';

/** A version as the scripts write it: 1.44.0, 1.44.0-dev.20+5116502. */
const VERSION = /^[0-9A-Za-z.+-]+$/;

export class UpdateEventRequest {
  @IsIn(['started', 'finished', 'failed'])
  event!: UpdateEvent;

  @IsString() @MaxLength(64) @Matches(VERSION)
  from!: string;

  @IsString() @MaxLength(64) @Matches(VERSION)
  to!: string;

  @IsOptional() @IsIn(Object.keys(UPDATE_FAILURES))
  failure?: UpdateFailure;
}

/** Only from the server itself: straight to the backend's port, not through the web server in front. */
function fromThisServer(req: Request): boolean {
  const address = req.socket.remoteAddress ?? '';
  const loopback = address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
  return loopback && !req.headers['x-forwarded-for'] && !req.headers['x-real-ip'];
}

/**
 * Where the update scripts on the server (autoupdate.sh, update.sh, deploy.sh) say an update starts,
 * is all in, or failed, so the installation's admins hear of it by their usual ways. Not a public
 * API: only from the server itself, with the token derived from JWT_SECRET (see updateNoticeToken).
 */
@Public()
@Controller('system/update-events')
export class SystemUpdateEventsController {
  constructor(
    @Inject() private readonly config: ConfigService,
    @Inject() private readonly repository: TypeOrmSystemUpdateStateRepository,
    @Inject() private readonly notices: NoticeService,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
  ) {}

  @Post()
  @HttpCode(204)
  async announce(@Req() req: Request, @Headers('authorization') authorization: string | undefined, @Body() body: UpdateEventRequest): Promise<void> {
    const token = authorization?.replace(/^Bearer\s+/i, '');
    if (!fromThisServer(req) || !isUpdateNoticeToken(this.config.get<string>('JWT_SECRET'), token)) {
      throw new UnauthorizedException();
    }
    await new AnnounceUpdate(this.repository, this.idGenerator, this.notices, new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository)).execute(body);
  }
}
