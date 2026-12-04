import { useMutation } from "@tanstack/react-query";
import { assistantService } from "@/services/assistant.service";
import { useAssistantStore } from "@/store/useAssistantStore";
export function useAskAssistant() {
  return useMutation({ mutationFn: assistantService.ask,
    onMutate: ({ question }) => {
      const id = crypto.randomUUID();
      const store = useAssistantStore.getState();
      store.setMessage(""); store.appendTurn({ id, question });
      return { id };
    },
    onSuccess: (reply, _variables, context) => {
      const store = useAssistantStore.getState();
      if (["reset", "new"].includes(_variables.question.trim().toLowerCase())) store.clearTurns();
      else store.updateTurn(context.id, { reply });
    },
    onError: (error, _variables, context) => useAssistantStore.getState().updateTurn(context.id, { error: error.message }),
  });
}
