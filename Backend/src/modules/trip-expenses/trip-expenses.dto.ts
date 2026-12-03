import { z } from 'zod';
import { createZodDto } from '../../common/dto/zod-dto.js';
import { paginationSchema, sortableBy } from '../../common/dto/pagination.dto.js';
import { bulkIdsSchema } from '../../common/dto/bulk.dto.js';
import { archiveQuerySchema } from '../../common/database/archive.js';
import { calendarDate } from '../../common/dto/dates.js';
import { money } from '../../common/dto/numbers.js';
import { uploadUrl } from '../../common/dto/uploads.js';
import { TripExpenseCategory } from '../../generated/prisma/enums.js';

const category = z.enum(TripExpenseCategory);
const description = z.string().trim().min(1).max(200);
export const queryExpensesSchema = paginationSchema.extend({
  sortBy: sortableBy(['createdAt', 'amount', 'incurredOn']),
  tripId: z.uuid().optional(), clientId: z.uuid().optional(), brokerId: z.uuid().optional(),
  category: category.optional(), includedInProfit: z.stringbool().optional(), hasReceipt: z.stringbool().optional(),
  from: calendarDate.optional(), to: calendarDate.optional(),
}).merge(archiveQuerySchema).refine(v => !v.from || !v.to || v.from <= v.to, 'The end date must follow the start');
export type QueryExpenses = z.infer<typeof queryExpensesSchema>;
export class QueryExpensesDto extends createZodDto(queryExpensesSchema) {}
export class ExportExpensesDto extends createZodDto(queryExpensesSchema.safeExtend({
  format: z.enum(['csv','xlsx']).default('csv'),
})) {}
export const createExpenseSchema = z.object({
  tripId: z.uuid(), category, description: description.optional(),
  amount: money('Enter an expense amount', { min: 0.01, max: 9_999_999_999.99 }),
  incurredOn: calendarDate.optional(), includedInProfit: z.boolean().optional(),
  receiptUrl: uploadUrl.optional(),
}).strict().refine(v => v.category !== 'OTHER' || !!v.description, { message: 'Enter a description for Other', path: ['description'] });
export type CreateExpense = z.infer<typeof createExpenseSchema>;
export class CreateExpenseDto extends createZodDto(createExpenseSchema) {}
export const updateExpenseSchema = z.object({
  tripId: z.uuid().optional(), category: category.optional(), description: description.nullable().optional(),
  amount: money('Enter an expense amount', { min: 0.01, max: 9_999_999_999.99 }).optional(),
  incurredOn: calendarDate.nullable().optional(), includedInProfit: z.boolean().optional(),
  receiptUrl: uploadUrl.nullable().optional(),
}).strict().refine(v => Object.keys(v).length > 0, 'Supply a field to update');
export type UpdateExpense = z.infer<typeof updateExpenseSchema>;
export class UpdateExpenseDto extends createZodDto(updateExpenseSchema) {}
export const includeExpensesSchema = z.object({
  tripId: z.uuid(), ids: bulkIdsSchema.shape.ids.optional(), included: z.boolean(),
}).strict();
export type IncludeExpenses = z.infer<typeof includeExpensesSchema>;
export class IncludeExpensesDto extends createZodDto(includeExpensesSchema) {}

