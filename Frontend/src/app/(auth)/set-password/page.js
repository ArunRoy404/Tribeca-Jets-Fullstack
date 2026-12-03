import { Suspense } from "react";
import SetPasswordContent from "@/components/auth/SetPasswordContent";

export const metadata = { title: "Set password", referrer: "no-referrer" };
export default function SetPasswordPage() {
  return <Suspense><SetPasswordContent /></Suspense>;
}
