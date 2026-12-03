"use client";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Module,Action } from "@/lib/access";
import DetailCard from "@/components/trips/DetailCard";
import ExpenseLedger from "./ExpenseLedger";
export default function TripExpensesCard({trip}) {
 const {canAccess}=usePermissions();
 if(!canAccess(Module.EXPENSES,Action.VIEW)) return null;
 return <DetailCard title="Expenses" description="Internal costs. Included expenses reduce profit and percentage commissions."><ExpenseLedger tripId={trip.id} tripArchived={trip.isArchived} /></DetailCard>;
}

