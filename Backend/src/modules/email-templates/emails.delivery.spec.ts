import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { resolveAccess } from '../../common/authorization/access.js';
import { EmailMessageStatus, UserRole } from '../../generated/prisma/enums.js';
import { EmailsService } from './emails.service.js';

/**
 * Feedback B6: an email that marks a document sent does it on the server, and
 * a final delivery failure undoes the mark only while nobody has changed the
 * document since — and always tells the sender (R1-05). Plus Ask an Operator's
 * context (R1-04).
 */

const admin = { id: 'admin', email: 'admin@example.com', role: UserRole.ADMIN, access: resolveAccess(UserRole.ADMIN, null) };
// May email a client about a quote, but may not mark quotes sent.
const emailer = {
  id: 'broker',
  email: 'broker@example.com',
  role: UserRole.BROKER,
  access: resolveAccess(UserRole.BROKER, { CLIENTS: ['VIEW'], QUOTES: ['VIEW'], EMAIL_TEMPLATES: ['VIEW', 'SEND'] }),
};

const QUOTE_MARK = {
  kind: 'QUOTE',
  id: 'quote',
  label: 'Q-12',
  before: { status: 'DRAFT', sentAt: null },
  after: { sentAt: '2026-11-29T10:00:00.000Z', updatedAt: '2026-11-29T10:00:00.000Z' },
};

function build({ driver = 'smtp', mark = QUOTE_MARK as unknown, row = {} as Record<string, unknown> } = {}) {
  const emailMessage = {
    create: vi.fn().mockResolvedValue({ id: 'email', invoice: null }),
    update: vi.fn().mockResolvedValue({}),
    findUnique: vi.fn().mockResolvedValue({
      id: 'email',
      status: EmailMessageStatus.FAILED,
      markedSent: null,
      error: '550 mailbox unavailable',
      toName: 'Alex Morgan',
      subject: 'Your quote',
      createdById: 'admin',
      clientId: 'client',
      tripId: null,
      ...row,
    }),
  };
  const prisma = {
    emailMessage,
    user: { findUnique: vi.fn().mockResolvedValue({ firstName: 'Sam', lastName: 'Avery', email: 'sam@example.com' }) },
    emailTemplate: { findUnique: vi.fn() },
  };
  const mail = { driverName: driver, enqueue: vi.fn().mockResolvedValue(undefined) };
  const clients = {
    emailRecipient: vi.fn().mockResolvedValue({ id: 'client', name: 'Alex Morgan', firstName: 'Alex', email: 'alex@example.com' }),
  };
  const operators = {
    emailRecipient: vi.fn().mockResolvedValue({ id: 'operator', name: 'Example Aviation', contact: 'Jo', email: 'ops@example.com' }),
  };
  const quotes = {
    findOne: vi.fn().mockResolvedValue({ id: 'quote', clientId: 'client', reference: 12, totalPrice: 100, fetAmount: 0 }),
    markForEmail: vi.fn().mockResolvedValue(mark),
    undoEmailSent: vi.fn().mockResolvedValue(true),
    renderPdf: vi.fn().mockResolvedValue(null),
  };
  const receivables = { markForEmail: vi.fn(), undoEmailSent: vi.fn().mockResolvedValue(true) };
  const itineraries = { markForEmail: vi.fn(), undoEmailSent: vi.fn().mockResolvedValue(true) };
  const requests = {
    findOne: vi.fn().mockResolvedValue({
      id: 'request',
      reference: 42,
      originAirport: { icao: 'KTEB' },
      destinationAirport: { icao: 'KMIA' },
      departureDate: new Date('2026-12-04T00:00:00.000Z'),
      returnDate: null,
      passengers: 4,
      luggageCount: 6,
      luggageWeightLb: 240,
      aircraftPreference: 'MIDSIZE_JET',
    }),
  };
  const operatorQuotes = {
    findOne: vi.fn().mockResolvedValue({ id: 'ask', tripRequestId: 'request', operatorId: 'operator', suggestedAircraft: 'Citation XLS' }),
  };
  const notifications = { notify: vi.fn().mockResolvedValue(1) };
  const outcomes = { register: vi.fn(), failed: vi.fn() };
  const service = new EmailsService(
    prisma as never, {} as never, mail as never, clients as never, operators as never, {} as never,
    quotes as never, receivables as never, itineraries as never, requests as never, operatorQuotes as never,
    notifications as never, outcomes as never,
  );
  return { service, prisma, mail, quotes, receivables, itineraries, notifications, outcomes, requests, operatorQuotes };
}

