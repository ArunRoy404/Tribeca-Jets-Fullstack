"use client";

import { paginationFields, useTableQueryParams } from "@/hooks/common/useTableQueryParams";

const flag = {
  default: false,
  parse: (raw) => (raw === "true" ? true : raw === "false" ? false : undefined),
  serialise: (value) => (value ? "true" : ""),
  resetsPage: true,
};

/** The full notifications list's URL state: the page, its size, and "Unread only". */
const SCHEMA = {
  ...paginationFields(["createdAt"]),
  unread: flag,
};

export function useNotificationsParams() {
  return useTableQueryParams(SCHEMA);
}
