"use client";
import { useExpenseMutation } from "./useExpenseMutation";
export function useCreateExpense(onSaved) { return useExpenseMutation("create",onSaved); }

