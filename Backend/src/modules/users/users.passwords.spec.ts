import { describe, expect, it, vi } from 'vitest';
import { UsersService } from './users.service.js';
import { inviteUserSchema, updateUserSchema } from './dto/user.dto.js';
import { Action, Module, allowedActions, defaultGrants, resolveAccess } from '../../common/authorization/access.js';
import { UserRole } from '../../generated/prisma/enums.js';

const actor = { id: 'admin', email: 'admin@example.com', role: UserRole.SUPER_ADMIN, access: resolveAccess(UserRole.SUPER_ADMIN, null) };
function setup(status = 'ACTIVE', role: UserRole = UserRole.BROKER) {
  const target = { id: 'person', email: 'probe@example.com', firstName: 'Sam', status, role, passwordChangeRequired: false };
  const prisma: any = { user: {
    findFirst: vi.fn().mockResolvedValue(target), findUnique: vi.fn().mockResolvedValue(null),
    updateMany: vi.fn(async () => { const count = target.passwordChangeRequired ? 0 : 1; target.passwordChangeRequired = true; return { count }; }),
    create: vi.fn(async ({ data }) => ({ ...data, id: 'person', commissionPercentage: null, commissionAmount: null })),
  }, auditLog: { create: vi.fn() } };
  prisma.$transaction = vi.fn(async (fn) => fn(prisma));
  const audit = { record: vi.fn() };
  const mail = { driverName: 'log', sendInvitation: vi.fn(), sendPasswordResetLink: vi.fn() };
  const links = { issue: vi.fn().mockResolvedValue('raw-secret'), url: vi.fn().mockReturnValue('https://desk.example.com/set-password?token=raw-secret') };
  const tokens = { revokeAllForUser: vi.fn() };
  const service = new UsersService(prisma, audit as never, mail as never, {} as never, links as never, tokens as never);
  return { service, prisma, audit, mail, links, tokens, target };
}

describe('B9 user security', () => {
  it('invites without a password and issues the link inside the create transaction', async () => {
    const { service, prisma, links, mail, audit } = setup();
    const dto = inviteUserSchema.parse({ email: 'probe@example.com', firstName: 'Sam', lastName: 'Example' });
    expect(dto).not.toHaveProperty('password');
    const result = await service.invite(actor, dto);
    expect(prisma.user.create.mock.calls[0][0].data).toMatchObject({ status: 'INVITED', passwordHash: expect.stringMatching(/^\$argon2/) });
    expect(links.issue).toHaveBeenCalledWith('person', 'INVITATION', prisma);
    expect(mail.sendInvitation.mock.calls[0][3]).toContain('/set-password?token=');
    expect(result.invitation).toMatchObject({ emailSent: false });
    expect(JSON.stringify(result)).not.toContain('raw-secret');
    expect(JSON.stringify(audit.record.mock.calls)).not.toContain('raw-secret');
  });
  it.each(['sendPasswordReset', 'requirePasswordChange'] as const)('%s refuses self, owner target, invited and suspended', async (method) => {
    const normal = setup();
    await expect(normal.service[method](actor, actor.id)).rejects.toThrow('Use My Account');
    const owner = setup('ACTIVE', UserRole.SUPER_ADMIN);
    await expect(owner.service[method]({ ...actor, role: UserRole.ADMIN }, 'person')).rejects.toThrow('owner account');
    for (const [status, message] of [['INVITED', 'Resend the invitation instead'], ['SUSPENDED', 'Reactivate the account first']]) {
      const { service, links, tokens } = setup(status);
      await expect(service[method](actor, 'person')).rejects.toThrow(message);
      expect(links.issue).not.toHaveBeenCalled();
      expect(tokens.revokeAllForUser).not.toHaveBeenCalled();
    }
  });
  it('sends a reset without ending sessions; audits no credential', async () => {
    const { service, links, tokens, audit, mail } = setup();
    await service.sendPasswordReset(actor, 'person');
    expect(links.issue).toHaveBeenCalledWith('person', 'PASSWORD_LINK');
    expect(mail.sendPasswordResetLink).toHaveBeenCalled();
    expect(tokens.revokeAllForUser).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'user.password_reset_sent' }));
    expect(JSON.stringify(audit.record.mock.calls)).not.toContain('raw-secret');
  });
  it('resends only INVITED and audits it without credentials', async () => {
    const { service, links, audit } = setup('INVITED');
    await service.resendInvitation(actor, 'person');
    expect(links.issue).toHaveBeenCalledWith('person', 'INVITATION');
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'user.invitation_resent' }));
    expect(JSON.stringify(audit.record.mock.calls)).not.toContain('raw-secret');
    await expect(setup().service.resendInvitation(actor, 'person')).rejects.toThrow('already accepted its invitation');
  });
  it('requires a change, ends all sessions, and repeats without a second audit', async () => {
    const { service, prisma, tokens, target } = setup();
    await service.requirePasswordChange(actor, 'person');
    await service.requirePasswordChange(actor, 'person');
    expect(target.passwordChangeRequired).toBe(true);
    expect(tokens.revokeAllForUser).toHaveBeenCalledExactlyOnceWith('person', prisma);
    expect(prisma.auditLog.create).toHaveBeenCalledTimes(1);
  });
  it('never accepts the flag through PATCH', () => {
    expect(updateUserSchema.parse({ firstName: 'Sam', passwordChangeRequired: true })).not.toHaveProperty('passwordChangeRequired');
  });
  it('makes RESET_PASSWORD optional for Admin and locks every other non-owner role', () => {
    expect(defaultGrants(UserRole.ADMIN).USERS).not.toContain(Action.RESET_PASSWORD);
    expect(allowedActions(UserRole.ADMIN, Module.USERS)).toContain(Action.RESET_PASSWORD);
    expect(defaultGrants(UserRole.SUPER_ADMIN).USERS).toContain(Action.RESET_PASSWORD);
    for (const role of [UserRole.BROKER, UserRole.ASSISTANT, UserRole.REFERRAL_AGENT]) {
      expect(allowedActions(role, Module.USERS)).not.toContain(Action.RESET_PASSWORD);
    }
  });
});
