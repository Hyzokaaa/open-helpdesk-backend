import { MigrationInterface, QueryRunner } from "typeorm";
import { ulid } from "ulid";

const BATCH = 5000;
const WORKSPACE_BATCH = 500;

/**
 * The statuses every workspace starts with, as they were when this migration was written: one per
 * behaviour, each its default, unnamed (read translated) and seeded by the system. Copied here
 * rather than imported, so a later change of the defaults does not change what this migration did.
 */
const SEEDED = [
    { behaviour: 'open', color: 'yellow', position: 0 },
    { behaviour: 'pending', color: 'gray', position: 1 },
    { behaviour: 'in-progress', color: 'blue', position: 2 },
    { behaviour: 'waiting', color: 'purple', position: 3 },
    { behaviour: 'resolved', color: 'green', position: 4 },
    { behaviour: 'discarded', color: 'red', position: 5 },
];

/**
 * Each workspace gets its own ticket statuses, and every ticket the one of its workspace whose
 * behaviour is the status it has today (its default), so nothing anybody sees changes. statusId
 * stays nullable here; the next migration makes it required.
 *
 * The whole migration runs in one transaction (the default), so it applies completely or not at
 * all and can simply be run again. Rows go in batches, walked by id, so no statement carries the
 * whole tickets table and no batch scans again what the previous ones did.
 */
export class AddTicketStatuses1795638293254 implements MigrationInterface {
    name = 'AddTicketStatuses1795638293254'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "ticket_statuses" ("id" character varying NOT NULL, "workspaceId" character varying NOT NULL, "behaviour" character varying(20) NOT NULL, "name" character varying(48), "color" character varying(20) NOT NULL, "position" integer NOT NULL, "isDefault" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "isSystem" boolean NOT NULL DEFAULT false, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_12bf77ffe810ea9185c5171037b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_ticket_statuses_workspace_default_behaviour" ON "ticket_statuses" ("workspaceId", "behaviour") WHERE "isDefault"`);
        await queryRunner.query(`CREATE INDEX "IDX_ticket_statuses_workspace_position" ON "ticket_statuses" ("workspaceId", "position") `);
        await queryRunner.query(`ALTER TABLE "tickets" ADD "statusId" character varying`);
        await queryRunner.query(`ALTER TABLE "ticket_statuses" ADD CONSTRAINT "FK_ab4f577d0663a6d30450778f200" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "tickets" ADD CONSTRAINT "FK_022764a653d4a0490793a4e5a20" FOREIGN KEY ("statusId") REFERENCES "ticket_statuses"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);

        // Every workspace's defaults (none has any yet)
        for (let last = ''; ;) {
            const workspaces: { id: string }[] = await queryRunner.query(
                `SELECT id FROM workspaces WHERE id > $1 ORDER BY id LIMIT ${WORKSPACE_BATCH}`,
                [last],
            );
            if (workspaces.length === 0) break;
            last = workspaces[workspaces.length - 1].id;
            const rows = workspaces.flatMap((w) => SEEDED.map((s) => ({ ...s, workspaceId: w.id, id: ulid() })));
            await queryRunner.query(
                `INSERT INTO ticket_statuses (id, "workspaceId", behaviour, name, color, position, "isDefault", "isActive", "isSystem")
                 SELECT v.id, v."workspaceId", v.behaviour, NULL, v.color, v.position, true, true, true
                 FROM (SELECT unnest($1::varchar[]) AS id, unnest($2::varchar[]) AS "workspaceId", unnest($3::varchar[]) AS behaviour,
                              unnest($4::varchar[]) AS color, unnest($5::int[]) AS position) AS v`,
                [
                    rows.map((r) => r.id),
                    rows.map((r) => r.workspaceId),
                    rows.map((r) => r.behaviour),
                    rows.map((r) => r.color),
                    rows.map((r) => r.position),
                ],
            );
        }

        // Every ticket, soft-deleted ones too, takes its workspace's default for the status it has
        for (let last = ''; ;) {
            const rows: { id: string; statusId: string }[] = await queryRunner.query(
                `SELECT t.id, s.id AS "statusId" FROM tickets t
                 JOIN ticket_statuses s ON s."workspaceId" = t."workspaceId" AND s.behaviour = t.status AND s."isDefault"
                 WHERE t.id > $1 ORDER BY t.id LIMIT ${BATCH}`,
                [last],
            );
            if (rows.length === 0) break;
            last = rows[rows.length - 1].id;
            await queryRunner.query(
                `UPDATE tickets AS t SET "statusId" = v."statusId"
                 FROM (SELECT unnest($1::varchar[]) AS id, unnest($2::varchar[]) AS "statusId") AS v
                 WHERE t.id = v.id`,
                [rows.map((r) => r.id), rows.map((r) => r.statusId)],
            );
        }

        // A status no behaviour has would leave tickets without one: better to stop and look
        const unknown: { status: string; count: string }[] = await queryRunner.query(
            `SELECT status, COUNT(*) AS count FROM tickets WHERE "statusId" IS NULL GROUP BY status`,
        );
        if (unknown.length) {
            throw new Error(`Tickets with a status no behaviour has: ${unknown.map((u) => `${u.status} (${u.count})`).join(', ')}`);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tickets" DROP CONSTRAINT "FK_022764a653d4a0490793a4e5a20"`);
        await queryRunner.query(`ALTER TABLE "ticket_statuses" DROP CONSTRAINT "FK_ab4f577d0663a6d30450778f200"`);
        await queryRunner.query(`ALTER TABLE "tickets" DROP COLUMN "statusId"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ticket_statuses_workspace_position"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ticket_statuses_workspace_default_behaviour"`);
        await queryRunner.query(`DROP TABLE "ticket_statuses"`);
    }

}
