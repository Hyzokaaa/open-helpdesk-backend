import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAiUsageCost1796498041579 implements MigrationInterface {
    name = 'AddAiUsageCost1796498041579'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "ai_model_prices" ("id" character varying NOT NULL, "provider" character varying NOT NULL, "model" character varying NOT NULL, "input" numeric(18,6) NOT NULL, "output" numeric(18,6) NOT NULL, "cacheRead" numeric(18,6), "cacheWrite" numeric(18,6), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_1d621d2311a65deb14622dcda5f" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_f59f3ffff6d18e0f059a12015f" ON "ai_model_prices" ("provider", "model") `);
        await queryRunner.query(`ALTER TABLE "ai_usage_records" ADD "cacheReadTokens" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "ai_usage_records" ADD "cacheWriteTokens" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "ai_usage_records" ADD "cost" numeric(24,12)`);
        await queryRunner.query(`ALTER TABLE "ai_usage_records" ADD "costSource" character varying NOT NULL DEFAULT 'unknown'`);
        await queryRunner.query(`ALTER TABLE "ai_usage_records" ADD "inputPrice" numeric(18,6)`);
        await queryRunner.query(`ALTER TABLE "ai_usage_records" ADD "outputPrice" numeric(18,6)`);
        await queryRunner.query(`ALTER TABLE "ai_usage_records" ADD "cacheReadPrice" numeric(18,6)`);
        await queryRunner.query(`ALTER TABLE "ai_usage_records" ADD "cacheWritePrice" numeric(18,6)`);
        await queryRunner.query(`ALTER TABLE "ai_usage_records" ADD "priceVersion" character varying`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ai_usage_records" DROP COLUMN "priceVersion"`);
        await queryRunner.query(`ALTER TABLE "ai_usage_records" DROP COLUMN "cacheWritePrice"`);
        await queryRunner.query(`ALTER TABLE "ai_usage_records" DROP COLUMN "cacheReadPrice"`);
        await queryRunner.query(`ALTER TABLE "ai_usage_records" DROP COLUMN "outputPrice"`);
        await queryRunner.query(`ALTER TABLE "ai_usage_records" DROP COLUMN "inputPrice"`);
        await queryRunner.query(`ALTER TABLE "ai_usage_records" DROP COLUMN "costSource"`);
        await queryRunner.query(`ALTER TABLE "ai_usage_records" DROP COLUMN "cost"`);
        await queryRunner.query(`ALTER TABLE "ai_usage_records" DROP COLUMN "cacheWriteTokens"`);
        await queryRunner.query(`ALTER TABLE "ai_usage_records" DROP COLUMN "cacheReadTokens"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_f59f3ffff6d18e0f059a12015f"`);
        await queryRunner.query(`DROP TABLE "ai_model_prices"`);
    }

}
