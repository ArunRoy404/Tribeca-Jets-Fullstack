"use client";
import {
  useTableQueryParams,
  paginationFields,
  searchField,
  filterField,
  stringParam,
} from "@/hooks/common/useTableQueryParams";
const bool = {
  default: "",
  parse: (raw) => (["true", "false"].includes(raw) ? raw : ""),
  resetsPage: true,
};
const id = { default: "", parse: stringParam(36), resetsPage: true };
const schema = {
  view: {
    default: "entries",
    parse: (raw) => (["irs", "reports"].includes(raw) ? raw : "entries"),
    local: true,
    resetsPage: true,
  },
  ...paginationFields(["createdAt", "paidAt", "dueDate", "fetAmount"]),
  search: searchField(),
  stage: filterField(["UPCOMING", "DUE_SOON", "READY", "SENT", "EXEMPT"]),
  reported: bool,
  paidToIrs: bool,
  exempt: bool,
  archived: bool,
  clientId: id,
  brokerId: id,
  dateField: {
    default: "paidAt",
    parse: (raw) => (["paidAt", "dueDate"].includes(raw) ? raw : "paidAt"),
    resetsPage: true,
  },
  from: {
    default: "",
    parse: (raw) => (/^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : ""),
    resetsPage: true,
  },
  to: {
    default: "",
    parse: (raw) => (/^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : ""),
    resetsPage: true,
  },
  period: {
    default: "month",
    parse: (raw) => (raw === "quarter" ? raw : "month"),
  },
  report: { ...id, local: true },
  entry: { ...id, local: true },
};
export function useFetTableParams() {
  const state = useTableQueryParams(schema);
  return { ...state.values, ...state.setters, ...state };
}
