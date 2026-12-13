import { MigrationInterface, QueryRunner } from "typeorm";
import { createHash } from "crypto";
import { ulid } from "ulid";

/** The language codes of the keys the client wrote: it only offered these two. */
const LANGUAGES: Record<string, string> = { Spanish: "es", English: "en" };

export class AddTicketAiResults1797041210432 implements MigrationInterface {
    name = 'AddTicketAiResults1797041210432'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "ticket_ai_results" ("id" character varying NOT NULL, "workspaceId" character varying NOT NULL, "ticketId" character varying NOT NULL, "commentId" character varying, "userId" character varying, "kind" character varying(20) NOT NULL, "language" character varying(35), "sourceHash" character varying(64) NOT NULL, "result" text NOT NULL, "shared" boolean NOT NULL DEFAULT false, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_16b2fb89164db892521854dbcb3" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_2834e67f88ba352e142d77055d" ON "ticket_ai_results" ("ticketId", "commentId") `);
        // What tickets.aiCache held becomes shared results without an owner: every agent of the ticket
        // saw them. Only those made from the description as it is now; the rest were never shown again.
        const tickets: { id: string; workspaceId: string; description: string; aiCache: Record<string, { source?: unknown; result?: unknown }> }[] =
            await queryRunner.query(`SELECT id, "workspaceId", description, "aiCache" FROM tickets WHERE "aiCache" <> '{}'::jsonb`);
        for (const ticket of tickets) {
            for (const [key, entry] of Object.entries(ticket.aiCache ?? {})) {
                if (!entry || entry.source !== ticket.description || typeof entry.result !== "string") continue;
                const [kind, languageName] = key.split(":");
                const language = kind === "translate" ? LANGUAGES[languageName] : null;
                if (kind !== "improve" && !(kind === "translate" && language)) continue;
                await queryRunner.query(
                    `INSERT INTO "ticket_ai_results" ("id", "workspaceId", "ticketId", "userId", "kind", "language", "sourceHash", "result", "shared") VALUES ($1, $2, $3, NULL, $4, $5, $6, $7, true)`,
                    [ulid(), ticket.workspaceId, ticket.id, kind, language, createHash("sha256").update(ticket.description, "utf8").digest("hex"), entry.result],
                );
            }
        }
        await queryRunner.query(`ALTER TABLE "tickets" DROP COLUMN "aiCache"`);
        await queryRunner.query(`ALTER TABLE "ticket_ai_results" ADD CONSTRAINT "FK_c6d8380dfa37e6bad1a2555f407" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ticket_ai_results" ADD CONSTRAINT "FK_15038da28dee1b0a118a9377edf" FOREIGN KEY ("ticketId") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ticket_ai_results" ADD CONSTRAINT "FK_751990c60a88af5bc765ff6de9e" FOREIGN KEY ("commentId") REFERENCES "comments"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ticket_ai_results" ADD CONSTRAINT "FK_eae61b4b48577f7098dd043e479" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ticket_ai_results" DROP CONSTRAINT "FK_eae61b4b48577f7098dd043e479"`);
        await queryRunner.query(`ALTER TABLE "ticket_ai_results" DROP CONSTRAINT "FK_751990c60a88af5bc765ff6de9e"`);
        await queryRunner.query(`ALTER TABLE "ticket_ai_results" DROP CONSTRAINT "FK_15038da28dee1b0a118a9377edf"`);
        await queryRunner.query(`ALTER TABLE "ticket_ai_results" DROP CONSTRAINT "FK_c6d8380dfa37e6bad1a2555f407"`);
        await queryRunner.query(`ALTER TABLE "tickets" ADD "aiCache" jsonb NOT NULL DEFAULT '{}'`);
        // The shared results go back as they were kept; private ones never existed in that column
        const names = Object.fromEntries(Object.entries(LANGUAGES).map(([name, code]) => [code, name]));
        const shared: { ticketId: string; kind: string; language: string | null; result: string; description: string }[] = await queryRunner.query(
            `SELECT r."ticketId", r.kind, r.language, r.result, t.description FROM ticket_ai_results r JOIN tickets t ON t.id = r."ticketId" WHERE r.shared AND r."commentId" IS NULL ORDER BY r."createdAt"`,
        );
        for (const r of shared) {
            const key = r.language ? `${r.kind}:${names[r.language] ?? r.language}` : r.kind;
            await queryRunner.query(
                `UPDATE tickets SET "aiCache" = "aiCache" || jsonb_build_object($2::text, jsonb_build_object('source', $3::text, 'result', $4::text)) WHERE id = $1`,
                [r.ticketId, key, r.description, r.result],
            );
        }
        await queryRunner.query(`DROP INDEX "public"."IDX_2834e67f88ba352e142d77055d"`);
        await queryRunner.query(`DROP TABLE "ticket_ai_results"`);
    }

}
