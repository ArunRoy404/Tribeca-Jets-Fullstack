import { describe, expect, it, vi } from 'vitest';
import argon2 from 'argon2';
import { AuthService } from './auth.service.js';

function setup(status = 'ACTIVE') {
  const user = { id: 'person', email: 'probe@example.com', role: 'BROKER', firstName: 'Sam',
    status, passwordHash: 'hash', twoFactorEnabled: false };
  const prisma: any = { user: { findFirst: vi.fn().mockResolvedValue(user), update: vi.fn().mockResolvedValue(user),
    findFirstOrThrow: vi.fn().mockResolvedValue(user) },
    refreshToken: { updateMany: vi.fn().mockResolvedValue({ count: 2 }) },
    verificationCode: { update: vi.fn() } };
  prisma.$transaction = vi.fn(async (ops) => Promise.all(ops));
  const audit = { record: vi.fn() };
  const mail = { sendPasswordChangedNotice: vi.fn() };
  const verification = { requireVerified: vi.fn().mockResolvedValue({ id: 'code', userId: user.id }) };
  const throttle = { signInKey: vi.fn(), assertOpen: vi.fn(), clear: vi.fn() };
  const auth = new AuthService(prisma, audit as never, mail as never, verification as never, {} as never, {} as never, throttle as never);
  return { auth, prisma, audit, user };
}

describe('B9 existing password flows', () => {
  it('keeps legacy first-sign-in activation', async () => {
    const { auth, prisma, audit } = setup('INVITED');
    const verify = vi.spyOn(argon2, 'verify').mockResolvedValue(true);
    await auth.validateCredentials({ email: 'probe@example.com', password: 'LegacySecret123!', rememberMe: false }, {});
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'person' }, data: { status: 'ACTIVE' } });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'user.invitation_accepted', metadata: expect.objectContaining({ via: 'first_sign_in' }) }));
    verify.mockRestore();
  });
  it('clears the flag with the signed-in password update', async () => {
    const { auth, prisma } = setup();
    vi.spyOn(auth, 'assertPassword').mockResolvedValue({ id: 'person', email: 'probe@example.com', firstName: 'Sam', passwordHash: 'hash' } as never);
    const verify = vi.spyOn(argon2, 'verify').mockResolvedValue(false);
    await auth.changePassword('person', { currentPassword: 'OldSecret123!', newPassword: 'NewSecret123!', confirmPassword: 'NewSecret123!' }, 'this-session', {});
    expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ passwordChangeRequired: false }) }));
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'person', revokedAt: null, id: { not: 'this-session' } } }));
    verify.mockRestore();
  });
  it('clears the flag in the unchanged code reset flow, without lifting suspension', async () => {
    const { auth, prisma } = setup('SUSPENDED');
    const verify = vi.spyOn(argon2, 'verify').mockResolvedValue(false);
    await auth.completePasswordReset('code-challenge', 'NewSecret123!', {});
    const data = prisma.user.update.mock.calls[0][0].data;
    expect(data.passwordChangeRequired).toBe(false);
    expect(data).not.toHaveProperty('status');
    verify.mockRestore();
  });
});
