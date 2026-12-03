import { MigrationInterface, QueryRunner } from "typeorm";

export class TicketOpenMode1796051459460 implements MigrationInterface {
    name = 'TicketOpenMode1796051459460'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "system_interface_settings" ("id" character varying NOT NULL, "ticketOpenMode" character varying(20), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_05d18a9b0f49a88ddcaa0d65333" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "workspaces" ADD "ticketOpenMode" character varying(20)`);
        await queryRunner.query(`ALTER TABLE "users" ADD "ticketOpenMode" character varying(20)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "ticketOpenMode"`);
        await queryRunner.query(`ALTER TABLE "workspaces" DROP COLUMN "ticketOpenMode"`);
        await queryRunner.query(`DROP TABLE "system_interface_settings"`);
    }

}
