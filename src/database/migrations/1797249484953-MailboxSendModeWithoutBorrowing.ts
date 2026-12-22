import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * The "workspace-as-address" way of sending (the mailbox's address through the workspace sender's
 * server) is gone. Each mailbox that used it becomes "own-smtp" with the server and account it was
 * sending with, so it keeps going out as itself through the same server: the workspace sender's
 * linked mailbox's (its SMTP password, or its IMAP one when that mailbox reused it on the same
 * server), else the server saved on the sender. Passwords are copied as stored: both tables keep
 * them encrypted with the same key. One whose workspace had no sender server keeps nothing to send
 * with: it is "own-smtp" without a server, and its settings say it cannot send until one is set.
 */
export class MailboxSendModeWithoutBorrowing1797249484953 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            UPDATE "mailboxes" m SET
                "smtpHost" = src."host",
                "smtpPort" = src."port",
                "smtpUser" = src."user",
                "smtpPass" = src."pass",
                "smtpEncryption" = src."encryption"
            FROM (
                SELECT b."id",
                    CASE WHEN l."id" IS NOT NULL THEN l."smtpHost" ELSE s."smtpHost" END AS "host",
                    CASE WHEN l."id" IS NOT NULL THEN l."smtpPort" ELSE s."smtpPort" END AS "port",
                    CASE WHEN l."id" IS NOT NULL THEN COALESCE(NULLIF(l."smtpUser", ''), NULLIF(l."imapUser", ''), l."address") ELSE s."smtpUser" END AS "user",
                    CASE WHEN l."id" IS NOT NULL THEN COALESCE(
                            NULLIF(l."smtpPass", ''),
                            CASE WHEN LOWER(TRIM(l."smtpHost")) = LOWER(TRIM(l."imapHost")) THEN l."imapPass" END
                        ) ELSE s."smtpPass" END AS "pass",
                    CASE WHEN l."id" IS NOT NULL THEN COALESCE(l."smtpEncryption", 'tls') ELSE s."encryption" END AS "encryption"
                FROM "mailboxes" b
                JOIN "workspace_email_senders" s ON s."workspaceId" = b."workspaceId"
                LEFT JOIN "mailboxes" l ON l."id" = s."mailboxId" AND l."sendMode" = 'own-smtp'
                    AND NULLIF(TRIM(l."smtpHost"), '') IS NOT NULL AND l."smtpPort" IS NOT NULL
                WHERE b."sendMode" = 'workspace-as-address'
                    AND (l."id" IS NOT NULL OR NULLIF(TRIM(s."smtpHost"), '') IS NOT NULL)
            ) src
            WHERE m."id" = src."id"
        `);
        await queryRunner.query(`UPDATE "mailboxes" SET "sendMode" = 'own-smtp' WHERE "sendMode" = 'workspace-as-address'`);
    }

    public async down(): Promise<void> {
        // Nothing to undo: the mailboxes send as before, through the same server, as themselves
    }
}
