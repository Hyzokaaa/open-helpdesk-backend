import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSuspension1796344337121 implements MigrationInterface {
    name = 'AddSuspension1796344337121'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "system_safety_settings" ("id" character varying NOT NULL, "mailWhileSuspended" character varying(20) NOT NULL DEFAULT 'quiet', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_fb34076f60d39100fe7143d3b5e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "workspaces" ADD "suspendedAt" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "workspaces" ADD "suspendedById" character varying`);
        await queryRunner.query(`ALTER TABLE "workspaces" ADD "suspendedReason" character varying(500)`);
        await queryRunner.query(`ALTER TABLE "workspaces" ADD "suspendedWithOwner" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "workspaces" ADD "lastSuspensionStartedAt" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "workspaces" ADD "lastSuspensionEndedAt" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "users" ADD "suspendedReason" character varying(500)`);
        await queryRunner.query(`ALTER TABLE "users" ADD "activeBeforeSuspension" boolean`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "activeBeforeSuspension"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "suspendedReason"`);
        await queryRunner.query(`ALTER TABLE "workspaces" DROP COLUMN "lastSuspensionEndedAt"`);
        await queryRunner.query(`ALTER TABLE "workspaces" DROP COLUMN "lastSuspensionStartedAt"`);
        await queryRunner.query(`ALTER TABLE "workspaces" DROP COLUMN "suspendedWithOwner"`);
        await queryRunner.query(`ALTER TABLE "workspaces" DROP COLUMN "suspendedReason"`);
        await queryRunner.query(`ALTER TABLE "workspaces" DROP COLUMN "suspendedById"`);
        await queryRunner.query(`ALTER TABLE "workspaces" DROP COLUMN "suspendedAt"`);
        await queryRunner.query(`DROP TABLE "system_safety_settings"`);
    }

}
