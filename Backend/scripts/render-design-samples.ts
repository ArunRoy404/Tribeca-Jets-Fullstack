/** Database-free B5 review artifacts. Usage: npx tsx scripts/render-design-samples.ts <outDir> */
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import sharp from 'sharp';
import { MailService } from '../src/core/mail/mail.service.js';
import type { MailJob } from '../src/core/mail/mail.queue.js';
import { toPdfRaster } from '../src/common/files/raster.js';
import {
  renderQuotePdf,
  renderItineraryPdf,
  renderInvoicePdf,
  renderOperationsReportPdf,
  renderBrandingPreviewPdf,
} from '../src/common/pdf/pdf.templates.js';
import type { PdfCompanyBrand } from '../src/common/pdf/pdf.document.js';

const outDir = resolve(process.argv[2] || '/tmp/b5-design-samples');
await mkdir(outDir, { recursive: true });
const companyName = 'Sample Charter Co.';
const contact = {
  email: 'desk@example.com',
  website: 'https://example.com',
  phone: '+1 212 555 0100',
  address: '1 Sample Street, New York, NY',
  clientServicesLabel: 'Sample Charter Co. Client Services',
};
const logo = await sharp(
  Buffer.from(
    '<svg width="320" height="96" xmlns="http://www.w3.org/2000/svg"><rect width="320" height="96" fill="#252832"/><path d="M20 48h44m-16-18 16 18-16 18" fill="none" stroke="#b44ff3" stroke-width="5"/><text x="88" y="58" fill="white" font-family="Arial" font-size="22">Sample Charter Co.</text></svg>',
  ),
)
  .png()
  .toBuffer();
