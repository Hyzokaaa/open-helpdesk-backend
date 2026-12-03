import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { DomainError } from '../../../../shared/domain/errors';
import { StorageService } from '../../../../shared/domain/storage-service';
import { STORAGE_SERVICE } from '../../../../shared/shared.module';
import { AvatarFetcher, MATRIX_AVATAR_FETCHER } from '../../../domain/avatar-fetcher';
import { UserAvatarSource } from '../../../domain/enums/user-avatar-source.enum';
import { ImportUserAvatar } from '../../../domain/services/user-avatar-import';
import { SetUserAvatar } from '../../../domain/services/user-avatar-set';
import { GravatarAvatarFetcher } from '../../avatar/gravatar-avatar-fetcher';
import { TypeOrmUserRepository } from '../../typeorm/repositories/typeorm-user.repository';

/**
 * The services an avatar can be imported from, put together once at start: the Matrix one comes from
 * the Matrix module (MATRIX_AVATAR_FETCHER), which depends on this one and so cannot be imported.
 */
@Injectable()
export class AvatarImportService implements OnModuleInit {
  private readonly logger = new Logger(AvatarImportService.name);
  private sources: AvatarFetcher[] = [new GravatarAvatarFetcher()];

  constructor(
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly moduleRef: ModuleRef,
  ) {}

  onModuleInit(): void {
    try {
      this.sources = [...this.sources, this.moduleRef.get<AvatarFetcher>(MATRIX_AVATAR_FETCHER, { strict: false })];
    } catch {
      // Without the Matrix module, avatars are imported from the other services only
    }
  }

  fetchers(): AvatarFetcher[] {
    return this.sources;
  }

  importer(): ImportUserAvatar {
    return new ImportUserAvatar(this.userRepository, new SetUserAvatar(this.userRepository, this.storage), this.sources);
  }

  /**
   * Imports their picture from that service if they have no avatar yet, in the background: the
   * sign-in or link that asked for it neither waits for it nor fails with it.
   */
  importIfMissingLater(userId: string, source: UserAvatarSource): void {
    this.importer().execute({ userId, source, onlyIfMissing: true }).catch((error: Error) => {
      // A service without a picture for them is the usual case, not worth a warning
      const log = error instanceof DomainError && error.code === 'avatar-source-empty' ? 'debug' : 'warn';
      this.logger[log](`Avatar import from ${source} for user ${userId} skipped: ${error.message}`);
    });
  }
}
