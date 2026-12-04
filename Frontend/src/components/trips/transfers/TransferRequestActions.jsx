"use client";

import { useState } from "react";
import TransferTripDialog from "./TransferTripDialog";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/common/usePermissions";
import { useCurrentUser } from "@/hooks/auth";
import { useTransferTrip } from "@/hooks/trips/useTripTransfers";
import { Action, Module } from "@/lib/access";

export default function TransferRequestActions({ request, trip }) {
  const { canAccess } = usePermissions();
  const { data: user } = useCurrentUser();
  const [action, setAction] = useState(null);
  const { mutate, isPending, error, reset } = useTransferTrip();
  if (request?.status !== "PENDING") return null;
  return <div className="flex flex-wrap gap-2">
    {canAccess(Module.TRIPS, Action.ASSIGN) && <><Button size="sm" onClick={() => setAction("approve")}>Approve</Button><Button size="sm" variant="outline" onClick={() => setAction("decline")}>Decline</Button></>}
    {user?.id === request?.createdById && <Button size="sm" variant="outline" onClick={() => { reset(); setAction("withdraw"); }}>Withdraw</Button>}
    <TransferTripDialog trip={trip} request={request} action={action} open={action === "approve" || action === "decline"} onOpenChange={next => !next && setAction(null)} />
    <ConfirmDialog open={action === "withdraw"} onOpenChange={next => !next && setAction(null)} title="Withdraw transfer request?" onConfirm={() => mutate({ action: "withdraw", id: request?.id }, { onSuccess: () => setAction(null) })} pending={isPending} error={error?.message} />
  </div>;
}
