import { MigrationInterface, QueryRunner } from "typeorm";

export class AddMailboxSender1795802949037 implements MigrationInterface {
    name = 'AddMailboxSender1795802949037'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "sendMode" character varying NOT NULL DEFAULT 'workspace'`);
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "smtpHost" character varying`);
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "smtpPort" integer`);
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "smtpUser" character varying`);
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "smtpPass" text`);
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "smtpEncryption" character varying`);
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "fromName" character varying`);
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "lastSendError" text`);
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "lastSendErrorAt" TIMESTAMP WITH TIME ZONE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "lastSendErrorAt"`);
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "lastSendError"`);
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "fromName"`);
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "smtpEncryption"`);
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "smtpPass"`);
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "smtpUser"`);
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "smtpPort"`);
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "smtpHost"`);
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "sendMode"`);
    }

}
