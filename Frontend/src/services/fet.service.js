import { request, requestWithMeta } from "@/lib/axios";
export const fetService = {
  reportDefaults: () => request({ url: "/fet/report-defaults", method: "GET" }),
  generate: (data) => request({ url: "/fet/reports", method: "POST", data }),
  reports: (params) =>
    requestWithMeta({ url: "/fet/reports", method: "GET", params }),
  report: (id) => request({ url: `/fet/reports/${id}`, method: "GET" }),
  archiveReport: (id) =>
    request({ url: `/fet/reports/${id}`, method: "DELETE" }),
  restoreReport: (id) =>
    request({ url: `/fet/reports/${id}/restore`, method: "POST" }),
  list: (params) =>
    requestWithMeta({ url: "/fet/entries", method: "GET", params }),
  summary: (params) => request({ url: "/fet/summary", method: "GET", params }),
  detail: (id) => request({ url: `/fet/entries/${id}`, method: "GET" }),
  correct: ({ id, ...data }) =>
    request({ url: `/fet/entries/${id}`, method: "PATCH", data }),
  reported: ({ id, ...data }) =>
    request({ url: `/fet/entries/${id}/reported`, method: "POST", data }),
  adjust: ({ id, ...data }) =>
    request({ url: `/fet/entries/${id}/adjustments`, method: "POST", data }),
  pay: (data) => request({ url: "/fet/irs-payments", method: "POST", data }),
  irs: (id) => request({ url: `/fet/irs-payments/${id}`, method: "GET" }),
  irsList: (params) =>
    requestWithMeta({ url: "/fet/irs-payments", method: "GET", params }),
  archiveIrs: (id) =>
    request({ url: `/fet/irs-payments/${id}`, method: "DELETE" }),
  restoreIrs: (id) =>
    request({ url: `/fet/irs-payments/${id}/restore`, method: "POST" }),
};
