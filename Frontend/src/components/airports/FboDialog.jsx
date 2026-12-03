"use client";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { useUnsavedChangesGuard } from "@/hooks/common/useUnsavedChangesGuard";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import CommonInput from "@/components/common/CommonInput";
import FormField from "@/components/trips/FormField";
import { useCreateFbo, useUpdateFbo } from "@/hooks/fbos";
import { optionalText } from "@/lib/form";
const FIELDS = [
  ["name", "Name", 200],
  ["addressLine", "Address", 300],
  ["city", "City", 120],
  ["region", "State / region", 120],
  ["postalCode", "Postal code", 20],
  ["country", "Country", 120],
  ["phone", "Phone", 40],
  ["email", "Email", 254],
  ["notes", "Notes", 5000],
];
export default function FboDialog({ airportId, fbo, open, onClose, onSaved }) {
  const [dirty, setDirty] = useState(false);
  const guard = useUnsavedChangesGuard(open && dirty);
  const close = () => {
    setDirty(false);
    onClose?.();
  };
  return (
    <>
      <ConfirmDialog {...guard.dialog} />
      <Dialog
        open={open}
        onOpenChange={(value) => !value && guard.requestLeave(close)}
      >
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{fbo ? "Edit FBO" : "Add FBO"}</DialogTitle>
            <DialogDescription>
              Address and contacts for this airport.
            </DialogDescription>
          </DialogHeader>
          {open && (
            <FboForm
              key={fbo?.id ?? "new"}
              airportId={airportId}
              fbo={fbo}
              onDirtyChange={setDirty}
              onClose={() => guard.requestLeave(close)}
              onSaved={(row) => {
                onSaved?.(row);
                close();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
function FboForm({ airportId, fbo, onClose, onSaved, onDirtyChange }) {
  const [form, setForm] = useState(() =>
    Object.fromEntries(FIELDS.map(([key]) => [key, fbo?.[key] ?? ""])),
  );
  const create = useCreateFbo();
  const update = useUpdateFbo();
  const mutation = fbo ? update : create;
  const submit = (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(
      FIELDS.map(([key]) => [
        key,
        key === "name"
          ? form.name.trim()
          : optionalText(form[key], { editing: Boolean(fbo) }),
      ]),
    );
    mutation.mutate(
      fbo ? { id: fbo.id, ...payload } : { airportId, ...payload },
      {
        onSuccess: (row) => {
          onSaved?.(row);
        },
      },
    );
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {FIELDS.map(([key, label, max]) => (
          <FormField
            key={key}
            label={`${label}${key === "name" ? " *" : " (Optional)"}`}
            error={mutation.error?.fieldErrors?.[key]}
          >
            <CommonInput
              type={
                key === "notes"
                  ? "textarea"
                  : key === "email"
                    ? "email"
                    : "text"
              }
              required={key === "name"}
              maxLength={max}
              value={form?.[key]}
              onChange={(event) => {
                setForm((prev) => ({ ...prev, [key]: event.target.value }));
                onDirtyChange?.(true);
              }}
            />
          </FormField>
        ))}
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          Save FBO
        </Button>
      </div>
    </form>
  );
}
