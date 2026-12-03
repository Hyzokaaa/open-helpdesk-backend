import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSystemLanguageSettings1795442806866 implements MigrationInterface {
    name = 'AddSystemLanguageSettings1795442806866'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "system_language_settings" ("id" character varying NOT NULL, "defaultLanguage" character varying(10), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_b385d630f842c4547ef0584dbfd" PRIMARY KEY ("id"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "system_language_settings"`);
    }

}
