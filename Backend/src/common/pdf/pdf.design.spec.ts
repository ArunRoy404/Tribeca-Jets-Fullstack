import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  createPdfDocument,
  drawDocumentTitle,
  finalizePdf,
  type PdfCompanyBrand,
} from './pdf.document.js';
import { drawNotesBlock, drawTable, drawTotalsBlock } from './pdf.blocks.js';
import {
  renderBrandingPreviewPdf,
  renderInvoicePdf,
  renderItineraryPdf,
  renderOperationsReportPdf,
  renderQuotePdf,
} from './pdf.templates.js';

vi.mock('node:fs', async (original) => ({
  ...(await original<object>()),
  existsSync: vi.fn((await original<typeof import('node:fs')>()).existsSync),
}));

const brand: PdfCompanyBrand = {
  companyName: 'Sample Charter Co.',
  contact: null,
  showLogo: true,
  showBrokerContact: false,
  defaultQuoteTerms: null,
  logoBuffer: null,
};
describe('shared PDF identity and pagination', () => {
  it('falls back to Helvetica if an embedded font is missing', async () => {
    vi.mocked(existsSync).mockReturnValueOnce(false);
    const doc = createPdfDocument({
      title: 'Fallback',
      companyName: brand.companyName,
    });
    doc.text('Font fallback still renders');
    const bytes = await finalizePdf(doc, brand, 'Fallback');
    expect(bytes.toString('latin1')).toContain('/BaseFont /Helvetica');
  });
  it('sets company metadata in all five renderers and embeds the brand font', async () => {
    const buffers = await Promise.all([
      renderQuotePdf(
        {
          reference: 1,
          version: 1,
          status: 'DRAFT',
          validUntil: null,
          departureDate: null,
          basePrice: 100,
          fetEnabled: false,
          fetRate: 0,
          fetAmount: 0,
          extrasTotal: 0,
          totalPrice: 100,
        },
        brand,
      ),
      renderItineraryPdf({ tripReference: 'TJ-1', status: 'PENDING' }, brand),
      renderInvoicePdf(
        {
          number: 'INV-1',
          status: 'DRAFT',
          state: 'DUE',
          amount: 100,
          fetAmount: 0,
          total: 100,
          paid: 0,
          balance: 100,
        },
        brand,
      ),
      renderOperationsReportPdf(
        {
          periodLabel: 'November 2026',
          rows: [],
          totals: {
            tripCount: 0,
            revenue: 0,
            fet: 0,
            profit: 0,
            marginPercentage: null,
          },
        },
        brand,
      ),
      renderBrandingPreviewPdf(brand),
    ]);
    for (const buffer of buffers) {
      const pdf = buffer.toString('latin1');
      expect(pdf).toContain('(Sample Charter Co. Command Center)');
      expect(pdf).toContain('(Sample Charter Co.)');
      expect(pdf).toMatch(/\/BaseFont \/[A-Z]+\+Montserrat-Regular/);
      expect(pdf).toMatch(/\/BaseFont \/[A-Z]+\+Montserrat-Bold/);
      expect(pdf).not.toContain('Tribeca');
    }
  });
  it('keeps a price breakdown with its total: the block moves to a new page rather than strand the total', () => {
    const doc = createPdfDocument({ title: 'Test', companyName: brand.companyName });
    const lines = [
      { label: 'Base Charter Price', value: '$20,000.00' },
      { label: 'Catering', value: '$500.00' },
      { label: 'Federal Excise Tax (7.5%)', value: '$1,500.00' },
    ];
    let page = 0;
    doc.on('pageAdded', () => (page += 1));
    const drawnOn = new Map<string, number>();
    const original = doc.text.bind(doc);
    vi.spyOn(doc, 'text').mockImplementation(((value: unknown, ...rest: unknown[]) => {
      if (typeof value === 'string' && !drawnOn.has(value)) drawnOn.set(value, page);
      return (original as (...args: unknown[]) => PDFKit.PDFDocument)(value, ...rest);
    }) as never);
    // Room for the heading and the lines, but not the total bar as well.
    doc.y = doc.page.height - 100 - 150;
    drawTotalsBlock(doc, lines, { label: 'Total Charter Investment', value: '$22,000.00' }, 'Charter Investment Breakdown');
    expect(doc.bufferedPageRange().count).toBe(2);
    // Heading, lines and total all land on the second page, together.
    expect(drawnOn.get('CHARTER INVESTMENT BREAKDOWN')).toBe(1);
    expect(drawnOn.get('Base Charter Price')).toBe(1);
    expect(drawnOn.get('TOTAL CHARTER INVESTMENT')).toBe(1);
    expect(doc.y).toBeLessThan(doc.page.height - 100);

    const roomy = createPdfDocument({ title: 'Test', companyName: brand.companyName });
    drawTotalsBlock(roomy, lines, { label: 'Total Charter Investment', value: '$22,000.00' }, 'Charter Investment Breakdown');
    expect(roomy.bufferedPageRange().count).toBe(1);
  });

  it('repeats table headers, keeps each row together and labels every buffered page', async () => {
    const doc = createPdfDocument({
      title: 'Test',
      companyName: brand.companyName,
    });
    const added = vi.fn();
    doc.on('pageAdded', added);
    const text = vi.spyOn(doc, 'text');
    drawDocumentTitle(doc, { eyebrow: 'ITINERARY', title: 'TJ-1' });
    drawTable(
      doc,
      [
        { header: 'Name', width: 3 },
        { header: 'Amount', width: 1, align: 'right' },
      ],
      Array.from({ length: 60 }, (_, i) => [
        `Passenger ${i + 1} with a long name that wraps onto two lines`,
        '$1,200.00',
      ]),
    );
    const count = doc.bufferedPageRange().count;
    expect(count).toBeGreaterThan(1);
    expect(text.mock.calls.filter(([value]) => value === 'NAME')).toHaveLength(
      count,
    );
    await finalizePdf(doc, brand, 'TJ-1');
    expect(added).toHaveBeenCalledTimes(count - 1);

    for (let page = 1; page <= count; page++)
      expect(
        text.mock.calls.some(([value]) =>
          String(value).includes(`Page ${page} of ${count}`),
        ),
      ).toBe(true);
    const footerCalls = text.mock.calls.filter(([value]) =>
      /Page \d+ of \d+/.test(String(value)),
    );
    expect(footerCalls).toHaveLength(count);
  });
  it('draws the entire contact block only when enabled and flows long notes above it', async () => {
    for (const contact of [
      null,
      {
        email: 'desk@example.com',
        website: 'www.example.com',
        phone: '555-0100',
        address: '1 Sample Street',
        clientServicesLabel: 'Client Services',
      },
    ]) {
      const doc = createPdfDocument({
        title: 'Contact',
        companyName: brand.companyName,
      });
      const text = vi.spyOn(doc, 'text');
      drawNotesBlock(
        doc,
        'Terms',
        'Availability requires confirmation. '.repeat(400),
      );
      const count = doc.bufferedPageRange().count;
      await finalizePdf(doc, { ...brand, contact }, 'Contact');
      const contacts = text.mock.calls.filter(([value]) =>
        String(value).includes('desk@example.com'),
      );
      expect(contacts).toHaveLength(contact ? count : 0);
    }
  });
});
