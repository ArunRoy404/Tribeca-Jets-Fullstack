import { request, requestWithMeta } from "@/lib/axios";
import { uploadUrl } from "@/services/uploads.service";
export const reimbursementsService = {
 list: params=>requestWithMeta({url:"/reimbursements",method:"GET",params}),
 stats: ()=>request({url:"/reimbursements/stats",method:"GET"}),
 detail: id=>request({url:`/reimbursements/${id}`,method:"GET"}),
 save: ({id,...data})=>request({url:id?`/reimbursements/${id}`:"/reimbursements",method:id?"PATCH":"POST",data}),
 action: ({id,action,...data})=>request({url:`/reimbursements/${id}/${action}`,method:"POST",data}),
};
export const reimbursementsExportUrl=(params,format)=>uploadUrl(`/api/reimbursements/export?${new URLSearchParams(Object.entries({...params,format}).filter(([,value])=>value!==undefined&&value!==null&&value!==""))}`);
