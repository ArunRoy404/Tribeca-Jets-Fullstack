import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { resolveAccess } from '../../common/authorization/access.js';
import {
  NotificationKind,
  TripApprovalStatus,
  TripStatus,
  UserRole,
  UserStatus,
} from '../../generated/prisma/enums.js';
import { TripsService } from '../trips/trips.service.js';
import { NotificationsService } from './notifications.service.js';
import { queryNotificationsSchema } from './dto/notification.dto.js';

/**
 * Feedback B7 (R2-N): one service writes every notice to the bell and emails
 * it; a person only ever reads and marks their own.
 */

const me = {
  id: 'me',
  email: 'me@example.com',
  role: UserRole.BROKER,
  access: resolveAccess(UserRole.BROKER, null),
};
const NOTICE = {
  kind: NotificationKind.TRIP_BOOKED,
  title: 'TJ-42 booked for Alex Morgan',
  body: 'Booked by Sam Avery.',
  link: '/dashboard/trips/t',
  actorId: 'sam',
};

function build(
  people = [
    { id: 'a', email: 'a@example.com', firstName: 'Ana' },
    { id: 'b', email: 'b@example.com', firstName: 'Ben' },
  ],
) {
  const prisma = {
    user: { findMany: vi.fn().mockResolvedValue(people) },
    notification: {
      createMany: vi.fn().mockResolvedValue({ count: people.length }),
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      findFirst: vi.fn(),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'n' }),
      update: vi.fn().mockResolvedValue({ id: 'n' }),
      updateMany: vi.fn().mockResolvedValue({ count: 3 }),
    },
  };
  const mail = { sendNotification: vi.fn().mockResolvedValue(undefined) };
  return {
    service: new NotificationsService(
      prisma as never,
      mail as never,
      { read: async () => ({ notificationEmailsEnabled: true }) } as never,
    ),
    prisma,
    mail,
  };
}

