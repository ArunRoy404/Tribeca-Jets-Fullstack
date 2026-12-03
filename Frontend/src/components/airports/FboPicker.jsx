"use client";
import { useState } from "react";
import RecordPicker from "@/components/common/record-picker/RecordPicker";
import { Button } from "@/components/ui/button";
import { useFbo, useFbos } from "@/hooks/fbos";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Module, Action } from "@/lib/access";
import FboDialog from "./FboDialog";
export default function FboPicker({
  airportId,
  value,
  onChange,
  disabled,
  ...props
}) {
  const [adding, setAdding] = useState(false);
  const { canAccess } = usePermissions();
  return (
    <div className="flex flex-col gap-1">
      <RecordPicker
        value={value}
        onChange={onChange}
        useList={useFbos}
        useOne={useFbo}
        params={{ airportId }}
        getOption={(fbo) => ({
          value: fbo?.id,
          label: fbo?.name,
          description: fbo?.city,
        })}
        disabled={disabled || !airportId}
        allowClear
        clearLabel="Use airport default"
        placeholder="Use airport default"
        itemLabel="FBOs"
        {...props}
      />
      {airportId && !disabled && canAccess(Module.AIRPORTS, Action.EDIT) && (
        <Button
          type="button"
          variant="ghost"
          className="self-start"
          onClick={() => setAdding(true)}
        >
          Add FBO
        </Button>
      )}
      <FboDialog
        open={adding}
        airportId={airportId}
        onClose={() => setAdding(false)}
        onSaved={(row) => onChange?.(row?.id, row)}
      />
    </div>
  );
}
