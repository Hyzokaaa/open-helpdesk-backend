import { MigrationInterface, QueryRunner } from "typeorm";

export class AddOrganizationIcon1796969834854 implements MigrationInterface {
    name = 'AddOrganizationIcon1796969834854'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "organizations" ADD "icon" character varying`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "organizations" DROP COLUMN "icon"`);
    }

}
