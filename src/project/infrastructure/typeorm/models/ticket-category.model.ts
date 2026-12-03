import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { WorkspaceModel } from '../../../../workspace/infrastructure/typeorm/models/workspace.model';

@Entity('ticket_categories')
@Index('IDX_ticket_categories_workspace', ['workspaceId'])
export class TicketCategoryModel {
  @PrimaryColumn()
  id!: string;

  @Column()
  name!: string;

  /** The language the name is written in. */
  @Column({ type: 'varchar', length: 10, nullable: true })
  nameLanguage!: string | null;

  /** The name in other languages, by language code; empty for one an admin wrote. */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  translations!: Record<string, string>;

  @Column()
  slug!: string;

  @Column({ default: 'blue' })
  color!: string;

  @ManyToOne(() => WorkspaceModel, { onDelete: 'CASCADE' })
  workspace!: WorkspaceModel;

  @Column()
  workspaceId!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
