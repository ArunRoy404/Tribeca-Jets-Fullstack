import { airportsService } from "@/services/airports.service";
import { queryKeys } from "@/lib/queryKeys";
import { queryPresets } from "@/config/query.config";
export function airportQuery(id, options = {}) {
  return {
    queryKey: queryKeys.airports.detail(id),
    queryFn: () => airportsService.detail(id),
    enabled: Boolean(id),
    ...queryPresets.standard,
    ...options,
  };
}
