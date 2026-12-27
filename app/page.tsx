"use client";

import { Dashboard } from "@/app/Dashboard";
import { Landing } from "@/components/landing/Landing";
import { useAccount } from "@/lib/useAccount";

export default function Home() {
  const { info } = useAccount();
  return info.me ? <Dashboard /> : <Landing sampleDeals={info.deals} />;
}
