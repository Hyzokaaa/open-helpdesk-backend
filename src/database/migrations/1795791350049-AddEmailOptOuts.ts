import { MigrationInterface, QueryRunner } from "typeorm";

export class AddEmailOptOuts1795791350049 implements MigrationInterface {
    name = 'AddEmailOptOuts1795791350049'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD "emailsDisabled" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "workspace_members" ADD "emailsDisabled" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "workspace_members" ADD "emailsDisabledReason" jsonb`);

        // Rule actions written as free text before 1.41 kept the name typed ("Automated") instead of the
        // id, so they never worked. Each name that matches exactly one row of the rule's workspace
        // (ignoring case and spaces around) becomes its id; anything else is left as it was, and the
        // editor shows it as not found for an admin to pick.
        const tables: Record<string, string> = {
            'set-organization': 'organizations',
            'set-department': 'departments',
            'set-category': 'ticket_categories',
            'add-tags': 'tags',
        };
        const rules: { id: string; workspaceId: string; actions: { type: string; value?: string }[] }[] =
            await queryRunner.query(`SELECT id, "workspaceId", actions FROM email_rules`);
        for (const rule of rules) {
            let changed = false;
            const actions = [];
            for (const action of rule.actions ?? []) {
                const table = tables[action.type];
                if (!table || !action.value) { actions.push(action); continue; }
                const deleted = table === 'organizations' || table === 'departments' ? ' AND "deletedAt" IS NULL' : '';
                const values = action.type === 'add-tags' ? action.value.split(',') : [action.value];
                const mapped: string[] = [];
                for (const raw of values.map((v) => v.trim()).filter(Boolean)) {
                    const byId = await queryRunner.query(`SELECT id FROM ${table} WHERE id = $1 AND "workspaceId" = $2${deleted}`, [raw, rule.workspaceId]);
                    if (byId.length > 0) { mapped.push(raw); continue; }
                    const byName = await queryRunner.query(
                        `SELECT id FROM ${table} WHERE lower(btrim(name)) = lower(btrim($1)) AND "workspaceId" = $2${deleted}`,
                        [raw, rule.workspaceId],
                    );
                    if (byName.length === 1) { mapped.push(byName[0].id); changed = true; } else mapped.push(raw);
                }
                actions.push({ ...action, value: mapped.join(',') });
            }
            if (changed) await queryRunner.query(`UPDATE email_rules SET actions = $1 WHERE id = $2`, [JSON.stringify(actions), rule.id]);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workspace_members" DROP COLUMN "emailsDisabledReason"`);
        await queryRunner.query(`ALTER TABLE "workspace_members" DROP COLUMN "emailsDisabled"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "emailsDisabled"`);
    }

}
