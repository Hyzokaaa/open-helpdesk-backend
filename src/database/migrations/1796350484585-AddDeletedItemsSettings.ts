import { MigrationInterface, QueryRunner } from "typeorm";

export class AddDeletedItemsSettings1796350484585 implements MigrationInterface {
    name = 'AddDeletedItemsSettings1796350484585'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "deleted_items_settings" ("id" character varying NOT NULL, "retentionDays" integer, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_8732d20249ac658baabbe2e764c" PRIMARY KEY ("id"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "deleted_items_settings"`);
    }

}
