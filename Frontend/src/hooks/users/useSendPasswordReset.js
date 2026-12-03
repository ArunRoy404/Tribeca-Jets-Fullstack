"use client";
import { usersService } from "@/services/users.service";
import { useUserSecurityMutation } from "./useUserSecurityMutation";
export function useSendPasswordReset({ onDone } = {}) {
  return useUserSecurityMutation(usersService.sendPasswordReset, "Password reset link sent", onDone);
}
