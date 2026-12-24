import { Module } from "@nestjs/common";
import { APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { EventEmitterModule } from "@nestjs/event-emitter";
import { ThrottlerModule, ThrottlerGuard } from "@nestjs/throttler";
import { ScheduleModule } from "@nestjs/schedule";
import { GLOBAL_THROTTLE } from "./shared/nest/throttling/throttle.constants";
import { JwtAuthGuard } from "./shared/nest/guards/jwt-auth.guard";
import { ApiKeyAuthGuard } from "./shared/nest/guards/api-key-auth.guard";
import { EmailVerifiedGuard } from "./shared/nest/guards/email-verified.guard";
import { SharedModule } from "./shared/shared.module";
import { UserModule } from "./user/user.module";
import { OnboardingModule } from './onboarding/onboarding.module';
import { WorkspaceModule } from "./workspace/workspace.module";
import { WorkspaceFeaturesModule } from "./workspace/workspace-features.module";
import { WorkspaceFeatureInterceptor } from "./workspace/infrastructure/nest/interceptors/workspace-feature.interceptor";
import { WorkspaceSuspensionGuard } from "./workspace/infrastructure/nest/guards/workspace-suspension.guard";
import { RealtimeModule } from "./realtime/realtime.module";
import { TagModule } from "./tag/tag.module";
import { DepartmentModule } from "./department/department.module";
import { TeamModule } from "./team/team.module";
import { TicketNoticesModule } from "./ticket/ticket-notices.module";
import { OrganizationModule } from "./organization/organization.module";
import { ProjectModule } from "./project/project.module";
import { TicketModule } from "./ticket/ticket.module";
import { TicketStatusSettingsModule } from "./ticket-status/ticket-status-settings.module";
import { CommentModule } from "./comment/comment.module";
import { AttachmentModule } from "./attachment/attachment.module";
import { NotificationModule } from "./notification/notification.module";
import { NoticeModule } from "./notification/notice.module";
import { TableLayoutModule } from "./table-layout/table-layout.module";
import { EmailModule } from "./email/email.module";
import { AccountModule } from "./account/account.module";
import { AuditLogModule } from "./audit-log/audit-log.module";
import { CannedResponseModule } from "./canned-response/canned-response.module";
import { CustomFieldModule } from "./custom-field/custom-field.module";
import { EmailRuleModule } from "./email-rule/email-rule.module";
import { ReportModule } from "./report/report.module";
import { CsatModule } from "./csat/csat.module";
import { MailboxModule } from "./mailbox/mailbox.module";
import { EmailInboundModule } from "./email-inbound/email-inbound.module";
import { ApiKeyModule } from "./api-key/api-key.module";
import { DeletedItemsModule } from './deleted-items/deleted-items.module';
import { AbuseAlertModule } from './abuse-alert/abuse-alert.module';
import { WebhookModule } from "./webhook/webhook.module";
import { MatrixModule } from "./matrix/matrix.module";
import { ApiModule } from "./api/api.module";
import { AIModule } from "./ai/ai.module";
import { KnowledgeBaseModule } from "./knowledge-base/knowledge-base.module";
import { CoreConfigModule } from "./config/config.module";
import { HealthController } from "./health.controller";
import { ChangelogController } from "./changelog/changelog.controller";
import { AuditLogController } from "./audit-log/infrastructure/nest/controllers/audit-log.controller";
import { AdminAuditLogController } from "./audit-log/infrastructure/nest/controllers/admin-audit-log.controller";
import { AuditRetentionController } from "./audit-log/infrastructure/nest/controllers/audit-retention.controller";
import { WidgetController } from "./shared/infrastructure/nest/controllers/widget.controller";
@Module({
  controllers: [HealthController, ChangelogController, AuditLogController, AdminAuditLogController, AuditRetentionController, WidgetController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: ApiKeyAuthGuard },
    { provide: APP_GUARD, useClass: EmailVerifiedGuard },
    // After the sign-in guards, so system administrators can be let through
    { provide: APP_GUARD, useClass: WorkspaceSuspensionGuard },
    // After every guard, an extension's too: features this workspace does not have
    { provide: APP_INTERCEPTOR, useClass: WorkspaceFeatureInterceptor },
  ],
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot({ throttlers: [GLOBAL_THROTTLE] }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: "postgres",
        host: config.get("DB_HOST", "localhost"),
        port: config.get("DB_PORT", 5432),
        username: config.get("DB_USER", "postgres"),
        password: config.get("DB_PASSWORD", "postgres"),
        database: config.get("DB_NAME", "open_helpdesk"),
        autoLoadEntities: true,
        synchronize: config.get("DB_SYNCHRONIZE", "false") === "true",
        migrationsRun: config.get("DB_RUN_MIGRATIONS", "true") === "true",
        // Required by migrations that opt out of the transaction to build
        // indexes CONCURRENTLY: the default "all" mode rejects the override.
        migrationsTransactionMode: "each",
        migrations: [__dirname + "/database/migrations/*{.ts,.js}"],
      }),
    }),
    SharedModule,
    UserModule,
    OnboardingModule,
    WorkspaceModule,
    WorkspaceFeaturesModule,
    RealtimeModule,
    TagModule,
    DepartmentModule,
    TeamModule,
    TicketNoticesModule,
    OrganizationModule,
    ProjectModule,
    TicketModule,
    TicketStatusSettingsModule,
    CommentModule,
    AttachmentModule,
    NotificationModule,
    NoticeModule,
    TableLayoutModule,
    EmailModule,
    AccountModule,
    AuditLogModule,
    CannedResponseModule,
    EmailRuleModule,
    CustomFieldModule,
    ReportModule,
    CsatModule,
    MailboxModule,
    EmailInboundModule,
    ApiKeyModule,
    WebhookModule,
    DeletedItemsModule,
    AbuseAlertModule,
    MatrixModule,
    ApiModule,
    AIModule,
    KnowledgeBaseModule,
    CoreConfigModule,
  ],
})
export class AppModule {}