const QUOTE_EMAIL = { clientId: 'client', quoteId: 'quote', subject: 'Your quote', body: 'Dear Alex, attached.', attachPdf: false };

describe('markSent: the server marks the document, only for an email that will be delivered (R1-05)', () => {
  it('marks the quote and stores what it was before, ahead of queueing the email', async () => {
    const { service, prisma, mail, quotes } = build();
    const sent = await service.send(admin, { ...QUOTE_EMAIL, markSent: true });
    expect(quotes.markForEmail).toHaveBeenCalledWith(admin, 'quote');
    expect(prisma.emailMessage.update).toHaveBeenCalledWith({ where: { id: 'email' }, data: { markedSent: QUOTE_MARK } });
    // The receipt is written before the worker could possibly fail the job.
    expect(prisma.emailMessage.update.mock.invocationCallOrder[0]).toBeLessThan(mail.enqueue.mock.invocationCallOrder[0]);
    expect(sent.willDeliver).toBe(true);
  });

  it('marks nothing when no mail server is configured: LOGGED reaches nobody', async () => {
    const { service, quotes, mail } = build({ driver: 'log' });
    await service.send(admin, { ...QUOTE_EMAIL, markSent: true });
    expect(quotes.markForEmail).not.toHaveBeenCalled();
    expect(mail.enqueue).toHaveBeenCalled();
  });

  it('marks nothing unless asked: existing callers are unchanged', async () => {
    const { service, quotes } = build();
    await service.send(admin, QUOTE_EMAIL);
    expect(quotes.markForEmail).not.toHaveBeenCalled();
  });

  it('refuses markSent without the permission to mark, before anything is written or queued', async () => {
    const { service, prisma, mail } = build();
    await expect(service.send(emailer, { ...QUOTE_EMAIL, markSent: true })).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.emailMessage.create).not.toHaveBeenCalled();
    expect(mail.enqueue).not.toHaveBeenCalled();
  });

  it('sends nothing when the owner refuses the mark, and the log says why', async () => {
    const { service, prisma, mail, quotes } = build();
    quotes.markForEmail.mockRejectedValueOnce(new ConflictException('This quote has been archived'));
    await expect(service.send(admin, { ...QUOTE_EMAIL, markSent: true })).rejects.toBeInstanceOf(ConflictException);
    expect(mail.enqueue).not.toHaveBeenCalled();
    expect(prisma.emailMessage.update).toHaveBeenCalledWith({
      where: { id: 'email' },
      data: { status: EmailMessageStatus.FAILED, error: 'Not sent: This quote has been archived' },
    });
  });

  it('stores no receipt when the owner had nothing to mark (an invoice already sent)', async () => {
    const { service, prisma } = build({ mark: null });
    await service.send(admin, { ...QUOTE_EMAIL, markSent: true });
    expect(prisma.emailMessage.update).not.toHaveBeenCalled();
  });
});

