"use client";
import CommonSelect from "@/components/common/CommonSelect";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Module, Action } from "@/lib/access";
/** The server decides the itinerary default; an omitted mode preserves that decision. */
export default function FetModeSelect({
  editing = false,
  enabled,
  included,
  defaultEnabled,
  onChange,
}) {
  const { canAccess } = usePermissions();
  const options = [
    ...(!editing ? [{ value: "DEFAULT", label: "From itinerary" }] : []),
    { value: "ADDED", label: "FET added separately" },
    { value: "INCLUDED", label: "FET included in price" },
  ];
  if (defaultEnabled === false && !canAccess(Module.FET, Action.EDIT))
    options.splice(editing ? 0 : 1);
  if (
    canAccess(Module.FET, Action.EDIT) ||
    enabled === false ||
    defaultEnabled === false
  )
    options.push({ value: "NONE", label: "Not applicable" });
  if (
    editing &&
    defaultEnabled !== undefined &&
    enabled !== defaultEnabled &&
    !canAccess(Module.FET, Action.EDIT)
  )
    return (
      <p className="text-sm text-muted-foreground">
        {enabled
          ? included
            ? "FET included in price"
            : "FET added separately"
          : "Not applicable"}{" "}
        ? Existing applicability override
      </p>
    );
  return (
    <CommonSelect
      ariaLabel="FET mode"
      options={options}
      value={
        enabled === undefined
          ? "DEFAULT"
          : enabled === false
            ? "NONE"
            : included
              ? "INCLUDED"
              : "ADDED"
      }
      onChange={(mode) =>
        onChange?.(
          mode === "DEFAULT"
            ? { fetEnabled: undefined, fetIncluded: undefined }
            : { fetEnabled: mode !== "NONE", fetIncluded: mode === "INCLUDED" },
        )
      }
    />
  );
}
