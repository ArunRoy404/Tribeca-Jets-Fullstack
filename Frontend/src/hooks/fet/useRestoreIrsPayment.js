"use client";
import { useFetAction } from "./useFetAction";
export function useRestoreIrsPayment() {
  return useFetAction("restoreIrs");
}
