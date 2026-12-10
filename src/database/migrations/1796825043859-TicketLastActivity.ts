import { MigrationInterface, QueryRunner } from "typeorm";

export class TicketLastActivity1796825043859 implements MigrationInterface {
    name = 'TicketLastActivity1796825043859'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tickets" ADD "lastActivityAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()`);
        // Existing tickets: the last thing a person did on each, as its history records it (what the
        // ticket page already shows as its last activity), or its creation when nothing is left
        await queryRunner.query(`UPDATE "tickets" SET "lastActivityAt" = "createdAt"`);
        await queryRunner.query(`
            UPDATE "tickets" t SET "lastActivityAt" = a."last"
            FROM (
                SELECT "entityId", MAX("createdAt") AS "last"
                FROM "audit_log_entries"
                WHERE "entityType" = 'ticket' AND "userId" IS NOT NULL
                GROUP BY "entityId"
            ) a
            WHERE a."entityId" = t."id" AND a."last" > t."createdAt"
        `);
        await queryRunner.query(`CREATE INDEX "IDX_tickets_workspace_last_activity" ON "tickets" ("workspaceId", "lastActivityAt") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_tickets_workspace_last_activity"`);
        await queryRunner.query(`ALTER TABLE "tickets" DROP COLUMN "lastActivityAt"`);
    }

}
