import ReimbursementDetail from "@/components/reimbursements/ReimbursementDetail";
export default async function Page({params}){const {id}=await params;return <div className="p-4 sm:p-6"><ReimbursementDetail id={id} portal edit/></div>;}
