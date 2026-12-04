"use client";

import Link from "next/link";
import SearchInput from "@/components/table/common/SearchInput";
import PageSizeSelect from "@/components/table/common/PageSizeSelect";
import TablePagination from "@/components/table/common/TablePagination";
import TableStatus from "@/components/table/common/TableStatus";
import { useCommissionHistory } from "@/hooks/commissions";
import { useTableQueryParams, paginationFields, searchField, useDebouncedParam } from "@/hooks/common/useTableQueryParams";
import { toHistoryRow } from "@/lib/commissionRates";

const { page: historyPage, limit: historyLimit } = paginationFields([]);
const HISTORY_PARAMS = {
  commissionHistoryPage: { ...historyPage, local: true },
  commissionHistoryLimit: { ...historyLimit, local: true },
  commissionHistorySearch: { ...searchField(), local: true },
};

/**
 * The permanent commission history (B14a, A2): every rate change, booking
 * override and lead-origin change, newest first. Nothing on it can be edited
 * or removed — there is no route that would.
 *
 * `filters` narrows it (a broker, a trip). The Commissions page passes its
 * URL state through `page` / `search` and their setters; a card on a profile
 * or a booking leaves them out and uses namespaced URL state.
 */
export default function CommissionHistoryList({
  filters = {},
  page: pageProp,
  onPageChange,
  search: searchProp,
  onSearchChange,
  limit: limitProp,
  onLimitChange,
  searchable = false,
  emptyMessage = "No changes recorded yet",
}) {
  const history = useTableQueryParams(HISTORY_PARAMS, { pageKey: "commissionHistoryPage" });
  const page = pageProp ?? history.values.commissionHistoryPage;
  const setPage = onPageChange ?? history.setters.setCommissionHistoryPage;
  const search = searchProp ?? history.values.commissionHistorySearch;
  const setSearch = onSearchChange ?? history.setters.setCommissionHistorySearch;
  const limit = limitProp ?? history.values.commissionHistoryLimit;
  const setLimit = onLimitChange ?? (limitProp === undefined ? history.setters.setCommissionHistoryLimit : null);
  const [draft, setDraft] = useDebouncedParam(search, setSearch);

  const { data, isPending, error, refetch } = useCommissionHistory({
    ...filters,
    page,
    limit,
    ...(search ? { search } : {}),
  });
  const rows = (data?.data ?? []).map(toHistoryRow);
  const meta = data?.meta;
  const isEmpty = !isPending && !error && rows.length === 0;

  return (
    <div className="flex flex-col gap-3 w-full">
      {setLimit && <PageSizeSelect value={limit} onChange={setLimit} />}
      {searchable && (
        <SearchInput
          size="sm"
          placeholder="Search the reason, TJ-1048 or a broker..."
          value={draft ?? ""}
          onChange={(e) => setDraft?.(e.target.value)}
        />
      )}
      {isPending || error || isEmpty ? (
        <TableStatus isLoading={isPending} error={error} isEmpty={isEmpty} emptyMessage={emptyMessage} onRetry={refetch} />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-col gap-1.5 rounded-sm border border-border px-3 py-2.5 font-montserrat text-[12px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-foreground">
                  {row.kind}
                  {row.broker !== "—" && <span className="font-normal text-muted-foreground"> · {row.broker}</span>}
                  {row.tripId && (
                    <>
                      {" · "}
                      <Link href={`/dashboard/trips/${row.tripId}`} className="text-purple hover:underline">
                        {row.trip}
                      </Link>
                    </>
                  )}
                  {row.commission !== "—" && <span className="font-normal text-muted-foreground"> · {row.commission}</span>}
                </span>
                <span className="text-muted-foreground">Effective {row.effective}</span>
              </div>
              <ul className="flex flex-col gap-0.5 text-foreground">
                {row.changes.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p className="text-muted-foreground">
                <span className="text-foreground">Reason:</span> {row.reason}
              </p>
              <p className="text-muted-foreground">
                By {row.by} · {row.when}
              </p>
            </li>
          ))}
        </ul>
      )}
      {(meta?.totalPages ?? 1) > 1 && (
        <TablePagination
          totalCount={meta?.total ?? 0}
          itemLabel="changes"
          page={meta?.page ?? 1}
          pageCount={meta?.totalPages ?? 1}
          onPageChange={setPage}
          onPrev={() => setPage(Math.max(1, (meta?.page ?? 1) - 1))}
          onNext={() => setPage(Math.min(meta?.totalPages ?? 1, (meta?.page ?? 1) + 1))}
        />
      )}
    </div>
  );
}
