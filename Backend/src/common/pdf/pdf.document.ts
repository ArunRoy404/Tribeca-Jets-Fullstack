import {
  DASH,
  cleanText,
  airportCodeLabel,
  airportSubLabel,
  personFullName,
  type PdfAirportSummary,
} from './pdf.format.js';
export * from './pdf.format.js';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  BRAND_COLORS,
  BRAND_FONT,
  BRAND_TYPE,
} from '../brand/design-tokens.js';
import PDFDocument from 'pdfkit';

export const PDF_CONTENT_TYPE = 'application/pdf';

export interface PdfContactBlock {
  email: string | null;
  website: string | null;
  phone: string | null;
  address: string | null;
  clientServicesLabel: string | null;
}

export interface PdfCompanyBrand {
  companyName: string;
  contact: PdfContactBlock | null;
  showLogo: boolean;
  showBrokerContact: boolean;
  defaultQuoteTerms: string | null;
  logoBuffer: Buffer | null;
  wireBankName?: string | null;
  wireBeneficiaryName?: string | null;
  wireRoutingNumber?: string | null;
  wireAccountNumber?: string | null;
  wireSwiftBic?: string | null;
  wireInstructions?: string | null;
}

export interface PdfBrokerContact {
  firstName: string;
  lastName: string;
  email?: string | null;
  phone?: string | null;
}

export interface PdfKeyValueItem {
  label: string;
  value: string | null | undefined;
}

export const PDF_THEME = {
  ink: BRAND_COLORS.ink,
  body: BRAND_COLORS.ink,
  muted: BRAND_COLORS.muted,
  subtle: BRAND_COLORS.muted,
  rule: BRAND_COLORS.border,
  strongRule: BRAND_COLORS.accentText,
  surface: BRAND_COLORS.page,
} as const;
const pageHeaders = new WeakMap<PDFKit.PDFDocument, DocumentTitleMeta>();
export const PDF_FONTS = {
  regular: 'Brand-Regular',
  semibold: 'Brand-SemiBold',
  bold: 'Brand-Bold',
} as const;

export interface CreatePdfOptions {
  title: string;
  companyName?: string;
  layout?: 'portrait' | 'landscape';
}

export function createPdfDocument(
  options: CreatePdfOptions,
): PDFKit.PDFDocument {
  const companyName = options.companyName ?? 'Company';
  const doc = new PDFDocument({
    size: 'LETTER',
    layout: options.layout ?? 'portrait',
    margins: { top: 44, bottom: 52, left: 48, right: 48 },
    bufferPages: true,
    info: {
      Title: options.title,
      Creator: `${companyName} Command Center`,
      Producer: `${companyName} Command Center`,
      Author: companyName,
    },
  });
  // Register once per document. Fresh aliases avoid PDFKit's cached default Helvetica.
  const fonts = [
    ['Brand-Regular', 'Regular'],
    ['Brand-SemiBold', 'SemiBold'],
    ['Brand-Bold', 'Bold'],
  ];
  const paths = fonts.map(([alias, weight]) => [
    alias!,
    fileURLToPath(
      new URL(
        `../../../assets/fonts/${BRAND_FONT}-${weight}.ttf`,
        import.meta.url,
      ),
    ),
  ]);
  if (paths.every(([, path]) => existsSync(path!))) {
    for (const [alias, path] of paths) doc.registerFont(alias!, path!);
  } else {
    doc.registerFont('Brand-Regular', 'Helvetica');
    doc.registerFont('Brand-SemiBold', 'Helvetica-Bold');
    doc.registerFont('Brand-Bold', 'Helvetica-Bold');
  }
  doc.on('pageAdded', () => {
    doc.y = 64;
  });
  doc.font('Brand-Regular');
  return doc;
}

export function drawHairline(
  doc: PDFKit.PDFDocument,
  y: number,
  left = 48,
  right = doc.page.width - 48,
  color: string = PDF_THEME.rule,
  weight = 0.5,
): void {
  doc
    .save()
    .lineWidth(weight)
    .strokeColor(color)
    .moveTo(left, y)
    .lineTo(right, y)
    .stroke()
    .restore();
}

