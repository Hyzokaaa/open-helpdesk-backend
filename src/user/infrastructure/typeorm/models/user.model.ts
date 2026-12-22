import { TicketOpenMode } from '../../../../config/domain/enums/ticket-open-mode.enum';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UserSignupSource } from '../../../domain/user-signup-source';

@Entity('users')
// Trigram index on searchText, built by AddConfusableSearchText (gin_trgm_ops, which @Index cannot declare)
@Index('IDX_users_search_text_trgm', { synchronize: false })
export class UserModel {
  @PrimaryColumn()
  id!: string;

  @Column({ unique: true })
  email!: string;

  @Column()
  password!: string;

  @Column()
  firstName!: string;

  @Column()
  lastName!: string;

  /** Full name and email folded for the administrators' search (shared/domain/search-text), kept by the repository. */
  @Column({ type: 'text', default: '' })
  searchText!: string;

  @Column({ default: true })
  isActive!: boolean;

  /** Why a system administrator suspended the account; null unless it is suspended. */
  @Column({ type: 'varchar', length: 500, nullable: true })
  suspendedReason!: string | null;

  /** Whether the account was active when it was suspended, to give it back on reactivation; null unless suspended. */
  @Column({ type: 'boolean', nullable: true })
  activeBeforeSuspension!: boolean | null;

  @Column({ default: false })
  isSystemAdmin!: boolean;

  @Column({ default: false })
  isEmailVerified!: boolean;

  @Column({ default: 'en' })
  language!: string;

  /** Whether the person changed it in Preferences (see User.languageChosen) */
  @Column({ type: 'boolean', default: false })
  languageChosen!: boolean;

  @Column({ default: 'system' })
  theme!: string;

  @Column({ default: 'DD/MM/YYYY' })
  dateFormat!: string;

  @Column({ default: 'auto' })
  timezone!: string;

  /** Null keeps the workspace's, or the installation's, choice of where tickets open. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  ticketOpenMode!: TicketOpenMode | null;

  @Column({ default: false })
  autoCreated!: boolean;

  @Column({ default: false })
  emailsDisabled!: boolean;

  @Column({ type: 'varchar', nullable: true, default: null })
  authProvider!: string | null;

  @Column({ type: 'varchar', nullable: true, default: null })
  avatarKey!: string | null;

  @Column({ type: 'varchar', nullable: true, default: null })
  signupMethod!: string | null;

  @Column({ type: 'jsonb', nullable: true, default: null })
  signupSource!: UserSignupSource | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
