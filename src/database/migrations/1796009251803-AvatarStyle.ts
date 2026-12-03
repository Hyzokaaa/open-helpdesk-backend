import { MigrationInterface, QueryRunner } from "typeorm";

export class AvatarStyle1796009251803 implements MigrationInterface {
    name = 'AvatarStyle1796009251803'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workspaces" ADD "avatarStyle" character varying(20)`);
        await queryRunner.query(`ALTER TABLE "system_branding" ADD "avatarStyle" character varying(20)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "system_branding" DROP COLUMN "avatarStyle"`);
        await queryRunner.query(`ALTER TABLE "workspaces" DROP COLUMN "avatarStyle"`);
    }

}
