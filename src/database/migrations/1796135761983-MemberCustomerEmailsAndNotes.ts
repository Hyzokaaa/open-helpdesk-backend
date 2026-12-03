import { MigrationInterface, QueryRunner } from "typeorm";

export class MemberCustomerEmailsAndNotes1796135761983 implements MigrationInterface {
    name = 'MemberCustomerEmailsAndNotes1796135761983'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workspace_members" ADD "mutedCustomerNotices" jsonb NOT NULL DEFAULT '[]'`);
        await queryRunner.query(`ALTER TABLE "workspace_members" ADD "notes" text`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workspace_members" DROP COLUMN "notes"`);
        await queryRunner.query(`ALTER TABLE "workspace_members" DROP COLUMN "mutedCustomerNotices"`);
    }

}
