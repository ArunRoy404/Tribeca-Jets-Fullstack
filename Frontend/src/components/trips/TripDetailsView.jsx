"use client";

import TransferRequestActions from "@/components/trips/transfers/TransferRequestActions";
import { formatLuggage } from "@/lib/luggage";
import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import DetailHeader from "@/components/common/DetailHeader";
import CommonCard from "@/components/common/CommonCard";
import NotesTimeline from "@/components/notes/NotesTimeline";
import DetailCard from "@/components/trips/DetailCard";
import TripHeaderTitle from "@/components/trips/header/TripHeaderTitle";
import TripHeaderActions from "@/components/trips/header/TripHeaderActions";
import TripSummaryBar from "@/components/trips/header/TripSummaryBar";
import TripFlightRouteCard from "@/components/trips/tripRoute/TripFlightRouteCard";
import TripFlightInfoCard from "@/components/trips/flightInfo/TripFlightInfoCard";
import TripClientCard from "@/components/trips/client/TripClientCard";
import TripOperatorCard from "@/components/trips/operator/TripOperatorCard";
import TripExpensesCard from "@/components/expenses/TripExpensesCard";
import TripFinancialCard from "@/components/trips/financial/TripFinancialCard";
import TripProgressCard from "@/components/trips/progress/TripProgressCard";
import TripActionBar from "@/components/trips/actions/TripActionBar";
import TripApprovalBanner from "@/components/trips/actions/TripApprovalBanner";
import TripConfirmationCard from "@/components/trips/confirmation/TripConfirmationCard";
import TripContractCard from "@/components/trips/contract/TripContractCard";
import TripDocumentsCard from "@/components/trips/documents/TripDocumentsCard";
import TripNotesCard from "@/components/trips/notes/TripNotesCard";
import TripPassengersCard from "@/components/trips/passengers/TripPassengersCard";

export default function TripDetailsView({ trip }) {
  const [editingPassengers, setEditingPassengers] = useState(false);
  const [passengerEditRequest, setPassengerEditRequest] = useState(0);
  const reduceMotion = useReducedMotion();
  const editPassengers = () => {
    setEditingPassengers(true);
    setPassengerEditRequest((value) => value + 1);
    document.getElementById("passengers-card")?.scrollIntoView({ behavior: reduceMotion ? "instant" : "smooth", block: "center" });
  };
  const breadcrumbs = [
    { label: "Operations" },
    { label: "All Operations", href: "/dashboard/trips" },
    { label: trip?.reference },
  ];

  return (
    <div className="flex flex-col w-full bg-page-bg min-h-screen">
      <DetailHeader
        breadcrumbs={breadcrumbs}
        titleContent={<TripHeaderTitle trip={trip} />}
        actions={<TripHeaderActions trip={trip} />}
      />

      {trip?.raw?.pendingTransfer && <div className="mx-4 md:mx-6 mt-4 p-4 border border-border rounded-md space-y-3 text-sm" role="status">
        <p>Transfer to {trip?.raw?.pendingTransfer?.toBroker?.firstName} {trip?.raw?.pendingTransfer?.toBroker?.lastName} requested by {trip?.raw?.pendingTransfer?.createdBy?.firstName} {trip?.raw?.pendingTransfer?.createdBy?.lastName} — waiting for approval</p>
        <p>{trip?.raw?.pendingTransfer?.note}</p>
        <TransferRequestActions request={trip?.raw?.pendingTransfer} trip={trip} />
      </div>}
      <TripApprovalBanner trip={trip} className="mx-4 md:mx-6 mt-4" />

      <CommonCard className="m-4 md:m-6">
        <TripSummaryBar trip={trip} />

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start p-4 sm:p-6">
          <div className="flex flex-col gap-6 min-w-0">
            <div id="trip-action-bar">
              <TripActionBar trip={trip} />
            </div>
            <TripFlightRouteCard trip={trip} />
            <div id="flight-info-card">
              <TripFlightInfoCard trip={trip} />
            </div>
            <div id="client-card">
              <TripClientCard trip={trip} />
            </div>
            <div id="operator-card">
              <TripOperatorCard trip={trip} />
            </div>
            <div id="financial-card">
              <TripFinancialCard trip={trip} />
              <TripExpensesCard trip={trip} />
            </div>
            <TripProgressCard trip={trip} />
            {/* Client adjustment #5's trip timeline: notes people write,
                merged with every recorded change — bookings, status moves,
                edits. The same component the client page uses. */}
            <DetailCard title="Activity Timeline">
              <NotesTimeline subjectType="TRIP" subjectId={trip?.id} />
            </DetailCard>
          </div>

          <div className="flex flex-col gap-6 min-w-0">
            <TripConfirmationCard trip={trip} onEditPassengers={editPassengers} />
            <TripContractCard trip={trip} />
            <div id="passengers-card" className="relative scroll-mt-20">
              {passengerEditRequest > 0 && (
                <motion.div
                  key={passengerEditRequest}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 rounded-md ring-2 ring-ring"
                  initial={{ opacity: 1 }} animate={{ opacity: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 2.5, ease: "easeOut" }}
                />
              )}
              <TripPassengersCard trip={trip} editing={editingPassengers} onEdit={editPassengers} onDone={() => setEditingPassengers(false)} />
            </div>
            <DetailCard title="Luggage"><p className="text-sm text-muted-foreground">{formatLuggage(trip)}</p></DetailCard>
            <TripDocumentsCard trip={trip} />
            <TripNotesCard trip={trip} />
          </div>
        </div>
      </CommonCard>
    </div>
  );
}
