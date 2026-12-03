import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { WorkspaceModel } from '../../../../workspace/infrastructure/typeorm/models/workspace.model';
import { RuleConditionSet, RuleAction } from '../../../domain/entities/email-rule';

@Entity('email_rules')
@Index('IDX_email_rules_workspace', ['workspaceId'])
export class EmailRuleModel {
  @PrimaryColumn()
  id!: string;

  @ManyToOne(() => WorkspaceModel, { onDelete: 'CASCADE' })
  workspace!: WorkspaceModel;

  @Column()
  workspaceId!: string;

  @Column()
  name!: string;

  @Column({ default: 0 })
  position!: number;

  @Column({ default: true })
  isActive!: boolean;

  @Column({ default: false })
  stopProcessing!: boolean;

  @Column({ type: 'jsonb', default: [] })
  mailboxIds!: string[];

  @Column({ type: 'jsonb', default: [] })
  conditions!: RuleConditionSet[];

  @Column({ type: 'jsonb', default: [] })
  actions!: RuleAction[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
