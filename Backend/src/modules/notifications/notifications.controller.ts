import { OpenToAccountant } from '../../common/decorators/access.decorator.js';
import { Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/types/api.types.js';
import { NotificationsService } from './notifications.service.js';
import { QueryNotificationsDto } from './dto/notification.dto.js';

/**
 * Notifications (Feedback B7) — your own bell.
 *
 * **No permission decorator, deliberately**, like `/auth/*`: every route acts
 * only on the caller's own rows (`recipientId = you`), so there is nothing a
 * permission could add. A notice addressed to someone else is a 404. Written
 * only by the system, through `NotificationsService.notify`.
 */
@ApiTags('Notifications')
@OpenToAccountant()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({
    summary: 'Your notifications',
    description: 'Newest first. `unread=true` for only the ones not yet read, `unread=false` for only the read ones.',
  })
  findAll(@CurrentUser() user: AuthenticatedUser, @Query() query: QueryNotificationsDto) {
    return this.notifications.findAll(user, query);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'How many are unread', description: 'The number on the bell.' })
  unreadCount(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.unreadCount(user);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark all read', description: 'Every one of your unread notifications. Returns how many changed.' })
  markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.markAllRead(user);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark one read', description: 'Yours only; anyone else’s is a 404. Reading one already read changes nothing.' })
  markRead(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.markRead(user, id);
  }
}
