import ExcelJS from 'exceljs';
import { FetController } from './fet.controller.js';
import { describe, it, expect, vi } from 'vitest';
import { FetService } from './fet.service.js';
import {
  reportPeriod,
  snapshotLines,
  reportTotals,
  type ReportEntry,
} from './fet.reports.js';
import { reportSelectionSchema } from './fet.dto.js';
import { MailOutcomes } from '../../core/mail/mail.outcomes.js';
import { MailProcessor } from '../../core/mail/mail.processor.js';
import { resolveAccess } from '../../common/authorization/access.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { EmailsService } from '../email-templates/emails.service.js';
const d = (s: string) => new Date(`${s}T00:00:00Z`);
const actor = {
  id: 'admin',
  email: 'admin@example.com',
  role: UserRole.ADMIN,
  access: resolveAccess(UserRole.ADMIN, null),
};
function entry(overrides: Partial<ReportEntry> = {}): ReportEntry {
  return {
    id: 'entry',
    paidAt: d('2026-11-12'),
    dueDate: d('2026-11-26'),
    reportedAt: null,
    paymentAmount: 1075,
    taxableAmount: 1000,
    fetAmount: 75,
    fetRate: 0.075,
    invoice: { reference: 42, createdAt: d('2026-01-01') },
    trip: null,
    adjustments: [],
    ...overrides,
  };
}
function setup(rows = [entry()]) {
  let report: any;
  const tx: any = {
    $queryRaw: vi.fn(async () => [{ n: 7n }]),
    auditLog: { create: vi.fn() },
    fetEntry: { findMany: vi.fn(async () => rows), updateMany: vi.fn() },
    fetAdjustment: { updateMany: vi.fn() },
    fetReport: {
      create: vi.fn(
        async ({ data }: any) =>
          (report = {
            id: 'report',
            createdAt: d('2026-12-03'),
            deletedAt: null,
            sentAt: null,
            emails: [],
            ...data,
          }),
      ),
      findUnique: vi.fn(async () => report),
      findUniqueOrThrow: vi.fn(async () => report),
      update: vi.fn(async ({ data }: any) => Object.assign(report, data)),
    },
    emailMessage: { findUnique: vi.fn() },
  };
  const prisma = { ...tx, $transaction: vi.fn(async (fn: any) => fn(tx)) };
  const settings = {
    read: vi.fn(async () => ({
      accountantName: null,
      accountantEmail: null,
      accountantCc: [],
      fetReportSubject: null,
      fetReportBody: null,
      fetReportPeriod: 'MONTH',
    })),
    documentBranding: vi.fn(async () => ({
      companyName: 'Test company',
      showLogo: false,
      logoBuffer: null,
      contact: null,
      showBrokerContact: false,
      defaultQuoteTerms: null,
    })),
  };
  const service = new FetService(prisma as never, settings as never);
  return { service, tx, settings, report: () => report };
}
describe('B12b selection and snapshot', () => {
  it.each([
    { month: '2026-11' },
    { quarter: '2026-Q4' },
    { from: d('2026-11-01'), to: d('2026-11-30') },
    { outstanding: true as const },
    { entryIds: ['entry'] },
  ])('selects %j without reporting', async (selection) => {
    const { service, tx } = setup();
    const r = await service.generate(actor, selection);
    expect(r.entryCount).toBe(1);
    expect(r.fetTotal).toBe(75);
    expect(r.number).toBe('FET-2026-0007');
    expect(tx.fetEntry.updateMany).not.toHaveBeenCalled();
  });
  it.each([
    { month: '2026-10' },
    { quarter: '2026-Q3' },
    { from: d('2026-12-01'), to: d('2026-12-31') },
  ])('refuses empty %j', async (selection) => {
    await expect(setup().service.generate(actor, selection)).rejects.toThrow(
      'Nothing to report',
    );
  });
  it('refuses empty outstanding', async () => {
    await expect(
      setup([]).service.generate(actor, { outstanding: true }),
    ).rejects.toThrow('Nothing to report');
  });
  it('names reported and unavailable chosen IDs', async () => {
    await expect(
      setup([entry({ reportedAt: d('2026-11-13') })]).service.generate(actor, {
        entryIds: ['entry'],
      }),
    ).rejects.toThrow('entry');
    await expect(
      setup().service.generate(actor, { entryIds: ['missing'] }),
    ).rejects.toThrow('missing');
  });
  it('reports unreported corrections by parent payment date', async () => {
    const e = entry({
      reportedAt: d('2026-11-13'),
      adjustments: [
        {
          id: 'a',
          kind: 'AMOUNT',
          effectiveDate: d('2026-12-01'),
          reportedAt: null,
          taxableDelta: 200,
          fetDelta: 15,
          reason: 'Correction',
        },
      ],
    });
    const r = await setup([e]).service.generate(actor, { month: '2026-11' });
    expect(r.fetTotal).toBe(15);
    expect((r.lines as any[])[0].type).toBe('ADJUSTMENT');
  });
  it('excludes exempt/withdrawn base lines but retains corrections', () => {
    const lines = snapshotLines([
      entry({
        exempt: true,
        deletedAt: d('2026-11-30'),
        adjustments: [
          {
            id: 'a',
            kind: 'REFUND',
            effectiveDate: d('2026-11-30'),
            reportedAt: null,
            taxableDelta: -1000,
            fetDelta: -75,
            reason: 'Refund',
          },
        ],
      }),
    ]);
    expect(lines.map((l) => l.type)).toEqual(['ADJUSTMENT']);
    expect(reportTotals(lines).fetTotal).toBe(-75);
  });
  it('uses corrected payment dates', async () => {
    const e = entry({
      adjustments: [
        {
          id: 'a',
          kind: 'PAYMENT_DATE',
          effectiveDate: d('2026-12-01'),
          reportedAt: null,
          taxableDelta: 0,
          fetDelta: 0,
          reason: 'Date',
        },
      ],
    });
    await expect(
      setup([e]).service.generate(actor, { month: '2026-11' }),
    ).rejects.toThrow('Nothing to report');
    expect(
      (await setup([e]).service.generate(actor, { month: '2026-12' }))
        .entryCount,
    ).toBe(1);
  });
  it('freezes allowlisted lines and totals and exports PDF/CSV/Excel', async () => {
    const source = entry();
    (source as any).client = { name: 'PRIVATE CLIENT' };
    const { service } = setup([source]);
    const r = await service.generate(actor, { outstanding: true });
    source.taxableAmount = 3000;
    source.fetAmount = 225;
    expect((await service.reportDetail(r.id)).fetTotal).toBe(75);
    expect(JSON.stringify(r.lines)).not.toContain('PRIVATE CLIENT');
    const csv = await service.reportFile(r.id, 'csv');
    expect(csv.body.toString()).toContain(',1000,75,0.075,');
    expect(csv.body.toString()).not.toContain('PRIVATE CLIENT');
    const pdf = await service.reportFile(r.id, 'pdf');
    expect(pdf.body.subarray(0, 4).toString()).toBe('%PDF');
    const xlsx = await service.reportFile(r.id, 'xlsx');
    expect(xlsx.body.subarray(0, 2).toString()).toBe('PK');
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(xlsx.body as never);
    expect(book.worksheets[0]!.getCell('H2').value).toBe(75);
  });
  it.each([
    { month: '2026-13' },
    { quarter: '2026-Q5' },
    { outstanding: false },
    { month: '2026-11', outstanding: true },
    { from: '2026-12-01', to: '2026-11-01' },
  ])('validates %j', (selection) =>
    expect(reportSelectionSchema.safeParse(selection).success).toBe(false),
  );
  it('uses inclusive calendar period boundaries', () => {
    expect(reportPeriod({ quarter: '2026-Q4' }).to).toEqual(d('2026-12-31'));
    expect(reportPeriod({ month: '2028-02' }).to).toEqual(d('2028-02-29'));
  });
  it('refuses archiving a sent report', async () => {
    const { service, tx, report } = setup();
    await service.generate(actor, { outstanding: true });
    report().sentAt = d('2026-12-03');
    await expect(service.archiveReport(actor, 'report')).rejects.toThrow(
      'sent',
    );
    expect(tx.fetReport.update).not.toHaveBeenCalled();
  });
});
describe('B12b mail acceptance', () => {
  it.each(['FAILED', 'LOGGED', 'QUEUED'])(
    '%s does not report',
    async (status) => {
      const { service, tx } = setup();
      tx.emailMessage.findUnique.mockResolvedValue({
        fetReportId: 'report',
        status,
      });
      await service.onSent('mail');
      expect(tx.fetEntry.updateMany).not.toHaveBeenCalled();
    },
  );
  it('stamps first SENT only and preserves earlier reporting dates', async () => {
    const { service, tx, report } = setup();
    await service.generate(actor, { outstanding: true });
    report().items = [
      { entryId: 'entry', adjustmentId: null },
      { entryId: null, adjustmentId: 'a' },
    ];
    tx.emailMessage.findUnique.mockResolvedValue({
      fetReportId: 'report',
      status: 'SENT',
      createdById: 'admin',
      toEmail: 'accountant@example.com',
    });
    await service.onSent('mail');
    await service.onSent('resend');
    expect(tx.fetEntry.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.fetEntry.updateMany.mock.calls[0][0].where.reportedAt).toBeNull();
    expect(
      tx.fetAdjustment.updateMany.mock.calls[0][0].where.reportedAt,
    ).toBeNull();
    expect(report().sentById).toBe('admin');
    expect(
      tx.auditLog.create.mock.calls.filter(
        (call: any) => call[0].data.action === 'fet.report_sent',
      ),
    ).toHaveLength(2);
  });
  it('dispatcher tolerates missing and throwing handlers', async () => {
    const outcomes = new MailOutcomes();
    await expect(outcomes.sent('mail')).resolves.toBeUndefined();
    const next = vi.fn();
    outcomes.register({
      onFailed: async () => {},
      onSent: async () => {
        throw Error('handler');
      },
    });
    outcomes.register({ onFailed: async () => {}, onSent: next });
    await expect(outcomes.sent('mail')).resolves.toBeUndefined();
    expect(next).toHaveBeenCalledWith('mail');
  });
  it.each(['smtp', 'log'])(
    'worker dispatches acceptance only for %s',
    async (name) => {
      const sent = vi.fn();
      const row = {
        id: 'mail',
        createdById: 'admin',
        subject: 'FET',
        toName: 'Accountant',
        toEmail: 'accountant@example.com',
      };
      const processor = new MailProcessor(
        { name, send: vi.fn() } as never,
        { emailMessage: { update: vi.fn(async () => row) } } as never,
        { record: vi.fn() } as never,
        { sent } as never,
      );
      await processor.process({
        data: {
          message: { to: row.toEmail, subject: 'FET', text: 'Report' },
          emailMessageId: 'mail',
        },
      } as never);
      expect(sent).toHaveBeenCalledTimes(name === 'smtp' ? 1 : 0);
    },
  );
  it('checks FET SEND before any resolve', async () => {
    const fet = { reportDetail: vi.fn() };
    const s = new EmailsService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      fet as never,
    );
    await expect(
      s.send(
        {
          ...actor,
          role: UserRole.ACCOUNTANT,
          access: resolveAccess(UserRole.ACCOUNTANT, null),
        },
        { fetReportId: 'report', subject: 'Report', body: 'Attached' },
      ),
    ).rejects.toThrow('FET');
    expect(fet.reportDetail).not.toHaveBeenCalled();
  });
  it('prefills with no invented accountant email', async () => {
    const { service: fet } = setup();
    await fet.generate(actor, { outstanding: true });
    const prisma = {
      user: {
        findUnique: vi.fn(async () => ({
          firstName: 'Desk',
          lastName: 'User',
          email: actor.email,
        })),
      },
      emailTemplate: {
        findFirst: vi.fn(async () => ({ id: 'template' })),
        findUnique: vi.fn(async () => ({
          id: 'template',
          name: 'FET_REPORT',
          active: true,
          deletedAt: null,
          subject: 'Report {report_number}',
          body: 'FET {report_fet_total}',
        })),
      },
    };
    const s = new EmailsService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      fet,
    );
    const preview = await s.preview(actor, { fetReportId: 'report' });
    expect(preview.to.email).toBeNull();
    expect(preview.cc).toEqual([]);
    expect(preview.subject).toBe('Report FET-2026-0007');
  });
});

