import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { AvatarStyle } from '../../../../config/domain/enums/avatar-style.enum';
import { TicketOpenMode } from '../../../../config/domain/enums/ticket-open-mode.enum';

@Entity('workspaces')
@Index('IDX_workspaces_purge_at', ['purgeAt'])
// One domain, one workspace: the one that proved it its own (an unverified claim blocks nobody)
@Index('IDX_workspaces_verified_custom_domain', ['customDomain'], { unique: true, where: '"customDomainVerified" = true AND "customDomain" IS NOT NULL' })
// Trigram indexes on nameSearch and slugSearch, built by AddConfusableSearchText (gin_trgm_ops, which @Index cannot declare)
@Index('IDX_workspaces_name_search_trgm', { synchronize: false })
@Index('IDX_workspaces_slug_search_trgm', { synchronize: false })
export class WorkspaceModel {
  @PrimaryColumn()
  id!: string;

  @Column()
  name!: string;

  @Column({ unique: true })
  slug!: string;

  @Column({ default: '' })
  description!: string;

  /** The name folded for the administrators' search (shared/domain/search-text), kept by the repository. */
  @Column({ type: 'varchar', default: '' })
  nameSearch!: string;

  /** The slug folded the same way; apart from nameSearch because the slug only changes through changeSlug. */
  @Column({ type: 'varchar', default: '' })
  slugSearch!: string;

  @Column({ type: 'varchar', nullable: true })
  accountId!: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata!: Record<string, unknown> | null;

  @Column({ type: 'jsonb', nullable: true })
  slaPolicy!: Record<string, unknown> | null;


  @Column({ type: 'boolean', default: true })
  portalEnabled!: boolean;

  /** Whether an admin picked the default language kept in metadata (see Workspace.defaultLanguageChosen) */
  @Column({ type: 'boolean', default: false })
  defaultLanguageChosen!: boolean;

  @Column({ type: 'boolean', default: true })
  publicKbEnabled!: boolean;

  @Column({ type: 'varchar', nullable: true })
  customDomain!: string | null;

  @Column({ type: 'boolean', default: false })
  customDomainVerified!: boolean;

  @Column({ type: 'varchar', nullable: true })
  domainVerificationToken!: string | null;

  @Column({ type: 'int', default: 0 })
  customDomainCheckFailures!: number;

  @Column({ type: 'timestamptz', nullable: true })
  customDomainFailingSince!: Date | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  appName!: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  appSubtitle!: string | null;

  @Column({ type: 'varchar', nullable: true })
  logo!: string | null;

  @Column({ type: 'varchar', nullable: true })
  icon!: string | null;

  /** Null keeps the installation's avatar style. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  avatarStyle!: AvatarStyle | null;

  /** Null keeps the installation's choice of where tickets open. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  ticketOpenMode!: TicketOpenMode | null;

  /** Days a resolved ticket stays reopenable by its customer writing to it; 0: never. */
  @Column({ type: 'int', default: 14 })
  reopenWindowDays!: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;

  /**
   * Set when the workspace is deleted. Ordinary lookups skip it from then on (TypeORM soft
   * delete), so it is off everywhere until it is restored or purged.
   */
  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt!: Date | null;

  @Column({ type: 'varchar', nullable: true })
  deletedById!: string | null;

  /** When the deleted workspace is erased for good. */
  @Column({ type: 'timestamptz', nullable: true })
  purgeAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  purgeReminderSentAt!: Date | null;

  /** Suspended by a system administrator: off everywhere, with no purge date, until reactivated. */
  @Column({ type: 'timestamptz', nullable: true })
  suspendedAt!: Date | null;

  @Column({ type: 'varchar', nullable: true })
  suspendedById!: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  suspendedReason!: string | null;

  @Column({ type: 'boolean', default: false })
  suspendedWithOwner!: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  lastSuspensionStartedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastSuspensionEndedAt!: Date | null;
}
