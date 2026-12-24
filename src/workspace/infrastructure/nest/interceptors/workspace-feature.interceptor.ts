import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { AccessDeniedError } from '../../../../shared/domain/errors';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { WorkspaceFeature, WorkspaceFeatureUnavailableError } from '../../../domain/workspace-features';
import { STAFF_ROLES } from '../../../domain/workspace-people';
import { TypeOrmWorkspaceRepository } from '../../typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../typeorm/repositories/typeorm-workspace-member.repository';
import { REQUIRED_FEATURE, WITHOUT_FEATURE } from '../decorators/requires-feature.decorator';
import { WorkspaceFeatureAccess } from '../services/workspace-feature-access';

/**
 * Refuses the routes of a feature (@RequiresFeature) in a workspace that does not have it, system
 * administrators included: what they set up there would not work either. An interceptor and not a guard
 * so that whatever stops a request first (signing in, a suspended or read-only workspace, an
 * extension's own guards) still says so first. Before the body is validated and before the handler.
 */
@Injectable()
export class WorkspaceFeatureInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly features: WorkspaceFeatureAccess,
    private readonly workspaces: TypeOrmWorkspaceRepository,
    private readonly members: TypeOrmWorkspaceMemberRepository,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    if (this.features.limited && context.getType() === 'http') await this.check(context);
    return next.handle();
  }

  private async check(context: ExecutionContext): Promise<void> {
    const targets = [context.getHandler(), context.getClass()];
    const feature = this.reflector.getAllAndOverride<WorkspaceFeature | undefined>(REQUIRED_FEATURE, targets);
    if (!feature || this.reflector.get<string | undefined>(WITHOUT_FEATURE, context.getHandler())) return;

    const request = context.switchToHttp().getRequest();
    const user = request.user as AuthUser | undefined;
    const workspaceId = await this.workspaceOf(request, user);
    // No such workspace: the route itself says so
    if (!workspaceId) return;

    try {
      await this.features.ensureAvailable(workspaceId, feature);
    } catch (error) {
      if (!(error instanceof WorkspaceFeatureUnavailableError)) throw error;
      // What a workspace has is for those who work in it: anyone else is refused as always
      if (user?.isSystemAdmin || user?.apiKeyId) throw error;
      const member = user ? await this.members.findByWorkspaceAndUser(workspaceId, user.userId) : null;
      if (member && !member.suspended && STAFF_ROLES.includes(member.role)) throw error;
      throw new AccessDeniedError('You cannot do this in this workspace');
    }
  }

  private async workspaceOf(request: any, user: AuthUser | undefined): Promise<string | null> {
    if (user?.apiKeyId) return user.workspaceId ?? null;
    const slug = request.params?.slug ?? request.body?.workspaceSlug;
    if (typeof slug !== 'string' || !slug) return null;
    return (await this.workspaces.findBySlug(slug))?.getId() ?? null;
  }
}
