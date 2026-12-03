import { Inject, Injectable } from '@nestjs/common';
import { EnvSecretCipher } from '../../../../shared/infrastructure/aes-secret-cipher';
import { TypeOrmUserRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-user.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { User } from '../../../../user/domain/entities/user';
import { UserAvatarSource } from '../../../../user/domain/enums/user-avatar-source.enum';
import { AvatarFetcher } from '../../../../user/domain/avatar-fetcher';
import { FetchMatrixUserAvatar } from '../../../domain/services/matrix-user-avatar-fetch';
import { FindMatrixDirectBot } from '../../../domain/services/matrix-direct-bot-find';
import { HttpMatrixClient } from '../../http/http-matrix-client';
import { TypeOrmMatrixBotRepository } from '../../typeorm/repositories/typeorm-matrix-bot.repository';
import { TypeOrmMatrixIdentityRepository } from '../../typeorm/repositories/typeorm-matrix-identity.repository';

/** The picture of the person's Matrix account, which the user module looks up under MATRIX_AVATAR_FETCHER. */
@Injectable()
export class MatrixAvatarFetcher implements AvatarFetcher {
  readonly source = UserAvatarSource.MATRIX;

  constructor(
    @Inject() private readonly identityRepository: TypeOrmMatrixIdentityRepository,
    @Inject() private readonly botRepository: TypeOrmMatrixBotRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject() private readonly client: HttpMatrixClient,
    @Inject() private readonly cipher: EnvSecretCipher,
  ) {}

  linked(user: User): Promise<boolean> {
    return this.service().linked(user.getId());
  }

  fetch(user: User, maxBytes: number): Promise<Buffer | null> {
    return this.service().execute({ userId: user.getId(), maxBytes });
  }

  private service(): FetchMatrixUserAvatar {
    const findBot = new FindMatrixDirectBot(this.botRepository, this.memberRepository, this.userRepository);
    return new FetchMatrixUserAvatar(this.identityRepository, findBot, this.client, this.cipher);
  }
}
