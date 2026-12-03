"use client";

import FetStats from "@/components/fet/FetStats";
import FetEntrySheet from "@/components/fet/FetEntrySheet";
import FetEntriesContainer from "@/components/table/fet/FetEntriesContainer";
import { useFetTableParams } from "@/hooks/fet/useFetTableParams";

/**
 * FET Accounting (B12a): the totals by payment period, then the ledger and
 * the IRS payment history. Every filter is in the URL, so the totals and the
 * table always describe the same entries.
 */
export default function FetAccountingPage() {
  const p = useFetTableParams();
  return (
    <>
      <div className="flex flex-col gap-6 px-4 sm:px-6 py-6 pb-8">
        {!["irs", "reports"].includes(p.view) && (
          <FetStats
            params={p.queryParams}
            period={p.period}
            setPeriod={p.setPeriod}
          />
        )}
        <FetEntriesContainer p={p} />
      </div>
      <FetEntrySheet
        key={p.entry}
        id={p.entry}
        onClose={() => p.setEntry("")}
      />
    </>
  );
}
