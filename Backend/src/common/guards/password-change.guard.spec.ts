import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { Reflector } from '@nestjs/core';
import type { ExecutionContext } from '@nestjs/common';
import { PasswordChangeGuard } from './password-change.guard.js';
import { AuthController } from '../../modules/auth/auth.controller.js';
import { UsersController } from '../../modules/users/users.controller.js';
import { AllExceptionsFilter } from '../filters/all-exceptions.filter.js';
import { ACCESS_KEY } from '../constants/auth.constants.js';

const context = (handler: Function, flag = true) => ({
  getHandler: () => handler, getClass: () => AuthController,
  switchToHttp: () => ({ getRequest: () => ({ user: { passwordChangeRequired: flag } }) }),
}) as ExecutionContext;

describe('password change boundary after JWT', () => {
  const guard = new PasswordChangeGuard(new Reflector());
  it('refuses ordinary routes with a code the exception filter preserves', () => {
    let refusal: unknown;
    try { guard.canActivate(context(() => {})); } catch (error) { refusal = error; }
    expect(refusal).toMatchObject({ response: { code: 'PASSWORD_CHANGE_REQUIRED' } });
    const json = vi.fn();
    const response = { status: vi.fn().mockReturnValue({ json }) };
    new AllExceptionsFilter().catch(refusal, { switchToHttp: () => ({
      getResponse: () => response, getRequest: () => ({ method: 'GET', url: '/api/users' }),
    }) } as never);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403, code: 'PASSWORD_CHANGE_REQUIRED' }));
  });
  it.each(['me', 'changePassword', 'logout', 'activity'] as const)('allows %s while required', (method) => {
    expect(guard.canActivate(context(AuthController.prototype[method]))).toBe(true);
  });
  it('leaves public routes and unflagged people unaffected', () => {
    expect(guard.canActivate(context(Object.getOwnPropertyDescriptor(AuthController.prototype, 'checkPasswordLink')!.value))).toBe(true);
    expect(guard.canActivate(context(() => {}, false))).toBe(true);
  });
  it('marks exactly the four allowed endpoints', () => {
    const reflector = new Reflector();
    const allowed = Object.getOwnPropertyNames(AuthController.prototype).filter((name) =>
      reflector.get('allowedWhilePasswordChangeRequired', (AuthController.prototype as any)[name]));
    expect(allowed.sort()).toEqual(['activity', 'changePassword', 'logout', 'me']);
  });
});

describe('B9 route permissions', () => {
  it.each([
    ['resendInvitation', 'CREATE'], ['passwordReset', 'RESET_PASSWORD'], ['requirePasswordChange', 'RESET_PASSWORD'],
  ])('%s checks Users · %s', (route, action) => {
    expect(new Reflector().get(ACCESS_KEY, (UsersController.prototype as any)[route])).toMatchObject({ module: 'USERS', action });
  });
});
