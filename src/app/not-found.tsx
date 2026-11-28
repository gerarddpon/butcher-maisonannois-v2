import type { Metadata } from "next";
import { NotFoundContent } from "@/features/account/not-found-content";

export const metadata: Metadata = { title: "Page introuvable" };

export default function NotFound() {
  return (
    <NotFoundContent
      suggestions={[
        { label: "Le comptoir", href: "/boutique", description: "Bœuf, veau, agneau, canard, volaille, charcuterie, méchoui." },
        { label: "Méchoui & Réceptions", href: "/boutique/mechoui", description: "Agneau entier, demi ou quart, préparé 72 h à l'avance." },
        { label: "Nos boutiques", href: "/boutiques", description: "Sannois, Franconville, Ermont — horaires et accès." },
        { label: "Questions fréquentes", href: "/faq", description: "Pesée, arrhes, annulation, créneaux." },
      ]}
    />
  );
}
