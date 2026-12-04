import { z } from 'zod';
import { createZodDto } from '../../common/dto/zod-dto.js';
import { calendarDate } from '../../common/dto/dates.js';
import { money } from '../../common/dto/numbers.js';
import { uploadUrl } from '../../common/dto/uploads.js';
import { createPaymentSchema } from '../../common/dto/payments.js';
import { paginationSchema, sortableBy } from '../../common/dto/pagination.dto.js';
import { archiveQuerySchema } from '../../common/database/archive.js';
import { ReimbursementCategory, ReimbursementStatus } from '../../generated/prisma/enums.js';
const category = z.enum(ReimbursementCategory);
const amount = money('Enter an amount greater than zero', { min: 0.01, max: 9_999_999_999.99 });
const text = z.string().trim().min(1).max(500);
const other = z.string().trim().min(1).max(100);
const note = z.string().trim().min(1).max(1000);
export const createReimbursementSchema = z.object({
  expenseDate: calendarDate, category, categoryOther: other.optional(), amount,
  description: text, businessPurpose: text, receiptUrl: uploadUrl, referralId: z.uuid().optional(),
}).strict().refine(v => v.category === 'OTHER' ? !!v.categoryOther : v.categoryOther === undefined,
  { path: ['categoryOther'], message: 'Describe Other; omit this field for other categories' });
export const updateReimbursementSchema = z.object({
  expenseDate: calendarDate.optional(), category: category.optional(), categoryOther: other.nullable().optional(),
  amount: amount.optional(), description: text.optional(), businessPurpose: text.optional(),
  receiptUrl: uploadUrl.optional(), referralId: z.uuid().nullable().optional(), response: note.optional(),
}).strict().refine(v => Object.keys(v).length > 0, 'Supply a field to update');
export const queryReimbursementsSchema = paginationSchema.extend({
  sortBy: sortableBy(['createdAt','expenseDate','amount','reference','paidAt']),
  agentId: z.uuid().optional(), status: z.enum(ReimbursementStatus).optional(), category: category.optional(),
  from: calendarDate.optional(), to: calendarDate.optional(),
}).merge(archiveQuerySchema).refine(v => !v.from || !v.to || v.from <= v.to, 'The end date must follow the start');
export const approveReimbursementSchema = z.object({ approvedAmount: amount.optional(), note: note.optional() }).strict();
export const reimbursementNoteSchema = z.object({ note }).strict();
export const payReimbursementSchema = z.object({
  paidAt: calendarDate, method: createPaymentSchema.shape.method,
  paymentReference: createPaymentSchema.shape.reference,
}).strict();
export class CreateReimbursementDto extends createZodDto(createReimbursementSchema) {}
export class UpdateReimbursementDto extends createZodDto(updateReimbursementSchema) {}
export class QueryReimbursementsDto extends createZodDto(queryReimbursementsSchema) {}
export class ExportReimbursementsDto extends createZodDto(queryReimbursementsSchema.safeExtend({format:z.enum(['csv','xlsx']).default('csv')})) {}
export class ApproveReimbursementDto extends createZodDto(approveReimbursementSchema) {}
export class ReimbursementNoteDto extends createZodDto(reimbursementNoteSchema) {}
export class PayReimbursementDto extends createZodDto(payReimbursementSchema) {}
export type CreateReimbursement = z.infer<typeof createReimbursementSchema>;
export type UpdateReimbursement = z.infer<typeof updateReimbursementSchema>;
export type QueryReimbursements = z.infer<typeof queryReimbursementsSchema>;
export type ApproveReimbursement = z.infer<typeof approveReimbursementSchema>;
export type PayReimbursement = z.infer<typeof payReimbursementSchema>;
