import { MigrationInterface, QueryRunner } from "typeorm";

export class TableLayouts1796836491863 implements MigrationInterface {
    name = 'TableLayouts1796836491863'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "table_layouts" ("id" character varying NOT NULL, "userId" character varying NOT NULL, "tableKey" character varying(80) NOT NULL, "order" jsonb NOT NULL DEFAULT '[]', "widths" jsonb NOT NULL DEFAULT '{}', "hidden" jsonb NOT NULL DEFAULT '[]', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_f2c802eb2576a7b8658f5f082ea" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_1d6394b545673f90f620edd0bf" ON "table_layouts" ("userId", "tableKey") `);
        await queryRunner.query(`ALTER TABLE "table_layouts" ADD CONSTRAINT "FK_62a5a412b7fc703365daa1a7ce6" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "table_layouts" DROP CONSTRAINT "FK_62a5a412b7fc703365daa1a7ce6"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_1d6394b545673f90f620edd0bf"`);
        await queryRunner.query(`DROP TABLE "table_layouts"`);
    }

}
