"use client";
import { useFetAction } from "./useFetAction";
export function useReportFetEntry() {
  return useFetAction("reported");
}