describe('notify()', () => {
  it('writes one row per active recipient, de-duplicated, and emails each', async () => {
    const { service, prisma, mail } = build();
    expect((await service.notify(['a', 'b', 'a', ''], NOTICE)).notified).toBe(
      2,
    );
    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ['a', 'b'] },
        status: UserStatus.ACTIVE,
        deletedAt: null,
      },
      select: { id: true, email: true, firstName: true },
    });
    expect(prisma.notification.createMany.mock.calls[0][0].data).toEqual([
      {
        recipientId: 'a',
        kind: 'TRIP_BOOKED',
        title: NOTICE.title,
        body: NOTICE.body,
        link: NOTICE.link,
        createdById: 'sam',
        updatedById: 'sam',
      },
      {
        recipientId: 'b',
        kind: 'TRIP_BOOKED',
        title: NOTICE.title,
        body: NOTICE.body,
        link: NOTICE.link,
        createdById: 'sam',
        updatedById: 'sam',
      },
    ]);
    expect(mail.sendNotification).toHaveBeenCalledTimes(2);
    expect(mail.sendNotification).toHaveBeenCalledWith(
      'a@example.com',
      'Ana',
      expect.objectContaining({
        eyebrow: 'Trip booked',
        title: NOTICE.title,
        link: NOTICE.link,
      }),
    );
  });

  it('keys arbitrate each recipient: duplicates get neither a row nor an email; a new recipient still gets both', async () => {
    const { service, prisma, mail } = build();
    const keys = new Set<string>();
    const create = vi.fn().mockImplementation(async ({ data }) => {
      const key = `${data.recipientId}:${data.dedupeKey}`;
      if (keys.has(key)) throw { code: 'P2002' };
      keys.add(key);
      return { id: key };
    });
    // Existing holders are read first, so a repeat never reaches the insert.
    const findMany = vi.fn().mockImplementation(async ({ where }) =>
      (where.recipientId.in as string[])
        .filter((id) => keys.has(`${id}:${where.dedupeKey}`))
        .map((recipientId) => ({ recipientId })));
    Object.assign(prisma.notification, { create, findMany });
    const notice = { ...NOTICE, dedupeKey: 'trip:t' };
    prisma.user.findMany.mockResolvedValueOnce([{ id: 'a', email: 'a@example.com', firstName: 'Ana' }]);
    expect(await service.notify(['a'], notice)).toEqual({ notified: 1, emailed: ['a'] });
    expect(await service.notify(['a', 'b'], notice)).toEqual({ notified: 1, emailed: ['b'] });
    expect(await service.notify(['a', 'b'], notice)).toEqual({ notified: 0, emailed: [] });
    expect(create).toHaveBeenCalledTimes(2);
    expect(mail.sendNotification).toHaveBeenCalledTimes(2);
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
  });

  it('a concurrent insert of the same key (unique violation) is skipped, not emailed', async () => {
    const { service, prisma, mail } = build();
    const create = vi.fn().mockRejectedValue({ code: 'P2002' });
    Object.assign(prisma.notification, { create, findMany: vi.fn().mockResolvedValue([]) });
    prisma.user.findMany.mockResolvedValueOnce([{ id: 'a', email: 'a@example.com', firstName: 'Ana' }]);
    expect(await service.notify(['a'], { ...NOTICE, dedupeKey: 'trip:t' })).toEqual({ notified: 0, emailed: [] });
    expect(mail.sendNotification).not.toHaveBeenCalled();
  });

  it('a keyed notice writes row by row, never with createMany', async () => {
    const { service, prisma, mail } = build();
    const create = vi.fn().mockResolvedValue({});
    Object.assign(prisma.notification, { create, findMany: vi.fn().mockResolvedValue([]) });
    await service.notify(['a', 'b'], { ...NOTICE, dedupeKey: 'k' });
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledTimes(2);
    expect(mail.sendNotification).toHaveBeenCalledTimes(2);
    expect(mail.sendNotification).toHaveBeenCalledTimes(2);
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
  });

  it('without a key repeated events still write and email every time', async () => {
    const { service, prisma, mail } = build();
    await service.notify(['a', 'b'], NOTICE);
    await service.notify(['a', 'b'], NOTICE);
    expect(prisma.notification.createMany).toHaveBeenCalledTimes(2);
    expect(mail.sendNotification).toHaveBeenCalledTimes(4);
  });

  it('writes and emails nothing when nobody is left to tell', async () => {
    const { service, prisma, mail } = build([]);
    expect((await service.notify(['gone'], NOTICE)).notified).toBe(0);
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
    expect(mail.sendNotification).not.toHaveBeenCalled();
    expect((await service.notify([], NOTICE)).notified).toBe(0);
  });

  it('someone just emailed about the same event gets the bell, not a second email', async () => {
    const { service, prisma, mail } = build();
    expect(
      (await service.notify(['a', 'b'], { ...NOTICE, noEmailFor: ['a'] }))
        .notified,
    ).toBe(2);
    expect(prisma.notification.createMany.mock.calls[0][0].data).toHaveLength(
      2,
    );
    expect(mail.sendNotification).toHaveBeenCalledTimes(1);
    expect(mail.sendNotification).toHaveBeenCalledWith(
      'b@example.com',
      'Ben',
      expect.anything(),
    );
  });

  it('one email that cannot be queued does not stop the others', async () => {
    const { service, mail } = build();
    mail.sendNotification.mockRejectedValueOnce(new Error('redis down'));
    expect((await service.notify(['a', 'b'], NOTICE)).notified).toBe(2);
    expect(mail.sendNotification).toHaveBeenCalledTimes(2);
  });

  it('never throws: a notice must not fail what caused it', async () => {
    const { service, prisma } = build();
    prisma.notification.createMany.mockRejectedValueOnce(
      new Error('database down'),
    );
    await expect(service.notify(['a'], NOTICE)).resolves.toEqual({
      notified: 0,
      emailed: [],
    });
  });

  it('administrators are the active Admins and Super Admins, less whoever caused it', async () => {
    const { service, prisma } = build([{ id: 'x' } as never]);
    expect(await service.administrators('sam')).toEqual(['x']);
    expect(prisma.user.findMany.mock.calls[0][0].where).toEqual({
      role: { in: [UserRole.SUPER_ADMIN, UserRole.ADMIN] },
      status: UserStatus.ACTIVE,
      deletedAt: null,
      id: { not: 'sam' },
    });
  });
});

