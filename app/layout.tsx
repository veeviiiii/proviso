import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { ModeBar } from "@/components/ModeBar";
import { Cursor } from "@/app/Cursor";
import { Shell } from "@/app/Shell";
import { Voice } from "@/app/Voice";
import { accountInfo } from "@/lib/account";
import { aiMode } from "@/lib/ai";
import { APP_COLOUR, APP_NAME, TAGLINE } from "@/lib/config";
import { paymentMode } from "@/lib/stripe";
import { AccountProvider } from "@/lib/useAccount";
import "./globals.css";

// Sets the colours before anything is drawn: what was chosen last, or what the device uses.
// Embarko puts its own badge in the bottom left corner, so there our buttons sit just above it.
const THEME = `try{var t=localStorage.getItem("proviso-theme")}catch(e){}document.documentElement.dataset.theme=t||(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");if(/\\.embarko\\.app$/.test(location.hostname))document.documentElement.dataset.badge=""`;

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
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
      </head>
      <body className="min-h-dvh font-sans text-[17px] leading-normal antialiased">
        <div className="engraving" aria-hidden />
        <AccountProvider start={await accountInfo()}>
          <Shell notice={<ModeBar payments={paymentMode()} ai={aiMode()} />}>{children}</Shell>
          <Voice sample={aiMode() === "sample"} />
        </AccountProvider>
        <Cursor />
      </body>
    </html>
  );
}
