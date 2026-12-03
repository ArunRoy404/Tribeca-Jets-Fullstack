"use client";

import { useEffect, useState } from "react";
import CommonSelect from "@/components/common/CommonSelect";
import CommonInput from "@/components/common/CommonInput";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import FilterTabs from "@/components/table/common/FilterTabs";
import AirportPicker from "@/components/airports/AirportPicker";
import SuggestedPricePicker from "@/components/quotes/pricing/SuggestedPricePicker";
import CharterRatesEditor from "@/components/quotes/estimate/CharterRatesEditor";
import { useCharterEstimate } from "@/hooks/charter-rates";
import { useStartEstimateQuote } from "@/hooks/quotes";
import { useQuotesStore } from "@/store/useQuotesStore";
import { formatAircraftCategory } from "@/lib/aircraft";
import { formatMoney } from "@/lib/money";
import { optionalNumber } from "@/lib/form";
import { cn } from "@/lib/utils";

const TABS = ["Estimate", "Rates"];
const FIELD_CLASS = "h-10 text-[13px]";

/**
 * Client adjustment #6: "put in size of plane, airports and such and it give
 * is an estimate of what it could cost … then a 'suggested price' option where
 * I can select different percentages".
 *
 * Pick a route and a party size; the server measures the great-circle
 * distance and, for every aircraft category, works out flight time and cost
 * from the **desk's own rates** (the Rates tab). A category with no rate says
 * "No rate on file" — never $0, never a guess. Choosing a priced category
 * shows the suggested prices at each markup over that estimate, and "Start a
 * quote" opens a new quote with the route, party and chosen price filled in.
 *
 * The estimate seeds the operator cost. The base is the picked suggestion or
 * the server's default-markup suggestion; no price is calculated here.
 *
 * `mayStartQuote` hides "Start a quote" for someone who cannot create quotes.
 */
