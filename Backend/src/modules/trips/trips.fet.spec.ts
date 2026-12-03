import { describe, expect, it } from 'vitest';
import { defaultFetMode, resolveFetMode } from './trips.fet.js';
import { resolveAccess } from '../../common/authorization/access.js';
import { UserRole } from '../../generated/prisma/enums.js';
const user = {
  id: 'broker',
  email: 'broker@example.com',
  role: UserRole.BROKER,
  access: resolveAccess(UserRole.BROKER, null),
};
const added = { fetEnabled: true, fetIncluded: false },
  none = { fetEnabled: false, fetIncluded: false };
describe('itinerary FET mode', () => {
  it('recognizes US aliases and unknown countries', () => {
    for (const country of [
      'USA',
      'United States',
      'US',
      'United States of America',
      null,
      '',
    ])
      expect(
        defaultFetMode([
          {
            originAirport: { country },
            destinationAirport: { country: 'USA' },
          },
        ]),
      ).toEqual(added);
  });
  it('one foreign leg makes the itinerary not applicable', () =>
    expect(
      defaultFetMode([
        { originAirport: { country: 'USA' } },
        { destinationAirport: { country: 'United Kingdom' } },
      ]),
    ).toEqual(none));
  it('permits domestic included, refuses either applicability override without FET EDIT', () => {
    expect(resolveFetMode(user, added, { fetIncluded: true })).toMatchObject({
      fetEnabled: true,
      fetIncluded: true,
    });
    expect(() => resolveFetMode(user, none, added)).toThrow('FET · EDIT');
    expect(() => resolveFetMode(user, added, none)).toThrow('FET · EDIT');
  });
  it('follows changed defaults and keeps an existing override with an explicit response flag', () => {
    expect(
      resolveFetMode(user, none, {}, { mode: added, defaults: added }),
    ).toMatchObject(none);
    expect(
      resolveFetMode(user, none, added, { mode: added, defaults: added }),
    ).toMatchObject(none);
    expect(
      resolveFetMode(user, added, {}, { mode: added, defaults: none })
        .fetOverrideRetained,
    ).toBe(true);
  });
});
