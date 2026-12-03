import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Tickets are filtered by status within a workspace (queue, board, reports, SLA), by behaviour today
 * and by the workspace's own status next. tickets can be large, so the indexes are built
 * CONCURRENTLY, which cannot run inside a transaction (allowed by migrationsTransactionMode "each").
 */
export class AddTicketStatusIndexes1795638534498 implements MigrationInterface {
    name = 'AddTicketStatusIndexes1795638534498'
    transaction = false

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE INDEX CONCURRENTLY IF NOT EXISTS "IDX_tickets_workspace_status_id" ON "tickets" ("workspaceId", "statusId") `);
        await queryRunner.query(`CREATE INDEX CONCURRENTLY IF NOT EXISTS "IDX_tickets_workspace_status" ON "tickets" ("workspaceId", "status") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_tickets_workspace_status"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_tickets_workspace_status_id"`);
    }

}
