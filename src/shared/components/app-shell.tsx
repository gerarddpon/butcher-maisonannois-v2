import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";
import { BackToTop } from "./back-to-top";
import { MobileActionBar } from "@/features/layout/mobile-action-bar";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col has-[.portal,.portal-auth]:bg-[var(--portal-cream)]">
      <SiteHeader />
      <main
        id="contenu"
        /* `tabIndex={-1}` : le lien d'évitement doit **déposer** le focus ici,
         * et non seulement y faire défiler. `outline-none` évite l'anneau de
         * focus autour de tout `<main>` — un cadre de 900 px sur 40 000 ne
         * dit rien à personne ; le focus est repris par le premier élément
         * interactif rencontré ensuite. */
        tabIndex={-1}
        className="flex-1 outline-none pb-[var(--bar-clearance)] lg:pb-0 scroll-mt-[var(--site-top-h)]"
      >
        {children}
      </main>
      <SiteFooter />
      {/* Deux gestes permanents sur téléphone : appeler, panier nommé. */}
      <MobileActionBar />
      {/* Retour en haut : monté une fois, dans la coque, donc présent sur
        * TOUTES les pages — accueil, boutique, fiche, avis, pages légales,
        * authentification, espace client. Le monter page par page garantit
        * qu'on l'oubliera sur la suivante. */}
      <BackToTop />
    </div>
  );
}
