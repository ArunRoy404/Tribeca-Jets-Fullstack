"use client";
import { useExpenseMutation } from "./useExpenseMutation";
export function useRestoreExpense(onSaved) { return useExpenseMutation("restore",onSaved); }

