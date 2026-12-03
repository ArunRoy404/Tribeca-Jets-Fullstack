"use client";
import { useFetAction } from "./useFetAction";
export function useCorrectFetEntry() {
  return useFetAction("correct");
}
