"use client";
import { useQuery } from "@tanstack/react-query";
import { airportQuery } from "./airportQuery";
/** One airport, with its audit trail. Idle until an id is selected. */
export function useAirport(id, options = {}) {
  return useQuery(airportQuery(id, options));
}
