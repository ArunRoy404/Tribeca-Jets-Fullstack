"use client";
import SimpleStatsRow from "@/components/common/SimpleStatsRow";
import { useReimbursementStats } from "@/hooks/reimbursements";
import { formatMoneyExact } from "@/lib/money";
export default function ReimbursementStats({portal=false}) {
 const {data}=useReimbursementStats();const money=n=>n==null?"—":formatMoneyExact(n);
 return <SimpleStatsRow gridClassName={portal?"grid grid-cols-2":"grid grid-cols-2 xl:grid-cols-4"} stats={portal?[
  {label:"Expenses awaiting decision",value:data?.awaitingDecision??"—",tone:"warning"},
  {label:"Reimbursed this year",value:money(data?.reimbursedThisYear),tone:"success"},
 ]:[{label:"Pending requests",value:data?.pendingCount??"—",tone:"warning"},
 {label:"Pending amount",value:money(data?.pendingAmount),tone:"warning"},
 {label:"Approved, unpaid",value:money(data?.approvedUnpaid),tone:"info"},
 {label:"Paid this month",value:money(data?.paidThisMonth),tone:"success"}]} />;
}
