import { MigrationInterface, QueryRunner } from "typeorm";

export class MakeTicketStatusIdRequired1795638423751 implements MigrationInterface {
    name = 'MakeTicketStatusIdRequired1795638423751'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tickets" DROP CONSTRAINT "FK_022764a653d4a0490793a4e5a20"`);
        await queryRunner.query(`ALTER TABLE "tickets" ALTER COLUMN "statusId" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "tickets" ADD CONSTRAINT "FK_022764a653d4a0490793a4e5a20" FOREIGN KEY ("statusId") REFERENCES "ticket_statuses"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tickets" DROP CONSTRAINT "FK_022764a653d4a0490793a4e5a20"`);
        await queryRunner.query(`ALTER TABLE "tickets" ALTER COLUMN "statusId" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "tickets" ADD CONSTRAINT "FK_022764a653d4a0490793a4e5a20" FOREIGN KEY ("statusId") REFERENCES "ticket_statuses"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

}
