import { z } from 'zod';
import { createZodDto } from '../../common/dto/zod-dto.js';
import {
  paginationSchema,
  sortableBy,
} from '../../common/dto/pagination.dto.js';
import { archiveQuerySchema } from '../../common/database/archive.js';
import { calendarDate } from '../../common/dto/dates.js';
import { money } from '../../common/dto/numbers.js';
import { FetAdjustmentKind } from '../../generated/prisma/enums.js';
import { STAGES } from './fet.amounts.js';

export const FET_SORT = [
  'createdAt',
  'paidAt',
  'dueDate',
  'fetAmount',
] as const;
export const queryFetSchema = paginationSchema
  .extend({
    sortBy: sortableBy(FET_SORT),
    dateField: z.enum(['paidAt', 'dueDate']).default('paidAt'),
    from: calendarDate.optional(),
    to: calendarDate.optional(),
    clientId: z.uuid().optional(),
    brokerId: z.uuid().optional(),
    stage: z.enum(STAGES).optional(),
    reported: z.stringbool().optional(),
    paidToIrs: z.stringbool().optional(),
    exempt: z.stringbool().optional(),
    period: z.enum(['month', 'quarter']).default('month'),
  })
  .merge(archiveQuerySchema)
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    message: 'The end date must follow the start date',
  });
export type QueryFet = z.infer<typeof queryFetSchema>;
export class QueryFetDto extends createZodDto(queryFetSchema) {}
export const queryIrsSchema = paginationSchema
  .omit({ search: true })
  .extend({
    sortBy: sortableBy(['createdAt']),
  })
  .merge(archiveQuerySchema)
  .strict();
export type QueryIrs = z.infer<typeof queryIrsSchema>;
export class QueryIrsDto extends createZodDto(queryIrsSchema) {}
export const correctEntrySchema = z
  .object({
    notes: z.string().trim().max(5000).nullable().optional(),
    exempt: z.boolean().optional(),
    exemptReason: z.string().trim().min(1).max(300).nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: 'Provide notes or an exemption change',
  });
export class CorrectEntryDto extends createZodDto(correctEntrySchema) {}
export const reportEntrySchema = z
  .object({ note: z.string().trim().min(1).max(500) })
  .strict();
export class ReportEntryDto extends createZodDto(reportEntrySchema) {}
export const adjustmentSchema = z
  .object({
    kind: z.enum(FetAdjustmentKind),
    exempt: z.boolean().optional(),
    fetDelta: money('Enter a FET correction', {
      min: -100_000_000,
      max: 100_000_000,
    }).optional(),
    taxableDelta: money('Enter a taxable correction', {
      min: -100_000_000,
      max: 100_000_000,
    }).optional(),
    effectiveDate: calendarDate,
    reason: z.string().trim().min(1).max(500),
  })
  .strict();
export class AdjustmentDto extends createZodDto(adjustmentSchema) {}
export const irsPaymentSchema = z
  .object({
    entryIds: z
      .array(z.uuid())
      .min(1)
      .max(100)
      .refine(
        (ids) => new Set(ids).size === ids.length,
        'Choose each entry once',
      ),
    paidAt: calendarDate,
    amount: money('Enter the amount paid to IRS', {
      min: 0.01,
      max: 100_000_000,
    }),
    reference: z.string().trim().max(100).optional(),
    notes: z.string().trim().max(5000).optional(),
  })
  .strict();
export class IrsPaymentDto extends createZodDto(irsPaymentSchema) {}

export const reportSelectionSchema = z
  .object({
    entryIds: z
      .array(z.uuid())
      .min(1)
      .max(5000)
      .refine((v) => new Set(v).size === v.length, 'Choose each entry once')
      .optional(),
    month: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
      .optional(),
    quarter: z
      .string()
      .regex(/^\d{4}-Q[1-4]$/)
      .optional(),
    from: calendarDate.optional(),
    to: calendarDate.optional(),
    outstanding: z.literal(true).optional(),
  })
  .strict()
  .refine(
    (v) =>
      [v.entryIds, v.month, v.quarter, v.from || v.to, v.outstanding].filter(
        (x) => x !== undefined,
      ).length === 1,
    'Choose exactly one report selection',
  )
  .refine(
    (v) => (!v.from && !v.to) || (!!v.from && !!v.to && v.from <= v.to),
    'Choose both dates, with the end after the start',
  );
export type ReportSelection =
  | { entryIds: string[] }
  | { month: string }
  | { quarter: string }
  | { from: Date; to: Date }
  | { outstanding: true };
export class GenerateReportDto extends createZodDto(reportSelectionSchema) {}
export class ReportFileDto extends createZodDto(
  z.object({ format: z.enum(['pdf', 'xlsx', 'csv']).default('pdf') }).strict(),
) {}
