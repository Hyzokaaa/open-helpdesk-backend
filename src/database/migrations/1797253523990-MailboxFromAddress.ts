import { MigrationInterface, QueryRunner } from "typeorm";

export class MailboxFromAddress1797253523990 implements MigrationInterface {
    name = 'MailboxFromAddress1797253523990'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "fromAddress" character varying`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "fromAddress"`);
    }

}
