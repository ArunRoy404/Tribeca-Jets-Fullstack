export function fboLines(fbo) {
  if (!fbo) return ["FBO not on file"];
  return [
    fbo?.name,
    fbo?.addressLine,
    [fbo?.city, fbo?.region, fbo?.postalCode].filter(Boolean).join(", "),
    fbo?.country,
    fbo?.phone,
    fbo?.email,
  ].filter(Boolean);
}
export function legFbo(leg, side) {
  return side === "departure"
    ? (leg?.departureFbo ?? leg?.originAirport?.defaultFbo)
    : (leg?.arrivalFbo ?? leg?.destinationAirport?.defaultFbo);
}
