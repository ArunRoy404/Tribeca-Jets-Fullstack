import { useQuery } from "@tanstack/react-query";
import { queryPresets } from "@/config/query.config";
import { queryKeys } from "@/lib/queryKeys";
import { assistantService } from "@/services/assistant.service";
export function useAssistantStatus() {
  return useQuery({ ...queryPresets.live, queryKey: queryKeys.assistant.status,
    queryFn: () => assistantService.status(),  });
}
