import { drawFboBlock, type PdfFbo } from './pdf.fbo.js';
import { BRAND_TYPE } from '../brand/design-tokens.js';
import { drawTable, drawTotalsBlock, drawNotesBlock } from './pdf.blocks.js';
import {
  airportCodeLabel,
  cleanText,
  clientDisplayName,
  createPdfDocument,
  DASH,
  drawBrokerAdvisorBlock,
  drawDocumentTitle,
  drawKeyValueGrid,
  drawLetterhead,
  drawRouteBanner,
  drawSectionHeading,
  ensureSpace,
  finalizePdf,
  formatPdfDate,
  formatPdfMoney,
  formatPdfPercent,
  PDF_THEME,
  type PdfAirportSummary,
  type PdfBrokerContact,
  type PdfCompanyBrand,
} from './pdf.document.js';

// ---- 1. Quote PDF ---------------------------------------------------------

export interface QuotePdfData {
  reference: number | string;
  version: number;
  status: string;
  validUntil: Date | string | null;
  sentAt?: Date | string | null;
  createdAt?: Date | string | null;
  departureDate: Date | string | null;
  returnDate?: Date | string | null;
  passengers?: number | null;
  quotedAircraft?: string | null;
  basePrice: number;
  fetEnabled: boolean;
  fetIncluded?: boolean;
  fetRate: number;
  fetAmount: number;
  extrasTotal: number;
  totalPrice: number;
  depositAmount?: number | null;
  lineItems?: ReadonlyArray<{
    description?: string;
    label?: string;
    amount?: number | null;
    included?: boolean;
  }>;
  terms?: string | null;
  client?: {
    firstName?: string | null;
    lastName?: string | null;
    companyName?: string | null;
    email?: string | null;
  } | null;
  assignedBroker?: PdfBrokerContact | null;
  originAirport?: PdfAirportSummary | null;
  destinationAirport?: PdfAirportSummary | null;
  aircraft?: {
    tailNumber?: string | null;
    model?: string | null;
    category?: string | null;
    maxPassengers?: number | null;
    rangeNm?: number | null;
  } | null;
  operator?: {
    name?: string | null;
  } | null;
}

