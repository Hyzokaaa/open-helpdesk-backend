import { MigrationInterface, QueryRunner } from "typeorm";

export class WorkspaceSenderMailbox1795968956685 implements MigrationInterface {
    name = 'WorkspaceSenderMailbox1795968956685'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workspace_email_senders" ADD "mailboxId" character varying`);
        await queryRunner.query(`ALTER TABLE "workspace_email_senders" ADD CONSTRAINT "FK_da6a210440d8c8607c6e650aae1" FOREIGN KEY ("mailboxId") REFERENCES "mailboxes"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workspace_email_senders" DROP CONSTRAINT "FK_da6a210440d8c8607c6e650aae1"`);
        await queryRunner.query(`ALTER TABLE "workspace_email_senders" DROP COLUMN "mailboxId"`);
    }

}
