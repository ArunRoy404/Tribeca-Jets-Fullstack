import { request, requestWithMeta } from "@/lib/axios";
import { uploadUrl } from "@/services/uploads.service";
export const expensesService = {
  list: params => requestWithMeta({url:"/trip-expenses",method:"GET",params}),
  stats: params => request({url:"/trip-expenses/stats",method:"GET",params}),
  detail: id => request({url:`/trip-expenses/${id}`,method:"GET"}),
  create: data => request({url:"/trip-expenses",method:"POST",data}),
  update: ({id,...data}) => request({url:`/trip-expenses/${id}`,method:"PATCH",data}),
  archive: id => request({url:`/trip-expenses/${id}`,method:"DELETE"}),
  restore: id => request({url:`/trip-expenses/${id}/restore`,method:"POST"}),
  bulkArchive: ids => request({url:"/trip-expenses/bulk-delete",method:"POST",data:{ids}}),
  bulkRestore: ids => request({url:"/trip-expenses/bulk-restore",method:"POST",data:{ids}}),
  include: data => request({url:"/trip-expenses/include",method:"POST",data}),
};
export const expensesExportUrl = (params,format) => uploadUrl(`/api/trip-expenses/export?${new URLSearchParams({...params,format})}`);

