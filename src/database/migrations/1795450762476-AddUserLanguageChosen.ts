import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Whether the person picked their language in Preferences, so applying a workspace's default
 * language to everyone leaves it alone. Those who already changed it, as the audit log tells,
 * start as picked.
 */
export class AddUserLanguageChosen1795450762476 implements MigrationInterface {
    name = 'AddUserLanguageChosen1795450762476'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD "languageChosen" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(
            `UPDATE "users" SET "languageChosen" = true WHERE "id" IN (SELECT "entityId" FROM "audit_log_entries" WHERE "action" = 'user-language-changed' AND "entityType" = 'user')`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "languageChosen"`);
    }

}
