"use client";
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import AuthCard from "./AuthCard";
import AuthCardHeader from "./AuthCardHeader";
import SuccessCard from "./SuccessCard";
import NewPasswordFields, { PASSWORD_GUIDANCE } from "./NewPasswordFields";
import { Button } from "@/components/ui/button";
import { useCheckPasswordLink } from "@/hooks/auth/useCheckPasswordLink";
import { useSetPasswordLink } from "@/hooks/auth/useSetPasswordLink";

const INVALID = "This link has expired or was already used";
export default function SetPasswordContent() {
  const token = useSearchParams().get("token") ?? "";
  const { mutate: check, data, error: checkError, isPending: checking } = useCheckPasswordLink();
  const set = useSetPasswordLink();
  useEffect(() => { if (token && token.length <= 128) check(token); }, [check, token]);
  const bad = !token || token.length > 128 || checkError || (set?.error?.statusCode === 400 && !set?.error?.fieldErrors);
  if (set?.isSuccess) return <SuccessCard title="Your password is set" description="Sign in to continue."
    ctaLabel="Sign in" ctaHref="/sign-in" />;
  return <AuthCard showLogo>
    <AuthCardHeader title={bad ? INVALID : checking || !data ? "Checking your link…"
      : data?.purpose === "INVITATION" ? `Welcome, ${data?.firstName}. Choose your password` : "Set a new password"}
      description={bad ? "Ask your administrator to send a new link." : PASSWORD_GUIDANCE} />
    {!bad && data && <form className="flex w-full flex-col gap-2" onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const password = form.get("newPassword");
      const confirm = event.currentTarget.elements.namedItem("confirmPassword");
      confirm.setCustomValidity(password === form.get("confirmPassword") ? "" : "Passwords do not match");
      if (!event.currentTarget.reportValidity()) return;
      set.mutate({ token, password });
    }} onInput={(event) => event.currentTarget.elements.namedItem("confirmPassword")?.setCustomValidity("")}>
      <NewPasswordFields error={set?.error} disabled={set?.isPending} />
      <Button type="submit" size="cta" className="mt-4 w-full" disabled={set?.isPending}>
        {set?.isPending ? "Saving…" : "Set password"}
      </Button>
    </form>}
  </AuthCard>;
}
