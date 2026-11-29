import { BRAND_TYPE } from '../brand/design-tokens.js';
import {
  cleanText,
  drawHairline,
  drawSectionHeading,
  ensureSpace,
  PDF_THEME,
} from './pdf.document.js';

export interface PdfTableColumn {
  header: string;
  width: number;
  align?: 'left' | 'right';
}

/** Column widths and the row-height measure, shared by drawing and measuring. */
function tableGeometry(doc: PDFKit.PDFDocument, columns: readonly PdfTableColumn[]) {
  const total = columns.reduce((sum, column) => sum + column.width, 0);
  const widths = columns.map(
    (column) => (column.width / total) * (doc.page.width - 96),
  );
  const size =
    columns.length > 6 ? BRAND_TYPE.pdf.caption : BRAND_TYPE.pdf.body;
  const height = (values: readonly string[], header = false) => {
    doc
      .font(header ? 'Brand-Bold' : 'Brand-Regular')
      .fontSize(header ? BRAND_TYPE.pdf.caption : size);
    return (
      Math.max(
        ...values.map((value, i) =>
          doc.heightOfString(cleanText(value), { width: widths[i]! - 12 }),
        ),
        12,
      ) + 16
    );
  };
  return { widths, size, height };
}

/** The height `drawTable` will use on one page, including its trailing gap. */
export function measureTable(
  doc: PDFKit.PDFDocument,
  columns: readonly PdfTableColumn[],
  rows: readonly (readonly string[])[],
): number {
  const { height } = tableGeometry(doc, columns);
  const labels = columns.map((column) => column.header.toUpperCase());
  return height(labels, true) + rows.reduce((sum, row) => sum + height(row), 0) + 12;
}

/** A shared grid with measured, unsplit rows and repeated column labels. Widths are proportions. */
export function drawTable(
  doc: PDFKit.PDFDocument,
  columns: readonly PdfTableColumn[],
  rows: readonly (readonly string[])[],
): void {
  const { widths, size, height } = tableGeometry(doc, columns);
  const paint = (
    values: readonly string[],
    header: boolean,
    rowHeight: number,
  ) => {
    const y = doc.y;
    if (header)
      doc
        .save()
        .rect(48, y, doc.page.width - 96, rowHeight)
        .fill(PDF_THEME.surface)
        .restore();
    let x = 48;
    values.forEach((value, i) => {
      doc
        .font(header ? 'Brand-Bold' : 'Brand-Regular')
        .fontSize(header ? BRAND_TYPE.pdf.caption : size)
        .fillColor(header ? PDF_THEME.muted : PDF_THEME.body)
        .text(cleanText(value), x + 6, y + 8, {
          width: widths[i]! - 12,
          height: rowHeight - 14,
          ellipsis: true,
          align: columns[i]!.align ?? 'left',
        });
      x += widths[i]!;
    });
    drawHairline(doc, y + rowHeight);
    doc.y = y + rowHeight;
  };
  const labels = columns.map((column) => column.header.toUpperCase());
  const headerHeight = height(labels, true);
  ensureSpace(
    doc,
    headerHeight + (rows[0] ? Math.min(height(rows[0]), 200) : 0),
  );
  paint(labels, true, headerHeight);
  for (const row of rows) {
    // An impossibly tall single row is clipped to one page rather than split.
    const rowHeight = Math.min(
      height(row),
      doc.page.height - 164 - headerHeight,
    );
    if (doc.y + rowHeight > doc.page.height - 100) {
      doc.addPage();
      doc.y = 64;
      paint(labels, true, headerHeight);
    }
    paint(row, false, rowHeight);
  }
  doc.y += 12;
}

const TOTALS_COLUMNS: readonly PdfTableColumn[] = [
  { header: 'Description', width: 3 },
  { header: 'Amount', width: 1, align: 'right' },
];
/** Section heading height (`drawSectionHeading`) and the drawn total bar (its trailing gap may cross the page). */
const HEADING_HEIGHT = 20;
const TOTAL_BAR_HEIGHT = 36;

/**
 * The price lines and their total, kept together: a total never sits alone at
 * the top of a page, away from the lines it adds up. When the whole block
 * (with its heading) fits on a page but not on this one, it starts a new page.
 * A breakdown too long for any page flows, repeating its column labels.
 */
export function drawTotalsBlock(
  doc: PDFKit.PDFDocument,
  lines: readonly { label: string; value: string }[],
  total: { label: string; value: string },
  heading?: string,
): void {
  const rows = lines.map((line) => [line.label, line.value]);
  const blockHeight =
    (heading ? HEADING_HEIGHT : 0) + measureTable(doc, TOTALS_COLUMNS, rows) + TOTAL_BAR_HEIGHT;
  const bottomLimit = doc.page.height - 100;
  if (doc.y + blockHeight > bottomLimit && blockHeight <= bottomLimit - 64) {
    doc.addPage();
    doc.y = 64;
  }
  if (heading) drawSectionHeading(doc, heading);
  drawTable(doc, TOTALS_COLUMNS, rows);
  ensureSpace(doc, TOTAL_BAR_HEIGHT);
  const y = doc.y;
  doc
    .save()
    .rect(48, y, doc.page.width - 96, 36)
    .fill(PDF_THEME.surface)
    .restore();
  doc
    .font('Brand-Bold')
    .fontSize(BRAND_TYPE.pdf.total)
    .fillColor(PDF_THEME.strongRule)
    .text(total.label.toUpperCase(), 58, y + 10, {
      width: doc.page.width - 266,
      lineBreak: false,
    });
  doc.text(total.value, doc.page.width - 198, y + 10, {
    width: 140,
    align: 'right',
    lineBreak: false,
  });
  doc.y = y + 48;
}

/** Flow long notes within the same footer reserve as tables. */
export function drawNotesBlock(
  doc: PDFKit.PDFDocument,
  title: string,
  text: string | null | undefined,
): void {
  if (!text?.trim()) return;
  drawSectionHeading(doc, title);
  const oldBottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 100;
  doc
    .font('Brand-Regular')
    .fontSize(BRAND_TYPE.pdf.small)
    .fillColor(PDF_THEME.body)
    .text(text.trim(), 48, doc.y, { width: doc.page.width - 96, lineGap: 2.5 });
  doc.page.margins.bottom = oldBottom;
  doc.y += 14;
}
