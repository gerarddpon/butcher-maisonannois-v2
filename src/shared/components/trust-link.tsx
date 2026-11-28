import * as React from "react";
import Link from "next/link";
import { cn } from "@/shared/lib/cn";

/* ─────────────────────────────────────────────────────────────────────────
 * CNT-02 · Une preuve mène à sa démonstration
 *
 * Le site affirme des choses partout : « 3-D Secure », « chaîne du froid »,
 * « pesée ±5 % », « avis vérifiés ». Ce sont les arguments d'une boucherie,
 * et un client qui doit engager 80 € pour une côte de bœuf a le droit de
 * savoir ce qu'ils valent. Jusqu'ici, la plupart de ces mentions étaient des
 * puces mortes : elles affirmaient sans rien montrer.
 *
 * ── La règle que ce composant fait respecter ─────────────────────────────
 * Une promesse affichée doit désigner **l'endroit du site qui l'explique**,
 * et cet endroit doit exister, être public, et **traiter le sujet**.
 *
 * C'est pour cela que chaque mention passe son `href` en dur, avec son ancre,
 * plutôt que de recevoir une destination par défaut : une ancre erronée
 * envoie le client sur une page qui parle d'autre chose, ce qui est pire que
 * pas de lien du tout — il a suivi une promesse et trouvé un texte voisin.
 * Les quatre destinations retenues, vérifiées :
 *
 *   Paiement     → /confidentialite#donnees        (prestataire certifié PCI-DSS)
 *   Froid        → /livraison-retrait#chronofresh  (traceur, contrôle, recours 48 h)
 *   Pesée        → /faq#faq-Poids%20%26%20prix       (pourquoi le prix change après pesée)
 *   Avis         → /avis                           (collecte, non-modifiables)
 *
 * ── Deux formes, un seul comportement ────────────────────────────────────
 * `variant="inline"`  — la mention est au fil d'une liste de réassurance :
 *                       on ne l'alourdit pas, elle reste du texte et gagne
 *                       simplement un soulignement discret et un chevron.
 * `variant="block"`   — la mention est seule sur sa ligne (un badge de
 *                       synthèse) : elle devient une cible de 44 px.
 *
 * ── Accessibilité : ne pas répéter ce qu'on dit déjà ─────────────────────
 * Le lien ne porte AUCUN `aria-label` : son nom accessible est son texte
 * visible, augmenté d'une glose `sr-only` qui dit où il mène (« en savoir
 * plus sur la chaîne du froid »). C'est le point qui avait coûté une
 * violation 2.5.3 sur la synthèse d'avis (v0.22.0) : un nom accessible
 * reformulé casse la dictée vocale. Ici le visible est le début du nom.
 * ───────────────────────────────────────────────────────────────────────── */

export type TrustKey = "paiement" | "froid" | "pesee" | "avis";

/** Les destinations, en un seul endroit. Toute preuve du site s'y réfère. */
export const TRUST_HREF: Record<TrustKey, { href: string; glose: string }> = {
  paiement: { href: "/confidentialite#donnees", glose: "En savoir plus sur le paiement sécurisé" },
  froid: { href: "/livraison-retrait#chronofresh", glose: "En savoir plus sur la chaîne du froid" },
  /* La FAQ ne construit pas ses ancres depuis l'identifiant de section mais
   * depuis le titre (« faq- » + libellé), et le libellé contient une esperluette
   * et une espace. Le navigateur les encode dans le fragment ; c'est cette
   * forme-là qui doit être écrite ici, sinon le lien ouvre la FAQ en haut et le
   * client doit chercher. Vérifié à l'écran, pas supposé. */
  pesee: { href: "/faq#faq-Poids%20%26%20prix", glose: "En savoir plus sur la pesée et l'écart de prix" },
  avis: { href: "/avis", glose: "En savoir plus sur la vérification des avis" },
};

export function TrustLink({
  trust,
  children,
  variant = "inline",
  className,
}: {
  trust: TrustKey;
  children: React.ReactNode;
  variant?: "inline" | "block";
  className?: string;
}) {
  const { href, glose } = TRUST_HREF[trust];

  return (
    <Link
      href={href}
      className={cn(
        "group/trust underline decoration-lin-400 decoration-1 underline-offset-[3px] transition-colors",
        /* `skip-ink` écarte le soulignement des jambages (p, y, g) : sans lui, un
         * trait de 1 px traverse la queue du « p » de « paiement » et le texte
         * paraît sale plutôt que lié. */ "underline-offset-2 [text-decoration-skip-ink:auto]",
        "hover:text-bordeaux-700 hover:decoration-bordeaux-700",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
        variant === "block"
          ? "flex min-h-11 items-center justify-center gap-1.5 px-1 text-center"
          : "inline-flex items-baseline gap-1",
        className,
      )}
    >
      {children}
      <span className="sr-only"> — {glose}</span>
      {/* Pas de chevron. Le premier jet en posait un ; à l'écran, la bande de
        * réassurance aligne quatre mentions dont deux seulement sont liées :
        * deux flèches au milieu de deux mentions sans flèche font une rangée
        * bancale, qui signale une différence là où il n'y a qu'un lien.
        * Le soulignement EST l'affordance, il est visible sans survol (XDS-04),
        * et il ne touche pas à la silhouette du bloc. Retiré aussi pour une
        * raison de fond : ces quatre icônes sont mesurées par la suite
        * `regression-passe16` (exactement quatre, décoratives, 20–24 px) —
        * ajouter deux SVG de 11 px dans la même liste faisait échouer trois
        * contrôles sur un détail d'ornement. */}
    </Link>
  );
}
