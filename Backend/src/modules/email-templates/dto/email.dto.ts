import { z } from 'zod';
import { createZodDto } from '../../../common/dto/zod-dto.js';
import {
  paginationSchema,
  sortableBy,
} from '../../../common/dto/pagination.dto.js';
import { EmailMessageStatus } from '../../../generated/prisma/enums.js';

/**
 * Who an email goes to and what it is about. Exactly one recipient — a
 * client or an operator — and the records its merge fields are filled from.
 * Each is resolved through its own module's scope, and each must belong to
 * the recipient: a client is never emailed about somebody else's invoice.
 */
const contextShape = {
  fetReportId: z.uuid().optional(),
  clientId: z.uuid().optional(),
  operatorId: z.uuid().optional(),
  tripId: z.uuid().optional(),
  quoteId: z.uuid().optional(),
  invoiceId: z.uuid().optional(),
  itineraryId: z.uuid().optional(),
  tripRequestId: z.uuid().optional(),
  operatorQuoteId: z.uuid().optional(),
  /** The template it starts from. Optional — an email can be written from scratch. */
  templateId: z.uuid().optional(),
};

const oneRecipient = (value: {
  clientId?: string;
  operatorId?: string;
  fetReportId?: string;
  tripId?: string;
  quoteId?: string;
  invoiceId?: string;
  itineraryId?: string;
  tripRequestId?: string;
  operatorQuoteId?: string;
}) =>
  value.fetReportId
    ? ![
        value.clientId,
        value.operatorId,
        value.tripId,
        value.quoteId,
        value.invoiceId,
        value.itineraryId,
        value.tripRequestId,
        value.operatorQuoteId,
      ].some(Boolean)
    : Boolean(value.clientId) !== Boolean(value.operatorId);
const ONE_RECIPIENT = {
  message: 'Choose one recipient: a client or an operator',
  path: ['clientId'],
};

export const previewEmailSchema = z
  .object(contextShape)
  .refine(oneRecipient, ONE_RECIPIENT);
export type PreviewEmailInput = z.infer<typeof previewEmailSchema>;
export class PreviewEmailDto extends createZodDto(previewEmailSchema) {}

export const sendEmailSchema = z
  .object({
    ...contextShape,
    /**
     * The final text, as the broker left it. Any merge field still in it is
     * filled again on the way out, and the send is refused while one is
     * missing — nothing goes out with "{amount_due}" in it.
     */
    toEmail: z.email().max(254).optional(),
    cc: z.array(z.email().max(254)).max(30).optional(),
    subject: z.string().trim().min(1, 'The email needs a subject').max(300),
    body: z.string().trim().min(1, 'The email needs a message').max(20000),
    /** Attach the branded PDF for the linked quote, itinerary or invoice (default true). */
    attachPdf: z.boolean().optional(),
    markSent: z.boolean().optional(),
  })
  .refine(oneRecipient, ONE_RECIPIENT);
export type SendEmailInput = z.infer<typeof sendEmailSchema>;
export class SendEmailDto extends createZodDto(sendEmailSchema) {}

export const EMAIL_SORTABLE_FIELDS = ['createdAt'] as const;

export const queryEmailsSchema = paginationSchema.extend({
  sortBy: sortableBy(EMAIL_SORTABLE_FIELDS),
  status: z.enum(EmailMessageStatus).optional(),
  fetReportId: z.uuid().optional(),
  clientId: z.uuid().optional(),
  operatorId: z.uuid().optional(),
  tripId: z.uuid().optional(),
  templateId: z.uuid().optional(),
});
export type QueryEmailsInput = z.infer<typeof queryEmailsSchema>;
export class QueryEmailsDto extends createZodDto(queryEmailsSchema) {}
