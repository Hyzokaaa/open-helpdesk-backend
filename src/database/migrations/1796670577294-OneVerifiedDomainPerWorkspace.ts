import { MigrationInterface, QueryRunner } from "typeorm";

export class OneVerifiedDomainPerWorkspace1796670577294 implements MigrationInterface {
    name = 'OneVerifiedDomainPerWorkspace1796670577294'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_workspaces_verified_custom_domain" ON "workspaces" ("customDomain") WHERE "customDomainVerified" = true AND "customDomain" IS NOT NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_workspaces_verified_custom_domain"`);
    }

}
