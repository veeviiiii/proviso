"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AccountForm } from "@/components/AccountForm";
import { StepPage } from "@/components/ui";
import { useAccount } from "@/lib/useAccount";

export default function SignInPage() {
  const router = useRouter();
  const { info, act } = useAccount();
  const signedIn = !!info?.me;
  useEffect(() => {
    if (signedIn) router.replace("/");
  }, [signedIn, router]);
  return (
    <StepPage title="Who are you?" lead="The other person sees your name and number, so they know who they’re dealing with. We don’t check the number by SMS." back="/">
      <AccountForm title="Your details" onSend={act} />
    </StepPage>
  );
}
