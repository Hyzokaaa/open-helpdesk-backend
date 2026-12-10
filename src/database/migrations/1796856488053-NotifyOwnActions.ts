import { MigrationInterface, QueryRunner } from "typeorm";

export class NotifyOwnActions1796856488053 implements MigrationInterface {
    name = 'NotifyOwnActions1796856488053'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "notification_preferences" ADD "inAppOwnActions" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "notification_preferences" ADD "emailOwnActions" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "notification_preferences" ADD "matrixOwnActions" boolean NOT NULL DEFAULT true`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "notification_preferences" DROP COLUMN "matrixOwnActions"`);
        await queryRunner.query(`ALTER TABLE "notification_preferences" DROP COLUMN "emailOwnActions"`);
        await queryRunner.query(`ALTER TABLE "notification_preferences" DROP COLUMN "inAppOwnActions"`);
    }

}
