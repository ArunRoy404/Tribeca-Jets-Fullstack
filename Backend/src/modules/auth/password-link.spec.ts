import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import argon2 from 'argon2';
import { PasswordLinkService, INVALID_PASSWORD_LINK } from './password-link.service.js';
import { AuthService } from './auth.service.js';
import { passwordSchema, setPasswordLinkSchema } from './dto/verification.dto.js';

function setup() {
  const rows: any[] = [];
  const user = { id: 'person', deletedAt: null, status: 'INVITED', passwordChangeRequired: true };
  const tx: any = {
    $queryRaw: vi.fn(),
    user: {
      findUniqueOrThrow: vi.fn(async () => user),
      update: vi.fn(async ({ data }) => Object.assign(user, data)),
    },
    verificationCode: {
      create: vi.fn(async ({ data }) => { const row = { ...data, id: `link-${rows.length}`, consumedAt: null }; rows.push(row); return row; }),
      findFirst: vi.fn(async ({ where }) => {
        const row = rows.find((r) => r.challengeHash === where.challengeHash && !r.consumedAt &&
          r.expiresAt > where.expiresAt.gt && !user.deletedAt && r.codeHash === null && where.purpose.in.includes(r.purpose));
        return row ? { ...row, user: { firstName: 'Sam' } } : null;
      }),
      updateMany: vi.fn(async ({ where, data }) => {
        const matching = rows.filter((r) => !r.consumedAt && (!where.id || where.id === r.id) &&
          (!where.userId || where.userId === r.userId) && (!where.purpose || where.purpose === r.purpose) &&
          (!where.expiresAt || r.expiresAt > where.expiresAt.gt));
        matching.forEach((row) => Object.assign(row, data)); return { count: matching.length };
      }),
    },
    auditLog: { create: vi.fn() },
  };
  const prisma = { ...tx, $transaction: vi.fn(async (fn) => fn(tx)) };
  const tokens = { revokeAllForUser: vi.fn() };
  const service = new PasswordLinkService(prisma as never, { webAppUrl: 'https://desk.example.com' } as never, tokens as never);
  return { service, tx, tokens, rows, user };
}

describe('single-use password links', () => {
  beforeEach(() => vi.restoreAllMocks());
  it.each([['INVITATION', 7 * 24], ['PASSWORD_LINK', 24]] as const)('stores only the SHA-256 hash of %s, with the right lifetime', async (purpose, hours) => {
    const { service, rows } = setup();
    const start = Date.now();
    const token = await service.issue('person', purpose);
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    expect(rows[0]).toMatchObject({ challengeHash: createHash('sha256').update(token).digest('hex'), codeHash: null });
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(rows[0].expiresAt.getTime() - start).toBeGreaterThanOrEqual(hours * 3600000);
    expect(service.url(token)).toBe(`https://desk.example.com/set-password?token=${token}`);
  });
  it.each(['unknown', 'expired', 'consumed', 'deleted'] as const)('check and redeem return the same error for %s', async (state) => {
    const { service, rows, user, tx, tokens } = setup();
    const token = await service.issue('person', 'INVITATION');
    if (state === 'expired') rows[0].expiresAt = new Date(0);
    if (state === 'consumed') rows[0].consumedAt = new Date();
    if (state === 'deleted') user.deletedAt = new Date() as never;
    const input = state === 'unknown' ? 'unknown' : token;
    await expect(service.check(input)).rejects.toThrow(INVALID_PASSWORD_LINK);
    vi.spyOn(AuthService, 'hashPassword').mockResolvedValue('new-hash');
    await expect(service.redeem(input, 'NewSecret123!')).rejects.toThrow(INVALID_PASSWORD_LINK);
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(tokens.revokeAllForUser).not.toHaveBeenCalled();
  });
  it('resending kills the old link, keeping the other purpose separate', async () => {
    const { service } = setup();
    const old = await service.issue('person', 'INVITATION');
    const reset = await service.issue('person', 'PASSWORD_LINK');
    const fresh = await service.issue('person', 'INVITATION');
    await expect(service.check(old)).rejects.toThrow(INVALID_PASSWORD_LINK);
    expect(await service.check(fresh)).toMatchObject({ purpose: 'INVITATION' });
    expect(await service.check(reset)).toMatchObject({ purpose: 'PASSWORD_LINK' });
  });
  it.each(['INVITATION', 'PASSWORD_LINK'] as const)('redeems %s once, clears the flag and revokes every device in the transaction', async (purpose) => {
    const { service, rows, user, tokens, tx } = setup();
    const token = await service.issue('person', purpose);
    await service.redeem(token, 'NewSecret123!');
    expect(await argon2.verify((user as any).passwordHash, 'NewSecret123!')).toBe(true);
    expect(user.passwordChangeRequired).toBe(false);
    expect(user.status).toBe(purpose === 'INVITATION' ? 'ACTIVE' : 'INVITED');
    expect(rows[0].consumedAt).toBeInstanceOf(Date);
    expect(tokens.revokeAllForUser).toHaveBeenCalledWith('person', tx);
    const event = tx.auditLog.create.mock.calls[0][0].data;
    expect(event).toMatchObject({ action: purpose === 'INVITATION' ? 'user.invitation_accepted' : 'user.password_reset',
      metadata: { via: purpose === 'INVITATION' ? 'link' : 'admin_link' } });
    expect(JSON.stringify(event)).not.toContain(token);
    expect(JSON.stringify(event)).not.toContain('NewSecret123!');
    await expect(service.redeem(token, 'AnotherSecret123!')).rejects.toThrow(INVALID_PASSWORD_LINK);
  });
  it('leaves an account suspended after a reset link was sent', async () => {
    const { service, user } = setup();
    user.status = 'ACTIVE';
    const token = await service.issue('person', 'PASSWORD_LINK');
    user.status = 'SUSPENDED';
    await service.redeem(token, 'NewSecret123!');
    expect(user.status).toBe('SUSPENDED');
  });
  it('rechecks after acquiring the user lock and rejects a lost atomic claim', async () => {
    const { service, tx } = setup();
    const token = await service.issue('person', 'INVITATION');
    tx.verificationCode.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.redeem(token, 'NewSecret123!')).rejects.toThrow(INVALID_PASSWORD_LINK);
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(tx.verificationCode.findFirst).toHaveBeenCalledTimes(2);
  });
  it('validates bounded tokens and the shared password policy', () => {
    expect(setPasswordLinkSchema.safeParse({ token: 'x'.repeat(129), password: 'NewSecret123!' }).success).toBe(false);
    expect(passwordSchema.safeParse('short').success).toBe(false);
  });
});
