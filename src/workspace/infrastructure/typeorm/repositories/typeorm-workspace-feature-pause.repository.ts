import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { WorkspaceFeaturePause } from '../../../domain/entities/workspace-feature-pause';
import { WorkspaceFeaturePauseRepository } from '../../../domain/repositories/workspace-feature-pause.repository';
import { WorkspaceFeature } from '../../../domain/workspace-features';
import { WorkspaceFeaturePauseModel } from '../models/workspace-feature-pause.model';

@Injectable()
export class TypeOrmWorkspaceFeaturePauseRepository implements WorkspaceFeaturePauseRepository {
  constructor(
    @InjectRepository(WorkspaceFeaturePauseModel)
    private readonly repository: Repository<WorkspaceFeaturePauseModel>,
  ) {}

  async findOpen(workspaceId: string, feature: WorkspaceFeature): Promise<WorkspaceFeaturePause | null> {
    const model = await this.repository.findOneBy({ workspaceId, feature, endedAt: IsNull() });
    return model ? new WorkspaceFeaturePause({ ...model, feature: model.feature as WorkspaceFeature }) : null;
  }

  async open(pause: WorkspaceFeaturePause): Promise<void> {
    await this.repository.query(
      `INSERT INTO "workspace_feature_pauses" ("id", "workspaceId", "feature", "startedAt") VALUES ($1, $2, $3, $4)
       ON CONFLICT ("workspaceId", "feature") WHERE "endedAt" IS NULL DO NOTHING`,
      [pause.getId(), pause.workspaceId, pause.feature, pause.startedAt],
    );
  }

  async close(pause: WorkspaceFeaturePause, endedAt: Date): Promise<void> {
    await this.repository.update({ id: pause.getId(), endedAt: IsNull() }, { endedAt });
  }

  async closeForSla(pause: WorkspaceFeaturePause, endedAt: Date): Promise<void> {
    await this.repository.manager.transaction(async (manager) => {
      // The row is taken first: whoever else ends it at the same time waits and finds it ended
      const closed = await manager.update(WorkspaceFeaturePauseModel, { id: pause.getId(), endedAt: IsNull() }, { endedAt });
      if (!closed.affected) return;
      // Each ticket's own time within the pause: since it was created, until it was resolved, or since
      // its clock was already stopped for waiting (that time is counted when it leaves it). Never more
      // than the ticket's age, for one that went in and out of waiting meanwhile
      await manager.query(
        `UPDATE "tickets" SET "slaPausedSeconds" = GREATEST("slaPausedSeconds", LEAST(
           "slaPausedSeconds" + GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (LEAST("slaPausedAt", "resolvedAt", $3::timestamptz) - GREATEST("createdAt", $2::timestamptz)))))::int,
           GREATEST(0, FLOOR(EXTRACT(EPOCH FROM ($3::timestamptz - "createdAt"))))::int))
         WHERE "workspaceId" = $1 AND ("resolvedAt" IS NULL OR "resolvedAt" > $2::timestamptz)`,
        [pause.workspaceId, pause.startedAt, endedAt],
      );
    });
  }
}
