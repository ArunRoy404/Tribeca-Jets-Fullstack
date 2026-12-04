import { describe, expect, it, vi } from 'vitest';
import { ReportsService } from './reports.service.js';
import { priceQuote } from '../quotes/quotes.pricing.js';
import { resolveAccess } from '../../common/authorization/access.js';
import { UserRole } from '../../generated/prisma/enums.js';
const user = { id: 'owner', email: 'owner@example.com', role: UserRole.SUPER_ADMIN, access: resolveAccess(UserRole.SUPER_ADMIN, null) };
const query = { from: new Date('2026-12-01'), to: new Date('2026-12-31') };
function setup() {
  const trip = { id: 'trip', reference: 1, departureDate: new Date('2026-12-18'), status: 'BOOKED', client: { id: 'client', firstName: 'Alex', lastName: 'Client', companyName: null }, assignedBroker: null, route: null, aircraft: null, aircraftDescription: null, operator: null,
    figures: priceQuote({ basePrice: 20000, fetEnabled: true, fetRate: 0.075, lineItems: [], operatorCost: 16000 }, { beforeFet: 500000, afterFet: 0 }) };
  const trips = { reportRows: vi.fn().mockResolvedValue([trip]), reportCount: vi.fn().mockResolvedValue(1) };
  const receivables = { otherInvoiced: vi.fn().mockResolvedValue(1250.25), collectedBetween: vi.fn().mockResolvedValue({ cash: 100, fet: 7.5, paymentCount: 1 }), stats: vi.fn().mockResolvedValue({ outstanding: 1000 }), uninvoiced: vi.fn().mockResolvedValue(16125) };
  const service = new ReportsService(trips as never, receivables as never, { stats: vi.fn().mockResolvedValue({ outstanding: 0 }) } as never, { read: vi.fn().mockResolvedValue({ companyName: 'Example Air' }) } as never, undefined, { movementTotals: vi.fn().mockResolvedValue({count:0,cents:0,unvalued:0}) } as never);
  return { service, trips, receivables };
}
describe('B11 other invoiced reporting', () => {
  it('keeps other charges separate from trip revenue, profit and margin', async () => {
    const { service, receivables } = setup();
    const result = await service.summary(user, query);
    expect(result).toMatchObject({ revenue: 20000, profit: 4000, marginPercentage: 20, fetCharged: 1125, otherInvoiced: 1250.25, collected: { cash: 100, fet: 7.5 }, outstanding: { receivables: 1000 } });
    expect(receivables.otherInvoiced).toHaveBeenCalledWith(user, { from: new Date('2026-12-01'), to: new Date('2027-01-01') });
    receivables.otherInvoiced.mockResolvedValue(9999);
    expect(await service.summary(user, query)).toMatchObject({ revenue: 20000, profit: 4000, marginPercentage: 20, otherInvoiced: 9999 });
  });
  it('exports the issue-date figure separately, without inventing trip or cost facts', async () => {
    const { service, receivables } = setup();
    const result = await service.export(user, { ...query, format: 'CSV' });
    expect(result.body.toString()).toContain('Other invoiced (no trip)');
    expect(result.body.toString()).toContain('1250.25');
    expect(receivables.otherInvoiced).toHaveBeenCalledWith(user, { from: new Date('2026-12-01'), to: new Date('2027-01-01') });
  });
});
