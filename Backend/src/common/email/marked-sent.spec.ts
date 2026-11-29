import { describe, expect, it, vi } from 'vitest';
import { InvoiceStatus, QuoteStatus } from '../../generated/prisma/enums.js';
import { QuotesService } from '../../modules/quotes/quotes.service.js';
import { ReceivablesService } from '../../modules/receivables/receivables.service.js';
import { ItinerariesService } from '../../modules/itineraries/itineraries.service.js';
import type { MarkedSent } from './marked-sent.js';

/**
 * Feedback B6, R1-05: each owner puts its document back after a final email
 * failure only while it is exactly as that email left it. The guard is the
 * `where` of one conditional update, so a later edit, decision or payment
 * makes it match nothing — and nothing is overwritten.
 */

const failure = { emailId: 'email', senderId: 'sender', reason: '550 mailbox unavailable' };
const SENT_AT = '2026-11-29T10:00:00.000Z';
const UPDATED_AT = '2026-11-29T10:00:01.000Z';

/** A service with only `prisma` set: these methods touch nothing else. */
function withTx<T extends object>(Service: { prototype: T }, model: string, count: number) {
  const updateMany = vi.fn().mockResolvedValue({ count });
  const auditCreate = vi.fn();
  const tx = { [model]: { updateMany }, auditLog: { create: auditCreate } };
  const service = Object.create(Service.prototype) as T;
  (service as unknown as { prisma: unknown }).prisma = { $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) };
  return { service, updateMany, auditCreate };
}

describe('undoing a mark after a failed email', () => {
  it('a quote: only while still SENT with the same stamps; restores status and sentAt, audited as the system', async () => {
    const mark: MarkedSent = {
      kind: 'QUOTE', id: 'quote', label: 'Q-12',
      before: { status: QuoteStatus.VIEWED, sentAt: '2026-11-20T09:00:00.000Z' },
      after: { sentAt: SENT_AT, updatedAt: UPDATED_AT },
    };
    const { service, updateMany, auditCreate } = withTx(QuotesService, 'quote', 1);
    expect(await service.undoEmailSent(mark, failure)).toBe(true);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'quote', deletedAt: null, status: QuoteStatus.SENT, sentAt: new Date(SENT_AT), updatedAt: new Date(UPDATED_AT) },
      data: { status: QuoteStatus.VIEWED, sentAt: new Date('2026-11-20T09:00:00.000Z'), updatedById: null },
    });
    expect(auditCreate.mock.calls[0][0].data).toMatchObject({
      actorId: null, action: 'quote.send_undone', entityType: 'Quote', entityId: 'quote', metadata: failure,
    });
  });

  it('a quote changed since matches nothing: no audit row, reports false', async () => {
    const { service, auditCreate } = withTx(QuotesService, 'quote', 0);
    const mark = { kind: 'QUOTE', id: 'quote', label: 'Q-12', before: { status: 'DRAFT', sentAt: null }, after: { sentAt: SENT_AT, updatedAt: UPDATED_AT } } as MarkedSent;
    expect(await service.undoEmailSent(mark, failure)).toBe(false);
    expect(auditCreate).not.toHaveBeenCalled();
  });

  it('an invoice: only while SENT, unchanged and with no payment recorded; back to DRAFT', async () => {
    const mark: MarkedSent = {
      kind: 'INVOICE', id: 'invoice', label: 'INV-2026-0042',
      before: { status: InvoiceStatus.DRAFT, issuedAt: null },
      after: { updatedAt: UPDATED_AT },
    };
    const { service, updateMany, auditCreate } = withTx(ReceivablesService, 'invoice', 1);
    expect(await service.undoEmailSent(mark, failure)).toBe(true);
    expect(updateMany.mock.calls[0][0]).toEqual({
      where: { id: 'invoice', deletedAt: null, status: InvoiceStatus.SENT, payments: { none: {} }, updatedAt: new Date(UPDATED_AT) },
      data: { status: InvoiceStatus.DRAFT, issuedAt: null, updatedById: null },
    });
    expect(auditCreate.mock.calls[0][0].data.action).toBe('invoice.send_undone');
  });

  it('an itinerary: restores the previous sent stamp (none, here) only if unchanged', async () => {
    const mark: MarkedSent = {
      kind: 'ITINERARY', id: 'itinerary', label: 'Itinerary for TJ-42',
      before: { sentAt: null, sentById: null },
      after: { sentAt: SENT_AT, updatedAt: UPDATED_AT },
    };
    const { service, updateMany, auditCreate } = withTx(ItinerariesService, 'itinerary', 1);
    expect(await service.undoEmailSent(mark, failure)).toBe(true);
    expect(updateMany.mock.calls[0][0]).toEqual({
      where: { id: 'itinerary', deletedAt: null, sentAt: new Date(SENT_AT), updatedAt: new Date(UPDATED_AT) },
      data: { sentAt: null, sentById: null, updatedById: null },
    });
    expect(auditCreate.mock.calls[0][0].data.action).toBe('itinerary.send_undone');
  });
});

describe('marking for an email', () => {
  it('an answered quote is emailed as a follow-up but never re-marked', async () => {
    const service = Object.create(QuotesService.prototype) as QuotesService;
    const send = vi.fn();
    Object.assign(service, { findOne: vi.fn().mockResolvedValue({ status: QuoteStatus.APPROVED, reference: 12 }), send });
    expect(await service.markForEmail({} as never, 'quote')).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it('an invoice already SENT has nothing to mark', async () => {
    const service = Object.create(ReceivablesService.prototype) as ReceivablesService;
    const update = vi.fn();
    Object.assign(service, { findOne: vi.fn().mockResolvedValue({ status: InvoiceStatus.SENT }), update });
    expect(await service.markForEmail({} as never, 'invoice')).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });
});
