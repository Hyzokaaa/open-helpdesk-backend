import { CanActivate, ExecutionContext, HttpException, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { WORKSPACE_REACTIVATED_EVENT, WORKSPACE_SUSPENDED_EVENT } from '../../../domain/suspension-events';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { TypeOrmWorkspaceRepository } from '../../typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../typeorm/repositories/typeorm-workspace-member.repository';

/**
 * How long an answer is kept. This process forgets it at once on a suspension or reactivation;
 * other instances of the API, if any, within this.
 */
const CACHE_MS = 10_000;
/** 423 Locked: the workspace exists but is off (Nest has no name for it) */
const LOCKED = 423;

/** What a member of a suspended workspace gets, for the app to show its own screen instead of an error */
export class WorkspaceSuspendedException extends HttpException {
  /** `forMember`: said as it is, with the reason; otherwise only that it is not available */
  constructor(reason: string | null, forMember = true) {
    super(
      forMember
        ? { statusCode: LOCKED, code: 'workspace-suspended', message: 'This workspace is suspended', reason }
        : { statusCode: LOCKED, code: 'workspace-suspended', message: 'This workspace is not available', reason: null },
      LOCKED,
    );
  }
}

/**
 * Turns away every request to a suspended workspace's routes (those with a `:slug`): the app, the
 * portal, the public knowledge base, analytics. System administrators pass, to look into it and
 * reactivate it. Routes without a slug reach the workspace by id, and the repository already does
 * not find a suspended one there (API keys, portal links, invitations).
 */
@Injectable()
export class WorkspaceSuspensionGuard implements CanActivate {
  private readonly cache = new Map<string, { id: string | null; reason: string | null; suspended: boolean; at: number }>();

  constructor(
    private readonly workspaces: TypeOrmWorkspaceRepository,
    private readonly members: TypeOrmWorkspaceMemberRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const request = context.switchToHttp().getRequest();
    const slug: unknown = request.params?.slug;
    if (typeof slug !== 'string' || !slug) return true;
    const user = request.user as AuthUser | undefined;
    if (user?.isSystemAdmin) return true;

    const state = await this.stateOf(slug);
    if (!state.suspended) return true;
    // The reason is for its members; anyone else (the portal's visitors, other people signed in)
    // only learns that it is not available
    const isMember = !!user && !!state.id && !!(await this.members.findByWorkspaceAndUser(state.id, user.userId));
    throw new WorkspaceSuspendedException(state.reason, isMember);
  }

  /** Suspended or back: answered from the database again (the event names the workspace by id, not slug) */
  @OnEvent(WORKSPACE_SUSPENDED_EVENT)
  @OnEvent(WORKSPACE_REACTIVATED_EVENT)
  forget(): void {
    this.cache.clear();
  }

  private async stateOf(slug: string): Promise<{ id: string | null; suspended: boolean; reason: string | null }> {
    const cached = this.cache.get(slug);
    if (cached && Date.now() - cached.at < CACHE_MS) return cached;
    const workspace = await this.workspaces.findBySlug(slug);
    const state = { id: workspace?.getId() ?? null, suspended: !!workspace?.isSuspended(), reason: workspace?.suspendedReason ?? null, at: Date.now() };
    if (this.cache.size > 5000) this.cache.clear();
    this.cache.set(slug, state);
    return state;
  }
}
