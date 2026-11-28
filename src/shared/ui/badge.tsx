import * as React from "react";
import { cn } from "@/shared/lib/cn";

/* Badges produit & statut. Toujours couleur + libellé (jamais la couleur seule,
 * exigence WCAG 1.4.1). */

export type BadgeTone = "brass" | "bordeaux" | "success" | "warning" | "danger" | "info" | "slate" | "outline";

const tones: Record<BadgeTone, string> = {
  brass: "bg-laiton-100 text-laiton-700 border-transparent",
  bordeaux: "bg-bordeaux-100 text-bordeaux-800 border-transparent",
  success: "bg-sauge-100 text-sauge-700 border-transparent",
  warning: "bg-ocre-100 text-ocre-700 border-transparent",
  danger: "bg-danger-100 text-danger-700 border-transparent",
  info: "bg-info-100 text-info-700 border-transparent",
  slate: "bg-ardoise-900 text-lin-50 border-transparent",
  outline: "bg-transparent text-ardoise-600 border-lin-400",
};

/* ── Deux tailles, et elles sont calculées, pas devinées ──────────────────
 * Le badge n'avait aucune taille : chaque appelant réécrivait la sienne par
 * `className`, et trois d'entre eux descendaient à 11 px (`text-[0.6875rem]`)
 * sur la fiche produit. Le plancher de la maison est 12 px, écrit dans
 * `globals.css` ; il était donc franchi par le composant le plus répandu du
 * catalogue.
 *
 * `md` est le défaut, à `--text-caption` (12,5 px). `sm` existe pour les
 * rangées de pastilles où plusieurs badges cohabitent et où 12,5 px les
 * empêcherait de tenir : il descend à 12 px, jamais en dessous.
 *
 * La prop `size` remplace les surcharges par classe. Une taille qui se
 * contourne à chaque appel n'est pas un contrat, c'est une indication. */
export function Badge({
  children,
  tone = "outline",
  size = "md",
  className,
  icon,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: BadgeTone;
  size?: "sm" | "md";
  icon?: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-pill border font-semibold uppercase leading-none tracking-[0.08em]",
        size === "md" ? "px-2.5 py-1 text-caption" : "px-2 py-0.5 text-[0.75rem]",
        tones[tone],
        className,
      )}
      {...props}
    >
      {icon}
      {children}
    </span>
  );
}

/** Pastille de disponibilité (« Ouvert », « Fermé ») : point + texte. */
export function StatusDot({
  tone,
  children,
  className,
}: {
  tone: BadgeTone;
  children: React.ReactNode;
  className?: string;
}) {
  const dot: Record<BadgeTone, string> = {
    brass: "bg-laiton-600",
    bordeaux: "bg-bordeaux-700",
    success: "bg-sauge-600",
    warning: "bg-ocre-600",
    danger: "bg-danger-600",
    info: "bg-info-600",
    slate: "bg-ardoise-900",
    outline: "bg-ardoise-400",
  };
  return (
    /* La pastille ne se coupe jamais : dans une colonne étroite (pied de page
     * sur tablette, carte de boutique), « Fermé · ouvre demain à 08h » se
     * cassait en deux lignes d'une syllabe. Elle s'autorise donc à occuper
     * l'espace disponible et le texte, lui, passe à la ligne. */
    <span className={cn("inline-flex max-w-full items-center gap-1.5 text-caption font-medium leading-snug text-ardoise-600", className)}>
      <span className={cn("size-2 shrink-0 rounded-full", dot[tone])} aria-hidden="true" />
      <span className="min-w-0 break-words">{children}</span>
    </span>
  );
}
