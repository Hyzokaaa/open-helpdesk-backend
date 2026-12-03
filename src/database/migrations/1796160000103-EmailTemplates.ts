import { MigrationInterface, QueryRunner } from "typeorm";

export class EmailTemplates1796160000103 implements MigrationInterface {
    name = 'EmailTemplates1796160000103'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "workspace_email_settings" ("workspaceId" character varying NOT NULL, "phone" character varying(200), "website" character varying(200), "hours" jsonb NOT NULL DEFAULT '{}', "mailboxesWithOwnTemplates" jsonb NOT NULL DEFAULT '[]', "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_846e90d4d63bf2368642b05bf9d" PRIMARY KEY ("workspaceId"))`);
        await queryRunner.query(`CREATE TABLE "email_templates" ("id" character varying NOT NULL, "workspaceId" character varying NOT NULL, "mailboxId" character varying, "kind" character varying(40) NOT NULL, "lang" character varying(10) NOT NULL, "subject" text, "headline" text, "body" text, "before" text, "after" text, "updatedById" character varying, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_06c564c515d8cdb40b6f3bfbbb4" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_email_templates_lookup" ON "email_templates" ("workspaceId", "kind", "mailboxId") `);
        await queryRunner.query(`ALTER TABLE "workspace_email_settings" ADD CONSTRAINT "FK_846e90d4d63bf2368642b05bf9d" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "email_templates" ADD CONSTRAINT "FK_93410ad916c187a18569e944a55" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "email_templates" ADD CONSTRAINT "FK_166059e9aa1362925f457d44b94" FOREIGN KEY ("mailboxId") REFERENCES "mailboxes"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "email_templates" DROP CONSTRAINT "FK_166059e9aa1362925f457d44b94"`);
        await queryRunner.query(`ALTER TABLE "email_templates" DROP CONSTRAINT "FK_93410ad916c187a18569e944a55"`);
        await queryRunner.query(`ALTER TABLE "workspace_email_settings" DROP CONSTRAINT "FK_846e90d4d63bf2368642b05bf9d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_email_templates_lookup"`);
        await queryRunner.query(`DROP TABLE "email_templates"`);
        await queryRunner.query(`DROP TABLE "workspace_email_settings"`);
    }

}
