import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSystemUpdateState1797021686494 implements MigrationInterface {
    name = 'AddSystemUpdateState1797021686494'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "system_update_state" ("id" character varying NOT NULL, "runningVersion" character varying, "announcedVersion" character varying, "announcedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_970c0cef214e91d1f6a54092cc9" PRIMARY KEY ("id"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "system_update_state"`);
    }

}
