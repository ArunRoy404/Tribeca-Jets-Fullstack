"use client";

import ReferralFields from "@/components/referrals/ReferralFields";
import ReferralAgentPicker from "@/components/users/ReferralAgentPicker";
import FormField from "@/components/trips/FormField";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import CommonCard from "@/components/common/CommonCard";
import SectionHeader from "@/components/common/SectionHeader";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/hooks/auth";
import { useSubmitReferral } from "@/hooks/referrals";
import { optionalNumber, optionalText } from "@/lib/form";
import { personName } from "@/lib/lead";

const NO_PREFERENCE = "__none__";
const EMPTY_FORM = {
  clientFirstName: "",
  clientLastName: "",
  clientPhone: "",
  clientEmail: "",
  originAirportId: "",
  destinationAirportId: "",
  departureDate: "",
  returnDate: "",
  departureTime: "",
  passengers: "",
  aircraftPreference: NO_PREFERENCE,
  budget: "",
  notes: "",
  attachmentUrls: [],
};

/**
 * The partner portal's Submit Referral form — client adjustment #11, field for
 * field: client name, phone, email, departure and arrival airports,
 * departure/return dates, departure time, passenger count, aircraft
 * preference, approximate budget, notes and attachments.
 *
 * "Referral Source: [agent]" is never typed: the API records the signed-in
 * agent as the source. A way to reach the client (phone or email) is the only
 * thing required beyond the name — an agent often passes a client on before a
 * date is settled, and the desk fills in the rest.
 *
 * Attachments upload before the referral exists, as every upload here does,
 * and are private to the agent; the desk opens them through the referral.
 */
export default function ReferralForm({ desk = false, onDone, onDirtyChange }) {
  const router = useRouter();
  const { data: me } = useCurrentUser();
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [agentId, setAgentId] = useState("");

  const { mutate: submit, isPending } = useSubmitReferral();

  const validate = () => {
    const next = {};
    if (desk && !agentId) next.agentId = "Choose the referral agent";
    if (!form.clientFirstName.trim())
      next.clientFirstName = "Enter the client's first name";
    if (!form.clientLastName.trim())
      next.clientLastName = "Enter the client's last name";
    if (!form.clientPhone.trim() && !form.clientEmail.trim()) {
      next.clientPhone =
        "Give a phone number or an email so the desk can reach the client";
    }
    if (
      form.originAirportId &&
      form.originAirportId === form.destinationAirportId
    ) {
      next.destinationAirportId =
        "Departure and arrival cannot be the same airport";
    }
    if (
      form.returnDate &&
      form.departureDate &&
      form.returnDate < form.departureDate
    ) {
      next.returnDate = "The return cannot be before the departure";
    }
    return next;
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length) return;

    const payload = {
      ...(desk ? { agentId } : {}),
      clientFirstName: form.clientFirstName.trim(),
      clientLastName: form.clientLastName.trim(),
      clientPhone: optionalText(form.clientPhone),
      clientEmail: optionalText(form.clientEmail),
      originAirportId: form.originAirportId || undefined,
      destinationAirportId: form.destinationAirportId || undefined,
      departureDate: form.departureDate || undefined,
      returnDate: form.returnDate || undefined,
      departureTime: form.departureTime || undefined,
      passengers: optionalNumber(form.passengers),
      aircraftPreference:
        form.aircraftPreference !== NO_PREFERENCE
          ? form.aircraftPreference
          : undefined,
      budget: optionalNumber(form.budget),
      notes: optionalText(form.notes),
      attachmentUrls: form.attachmentUrls,
    };

    submit(payload, {
      onSuccess: (referral) => {
        setForm(EMPTY_FORM);
        if (desk) onDone?.();
        else
          router.push(
            referral?.id
              ? `/portal/referrals?referral=${referral.id}`
              : "/portal/referrals",
          );
      },
      onError: (error) => setErrors(error?.fieldErrors ?? {}),
    });
  };

  return (
    <CommonCard
      variant="default"
      className="p-0 rounded-md overflow-hidden border-border w-full"
    >
      <SectionHeader title="New Referral" />
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-6 p-4 sm:p-6 w-full"
        noValidate
      >
        {desk ? (
          <FormField label="Referral agent" error={errors.agentId}>
            <ReferralAgentPicker
              value={agentId}
              onChange={(value) => {
                setAgentId(value);
                onDirtyChange?.(true);
              }}
            />
          </FormField>
        ) : (
          <p className="font-montserrat text-[13px] text-muted-foreground">
            Referral source:{" "}
            <span className="font-semibold text-foreground">
              {me ? personName(me) : "—"}
            </span>
            . The Tribeca desk will contact the client and keep you updated
            here.
          </p>
        )}

        <ReferralFields
          form={form}
          setForm={(value) => {
            setForm(value);
            onDirtyChange?.(true);
          }}
          errors={errors}
        />
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-2 border-t border-border">
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => {
              setForm(EMPTY_FORM);
              setErrors({});
            }}
          >
            Clear form
          </Button>
          <Button type="submit" disabled={isPending} className="gap-2">
            <Send className="size-4" />
            {isPending ? "Submitting…" : "Submit referral"}
          </Button>
        </div>
      </form>
    </CommonCard>
  );
}
