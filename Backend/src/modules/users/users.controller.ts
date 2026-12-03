import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { RequireAccess, StaffOnly } from '../../common/decorators/access.decorator.js';
import { Action, Module } from '../../common/authorization/access.js';
import type { AuthenticatedUser } from '../../common/types/api.types.js';
import { UsersService } from './users.service.js';
import {
  InviteUserDto,
  QueryUsersDto,
  UpdateUserDto,
} from './dto/user.dto.js';

@ApiTags('Users')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  /**
   * Deliberately not gated behind MANAGE_USERS.
   *
   * Every module needs a staff picker — the client form's "Assigned Broker"
   * dropdown is the first — so any signed-in user may list colleagues. The
   * service narrows *what* is returned by role: without MANAGE_USERS the
   * response carries names and roles only, no status or login history.
   *
   * `@StaffOnly()` is what keeps a referral agent (#11) out — by stored role,
   * the same line the old VIEW_TEAM permission drew (every desk role, never
   * the partner) before the old matrix was deleted on 10 Nov 2026. The
   * per-person Users & Roles permission decides only how much each row
   * shows (see `projectFor`).
   */
  @Get()
  @StaffOnly()
  @ApiOperation({
    summary: 'List team members',
    description:
      'Paginated, filterable staff directory. Callers without the Manage Users permission receive a reduced projection and only active accounts.',
  })
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryUsersDto,
  ) {
    return this.users.findAll(user, query);
  }

  @Get('stats')
  @RequireAccess(Module.USERS, Action.VIEW)
  @ApiOperation({
    summary: 'Team headcount tiles',
    description: 'Totals by status and role for the cards above the table.',
  })
  stats(@CurrentUser() user: AuthenticatedUser) {
    return this.users.stats(user);
  }

  @Get(':id')
  @StaffOnly()
  @ApiOperation({ summary: 'Get one team member' })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.users.findOne(user, id);
  }

  @Post('invite')
  @RequireAccess(Module.USERS, Action.CREATE)
  @ApiOperation({
    summary: 'Invite a team member',
    description:
      'Creates an INVITED account and emails a single-use link (7 days); choosing a password activates it. `permissions` defaults to the role\'s; sending it needs Users & Roles · Change roles & permissions, and anything the role can never hold is refused.',
  })
  invite(@CurrentUser() user: AuthenticatedUser, @Body() dto: InviteUserDto) {
    return this.users.invite(user, dto);
  }

  @Post(':id/invitation/resend')
  @HttpCode(HttpStatus.OK)
  @RequireAccess(Module.USERS, Action.CREATE)
  @ApiOperation({ summary: 'Resend a pending invitation; invalidate the earlier link' })
  resendInvitation(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.resendInvitation(user, id);
  }

  @Post(':id/password-reset')
  @HttpCode(HttpStatus.OK)
  @RequireAccess(Module.USERS, Action.RESET_PASSWORD)
  @ApiOperation({ summary: 'Email a single-use password reset link (24 hours)' })
  passwordReset(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.sendPasswordReset(user, id);
  }

  @Post(':id/require-password-change')
  @HttpCode(HttpStatus.OK)
  @RequireAccess(Module.USERS, Action.RESET_PASSWORD)
  @ApiOperation({ summary: 'End every session and require a password change at sign-in' })
  requirePasswordChange(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.requirePasswordChange(user, id);
  }

  @Patch(':id')
  @RequireAccess(Module.USERS, Action.EDIT)
  @ApiOperation({
    summary: 'Update a team member',
    description:
      'Role, status, permissions, profile and the two-factor flag. Email is immutable. Changing role or permissions needs Users & Roles · Change roles & permissions; a role change without `permissions` resets them to the new role\'s defaults. Refuses self-demotion, editing your own permissions, and leaving the system without an active administrator.',
  })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.users.update(user, id, dto);
  }

  @Delete(':id/invitation')
  @HttpCode(HttpStatus.OK)
  @RequireAccess(Module.USERS, Action.CREATE)
  @ApiOperation({
    summary: 'Withdraw a pending invitation',
    description:
      'Permanently deletes an account still INVITED — the one permanent delete in the system, allowed because the invitee never signed in and has no history. Frees the email address. 400 for an account that has signed in (suspend it instead); 409, naming them, while clients, trips, documents or anything else are attached. Audited as `user.invitation_withdrawn`. Needs Users & Roles · Invite users.',
  })
  withdrawInvitation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.users.withdrawInvitation(user, id);
  }
}
