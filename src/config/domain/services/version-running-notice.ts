import { IdGenerator } from '../../../shared/domain/id-generator';
import { NoticeSender, SentNotice } from '../../../notification/domain/services/notice-send';
import { UPDATE_FINISHED_NOTICE } from '../../../notification/domain/core-notice-kinds';
import { SystemUpdateState } from '../entities/system-update-state';
import { SystemUpdateStateRepository } from '../repositories/system-update-state.repository';
import { UPDATES_PATH } from './update-announce';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { auditUpdate } from './update-audit';

/** How long an announced update keeps the backend quiet: past it, the script that announced it is gone. */
export const ANNOUNCED_UPDATE_HOURS = 2;

/**
 * Run when the backend starts: tells the installation's admins it runs a new version, when nobody
 * else will. Not on the first start ever (a new installation, or one that had no record yet), not on
 * a restart of the same version, and not while a script announced an update: the script tells them
 * once it is all in, or that it failed. The version is recorded before telling, so a notice that fails
 * halfway is not sent again on every restart.
 */
export class NoticeRunningVersion {
  constructor(
    private readonly repository: SystemUpdateStateRepository,
    private readonly idGenerator: IdGenerator,
    private readonly notices: NoticeSender,
    private readonly createAuditLog?: CreateAuditLogEntry,
  ) {}

  async execute(version: string, now: Date = new Date()): Promise<SentNotice | null> {
    const state = await this.repository.find();
    if (!state) {
      await this.repository.save(new SystemUpdateState({ id: this.idGenerator.create(), runningVersion: version, announcedVersion: null, announcedAt: null }));
      return null;
    }
    if (state.runningVersion === version) return null;

    const previous = state.runningVersion;
    state.runningVersion = version;
    const announced = !!state.announcedAt && now.getTime() - state.announcedAt.getTime() < ANNOUNCED_UPDATE_HOURS * 3_600_000;
    if (!announced) {
      state.announcedVersion = null;
      state.announcedAt = null;
    }
    await this.repository.save(state);
    // Every change of version is in the system log, told or not, by a script or by hand
    if (previous) await auditUpdate(this.createAuditLog, { action: AuditAction.SYSTEM_VERSION_CHANGED, from: previous, to: version });
    if (announced || !previous) return null;

    return this.notices.send({ kind: UPDATE_FINISHED_NOTICE.key, workspace: null, data: { from: previous, to: version }, path: UPDATES_PATH });
  }
}
