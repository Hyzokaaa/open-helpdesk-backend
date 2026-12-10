import { MigrationInterface, QueryRunner } from "typeorm";

export class AddRuleMetricsExclusionAndSlugAliases1796659144639 implements MigrationInterface {
    name = 'AddRuleMetricsExclusionAndSlugAliases1796659144639'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "workspace_slug_aliases" ("slug" character varying NOT NULL, "workspaceId" character varying NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_9633129aca7abe62941bf246f6f" PRIMARY KEY ("slug"))`);
        await queryRunner.query(`CREATE INDEX "IDX_0bb427c9c0cd9a1a340d64d4ec" ON "workspace_slug_aliases" ("workspaceId") `);
        await queryRunner.query(`ALTER TABLE "tickets" ADD "excludedFromMetrics" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "workspace_slug_aliases" ADD CONSTRAINT "FK_0bb427c9c0cd9a1a340d64d4ec0" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workspace_slug_aliases" DROP CONSTRAINT "FK_0bb427c9c0cd9a1a340d64d4ec0"`);
        await queryRunner.query(`ALTER TABLE "tickets" DROP COLUMN "excludedFromMetrics"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_0bb427c9c0cd9a1a340d64d4ec"`);
        await queryRunner.query(`DROP TABLE "workspace_slug_aliases"`);
    }

}
