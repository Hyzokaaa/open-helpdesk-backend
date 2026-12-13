import { IdGenerator } from '../../../shared/domain/id-generator';
import { NoticeSender, SentNotice } from '../../../notification/domain/services/notice-send';
import { NoticeText } from '../../../notification/domain/notice-kind';
import { UPDATE_FAILED_NOTICE, UPDATE_FINISHED_NOTICE, UPDATE_STARTED_NOTICE } from '../../../notification/domain/core-notice-kinds';
import { SystemUpdateState } from '../entities/system-update-state';
import { SystemUpdateStateRepository } from '../repositories/system-update-state.repository';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { auditUpdate } from './update-audit';

/** The page the update notices open: the installation's version and what is new. */
export const UPDATES_PATH = '/dashboard/admin/updates';

export type UpdateEvent = 'started' | 'finished' | 'failed';

/**
 * Why an update failed, as the script that ran it saw it. Only what can still be told: when neither
 * the new backend nor the old one comes back, nobody is there to send it (the script's log says so).
 */
export type UpdateFailure = 'build' | 'backup' | 'start' | 'client';

export const UPDATE_FAILURES: Record<UpdateFailure, NoticeText> = {
  build: {
    en: 'it does not build. Nothing changed: v{from} keeps running',
    es: 'no compila. No ha cambiado nada: sigue la v{from}',
  },
  backup: {
    en: 'the database could not be copied before its migrations. Nothing changed: v{from} keeps running',
    es: 'no se pudo copiar la base de datos antes de sus migraciones. No ha cambiado nada: sigue la v{from}',
  },
  start: {
    en: 'it did not start, so v{from} is back',
    es: 'no arrancó, así que ha vuelto la v{from}',
  },
  // The backend is in; the web app could not be built or copied
  client: {
    en: 'the web app could not be put in place, so the previous one is still served',
    es: 'no se pudo poner la aplicación web, así que sigue la anterior',
  },
};

const UPDATE_ACTIONS = {
  started: AuditAction.SYSTEM_UPDATE_STARTED,
  finished: AuditAction.SYSTEM_UPDATE_FINISHED,
  failed: AuditAction.SYSTEM_UPDATE_FAILED,
} as const;

export interface AnnounceUpdateProps {
  event: UpdateEvent;
  from: string;
  to: string;
  failure?: UpdateFailure;
}

/**
 * Tells the installation's admins about an update a script is running (autoupdate.sh, deploy.sh,
 * update.sh): it starts, it is all in, or it failed and why. A started update is remembered until it
 * ends, so the backend starting on the new version does not tell them again.
 */
export class AnnounceUpdate {
  constructor(
    private readonly repository: SystemUpdateStateRepository,
    private readonly idGenerator: IdGenerator,
    private readonly notices: NoticeSender,
    private readonly createAuditLog?: CreateAuditLogEntry,
  ) {}

  async execute(props: AnnounceUpdateProps, now: Date = new Date()): Promise<SentNotice> {
    const state = (await this.repository.find()) ?? new SystemUpdateState({ id: this.idGenerator.create(), runningVersion: null, announcedVersion: null, announcedAt: null });
    state.announcedVersion = props.event === 'started' ? props.to : null;
    state.announcedAt = props.event === 'started' ? now : null;
    await this.repository.save(state);

    const versions = { from: props.from, to: props.to };
    await auditUpdate(this.createAuditLog, { action: UPDATE_ACTIONS[props.event], ...versions, ...(props.event === 'failed' ? { failure: props.failure ?? 'start' } : {}) });
    if (props.event === 'started') {
      return this.notices.send({ kind: UPDATE_STARTED_NOTICE.key, workspace: null, data: versions, path: UPDATES_PATH });
    }
    if (props.event === 'finished') {
      return this.notices.send({ kind: UPDATE_FINISHED_NOTICE.key, workspace: null, data: versions, path: UPDATES_PATH });
    }
    const why = UPDATE_FAILURES[props.failure ?? 'start'];
    // The reason names the version still running: filled before it goes in the headline
    const filled: NoticeText = { en: why.en.replace('{from}', props.from), es: why.es.replace('{from}', props.from) };
    return this.notices.send({ kind: UPDATE_FAILED_NOTICE.key, workspace: null, data: { ...versions, why: filled }, path: UPDATES_PATH });
  }
}
