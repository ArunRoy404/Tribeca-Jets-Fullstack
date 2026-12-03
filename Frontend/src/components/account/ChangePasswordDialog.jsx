"use client";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import ChangePasswordForm from "./ChangePasswordForm";
import { PASSWORD_GUIDANCE } from "@/components/auth/NewPasswordFields";

/**
 * Change your own password while signed in. Used by My Account and by
 * Settings › Security — one dialog, two buttons that open it.
 */
export default function ChangePasswordDialog({ open, onOpenChange }) {
  const close = () => onOpenChange?.(false);
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange?.(true) : close())}>
      <DialogContent className="sm:max-w-md rounded-2xl p-6 gap-5">
        <div className="flex flex-col gap-1.5">
          <DialogTitle className="font-montserrat font-semibold text-[18px] text-foreground">Change password</DialogTitle>
          <DialogDescription className="font-montserrat text-[12px] text-muted-foreground">
            {PASSWORD_GUIDANCE} Every other device is signed out; this one stays signed in.
          </DialogDescription>
        </div>
        <ChangePasswordForm onDone={close} onCancel={close} />
      </DialogContent>
    </Dialog>
  );
}
