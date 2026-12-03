"use client";

import { Landmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import SearchInput from "@/components/table/common/SearchInput";
import FilterDropdown from "@/components/table/common/FilterDropdown";
import FilterTabs from "@/components/table/common/FilterTabs";
import PageSizeSelect from "@/components/table/common/PageSizeSelect";
import DatePicker from "@/components/common/DatePicker";
import ClientPicker from "@/components/clients/ClientPicker";
import BrokerPicker from "@/components/users/BrokerPicker";
import { useDebouncedParam } from "@/hooks/common/useTableQueryParams";
import { useEnumFilter } from "@/hooks/common/useEnumFilter";
import {
  FET_SORTS,
  FET_STAGES,
  formatFetSort,
  formatFetStage,
} from "@/lib/fet";

export const FET_TABS = {
  ENTRIES: "FET Entries",
  ARCHIVED: "Archived",
  IRS: "IRS Payments",
  REPORTS: "Reports",
};

/** A yes/no filter as a dropdown: "" (all), "true" or "false" in the URL. */
function YesNo({ all, yes, no, value, onChange }) {
  const label = value === "true" ? yes : value === "false" ? no : all;
  return (
    <FilterDropdown
      label={all}
      value={label}
      options={[all, yes, no]}
      onChange={(next) =>
        onChange?.(next === yes ? "true" : next === no ? "false" : "")
      }
    />
  );
}

/**
 * The ledger's filters, all in the URL. Client and broker filters appear only
 * for a caller holding Clients · View — the API refuses them to anyone else,
 * the Accountant included.
 */
export default function FetToolbar({
  p,
  tab,
  setTab,
  canNames = false,
  canPay = false,
  selectedCount = 0,
  onPay,
  canExport = false,
  onGenerate,
}) {
  const [draft, setDraft] = useDebouncedParam(p.search, p.setSearch);
  const stage = useEnumFilter(FET_STAGES, formatFetStage, "All Stages");
  const sort = useEnumFilter(FET_SORTS, formatFetSort, "Newest first");
  const entries = ![FET_TABS.IRS, FET_TABS.REPORTS].includes(tab);

  return (
    <div className="relative flex flex-col gap-3 p-4 w-full bg-sidebar border-b border-border">
      <FilterTabs
        options={Object.values(FET_TABS)}
        value={tab}
        onValueChange={setTab}
      />

      {entries && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                size="sm"
                placeholder="Search INV-2026-0042 or notes..."
                value={draft ?? ""}
                onChange={(e) => setDraft?.(e.target.value)}
              />
              <FilterDropdown
                label="All Stages"
                value={stage.labelFor(p.stage)}
                options={stage.options}
                onChange={(label) =>
                  p.setStage?.(stage.valueByLabel[label] ?? "")
                }
              />
              <YesNo
                all="Reported: All"
                yes="Reported"
                no="Not reported"
                value={p.reported}
                onChange={p.setReported}
              />
              <YesNo
                all="IRS: All"
                yes="Paid to IRS"
                no="Not paid to IRS"
                value={p.paidToIrs}
                onChange={p.setPaidToIrs}
              />
              <YesNo
                all="Exempt: All"
                yes="Exempt"
                no="Not exempt"
                value={p.exempt}
                onChange={p.setExempt}
              />
              <FilterDropdown
                label="Newest first"
                value={
                  p.sortBy === "createdAt"
                    ? "Newest first"
                    : sort.labelFor(p.sortBy)
                }
                options={FET_SORTS.map(formatFetSort)}
                onChange={(label) =>
                  p.setSortBy?.(sort.valueByLabel[label] ?? "createdAt")
                }
              />
              <PageSizeSelect value={p.limit} onChange={p.setLimit} />
            </div>
            <div className="flex flex-wrap gap-2">
              {canExport && (
                <Button variant="outline" size="sm" onClick={onGenerate}>
                  Generate report
                </Button>
              )}
              {canPay && selectedCount > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="px-3 sm:px-4 gap-2"
                  onClick={() => onPay?.()}
                >
                  <Landmark className="size-3.5" />
                  <span>Mark Paid to IRS</span>
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full">
            <FilterDropdown
              label="Payment date"
              value={p.dateField === "dueDate" ? "Due date" : "Payment date"}
              options={["Payment date", "Due date"]}
              onChange={(label) =>
                p.setDateField?.(label === "Due date" ? "dueDate" : "paidAt")
              }
            />
            <DatePicker
              size="sm"
              value={p.from}
              onChange={p.setFrom}
              placeholder="From"
            />
            <DatePicker
              size="sm"
              value={p.to}
              onChange={p.setTo}
              placeholder="To"
            />
            {canNames && (
              <>
                <ClientPicker
                  variant="filter"
                  allowClear
                  clearLabel="All clients"
                  value={p.clientId}
                  onChange={p.setClientId}
                />
                <BrokerPicker
                  variant="filter"
                  allowClear
                  clearLabel="All brokers"
                  value={p.brokerId}
                  onChange={p.setBrokerId}
                />
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
