"use client";

import { useState } from "react";
import DetailField from "@/components/common/DetailField";
import { Checkbox } from "@/components/ui/checkbox";
import BrokerPicker from "@/components/users/BrokerPicker";
import CommonInput from "@/components/common/CommonInput";
import CommonSelect from "@/components/common/CommonSelect";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import FormField from "@/components/trips/FormField";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/common/usePermissions";
import { useTransferTrip } from "@/hooks/trips/useTripTransfers";
import { Action, Module } from "@/lib/access";

export default function TransferTripDialog({ trip, request, action = "transfer", open, onOpenChange }) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
      {open && <TransferForm trip={trip} request={request} action={action} onDone={() => onOpenChange?.(false)} />}
    </DialogContent>
  </Dialog>;
}

function TransferForm({ trip, request, action, onDone }) {
  const raw = trip?.raw ?? trip;
  const currentBroker = raw?.assignedBrokerId ?? request?.fromBrokerId;
  const reference = trip?.reference ?? `TJ-${request?.trip?.reference}`;
  const { canAccess } = usePermissions();
  const maySplit = canAccess(Module.COMMISSIONS, Action.EDIT);
  const mayAssignClient = canAccess(Module.CLIENTS, Action.ASSIGN);
  const isRequest = action === "request";
  const isDecline = action === "decline";
  const [toBrokerId, setBroker] = useState(request?.toBrokerId ?? "");
  const [receiver, setReceiver] = useState(request?.toBroker ? `${request.toBroker.firstName} ${request.toBroker.lastName}` : "");
  const [note, setNote] = useState("");
  const [mode, setMode] = useState("FOLLOW");
  const [reassignClient, setReassign] = useState(false);
  const [split, setSplit] = useState([{ brokerId: currentBroker ?? "", sharePercent: "" }, { brokerId: toBrokerId, sharePercent: "" }]);
  const [confirm, setConfirm] = useState(false);
  const [errors, setErrors] = useState({});
  const { mutate, isPending } = useTransferTrip();
  const total = split.reduce((sum, row) => sum + Math.round(Number(row.sharePercent) * 100), 0) / 100;
  const title = isRequest ? "Request transfer" : isDecline ? "Decline transfer" : action === "approve" ? "Approve transfer" : "Transfer trip";
  const original = raw?.assignedBroker ? `${raw.assignedBroker.firstName} ${raw.assignedBroker.lastName}` : request?.fromBroker ? `${request.fromBroker.firstName} ${request.fromBroker.lastName}` : "original broker";
  const submit = e => {
    e.preventDefault();
    const next = {};
    if (!isDecline && !toBrokerId) next.toBrokerId = "Choose the receiving broker";
    if ((isRequest || isDecline) && note.trim().length < 3) next.note = "Enter 3–500 characters";
    if (!isRequest && !isDecline && mode === "SPLIT" && (total !== 100 || split.some(row => !row.brokerId || Number(row.sharePercent) <= 0) || new Set(split.map(row => row.brokerId)).size !== split.length)) next.split = "Choose distinct brokers with shares totalling 100%";
    setErrors(next);
    if (!Object.keys(next).length) setConfirm(true);
  };
  const save = () => {
    const commission = { mode, ...(mode === "SPLIT" ? { split: split.map(row => ({ ...row, sharePercent: Number(row.sharePercent) })) } : {}) };
    const payload = isDecline ? { decisionNote: note.trim() }
      : isRequest ? { toBrokerId, note: note.trim() }
      : { ...(action === "transfer" ? { toBrokerId, ...(note.trim() ? { note: note.trim() } : {}) } : note.trim() ? { decisionNote: note.trim() } : {}), commission, ...(mayAssignClient ? { reassignClient } : {}) };
    mutate({ action, id: request?.id ?? raw?.id, ...payload }, { onSuccess: () => onDone?.(),
      onError: error => setErrors({ ...error?.fieldErrors, form: error?.message ?? "Could not update the transfer" }) });
  };
  return <>
    <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{reference}{request?.note ? ` — ${request.note}` : ""}</DialogDescription></DialogHeader>
    <form className="flex flex-col gap-4" onSubmit={submit}>
      {action === "approve" ? <DetailField label="RECEIVING BROKER" value={receiver} /> : !isDecline && <FormField label="Receiving broker" error={errors.toBrokerId}>
        <BrokerPicker value={toBrokerId} excludeIds={currentBroker ? [currentBroker] : []} allowClear={false} placeholder="Choose broker" onChange={(id, record) => { setBroker(id); setReceiver(record ? `${record.firstName} ${record.lastName}` : ""); setSplit(previous => previous.map((row, i) => i === 1 && !row.brokerId ? { ...row, brokerId: id } : row)); }} />
      </FormField>}
      <CommonInput name="transfer-note" type="textarea" label={isDecline ? "Decision note (required)" : isRequest ? "Note (required)" : "Note (optional)"} value={note} onChange={e => setNote(e.target.value)} maxLength={500} error={errors.note ?? errors.decisionNote} />
      {!isRequest && !isDecline && <>
        <FormField label="Commission"><CommonSelect value={mode} onChange={setMode} options={[
          { value: "FOLLOW", label: "Follow the trip" }, { value: "KEEP", label: `Keep with ${original}` }, ...(maySplit ? [{ value: "SPLIT", label: "Split" }] : []),
        ]} /></FormField>
        {mode === "SPLIT" && <div className="space-y-3">
          {split.map((row, i) => <div key={i} className="flex flex-wrap gap-2 items-end">
            <div className="flex-1 min-w-40"><BrokerPicker value={row.brokerId} allowClear={false} placeholder="Broker" onChange={id => setSplit(previous => previous.map((entry, j) => i === j ? { ...entry, brokerId: id } : entry))} /></div>
            <div className="w-24"><CommonInput aria-label={`Broker ${i + 1} share percent`} type="number" min="0.01" max="100" step="0.01" placeholder="Share %" value={row.sharePercent} onChange={e => setSplit(previous => previous.map((entry, j) => i === j ? { ...entry, sharePercent: e.target.value } : entry))} /></div>
            {split.length > 2 && <Button type="button" variant="outline" onClick={() => setSplit(previous => previous.filter((_, j) => j !== i))}>Remove</Button>}
          </div>)}
          <Button type="button" variant="outline" onClick={() => setSplit(previous => [...previous, { brokerId: "", sharePercent: "" }])}>Add broker</Button>
          <p className={errors.split ? "text-destructive text-sm" : "text-sm"}>Total {total}%{errors.split ? ` — ${errors.split}` : " (must be 100%)"}</p>
        </div>}
        {mayAssignClient && <label className="flex items-start gap-2 text-sm"><Checkbox checked={reassignClient} onCheckedChange={setReassign} />Also reassign {trip?.client ?? "the client"} to {receiver || "the receiving broker"} permanently</label>}
      </>}
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onDone}>Cancel</Button><Button type="submit" disabled={isPending}>Review</Button></div>
    </form>
    <ConfirmDialog open={confirm} onOpenChange={setConfirm} title={title} description={`${reference}${isDecline ? ": decline this request" : ` to ${receiver || "the selected broker"}`}.${!isDecline && !isRequest ? ` Commission: ${mode.toLowerCase()}${mode === "SPLIT" ? ` (${split.map(row => `${row.sharePercent}%`).join(" / ")})` : ""}. ${reassignClient ? "Permanently reassign the client too." : "The client keeps their broker."}` : ""}`} onConfirm={save} pending={isPending} error={errors.form} />
  </>;
}
