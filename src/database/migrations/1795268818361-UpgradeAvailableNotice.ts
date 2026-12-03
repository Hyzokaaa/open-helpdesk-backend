import { MigrationInterface, QueryRunner } from "typeorm";
import { ulid } from "ulid";

/**
 * "New version available" becomes a NoticeKind (upgrade-available): what each person chose moves
 * from its two columns to notice_preferences rows, then the columns go. Only the switches turned
 * off are copied: on is the kind's default.
 */
export class UpgradeAvailableNotice1795268818361 implements MigrationInterface {
    name = 'UpgradeAvailableNotice1795268818361'

    public async up(queryRunner: QueryRunner): Promise<void> {
        const off: Array<{ userId: string; emailUpgradeAvailable: boolean; inAppUpgradeAvailable: boolean }> = await queryRunner.query(
            `SELECT "userId", "emailUpgradeAvailable", "inAppUpgradeAvailable" FROM "notification_preferences" WHERE NOT "emailUpgradeAvailable" OR NOT "inAppUpgradeAvailable"`,
        );
        for (const pref of off) {
            for (const [channel, enabled] of [['email', pref.emailUpgradeAvailable], ['inApp', pref.inAppUpgradeAvailable]] as const) {
                if (enabled) continue;
                await queryRunner.query(
                    `INSERT INTO "notice_preferences" ("id", "userId", "kind", "channel", "enabled") VALUES ($1, $2, 'upgrade-available', $3, false) ON CONFLICT ("userId", "kind", "channel") DO NOTHING`,
                    [ulid(), pref.userId, channel],
                );
            }
        }

        await queryRunner.query(`ALTER TABLE "notification_preferences" DROP COLUMN "emailUpgradeAvailable"`);
        await queryRunner.query(`ALTER TABLE "notification_preferences" DROP COLUMN "inAppUpgradeAvailable"`);
        await queryRunner.query(`ALTER TABLE "system_notification_settings" ADD "upgradeMatrix" boolean NOT NULL DEFAULT true`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "system_notification_settings" DROP COLUMN "upgradeMatrix"`);
        await queryRunner.query(`ALTER TABLE "notification_preferences" ADD "inAppUpgradeAvailable" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "notification_preferences" ADD "emailUpgradeAvailable" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(
            `UPDATE "notification_preferences" p SET "emailUpgradeAvailable" = n."enabled" FROM "notice_preferences" n WHERE n."userId" = p."userId" AND n."kind" = 'upgrade-available' AND n."channel" = 'email'`,
        );
        await queryRunner.query(
            `UPDATE "notification_preferences" p SET "inAppUpgradeAvailable" = n."enabled" FROM "notice_preferences" n WHERE n."userId" = p."userId" AND n."kind" = 'upgrade-available' AND n."channel" = 'inApp'`,
        );
        await queryRunner.query(`DELETE FROM "notice_preferences" WHERE "kind" = 'upgrade-available' AND "channel" IN ('email', 'inApp')`);
    }

}