export async function renderQuotePdf(
  quote: QuotePdfData,
  brand: PdfCompanyBrand,
  exteriorPhotoBuffer?: Buffer | null,
  interiorPhotoBuffer?: Buffer | null,
): Promise<Buffer> {
  const refLabel = String(quote.reference).startsWith('Q-')
    ? String(quote.reference)
    : `Q-${quote.reference}`;
  const doc = createPdfDocument({
    companyName: brand.companyName,
    title: `Charter Quotation ${refLabel}`,
  });

  drawLetterhead(doc, brand);
  drawDocumentTitle(doc, {
    eyebrow: `QUOTE · Charter Quotation · Version ${quote.version}`,
    title: refLabel,
    subtitle: `Prepared for ${clientDisplayName(quote.client)}`,
    status: quote.status.replace(/_/g, ' '),
    dateLabel: quote.validUntil
      ? `Valid until ${formatPdfDate(quote.validUntil)}`
      : `Issued ${formatPdfDate(quote.createdAt)}`,
  });

  drawRouteBanner(doc, {
    origin: quote.originAirport ?? null,
    destination: quote.destinationAirport ?? null,
    departureLabel: formatPdfDate(quote.departureDate),
    secondaryDateLabel: quote.returnDate
      ? `Return ${formatPdfDate(quote.returnDate)}`
      : 'One-Way Charter',
  });

  drawSectionHeading(doc, 'Client & Aircraft Specification');
  const aircraftModel = quote.aircraft?.model || quote.quotedAircraft || DASH;
  const tailNumber = quote.aircraft?.tailNumber || DASH;
  const category = quote.aircraft?.category
    ? quote.aircraft.category.replace(/_/g, ' ')
    : DASH;
  const capacity =
    quote.aircraft?.maxPassengers !== null &&
    quote.aircraft?.maxPassengers !== undefined
      ? `${quote.aircraft.maxPassengers} seats`
      : DASH;

  drawKeyValueGrid(
    doc,
    [
      { label: 'Client', value: clientDisplayName(quote.client) },
      { label: 'Client Email', value: quote.client?.email ?? DASH },
      {
        label: 'Passengers',
        value: quote.passengers ? `${quote.passengers} pax` : DASH,
      },
      { label: 'Aircraft', value: aircraftModel },
      { label: 'Tail Number', value: tailNumber },
      { label: 'Cabin Category', value: category },
      { label: 'Seating Capacity', value: capacity },
      { label: 'Operator', value: quote.operator?.name ?? DASH },
      { label: 'Valid Through', value: formatPdfDate(quote.validUntil) },
    ],
    3,
  );

  if (exteriorPhotoBuffer || interiorPhotoBuffer) {
    ensureSpace(doc, 145);
    const topY = doc.y + 2;
    for (const [index, photo] of [
      exteriorPhotoBuffer,
      interiorPhotoBuffer,
    ].entries()) {
      if (!photo) continue;
      try {
        doc.image(
          photo,
          48 + (index === 1 && exteriorPhotoBuffer ? 260 : 0),
          topY,
          { fit: [240, 125] },
        );
      } catch {
        // Ignore an unrenderable raster without suppressing the other photo.
      }
    }
    doc.y = topY + 134;
  }

  const prices = [
    { label: 'Base Charter Price', value: formatPdfMoney(quote.basePrice) },
  ];
  for (const item of quote.lineItems ?? [])
    prices.push({
      label: item.description || item.label || 'Additional Service',
      value:
        item.included && item.amount == null
          ? 'Included'
          : formatPdfMoney(item.amount),
    });
  if (quote.fetEnabled)
    prices.push({
      label: `${quote.fetIncluded ? "Includes " : ""}Federal Excise Tax (${(Number(quote.fetRate) * 100).toFixed(1)}%)`,
      value: formatPdfMoney(quote.fetAmount),
    });
  drawTotalsBlock(
    doc,
    prices,
    {
      label: 'Total Charter Investment',
      value: formatPdfMoney(quote.totalPrice),
    },
    'Charter Investment Breakdown',
  );

  if (
    quote.depositAmount !== null &&
    quote.depositAmount !== undefined &&
    quote.depositAmount > 0
  ) {
    drawKeyValueGrid(
      doc,
      [
        {
          label: 'Deposit Required to Confirm',
          value: formatPdfMoney(quote.depositAmount),
        },
      ],
      2,
    );
  }

  const effectiveTerms =
    quote.terms?.trim() || brand.defaultQuoteTerms?.trim() || null;
  drawNotesBlock(doc, 'Terms & Conditions', effectiveTerms);

  drawBrokerAdvisorBlock(doc, brand, quote.assignedBroker);
  return finalizePdf(doc, brand, refLabel);
}

// ---- 2. Itinerary PDF -----------------------------------------------------

export interface ItineraryPdfLeg {
  departureFbo?: PdfFbo | null;
  arrivalFbo?: PdfFbo | null;
  sequence: number;
  originAirport?: (PdfAirportSummary & { defaultFbo?: PdfFbo | null }) | null;
  destinationAirport?:
    (PdfAirportSummary & { defaultFbo?: PdfFbo | null }) | null;
  departureDate?: Date | string | null;
  departureTime?: string | null;
}

export interface ItineraryPdfPassenger {
  fullName?: string | null;
  dateOfBirth?: Date | string | null;
  passportNumber?: string | null;
}

