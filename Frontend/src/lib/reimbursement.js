export const REIMBURSEMENT_CATEGORIES = [
 {value:"CLIENT_MEETING",label:"Client meeting"},{value:"MARKETING",label:"Marketing"},
 {value:"ENTERTAINMENT",label:"Entertainment"},{value:"NETWORKING",label:"Networking"},{value:"OTHER",label:"Other"},
];
export const REIMBURSEMENT_STATUSES = [
 {value:"PENDING",label:"Pending"},{value:"INFO_REQUESTED",label:"More information required"},
 {value:"APPROVED",label:"Approved"},{value:"DECLINED",label:"Declined"},{value:"PAID",label:"Paid"},
];
export const reimbursementStatus = s => REIMBURSEMENT_STATUSES.find(x=>x.value===s)?.label ?? "—";
export const reimbursementCategory = s => REIMBURSEMENT_CATEGORIES.find(x=>x.value===s)?.label ?? "—";
