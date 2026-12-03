import { MigrationInterface, QueryRunner } from "typeorm";

export class AddTicketSlaPause1795662912713 implements MigrationInterface {
    name = 'AddTicketSlaPause1795662912713'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tickets" ADD "slaPausedAt" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "tickets" ADD "slaPausedSeconds" integer NOT NULL DEFAULT '0'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tickets" DROP COLUMN "slaPausedSeconds"`);
        await queryRunner.query(`ALTER TABLE "tickets" DROP COLUMN "slaPausedAt"`);
    }

}