export interface ItineraryPdfData {
  tripReference: string;
  status: string;
  tripStatus?: string | null;
  departureDate?: Date | string | null;
  departureTime?: string | null;
  arrivalTime?: string | null;
  flightTime?: string | null;
  miles?: string | null;
  catering?: string | null;
  groundTransport?: string | null;
  operatorItineraryText?: string | null;
  notes?: string | null;
  client?: {
    firstName?: string | null;
    lastName?: string | null;
    companyName?: string | null;
  } | null;
  assignedBroker?: PdfBrokerContact | null;
  operator?: { name?: string | null } | null;
  aircraft?: { tailNumber?: string | null; model?: string | null } | null;
  aircraftDescription?: string | null;
  originAirport?: PdfAirportSummary | null;
  destinationAirport?: PdfAirportSummary | null;
  legs?: readonly ItineraryPdfLeg[];
  passengers?: readonly ItineraryPdfPassenger[];
}

export interface ItineraryPdfPhotos {
  logoBuffer?: Buffer | null;
  exteriorBuffer?: Buffer | null;
  interiorBuffer?: Buffer | null;
}

export async function renderItineraryPdf(
  itinerary: ItineraryPdfData,
  brand: PdfCompanyBrand,
  photos: ItineraryPdfPhotos = {},
): Promise<Buffer> {
  const refLabel = itinerary.tripReference || 'ITINERARY';
  const doc = createPdfDocument({
    companyName: brand.companyName,
    title: `Passenger Itinerary ${refLabel}`,
  });

  drawLetterhead(doc, brand, photos.logoBuffer);
  drawDocumentTitle(doc, {
    eyebrow: 'ITINERARY · Passenger Briefing & Flight Itinerary',
    title: refLabel,
    subtitle: `Prepared for ${clientDisplayName(itinerary.client)}`,
    status: itinerary.status.replace(/_/g, ' '),
    dateLabel: itinerary.departureDate
      ? `Departure ${formatPdfDate(itinerary.departureDate)}`
      : null,
  });

  const depSchedule =
    [
      formatPdfDate(itinerary.departureDate),
      itinerary.departureTime ? `${itinerary.departureTime} local` : null,
    ]
      .filter((p) => p && p !== DASH)
      .join(' \u00B7 ') || DASH;

  drawRouteBanner(doc, {
    origin: itinerary.originAirport ?? null,
    destination: itinerary.destinationAirport ?? null,
    departureLabel: depSchedule,
    secondaryDateLabel: itinerary.arrivalTime
      ? `Est. Arrival ${itinerary.arrivalTime} local`
      : null,
  });

  drawSectionHeading(doc, 'Aircraft & Flight Summary');
  const aircraftModel =
    itinerary.aircraft?.model || itinerary.aircraftDescription || DASH;
  drawKeyValueGrid(
    doc,
    [
      { label: 'Aircraft', value: aircraftModel },
      { label: 'Tail Number', value: itinerary.aircraft?.tailNumber ?? DASH },
      { label: 'Operator', value: itinerary.operator?.name ?? DASH },
      { label: 'Flight Duration', value: itinerary.flightTime ?? DASH },
      { label: 'Distance (Miles)', value: itinerary.miles ?? DASH },
      {
        label: 'Trip Status',
        value: itinerary.tripStatus
          ? itinerary.tripStatus.replace(/_/g, ' ')
          : DASH,
      },
    ],
    3,
  );

  if (photos.exteriorBuffer || photos.interiorBuffer) {
    ensureSpace(doc, 145);
    const left = 48;
    const topY = doc.y + 2;
    let drewAny = false;
    if (photos.exteriorBuffer) {
      try {
        doc.image(photos.exteriorBuffer, left, topY, { fit: [240, 120] });
        drewAny = true;
      } catch {
        // Ignore invalid buffer
      }
    }
    if (photos.interiorBuffer) {
      try {
        doc.image(
          photos.interiorBuffer,
          photos.exteriorBuffer ? left + 260 : left,
          topY,
          { fit: [240, 120] },
        );
        drewAny = true;
      } catch {
        // Ignore invalid buffer
      }
    }
    if (drewAny) doc.y = topY + 132;
  }

  drawSectionHeading(doc, 'FBO Handling & Concierge Services');
  drawKeyValueGrid(
    doc,
    [
      { label: 'In-Flight Catering', value: itinerary.catering ?? DASH },
      { label: 'Ground Transport', value: itinerary.groundTransport ?? DASH },
    ],
    2,
  );

  for (const leg of itinerary.legs ?? []) {
    drawSectionHeading(
      doc,
      `Leg ${leg.sequence}: ${airportCodeLabel(leg.originAirport)} → ${airportCodeLabel(leg.destinationAirport)}`,
    );
    drawFboBlock(
      doc,
      'Departure FBO',
      leg.departureFbo ?? leg.originAirport?.defaultFbo,
    );
    drawFboBlock(
      doc,
      'Arrival FBO',
      leg.arrivalFbo ?? leg.destinationAirport?.defaultFbo,
    );
  }

  if (itinerary.legs && itinerary.legs.length > 1) {
    drawSectionHeading(doc, 'Flight Legs');
    drawTable(
      doc,
      [
        { header: 'Leg', width: 1, align: 'right' },
        { header: 'Route', width: 3 },
        { header: 'Departure', width: 3 },
      ],
      itinerary.legs.map((leg) => [
        String(leg.sequence),
        `${airportCodeLabel(leg.originAirport)} → ${airportCodeLabel(leg.destinationAirport)}`,
        [formatPdfDate(leg.departureDate), leg.departureTime]
          .filter(Boolean)
          .join(' · '),
      ]),
    );
  }

  drawSectionHeading(
    doc,
    `Passenger Manifest (${itinerary.passengers?.length ?? 0})`,
  );
  const left = 48;
  const passengers = itinerary.passengers ?? [];

  if (passengers.length === 0) {
    doc
      .font('Brand-Regular')
      .fontSize(BRAND_TYPE.pdf.body)
      .fillColor(PDF_THEME.muted)
      .text('No passengers recorded on manifest.', left, doc.y);
    doc.y += 18;
  } else {
    drawTable(
      doc,
      [
        { header: '#', width: 0.4, align: 'right' },
        { header: 'Full Name', width: 2.4 },
        { header: 'Date of Birth', width: 1.5 },
        { header: 'Passport / ID', width: 1.5, align: 'right' },
      ],
      passengers.map((pax, index) => [
        String(index + 1).padStart(2, '0'),
        cleanText(pax.fullName),
        formatPdfDate(pax.dateOfBirth),
        cleanText(pax.passportNumber),
      ]),
    );
  }
  drawNotesBlock(
    doc,
    'Operator Dispatch Briefing',
    itinerary.operatorItineraryText,
  );
  drawNotesBlock(doc, 'Additional Notes', itinerary.notes);

  drawBrokerAdvisorBlock(doc, brand, itinerary.assignedBroker);
  return finalizePdf(doc, brand, refLabel);
}

