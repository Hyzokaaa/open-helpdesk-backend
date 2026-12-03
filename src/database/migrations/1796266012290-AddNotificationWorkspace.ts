import { MigrationInterface, QueryRunner } from "typeorm";

export class AddNotificationWorkspace1796266012290 implements MigrationInterface {
    name = 'AddNotificationWorkspace1796266012290'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "notifications" ADD "workspaceId" character varying`);
        // The notifications written before: their workspace, found by the slug they kept (slugs are unique)
        await queryRunner.query(`UPDATE "notifications" n SET "workspaceId" = w."id" FROM "workspaces" w WHERE w."slug" = n."workspaceSlug" AND n."workspaceId" IS NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_64eed7df65ee1d10acb4899d4f" ON "notifications" ("userId", "workspaceId", "isRead") `);
        await queryRunner.query(`ALTER TABLE "notifications" ADD CONSTRAINT "FK_0252715141cc24f79871554e249" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "notifications" DROP CONSTRAINT "FK_0252715141cc24f79871554e249"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_64eed7df65ee1d10acb4899d4f"`);
        await queryRunner.query(`ALTER TABLE "notifications" DROP COLUMN "workspaceId"`);
    }

}
