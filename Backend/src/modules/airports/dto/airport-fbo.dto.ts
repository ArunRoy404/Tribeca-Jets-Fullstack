import { z } from 'zod';
import { createZodDto } from '../../../common/dto/zod-dto.js';
import {
  paginationSchema,
  sortableBy,
} from '../../../common/dto/pagination.dto.js';
import { archiveQuerySchema } from '../../../common/database/archive.js';
export const queryFbosSchema = paginationSchema
  .extend({
    airportId: z.uuid().optional(),
    sortBy: sortableBy(['createdAt', 'name', 'city'] as const),
  })
  .merge(archiveQuerySchema);
export const createFboSchema = z.object({
  airportId: z.uuid(),
  name: z.string().trim().min(1).max(200),
  addressLine: z.string().trim().max(300).optional(),
  city: z.string().trim().max(120).optional(),
  region: z.string().trim().max(120).optional(),
  postalCode: z.string().trim().max(20).optional(),
  country: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  email: z.email().max(254).optional(),
  notes: z.string().trim().max(5000).optional(),
});
export const updateFboSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  addressLine: z.string().trim().max(300).nullable().optional(),
  city: z.string().trim().max(120).nullable().optional(),
  region: z.string().trim().max(120).nullable().optional(),
  postalCode: z.string().trim().max(20).nullable().optional(),
  country: z.string().trim().max(120).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.email().max(254).nullable().optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
});
export class QueryFbosDto extends createZodDto(queryFbosSchema) {}
export class CreateFboDto extends createZodDto(createFboSchema) {}
export class UpdateFboDto extends createZodDto(updateFboSchema) {}
export type QueryFbosInput = z.infer<typeof queryFbosSchema>;
export type CreateFboInput = z.infer<typeof createFboSchema>;
export type UpdateFboInput = z.infer<typeof updateFboSchema>;
