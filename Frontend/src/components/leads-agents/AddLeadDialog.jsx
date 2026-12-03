"use client";
import ReferredByField from "@/components/clients/ReferredByField";

import { toastError } from "@/lib/toast";
import { sameAirport, SAME_AIRPORT_MESSAGE } from "@/lib/airports";
import { useMemo, useState } from "react";
import { Plus, Edit, X } from "lucide-react";
import { useLeadsAgentsStore } from "@/store/useLeadsAgentsStore";
import { useCreateClient, useUpdateClient } from "@/hooks/clients";
import { useCreateTripRequest } from "@/hooks/trip-requests";
import { useCurrentUser } from "@/hooks/auth";
import { useDeskDefaults } from "@/hooks/settings";
import TableStatus from "@/components/table/common/TableStatus";
import { usePermissions } from "@/hooks/common/usePermissions";
import { optionalNumber, optionalText } from "@/lib/form";
import { Action, Module, Reach } from "@/lib/access";
import { isAdministratorRole } from "@/lib/roles";
import {
  FOLLOW_UP_METHODS,
  LEAD_FORM_SOURCES,
  LEAD_PRIORITIES,
  LEAD_SOURCES,
  LEAD_STAGES,
  formatFollowUpMethod,
  formatLeadSource,
  formatLeadStage,
  formatPriority,
} from "@/lib/lead";
import {
  FILTERABLE_AIRCRAFT_CATEGORIES,
  formatAircraftCategory,
} from "@/lib/aircraft";
import BrokerPicker from "@/components/users/BrokerPicker";
import AirportPicker from "@/components/airports/AirportPicker";
import LeadSourceOtherField from "@/components/clients/LeadSourceOtherField";
import CommonSelect from "@/components/common/CommonSelect";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import DatePicker from "@/components/common/DatePicker";

function FieldWrapper({ label, children, optional }) {
  return (
    <div className="flex flex-col gap-1.5 w-full min-w-0">
      {label && (
        <label className="font-montserrat text-[12px] font-medium text-foreground flex items-center justify-between">
          <span>{label}</span>
          {optional && (
            <span className="text-muted-foreground font-normal text-[11px]">
              (Optional)
            </span>
          )}
        </label>
      )}
      {children}
    </div>
  );
}

