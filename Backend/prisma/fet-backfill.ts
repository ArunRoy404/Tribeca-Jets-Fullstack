import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { FetService } from '../src/modules/fet/fet.service.js';
import { SettingsService } from '../src/modules/settings/settings.service.js';
import type { PrismaService } from '../src/core/prisma/prisma.service.js';

// Explicit one-off command only. Never imported by startup, seed or migrations.
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
const db = prisma as unknown as PrismaService;
const settings = new SettingsService(db, undefined!, undefined!);
const fet = new FetService(db, settings);
try {
  let count = 0;
  let cursor: string | undefined;
  for (;;) {
    const payments = await prisma.invoicePayment.findMany({
      where: {
        deletedAt: null,
        fetEntry: null,
        invoice: { deletedAt: null, fetAmount: { gt: 0 } },
      },
      orderBy: { id: 'asc' },
      take: 100,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: {
        invoice: { include: { trip: { select: { fetRate: true } } } },
      },
    });
    if (!payments.length) break;
    for (const payment of payments) {
      if (
        await prisma.fetEntry.findUnique({ where: { paymentId: payment.id } })
      )
        continue;
      await prisma.$transaction((tx) =>
        fet.forPayment(tx, payment, payment.invoice),
      );
      count++;
    }
    cursor = payments[payments.length - 1]!.id;
  }
  console.log(`FET backfill processed ${count} invoice payment groups`);
} finally {
  await prisma.$disconnect();
}
