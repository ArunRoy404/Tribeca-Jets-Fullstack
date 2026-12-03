"use client";
import { usersService } from "@/services/users.service";
import { useUserSecurityMutation } from "./useUserSecurityMutation";
export function useResendInvitation({ onDone } = {}) {
  return useUserSecurityMutation(usersService.resendInvitation, "Invitation link sent", onDone);
}
