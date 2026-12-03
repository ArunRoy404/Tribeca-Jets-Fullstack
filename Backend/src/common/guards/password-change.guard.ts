import { ForbiddenException, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../constants/auth.constants.js';
import { ALLOWED_PASSWORD_CHANGE_KEY } from '../decorators/password-change.decorator.js';
import type { AuthenticatedUser } from '../types/api.types.js';

/** Runs immediately after JWT has reloaded the person from the database. */
@Injectable()
export class PasswordChangeGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets) ||
        this.reflector.getAllAndOverride<boolean>(ALLOWED_PASSWORD_CHANGE_KEY, targets)) return true;
    const user = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>().user;
    if (user?.passwordChangeRequired) {
      throw new ForbiddenException({ code: 'PASSWORD_CHANGE_REQUIRED', message: 'Change your password to continue' });
    }
    return true;
  }
}
