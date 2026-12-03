import { request, requestWithMeta } from "@/lib/axios";
export const fbosService = {
  list: (params) => requestWithMeta({ url: "/airport-fbos", params }),
  detail: (id) => request({ url: `/airport-fbos/${id}` }),
  create: (data) => request({ url: "/airport-fbos", method: "POST", data }),
  update: ({ id, ...data }) =>
    request({ url: `/airport-fbos/${id}`, method: "PATCH", data }),
  remove: (id) => request({ url: `/airport-fbos/${id}`, method: "DELETE" }),
  restore: (id) =>
    request({ url: `/airport-fbos/${id}/restore`, method: "POST" }),
};
