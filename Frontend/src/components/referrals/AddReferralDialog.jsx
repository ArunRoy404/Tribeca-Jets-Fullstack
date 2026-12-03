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
import ReferralForm from "./ReferralForm";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Module, Action } from "@/lib/access";
export default function AddReferralDialog() {
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const guard = useUnsavedChangesGuard(open && dirty);
  const close = () => {
    setDirty(false);
    setOpen(false);
  };
  const { canAccess } = usePermissions();
  if (!canAccess(Module.REFERRALS, Action.CREATE)) return null;
  return (
    <>
      <ConfirmDialog {...guard.dialog} />
      <Button className="self-end" onClick={() => setOpen(true)}>
        Add Referral
      </Button>
      <Dialog
        open={open}
        onOpenChange={(value) =>
          value ? setOpen(true) : guard.requestLeave(close)
        }
      >
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Referral</DialogTitle>
            <DialogDescription>
              Submit a referral on an agent’s behalf.
            </DialogDescription>
          </DialogHeader>
          {open && (
            <ReferralForm desk onDirtyChange={setDirty} onDone={close} />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
