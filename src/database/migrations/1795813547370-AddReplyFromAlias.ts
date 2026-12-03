import { MigrationInterface, QueryRunner } from "typeorm";

export class AddReplyFromAlias1795813547370 implements MigrationInterface {
    name = 'AddReplyFromAlias1795813547370'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tickets" ADD "receivedAddress" character varying`);
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "replyFromAlias" boolean NOT NULL DEFAULT true`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "replyFromAlias"`);
        await queryRunner.query(`ALTER TABLE "tickets" DROP COLUMN "receivedAddress"`);
    }

}