export default function InstantEstimateDialog({ mayStartQuote = true }) {
  const open = useQuotesStore((s) => s.estimateModalOpen);
  const close = useQuotesStore((s) => s.closeEstimateModal);
  const { mutate: openQuote, isPending: startingQuote } =
    useStartEstimateQuote();

  const [tab, setTab] = useState("Estimate");
  const [originAirportId, setOrigin] = useState("");
  const [destinationAirportId, setDestination] = useState("");
  const [passengers, setPassengers] = useState("");
  const [roundTrip, setRoundTrip] = useState(false);
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState(null);
  const [basePrice, setBasePrice] = useState("");
  const [minimumMode, setMinimumMode] = useState("NONE");
  const [minimumHours, setMinimumHours] = useState("");
  const [minimumDays, setMinimumDays] = useState("");
  const hours = optionalNumber(minimumHours);
  const days = optionalNumber(minimumDays);
  const minimumKey = JSON.stringify({ mode: minimumMode, hours, days });

  const { mutate: estimate, isPending, error } = useCharterEstimate();
  const party = optionalNumber(passengers);
  const ready = Boolean(
    originAirportId &&
    destinationAirportId &&
    originAirportId !== destinationAirportId,
  );

  // Re-estimate as the inputs settle, and on returning from the Rates tab —
  // a rate an administrator just saved must show in the next estimate. The
  // result is only shown while it still describes the route on screen (see
  // `current` below).
  useEffect(() => {
    if (!open || !ready || tab !== "Estimate") return undefined;
    const handle = setTimeout(() => {
      estimate(
        {
          originAirportId,
          destinationAirportId,
          passengers: party,
          roundTrip,
          minimum: {
            mode: minimumMode,
            hours,
            ...(minimumMode === "PER_DAY" ? { days } : {}),
          },
        },
        { onSuccess: (data) => setResult({ ...data, minimumKey }) },
      );
    }, 300);
    return () => clearTimeout(handle);
  }, [
    open,
    ready,
    tab,
    originAirportId,
    destinationAirportId,
    party,
    roundTrip,
    estimate,
    minimumMode,
    hours,
    days,
    minimumKey,
  ]);

  const current =
    ready &&
    result?.origin?.id === originAirportId &&
    result?.destination?.id === destinationAirportId &&
    result?.legs === (roundTrip ? 2 : 1) &&
    (result?.passengers ?? undefined) === party &&
    result?.minimumKey === minimumKey
      ? result
      : null;
  // While the next estimate for the same route is on its way — passengers or
  // round trip changed — the last one stays on screen, dimmed, so the dialog
  // keeps its height instead of collapsing and growing back. A new route has
  // no figures worth showing, so it gets the skeleton instead.
  const sameRoute =
    result?.origin?.id === originAirportId &&
    result?.destination?.id === destinationAirportId;
  const shown = current ?? (ready && sameRoute && !error ? result : null);
  const refreshing = Boolean(shown) && !current;
  const chosen =
    shown?.options?.find((o) => o?.category === selected && o?.estimate) ??
    null;

  const handleClose = () => {
    setTab("Estimate");
    setOrigin("");
    setDestination("");
    setPassengers("");
    setRoundTrip(false);
    setMinimumMode("NONE");
    setMinimumHours("");
    setMinimumDays("");
    setResult(null);
    setSelected(null);
    setBasePrice("");
    close?.();
  };

  const startQuote = () => {
    openQuote(
      {
        originAirportId,
        destinationAirportId,
        ...(party !== undefined ? { passengers: String(party) } : {}),
        ...(selected
          ? { quotedAircraft: formatAircraftCategory(selected) }
          : {}),
        basePrice,
        ...(chosen?.estimate?.estimatedCost != null
          ? { operatorCost: String(chosen.estimate.estimatedCost) }
          : {}),
      },
      { onSuccess: handleClose },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && handleClose()}>
      <DialogContent className="sm:max-w-3xl max-h-[92vh] overflow-y-auto p-4 sm:p-6 flex flex-col gap-4">
        <DialogHeader className="flex flex-col items-start gap-1 pb-2 border-b border-border">
          <DialogTitle className="font-montserrat font-bold text-[18px] sm:text-[20px] text-foreground">
            Instant Estimate
          </DialogTitle>
          <DialogDescription className="font-montserrat text-[13px] text-muted-foreground">
            What a route could cost by aircraft size, from the desk&apos;s own
            rates.
          </DialogDescription>
        </DialogHeader>

        <FilterTabs options={TABS} value={tab} onValueChange={setTab} />

        {tab === "Rates" ? (
          <CharterRatesEditor enabled={open} />
        ) : (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5 font-montserrat text-[12px] font-medium text-foreground">
                From
                <AirportPicker
                  value={originAirportId}
                  onChange={setOrigin}
                  placeholder="Departure airport"
                  className={FIELD_CLASS}
                />
              </label>
              <label className="flex flex-col gap-1.5 font-montserrat text-[12px] font-medium text-foreground">
                To
                <AirportPicker
                  value={destinationAirportId}
                  onChange={setDestination}
                  placeholder="Arrival airport"
                  className={FIELD_CLASS}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-end gap-4">
              <label className="flex flex-col gap-1.5 font-montserrat text-[12px] font-medium text-foreground">
                Passengers (Optional)
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={passengers}
                  onChange={(e) => setPassengers(e.target.value)}
                  placeholder="e.g. 6"
                  className="w-28 h-10 px-3 rounded-md border border-input bg-background text-[13px] outline-none focus:ring-1 focus:ring-purple"
                />
              </label>
              <label className="flex items-center gap-2 h-10 font-montserrat text-[13px] text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={roundTrip}
                  onChange={(e) => setRoundTrip(e.target.checked)}
                  className="size-4 accent-purple"
                />
                Round trip
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex flex-col gap-1 text-xs">
                Minimum hours
                <CommonSelect
                  value={minimumMode}
                  options={[
                    { value: "NONE", label: "None" },
                    { value: "PER_LEG", label: "Per leg" },
                    { value: "PER_DAY", label: "Per day" },
                    { value: "PER_TRIP", label: "Per trip" },
                  ]}
                  onChange={(mode) => {
                    setMinimumMode(mode);
                    setMinimumHours(
                      chosen?.minimumHours > 0
                        ? String(chosen.minimumHours)
                        : "",
                    );
                    setBasePrice("");
                  }}
                />
              </label>
              {minimumMode !== "NONE" && (
                <label className="flex flex-col gap-1 text-xs">
                  Hours (Optional)
                  <CommonInput
                    type="number"
                    min="0.1"
                    max="24"
                    step="0.1"
                    value={minimumHours}
                    onChange={(event) => {
                      setMinimumHours(event.target.value);
                      setBasePrice("");
                    }}
                    placeholder="Use category rate when on file"
                  />
                </label>
              )}
              {minimumMode === "PER_DAY" && (
                <label className="flex flex-col gap-1 text-xs">
                  Days *
                  <CommonInput
                    required
                    type="number"
                    min="1"
                    max="60"
                    step="1"
                    value={minimumDays}
                    onChange={(event) => {
                      setMinimumDays(event.target.value);
                      setBasePrice("");
                    }}
                  />
                </label>
              )}
            </div>

            {originAirportId && originAirportId === destinationAirportId && (
              <p className="font-montserrat text-[12px] text-destructive">
                Choose two different airports.
              </p>
            )}

            {error && shown && (
              <p className="text-sm text-destructive">{error.message}</p>
            )}
            {!ready ? (
              <p className="font-montserrat text-[13px] text-muted-foreground py-4">
                Choose where the trip starts and where it goes.
              </p>
            ) : !shown ? (
              error ? (
                <p className="py-4 font-montserrat text-[13px] text-destructive">
                  {error.message}
                </p>
              ) : (
                <EstimateSkeleton count={result?.options?.length} />
              )
            ) : (
              <div
                aria-busy={refreshing}
                className={cn(
                  "flex flex-col gap-4 transition-opacity",
                  refreshing && "opacity-60 pointer-events-none",
                )}
              >
                <p className="font-montserrat text-[13px] text-foreground">
                  <span className="font-semibold">
                    {shown.origin?.icao} → {shown.destination?.icao}
                  </span>{" "}
                  · {shown.distanceNm?.toLocaleString()} nm great-circle
                  {shown.legs === 2 ? " · round trip, 2 legs" : " · one way"}
                  {refreshing ? (
                    <Loader2 className="inline size-3.5 ml-2 animate-spin text-muted-foreground" />
                  ) : null}
                  <span className="block text-[11px] text-muted-foreground">
                    Winds, routing and positioning legs are not included.
                  </span>
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {shown.options?.map((option) => (
                    <EstimateOption
                      key={option?.category}
                      option={option}
                      party={party}
                      selected={selected === option?.category}
                      onSelect={() => {
                        setSelected(option?.category);
                        if (minimumMode !== "NONE")
                          setMinimumHours(
                            option?.minimumHours == null ||
                              option.minimumHours === 0
                              ? ""
                              : String(option.minimumHours),
                          );
                        setBasePrice("");
                      }}
                    />
                  ))}
                </div>

                {chosen && (
                  <div className="flex flex-col gap-3 pt-2 border-t border-border">
                    <p className="font-montserrat text-[13px] text-foreground">
                      {formatAircraftCategory(chosen.category)} · estimated
                      operator cost{" "}
                      <span className="font-semibold">
                        {formatMoney(chosen.estimate?.estimatedCost)}
                      </span>
                    </p>
                    <SuggestedPricePicker
                      operatorCost={String(
                        chosen.estimate?.estimatedCost ?? "",
                      )}
                      lineItems={[]}
                      basePrice={basePrice}
                      onPick={(price) => setBasePrice(String(price))}
                    />
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2 pt-2 border-t border-border">
                  {mayStartQuote ? (
                    <span className="font-montserrat text-[11px] text-muted-foreground sm:mr-auto">
                      The quote opens with the route, the estimated operator
                      cost and the chosen or default-markup price.
                    </span>
                  ) : null}
                  {mayStartQuote ? (
                    <Button
                      type="button"
                      onClick={startQuote}
                      disabled={startingQuote || refreshing}
                      className="h-10 px-4 text-[13px]"
                    >
                      {startingQuote ? "Preparing quote…" : "Start a quote"}
                    </Button>
                  ) : null}
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Holds the estimate's place on a new route — the same header line, a card
 * per category and the footer — so the dialog is the height it will be.
 */
function EstimateSkeleton({ count = 7 }) {
  return (
    <div className="flex flex-col gap-4" aria-busy aria-label="Estimating">
      <Skeleton className="h-4 w-3/5" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {Array.from({ length: count }, (_, index) => (
          <div
            key={index}
            className="flex flex-col gap-2 p-3 rounded-md border border-input"
          >
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="flex justify-end pt-2 border-t border-border">
        <Skeleton className="h-10 w-28" />
      </div>
    </div>
  );
}

/** One aircraft category's estimate, or an honest "No rate on file". */
function EstimateOption({ option, party, selected, onSelect }) {
  const est = option?.estimate;
  const fits = option?.fitsParty;

  return (
    <button
      type="button"
      onClick={est ? onSelect : undefined}
      disabled={!est}
      aria-pressed={selected}
      className={cn(
        "flex flex-col items-start gap-1 p-3 rounded-md border text-left transition-colors",
        est
          ? "cursor-pointer hover:border-purple"
          : "cursor-default bg-secondary/30",
        selected ? "border-purple bg-purple/10" : "border-input",
      )}
    >
      <div className="flex items-center justify-between gap-2 w-full">
        <span className="font-montserrat font-semibold text-[13px] text-foreground">
          {formatAircraftCategory(option?.category)}
        </span>
        {party !== undefined && (
          <span
            className={cn(
              "font-montserrat text-[11px] font-medium",
              fits === true
                ? "text-success"
                : fits === false
                  ? "text-destructive"
                  : "text-muted-foreground",
            )}
          >
            {fits === true
              ? `Seats ${option?.typicalSeats}`
              : fits === false
                ? `Seats ${option?.typicalSeats} — too small`
                : "Seats not on file"}
          </span>
        )}
      </div>
      {est ? (
        <>
          <span className="font-montserrat font-bold text-[16px] text-foreground">
            {formatMoney(est.estimatedCost)}
          </span>
          <span className="font-montserrat text-[11px] text-muted-foreground">
            {est.flightHoursPerLeg} h per leg · {est.totalBilledHours} h billed
          </span>
        </>
      ) : (
        <span className="font-montserrat text-[12px] text-muted-foreground">
          No rate on file
        </span>
      )}
    </button>
  );
}
