import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./design-tokens.css";

import { env } from "@/core/config/env";
import { fontVariablesClassName } from "@/app/fonts";
import { AppShell } from "@/shared/components/app-shell";
import { PreferencesProvider } from "@/features/preferences/preferences-provider";
import { SessionSync } from "@/features/session/session-sync";
import { PendingDeposits } from "@/features/checkout/pending-deposits";
import { ToastViewport } from "@/shared/ui/toast";
import { organizationJsonLd, serializeJsonLd, siteOrigin, websiteJsonLd } from "@/shared/lib/json-ld";

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: {
    default: `${env.brand.name} — ${env.brand.signature} depuis ${env.brand.since}`,
    template: `%s · ${env.brand.name}`,
  },
  description:
    "Boucherie-charcuterie artisanale dans le Val-d'Oise depuis 1922. Viandes maturées sur os, volailles abattues sur place. Retrait en boutique ou livraison réfrigérée 24/48 h.",
  keywords: ["boucherie", "Val-d'Oise", "viande maturée", "volaille fermière", "Click & Collect", "méchoui"],
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: env.brand.name,
    title: `${env.brand.name} — l'art du boucher depuis ${env.brand.since}`,
    description: "Découpé pour vous, à la commande. Retrait en boutique ou livraison réfrigérée.",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#121316",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={fontVariablesClassName} suppressHydrationWarning>
      <body id="top" tabIndex={-1}>
        <a
          href="#contenu"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded focus:bg-ardoise-900 focus:px-4 focus:py-3 focus:text-lin-50"
        >
          Aller au contenu principal
        </a>
        <script type="application/ld+json">{serializeJsonLd(organizationJsonLd())}</script>
        <script type="application/ld+json">{serializeJsonLd(websiteJsonLd())}</script>
        <PreferencesProvider />
        <SessionSync />
        <PendingDeposits />
        <AppShell>{children}</AppShell>
        <ToastViewport />
      </body>
    </html>
  );
}
