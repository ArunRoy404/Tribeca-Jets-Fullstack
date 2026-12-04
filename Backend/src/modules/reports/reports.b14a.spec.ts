import { describe, expect, it, vi } from 'vitest';
import { ReportsService } from './reports.service.js';
import { resolveAccess, Module } from '../../common/authorization/access.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { priceQuote } from '../quotes/quotes.pricing.js';
import * as pdf from '../../common/pdf/pdf.templates.js';

vi.mock('../../common/pdf/pdf.templates.js', async original => ({
  ...await original<typeof pdf>(), renderOperationsReportPdf: vi.fn(async () => Buffer.from('%PDF report')),
}));
const user = { id: 'admin', email: 'admin@example.com', role: UserRole.ADMIN, access: resolveAccess(UserRole.ADMIN, null) };
const window = { from: new Date('2026-12-01'), to: new Date('2026-12-31') };
function setup() {
  const trip = { id: 'trip', reference: 1048, status: 'BOOKED', departureDate: new Date('2026-12-10'), client: { firstName: 'Test', lastName: 'Client', companyName: null },
    assignedBroker: null, route: null, aircraft: null, aircraftDescription: null, operator: null, commissionsCents: 270000,
    figures: priceQuote({ basePrice: 20000, operatorCost: 10000, fetEnabled: false, fetRate: 0, lineItems: [] }) };
  const service = new ReportsService({ reportRows: async () => [trip], reportCount: async () => 1 } as never,
    { otherInvoiced: async () => 0, collectedBetween: async () => ({ cash: 0, fet: 0, paymentCount: 0 }), stats: async () => ({ outstanding: 0 }), uninvoiced: async () => 0 } as never,
    { stats: async () => ({ outstanding: 0 }) } as never,
    { documentBranding: async () => ({ companyName: 'Test Air' }), read: async () => ({ companyName: 'Test Air' }) } as never,
    undefined, { movementTotals: async () => ({ cents: 0 }) } as never);
  return { service };
}
describe('B14a report net profit exports', () => {
  it('uses the same departure-scoped tally for summary and PDF', async () => {
    const { service } = setup();
    expect(await service.summary(user, window)).toMatchObject({ commissions: 2700, netProfit: 7300, netProfitTripCount: 1 });
    await service.export(user, { ...window, format: 'PDF' });
    expect(vi.mocked(pdf.renderOperationsReportPdf).mock.lastCall?.[0]).toMatchObject({
      totals: { commissions: 2700, netProfit: 7300, netProfitTripCount: 1 }, rows: [{ commissions: 2700, netProfit: 7300 }],
    });
  });
  it('omits commission and net-profit PDF fields without COMMISSIONS VIEW', async () => {
    const { service } = setup(); const access = { ...user.access }; delete access[Module.COMMISSIONS];
    await service.export({ ...user, access }, { ...window, format: 'PDF' });
    const report = vi.mocked(pdf.renderOperationsReportPdf).mock.lastCall?.[0];
    expect(report?.totals).not.toHaveProperty('commissions');
    expect(report?.totals).not.toHaveProperty('netProfit');
    expect(report?.rows[0]).not.toHaveProperty('commissions');
    expect(report?.rows[0]).not.toHaveProperty('netProfit');
  });
});