describe('a final delivery failure undoes the mark and notifies the sender (R1-05, B7)', () => {
  it('puts the quote back and notifies the sender, saying what happened', async () => {
    const { service, quotes, notifications } = build({ row: { markedSent: QUOTE_MARK } });
    await service.onFailed('email');
    expect(quotes.undoEmailSent).toHaveBeenCalledWith(QUOTE_MARK, {
      emailId: 'email',
      senderId: 'admin',
      reason: '550 mailbox unavailable',
    });
    const [recipients, notice] = notifications.notify.mock.calls[0];
    expect(recipients).toEqual(['admin']);
    expect(notice).toMatchObject({
      kind: 'EMAIL_FAILED',
      title: 'Email to Alex Morgan was not delivered',
      link: '/dashboard/email-templates?sent=true&email=email',
      actorId: null,
    });
    expect(notice.body).toContain('Q-12 is back to Draft.');
    expect(notice.body).toContain('The enquiry and client stage were not rolled back.');
    expect(notice.details).toContainEqual({ label: 'Reason', value: '550 mailbox unavailable' });
  });

  it('leaves a document changed since as it is, and still notifies the sender', async () => {
    const { service, quotes, notifications } = build({ row: { markedSent: QUOTE_MARK } });
    quotes.undoEmailSent.mockResolvedValueOnce(false);
    await service.onFailed('email');
    expect(notifications.notify.mock.calls[0][1].body).toContain('Q-12 was changed since, so it was left as it is.');
  });

  it('notifies the sender for a failed email that marked nothing (an operator ask)', async () => {
    const { service, notifications } = build();
    await service.onFailed('email');
    expect(notifications.notify).toHaveBeenCalledTimes(1);
    expect(notifications.notify.mock.calls[0][1].body).toContain('No document was marked sent by this email.');
  });

  it('still notifies the sender when the undo itself throws', async () => {
    const { service, quotes, notifications } = build({ row: { markedSent: QUOTE_MARK } });
    quotes.undoEmailSent.mockRejectedValueOnce(new Error('database down'));
    await service.onFailed('email');
    expect(notifications.notify.mock.calls[0][1].body).toContain('Check its current state before sending again.');
  });

  it('routes each kind to its owner', async () => {
    const invoiceMark = { ...QUOTE_MARK, kind: 'INVOICE', label: 'INV-2026-0042', before: { status: 'DRAFT', issuedAt: null } };
    const { service, receivables, notifications } = build({ row: { markedSent: invoiceMark } });
    await service.onFailed('email');
    expect(receivables.undoEmailSent).toHaveBeenCalled();
    expect(notifications.notify.mock.calls[0][1].body).toContain('INV-2026-0042 is back to Draft.');
  });

  it('does nothing for an email that is not FAILED (a redelivered event after a later success)', async () => {
    const { service, notifications } = build({ row: { status: EmailMessageStatus.SENT } });
    await service.onFailed('email');
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('a queue failure runs the same recovery, so a mark made just before it is undone', async () => {
    const { service, mail, outcomes } = build();
    mail.enqueue.mockRejectedValueOnce(new Error('redis down'));
    await expect(service.send(admin, { ...QUOTE_EMAIL, markSent: true })).rejects.toThrow('could not be queued');
    expect(outcomes.failed).toHaveBeenCalledWith('email');
  });
});

describe('Ask an Operator: the request and the ask fill an operator email (R1-04)', () => {
  const ASK = { operatorId: 'operator', tripRequestId: 'request', operatorQuoteId: 'ask' };

  it('fills the request facts, luggage included, for the operator', async () => {
    const { service, mail } = build();
    const preview = await service.preview(admin, ASK);
    expect(preview.to).toMatchObject({ kind: 'operator', email: 'ops@example.com' });
    await service.send(admin, {
      ...ASK,
      subject: 'Quote request — {route}',
      body: '{request_id}: {passenger_count} pax, {luggage_count} bags, {luggage_weight_lb} lb, {suggested_aircraft}',
    });
    const job = mail.enqueue.mock.calls[0][0];
    expect(job.subject).toBe('Quote request — KTEB → KMIA');
    expect(job.text).toBe('TR-42: 4 pax, 6 bags, 240 lb, Citation XLS');
  });

  it('refuses an ask that is not this operator’s on this request', async () => {
    const { service, operatorQuotes } = build();
    operatorQuotes.findOne.mockResolvedValueOnce({ id: 'ask', tripRequestId: 'another-request', operatorId: 'operator' });
    await expect(service.preview(admin, ASK)).rejects.toThrow('not this operator’s ask on this trip request');
    operatorQuotes.findOne.mockResolvedValueOnce({ id: 'ask', tripRequestId: 'request', operatorId: 'another-operator' });
    await expect(service.preview(admin, ASK)).rejects.toThrow('not this operator’s ask on this trip request');
  });

  it('never sends a trip request to a client', async () => {
    const { service } = build();
    await expect(service.preview(admin, { clientId: 'client', tripRequestId: 'request' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('leaves luggage missing for a client recipient: it is operator data', async () => {
    const { service } = build();
    await expect(
      service.send(admin, { ...QUOTE_EMAIL, body: 'Bags: {luggage_count}' }),
    ).rejects.toThrow('Not on file for this email: Luggage bags (operator only)');
  });
});
