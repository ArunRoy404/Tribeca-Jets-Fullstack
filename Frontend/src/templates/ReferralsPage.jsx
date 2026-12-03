"use client";
import ReferredClients from "@/components/referrals/ReferredClients";
import FilterTabs from "@/components/table/common/FilterTabs";
import { useTableQueryParams } from "@/hooks/common/useTableQueryParams";
const schema = { view: { default: "referrals", local: true, parse: raw => raw === "clients" ? raw : "referrals", resetsPage: true } };
import AddReferralDialog from "@/components/referrals/AddReferralDialog";
import ReferralsStats from "@/components/referrals/ReferralsStats";
import ReferralsContainer from "@/components/table/referrals/ReferralsContainer";
import ReferralDetailSheet from "@/components/referrals/ReferralDetailSheet";
import ReferralResourcesCard from "@/components/referrals/ReferralResourcesCard";

/**
 * The desk's side of the partner portal (#11): the referrals agents have
 * submitted, worked into clients and trip requests here, and the Resources
 * library the portal shows them.
 */
export default function ReferralsPage() {
  const { values, setters } = useTableQueryParams(schema);
  return (
    <>
      <div className="flex flex-col gap-6 px-4 sm:px-6 py-6 pb-8">
        <FilterTabs options={["Portal referrals", "Referred clients"]} value={values.view === "clients" ? "Referred clients" : "Portal referrals"} onValueChange={label => setters.setView(label === "Referred clients" ? "clients" : "referrals")} />
        {values.view === "clients" ? <ReferredClients /> : <>
        <ReferralsStats />
        <AddReferralDialog />
        <ReferralsContainer />
        <ReferralResourcesCard />
        </>}
      </div>
      <ReferralDetailSheet />
    </>
  );
}