await writeFile(join(outDir, 'sample-logo.png'), logo);
const logoData = `data:image/png;base64,${logo.toString('base64')}`;
const logoId = '3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b';
let emailCount = 0;
for (const variant of [
  'wordmark-contact-on',
  'wordmark-contact-off',
  'logo-contact-on',
  'logo-contact-off',
]) {
  const jobs: MailJob[] = [];
  const hasLogo = variant.startsWith('logo');
  const mail = new MailService(
    { name: 'log' } as never,
    {
      add: async (_name: string, job: MailJob) => {
        jobs.push(job);
      },
    } as never,
    { webAppUrl: 'https://app.example.com' } as never,
    {
      read: async () => ({
        companyName,
        companyEmail: contact.email,
        ...contact,
        showContactBlock: variant.endsWith('-on'),
        logoUrl: hasLogo ? `/api/uploads/${logoId}` : null,
        logoOnDarkUrl: hasLogo ? `/api/uploads/${logoId}` : null,
      }),
      // A square logo: the header must keep it square, not stretch it.
      logoSize: async () => (hasLogo ? { width: 512, height: 512 } : null),
    } as never,
  );
  const recipient = 'jordan@example.com';
  await mail.sendTwoFactorCode(recipient, 'Jordan', '123456', 10);
  await mail.sendInvitation(
    recipient,
    'Jordan',
    'Sam Avery',
    'Example-Password-123!',
  );
  await mail.sendPasswordResetCode(recipient, 'Jordan', '654321', 10);
  await mail.sendPasswordChangedNotice(recipient, 'Jordan');
  for (const [eyebrow, title] of [
    ['Trip assigned', 'Trip TJ-42 assigned'],
    ['Approval requested', 'Trip TJ-42 needs approval'],
    ['Approval decision', 'Trip TJ-42 declined'],
  ]) {
    await mail.sendNotification(recipient, 'Jordan', {
      eyebrow: eyebrow!,
      title: title!,
      body: 'Please confirm the departure slot.',
      link: '/dashboard/trips/sample-trip',
    });
  }
  await mail.enqueue(
    {
      to: recipient,
      subject: 'Your itinerary',
      text: 'Dear Alex,\n\nYour flight departs at 14:30. Your itinerary is attached.\n\nPlease contact https://example.com with any questions.\n\nSam Avery',
    },
    'sample-message',
  );
  const names = [
    'two-factor',
    'invitation',
    'reset-code',
    'password-changed',
    'trip-assignment',
    'approval-request',
    'approval-decision',
    'composed',
  ];
  for (const [i, job] of jobs.entries()) {
    // Inline only in offline samples. Production mail uses the public PNG route.
    const html = job.message.html!.replace(
      /https:\/\/app.example.com\/api\/settings\/branding\/logo(?:-on-dark)?\?v=[^"\s]+/g,
      logoData,
    );
    if (/tribeca/i.test(html + job.message.text))
      throw new Error('Customer name leaked into sample');
    await writeFile(join(outDir, `${names[i]}-${variant}.html`), html);
    await writeFile(
      join(outDir, `${names[i]}-${variant}.txt`),
      job.message.text,
    );
    emailCount++;
  }
}
const brand: PdfCompanyBrand = {
  companyName,
  contact,
  showLogo: true,
  showBrokerContact: true,
  defaultQuoteTerms: 'Subject to aircraft availability and slot confirmation.',
  logoBuffer: logo,
};
const broker = {
  firstName: 'Sam',
  lastName: 'Avery',
  email: 'sam@example.com',
  phone: '+1 212 555 0101',
};
const client = {
  firstName: 'Alex',
  lastName: 'Morgan',
  email: 'alex@example.com',
};
const originAirport = { icao: 'KTEB', name: 'Teterboro', city: 'Teterboro' };
const destinationAirport = {
  icao: 'KMIA',
  name: 'Miami International',
  city: 'Miami',
};
const quote = {
  reference: 42,
  version: 2,
  status: 'DRAFT',
  createdAt: '2026-11-29',
  validUntil: '2026-12-02',
  departureDate: '2026-12-04',
  passengers: 4,
  basePrice: 20000,
  fetEnabled: true,
  fetRate: 0.075,
  fetAmount: 1500,
  extrasTotal: 500,
  totalPrice: 22000,
  lineItems: [{ description: 'Catering', amount: 500 }],
  depositAmount: 5000,
  client,
  assignedBroker: broker,
  originAirport,
  destinationAirport,
  aircraft: { model: 'Sample Jet 500', tailNumber: 'N500EX', maxPassengers: 8 },
  operator: { name: 'Example Aviation' },
};
const itinerary = {
  tripReference: 'TJ-42',
  status: 'CONFIRMED',
  tripStatus: 'CONFIRMED',
  departureDate: '2026-12-04',
  departureTime: '14:30',
  arrivalTime: '17:10',
  client,
  assignedBroker: broker,
  originAirport,
  destinationAirport,
  aircraft: quote.aircraft,
  operator: quote.operator,
  legs: [
    {
      sequence: 1,
      originAirport,
      destinationAirport,
      departureDate: '2026-12-04',
      departureTime: '14:30',
      departureFbo: {
        name: 'Example Departure FBO',
        addressLine: '100 Aviation Way',
        city: 'Sample City',
        phone: '+1 212 555 0100',
        email: 'ops@example.com',
      },
      arrivalFbo: { name: 'Example Arrival FBO' },
    },
  ],
  catering: 'Vegetarian lunch',
  groundTransport: 'Car at arrival',
  passengers: [
    {
      fullName: 'Alex Morgan',
      dateOfBirth: '1985-04-12',
      passportNumber: 'EX1234567',
    },
  ],
  notes: 'Meet the crew at reception 20 minutes before departure.',
};
const photo = await sharp({
  create: { width: 480, height: 240, channels: 3, background: '#f3f4f8' },
})
  .png()
  .toBuffer();
const files: Record<string, Buffer> = {
  'quote.pdf': await renderQuotePdf(quote, brand, photo, photo),
  'itinerary.pdf': await renderItineraryPdf(itinerary, brand, {
    exteriorBuffer: photo,
    interiorBuffer: photo,
  }),
  'invoice.pdf': await renderInvoicePdf(
    {
      number: 'INV-2026-0042',
      status: 'SENT',
      state: 'PARTIALLY_PAID',
      amount: 20000,
      fetAmount: 1500,
      total: 21500,
      paid: 5000,
      balance: 16500,
      issuedAt: '2026-11-29',
      dueDate: '2026-12-02',
      client,
      trip: {
        reference: 42,
        departureDate: '2026-12-04',
        assignedBroker: broker,
      },
      payments: [
        {
          paidAt: '2026-11-29',
          amount: 5000,
          method: 'WIRE',
          reference: 'EX-42',
        },
      ],
    },
    brand,
  ),
  'operations.pdf': await renderOperationsReportPdf(
    {
      periodLabel: 'November 2026',
      rows: [
        {
          reference: 'TJ-42',
          departure: '2026-11-29',
          status: 'COMPLETED',
          client: 'Alex Morgan',
          broker: 'Sam Avery',
          route: 'KTEB → KMIA',
          aircraft: 'Sample Jet 500',
          operator: 'Example Aviation',
          revenue: 22000,
          fet: 1500,
          operatorCost: 18000,
          profit: 2500,
          marginPercentage: 11.36,
        },
      ],
      totals: {
        tripCount: 1,
        revenue: 22000,
        fet: 1500,
        profit: 2500,
        marginPercentage: 11.36,
      },
    },
    brand,
  ),
  'branding-preview.pdf': await renderBrandingPreviewPdf(brand, broker),
  'quote-long.pdf': await renderQuotePdf(
    {
      ...quote,
      lineItems: Array.from({ length: 45 }, (_, i) => ({
        description: `Included service ${i + 1}: dispatch confirmation`,
        included: true,
      })),
    },
    brand,
  ),
  'itinerary-long.pdf': await renderItineraryPdf(
    {
      ...itinerary,
      passengers: Array.from({ length: 40 }, (_, i) => ({
        fullName: `Sample Passenger ${i + 1}`,
        dateOfBirth: '1985-04-12',
        passportNumber: `EX${i + 10000}`,
      })),
    },
    brand,
  ),
  'webp-logo.pdf': await renderBrandingPreviewPdf(
    {
      ...brand,
      logoBuffer: await toPdfRaster(await sharp(logo).webp().toBuffer()),
    },
    broker,
  ),
};
for (const [name, bytes] of Object.entries(files))
  await writeFile(join(outDir, name), bytes);
console.log(
  `${emailCount} email HTML + ${emailCount} text parts; ${Object.keys(files).length} PDFs; output: ${outDir}`,
);