/** Company wordmark is the fallback; no built-in customer-specific mark. */
export function drawLetterhead(
  doc: PDFKit.PDFDocument,
  brand: PdfCompanyBrand,
  overrideLogoBuffer?: Buffer | null,
): number {
  const left = 48;
  const right = doc.page.width - 48;
  const logo = overrideLogoBuffer ?? brand.logoBuffer;
  let drawn = false;
  if (brand.showLogo && logo) {
    try {
      doc.image(logo, left, 42, { fit: [160, 44] });
      drawn = true;
    } catch {
      /* wordmark below */
    }
  }
  if (!drawn)
    doc
      .font('Brand-Bold')
      .fontSize(BRAND_TYPE.pdf.wordmark)
      .fillColor(PDF_THEME.ink)
      .text(brand.companyName, left, 46, {
        width: right - left,
        height: 40,
        ellipsis: true,
      });
  drawHairline(doc, 98, left, right, BRAND_COLORS.accent, 2);
  doc.y = 114;
  return doc.y;
}

export interface DocumentTitleMeta {
  eyebrow: string;
  title: string;
  subtitle?: string | null;
  status?: string | null;
  dateLabel?: string | null;
}

export function drawDocumentTitle(
  doc: PDFKit.PDFDocument,
  meta: DocumentTitleMeta,
): number {
  const left = 48;
  const right = doc.page.width - 48;
  const topY = doc.y;
  pageHeaders.set(doc, meta);

  doc
    .font('Brand-Bold')
    .fontSize(BRAND_TYPE.pdf.caption)
    .fillColor(PDF_THEME.muted)
    .text(meta.eyebrow.toUpperCase(), left, topY, {
      characterSpacing: 1.8,
      lineBreak: false,
    });

  doc
    .font('Brand-Bold')
    .fontSize(BRAND_TYPE.pdf.title)
    .fillColor(PDF_THEME.ink)
    .text(meta.title, left, topY + 13, {
      characterSpacing: 0.2,
      lineBreak: false,
    });

  let leftEnd = topY + 36;
  if (meta.subtitle) {
    doc
      .font('Brand-Regular')
      .fontSize(BRAND_TYPE.pdf.body)
      .fillColor(PDF_THEME.body)
      .text(meta.subtitle, left, topY + 36, { width: 320 });
    leftEnd = doc.y;
  }

  let rightY = topY;
  if (meta.status) {
    doc
      .font('Brand-Bold')
      .fontSize(BRAND_TYPE.pdf.small)
      .fillColor(PDF_THEME.ink)
      .text(meta.status.toUpperCase(), right - 180, rightY, {
        width: 180,
        align: 'right',
        characterSpacing: 1.2,
        lineBreak: false,
      });
    rightY += 14;
  }
  if (meta.dateLabel) {
    doc
      .font('Brand-Regular')
      .fontSize(BRAND_TYPE.pdf.small)
      .fillColor(PDF_THEME.muted)
      .text(meta.dateLabel, right - 180, rightY, {
        width: 180,
        align: 'right',
        lineBreak: false,
      });
    rightY += 12;
  }

  doc.y = Math.max(leftEnd, rightY) + 14;
  return doc.y;
}

export interface RouteBannerSpec {
  origin: PdfAirportSummary | null;
  destination: PdfAirportSummary | null;
  departureLabel: string;
  secondaryDateLabel?: string | null;
}

