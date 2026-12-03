"use client";
import { useExpenseMutation } from "./useExpenseMutation";
export function useArchiveExpense(onSaved) { return useExpenseMutation("archive",onSaved); }

