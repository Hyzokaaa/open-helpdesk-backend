import { MigrationInterface, QueryRunner } from "typeorm";

export class AddNameTranslations1795752070473 implements MigrationInterface {
    name = 'AddNameTranslations1795752070473'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ticket_statuses" ADD "nameLanguage" character varying(10)`);
        await queryRunner.query(`ALTER TABLE "ticket_statuses" ADD "translations" jsonb NOT NULL DEFAULT '{}'`);
        await queryRunner.query(`ALTER TABLE "ticket_categories" ADD "nameLanguage" character varying(10)`);
        await queryRunner.query(`ALTER TABLE "ticket_categories" ADD "translations" jsonb NOT NULL DEFAULT '{}'`);

        // Untouched built-in statuses (no name yet): written in the workspace's language when the
        // app has it (else in English), with every language's name as their translations.
        await queryRunner.query(`
            WITH built_in(behaviour, translations) AS (VALUES
                ('open', '{"en":"Open","es":"Abierto"}'::jsonb),
                ('pending', '{"en":"Assigned","es":"Asignado"}'::jsonb),
                ('in-progress', '{"en":"In Progress","es":"En Progreso"}'::jsonb),
                ('waiting', '{"en":"Waiting on customer","es":"Esperando al cliente"}'::jsonb),
                ('resolved', '{"en":"Resolved","es":"Resuelto"}'::jsonb),
                ('discarded', '{"en":"Discarded","es":"Descartado"}'::jsonb)
            ),
            target AS (
                SELECT s.id, b.translations,
                    CASE WHEN b.translations ? split_part(lower(w.metadata->>'defaultLanguage'), '-', 1)
                        THEN split_part(lower(w.metadata->>'defaultLanguage'), '-', 1) ELSE 'en' END AS lang
                FROM "ticket_statuses" s
                JOIN built_in b ON b.behaviour = s.behaviour::text
                JOIN "workspaces" w ON w.id = s."workspaceId"
                WHERE s.name IS NULL AND s."isSystem" = true
            )
            UPDATE "ticket_statuses" s
            SET name = t.translations->>t.lang, "nameLanguage" = t.lang, translations = t.translations
            FROM target t WHERE s.id = t.id`);
        // Anything still without a name keeps its behaviour as one, so the column can be required
        await queryRunner.query(`UPDATE "ticket_statuses" SET name = behaviour::text WHERE name IS NULL`);

        // Seeded categories nobody renamed: written in English, with every language's name
        await queryRunner.query(`
            UPDATE "ticket_categories" c
            SET "nameLanguage" = 'en', translations = d.translations
            FROM (VALUES
                ('bug', 'Bug', '{"en":"Bug","es":"Error"}'::jsonb),
                ('feature-request', 'Feature Request', '{"en":"Feature Request","es":"Solicitud de función"}'::jsonb),
                ('issue', 'Issue', '{"en":"Issue","es":"Incidencia"}'::jsonb),
                ('task', 'Task', '{"en":"Task","es":"Tarea"}'::jsonb)
            ) AS d(slug, name, translations)
            WHERE c.slug = d.slug AND c.name = d.name`);

        await queryRunner.query(`ALTER TABLE "ticket_statuses" ALTER COLUMN "name" SET NOT NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ticket_statuses" ALTER COLUMN "name" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "ticket_categories" DROP COLUMN "translations"`);
        await queryRunner.query(`ALTER TABLE "ticket_categories" DROP COLUMN "nameLanguage"`);
        await queryRunner.query(`ALTER TABLE "ticket_statuses" DROP COLUMN "translations"`);
        await queryRunner.query(`ALTER TABLE "ticket_statuses" DROP COLUMN "nameLanguage"`);
    }

}
