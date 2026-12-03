import { MigrationInterface, QueryRunner } from "typeorm";

export class ClosedTicketReplies1796057308836 implements MigrationInterface {
    name = 'ClosedTicketReplies1796057308836'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workspaces" ADD "reopenWindowDays" integer NOT NULL DEFAULT '14'`);
        await queryRunner.query(`ALTER TABLE "tickets" ADD "followUpOfId" character varying`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tickets" DROP COLUMN "followUpOfId"`);
        await queryRunner.query(`ALTER TABLE "workspaces" DROP COLUMN "reopenWindowDays"`);
    }

}
