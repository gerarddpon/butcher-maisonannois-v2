import type { Metadata, Viewport } from "next";
import "./fonts.css";
import "./globals.css";

import { env } from "@/core/config/env";
import { AppShell } from "@/shared/components/app-shell";
import { PreferencesProvider } from "@/features/preferences/preferences-provider";
import { SessionSync } from "@/features/session/session-sync";
import { PendingDeposits } from "@/features/checkout/pending-deposits";
import { ToastViewport } from "@/shared/ui/toast";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.maison-annois.fr"),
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
  /* ── PAS de `alternates` ici ─────────────────────────────────────────────
   * Le layout racine déclarait `alternates: { canonical: "/" }`. Next hérite
   * de `alternates` : toute page qui ne le redéfinissait pas recevait donc
   * l'adresse de l'ACCUEIL comme canonical.
   *
   * Mesuré sur 20 routes, avant correction : 16 renvoyaient
   * `https://www.maison-annois.fr` alors qu'elles étaient sur /faq, /cgv,
   * /mentions-legales, /recettes, /track… Seules les 5 pages du catalogue
   * (et l'accueil) déclaraient le leur.
   *
   * Un canonical qui pointe ailleurs dit aux moteurs « cette page est un
   * doublon de l'accueil » : c'est une désindexation silencieuse des pages de
   * contenu. Sans déclaration, Next émet l'URL courante — ce qui est le
   * comportement voulu. Les pages qui ont besoin d'une variante la déclarent
   * elles-mêmes (`src/app/page.tsx`, `src/app/boutique/**`). */
};

export const viewport: Viewport = {
  themeColor: "#121316",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  /* ── `suppressHydrationWarning` : POURQUOI ICI ─────────────────────────
   * L'en-tête publie des variables CSS sur `<html>` (`--site-top-h`,
   * `--header-h`, `--category-band-h`) depuis un `useEffect` : il les MESURE,
   * il ne peut donc pas les connaître au rendu serveur. Ces variables sont,
   * de plus, écrites par le script de l'application avant que React n'ait
   * repris la main.
   *
   * La conséquence, mesurée : quand l'hydratation est retardée (interception
   * réseau, longue tâche, machine chargée), `<html>` porte déjà un attribut
   * `style` que le HTML servi n'a pas. React le constate à la reprise du
   * document entier — l'erreur porte sur `args[]=HTML` — et jette le rendu
   * serveur pour tout re-rendre (défaut n° 12 : `#418`).
   *
   * Le remède n'est PAS de masquer une vraie divergence : `<html>` n'a aucun
   * autre attribut dynamique, et le contenu de `style` est écrit par
   * l'application elle-même, jamais par une extension.
   * `suppressHydrationWarning` porte sur l'ÉLÉMENT et ne couvre pas ses
   * descendants : les pages restent vérifiées, et la suite d'accessibilité le
   * prouve (203 scans, axe 0).
   *
   * Mesure : 10 erreurs / 350 chargements sans, voir
   * docs/corrections-ui-ux-2026-11-25.md pour le chiffre après.
   * ──────────────────────────────────────────────────────────────────── */
  return (
    <html lang="fr" suppressHydrationWarning>
      <body id="top" tabIndex={-1}>
        {/* ── Le lien d'évitement ─────────────────────────────────────────
         * Il saute au contenu, mais le focus y RESTE : `tabIndex={-1}` rend
         * `<main>` focalisable par programme, et la tabulation suivante
         * part du premier élément du portail au lieu de repartir de
         * l'en-tête. Sans cela, un utilisateur clavier traverse treize
         * arrêts (bande d'annonce, menu, logo, mode de réception,
         * recherche, trois icônes du rail, bande de rayons) avant d'atteindre
         * le « Menu du compte » — mesuré sur /account/orders à 390 px.
         *
         * `scroll-mt-[var(--site-top-h)]` : sans cette marge, le titre de la
         * page se collait sous l'en-tête collant (mesuré 96 px, donc encore
         * lisible ici, mais un saut vers `#contenu` doit toujours laisser
         * respirer le premier titre). */}
        <a
          href="#contenu"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded focus:bg-ardoise-900 focus:px-4 focus:py-3 focus:text-lin-50"
        >
          Aller au contenu principal
        </a>
        <PreferencesProvider />
        {/* Projette la session serveur dans l'en-tête, le panier et le tunnel.
          * Ne rend rien, ne lit aucun cookie : la vitrine reste statique. */}
        <SessionSync />
        <PendingDeposits />
        <AppShell>{children}</AppShell>
        <ToastViewport />
      </body>
    </html>
  );
}
