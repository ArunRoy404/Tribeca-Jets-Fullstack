"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import AuthCard from "@/components/auth/AuthCard";
import AuthCardHeader from "@/components/auth/AuthCardHeader";
import ChangePasswordForm from "@/components/account/ChangePasswordForm";
import { useCurrentUser, useLogout } from "@/hooks/auth";
import { Button } from "@/components/ui/button";

export default function ChangePasswordPage() {
  const router = useRouter();
  const session = useCurrentUser();
  const logout = useLogout();
  useEffect(() => { if (session?.isError) router.replace("/sign-in"); }, [session?.isError, router]);
  return <AuthCard showLogo>
    <AuthCardHeader title="Change your password" description="Your administrator asked you to set a new password" />
    {session?.data && <ChangePasswordForm forced />}
    <Button type="button" variant="outline" disabled={logout?.isPending} onClick={() => logout.mutate()}>Sign out</Button>
  </AuthCard>;
}
