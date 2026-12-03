"use client";
import CommonSelect from "@/components/common/CommonSelect";
import CommonInput from "@/components/common/CommonInput";
import RecordPicker from "@/components/common/record-picker/RecordPicker";
import { useUser, useUsers } from "@/hooks/users";
import { BROKER_ROLES } from "@/lib/roles";
import { useState } from "react";
const PARAMS = { role: [...BROKER_ROLES, "REFERRAL_AGENT"].join(",") };
const OPTIONS = [
  { value: "PERSON", label: "Person in the CRM" },
  { value: "NAME", label: "Type a name" },
];
export default function ReferredByField({ source, userId, name, onChange }) {
  const [mode, setMode] = useState(name ? "NAME" : "PERSON");
  if (source !== "REFERRAL") return null;
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-medium">Referred by (Optional)</span>
      <CommonSelect
        value={mode}
        options={OPTIONS}
        onChange={(value) => {
          setMode(value);
          onChange({ referredByUserId: "", referredByName: "" });
        }}
      />
      {mode === "NAME" ? (
        <CommonInput
          value={name ?? ""}
          onChange={(event) =>
            onChange({
              referredByName: event.target.value,
              referredByUserId: "",
            })
          }
        />
      ) : (
        <RecordPicker
          value={userId}
          onChange={(value) =>
            onChange({ referredByUserId: value, referredByName: "" })
          }
          useList={useUsers}
          useOne={useUser}
          params={PARAMS}
          getOption={(user) => ({
            value: user?.id,
            label: `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim(),
            description: user?.role,
          })}
          allowClear
          clearLabel="No referrer"
          placeholder="Choose a referrer"
          itemLabel="people"
        />
      )}
    </div>
  );
}
