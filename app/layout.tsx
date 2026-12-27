import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ModeBar } from "@/components/ModeBar";
import { Voice } from "@/app/Voice";
import { aiMode } from "@/lib/ai";
import { APP_COLOUR, APP_NAME, TAGLINE } from "@/lib/config";
import { paymentMode } from "@/lib/stripe";
import "./globals.css";

export const metadata: Metadata = { 
  title: `${APP_NAME}: ${TAGLINE}`,
  description: TAGLINE,
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "black" },
  other: { "apple-mobile-web-app-capable": "yes" }, // older iPhones only know this name
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: APP_COLOUR };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection(); // keys are read when the app runs, not when it is built
  return (
    <html lang="en">
      <body className="min-h-dvh font-sans text-base antialiased">
        <ModeBar payments={paymentMode()} ai={aiMode()} />
        <header className="mx-auto flex max-w-3xl flex-wrap items-baseline gap-x-3 px-4 pt-4">
          <Link href="/" className="inline-flex min-h-11 items-center text-xl font-semibold">
            {APP_NAME}
          </Link>
          <span className="text-muted">{TAGLINE}</span>
        </header>
        <main className="mx-auto max-w-3xl px-4 pt-4 pb-40">{children}</main>
        <Voice sample={aiMode() === "sample"} />
      </body>
    </html>
  );
}
