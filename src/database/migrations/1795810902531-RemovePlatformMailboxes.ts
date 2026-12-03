import { MigrationInterface, QueryRunner } from "typeorm";

export class RemovePlatformMailboxes1795810902531 implements MigrationInterface {
    name = 'RemovePlatformMailboxes1795810902531'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workspaces" DROP COLUMN "systemMailboxEnabled"`);
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "catchAllRemoved" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "mailboxes" ALTER COLUMN "type" SET DEFAULT 'imap'`);

        // Catch-all is gone: those mailboxes now take only their own address, and their settings say so
        await queryRunner.query(`UPDATE "mailboxes" SET "addressMode" = 'address', "catchAllRemoved" = true WHERE "addressMode" = 'all'`);
        // The installation's catch-all mailbox and the platform address of each workspace go away.
        // Their tickets keep their history; replies to them go out from the workspace's default sender.
        await queryRunner.query(`DELETE FROM "mailboxes" WHERE "workspaceId" IS NULL OR "type" <> 'imap'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "mailboxes" ALTER COLUMN "type" SET DEFAULT 'webhook'`);
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "catchAllRemoved"`);
        await queryRunner.query(`ALTER TABLE "workspaces" ADD "systemMailboxEnabled" boolean NOT NULL DEFAULT true`);
    }

}
