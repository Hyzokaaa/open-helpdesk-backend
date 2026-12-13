import { Command } from '../../../shared/domain/command';
import { IdGenerator } from '../../../shared/domain/id-generator';
import { AuditLogRepository } from '../../../audit-log/domain/repositories/audit-log.repository';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { MatrixDirectTestFailure, SendMatrixDirectTest } from '../../domain/services/matrix-direct-test-send';

interface Props {
  userId: string;
  botId: string;
  lang: string | null;
}

export type MatrixDirectTestResponse =
  | { success: true }
  | { success: false; reason: MatrixDirectTestFailure; error: string | null };

export class SendMatrixDirectTestCommand implements Command<Props, MatrixDirectTestResponse> {
  constructor(
    private readonly sendTest: SendMatrixDirectTest,
    private readonly idGenerator: IdGenerator,
    private readonly auditLogRepository: AuditLogRepository,
  ) {}

  async execute(props: Props): Promise<MatrixDirectTestResponse> {
    const result = await this.sendTest.execute(props);
    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action: AuditAction.MATRIX_TEST_NOTICE,
      entityType: 'matrix-direct-room',
      entityId: result.bot.getId(),
      userId: props.userId,
      workspaceId: null,
      metadata: result.sent
        ? { bot: result.bot.userId, roomId: result.roomId, success: true }
        : { bot: result.bot.userId, success: false, reason: result.reason, ...(result.error && { error: result.error }) },
      category: AuditCategory.USER,
      level: result.sent ? AuditLevel.INFO : AuditLevel.WARNING,
      source: 'ui',
    });
    return result.sent ? { success: true } : { success: false, reason: result.reason, error: result.error };
  }
}
