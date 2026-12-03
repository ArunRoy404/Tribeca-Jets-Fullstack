"use client";
import { useExpenseMutation } from "./useExpenseMutation";
export function useIncludeExpenses(onSaved) { return useExpenseMutation("include",onSaved); }

