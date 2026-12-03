"use client";

import { useEffect, useState } from "react";
import DetailCard from "@/components/trips/DetailCard";
import FormField from "@/components/trips/FormField";
import SuggestedPricePicker from "@/components/quotes/pricing/SuggestedPricePicker";
import { Input } from "@/components/ui/input";
import FetModeSelect from "@/components/common/FetModeSelect";
import { useCreateTripStore } from "@/store/useCreateTripStore";
import { useQuotePricePreview } from "@/hooks/quotes";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Action, Module } from "@/lib/access";
import { optionalNumber } from "@/lib/form";
import { formatMoney } from "@/lib/money";
import { formatFetRate } from "@/lib/quote";
import { useDeskDefaults } from "@/hooks/settings";

/**
 * The trip's price. FET, total and profit are the **server's** figures, from
 * the same price preview the quote form uses — this card used to multiply by
 * 0.075 itself, a second copy of the pricing rule that would disagree with
 * the server the first time a rate changed.
 *
 * Commission and payment status left this card: commissions are recorded on
 * the trip once it exists (Commissions module), and payments belong to
 * Receivables (#16). Fields for either here would be stored nowhere.
 */
export default function CreateFinancialsCard() {
  const { legs, basePrice, operatorCost, fetIncluded, fetEnabled: chosenFet, fetRate: savedFetRate, editingId, setField } = useCreateTripStore();
  const { data: defaults } = useDeskDefaults();
  const fetEnabled = chosenFet;
  const fetRate = savedFetRate ?? (!editingId && defaults?.defaultFetPercent !== undefined ? defaults.defaultFetPercent / 100 : undefined);
  const { canAccess } = usePermissions();
  const seesFinancials = canAccess(Module.TRIPS, Action.VIEW_MONEY);

  const { mutate: preview } = useQuotePricePreview();
  const [priced, setPriced] = useState(null);
  const base = optionalNumber(basePrice);

  const previewKey = JSON.stringify({ legs, base, operatorCost, fetEnabled, fetIncluded, fetRate });
  useEffect(() => {
    if (base === undefined) return undefined;
    const handle = setTimeout(() => {
      preview(
        { legs: legs?.map(leg => ({ originAirportId: leg?.originAirportId || undefined, destinationAirportId: leg?.destinationAirportId || undefined })), basePrice: base, fetEnabled, fetIncluded, fetRate, operatorCost: optionalNumber(operatorCost) },
        { onSuccess: (data) => setPriced({ ...data, forKey: previewKey }), onError: () => setPriced(null) },
      );
    }, 400);
    return () => clearTimeout(handle);
  }, [previewKey, legs, base, operatorCost, fetEnabled, fetIncluded, fetRate, preview]);

  const current = base !== undefined && priced?.forKey === previewKey ? priced : null;

  return (
    <DetailCard title="Financials" description="The client's price and the operator's cost. FET and profit are worked out by the server.">
      <div className="flex items-center justify-between rounded-sm bg-warning/10 px-3 py-2">
        <p className="font-montserrat font-semibold text-[13px] text-warning">FET applies{fetRate !== undefined ? ` (${formatFetRate(fetRate)})` : ""}</p>
        <FetModeSelect editing={Boolean(editingId)} defaultEnabled={current?.itineraryFetEnabled} enabled={fetEnabled} included={fetIncluded} onChange={mode => { setField?.("fetEnabled", mode?.fetEnabled); setField?.("fetIncluded", mode?.fetIncluded); }} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Client Price, before FET (Optional)">
          <Input className="h-10 rounded-sm" type="number" min="0" placeholder="e.g. 80000" value={basePrice || ""} onChange={(e) => setField?.("basePrice", e.target.value)} />
        </FormField>
        {seesFinancials && (
          <FormField label="Operator Cost (Optional)">
            <Input className="h-10 rounded-sm" type="number" min="0" placeholder="e.g. 65000" value={operatorCost || ""} onChange={(e) => setField?.("operatorCost", e.target.value)} />
          </FormField>
        )}
      </div>

      {seesFinancials && (
        <SuggestedPricePicker
          operatorCost={operatorCost}
          fetEnabled={fetEnabled}
          fetIncluded={fetIncluded}
          fetRate={fetRate}
          lineItems={[]}
          basePrice={basePrice}
          onPick={(price) => setField?.("basePrice", String(price))}
        />
      )}

      <div className="flex flex-col gap-2 rounded-sm bg-secondary p-3">
        <div className="flex items-center justify-between">
          <p className="font-montserrat text-[13px] text-muted-foreground">FET</p>
          <p className="font-montserrat font-bold text-[14px] text-foreground">{current ? formatMoney(current.fetAmount) : "—"}</p>
        </div>
        <div className="flex items-center justify-between">
          <p className="font-montserrat text-[13px] text-muted-foreground">Total to client</p>
          <p className="font-montserrat font-bold text-[14px] text-foreground">{current ? formatMoney(current.totalPrice) : "—"}</p>
        </div>
        {seesFinancials && (
          <div className="flex items-center justify-between">
            <p className="font-montserrat text-[13px] text-muted-foreground">Gross profit</p>
            <p className="font-montserrat font-bold text-[14px] text-success">
              {current?.grossProfit === null || current?.grossProfit === undefined ? "—" : formatMoney(current.grossProfit)}
            </p>
          </div>
        )}
      </div>
    </DetailCard>
  );
}
