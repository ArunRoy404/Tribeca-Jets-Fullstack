import 'reflect-metadata';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import type { ExecutionContext } from '@nestjs/common';
import { UserRole } from '../../generated/prisma/enums.js';
import {
  resolveAccess,
  allowedActions,
  Module,
} from '../../common/authorization/access.js';
import { AccessGuard } from '../../common/guards/access.guard.js';
import { FetController } from './fet.controller.js';
import { ClientsController } from '../clients/clients.controller.js';
import { TripsController } from '../trips/trips.controller.js';
import { UsersController } from '../users/users.controller.js';
import { AirportsController } from '../airports/airports.controller.js';
import { OperatorsController } from '../operators/operators.controller.js';
import { QuotesController } from '../quotes/quotes.controller.js';
import { ReceivablesController } from '../receivables/receivables.controller.js';
import { ReportsController } from '../reports/reports.controller.js';
const accountant = {
  id: 'accountant',
  role: UserRole.ACCOUNTANT,
  access: resolveAccess(UserRole.ACCOUNTANT, null),
};
const context = (controller: Function, user = accountant) =>
  ({
    getHandler: () =>
      Object.getOwnPropertyNames(controller.prototype)
        .map((n) => controller.prototype[n])
        .find((v) => typeof v === 'function' && v !== controller),
    getClass: () => controller,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  }) as unknown as ExecutionContext;
describe('FET-only Accountant boundary', () => {
  it.each([UserRole.BROKER, UserRole.ASSISTANT, UserRole.REFERRAL_AGENT])(
    'locks FET for %s',
    (role) => expect(allowedActions(role, Module.FET)).toEqual([]),
  );
  it('holds only FET, with optional correction and send', () => {
    expect(Object.keys(accountant.access)).toEqual(['FET']);
    expect(accountant.access.FET?.actions).toEqual(['VIEW', 'PAY', 'EXPORT']);
    expect(allowedActions(UserRole.ACCOUNTANT, Module.FET)).toEqual([
      'VIEW',
      'EDIT',
      'PAY',
      'EXPORT',
      'SEND',
    ]);
  });
  it.each([
    ClientsController,
    TripsController,
    UsersController,
    AirportsController,
    OperatorsController,
    QuotesController,
    ReceivablesController,
    ReportsController,
  ])('refuses every sampled non-FET controller %s', (controller) => {
    expect(() =>
      new AccessGuard(new Reflector()).canActivate(context(controller)),
    ).toThrow('Accountant login');
  });
  it('allows FET entry reads, refuses brokers', () => {
    const c = {
      ...context(FetController),
      getHandler: () =>
        Object.getOwnPropertyDescriptor(FetController.prototype, 'list')!.value,
    } as ExecutionContext;
    expect(new AccessGuard(new Reflector()).canActivate(c)).toBe(true);
    expect(() =>
      new AccessGuard(new Reflector()).canActivate({
        ...c,
        switchToHttp: () => ({
          getRequest: () => ({
            user: {
              role: UserRole.BROKER,
              access: resolveAccess(UserRole.BROKER, null),
            },
          }),
        }),
      } as ExecutionContext),
    ).toThrow('FET Accounting');
  });
});
