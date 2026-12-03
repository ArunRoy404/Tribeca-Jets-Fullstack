import { OpenToAccountant } from '../../common/decorators/access.decorator.js';
import { PasswordLinkService } from './password-link.service.js';
import { CheckPasswordLinkDto, SetPasswordLinkDto } from './dto/verification.dto.js';
import { AllowedWhilePasswordChangeRequired } from '../../common/decorators/password-change.decorator.js';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public } from '../../common/decorators/public.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { RateLimit } from '../../common/decorators/rate-limit.decorator.js';
import {
  PASSWORD_RESET_COOKIE,
  REFRESH_TOKEN_COOKIE,
  TWO_FACTOR_COOKIE,
} from '../../common/constants/auth.constants.js';
import { StorageService } from '../../core/storage/storage.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { AuthService } from './auth.service.js';
import { sessionContextOf, TokenService } from './token.service.js';
import { LoginDto } from './dto/login.dto.js';
import {
  ChangePasswordDto,
  SessionsQueryDto,
  SetTwoFactorDto,
  UpdateProfileDto,
} from './dto/account.dto.js';
import { describeUserAgent } from './user-agent.js';
import { toPrismaPagination } from '../../common/dto/pagination.dto.js';
import { paginate } from '../../common/types/api.types.js';
import {
  ForgotPasswordDto,
  ResetPasswordDto,
  VerifyCodeDto,
} from './dto/verification.dto.js';

/**
 * Endpoints map 1:1 onto the frontend's auth screens:
 *
 *   /sign-in                  -> POST /auth/login
 *   /sign-in/two-factor       -> POST /auth/two-factor/verify | /resend
 *   /sign-in/complete         -> (no call; session already established)
 *   /forgot-password          -> POST /auth/forgot-password
 *   /forgot-password/verify   -> POST /auth/forgot-password/verify | /resend
 *   /reset-password           -> POST /auth/reset-password
 *
 * Every step carries its state in httpOnly cookies, because each OTP screen
 * submits only a 6-digit code and has no hidden challenge field.
 */
