import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { AppConfigService } from '../../config/config.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { UserStatus } from '../../generated/prisma/enums.js';
import { AuthService } from './auth.service.js';
import { TokenService } from './token.service.js';
import { passwordSchema } from './dto/verification.dto.js';

export const INVALID_PASSWORD_LINK = 'This link has expired or was already used';
type LinkPurpose = 'INVITATION' | 'PASSWORD_LINK';
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/** One mechanism for invitations and administrator password resets. Raw tokens
 * leave this service once, for the queued email only. */
@Injectable()
export class PasswordLinkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly tokens: TokenService,
  ) {}

  url(token: string): string {
    return `${this.config.webAppUrl.replace(/\/$/, '')}/set-password?token=${encodeURIComponent(token)}`;
  }

  /** Serialises issuance/redemption for one user, including concurrent resends. */
  private async lock(tx: Prisma.TransactionClient, userId: string) {
    await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE`;
  }

  async issue(userId: string, purpose: LinkPurpose, tx?: Prisma.TransactionClient): Promise<string> {
    if (!tx) return this.prisma.$transaction((client) => this.issue(userId, purpose, client));
    await this.lock(tx, userId);
    const now = new Date();
    await tx.verificationCode.updateMany({
      where: { userId, purpose, consumedAt: null }, data: { consumedAt: now },
    });
    const token = randomBytes(32).toString('base64url');
    await tx.verificationCode.create({ data: {
      userId, purpose, codeHash: null, challengeHash: hash(token),
      expiresAt: new Date(now.getTime() + (purpose === 'INVITATION' ? 7 * 24 : 24) * 60 * 60 * 1000),
    } });
    return token;
  }

  async check(token: string, tx: Prisma.TransactionClient = this.prisma) {
    const row = await tx.verificationCode.findFirst({
      where: {
        challengeHash: hash(token), purpose: { in: ['INVITATION', 'PASSWORD_LINK'] },
        codeHash: null, consumedAt: null, expiresAt: { gt: new Date() }, user: { deletedAt: null },
      },
      select: { id: true, userId: true, purpose: true, user: { select: { firstName: true } } },
    });
    if (!row) throw new BadRequestException(INVALID_PASSWORD_LINK);
    return row;
  }

  async redeem(token: string, password: string): Promise<void> {
    passwordSchema.parse(password);
    // Hash outside the transaction so Argon2 does not hold a database lock.
    const passwordHash = await AuthService.hashPassword(password);
    await this.prisma.$transaction(async (tx) => {
      const candidate = await this.check(token, tx);
      await this.lock(tx, candidate.userId);
      const row = await this.check(token, tx);
      // Atomic claim also protects against a second redemption of this row.
      const claimed = await tx.verificationCode.updateMany({
        where: { id: row.id, consumedAt: null, expiresAt: { gt: new Date() } },
        data: { consumedAt: new Date() },
      });
      if (!claimed.count) throw new BadRequestException(INVALID_PASSWORD_LINK);
      const user = await tx.user.findUniqueOrThrow({ where: { id: row.userId }, select: { status: true } });
      const accepted = row.purpose === 'INVITATION' && user.status === UserStatus.INVITED;
      await tx.user.update({ where: { id: row.userId }, data: {
        passwordHash, passwordChangeRequired: false, updatedById: row.userId,
        ...(accepted ? { status: UserStatus.ACTIVE } : {}),
      } });
      await this.tokens.revokeAllForUser(row.userId, tx);
      if (accepted || row.purpose === 'PASSWORD_LINK') {
        await tx.auditLog.create({ data: {
          actorId: row.userId, entityType: 'User', entityId: row.userId,
          action: accepted ? 'user.invitation_accepted' : 'user.password_reset',
          metadata: { via: accepted ? 'link' : 'admin_link' },
        } });
      }
    });
  }
}
