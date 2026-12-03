"use client";
import { useReportSummary, useReportsParams } from "@/hooks/reports";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Action,Module } from "@/lib/access";
import { expenseCategory } from "@/lib/expense";
import { formatMoneyExact } from "@/lib/money";
import { Table,TableBody,TableCell,TableHead,TableHeader,TableRow } from "@/components/ui/table";
export default function ExpensesByCategory() {
 const {window}=useReportsParams(),{data}=useReportSummary(window),{canAccess}=usePermissions();
 if(!canAccess(Module.EXPENSES,Action.VIEW) || !data?.expensesByCategory) return null;
 return <section className="overflow-x-auto"><h3 className="font-semibold mb-2">Expenses by category</h3><p className="text-sm text-muted-foreground">Counted by trip departure date.</p><Table><TableHeader><TableRow>{["Category","Count","Included","Excluded","Total"].map(h=><TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{data.expensesByCategory.map(r=><TableRow key={r.category}><TableCell>{expenseCategory(r.category)}</TableCell><TableCell>{r.count}</TableCell><TableCell>{formatMoneyExact(r.included)}</TableCell><TableCell>{formatMoneyExact(r.excluded)}</TableCell><TableCell>{formatMoneyExact(r.total)}</TableCell></TableRow>)}</TableBody></Table></section>;
}