// ---- 3. Client Invoice PDF (Receivables) ----------------------------------

export interface InvoicePdfPayment {
  amount: number;
  paidAt: Date | string | null;
  method?: string | null;
  reference?: string | null;
}

export interface InvoicePdfData {
  description?: string | null;
  number: string;
  status: string;
  state: string;
  amount: number;
  fetAmount: number;
  total: number;
  paid: number;
  balance: number;
  issuedAt?: Date | string | null;
  dueDate?: Date | string | null;
  notes?: string | null;
  wireInstructions?: string | null;
  client?: {
    firstName?: string | null;
    lastName?: string | null;
    companyName?: string | null;
    email?: string | null;
    phone?: string | null;
  } | null;
  trip?: {
    reference: number | string;
    departureDate?: Date | string | null;
    assignedBroker?: PdfBrokerContact | null;
  } | null;
  payments?: readonly InvoicePdfPayment[];
}

export async function renderInvoicePdf(
  invoice: InvoicePdfData,
  brand: PdfCompanyBrand,
): Promise<Buffer> {
  const doc = createPdfDocument({
    companyName: brand.companyName,
    title: `Invoice ${invoice.number}`,
  });
  const tripRef = invoice.trip?.reference
    ? String(invoice.trip.reference).startsWith('TJ-')
      ? String(invoice.trip.reference)
      : `TJ-${invoice.trip.reference}`
    : DASH;

  drawLetterhead(doc, brand);
  drawDocumentTitle(doc, {
    eyebrow: 'INVOICE · Charter Invoice & Statement',
    title: invoice.number,
    subtitle: `Billed to ${clientDisplayName(invoice.client)}`,
    status: invoice.state.replace(/_/g, ' '),
    dateLabel: invoice.dueDate
      ? `Due ${formatPdfDate(invoice.dueDate)}`
      : `Issued ${formatPdfDate(invoice.issuedAt)}`,
  });

  drawSectionHeading(doc, 'Billing & Flight Details');
  drawKeyValueGrid(
    doc,
    [
      { label: 'Billed To', value: clientDisplayName(invoice.client) },
      { label: 'Client Email', value: invoice.client?.email ?? DASH },
      { label: 'Client Phone', value: invoice.client?.phone ?? DASH },
      { label: 'Trip Reference', value: tripRef },
      {
        label: invoice.trip ? 'Flight Date' : 'Description',
        value: invoice.trip ? formatPdfDate(invoice.trip.departureDate) : invoice.description ?? '—',
      },
      { label: 'Invoice Status', value: invoice.status.replace(/_/g, ' ') },
      { label: 'Date Issued', value: formatPdfDate(invoice.issuedAt) },
      { label: 'Payment Due Date', value: formatPdfDate(invoice.dueDate) },
    ],
    3,
  );

  drawTotalsBlock(
    doc,
    [
      {
        label: `Charter Flight Services (${tripRef})`,
        value: formatPdfMoney(invoice.amount),
      },
      {
        label: 'Federal Excise Tax (FET)',
        value: formatPdfMoney(invoice.fetAmount),
      },
      { label: 'Invoice Total', value: formatPdfMoney(invoice.total) },
      { label: 'Payments Received', value: formatPdfMoney(invoice.paid) },
    ],
    { label: 'Balance Due', value: formatPdfMoney(invoice.balance) },
    'Summary of Charges',
  );

  if (invoice.payments?.length) {
    drawSectionHeading(doc, 'Recorded Payments');
    drawTable(
      doc,
      [
        { header: 'Date', width: 1.3 },
        { header: 'Method', width: 1.2 },
        { header: 'Reference', width: 1.5 },
        { header: 'Amount', width: 1.3, align: 'right' },
      ],
      invoice.payments.map((payment) => [
        formatPdfDate(payment.paidAt),
        payment.method?.replace(/_/g, ' ') || DASH,
        cleanText(payment.reference),
        formatPdfMoney(payment.amount),
      ]),
    );
  }

  const wireText =
    invoice.wireInstructions?.trim() || brand.wireInstructions?.trim();
  const hasWireFields = Boolean(
    brand.wireBankName ||
    brand.wireAccountNumber ||
    brand.wireRoutingNumber ||
    brand.wireSwiftBic ||
    wireText,
  );

  if (hasWireFields) {
    drawSectionHeading(doc, 'Bank Wire Transfer Instructions');
    ensureSpace(doc, 44);

    const wireRows: Array<{ label: string; value: string | null | undefined }> =
      [
        { label: 'Bank Name', value: brand.wireBankName },
        {
          label: 'Beneficiary Name',
          value: brand.wireBeneficiaryName || brand.companyName,
        },
        { label: 'Routing / ABA #', value: brand.wireRoutingNumber },
        { label: 'Account Number', value: brand.wireAccountNumber },
        { label: 'SWIFT / BIC', value: brand.wireSwiftBic },
        { label: 'Remittance Reference', value: `Invoice ${invoice.number}` },
      ].filter((r) => Boolean(r.value));

    if (wireRows.length > 0) {
      drawKeyValueGrid(doc, wireRows, 3);
      doc.y += 6;
    }

    drawNotesBlock(doc, 'Wire Instructions', wireText);
  }
  drawNotesBlock(doc, 'Invoice Notes', invoice.notes);

  drawBrokerAdvisorBlock(doc, brand, invoice.trip?.assignedBroker);
  return finalizePdf(doc, brand, invoice.number);
}

