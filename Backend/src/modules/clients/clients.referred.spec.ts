import { expect, it, vi } from 'vitest';
import { ClientsService } from './clients.service.js';
import { queryClientsSchema } from './dto/client.dto.js';
import { resolveAccess } from '../../common/authorization/access.js';
import { UserRole } from '../../generated/prisma/enums.js';
it('keeps referred clients, referrer id, search and broker reach together', async () => {
  const findMany = vi.fn().mockResolvedValue([]);
  const db = {
    client: { findMany, count: vi.fn().mockResolvedValue(0) },
    $transaction: async (queries: Promise<unknown>[]) => Promise.all(queries),
  };
  const service = new ClientsService(
    db as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  const user = {
    id: 'broker',
    email: 'broker@example.com',
    role: UserRole.BROKER,
    access: resolveAccess(UserRole.BROKER, null),
  };
  const referrer = '11111111-1111-4111-8111-111111111111';
  await service.findAll(
    user,
    queryClientsSchema.parse({
      referred: 'true',
      referredByUserId: referrer,
      search: 'Alex',
    }),
  );
  expect(findMany.mock.calls[0][0].where).toMatchObject({
    assignedBrokerId: 'broker',
    deletedAt: null,
    referredByUserId: referrer,
    AND: [
      { leadSource: 'REFERRAL' },
      {
        OR: [
          { referredByUserId: { not: null } },
          { referredByName: { not: null } },
        ],
      },
    ],
  });
  expect(findMany.mock.calls[0][0].where.OR).toBeDefined();
});
