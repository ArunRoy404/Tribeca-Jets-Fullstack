"use client";
import { useFetAction } from "./useFetAction";
export function useAdjustFetEntry() {
  return useFetAction("adjust");
}
