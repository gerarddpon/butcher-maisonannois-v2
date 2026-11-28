"use client";

import * as React from "react";
import { cn } from "@/shared/lib/cn";

/* ──────────────────────────────────────────────────────────────────────────
 * RETOUR EN HAUT — global, discret, jamais en travers du chemin
 * ────────────────────────────────────────────────────────────────────────
 * Il apparaît après un défilement franc (600 px : en dessous, on n'a pas
 * encore « perdu » le haut de la page, et le bouton ne serait qu'un meuble),
 * et disparaît au retour en haut. Sur toutes les pages, y compris la fiche
 * produit, les avis, les pages d'authentification et l'espace client.
 *
 * ── CE QU'IL NE FAIT PAS ─────────────────────────────────────────────────
 * Il ne recouvre rien d'utile : sa position tient compte de la barre
 * d'action fixe du téléphone (`--bar-clearance`) et de la barre latérale de
 * l'espace client (décalage à gauche au-delà de 1 024 px). Il passe SOUS les
 * dialogues (`z-index` 30 contre 50 pour la pile d'en-tête et 60+ pour les
 * dialogues) : un bouton flottant n'a jamais à se poser sur une modale.
 *
 * Il ne prend pas le défilement en main : `scrollTo` avec l'option `smooth`
 * est délégué au navigateur, et désactivé sous `prefers-reduced-motion`.
 * Faire défiler 4 000 px en animant soi-même, c'est réimplémenter ce que le
 * navigateur fait mieux et plus sobrement.
 *
 * ── POURQUOI UN <a> ET PAS UN BOUTON ─────────────────────────────────────
 * Il ramène à une ANCRE (le haut de la page) : c'est une navigation. Le
 * `<a href="#top">` fonctionne même si le JavaScript n'arrive jamais, et il
 * annonce sa destination. Le gestionnaire ne fait qu'améliorer le
 * défilement.
 * ──────────────────────────────────────────────────────────────────────── */

const THRESHOLD = 600;

export function BackToTop({ label = "Retour en haut" }: { label?: string }) {
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setVisible(window.scrollY > THRESHOLD);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <a
      href="#top"
      aria-label={label}
      onClick={(event) => {
        /* On laisse le lien faire son travail si le défilement doux est
         * refusé : l'ancre `#top` existe sur `<body>`, et le focus revient
         * en haut pour les lecteurs d'écran. */
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduce) return;
        event.preventDefault();
        window.scrollTo({ top: 0, behavior: "smooth" });
        document.getElementById("top")?.focus?.();
      }}
      data-back-to-top=""
      className={cn(
        /* `bottom` composé : la barre d'action mobile occupe 96 px sur
         * téléphone. Sur grand écran, elle n'existe pas. */
        "fixed right-4 bottom-[calc(var(--bar-clearance)+0.5rem)] z-30",
        "flex size-11 items-center justify-center rounded-full border border-lin-300 bg-white text-ardoise-800 shadow-[var(--shadow-float)]",
        "transition-[opacity,transform,border-color,color] duration-200 hover:border-ardoise-900 hover:text-ardoise-900",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
        "sm:bottom-6 sm:right-6",
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0",
      )}
      tabIndex={visible ? undefined : -1}
      aria-hidden={visible ? undefined : true}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />
      </svg>
    </a>
  );
}
