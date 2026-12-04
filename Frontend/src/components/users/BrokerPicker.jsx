"use client";

import RecordPicker from "@/components/common/record-picker/RecordPicker";
import { useUser, useUsers } from "@/hooks/users";
import { BROKER_ROLES } from "@/lib/roles";

// Everyone who can own a client or a trip — the API's own set (`BROKER_ROLES`).
// It listed BROKER only until 10 Nov 2026, so an administrator who owns a
// client could not be picked as its broker.
const PARAMS = { role: [...BROKER_ROLES].join(","), status: "ACTIVE", sortBy: "firstName", sortOrder: "asc" };

function brokerOption(user) {
  return {
    value: user?.id,
    label: `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim() || user?.email || "Unknown",
    description: user?.email,
  };
}

/**
 * The broker picker every staff form and broker filter uses — `RecordPicker`
 * over the real staff directory filtered to active brokers and administrators:
 * live search, 10 a page by default, paged by server.
 */
export default function BrokerPicker({
  value,
  onChange,
  placeholder = "Unassigned",
  excludeIds = [],
  ...props
}) {
  return (
    <RecordPicker
      value={value}
      onChange={onChange}
      useList={useUsers}
      useOne={useUser}
      params={PARAMS}
      getOption={user => excludeIds.includes(user.id) ? null : brokerOption(user)}
      placeholder={placeholder}
      searchPlaceholder="Search broker name or email…"
      itemLabel="brokers"
      allowClear
      clearLabel="Unassigned"
      {...props}
    />
  );
}
