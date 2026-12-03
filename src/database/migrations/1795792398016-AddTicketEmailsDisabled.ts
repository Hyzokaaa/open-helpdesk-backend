import { MigrationInterface, QueryRunner } from "typeorm";

export class AddTicketEmailsDisabled1795792398016 implements MigrationInterface {
    name = 'AddTicketEmailsDisabled1795792398016'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tickets" ADD "emailsDisabled" boolean NOT NULL DEFAULT false`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tickets" DROP COLUMN "emailsDisabled"`);
    }

}
