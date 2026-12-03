"use client";
import { useExpenseMutation } from "./useExpenseMutation";
export function useBulkArchiveExpenses(onSaved) { return useExpenseMutation("bulkArchive",onSaved); }

