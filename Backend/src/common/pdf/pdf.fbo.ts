import { drawNotesBlock } from './pdf.blocks.js';
export interface PdfFbo {
  name?: string | null;
  addressLine?: string | null;
  city?: string | null;
  region?: string | null;
  postalCode?: string | null;
  country?: string | null;
  phone?: string | null;
  email?: string | null;
}
export function drawFboBlock(
  doc: PDFKit.PDFDocument,
  label: string,
  fbo?: PdfFbo | null,
) {
  const lines = fbo
    ? [
        fbo.name,
        fbo.addressLine,
        [fbo.city, fbo.region, fbo.postalCode].filter(Boolean).join(', '),
        fbo.country,
        fbo.phone,
        fbo.email,
      ].filter(Boolean)
    : ['FBO not on file'];
  drawNotesBlock(doc, label, lines.join('\n'));
}
