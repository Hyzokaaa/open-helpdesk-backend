import { MigrationInterface, QueryRunner } from "typeorm";

export class DepartmentNewTicketAssignees1797525321174 implements MigrationInterface {
    name = 'DepartmentNewTicketAssignees1797525321174'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "departments" ADD "newTicketAssignees" jsonb NOT NULL DEFAULT '[]'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "departments" DROP COLUMN "newTicketAssignees"`);
    }

}
