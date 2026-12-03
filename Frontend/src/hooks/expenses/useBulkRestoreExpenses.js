"use client";
import { useExpenseMutation } from "./useExpenseMutation";
export function useBulkRestoreExpenses(onSaved) { return useExpenseMutation("bulkRestore",onSaved); }