describe('your own bell', () => {
  it('lists only yours, and filters unread', async () => {
    const { service, prisma } = build();
    await service.findAll(
      me,
      queryNotificationsSchema.parse({ unread: 'true' }),
    );
    expect(prisma.notification.findMany.mock.calls[0][0].where).toEqual({
      recipientId: 'me',
      readAt: null,
    });
    await service.findAll(me, queryNotificationsSchema.parse({}));
    expect(prisma.notification.findMany.mock.calls[1][0].where).toEqual({
      recipientId: 'me',
    });
  });

  it('counts only your unread', async () => {
    const { service, prisma } = build();
    prisma.notification.count.mockResolvedValueOnce(4);
    expect(await service.unreadCount(me)).toEqual({ unread: 4 });
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { recipientId: 'me', readAt: null },
    });
  });

  it("someone else's notice is a 404, never a 403", async () => {
    const { service, prisma } = build();
    prisma.notification.findFirst.mockResolvedValueOnce(null);
    await expect(service.markRead(me, 'theirs')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.notification.findFirst.mock.calls[0][0].where).toEqual({
      id: 'theirs',
      recipientId: 'me',
    });
  });

  it('marks unread read once, stamping who read it; a read one is left alone', async () => {
    const { service, prisma } = build();
    prisma.notification.findFirst.mockResolvedValueOnce({
      id: 'n',
      readAt: null,
    });
    await service.markRead(me, 'n');
    expect(prisma.notification.update.mock.calls[0][0].data).toMatchObject({
      updatedById: 'me',
    });
    prisma.notification.findFirst.mockResolvedValueOnce({
      id: 'n',
      readAt: new Date(),
    });
    await service.markRead(me, 'n');
    expect(prisma.notification.update).toHaveBeenCalledTimes(1);
  });

  it('marks all of yours read, and only yours', async () => {
    const { service, prisma } = build();
    expect(await service.markAllRead(me)).toEqual({ updated: 3 });
    expect(prisma.notification.updateMany.mock.calls[0][0].where).toEqual({
      recipientId: 'me',
      readAt: null,
    });
  });

  it('takes no search and no unknown parameter', () => {
    expect(queryNotificationsSchema.safeParse({ search: 'TJ' }).success).toBe(
      false,
    );
    expect(
      queryNotificationsSchema.safeParse({ unread: 'maybe' }).success,
    ).toBe(false);
    expect(
      queryNotificationsSchema.safeParse({ sortBy: 'title' }).success,
    ).toBe(false);
  });
});

describe('every booking notifies the administrators (R2-T5)', () => {
  function trips(recipients: string[]) {
    const notifications = {
      administrators: vi.fn().mockResolvedValue(recipients),
      notify: vi.fn(),
    };
    const prisma = {
      client: {
        findUnique: vi
          .fn()
          .mockResolvedValue({
            firstName: 'Alex',
            lastName: 'Morgan',
            companyName: null,
          }),
      },
      user: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ firstName: 'Sam', lastName: 'Avery' }),
      },
    };
    const service = new TripsService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      notifications as never,
    );
    const notifyBooked = (
      service as unknown as {
        notifyBooked: (...args: unknown[]) => Promise<void>;
      }
    ).notifyBooked.bind(service);
    return { notifyBooked, notifications };
  }

  it('tells every administrator but the booker, with the trip and whether it waits for approval', async () => {
    const { notifyBooked, notifications } = trips(['admin', 'owner']);
    await notifyBooked(
      me,
      { id: 't', reference: 42 },
      'client',
      TripStatus.BOOKED,
      TripApprovalStatus.PENDING,
      '2026-12-18',
    );
    expect(notifications.administrators).toHaveBeenCalledWith('me');
    const [recipients, notice] = notifications.notify.mock.calls[0];
    expect(recipients).toEqual(['admin', 'owner']);
    expect(notice).toMatchObject({
      kind: 'TRIP_BOOKED',
      title: 'TJ-42 booked for Alex Morgan',
      body: 'Booked by Sam Avery. Waiting for approval.',
      link: '/dashboard/trips/t',
      actorId: 'me',
    });
    expect(notice.details).toContainEqual({
      label: 'Departure date',
      value: '2026-12-18',
    });
    expect(notice.details).toContainEqual({ label: 'Status', value: 'Booked' });
    expect(notice.noEmailFor).toEqual([]);
  });

  it('approvers already emailed "approval required" are not emailed the booking as well', async () => {
    const { notifyBooked, notifications } = trips(['admin', 'owner']);
    await notifyBooked(
      me,
      { id: 't', reference: 42 },
      'client',
      TripStatus.BOOKED,
      TripApprovalStatus.PENDING,
      null,
      ['owner'],
    );
    expect(notifications.notify.mock.calls[0][1].noEmailFor).toEqual(['owner']);
  });

  it('an administrator booking alone tells nobody, and never fails the booking', async () => {
    const { notifyBooked, notifications } = trips([]);
    await notifyBooked(
      me,
      { id: 't', reference: 42 },
      'client',
      TripStatus.BOOKED,
      TripApprovalStatus.APPROVED,
      null,
    );
    expect(notifications.notify).not.toHaveBeenCalled();
    notifications.administrators.mockRejectedValueOnce(
      new Error('database down'),
    );
    await expect(
      notifyBooked(
        me,
        { id: 't', reference: 42 },
        'client',
        TripStatus.BOOKED,
        TripApprovalStatus.APPROVED,
        null,
      ),
    ).resolves.toBeUndefined();
  });
});