function SectionHeader({ title, hint }) {
  return (
    <div className="flex flex-col gap-0.5 pt-1 pb-0.5 border-b border-border/40">
      <span className="font-montserrat text-[12px] font-semibold text-muted-foreground uppercase tracking-wide">
        {title}
      </span>
      {hint ? (
        <span className="font-montserrat text-[11px] text-muted-foreground normal-case">
          {hint}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Empty, not pre-filled.
 *
 * Stage and follow-up come from the desk defaults. MEDIUM priority is the
 * "nobody has decided" value the API stores. Everything else starts blank
 * so a hurried save cannot invent a
 * person, a route or a budget.
 */
const EMPTY_FORM = {
  firstName: "",
  lastName: "",
  companyName: "",
  email: "",
  phone: "",
  leadSource: "",
  leadSourceOther: "",
  referredByUserId: "",
  referredByName: "",
  leadStage: "",
  priority: "MEDIUM",
  assignedBrokerId: "",
  nextFollowUpAt: "",
  followUpMethod: "",
  // The enquiry half — written as a separate TripRequest record.
  summary: "",
  originAirportId: "",
  destinationAirportId: "",
  departureDate: "",
  returnDate: "",
  passengers: "",
  aircraftPreference: "",
  estimatedValue: "",
  requirements: "",
};

const fieldValue = (value) => (!value || value === "—" ? "" : String(value));
const dateValue = (value) => (value ? String(value).slice(0, 10) : "");

function initialForm(lead, settings) {
  if (!lead) {
    const followUpDate = settings?.followUpIntervalDays
      ? new Date(Date.now() + settings.followUpIntervalDays * 86_400_000)
          .toISOString()
          .slice(0, 10)
      : "";
    return {
      ...EMPTY_FORM,
      leadStage: settings?.defaultLeadStage ?? "",
      nextFollowUpAt: followUpDate,
    };
  }
  return {
    ...EMPTY_FORM,
    firstName: fieldValue(lead.firstName),
    lastName: fieldValue(lead.lastName),
    companyName: fieldValue(lead.company),
    email: fieldValue(lead.email),
    phone: fieldValue(lead.phone),
    leadSource: lead.rawSource || "",
    leadSourceOther: lead.leadSourceOther ?? "",
    referredByUserId: lead.referredByUserId ?? "",
    referredByName: lead.referredByName ?? "",
    leadStage: lead.rawStage || "",
    priority: lead.rawPriority || "MEDIUM",
    assignedBrokerId:
      lead.brokerId ?? lead.assignedBrokerId ?? lead.assignedBroker?.id ?? "",
    nextFollowUpAt: dateValue(lead.rawNextFollowUpAt),
    followUpMethod: lead.rawFollowUpMethod || "",
  };
}

export default function AddLeadDialog() {
  const open = useLeadsAgentsStore((s) => s.addLeadModalOpen);
  const editingLead = useLeadsAgentsStore((s) => s.editingLead);
  const closeModal = useLeadsAgentsStore((s) => s.closeAddLeadModal);
  const { data: settings, isPending: defaultsPending } = useDeskDefaults({
    enabled: open,
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !next && closeModal()}>
      <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto p-6 flex flex-col gap-4">
        {/* Keyed so the form remounts with fresh state whenever the dialog
            opens on a different lead — React's own answer to "reset state when
            a prop changes". */}
        {open && defaultsPending && <TableStatus isLoading />}
        {open && !defaultsPending && (
          <LeadForm
            key={editingLead?.id ?? "new"}
            editingLead={editingLead}
            settings={settings}
            onDone={closeModal}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function LeadForm({ editingLead, settings, onDone }) {
  const { mutate: createClient, isPending: isCreating } = useCreateClient();
  const { mutate: updateClient, isPending: isUpdating } = useUpdateClient();
  const { mutateAsync: createRequest } = useCreateTripRequest();
  const editing = Boolean(editingLead);
  // The person's fields clear on edit (null), the enquiry's are create-only.
  const optional = (value) => optionalText(value, { editing });

  // Choosing the broker is reassigning the lead
  const { canAccess, reachOf } = usePermissions();
  const { data: currentUser } = useCurrentUser();
  const mayAssignBroker =
    canAccess(Module.LEADS_AGENTS, Action.ASSIGN) ||
    canAccess(Module.CLIENTS, Action.ASSIGN) ||
    reachOf(Module.LEADS_AGENTS) === Reach.ALL ||
    isAdministratorRole(currentUser?.role);

  const [form, setForm] = useState(() => initialForm(editingLead, settings));
  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const leadSourceOptions = useMemo(
    () => [
      { value: "", label: "Not recorded" },
      ...LEAD_FORM_SOURCES.map((v) => ({
        value: v,
        label: formatLeadSource(v),
      })),
    ],
    [],
  );

  const leadStageOptions = useMemo(
    () => LEAD_STAGES.map((v) => ({ value: v, label: formatLeadStage(v) })),
    [],
  );

  const priorityOptions = useMemo(
    () => LEAD_PRIORITIES.map((v) => ({ value: v, label: formatPriority(v) })),
    [],
  );

  const followUpMethodOptions = useMemo(
    () => [
      { value: "", label: "Not decided" },
      ...FOLLOW_UP_METHODS.map((v) => ({
        value: v,
        label: formatFollowUpMethod(v),
      })),
    ],
    [],
  );

  const aircraftOptions = useMemo(
    () => [
      { value: "", label: "No preference" },
      ...FILTERABLE_AIRCRAFT_CATEGORIES.map((v) => ({
        value: v,
        label: formatAircraftCategory(v),
      })),
    ],
    [],
  );

  const handleSubmit = (e) => {
    e.preventDefault();

    if (
      !editing &&
      sameAirport(form.originAirportId, form.destinationAirportId)
    ) {
      toastError("Invalid route", SAME_AIRPORT_MESSAGE);
      return;
    }

    // The person. A lead is a Client at lead stage — there is no separate
    // leads table, so this is an ordinary client record.
    const client = {
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      companyName: optional(form.companyName),
      email: optional(form.email.toLowerCase()),
      phone: optional(form.phone),
      // Type and status are set once, when the lead is created. The form has
      // no control for either, so sending them on edit silently turned a
      // travel-agent lead into a direct client every time it was saved.
      ...(editing ? {} : { type: "DIRECT", status: "LEAD" }),
      leadStage: form.leadStage || undefined,
      leadSource: form.leadSource || "DIRECT",
      referredByUserId:
        form.leadSource === "REFERRAL"
          ? optional(form.referredByUserId)
          : undefined,
      referredByName:
        form.leadSource === "REFERRAL"
          ? optional(form.referredByName)
          : undefined,
      leadSourceOther:
        form.leadSource === "OTHER"
          ? optional(form.leadSourceOther)
          : undefined,
      priority: form.priority,
      followUpMethod: form.followUpMethod || null,
      ...(mayAssignBroker
        ? { assignedBrokerId: optional(form.assignedBrokerId) }
        : {}),
      nextFollowUpAt: form.nextFollowUpAt
        ? new Date(`${form.nextFollowUpAt}T00:00`).toISOString()
        : optional(""),
    };

    if (editing) {
      // Editing touches the person only. The enquiry is its own record with
      // its own edit path — rewriting it from here would silently overwrite a
      // request the broker has since worked on.
      updateClient({ id: editingLead.id, ...client }, { onSuccess: onDone });
      return;
    }

    // Anything typed into the enquiry half becomes a TripRequest. Nothing
    // there is required: a lead can arrive as a name and a phone number.
    const enquiry = {
      summary: optionalText(form.summary),
      originAirportId: form.originAirportId || null,
      destinationAirportId: form.destinationAirportId || null,
      departureDate: optionalText(form.departureDate),
      returnDate: optionalText(form.returnDate),
      passengers: optionalNumber(form.passengers),
      aircraftPreference: form.aircraftPreference || undefined,
      estimatedValue: optionalNumber(form.estimatedValue),
      requirements: optionalText(form.requirements),
      source: form.leadSource || "DIRECT",
    };
    const hasEnquiry = Object.values(enquiry).some(
      (value) => value !== undefined && value !== null && value !== "DIRECT",
    );

    createClient(client, {
      onSuccess: async (created) => {
        if (hasEnquiry && created?.id) {
          // Silent: the client toast already fired, and one save should not
          // stack two notifications.
          await createRequest({
            ...enquiry,
            clientId: created.id,
            // Whoever the API actually assigned the client to — for a broker
            // that is themselves, whatever the form did or did not send.
            assignedBrokerId: created?.assignedBroker?.id ?? null,
            silent: true,
          });
        }
        onDone();
      },
    });
  };

  const isPending = isCreating || isUpdating;

  return (
    <>
      <DialogHeader className="flex flex-col items-start gap-1 pb-2 border-b border-border">
        <DialogTitle className="font-montserrat font-bold text-[20px] text-foreground">
          {editing ? "Edit Lead" : "Add Lead"}
        </DialogTitle>
        <DialogDescription className="font-montserrat text-[13px] text-muted-foreground">
          {editing
            ? "Update the person. Their enquiries are edited from the lead's detail page."
            : "A lead is a person and what they asked for. The enquiry below is saved as a trip request — leave it blank if they have not said yet."}
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 w-full">
        <SectionHeader title="Contact" />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
          <FieldWrapper label="First Name">
            <Input
              placeholder="Jonathan"
              value={form.firstName}
              onChange={(e) => set("firstName", e.target.value)}
              required
            />
          </FieldWrapper>
          <FieldWrapper label="Last Name">
            <Input
              placeholder="Reed"
              value={form.lastName}
              onChange={(e) => set("lastName", e.target.value)}
              required
            />
          </FieldWrapper>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full">
          <FieldWrapper label="Company" optional>
            <Input
              placeholder="Reed Capital"
              value={form.companyName}
              onChange={(e) => set("companyName", e.target.value)}
            />
          </FieldWrapper>
          <FieldWrapper label="Email" optional>
            <Input
              type="email"
              placeholder="j.reed@reedcapital.com"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
            />
          </FieldWrapper>
          <FieldWrapper label="Phone" optional>
            <Input
              placeholder="+1 (212) 555-0100"
              value={form.phone}
              onChange={(e) => set("phone", e.target.value)}
            />
          </FieldWrapper>
        </div>

        <SectionHeader title="Pipeline" />

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 w-full">
          <FieldWrapper label="Source" optional>
            <CommonSelect
              value={form.leadSource}
              onChange={(val) => set("leadSource", val)}
              placeholder="Not recorded"
              options={leadSourceOptions}
            />
          </FieldWrapper>

          <FieldWrapper label="Stage">
            <CommonSelect
              value={form.leadStage}
              onChange={(val) => set("leadStage", val)}
              options={leadStageOptions}
            />
          </FieldWrapper>

          <FieldWrapper label="Priority">
            <CommonSelect
              value={form.priority}
              onChange={(val) => set("priority", val)}
              options={priorityOptions}
            />
          </FieldWrapper>

          {mayAssignBroker && (
            <FieldWrapper label="Assigned Broker" optional>
              <BrokerPicker
                value={form.assignedBrokerId}
                onChange={(val) => set("assignedBrokerId", val || "")}
                placeholder="Unassigned"
              />
            </FieldWrapper>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
          <FieldWrapper label="Next Follow-up" optional>
            <DatePicker
              value={form.nextFollowUpAt}
              onChange={(value) => set("nextFollowUpAt", value)}
              placeholder="Choose Date"
            />
          </FieldWrapper>
          <FieldWrapper label="Follow-up Method" optional>
            <CommonSelect
              value={form.followUpMethod}
              onChange={(val) => set("followUpMethod", val)}
              placeholder="Not decided"
              options={followUpMethodOptions}
            />
          </FieldWrapper>
        </div>

        <LeadSourceOtherField
          source={form.leadSource}
          value={form.leadSourceOther}
          onChange={(value) => set("leadSourceOther", value)}
        />
        <ReferredByField
          source={form.leadSource}
          userId={form.referredByUserId}
          name={form.referredByName}
          onChange={(values) => setForm((prev) => ({ ...prev, ...values }))}
        />

        {/* The enquiry half. Only on create — an existing lead's requests are
            their own records, edited from the detail page, and rewriting one
            from here would overwrite work the broker has since done on it. */}
        {editing ? null : (
          <>
            <SectionHeader
              title="Enquiry"
              hint="Saved as a trip request against this lead. Leave blank if they have not said yet."
            />

            <FieldWrapper label="What they asked for" optional>
              <Input
                placeholder="NYC → Miami, business charter"
                value={form.summary}
                onChange={(e) => set("summary", e.target.value)}
              />
            </FieldWrapper>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
              <FieldWrapper label="From" optional>
                <AirportPicker
                  value={form.originAirportId}
                  onChange={(val) => set("originAirportId", val || "")}
                  placeholder="Not known"
                />
              </FieldWrapper>
              <FieldWrapper label="To" optional>
                <AirportPicker
                  value={form.destinationAirportId}
                  onChange={(val) => set("destinationAirportId", val || "")}
                  placeholder="Not known"
                />
              </FieldWrapper>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 w-full">
              <FieldWrapper label="Departure" optional>
                <DatePicker
                  value={form.departureDate}
                  onChange={(value) => set("departureDate", value)}
                  placeholder="Choose Date"
                />
              </FieldWrapper>
              <FieldWrapper label="Return" optional>
                <DatePicker
                  value={form.returnDate}
                  onChange={(value) => set("returnDate", value)}
                  placeholder="One way"
                />
              </FieldWrapper>
              <FieldWrapper label="Passengers" optional>
                <Input
                  type="number"
                  min="1"
                  placeholder="4"
                  value={form.passengers}
                  onChange={(e) => set("passengers", e.target.value)}
                />
              </FieldWrapper>
              <FieldWrapper label="Est. Value" optional>
                <Input
                  type="number"
                  min="0"
                  placeholder="28000"
                  value={form.estimatedValue}
                  onChange={(e) => set("estimatedValue", e.target.value)}
                />
              </FieldWrapper>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
              <FieldWrapper label="Aircraft Preference" optional>
                <CommonSelect
                  value={form.aircraftPreference}
                  onChange={(val) => set("aircraftPreference", val)}
                  placeholder="No preference"
                  options={aircraftOptions}
                />
              </FieldWrapper>
              <FieldWrapper label="Requirements" optional>
                <Input
                  placeholder="Catering, ground transport, special requests"
                  value={form.requirements}
                  onChange={(e) => set("requirements", e.target.value)}
                />
              </FieldWrapper>
            </div>
          </>
        )}

        <div className="flex items-center justify-end gap-3 pt-2 w-full border-t border-border">
          <Button
            type="button"
            variant="outline"
            className="h-10 px-4 font-medium text-[13px] gap-2"
            onClick={onDone}
            disabled={isPending}
          >
            <X className="size-4" />
            Cancel
          </Button>
          <Button
            type="submit"
            className="bg-[#252832] hover:bg-[#252832]/90 text-white h-10 px-5 font-medium text-[13px] gap-2"
            disabled={isPending}
          >
            {editing ? (
              <Edit className="size-4" />
            ) : (
              <Plus className="size-4" />
            )}
            {isPending ? "Saving…" : editing ? "Save Changes" : "Add Lead"}
          </Button>
        </div>
      </form>
    </>
  );
}