export function drawRouteBanner(
  doc: PDFKit.PDFDocument,
  route: RouteBannerSpec,
): number {
  const left = 48;
  const right = doc.page.width - 48;
  const width = right - left;
  const topY = doc.y;
  const height = 58;

  doc.save().rect(left, topY, width, height).fill(PDF_THEME.surface).restore();
  drawHairline(doc, topY, left, right, PDF_THEME.rule, 0.5);
  drawHairline(doc, topY + height, left, right, PDF_THEME.rule, 0.5);

  const originCode = airportCodeLabel(route.origin);
  const destCode = airportCodeLabel(route.destination);
  const originSub = airportSubLabel(route.origin) || 'Origin';
  const destSub = airportSubLabel(route.destination) || 'Destination';

  doc
    .font('Brand-Bold')
    .fontSize(BRAND_TYPE.pdf.route)
    .fillColor(PDF_THEME.ink)
    .text(originCode, left + 16, topY + 12, { width: 95, lineBreak: false });
  doc
    .font('Brand-Regular')
    .fontSize(BRAND_TYPE.pdf.small)
    .fillColor(PDF_THEME.muted)
    .text(originSub, left + 16, topY + 34, {
      width: 130,
      ellipsis: true,
      lineBreak: false,
    });

  // Minimal horizontal flight connector
  const lineStart = left + 145;
  const lineEnd = left + 195;
  const lineY = topY + 21;
  drawHairline(doc, lineY, lineStart, lineEnd, PDF_THEME.ink, 0.75);
  doc
    .save()
    .lineWidth(0.75)
    .strokeColor(PDF_THEME.ink)
    .moveTo(lineEnd - 4, lineY - 3)
    .lineTo(lineEnd, lineY)
    .lineTo(lineEnd - 4, lineY + 3)
    .stroke()
    .restore();

  doc
    .font('Brand-Bold')
    .fontSize(BRAND_TYPE.pdf.route)
    .fillColor(PDF_THEME.ink)
    .text(destCode, left + 210, topY + 12, { width: 95, lineBreak: false });
  doc
    .font('Brand-Regular')
    .fontSize(BRAND_TYPE.pdf.small)
    .fillColor(PDF_THEME.muted)
    .text(destSub, left + 210, topY + 34, {
      width: 140,
      ellipsis: true,
      lineBreak: false,
    });

  doc
    .font('Brand-Bold')
    .fontSize(BRAND_TYPE.pdf.caption)
    .fillColor(PDF_THEME.muted)
    .text('SCHEDULE', right - 165, topY + 13, {
      width: 150,
      align: 'right',
      characterSpacing: 1.2,
      lineBreak: false,
    });
  doc
    .font('Brand-Bold')
    .fontSize(BRAND_TYPE.pdf.body)
    .fillColor(PDF_THEME.ink)
    .text(route.departureLabel, right - 165, topY + 24, {
      width: 150,
      align: 'right',
      lineBreak: false,
    });

  if (route.secondaryDateLabel) {
    doc
      .font('Brand-Regular')
      .fontSize(BRAND_TYPE.pdf.small)
      .fillColor(PDF_THEME.muted)
      .text(route.secondaryDateLabel, right - 165, topY + 37, {
        width: 150,
        align: 'right',
        lineBreak: false,
      });
  }

  doc.y = topY + height + 18;
  return doc.y;
}

export function ensureSpace(
  doc: PDFKit.PDFDocument,
  neededHeight: number,
): void {
  const bottomLimit = doc.page.height - 100;
  if (doc.y + neededHeight > bottomLimit) {
    doc.addPage();
    doc.y = 64;
  }
}

export function drawSectionHeading(
  doc: PDFKit.PDFDocument,
  title: string,
): number {
  ensureSpace(doc, 36);
  const left = 48;
  const right = doc.page.width - 48;
  const y = doc.y;

  doc
    .font('Brand-SemiBold')
    .fontSize(BRAND_TYPE.pdf.section)
    .fillColor(BRAND_COLORS.accentText)
    .text(title.toUpperCase(), left, y, {
      characterSpacing: 1.6,
      lineBreak: false,
    });

  drawHairline(doc, y + 12, left, right, PDF_THEME.rule, 0.5);
  doc.y = y + 20;
  return doc.y;
}

export function drawKeyValueGrid(
  doc: PDFKit.PDFDocument,
  items: readonly PdfKeyValueItem[],
  columns: 2 | 3 | 4 = 3,
): number {
  const left = 48;
  const right = doc.page.width - 48;
  const totalWidth = right - left;
  const gap = 16;
  const colWidth = (totalWidth - gap * (columns - 1)) / columns;

  for (let i = 0; i < items.length; i += columns) {
    ensureSpace(doc, 34);
    const rowY = doc.y;
    let maxBottom = rowY + 26;

    for (let c = 0; c < columns; c += 1) {
      const item = items[i + c];
      if (!item) continue;
      const x = left + c * (colWidth + gap);
      doc
        .font('Brand-Bold')
        .fontSize(BRAND_TYPE.pdf.caption)
        .fillColor(PDF_THEME.muted)
        .text(item.label.toUpperCase(), x, rowY, {
          width: colWidth,
          characterSpacing: 1,
          lineBreak: false,
        });

      const val = cleanText(item.value);
      doc
        .font('Brand-Regular')
        .fontSize(BRAND_TYPE.pdf.body)
        .fillColor(PDF_THEME.ink)
        .text(val, x, rowY + 10.5, { width: colWidth });
      if (doc.y > maxBottom) maxBottom = doc.y;
    }

    doc.y = maxBottom + 8;
  }

  return doc.y;
}

