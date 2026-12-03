/**
 * Company percentages become stored rates only when a caller omits them.
 * Whether FET applies is the itinerary's (B12a, `defaultFetMode`); a caller
 * with no itinerary — a suggested price — gets FET added.
 */
export function fetDefaults(
  input: { fetIncluded?: boolean; fetEnabled?: boolean; fetRate?: number },
  settings: { defaultFetPercent: number },
) {
  return {
    fetIncluded: input.fetIncluded ?? false,
    fetEnabled: input.fetEnabled ?? true,
    fetRate: input.fetRate ?? settings.defaultFetPercent / 100,
  };
}
