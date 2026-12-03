"use client";
import { useFetAction } from "./useFetAction";
export function useArchiveIrsPayment() {
  return useFetAction("archiveIrs");
}
