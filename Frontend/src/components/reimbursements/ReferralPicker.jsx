"use client";
import RecordPicker from "@/components/common/record-picker/RecordPicker";
import { useReferrals, useReferral } from "@/hooks/referrals";
const option=r=>({value:r.id,label:`RF-${r.reference} · ${r.clientFirstName} ${r.clientLastName}`});
export default function ReferralPicker(props) {return <RecordPicker {...props} useList={useReferrals} useOne={useReferral} getOption={option} itemLabel="referrals" allowClear clearLabel="No related referral" placeholder="Related referral (optional)"/>;}