// ---- 4. Operations Report PDF (Reports) -----------------------------------

export interface OperationsReportPdfRow {
  commissions?: number | null;
  netProfit?: number | null;
  reference: string;
  departure: string | null;
  status: string;
  client: string | null;
  broker: string | null;
  route: string | null;
  aircraft: string | null;
  operator: string | null;
  revenue: number | null;
  fet: number | null;
  operatorCost: number | null;
  profit: number | null;
  marginPercentage: number | null;
}

export interface OperationsReportPdfInput {
  expenses?: {included:number;excluded:number;categories:{category:string;label:string;count:number;included:number;excluded:number;total:number}[]};
  periodLabel: string;
  rows: readonly OperationsReportPdfRow[];
  totals: {
    commissions?: number | null;
    netProfit?: number | null;
    netProfitTripCount?: number;
    otherInvoiced?: number;
    reimbursementsPaid?: number;
    tripCount: number;
    revenue: number;
    fet: number;
    profit: number;
    marginPercentage: number | null;
  };
}

export async function renderOperationsReportPdf(
  report: OperationsReportPdfInput,
  brand: PdfCompanyBrand,
): Promise<Buffer> {
  const doc = createPdfDocument({
    companyName: brand.companyName,
    title: `Operations Report (${report.periodLabel})`,
    layout: 'landscape',
  });

  drawLetterhead(doc, brand);
  drawDocumentTitle(doc, {
    eyebrow: 'Financial & Operations Ledger',
    title: 'Operations Report',
    subtitle: `Period: ${report.periodLabel}`,
    status: `${report.totals.tripCount} ${report.totals.tripCount === 1 ? 'Operation' : 'Operations'}`,
    dateLabel: `Generated ${formatPdfDate(new Date())}`,
  });

  drawSectionHeading(doc, 'Executive Summary');
  drawKeyValueGrid(
    doc,
    [
      { label: 'Total Operations', value: String(report.totals.tripCount) },
      { label: 'Total Revenue', value: formatPdfMoney(report.totals.revenue) },
      { label: 'Other invoiced (no trip)', value: formatPdfMoney(report.totals.otherInvoiced ?? null) },
      ...(report.totals.reimbursementsPaid === undefined ? [] : [{label:'Reimbursements paid (overhead)',value:formatPdfMoney(report.totals.reimbursementsPaid)}]),
      { label: 'FET Charged', value: formatPdfMoney(report.totals.fet) },
      ...(report.totals.commissions === undefined ? [] : [
        { label: 'Commissions', value: formatPdfMoney(report.totals.commissions) },
        { label: 'Tribeca net profit', value: formatPdfMoney(report.totals.netProfit ?? null) },
      ]),
      {
        label: 'Profit (after expenses) · Margin',
        value: `${formatPdfMoney(report.totals.profit)} (${formatPdfPercent(report.totals.marginPercentage)})`,
      },
    ],
    3,
  );

  if (report.expenses) {
    drawSectionHeading(doc,'Expenses by category');
    drawKeyValueGrid(doc,[{label:'Included',value:formatPdfMoney(report.expenses.included)},{label:'Excluded',value:formatPdfMoney(report.expenses.excluded)}],2);
    drawTable(doc,['Category','Count','Included','Excluded','Total'].map(header=>({header,width:1})),
      report.expenses.categories.map(r=>[r.label,String(r.count),formatPdfMoney(r.included),formatPdfMoney(r.excluded),formatPdfMoney(r.total)]));
  }
  if (report.totals.netProfitTripCount !== undefined) {
    drawNotesBlock(doc, 'Net profit coverage', `${report.totals.netProfitTripCount} of ${report.totals.tripCount} operations have both profit and commissions on file.`);
  }
  drawSectionHeading(doc, 'Operations Breakdown');
  const cols = [
    { header: 'TRIP', width: 52, align: 'left' as const },
    { header: 'DEPARTURE', width: 62, align: 'left' as const },
    { header: 'STATUS', width: 62, align: 'left' as const },
    { header: 'CLIENT', width: 96, align: 'left' as const },
    { header: 'BROKER', width: 82, align: 'left' as const },
    { header: 'ROUTE', width: 74, align: 'left' as const },
    { header: 'AIRCRAFT', width: 78, align: 'left' as const },
    { header: 'REVENUE', width: 66, align: 'right' as const },
    { header: 'OP COST', width: 66, align: 'right' as const },
    { header: 'PROFIT', width: 64, align: 'right' as const },
  ];

  if (!report.rows.length) {
    drawNotesBlock(doc, 'Operations', 'No operations recorded in this window.');
  } else {
    drawTable(
      doc,
      cols,
      report.rows.map((row) => [
        row.reference,
        row.departure ?? DASH,
        row.status.replace(/_/g, ' '),
        cleanText(row.client),
        cleanText(row.broker),
        cleanText(row.route),
        cleanText(row.aircraft),
        formatPdfMoney(row.revenue),
        formatPdfMoney(row.operatorCost),
        formatPdfMoney(row.profit),
      ]),
    );
  }

  if (report.totals.commissions !== undefined && report.rows.length) {
    drawSectionHeading(doc, 'Commissions and Tribeca Net Profit');
    drawTable(doc, [
      { header: 'TRIP', width: 1 }, { header: 'PROFIT AFTER EXPENSES', width: 2 },
      { header: 'COMMISSIONS', width: 2 }, { header: 'TRIBECA NET PROFIT', width: 2 },
    ], report.rows.map(row => [row.reference, formatPdfMoney(row.profit),
      formatPdfMoney(row.commissions ?? null), formatPdfMoney(row.netProfit ?? null)]));
  }

  return finalizePdf(doc, brand, 'Operations Report');
}