it('file controller returns the exact exported bytes', async () => {
  const body = Buffer.from('actual csv bytes');
  const controller = new FetController({
    reportFile: vi.fn(async () => ({
      body,
      filename: 'FET.csv',
      contentType: 'text/csv',
    })),
  } as never);
  const file = await controller.file('report', { format: 'csv' });
  const chunks: Buffer[] = [];
  for await (const chunk of file.getStream()) chunks.push(Buffer.from(chunk));
  expect(Buffer.concat(chunks)).toEqual(body);
});
it('FET send queues the frozen PDF and CC without reporting anything', async () => {
  const { service: fet } = setup();
  await fet.generate(actor, { outstanding: true });
  const emailMessage = {
    create: vi.fn(async ({ data }: any) => ({
      id: 'mail',
      invoice: null,
      ...data,
    })),
  };
  const tx = {
    emailMessage,
    $queryRaw: vi.fn(),
    fetReport: { findUnique: vi.fn(async () => ({ deletedAt: null })) },
  };
  const prisma = {
    ...tx,
    $transaction: vi.fn(async (fn: any) => fn(tx)),
    user: {
      findUnique: vi.fn(async () => ({
        firstName: 'Desk',
        lastName: 'User',
        email: actor.email,
      })),
    },
  };
  const mail = { driverName: 'smtp', enqueue: vi.fn() };
  const s = new EmailsService(
    prisma as never,
    {} as never,
    mail as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    fet,
  );
  const result = await s.send(actor, {
    fetReportId: 'report',
    toEmail: 'accountant@example.com',
    cc: ['copy@example.com'],
    subject: 'FET {report_number}',
    body: 'Attached {report_fet_total}',
  });
  expect(result.status).toBe('QUEUED');
  expect(result.fetReportId).toBe('report');
  const message = mail.enqueue.mock.calls[0] as any;
  expect(message[0].cc).toEqual(['copy@example.com']);
  expect(message[0].attachments[0].contentType).toBe('application/pdf');
  expect((await fet.reportDetail('report')).sentAt).toBeNull();
});
