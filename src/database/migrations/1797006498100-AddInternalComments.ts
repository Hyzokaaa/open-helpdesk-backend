import { MigrationInterface, QueryRunner } from "typeorm";

export class AddInternalComments1797006498100 implements MigrationInterface {
    name = 'AddInternalComments1797006498100'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "comments" ADD "internal" boolean NOT NULL DEFAULT false`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "comments" DROP COLUMN "internal"`);
    }

}
