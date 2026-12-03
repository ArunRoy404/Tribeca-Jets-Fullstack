"use client";
import { useState } from "react";
import { useFbos, useArchiveFbo, useRestoreFbo } from "@/hooks/fbos";
import { useUpdateAirport } from "@/hooks/airports";
import {
  useTableQueryParams,
  paginationFields,
} from "@/hooks/common/useTableQueryParams";
import PageSizeSelect from "@/components/table/common/PageSizeSelect";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import FilterTabs from "@/components/table/common/FilterTabs";
import TablePagination from "@/components/table/common/TablePagination";
import { Button } from "@/components/ui/button";
import FboDialog from "./FboDialog";
const paging = paginationFields(["createdAt", "name", "city"]);
const SCHEMA = {
  fboPage: paging.page,
  fboLimit: paging.limit,
  fboArchived: {
    default: false,
    parse: (raw) => raw === "true",
    serialise: (value) => (value ? "true" : ""),
    resetsPage: true,
  },
};
export default function AirportFbos({ airport, mayEdit }) {
  const { values, setters } = useTableQueryParams(SCHEMA, {
    pageKey: "fboPage",
  });
  const { data, isPending, error } = useFbos({
    airportId: airport?.id,
    page: values.fboPage,
    limit: values.fboLimit,
    archived: values.fboArchived,
  });
  const archive = useArchiveFbo();
  const restore = useRestoreFbo();
  const update = useUpdateAirport();
  const [archiving, setArchiving] = useState(null);
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(false);
  return (
    <section className="flex flex-col gap-3 w-full">
      <h3 className="font-semibold">FBOs</h3>
      <PageSizeSelect value={values.fboLimit} onChange={setters.setFboLimit} />
      <FilterTabs
        options={["Live", "Archived"]}
        value={values.fboArchived ? "Archived" : "Live"}
        onValueChange={(tab) => setters.setFboArchived(tab === "Archived")}
      />
      {error && <p className="text-destructive text-sm">{error.message}</p>}
      {isPending && <p className="text-sm">Loading FBOs…</p>}
      {data?.data?.map((fbo) => (
        <div
          className="border border-border rounded-md p-3 flex flex-col gap-2"
          key={fbo?.id}
        >
          <span className="font-medium">
            {fbo?.name}
            {airport?.defaultFboId === fbo?.id ? " · Default" : ""}
          </span>
          <span className="text-xs text-muted-foreground">
            {[fbo?.city, fbo?.phone].filter(Boolean).join(" · ")}
          </span>
          {mayEdit && (
            <div className="flex flex-wrap gap-2">
              {values.fboArchived ? (
                <Button size="sm" onClick={() => restore.mutate(fbo.id)}>
                  Restore
                </Button>
              ) : (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditing(fbo);
                      setOpen(true);
                    }}
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setArchiving(fbo)}
                  >
                    Archive
                  </Button>
                  {airport?.defaultFboId !== fbo?.id && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        update.mutate({ id: airport.id, defaultFboId: fbo.id })
                      }
                    >
                      Make default
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      ))}
      {!isPending && !data?.data?.length && (
        <p className="text-sm text-muted-foreground">No FBOs on file.</p>
      )}
      <TablePagination
        page={data?.meta?.page}
        pageCount={data?.meta?.totalPages}
        totalCount={data?.meta?.total ?? 0}
        itemLabel="FBOs"
        onPageChange={setters.setFboPage}
        onPrev={() => setters.setFboPage(Math.max(1, values.fboPage - 1))}
        onNext={() =>
          setters.setFboPage(
            Math.min(data?.meta?.totalPages ?? 1, values.fboPage + 1),
          )
        }
      />
      {mayEdit && !values.fboArchived && (
        <Button
          className="self-start"
          onClick={() => {
            setEditing(null);
            setOpen(true);
          }}
        >
          Add FBO
        </Button>
      )}
      <ConfirmDialog
        open={Boolean(archiving)}
        onOpenChange={(value) => !value && setArchiving(null)}
        title={`Archive ${archiving?.name ?? "FBO"}?`}
        description="The FBO stays on historical records and can be restored."
        confirmLabel="Archive FBO"
        tone="destructive"
        onConfirm={() =>
          archive.mutate(archiving?.id, { onSuccess: () => setArchiving(null) })
        }
      />
      <FboDialog
        open={open}
        airportId={airport?.id}
        fbo={editing}
        onClose={() => setOpen(false)}
      />
    </section>
  );
}
