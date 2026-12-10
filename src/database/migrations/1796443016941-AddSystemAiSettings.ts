import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSystemAiSettings1796443016941 implements MigrationInterface {
    name = 'AddSystemAiSettings1796443016941'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "system_ai_settings" ("id" character varying NOT NULL, "provider" character varying NOT NULL, "baseUrl" character varying, "model" character varying NOT NULL, "apiKey" text, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_4ea8c546ef61546cb93977c6d9d" PRIMARY KEY ("id"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "system_ai_settings"`);
    }

}
