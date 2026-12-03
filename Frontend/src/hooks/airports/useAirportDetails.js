"use client";
import { useQueries } from "@tanstack/react-query";
import { airportQuery } from "./airportQuery";
/** Full default FBO contacts for airports changed in an unsaved itinerary. */
export function useAirportDetails(ids) {
  return useQueries({ queries: [...new Set(ids?.filter(Boolean))].map(id => airportQuery(id)) });
}
