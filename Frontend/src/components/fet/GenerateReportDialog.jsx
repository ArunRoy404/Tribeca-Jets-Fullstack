"use client";
import { useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import CommonInput from "@/components/common/CommonInput";
import CommonSelect from "@/components/common/CommonSelect";
import DatePicker from "@/components/common/DatePicker";
import {
  useFetReportDefaults,
  useFetReportAction,
} from "@/hooks/fet/useFetReports";
import { previousFetPeriod } from "@/lib/fet";
function Form({ defaults, entryIds, onGenerated }) {
  const initial = previousFetPeriod(defaults.fetReportPeriod);
  const [kind, setKind] = useState(initial.kind),
    [month, setMonth] = useState(initial.month),
    [quarter, setQuarter] = useState(initial.quarter),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const generate = useFetReportAction("generate");
  const selection =
    kind === "ENTRIES"
      ? { entryIds }
      : kind === "MONTH"
        ? { month }
        : kind === "QUARTER"
          ? { quarter }
          : kind === "RANGE"
            ? { from, to }
            : { outstanding: true };
  const valid =
    kind === "ENTRIES"
      ? entryIds.length > 0
      : kind === "RANGE"
        ? from && to && from <= to
        : kind === "QUARTER"
          ? /^\d{4}-Q[1-4]$/.test(quarter)
          : true;
  return (
    <div className="flex flex-col gap-4">
      <CommonSelect
        value={kind}
        onChange={setKind}
        options={[
          { value: "ENTRIES", label: `Selected entries (${entryIds.length})` },
          { value: "MONTH", label: "Month" },
          { value: "QUARTER", label: "Quarter" },
          { value: "RANGE", label: "Date range" },
          { value: "OUTSTANDING", label: "All outstanding" },
        ]}
      />
      {kind === "MONTH" && (
        <CommonInput
          label="Payment month"
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        />
      )}
      {kind === "QUARTER" && (
        <CommonInput
          label="Payment quarter (YYYY-Q1)"
          value={quarter}
          onChange={(e) => setQuarter(e.target.value)}
        />
      )}
      {kind === "RANGE" && (
        <div className="flex flex-wrap gap-3">
          <DatePicker
            value={from}
            onChange={setFrom}
            placeholder="From payment date"
          />
          <DatePicker
            value={to}
            onChange={setTo}
            placeholder="To payment date"
          />
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        Only unreported, non-exempt entries and unreported corrections are
        included. Generating does not mark entries reported.
      </p>
      <Button
        disabled={!valid || generate.isPending}
        onClick={() => generate.mutate(selection, { onSuccess: onGenerated })}
      >
        Generate report
      </Button>
    </div>
  );
}
export default function GenerateReportDialog({
  open,
  onOpenChange,
  entryIds,
  onGenerated,
}) {
  const { data, error, isPending } = useFetReportDefaults(open);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogTitle>Generate FET report</DialogTitle>
        {isPending ? (
          <p>Loading defaults?</p>
        ) : error ? (
          <p>{error.message}</p>
        ) : (
          <Form defaults={data} entryIds={entryIds} onGenerated={onGenerated} />
        )}
      </DialogContent>
    </Dialog>
  );
}
