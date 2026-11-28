import type { Metadata } from "next";
import * as React from "react";
import { ensureSeeded } from "@/portal/data/seed";

export const metadata: Metadata = {
  title: { default: "Suivre une commande", template: "%s — Maison Annois" },
  robots: { index: false, follow: false, nocache: true },
};

export default function TrackLayout({ children }: { children: React.ReactNode }) {
  ensureSeeded();
  return (
    /* `portal-scope` : le parcours invité suit les rôles typographiques du
       portail (P13-F04) sans hériter de ses jetons de couleur. La référence 17
       montre « Suivre une commande » en sans-serif sur le fond de la vitrine —
       c'est exactement ce que cette portée produit. Sans elle, les titres
       invités tombaient en Fraunces et le parcours changeait de voix au
       moment où le client a le plus besoin de repères. */
    <div className="section-y portal-scope">
      <div className="shell-narrow">
        {/* Un seul `<main>` par page : celui de la coque du site. */}
        <div>{children}</div>
      </div>
    </div>
  );
}
