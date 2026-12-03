"use client";
import Link from "next/link";
import { useClients } from "@/hooks/clients";
import {
  useTableQueryParams,
  paginationFields,
  searchField,
  useDebouncedParam,
} from "@/hooks/common/useTableQueryParams";
import CommonInput from "@/components/common/CommonInput";
import PageSizeSelect from "@/components/table/common/PageSizeSelect";
import TablePagination from "@/components/table/common/TablePagination";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import { formatTimestamp } from "@/lib/archive";
const schema = {
  ...paginationFields([
    "createdAt",
    "updatedAt",
    "firstName",
    "lastName",
    "status",
    "leadStage",
    "nextFollowUpAt",
  ]),
  search: searchField(),
};
const name = (person) =>
  [person?.firstName, person?.lastName].filter(Boolean).join(" ") || "—";
export default function ReferredClients({ referredByUserId }) {
  const p = useTableQueryParams(schema);
  const [search, setSearch] = useDebouncedParam(
    p.values.search,
    p.setters.setSearch,
  );
  const { data, error, isPending } = useClients({
    ...p.queryParams,
    referred: true,
    referredByUserId,
  });
  const rows = data?.data ?? [],
    meta = data?.meta;
  const fields = (row) => [
    name(row),
    row?.referredByName || name(row?.referredByUser),
    name(row?.assignedBroker),
    row?.leadStage ?? "—",
    formatTimestamp(row?.createdAt),
  ];
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Referred clients</h2>
      <div className="flex flex-wrap gap-3">
        <CommonInput
          aria-label="Search referred clients"
          placeholder="Search clients"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <PageSizeSelect value={p.values.limit} onChange={p.setters.setLimit} />
      </div>
      {isPending && <p>Loading clients…</p>}
      {error && <p role="alert">{error?.message}</p>}
      <div className="hidden lg:block">
        <Table>
          <TableHeader>
            <TableRow>
              {["Client", "Referred by", "Broker", "Stage", "Created"].map(
                (s) => (
                  <TableHead key={s}>{s}</TableHead>
                ),
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row?.id}>
                {fields(row).map((value, i) => (
                  <TableCell key={i}>
                    {i === 0 ? (
                      <Link href={`/dashboard/clients/${row?.id}`}>
                        {value}
                      </Link>
                    ) : (
                      value
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className="lg:hidden flex flex-col gap-3">
        {rows.map((row) => (
          <Link
            className="rounded-md border border-border p-4"
            key={row?.id}
            href={`/dashboard/clients/${row?.id}`}
          >
            <p className="font-semibold">{name(row)}</p>
            <p>
              Referred by {row?.referredByName || name(row?.referredByUser)}
            </p>
            <p>
              Broker {name(row?.assignedBroker)} · {row?.leadStage ?? "—"}
            </p>
            <p>{formatTimestamp(row?.createdAt)}</p>
          </Link>
        ))}
      </div>
      {!isPending && !rows.length && <p>No referred clients on file.</p>}
      <TablePagination
        totalCount={meta?.total ?? 0}
        page={meta?.page}
        pageCount={meta?.totalPages}
        onPageChange={p.setters.setPage}
        onPrev={() => p.goToPage(p.values.page - 1, meta?.totalPages)}
        onNext={() => p.goToPage(p.values.page + 1, meta?.totalPages)}
      />
    </section>
  );
}
