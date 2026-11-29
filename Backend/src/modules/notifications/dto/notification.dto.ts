import { z } from 'zod';
import { createZodDto } from '../../../common/dto/zod-dto.js';
import { paginationSchema, sortableBy } from '../../../common/dto/pagination.dto.js';

export const NOTIFICATION_SORTABLE_FIELDS = ['createdAt'] as const;

/**
 * Your own notifications, newest first. `unread=true` lists only the ones
 * not yet read. There is no search: a notice is found by when it came.
 */
export const queryNotificationsSchema = paginationSchema
  .omit({ search: true })
  .extend({
    sortBy: sortableBy(NOTIFICATION_SORTABLE_FIELDS),
    unread: z.stringbool().optional(),
  })
  .strict();
export type QueryNotificationsInput = z.infer<typeof queryNotificationsSchema>;
export class QueryNotificationsDto extends createZodDto(queryNotificationsSchema) {}
