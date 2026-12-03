import { ForbiddenException } from '@nestjs/common';
import { canDo, Module, Action } from '../../common/authorization/access.js';
import type { AuthenticatedUser } from '../../common/types/api.types.js';
type Leg = {
  originAirport?: { country?: string | null } | null;
  destinationAirport?: { country?: string | null } | null;
};
export type FetMode = { fetEnabled: boolean; fetIncluded: boolean };
/** Free-text country; unknown/missing is domestic by the B12a assumption. */
export function defaultFetMode(legs: Leg[]): FetMode {
  const domestic = (country?: string | null) =>
    !country?.trim() ||
    [
      'US',
      'USA',
      'U.S.',
      'U.S.A.',
      'UNITED STATES',
      'UNITED STATES OF AMERICA',
      'UNKNOWN',
    ].includes(country.trim().toUpperCase());
  return {
    fetEnabled: legs.every(
      (l) =>
        domestic(l.originAirport?.country) &&
        domestic(l.destinationAirport?.country),
    ),
    fetIncluded: false,
  };
}
/** Domestic included is presentation, whereas changing applicability is an override. */
export function resolveFetMode(
  user: AuthenticatedUser,
  defaults: FetMode,
  input: Partial<FetMode>,
  previous?: { mode: FetMode; defaults: FetMode },
) {
  const wasOverride =
    previous && previous.mode.fetEnabled !== previous.defaults.fetEnabled;
  const fallback = previous
    ? wasOverride
      ? previous.mode
      : { ...previous.mode, fetEnabled: defaults.fetEnabled }
    : defaults;
  // Full edit forms resend the stored mode. When unchanged, that is not a
  // new applicability override merely because the route changed underneath it.
  const followsChangedDefault =
    previous &&
    !wasOverride &&
    previous.defaults.fetEnabled !== defaults.fetEnabled &&
    (input.fetEnabled === undefined ||
      input.fetEnabled === previous.mode.fetEnabled);
  const fetEnabled = followsChangedDefault
    ? defaults.fetEnabled
    : (input.fetEnabled ?? fallback.fetEnabled);
  const fetIncluded = fetEnabled && (input.fetIncluded ?? fallback.fetIncluded);
  const explicitChange =
    input.fetEnabled !== undefined &&
    (!previous || fetEnabled !== previous.mode.fetEnabled);
  if (
    (explicitChange || !previous) &&
    fetEnabled !== defaults.fetEnabled &&
    !canDo(user.access, Module.FET, Action.EDIT)
  )
    throw new ForbiddenException(
      'Overriding itinerary FET applicability requires FET · EDIT',
    );
  return {
    fetEnabled,
    fetIncluded,
    fetOverrideRetained:
      !!wasOverride && previous.defaults.fetEnabled !== defaults.fetEnabled,
  };
}
