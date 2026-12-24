import { MigrationInterface, QueryRunner } from "typeorm";

/** When a workspace did not have a feature it had set up. Stays empty where every workspace has every feature. */
export class AddWorkspaceFeaturePauses1798061262422 implements MigrationInterface {
    name = 'AddWorkspaceFeaturePauses1798061262422'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "workspace_feature_pauses" ("id" character varying NOT NULL, "workspaceId" character varying NOT NULL, "feature" character varying NOT NULL, "startedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "endedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_4a9de3b3dbd9ba002b4759e76b1" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_workspace_feature_pauses_workspace" ON "workspace_feature_pauses" ("workspaceId", "feature", "startedAt") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_workspace_feature_pauses_open" ON "workspace_feature_pauses" ("workspaceId", "feature") WHERE "endedAt" IS NULL`);
        await queryRunner.query(`ALTER TABLE "workspace_feature_pauses" ADD CONSTRAINT "FK_95020a0d9b25de16603348bcfb4" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workspace_feature_pauses" DROP CONSTRAINT "FK_95020a0d9b25de16603348bcfb4"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_workspace_feature_pauses_open"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_workspace_feature_pauses_workspace"`);
        await queryRunner.query(`DROP TABLE "workspace_feature_pauses"`);
    }

}
