import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Customer emails per mailbox (and per ticket) replace mailboxes.autoReply and
 * tickets.emailsDisabled; mailboxes get "read from" and the moment they were paused; new
 * mailboxes are read every 5 minutes by default (existing ones keep their interval).
 * Generated with migration:generate:clean (TypeORM read the ticket column swap as a rename;
 * written here as add, fill, drop so the data moves over), with the data fills added by hand.
 */
export class MailboxCustomerNotices1795884188326 implements MigrationInterface {
    name = 'MailboxCustomerNotices1795884188326'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "customerNotices" jsonb NOT NULL DEFAULT '{"muted":[]}'`);
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "readFrom" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "pausedAt" TIMESTAMP WITH TIME ZONE`);
        // A mailbox that sent no confirmation keeps sending none to its new tickets
        await queryRunner.query(`UPDATE "mailboxes" SET "customerNotices" = '{"muted":["received"]}' WHERE "autoReply" = false`);
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "autoReply"`);

        await queryRunner.query(`ALTER TABLE "tickets" ADD "customerNotices" jsonb NOT NULL DEFAULT '{"muted":[]}'`);
        // Only an email rule ever set emailsDisabled: those tickets stay silent for their customers
        await queryRunner.query(
            `UPDATE "tickets" SET "customerNotices" = jsonb_build_object('muted', 'all', 'setBy', jsonb_build_object('by', 'rule', 'at', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))) WHERE "emailsDisabled" = true`,
        );
        await queryRunner.query(`ALTER TABLE "tickets" DROP COLUMN "emailsDisabled"`);

        // NULL was read as every 30 seconds; it keeps that once the default becomes 300
        await queryRunner.query(`UPDATE "mailboxes" SET "pollInterval" = 30 WHERE "pollInterval" IS NULL`);
        await queryRunner.query(`ALTER TABLE "mailboxes" ALTER COLUMN "pollInterval" SET DEFAULT '300'`);
    }

    /**
     * Lossy: partial customer-email mutes of tickets, "read from" and the pause moment do not come
     * back (only "all muted" maps to emailsDisabled, and "received" to autoReply = false); the
     * NULL poll intervals set to 30 stay 30.
     */
    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "mailboxes" ALTER COLUMN "pollInterval" SET DEFAULT '30'`);

        await queryRunner.query(`ALTER TABLE "tickets" ADD "emailsDisabled" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`UPDATE "tickets" SET "emailsDisabled" = true WHERE "customerNotices"->>'muted' = 'all'`);
        await queryRunner.query(`ALTER TABLE "tickets" DROP COLUMN "customerNotices"`);

        await queryRunner.query(`ALTER TABLE "mailboxes" ADD "autoReply" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(
            `UPDATE "mailboxes" SET "autoReply" = false WHERE "customerNotices"->>'muted' = 'all' OR ("customerNotices"->'muted') @> '["received"]'::jsonb`,
        );
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "customerNotices"`);
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "pausedAt"`);
        await queryRunner.query(`ALTER TABLE "mailboxes" DROP COLUMN "readFrom"`);
    }

}
