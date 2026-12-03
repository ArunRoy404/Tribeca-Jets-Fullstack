import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { AppConfigService } from '../../config/config.service.js';
import { VerificationPurpose } from '../../generated/prisma/enums.js';
import { SettingsService } from '../settings/settings.service.js';

export interface IssuedChallenge {
  /** Opaque token for the httpOnly flow cookie. */
  challengeToken: string;
  /** Plaintext code for delivery to its target. Never returned to the browser. */
  code: string;
  expiresAt: Date;
}

export interface VerifiedChallenge {
  id: string;
  userId: string;
  /** Two-factor: the "Remember me" chosen at sign-in. */
  rememberMe: boolean;
  target: string | null;
}

const expiredChallenge = () => new BadRequestException('This verification session has expired. Please start again.');

/**
 * Issues and verifies the 6-digit codes behind two-factor sign-in and
 * password reset.
 *
 * Both the code and the challenge token are stored hashed. The challenge token
 * lives in an httpOnly cookie, which binds a flow to one browser: the OTP
 * screens have no hidden challenge field, and a code phished onto another
 * device is unusable without that cookie.
 */
@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly settings: SettingsService,
  ) {}

  private hash(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }

  /**
   * Cryptographically random 6-digit code.
   *
   * `randomInt` rather than `Math.random()`: this is a credential, and
   * `Math.random` is predictable from prior outputs.
   */
  private generateCode(): string {
    return randomInt(0, 1_000_000).toString().padStart(6, '0');
  }

  private ttlMinutesFor(purpose: VerificationPurpose): number {
    return purpose === VerificationPurpose.TWO_FACTOR || purpose === VerificationPurpose.WHATSAPP_LINK
      ? this.config.verification.twoFactorTtlMinutes
      : this.config.verification.passwordResetTtlMinutes;
  }

  /**
   * Issues a code, invalidating any earlier outstanding one for the same user
   * and purpose so only the newest code is ever live — otherwise "Resend"
   * would widen the guessing surface with every click.
   */
  async issue(
    userId: string,
    purpose: VerificationPurpose,
    context: { ipAddress?: string | null; userAgent?: string | null; target?: string } = {},
    rememberMe = false,
  ): Promise<IssuedChallenge> {
    const ttlMinutes = this.ttlMinutesFor(purpose);
    const code = this.generateCode();
    const challengeToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);

    await this.prisma.$transaction([
      this.prisma.verificationCode.updateMany({
        where: { userId, purpose, consumedAt: null },
        data: { consumedAt: new Date() },
      }),
      this.prisma.verificationCode.create({
        data: {
          userId,
          purpose,
          codeHash: this.hash(code),
          challengeHash: this.hash(challengeToken),
          expiresAt,
          ipAddress: context.ipAddress ?? null,
          userAgent: context.userAgent ?? null,
          target: purpose === VerificationPurpose.WHATSAPP_LINK ? context.target ?? null : null,
          rememberMe,
        },
      }),
    ]);

    return { challengeToken, code, expiresAt };
  }

  /**
   * Re-issues a code for an in-flight challenge, returning a fresh challenge
   * token so the caller can refresh the cookie.
   *
   * `beforeIssue` runs with the account's email before anything changes — the
   * code-sending limit — so a refused resend leaves the current code live.
   */
  async resend(
    challengeToken: string | undefined,
    purpose: VerificationPurpose,
    beforeIssue?: (email: string) => Promise<void>,
  ): Promise<IssuedChallenge & { userId: string; email: string; firstName: string }> {
    const record = await this.loadActive(challengeToken, purpose);
    await beforeIssue?.(record.user.email);

    const issued = await this.issue(
      record.userId,
      purpose,
      { ipAddress: record.ipAddress, userAgent: record.userAgent },
      record.rememberMe,
    );

    return {
      ...issued,
      userId: record.userId,
      email: record.user.email,
      firstName: record.user.firstName,
    };
  }

  private async loadActive(
    challengeToken: string | undefined,
    purpose: VerificationPurpose,
    ownerId?: string,
  ) {
    // Same error for missing, unknown, expired and consumed: none of these
    // should tell a caller which of them happened.
    const expired = expiredChallenge();

    if (!challengeToken) throw expired;

    const record = await this.prisma.verificationCode.findUnique({
      where: { challengeHash: this.hash(challengeToken) },
      include: {
        user: { select: { id: true, email: true, firstName: true, status: true, deletedAt: true } },
      },
    });

    if (
      !record ||
      record.purpose !== purpose ||
      (ownerId !== undefined && record.userId !== ownerId) ||
      record.consumedAt ||
      record.expiresAt.getTime() < Date.now() ||
      !record.user ||
      record.user.deletedAt
    ) {
      throw expired;
    }

    return record;
  }

  /**
   * Checks a submitted code against an in-flight challenge.
   *
   * Password reset marks the challenge verified until the password is set.
   * The other flows consume it on success.
   */
  async verify(
    challengeToken: string | undefined,
    code: string,
    purpose: VerificationPurpose,
    ownerId?: string,
  ): Promise<VerifiedChallenge> {
    const record = await this.loadActive(challengeToken, purpose, ownerId);
    // Settings › Rate Limiting — null is "Never": a code is not burned by
    // wrong guesses, and only its expiry ends it.
    const maxAttempts = (await this.settings.read()).codeAttemptLimit ?? Infinity;

    if (record.attempts >= maxAttempts) {
      await this.prisma.verificationCode.update({
        where: { id: record.id },
        data: { consumedAt: new Date() },
      });
      throw new BadRequestException(
        'Too many incorrect attempts. Please request a new code.',
      );
    }

    if (!record.codeHash || !this.codeMatches(record.codeHash, code)) {
      const attempts = record.attempts + 1;
      await this.prisma.verificationCode.update({
        where: { id: record.id },
        data: { attempts },
      });

      const remaining = maxAttempts - attempts;
      if (remaining === Infinity) {
        throw new BadRequestException('Incorrect code.');
      }
      if (remaining <= 0) {
        this.logger.warn(
          `Verification code exhausted for user ${record.userId} (${purpose})`,
        );
        throw new BadRequestException(
          'Too many incorrect attempts. Please request a new code.',
        );
      }

      throw new BadRequestException(
        `Incorrect code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      );
    }

    if (purpose === VerificationPurpose.PASSWORD_RESET) {
      // Reset still needs the new password, so the record stays open but is
      // re-stamped with the shorter post-verification window.
      await this.prisma.verificationCode.update({
        where: { id: record.id },
        data: {
          verifiedAt: new Date(),
          expiresAt: new Date(
            Date.now() +
              this.config.verification.passwordResetWindowMinutes * 60_000,
          ),
        },
      });
    } else if (purpose === VerificationPurpose.WHATSAPP_LINK) {
      // Claim the link once, even when the browser submits two requests.
      const now = new Date();
      const { count } = await this.prisma.verificationCode.updateMany({
        where: {
          id: record.id,
          consumedAt: null,
          expiresAt: { gte: now },
          ...(Number.isFinite(maxAttempts) ? { attempts: { lt: maxAttempts } } : {}),
        },
        data: { consumedAt: now },
      });
      if (!count) throw expiredChallenge();
    } else {
      await this.prisma.verificationCode.update({
        where: { id: record.id },
        data: { consumedAt: new Date() },
      });
    }

    return { id: record.id, userId: record.userId, rememberMe: record.rememberMe, target: record.target };
  }

  /**
   * Loads a password-reset challenge that has already passed code
   * verification, for the final set-password step.
   */
  async requireVerified(
    challengeToken: string | undefined,
    purpose: VerificationPurpose,
  ): Promise<VerifiedChallenge> {
    const record = await this.loadActive(challengeToken, purpose);

    if (!record.verifiedAt) {
      throw new BadRequestException(
        'This verification session has expired. Please start again.',
      );
    }

    return { id: record.id, userId: record.userId, rememberMe: record.rememberMe, target: record.target };
  }

  async consume(id: string): Promise<void> {
    await this.prisma.verificationCode.update({
      where: { id },
      data: { consumedAt: new Date() },
    });
  }

  async cancel(challengeToken: string, purpose: VerificationPurpose): Promise<void> {
    await this.prisma.verificationCode.updateMany({
      where: { challengeHash: this.hash(challengeToken), purpose, consumedAt: null },
      data: { consumedAt: new Date() },
    });
  }

  /** Constant-time comparison; a timing oracle would leak the code digit by digit. */
  private codeMatches(storedHash: string, submitted: string): boolean {
    const a = Buffer.from(storedHash);
    const b = Buffer.from(this.hash(submitted));
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }
}
