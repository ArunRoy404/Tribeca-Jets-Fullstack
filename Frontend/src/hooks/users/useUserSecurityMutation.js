"use client";
import { useMutation } from "@tanstack/react-query";
import { invalidate } from "@/lib/queryClient";
import { queryKeys } from "@/lib/queryKeys";
import { toastApiError, toastInfo, toastSuccess } from "@/lib/toast";

export function useUserSecurityMutation(operation, title, onDone) {
  return useMutation({ mutationFn: operation,
    onSuccess: async (result) => {
      await invalidate(queryKeys.users.all);
      if (result?.emailSent === false) toastInfo("Email not sent", result?.notice);
      else toastSuccess(title);
      onDone?.();
    },
    onError: (error) => toastApiError(error, "Could not update account security"),
  });
}
