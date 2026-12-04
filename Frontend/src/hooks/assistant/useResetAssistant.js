import { useMutation } from "@tanstack/react-query";
import { assistantService } from "@/services/assistant.service";
import { useAssistantStore } from "@/store/useAssistantStore";
export function useResetAssistant() {
  return useMutation({ mutationFn: assistantService.reset,
    onSuccess: () => useAssistantStore.getState().clearTurns() });
}
