"use client";
import { useMutation } from "@tanstack/react-query";
import { authService } from "@/services/auth.service";

// Mutation keeps the credential out of query keys and never retries it.
export function useCheckPasswordLink() {
  return useMutation({ mutationFn: authService.checkPasswordLink });
}
