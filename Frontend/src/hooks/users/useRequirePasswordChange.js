"use client";
import { usersService } from "@/services/users.service";
import { useUserSecurityMutation } from "./useUserSecurityMutation";
export function useRequirePasswordChange({ onDone } = {}) {
  return useUserSecurityMutation(usersService.requirePasswordChange, "Password change required", onDone);
}
