import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Organizations get an optional short reference, unique in their workspace, and a workspace can
 * put it in the references of its new tickets (TK-ACME-000042). Existing tickets keep theirs.
 */
export class AddOrganizationReference1795568703496 implements MigrationInterface {
    name = 'AddOrganizationReference1795568703496'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workspace_ticket_references" ADD "includeOrganization" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "organizations" ADD "reference" character varying(10)`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_organizations_workspace_reference" ON "organizations" ("workspaceId", "reference") WHERE "reference" IS NOT NULL AND "deletedAt" IS NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."UQ_organizations_workspace_reference"`);
        await queryRunner.query(`ALTER TABLE "organizations" DROP COLUMN "reference"`);
        await queryRunner.query(`ALTER TABLE "workspace_ticket_references" DROP COLUMN "includeOrganization"`);
    }

}
