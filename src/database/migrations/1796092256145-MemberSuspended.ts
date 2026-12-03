import { MigrationInterface, QueryRunner } from "typeorm";

export class MemberSuspended1796092256145 implements MigrationInterface {
    name = 'MemberSuspended1796092256145'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workspace_members" ADD "suspended" boolean NOT NULL DEFAULT false`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workspace_members" DROP COLUMN "suspended"`);
    }

}
