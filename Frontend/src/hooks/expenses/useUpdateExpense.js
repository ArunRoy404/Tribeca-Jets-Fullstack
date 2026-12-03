"use client";
import { useExpenseMutation } from "./useExpenseMutation";
export function useUpdateExpense(onSaved) { return useExpenseMutation("update",onSaved); }

