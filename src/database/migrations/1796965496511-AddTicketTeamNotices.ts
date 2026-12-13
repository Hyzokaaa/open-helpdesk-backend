import { MigrationInterface, QueryRunner } from "typeorm";

export class AddTicketTeamNotices1796965496511 implements MigrationInterface {
    name = 'AddTicketTeamNotices1796965496511'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tickets" ADD "teamNotices" jsonb NOT NULL DEFAULT '{"muted":[],"mutedChannels":[]}'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tickets" DROP COLUMN "teamNotices"`);
    }

}