@ApiTags('Auth')
@OpenToAccountant()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly passwordLinks: PasswordLinkService,
    private readonly tokens: TokenService,
    private readonly storage: StorageService,
    private readonly settingsService: SettingsService,
  ) {}

  // ---------------------------------------------------------------------------
  // Sign in
  // ---------------------------------------------------------------------------

  @Public()
  @RateLimit({ limit: 30, windowSeconds: 900 })
  @Post('set-password/check')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check a single-use password link' })
  async checkPasswordLink(@Body() dto: CheckPasswordLinkDto) {
    const row = await this.passwordLinks.check(dto.token);
    return { purpose: row.purpose, firstName: row.user.firstName };
  }

  @Public()
  @RateLimit({ limit: 10, windowSeconds: 900 })
  @Post('set-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set a password through an invitation or reset link' })
  async setPasswordLink(@Body() dto: SetPasswordLinkDto) {
    await this.passwordLinks.redeem(dto.token, dto.password);
    return { success: true };
  }

  @Public()
  // No request counter: only *failed* sign-ins are limited, by the company's
  // Settings › Rate Limiting, inside AuthService (15 Oct 2026). Counting every
  // request paused an office after five correct sign-ins.
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Sign in with email and password',
    description:
      'For accounts without two-factor, sets the session cookies and returns the profile. ' +
      'For accounts with two-factor, sets only a short-lived challenge cookie and returns ' +
      'requiresTwoFactor: true — no session exists until the code is verified. ' +
      'Only failed sign-ins are limited (Settings › Rate Limiting): the failure that reaches ' +
      'the limit, and every attempt during the pause, answers 429 saying how long it lasts. ' +
      'When SMTP is not configured outside production, the response also carries a ' +
      'devCode object holding the generated code, so the flow is usable without email.',
  })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const context = sessionContextOf(req);
    const user = await this.auth.validateCredentials(dto, context);

    if (user.twoFactorRequired) {
      const challenge = await this.auth.startTwoFactorChallenge(user, context, dto.rememberMe);
      this.tokens.setChallenge(
        res,
        'twoFactor',
        challenge.challengeToken,
        challenge.ttlMs,
      );

      return {
        requiresTwoFactor: true,
        email: challenge.maskedEmail,
        expiresInSeconds: Math.floor(challenge.ttlMs / 1000),
        // Present only while SMTP is unconfigured outside production.
        ...(challenge.devCode ? { devCode: challenge.devCode } : {}),
      };
    }

    await this.tokens.startSession(res, user, context, dto.rememberMe);

    return {
      requiresTwoFactor: false,
      user: await this.session(await this.auth.getProfile(user.id)),
    };
  }

  @Public()
  // Wrong guesses are limited per code (Settings › Rate Limiting), not per request.
  @Post('two-factor/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify the two-factor code and complete sign-in',
    description: 'Reads the challenge from the tj_2fa cookie; the body carries only the code.',
  })
  async verifyTwoFactor(
    @Body() dto: VerifyCodeDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const context = sessionContextOf(req);
    const challengeToken = req.cookies?.[TWO_FACTOR_COOKIE] as string | undefined;

    const { user, rememberMe } = await this.auth.verifyTwoFactor(challengeToken, dto.code, context);
    await this.tokens.startSession(res, user, context, rememberMe);

    return { user: await this.session(await this.auth.getProfile(user.id)) };
  }

  @Public()
  // Codes sent are limited per account by Settings › Rate Limiting — sending
  // real email is the abusable side of the flow.
  @Post('two-factor/resend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resend the two-factor code' })
  async resendTwoFactor(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const challengeToken = req.cookies?.[TWO_FACTOR_COOKIE] as string | undefined;
    const challenge = await this.auth.resendTwoFactorCode(challengeToken);

    this.tokens.setChallenge(
      res,
      'twoFactor',
      challenge.challengeToken,
      challenge.ttlMs,
    );

    return {
      email: challenge.maskedEmail,
      expiresInSeconds: Math.floor(challenge.ttlMs / 1000),
      ...(challenge.devCode ? { devCode: challenge.devCode } : {}),
    };
  }

  // ---------------------------------------------------------------------------
  // Session lifecycle
  // ---------------------------------------------------------------------------

  @Public()
  @RateLimit({ limit: 30, windowSeconds: 900 })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Rotate the session',
    description:
      'Issues a new token pair. Replaying an already-used token revokes every session for that user.',
  })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const presented = req.cookies?.[REFRESH_TOKEN_COOKIE] as string | undefined;
    const user = await this.tokens.rotateSession(
      res,
      presented,
      sessionContextOf(req),
    );
    return this.session(await this.auth.getProfile(user.id));
  }

  /**
   * The browser's activity ping: a person clicked or typed on this device.
   * Throttled there to one every couple of minutes, shared across tabs.
   *
   * Public like refresh, because the refresh cookie — scoped to `/api/auth`
   * — is what names the session, and an expired access token must not stop
   * a person who is actively working from being counted as active.
   */
  @Public()
  @RateLimit({ limit: 120, windowSeconds: 900 })
  @AllowedWhilePasswordChangeRequired()
  @Post('activity')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Record activity on this device',
    description:
      "Moves this session's last-active time to now, so the server's idle limit follows what the person does rather than when a token happened to be renewed. 401 when the session is gone, expired or already idle past the limit. No body.",
  })
  async activity(@Req() req: Request) {
    const presented = req.cookies?.[REFRESH_TOKEN_COOKIE] as string | undefined;
    if (!(await this.tokens.touchSession(presented))) {
      throw new UnauthorizedException('This session has ended. Please sign in again.');
    }
    return { active: true };
  }

  @Public()
  @AllowedWhilePasswordChangeRequired()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Sign out and revoke the refresh token' })
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const presented = req.cookies?.[REFRESH_TOKEN_COOKIE] as string | undefined;
    await this.tokens.endSession(res, presented);
  }

  @AllowedWhilePasswordChangeRequired()
  @Get('me')
  @ApiOperation({
    summary: 'Current user',
    description:
      'How the frontend learns who is signed in — the session token is httpOnly and unreadable by JavaScript. Carries `permissions` — the caller\'s own module permissions with their reach — so the UI can hide modules and actions they do not have.',
  })
  async me(@CurrentUser('id') userId: string, @Res({ passthrough: true }) res: Response) {
    const profile = await this.auth.getProfile(userId);
    // Keeps the proxy's routing hint in step with permissions an
    // administrator changed since this session began.
    this.tokens.writeModulesCookie(res, profile.access, profile.role);
    return this.session(profile);
  }

  /**
   * The idle policy the browser follows, from the company's Settings
   * (Security & Session) — never the frontend's own copy.
   */
  private sessionPolicy() {
    const settings = this.settingsService.current();
    return {
      // Off: the browser runs no timer (the API stops refusing idle sessions
      // too). The minutes still travel, for the warning's wording.
      idleLogoutEnabled: settings.idleLogoutEnabled,
      idleTimeoutMinutes: settings.idleTimeoutMinutes,
      idleWarningMinutes: settings.idleWarningMinutes,
      showIdleWarning: settings.showIdleWarning,
    };
  }

  /**
   * The `/auth/me` shape, built in one place so every My Account write can
   * answer with exactly what the session query caches.
   */
  private async session(profile: Awaited<ReturnType<AuthService['getProfile']>>) {
    const { avatarKey, access, ...rest } = profile;
    return {
      ...rest,
      // An upload URL from My Account; the legacy storage key only as a
      // fallback for a photo set before that existed.
      avatarUrl: profile.avatarUrl ?? (await this.storage.signedUrlOrNull(avatarKey)),
      /**
       * `timeZone` above belongs to this person. Null follows the company.
       * The browser uses both to offer a preference when its zone differs.
       */
      companyTimeZone: this.settingsService.current().companyTimeZone,
      /**
       * This person's own permissions (7 Oct 2026), as
       * `{ MODULE: { reach, actions } }`. A module that is absent has no
       * access: the sidebar hides it and the browser cannot open it. Same
       * caveat as below — it renders buttons; the API enforces.
       */
      permissions: access,
      /**
       * Session policy the browser has to honour, shipped from here for the
       * same reason the permissions are: a copy of the number in the
       * frontend's own env would drift from the server's the first time one
       * changed, and it would drift silently.
       *
       * `idleLogoutEnabled` says whether the app signs anyone out for
       * inactivity at all (Settings › Security & Session); while it is on,
       * `idleTimeoutMinutes` is how long the app may sit untouched before it
       * signs the user out. The browser keeps the precise timer; the API
       * refuses a refresh for a session that has demonstrably been idle past
       * it, so the two agree without either trusting the other.
       */
      session: this.sessionPolicy(),
    };
  }

  // ---------------------------------------------------------------------------
  // My Account — no permission decorator: every route acts only on the
  // caller's own row, which the session already identifies.
  // ---------------------------------------------------------------------------

  @Patch('me')
  @ApiOperation({
    summary: 'Update your own profile',
    description:
      'First name, last name, phone and photo (an upload URL from POST /uploads/image, or null). ' +
      'Time zone (an IANA name, or null to use the company default). ' +
      'Email, role and status are not accepted here. Answers with the same shape as GET /auth/me.',
  })
  async updateMe(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateProfileDto,
    @Req() req: Request,
  ) {
    return this.session(await this.auth.updateProfile(userId, dto, sessionContextOf(req)));
  }

  // A wrong current password follows the failed sign-in limit (AuthService).
  @AllowedWhilePasswordChangeRequired()
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Change your password',
    description:
      'Needs the current password. Signs out every other session; this one stays signed in.',
  })
  async changePassword(
    @CurrentUser('id') userId: string,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
  ) {
    const keep = await this.tokens.currentSessionId(userId, this.refreshCookie(req));
    const result = await this.auth.changePassword(userId, dto, keep, sessionContextOf(req));
    return { message: 'Your password has been changed.', ...result };
  }

  // A wrong current password follows the failed sign-in limit (AuthService).
  @Patch('two-factor')
  @ApiOperation({
    summary: 'Turn your own two-factor on or off',
    description: 'Needs the current password either way. Answers with the GET /auth/me shape.',
  })
  async setTwoFactor(
    @CurrentUser('id') userId: string,
    @Body() dto: SetTwoFactorDto,
    @Req() req: Request,
  ) {
    return this.session(await this.auth.setTwoFactor(userId, dto, sessionContextOf(req)));
  }

  @Get('sessions')
  @ApiOperation({
    summary: 'Your signed-in devices',
    description:
      'One row per live session — not revoked, not expired, not idle past the limit — most ' +
      'recently active first. `current` marks the device making this request.',
  })
  async sessions(
    @CurrentUser('id') userId: string,
    @Query() query: SessionsQueryDto,
    @Req() req: Request,
  ) {
    const { skip, take } = toPrismaPagination(query);
    const [{ rows, total }, currentId] = await Promise.all([
      this.tokens.listSessions(userId, skip, take),
      this.tokens.currentSessionId(userId, this.refreshCookie(req)),
    ]);
    const items = rows.map((row) => ({
      id: row.id,
      device: describeUserAgent(row.userAgent),
      ipAddress: row.ipAddress,
      signedInAt: row.sessionStartedAt,
      lastActiveAt: row.lastActiveAt,
      current: row.id === currentId,
    }));
    return paginate(items, total, query.page, query.limit);
  }

  @Post('sessions/revoke-others')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign out every other device' })
  async revokeOtherSessions(@CurrentUser('id') userId: string, @Req() req: Request) {
    const keep = await this.tokens.currentSessionId(userId, this.refreshCookie(req));
    return { signedOutSessions: await this.tokens.revokeOtherSessions(userId, keep) };
  }

  @Delete('sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Sign out one device',
    description:
      '404 for an id that is not one of your live sessions. Not for this device — use logout.',
  })
  async revokeSession(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<void> {
    if (id === (await this.tokens.currentSessionId(userId, this.refreshCookie(req)))) {
      throw new BadRequestException('That is this device. Use Sign out instead.');
    }
    if (!(await this.tokens.revokeOwnSession(userId, id))) {
      throw new NotFoundException('That session does not exist');
    }
  }

  private refreshCookie(req: Request): string | undefined {
    return req.cookies?.[REFRESH_TOKEN_COOKIE] as string | undefined;
  }

  // ---------------------------------------------------------------------------
  // Password reset
  // ---------------------------------------------------------------------------

  @Public()
  // Codes sent are limited per address by Settings › Rate Limiting.
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Request a password reset code',
    description:
      'Always succeeds, whether or not the address has an account, and always sets a ' +
      'challenge cookie — otherwise the endpoint would reveal which emails are registered.',
  })
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const challenge = await this.auth.startPasswordReset(
      dto.email,
      sessionContextOf(req),
    );

    this.tokens.setChallenge(
      res,
      'passwordReset',
      challenge.challengeToken,
      challenge.ttlMs,
    );

    return {
      message: 'If that email is registered, a reset code is on its way.',
      email: challenge.maskedEmail,
      expiresInSeconds: Math.floor(challenge.ttlMs / 1000),
      ...(challenge.devCode ? { devCode: challenge.devCode } : {}),
    };
  }

  @Public()
  // Wrong guesses are limited per code (Settings › Rate Limiting).
  @Post('forgot-password/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify the password reset code',
    description:
      'Unlocks the reset step. The password itself is set by POST /auth/reset-password.',
  })
  async verifyResetCode(@Body() dto: VerifyCodeDto, @Req() req: Request) {
    const challengeToken = req.cookies?.[PASSWORD_RESET_COOKIE] as
      | string
      | undefined;

    const { ttlMs } = await this.auth.verifyPasswordResetCode(
      challengeToken,
      dto.code,
    );

    return { verified: true, expiresInSeconds: Math.floor(ttlMs / 1000) };
  }

  @Public()
  // Codes sent are limited per account by Settings › Rate Limiting.
  @Post('forgot-password/resend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resend the password reset code' })
  async resendResetCode(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const challengeToken = req.cookies?.[PASSWORD_RESET_COOKIE] as
      | string
      | undefined;

    const challenge = await this.auth.resendPasswordResetCode(challengeToken);
    this.tokens.setChallenge(
      res,
      'passwordReset',
      challenge.challengeToken,
      challenge.ttlMs,
    );

    return {
      email: challenge.maskedEmail,
      expiresInSeconds: Math.floor(challenge.ttlMs / 1000),
      ...(challenge.devCode ? { devCode: challenge.devCode } : {}),
    };
  }

  @Public()
  // Reachable only with a verified code, which the code limits already guard.
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Set a new password',
    description:
      'Requires a verified reset challenge. Revokes every existing session on success.',
  })
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const challengeToken = req.cookies?.[PASSWORD_RESET_COOKIE] as
      | string
      | undefined;

    await this.auth.completePasswordReset(
      challengeToken,
      dto.newPassword,
      sessionContextOf(req),
    );

    this.tokens.clearChallenge(res, 'passwordReset');

    return { message: 'Your password has been changed. Please sign in.' };
  }
}
