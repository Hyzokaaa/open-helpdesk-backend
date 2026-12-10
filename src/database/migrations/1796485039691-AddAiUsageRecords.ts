import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAiUsageRecords1796485039691 implements MigrationInterface {
    name = 'AddAiUsageRecords1796485039691'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "ai_usage_records" ("id" character varying NOT NULL, "workspaceId" character varying NOT NULL, "userId" character varying, "feature" character varying NOT NULL, "provider" character varying NOT NULL, "model" character varying NOT NULL, "inputTokens" integer NOT NULL DEFAULT '0', "outputTokens" integer NOT NULL DEFAULT '0', "occurredAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_aa5383ddb3609569bd67d4969b4" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_dc2f6e6dbdedc7f8239035178a" ON "ai_usage_records" ("occurredAt") `);
        await queryRunner.query(`CREATE INDEX "IDX_4b09d2f26df7693d14f58f12da" ON "ai_usage_records" ("workspaceId", "occurredAt") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_4b09d2f26df7693d14f58f12da"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_dc2f6e6dbdedc7f8239035178a"`);
        await queryRunner.query(`DROP TABLE "ai_usage_records"`);
    }

}
