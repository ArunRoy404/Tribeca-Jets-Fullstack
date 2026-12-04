import { z } from 'zod';
import { createZodDto } from '../../../common/dto/zod-dto.js';
import { pageFields } from '../../../common/dto/pagination.dto.js';
import { money } from '../../../common/dto/numbers.js';
import { TripCommissionMode, TripTransferStatus } from '../../../generated/prisma/enums.js';

const note = z.string().trim().min(3).max(500);
export const transferCommissionSchema = z.object({
  mode: z.enum(TripCommissionMode).default(TripCommissionMode.FOLLOW),
  split: z.array(z.object({
    brokerId: z.uuid(),
    sharePercent: money('Share must be greater than zero and at most 100', { min: 0.01, max: 100 }),
  }).strict()).min(2).optional(),
}).strict().superRefine((value, ctx) => {
  if (value.mode === TripCommissionMode.SPLIT) {
    if (!value.split || value.split.reduce((sum, row) => sum + Math.round(row.sharePercent * 100), 0) !== 10000)
      ctx.addIssue({ code: 'custom', path: ['split'], message: 'Commission shares must sum to exactly 100%' });
    if (value.split && new Set(value.split.map(row => row.brokerId)).size !== value.split.length)
      ctx.addIssue({ code: 'custom', path: ['split'], message: 'Choose distinct brokers' });
  } else if (value.split) ctx.addIssue({ code: 'custom', path: ['split'], message: 'Shares apply only to SPLIT' });
});
export const directTransferSchema = z.object({
  toBrokerId: z.uuid(), note: z.string().trim().max(500).optional(),
  commission: transferCommissionSchema.default({ mode: TripCommissionMode.FOLLOW }),
  reassignClient: z.boolean().optional(),
}).strict();
export class DirectTransferDto extends createZodDto(directTransferSchema) {}
export type DirectTransferInput = z.infer<typeof directTransferSchema>;
export const requestTransferSchema = z.object({ toBrokerId: z.uuid(), note }).strict();
export class RequestTransferDto extends createZodDto(requestTransferSchema) {}
export type RequestTransferInput = z.infer<typeof requestTransferSchema>;
export const approveTransferSchema = z.object({
  commission: transferCommissionSchema.default({ mode: TripCommissionMode.FOLLOW }),
  reassignClient: z.boolean().optional(), decisionNote: note.optional(),
}).strict();
export class ApproveTransferDto extends createZodDto(approveTransferSchema) {}
export type ApproveTransferInput = z.infer<typeof approveTransferSchema>;
export const declineTransferSchema = z.object({ decisionNote: note }).strict();
export class DeclineTransferDto extends createZodDto(declineTransferSchema) {}
export const queryTransfersSchema = z.object({
  ...pageFields, status: z.enum(TripTransferStatus).optional(),
  tripId: z.uuid().optional(), toBrokerId: z.uuid().optional(), fromBrokerId: z.uuid().optional(),
}).strict();
export class QueryTransfersDto extends createZodDto(queryTransfersSchema) {}
export type QueryTransfersInput = z.infer<typeof queryTransfersSchema>;