export function drawBrokerAdvisorBlock(
  doc: PDFKit.PDFDocument,
  brand: PdfCompanyBrand,
  broker: PdfBrokerContact | null | undefined,
): number {
  if (!brand.showBrokerContact || !broker) return doc.y;
  const name = personFullName(broker);
  if (name === DASH && !broker.email && !broker.phone) return doc.y;

  ensureSpace(doc, 54);
  const left = 48;
  const right = doc.page.width - 48;
  const topY = doc.y + 4;

  drawHairline(doc, topY, left, right, PDF_THEME.rule, 0.5);
  doc
    .font('Brand-Bold')
    .fontSize(BRAND_TYPE.pdf.caption)
    .fillColor(PDF_THEME.muted)
    .text('YOUR CHARTER ADVISOR', left, topY + 10, {
      characterSpacing: 1.4,
      lineBreak: false,
    });

  const details = [name !== DASH ? name : null, broker.email, broker.phone]
    .filter(Boolean)
    .join('   \u00B7   ');
  doc
    .font('Brand-Regular')
    .fontSize(BRAND_TYPE.pdf.body)
    .fillColor(PDF_THEME.ink)
    .text(details || DASH, left, topY + 22, { width: right - left });

  const bottomY = Math.max(doc.y, topY + 36) + 6;
  drawHairline(doc, bottomY, left, right, PDF_THEME.rule, 0.5);
  doc.y = bottomY + 12;
  return doc.y;
}

export async function finalizePdf(
  doc: PDFKit.PDFDocument,
  brand: PdfCompanyBrand,
  referenceLabel: string,
): Promise<Buffer> {
  const range = doc.bufferedPageRange();
  const totalPages = range.count;
  for (let i = 0; i < totalPages; i += 1) {
    doc.switchToPage(range.start + i);
    const left = 48;
    const right = doc.page.width - 48;
    const footerY = doc.page.height - 44;
    // Footer text is intentionally below the body margin. Disable automatic
    // pagination while decorating a buffered page, or PDFKit creates blank pages.
    const bottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    if (i > 0) {
      const meta = pageHeaders.get(doc);
      doc
        .font('Brand-Bold')
        .fontSize(BRAND_TYPE.pdf.caption)
        .fillColor(PDF_THEME.ink)
        .text(
          `${meta?.eyebrow ?? doc.info.Title}  ·  ${referenceLabel}`,
          left,
          30,
          { width: right - left, lineBreak: false },
        );
      drawHairline(doc, 48);
    }
    drawHairline(doc, doc.page.height - 88);
    if (brand.contact) {
      const contact = [
        brand.companyName,
        brand.contact.website,
        brand.contact.email,
        brand.contact.phone,
        brand.contact.address,
      ]
        .filter(Boolean)
        .join(' · ');
      doc
        .font('Brand-Regular')
        .fontSize(BRAND_TYPE.pdf.caption)
        .fillColor(PDF_THEME.muted)
        .text(contact, left, doc.page.height - 79, {
          width: right - left,
          height: 30,
          align: 'center',
          ellipsis: true,
        });
    }
    doc
      .font('Brand-Regular')
      .fontSize(BRAND_TYPE.pdf.caption)
      .fillColor(PDF_THEME.subtle)
      .text(
        brand.contact?.clientServicesLabel?.trim() || brand.companyName,
        left,
        footerY,
        { width: 260, lineBreak: false },
      );
    doc.text(
      `${referenceLabel}   ·   Page ${i + 1} of ${totalPages}`,
      right - 220,
      footerY,
      {
        width: 220,
        align: 'right',
        lineBreak: false,
      },
    );
    doc.page.margins.bottom = bottomMargin;
  }

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}
