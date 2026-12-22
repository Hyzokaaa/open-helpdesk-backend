import { MigrationInterface, QueryRunner } from "typeorm";

export class TicketAssignees1797491883896 implements MigrationInterface {
    name = 'TicketAssignees1797491883896'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "tickets" DROP CONSTRAINT "FK_4f127f7c92139971ec4cbbe0bd5"`);
        await queryRunner.query(`CREATE TABLE "ticket_assignees" ("ticketId" character varying NOT NULL, "userId" character varying, "teamId" character varying, "position" integer NOT NULL, CONSTRAINT "CHK_ticket_assignees_one" CHECK (("userId" IS NULL) <> ("teamId" IS NULL)), CONSTRAINT "PK_e543576f545a4c78c6d35ff3326" PRIMARY KEY ("ticketId", "position"))`);
        await queryRunner.query(`CREATE INDEX "IDX_ticket_assignees_team" ON "ticket_assignees" ("teamId") `);
        await queryRunner.query(`CREATE INDEX "IDX_ticket_assignees_user" ON "ticket_assignees" ("userId") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_ticket_assignees_team" ON "ticket_assignees" ("ticketId", "teamId") WHERE "teamId" IS NOT NULL`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_ticket_assignees_user" ON "ticket_assignees" ("ticketId", "userId") WHERE "userId" IS NOT NULL`);
        // Every ticket keeps whoever it had: its one assignee becomes the first of its list
        await queryRunner.query(`INSERT INTO "ticket_assignees" ("ticketId", "userId", "teamId", "position") SELECT "id", "assigneeId", NULL, 0 FROM "tickets" WHERE "assigneeId" IS NOT NULL`);
        await queryRunner.query(`ALTER TABLE "tickets" DROP COLUMN "assigneeId"`);
        await queryRunner.query(`ALTER TABLE "ticket_assignees" ADD CONSTRAINT "FK_a63790b1f474a7febb1dc157756" FOREIGN KEY ("ticketId") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ticket_assignees" ADD CONSTRAINT "FK_72f81ea82845928a9a6f039175d" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ticket_assignees" ADD CONSTRAINT "FK_1f0ff9f2a9d9e0644e7f7256bea" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ticket_assignees" DROP CONSTRAINT "FK_1f0ff9f2a9d9e0644e7f7256bea"`);
        await queryRunner.query(`ALTER TABLE "ticket_assignees" DROP CONSTRAINT "FK_72f81ea82845928a9a6f039175d"`);
        await queryRunner.query(`ALTER TABLE "ticket_assignees" DROP CONSTRAINT "FK_a63790b1f474a7febb1dc157756"`);
        await queryRunner.query(`ALTER TABLE "tickets" ADD "assigneeId" character varying`);
        // Back to one assignee: the first agent of each list (teams cannot be kept)
        await queryRunner.query(`UPDATE "tickets" t SET "assigneeId" = a."userId" FROM (SELECT DISTINCT ON ("ticketId") "ticketId", "userId" FROM "ticket_assignees" WHERE "userId" IS NOT NULL ORDER BY "ticketId", "position") a WHERE a."ticketId" = t."id"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_ticket_assignees_user"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_ticket_assignees_team"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ticket_assignees_user"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ticket_assignees_team"`);
        await queryRunner.query(`DROP TABLE "ticket_assignees"`);
        await queryRunner.query(`ALTER TABLE "tickets" ADD CONSTRAINT "FK_4f127f7c92139971ec4cbbe0bd5" FOREIGN KEY ("assigneeId") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

}
