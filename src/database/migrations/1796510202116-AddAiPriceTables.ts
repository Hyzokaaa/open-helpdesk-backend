import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAiPriceTables1796510202116 implements MigrationInterface {
    name = 'AddAiPriceTables1796510202116'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "ai_published_prices" ("provider" character varying NOT NULL, "model" character varying NOT NULL, "input" numeric(18,6) NOT NULL, "output" numeric(18,6) NOT NULL, "cacheRead" numeric(18,6), "cacheWrite" numeric(18,6), "tiers" jsonb, "listVersion" character varying(10) NOT NULL, CONSTRAINT "PK_a555774386133e9942f4fee9b12" PRIMARY KEY ("provider", "model"))`);
        await queryRunner.query(`CREATE TABLE "ai_price_catalog_settings" ("id" character varying NOT NULL, "autoRefresh" boolean NOT NULL DEFAULT false, "listVersion" character varying(10), "origin" character varying(20), "fetchedAt" TIMESTAMP WITH TIME ZONE, "lastAttemptAt" TIMESTAMP WITH TIME ZONE, "lastError" character varying(500), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_d05d9e5c73522f454be7dc4a3f3" PRIMARY KEY ("id"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "ai_price_catalog_settings"`);
        await queryRunner.query(`DROP TABLE "ai_published_prices"`);
    }

}
