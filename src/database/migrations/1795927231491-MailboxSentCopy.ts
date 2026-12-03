import { MigrationInterface, QueryRunner } from "typeorm";

export class MailboxSentCopy1795927231491 implements MigrationInterface {
    name = 'MailboxSentCopy1795927231491'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "saveSentCopy" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "sentFolder" character varying`);
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "lastSentCopyError" text`);
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "lastSentCopyErrorAt" TIMESTAMP WITH TIME ZONE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "lastSentCopyErrorAt"`);
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "lastSentCopyError"`);
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "sentFolder"`);
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "saveSentCopy"`);
    }

}
