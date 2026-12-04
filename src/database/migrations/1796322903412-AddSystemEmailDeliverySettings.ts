import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSystemEmailDeliverySettings1796322903412 implements MigrationInterface {
    name = 'AddSystemEmailDeliverySettings1796322903412'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "system_email_delivery_settings" ("id" character varying NOT NULL, "checkRecipientDomain" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_82c8a1f30bea8b06b45ae7d9b4e" PRIMARY KEY ("id"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "system_email_delivery_settings"`);
    }

}
