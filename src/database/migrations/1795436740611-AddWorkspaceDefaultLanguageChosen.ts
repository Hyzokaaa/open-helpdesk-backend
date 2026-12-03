import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Whether an admin picked the workspace's default language. Until now it was set by itself from
 * the creator's language, so only those an admin changed in the settings, as the audit log tells,
 * start as picked; the rest keep following the visitor's browser until someone picks one.
 */
export class AddWorkspaceDefaultLanguageChosen1795436740611 implements MigrationInterface {
    name = 'AddWorkspaceDefaultLanguageChosen1795436740611'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workspaces" ADD "defaultLanguageChosen" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(
            `UPDATE "workspaces" SET "defaultLanguageChosen" = true WHERE "id" IN (SELECT "entityId" FROM "audit_log_entries" WHERE "action" = 'workspace-default-language-updated' AND "entityType" = 'workspace')`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workspaces" DROP COLUMN "defaultLanguageChosen"`);
    }

}
