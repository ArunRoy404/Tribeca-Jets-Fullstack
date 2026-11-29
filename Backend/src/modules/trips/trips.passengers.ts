/** A past manifest is a suggestion, never a second passenger directory. */
export interface PastPassenger {
  id: string;
  fullName: string;
  dateOfBirth: Date | null;
  weightLb: number | null;
  /** The developer's decision (29 Nov 2026): reused, from trips the caller can already read. */
  passportNumber: string | null;
  lastTripReference: string;
}

/** Input is ordered by most recent trip first; the first occurrence wins. */
export function uniquePastPassengers(rows: PastPassenger[]): PastPassenger[] {
  const seen = new Set<string>();
  return rows.flatMap((row) => {
    const fullName = row.fullName.trim();
    const key = JSON.stringify([fullName.toLowerCase(), row.dateOfBirth?.toISOString().slice(0, 10) ?? null]);
    if (seen.has(key)) return [];
    seen.add(key);
    // Explicit allowlist. The most recent trip's passport wins, like its weight.
    return [{
      id: row.id, fullName, dateOfBirth: row.dateOfBirth, weightLb: row.weightLb,
      passportNumber: row.passportNumber, lastTripReference: row.lastTripReference,
    }];
  });
}
