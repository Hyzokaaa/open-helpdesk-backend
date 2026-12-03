import { DataSource } from 'typeorm';
import { StoredSecretColumn, StoredSecretStore } from '../../domain/plain-secrets-encrypt';

/** The stored secrets read and replaced with plain SQL: the tables belong to several modules. */
export class SqlStoredSecretStore implements StoredSecretStore {
  constructor(private readonly dataSource: DataSource) {}

  async values(target: StoredSecretColumn): Promise<Array<{ id: string; value: string }>> {
    return this.dataSource.query(`SELECT "id", "${target.column}" AS "value" FROM "${target.table}" WHERE "${target.column}" IS NOT NULL AND "${target.column}" <> ''`);
  }

  async replace(target: StoredSecretColumn, id: string, from: string, to: string): Promise<boolean> {
    const result: [unknown[], number] = await this.dataSource.query(
      `UPDATE "${target.table}" SET "${target.column}" = $1 WHERE "id" = $2 AND "${target.column}" = $3`,
      [to, id, from],
    );
    return result[1] > 0;
  }
}
