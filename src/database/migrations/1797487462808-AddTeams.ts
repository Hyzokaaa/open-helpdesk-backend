import { MigrationInterface, QueryRunner } from "typeorm";

export class AddTeams1797487462808 implements MigrationInterface {
    name = 'AddTeams1797487462808'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "teams" ("id" character varying NOT NULL, "name" character varying NOT NULL, "description" character varying, "workspaceId" character varying NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_7e5523774a38b08a6236d322403" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_teams_workspace" ON "teams" ("workspaceId") `);
        await queryRunner.query(`CREATE TABLE "team_members" ("id" character varying NOT NULL, "teamId" character varying NOT NULL, "userId" character varying NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_b2f17b533905e0a94390c5e2208" UNIQUE ("teamId", "userId"), CONSTRAINT "PK_ca3eae89dcf20c9fd95bf7460aa" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "department_teams" ("id" character varying NOT NULL, "departmentId" character varying NOT NULL, "teamId" character varying NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_3d55d321754314b9905a5c9dbf8" UNIQUE ("departmentId", "teamId"), CONSTRAINT "PK_22d27e77d42e53539523fcb5899" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "teams" ADD CONSTRAINT "FK_3ca5ec3f5558bcfb54c76a1ef23" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "team_members" ADD CONSTRAINT "FK_6d1c8c7f705803f0711336a5c33" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "team_members" ADD CONSTRAINT "FK_0a72b849753a046462b4c5a8ec2" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "department_teams" ADD CONSTRAINT "FK_69e381d48ffc1966aba661dedcc" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "department_teams" ADD CONSTRAINT "FK_2202e3a15d29b8d672dd75da99f" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "department_teams" DROP CONSTRAINT "FK_2202e3a15d29b8d672dd75da99f"`);
        await queryRunner.query(`ALTER TABLE "department_teams" DROP CONSTRAINT "FK_69e381d48ffc1966aba661dedcc"`);
        await queryRunner.query(`ALTER TABLE "team_members" DROP CONSTRAINT "FK_0a72b849753a046462b4c5a8ec2"`);
        await queryRunner.query(`ALTER TABLE "team_members" DROP CONSTRAINT "FK_6d1c8c7f705803f0711336a5c33"`);
        await queryRunner.query(`ALTER TABLE "teams" DROP CONSTRAINT "FK_3ca5ec3f5558bcfb54c76a1ef23"`);
        await queryRunner.query(`DROP TABLE "department_teams"`);
        await queryRunner.query(`DROP TABLE "team_members"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_teams_workspace"`);
        await queryRunner.query(`DROP TABLE "teams"`);
    }

}
