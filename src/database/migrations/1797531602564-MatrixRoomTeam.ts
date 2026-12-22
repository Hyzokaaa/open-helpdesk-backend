import { MigrationInterface, QueryRunner } from "typeorm";

export class MatrixRoomTeam1797531602564 implements MigrationInterface {
    name = 'MatrixRoomTeam1797531602564'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "matrix_rooms" ADD "teamId" character varying`);
        await queryRunner.query(`ALTER TABLE "matrix_rooms" ADD CONSTRAINT "FK_6b1faeb10e5ff8bf60f23904ff6" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "matrix_rooms" DROP CONSTRAINT "FK_6b1faeb10e5ff8bf60f23904ff6"`);
        await queryRunner.query(`ALTER TABLE "matrix_rooms" DROP COLUMN "teamId"`);
    }

}
