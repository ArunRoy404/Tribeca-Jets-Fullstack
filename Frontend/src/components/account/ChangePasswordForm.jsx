"use client";

import { useState } from "react";
import CommonInput from "@/components/common/CommonInput";
import NewPasswordFields from "@/components/auth/NewPasswordFields";
import SettingsButton from "@/components/settings/SettingsButton";
import { useChangePassword } from "@/hooks/auth";

const EMPTY = { currentPassword: "", newPassword: "", confirmPassword: "" };

export default function ChangePasswordForm({ onDone, onCancel, forced = false }) {
  const [form, setForm] = useState(EMPTY);
  const { mutate, isPending, error } = useChangePassword({ onDone, forced });
  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));
  return <form className="flex w-full flex-col gap-4" onSubmit={(e) => { e.preventDefault(); mutate(form); }}>
    <CommonInput type="password" name="currentPassword" label="Current Password" autoComplete="current-password"
      value={form.currentPassword} onChange={set("currentPassword")} error={error?.fieldErrors?.currentPassword} required disabled={isPending} />
    <NewPasswordFields form={form} onChange={set} error={error} disabled={isPending} />
    {error && !error?.fieldErrors && <p role="alert" className="text-sm text-destructive">{error?.message}</p>}
    <div className="flex flex-wrap justify-end gap-2.5 pt-1">
      {onCancel && <SettingsButton type="button" onClick={onCancel} disabled={isPending}>Cancel</SettingsButton>}
      <SettingsButton primary type="submit" disabled={isPending}>{isPending ? "Changing…" : "Change Password"}</SettingsButton>
    </div>
  </form>;
}
