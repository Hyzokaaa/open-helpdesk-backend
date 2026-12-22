import { MigrationInterface, QueryRunner } from "typeorm";
import { searchText, userSearchText } from "../../shared/domain/search-text";

const BATCH = 1000;

/**
 * Search with look-alike letters treated as one (VINTED finds VlNTED): the folded name and slug of
 * each workspace and the folded name and email of each person, filled here with the same function
 * the repositories keep them with (shared/domain/search-text), and indexed by trigrams so "contains"
 * searches can use the index. Written by hand: the trigram indexes cannot be declared in the models.
 *
 * pg_trgm ships with PostgreSQL (contrib) and is a trusted extension, so the database owner can
 * create it without being a superuser.
 */
export class AddConfusableSearchText1797848066069 implements MigrationInterface {
    name = 'AddConfusableSearchText1797848066069'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
        await queryRunner.query(`ALTER TABLE "workspaces" ADD "nameSearch" character varying NOT NULL DEFAULT ''`);
        await queryRunner.query(`ALTER TABLE "workspaces" ADD "slugSearch" character varying NOT NULL DEFAULT ''`);
        await queryRunner.query(`ALTER TABLE "users" ADD "searchText" text NOT NULL DEFAULT ''`);

        // Every row, deleted and suspended workspaces included
        const workspaces: { id: string; name: string; slug: string }[] = await queryRunner.query(`SELECT "id", "name", "slug" FROM "workspaces"`);
        for (let i = 0; i < workspaces.length; i += BATCH) {
            const batch = workspaces.slice(i, i + BATCH);
            await queryRunner.query(
                `UPDATE "workspaces" w SET "nameSearch" = v."nameSearch", "slugSearch" = v."slugSearch"
                 FROM unnest($1::varchar[], $2::varchar[], $3::varchar[]) AS v("id", "nameSearch", "slugSearch")
                 WHERE w."id" = v."id"`,
                [batch.map((w) => w.id), batch.map((w) => searchText(w.name)), batch.map((w) => searchText(w.slug))],
            );
        }

        const users: { id: string; firstName: string; lastName: string; email: string }[] = await queryRunner.query(
            `SELECT "id", "firstName", "lastName", "email" FROM "users"`,
        );
        for (let i = 0; i < users.length; i += BATCH) {
            const batch = users.slice(i, i + BATCH);
            await queryRunner.query(
                `UPDATE "users" u SET "searchText" = v."searchText"
                 FROM unnest($1::varchar[], $2::text[]) AS v("id", "searchText")
                 WHERE u."id" = v."id"`,
                [batch.map((u) => u.id), batch.map((u) => userSearchText(u.firstName, u.lastName, u.email))],
            );
        }

        await queryRunner.query(`CREATE INDEX "IDX_workspaces_name_search_trgm" ON "workspaces" USING gin ("nameSearch" gin_trgm_ops)`);
        await queryRunner.query(`CREATE INDEX "IDX_workspaces_slug_search_trgm" ON "workspaces" USING gin ("slugSearch" gin_trgm_ops)`);
        await queryRunner.query(`CREATE INDEX "IDX_users_search_text_trgm" ON "users" USING gin ("searchText" gin_trgm_ops)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_users_search_text_trgm"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_workspaces_slug_search_trgm"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_workspaces_name_search_trgm"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "searchText"`);
        await queryRunner.query(`ALTER TABLE "workspaces" DROP COLUMN "slugSearch"`);
        await queryRunner.query(`ALTER TABLE "workspaces" DROP COLUMN "nameSearch"`);
        // pg_trgm stays: other objects may use it by now
    }

}
