"use client";
import AirportPicker from "@/components/airports/AirportPicker";
import CommonInput from "@/components/common/CommonInput";
import CommonSelect from "@/components/common/CommonSelect";
import DatePicker from "@/components/common/DatePicker";
import TimePicker from "@/components/common/TimePicker";
import FileUpload, { ACCEPT } from "@/components/common/FileUpload";
import FormField from "@/components/trips/FormField";
import {
  FILTERABLE_AIRCRAFT_CATEGORIES,
  formatAircraftCategory,
} from "@/lib/aircraft";
const NO_PREFERENCE = "__none__";
const MAX_ATTACHMENTS = 10;
const ATTACHMENT_ACCEPT = `${ACCEPT.image},${ACCEPT.document}`;

const AIRCRAFT_OPTIONS = [
  { value: NO_PREFERENCE, label: "No preference" },
  ...FILTERABLE_AIRCRAFT_CATEGORIES.map((value) => ({
    value,
    label: formatAircraftCategory(value),
  })),
];

export default function ReferralFields({ form, setForm, errors }) {
  const set = (field) => (value) =>
    setForm((prev) => ({ ...prev, [field]: value }));
  const setText = (field) => (event) => set(field)(event.target.value);
  return (
    <>
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-3 font-montserrat font-bold text-[15px] text-foreground">
          Client
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="First name" error={errors.clientFirstName}>
            <CommonInput
              value={form.clientFirstName}
              onChange={setText("clientFirstName")}
              placeholder="e.g. Olivia"
              required
            />
          </FormField>
          <FormField label="Last name" error={errors.clientLastName}>
            <CommonInput
              value={form.clientLastName}
              onChange={setText("clientLastName")}
              placeholder="e.g. Harper"
              required
            />
          </FormField>
          <FormField label="Phone" error={errors.clientPhone}>
            <CommonInput
              type="tel"
              value={form.clientPhone}
              onChange={setText("clientPhone")}
              placeholder="+1 212 555 0100"
            />
          </FormField>
          <FormField label="Email" error={errors.clientEmail}>
            <CommonInput
              type="email"
              value={form.clientEmail}
              onChange={setText("clientEmail")}
              placeholder="client@example.com"
            />
          </FormField>
        </div>
        <p className="font-montserrat text-[12px] text-muted-foreground">
          A phone number or an email is required.
        </p>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-3 font-montserrat font-bold text-[15px] text-foreground">
          Trip (Optional)
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Departure airport" error={errors.originAirportId}>
            <AirportPicker
              value={form.originAirportId}
              onChange={(val) => set("originAirportId")(val || "")}
              placeholder="Choose airport"
            />
          </FormField>
          <FormField
            label="Arrival airport"
            error={errors.destinationAirportId}
          >
            <AirportPicker
              value={form.destinationAirportId}
              onChange={(val) => set("destinationAirportId")(val || "")}
              placeholder="Choose airport"
            />
          </FormField>
          <FormField label="Departure date" error={errors.departureDate}>
            <DatePicker
              value={form.departureDate}
              onChange={set("departureDate")}
              placeholder="Choose Date"
            />
          </FormField>
          <FormField label="Return date" error={errors.returnDate}>
            <DatePicker
              value={form.returnDate}
              onChange={set("returnDate")}
              placeholder="One way"
            />
          </FormField>
          <FormField label="Departure time" error={errors.departureTime}>
            <TimePicker
              value={form.departureTime}
              onChange={set("departureTime")}
              placeholder="Choose Time"
            />
          </FormField>
          <FormField label="Passengers" error={errors.passengers}>
            <CommonInput
              type="number"
              min={1}
              max={500}
              value={form.passengers}
              onChange={setText("passengers")}
              placeholder="e.g. 4"
            />
          </FormField>
          <FormField
            label="Aircraft preference"
            error={errors.aircraftPreference}
          >
            <CommonSelect
              value={form.aircraftPreference}
              onChange={set("aircraftPreference")}
              options={AIRCRAFT_OPTIONS}
            />
          </FormField>
          <FormField label="Approximate budget (USD)" error={errors.budget}>
            <CommonInput
              type="number"
              min={1}
              step="0.01"
              value={form.budget}
              onChange={setText("budget")}
              placeholder="e.g. 45000"
            />
          </FormField>
        </div>
      </fieldset>

      <FormField label="Notes (Optional)" error={errors.notes}>
        <CommonInput
          type="textarea"
          value={form.notes}
          onChange={setText("notes")}
          placeholder="Anything the desk should know — flexibility on dates, pets, catering, how the client prefers to be contacted."
        />
      </FormField>

      <FormField label="Attachments (Optional)" error={errors.attachmentUrls}>
        <FileUpload
          variant="dropzone"
          kind="auto"
          visibility="PRIVATE"
          multiple
          accept={ATTACHMENT_ACCEPT}
          heading="Add files"
          description={`PDF, Word, Excel, text or images · up to ${MAX_ATTACHMENTS} files`}
          value={form.attachmentUrls}
          disabled={form.attachmentUrls.length >= MAX_ATTACHMENTS}
          onUploaded={(file) =>
            file?.url &&
            setForm((prev) =>
              prev.attachmentUrls.includes(file.url) ||
              prev.attachmentUrls.length >= MAX_ATTACHMENTS
                ? prev
                : {
                    ...prev,
                    attachmentUrls: [...prev.attachmentUrls, file.url],
                  },
            )
          }
          onRemove={(index) =>
            setForm((prev) => ({
              ...prev,
              attachmentUrls: prev.attachmentUrls.filter((_, i) => i !== index),
            }))
          }
        />
      </FormField>
    </>
  );
}
