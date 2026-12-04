import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAbuseAlertLimits1796353751735 implements MigrationInterface {
    name = 'AddAbuseAlertLimits1796353751735'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "system_safety_settings" ADD "abuseAlertsEnabled" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "system_safety_settings" ADD "abuseTicketsPerHour" integer NOT NULL DEFAULT '60'`);
        await queryRunner.query(`ALTER TABLE "system_safety_settings" ADD "abuseCustomerEmailsPerHour" integer NOT NULL DEFAULT '100'`);
        await queryRunner.query(`ALTER TABLE "system_safety_settings" ADD "abuseNewWorkspaceTicketsPerHour" integer NOT NULL DEFAULT '30'`);
        await queryRunner.query(`ALTER TABLE "system_safety_settings" ADD "abuseNewWorkspaceCustomerEmailsPerHour" integer NOT NULL DEFAULT '50'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "system_safety_settings" DROP COLUMN "abuseNewWorkspaceCustomerEmailsPerHour"`);
        await queryRunner.query(`ALTER TABLE "system_safety_settings" DROP COLUMN "abuseNewWorkspaceTicketsPerHour"`);
        await queryRunner.query(`ALTER TABLE "system_safety_settings" DROP COLUMN "abuseCustomerEmailsPerHour"`);
        await queryRunner.query(`ALTER TABLE "system_safety_settings" DROP COLUMN "abuseTicketsPerHour"`);
        await queryRunner.query(`ALTER TABLE "system_safety_settings" DROP COLUMN "abuseAlertsEnabled"`);
    }

}