// ---- 5. Branding Header Preview PDF (Settings › Company & Branding) -------

export async function renderBrandingPreviewPdf(
  brand: PdfCompanyBrand,
  actor?: PdfBrokerContact | null,
): Promise<Buffer> {
  const doc = createPdfDocument({
    companyName: brand.companyName,
    title: `${brand.companyName} — Document Identity Preview`,
  });

  drawLetterhead(doc, brand);
  drawDocumentTitle(doc, {
    eyebrow: 'Document Identity Preview',
    title: 'Sample Charter Document',
    subtitle: 'Reflects the current Company & Branding letterhead settings.',
    status: 'PREVIEW',
    dateLabel: formatPdfDate(new Date()),
  });

  drawSectionHeading(doc, 'Active Document Identity Settings');
  drawKeyValueGrid(
    doc,
    [
      { label: 'Company Name', value: brand.companyName },
      {
        label: 'Company Logo on Documents',
        value: brand.showLogo ? 'Enabled' : 'Hidden',
      },
      {
        label: 'Company Contact Block',
        value: brand.contact ? 'Enabled (All filled lines shown)' : 'Hidden',
      },
      {
        label: 'Assigned Broker Contact',
        value: brand.showBrokerContact ? 'Enabled' : 'Hidden',
      },
      {
        label: 'Client Services Footer',
        value: brand.contact?.clientServicesLabel || brand.companyName,
      },
    ],
    2,
  );

  drawBrokerAdvisorBlock(
    doc,
    brand,
    actor ?? {
      firstName: 'Assigned',
      lastName: 'Advisor',
      email: brand.contact?.email ?? 'advisor@example.com',
      phone: brand.contact?.phone ?? null,
    },
  );

  return finalizePdf(doc, brand, 'Branding Preview');
}
