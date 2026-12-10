import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAuditLogWorkspaceUserIndex1796595351963 implements MigrationInterface {
    name = 'AddAuditLogWorkspaceUserIndex1796595351963'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE INDEX "IDX_audit_log_workspace_user_created" ON "audit_log_entries" ("workspaceId", "userId", "createdAt") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_audit_log_workspace_user_created"`);
    }

}
