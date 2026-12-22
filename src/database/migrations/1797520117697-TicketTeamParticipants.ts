import { MigrationInterface, QueryRunner } from "typeorm";

export class TicketTeamParticipants1797520117697 implements MigrationInterface {
    name = 'TicketTeamParticipants1797520117697'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "ticket_team_participants" ("id" character varying NOT NULL, "ticketId" character varying NOT NULL, "teamId" character varying NOT NULL, "role" character varying NOT NULL DEFAULT 'follower', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_e656308be25931fd723b1901178" UNIQUE ("ticketId", "teamId"), CONSTRAINT "PK_25c3600a397494c0eff8dfdb63c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_ticket_team_participants_team" ON "ticket_team_participants" ("teamId") `);
        await queryRunner.query(`ALTER TABLE "ticket_team_participants" ADD CONSTRAINT "FK_e967bb7d36fd47a172b1d85f532" FOREIGN KEY ("ticketId") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ticket_team_participants" ADD CONSTRAINT "FK_b5736394519f8a1582d0e1c46fe" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ticket_team_participants" DROP CONSTRAINT "FK_b5736394519f8a1582d0e1c46fe"`);
        await queryRunner.query(`ALTER TABLE "ticket_team_participants" DROP CONSTRAINT "FK_e967bb7d36fd47a172b1d85f532"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ticket_team_participants_team"`);
        await queryRunner.query(`DROP TABLE "ticket_team_participants"`);
    }

}
