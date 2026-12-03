"use client";
import { useMutation } from "@tanstack/react-query";
import { authService } from "@/services/auth.service";
import { toastApiError } from "@/lib/toast";

export function useSetPasswordLink() {
  return useMutation({ mutationFn: authService.setPasswordLink,
    onError: (error) => toastApiError(error, "Could not set your password") });
}
