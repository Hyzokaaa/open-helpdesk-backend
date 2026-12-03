import { MigrationInterface, QueryRunner } from "typeorm";

export class AddEmailRuleConditionSets1795763004354 implements MigrationInterface {
    name = 'AddEmailRuleConditionSets1795763004354'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "email_rules" ADD "stopProcessing" boolean NOT NULL DEFAULT false`);

        // Rules used to run one at a time, the first match winning: the existing ones keep doing so
        await queryRunner.query(`UPDATE "email_rules" SET "stopProcessing" = true`);

        // Flat conditions (all required, one value each) become one set with a line per condition.
        // A blank value matched every email, so it simply drops out; order is kept.
        await queryRunner.query(`
            UPDATE "email_rules" r
            SET conditions = CASE WHEN jsonb_array_length(c.lines) = 0 THEN '[]'::jsonb
                                  ELSE jsonb_build_array(jsonb_build_object('allOf', c.lines)) END
            FROM (
                SELECT er.id,
                       COALESCE(
                           jsonb_agg(
                               jsonb_build_object('anyOf', jsonb_build_array(jsonb_build_object(
                                   'field', e.item->>'field',
                                   'operator', e.item->>'operator',
                                   'values', jsonb_build_array(btrim(e.item->>'value'))
                               )))
                               ORDER BY e.ord
                           ) FILTER (WHERE btrim(COALESCE(e.item->>'value', '')) <> ''),
                           '[]'::jsonb
                       ) AS lines
                FROM "email_rules" er
                CROSS JOIN LATERAL jsonb_array_elements(er.conditions) WITH ORDINALITY AS e(item, ord)
                WHERE jsonb_typeof(er.conditions) = 'array'
                  AND EXISTS (SELECT 1 FROM jsonb_array_elements(er.conditions) x WHERE x ? 'value')
                GROUP BY er.id
            ) c
            WHERE r.id = c.id`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Back to flat conditions: every line of every set, with its first alternative and first value.
        // Alternatives, extra values and extra sets have no flat form and are lost.
        await queryRunner.query(`
            UPDATE "email_rules" r
            SET conditions = COALESCE(c.flat, '[]'::jsonb)
            FROM (
                SELECT er.id,
                       jsonb_agg(jsonb_build_object(
                           'field', l.line->'anyOf'->0->>'field',
                           'operator', l.line->'anyOf'->0->>'operator',
                           'value', COALESCE(l.line->'anyOf'->0->'values'->>0, '')
                       ) ORDER BY s.sord, l.lord) AS flat
                FROM "email_rules" er
                CROSS JOIN LATERAL jsonb_array_elements(er.conditions) WITH ORDINALITY AS s(item, sord)
                CROSS JOIN LATERAL jsonb_array_elements(s.item->'allOf') WITH ORDINALITY AS l(line, lord)
                WHERE jsonb_typeof(er.conditions) = 'array'
                GROUP BY er.id
            ) c
            WHERE r.id = c.id`);
        await queryRunner.query(`ALTER TABLE "email_rules" DROP COLUMN "stopProcessing"`);
    }

}
