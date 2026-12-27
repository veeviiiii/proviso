"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { PhoneForm } from "@/components/PhoneForm";
import { Button, StepPage } from "@/components/ui";
import { dealWith } from "@/lib/drafts";
import { useAccount } from "@/lib/useAccount";

export default function WhoPage() {
  const router = useRouter();
  const { info } = useAccount();
  const signedOut = info && !info.me;
  useEffect(() => dealWith.set(""), []);
  useEffect(() => {
    if (signedOut) router.replace("/signin");
  }, [signedOut, router]);

  const go = (phone: string) => {
    dealWith.set(phone);
    router.push("/new/deal");
  };
  return (
    <StepPage title="Who is the deal with?" lead="Step 1 of 3. They’ll see it in Proviso when they sign in with this number." back="/">
      {!!info?.contacts.length && (
        <div className="space-y-2">
          <h2 className="font-medium">People you’ve dealt with</h2>
          <div className="flex flex-wrap gap-2">
            {info.contacts.map((c) => (
              <Button key={c.phone} quiet onClick={() => go(c.phone)}>
                {c.name}
              </Button>
            ))}
          </div>
        </div>
      )}
      <PhoneForm
        label="Their mobile number"
        button="Next"
        onPhone={(phone) => {
          if (phone === info?.me?.phone) throw new Error("That is your own number. Please enter the other person’s.");
          go(phone);
        }}
      />
      <Button quiet onClick={() => go("")}>
        I don’t have their number, they’ll scan a code
      </Button>
    </StepPage>
  );
}
