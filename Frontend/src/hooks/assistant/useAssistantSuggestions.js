import { useQuery } from "@tanstack/react-query";
import { queryPresets } from "@/config/query.config";
import { queryKeys } from "@/lib/queryKeys";
import { assistantService } from "@/services/assistant.service";
export function useAssistantSuggestions(context, enabled = true) {
  return useQuery({ ...queryPresets.standard, queryKey: queryKeys.assistant.suggestions(context),
    queryFn: () => assistantService.suggestions(context), enabled, });
}
