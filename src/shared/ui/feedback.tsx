import * as React from "react";
import { cn } from "@/shared/lib/cn";
import { formatEuros } from "@/core/utils/format";

/* États partagés : squelettes, vides, en-têtes de section, prix, progression. */

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} aria-hidden="true" />;
}

export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn("space-y-2", className)} aria-hidden="true">
      {Array.from({ length: lines }).map((_, index) => (
        <div key={index} className="skeleton h-3" style={{ width: `${100 - index * 12}%` }} />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
  /**
   * Niveau sémantique du titre de l'état vide.
   *
   * Le composant rendait `<h3>` en dur. Or il est employé sous un `<h1>` sans
   * aucun `<h2>` entre les deux : mesuré sur `/panier`, l'ordre des titres
   * lisait « Votre panier » (h1) puis « Votre panier est vide » (h3), sautant
   * un niveau. Un lecteur d'écran qui navigue de titre en titre annonce alors
   * une sous-section qui n'existe pas, et la structure du document ment.
   *
   * `h2` par défaut : c'est la profondeur à laquelle un état vide arrive le
   * plus souvent (sous le titre de la page, à la place du contenu). Les rares
   * endroits plus profonds passent son propre niveau.
   */
  headingLevel = 2,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  /** `1` est admis pour un état vide qui EST le contenu de la page
   *  (page panier vide, page d'erreur) : sans lui, la page n'a aucun titre
   *  de niveau 1 et un lecteur d'écran ne trouve pas « où suis-je ». */
  headingLevel?: 1 | 2 | 3 | 4;
}) {
  const Heading = `h${headingLevel}` as "h1" | "h2" | "h3" | "h4";
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-lin-400 bg-white/60 px-6 py-14 text-center">
      {icon && <div className="text-laiton-600">{icon}</div>}
      <Heading className="text-h3 text-ardoise-900">{title}</Heading>
      <p className="measure-tight text-small text-ardoise-500">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function SectionHeader({
  overline,
  title,
  description,
  action,
  align = "left",
  tone = "dark",
  size = "default",
  className,
  anchor,
}: {
  overline?: string;
  title: string;
  /* `ReactNode` et non `string` : CNT-02 demande qu'une DESCRIPTION puisse
   * porter sa démonstration (« Avis publiés uniquement après une commande
   * retirée ou livrée » → comment nous vérifions). Une phrase qui affirme
   * une pratique sans pouvoir la démontrer est exactement ce que le lot
   * corrige. */
  description?: React.ReactNode;
  action?: React.ReactNode;
  align?: "left" | "center";
  tone?: "dark" | "light";
  size?: "default" | "compact";
  className?: string;
  /** Identifiant d'ancre : permet d'envoyer un lien vers une section. */
  anchor?: string;
}) {
  /* Deux étages : la ligne titre + action d'abord, le chapeau ensuite.
   *  L'action reste ainsi alignée sur le titre, jamais poussée vers le bas
   *  par la longueur variable de la description. */
  return (
    <div className={cn(align === "center" && "flex flex-col items-center text-center", className)}>
      <div
        className={cn(
          "flex flex-wrap items-end justify-between gap-x-6 gap-y-3",
          align === "center" && "justify-center",
        )}
      >
        <div className={cn("min-w-0", align === "center" && "flex flex-col items-center")}>
          {overline && (
            <p className={cn("overline", tone === "light" ? "text-laiton-300" : "text-bordeaux-700")}>{overline}</p>
          )}
          <h2
            id={anchor}
            className={cn(
              "font-serif scroll-mt-28",
              size === "compact" ? "mt-1 text-h3" : "mt-1.5 text-h3 sm:text-h2",
              tone === "light" ? "text-lin-50" : "text-ardoise-900",
            )}
          >
            {title}
          </h2>
        </div>
        {action && <div className="shrink-0 pb-1">{action}</div>}
      </div>
      {description && (
        <p
          className={cn(
            "measure mt-2.5 text-small leading-relaxed",
            tone === "light" ? "text-lin-200" : "text-ardoise-500",
            align === "center" && "mx-auto",
          )}
        >
          {description}
        </p>
      )}
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <hr className={cn("brass-rule opacity-40", className)} />;
}

/** Prix : montant + unité, chiffres tabulaires, toujours TTC. */
export function PriceTag({
  cents,
  perKgCents,
  suffix,
  size = "md",
  className,
}: {
  cents: number;
  perKgCents?: number;
  suffix?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col", className)}>
      <p
        className={cn(
          "font-serif tabular-nums text-bordeaux-700",
          size === "sm" && "text-base",
          size === "md" && "text-h3",
          size === "lg" && "text-h2",
        )}
      >
        {formatEuros(cents)}
        {suffix && <span className="ml-1 font-sans text-caption font-normal text-ardoise-500">{suffix}</span>}
      </p>
      {perKgCents !== undefined && perKgCents > 0 && (
        <p className="text-caption tnum text-ardoise-500">{formatEuros(perKgCents)}/kg · TTC</p>
      )}
    </div>
  );
}

export function ProgressBar({
  value,
  max,
  label,
  hint,
  tone = "bordeaux",
}: {
  value: number;
  max: number;
  label: string;
  hint?: string;
  tone?: "bordeaux" | "brass" | "success";
}) {
  const percent = Math.min(100, Math.round((value / max) * 100));
  const fill = tone === "brass" ? "bg-[var(--brass-gradient)]" : tone === "success" ? "bg-sauge-600" : "bg-bordeaux-700";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-caption font-semibold text-ardoise-700">{label}</p>
        {hint && <p className="text-caption text-ardoise-500">{hint}</p>}
      </div>
      <div
        className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-lin-200"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div className={cn("h-full rounded-full transition-[width] duration-500 ease-[var(--ease-artisan)]", fill)} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/** Note d'avis : étoiles + nombre, sans jamais afficher que des étoiles seules. */
export function Rating({
  average,
  count,
  className,
  compact = false,
}: {
  average: number;
  count: number;
  className?: string;
  /** Version réduite : pas de « /5 ». Le NOMBRE d'avis, lui, reste affiché
   *  dès qu'il est connu : une note seule ne dit pas sa population, et une
   *  note sans population n'engage personne (PRD-05). */
  compact?: boolean;
}) {
  return (
    /* ── Une note ne se coupe pas en deux ────────────────────────────────
     * Mesuré sur `/boutique/boeuf` : quand la ligne de méta de la carte est
     * étroite, « 4,7 (188) » passait sur deux lignes — la note d'un côté,
     * sa population de l'autre. Or c'est précisément l'unité que la maison
     * s'oblige à rendre (PRD-05) : une note sans sa population n'engage
     * personne.
     *
     * Première tentative : `flex-nowrap` + `shrink-0` sur le texte, pour
     * que « 4,7 » et « (188) » ne se séparent pas. Elle a tenu à 1 280 et à
     * 390 px — et cassé à 320 px en confort 150 %, où `audit-layout` a relevé
     * NEUF débordements de 8 à 31 px sur les fiches produit, tous sur ce
     * `span.shrink-0`. Interdire le repli, c'est déplacer le problème : à
     * cette largeur, la note n'a plus la place de tenir sur une ligne, et
     * refuser de céder ne la fait pas tenir — ça la fait sortir de l'écran.
     *
     * Deuxième tentative : `flex-wrap` + `whitespace-nowrap` sur le texte.
     * Plus de débordement, mais trois notes sur neuf repassaient sur deux
     * lignes — et le coupable n'était pas la note : c'étaient les ÉTOILES.
     * Le `<p>` mesurait 108 px quand son contenu en demandait 113 ; les deux
     * enfants étant en `flex-wrap`, c'est le premier qui cédait.
     *
     * La bonne granularité est le BLOC ENTIER : étoiles + note + population.
     * Ce n'est pas une phrase, c'est un indicateur — il se place ou il ne se
     * place pas, mais il ne s'émiette pas. `inline-flex` le rend insécable
     * sans imposer de largeur, et `max-w-full` garantit qu'il ne déborde
     * jamais de son parent : dans une colonne plus étroite que lui, il
     * s'aligne simplement sur deux positions possibles de la ligne de méta.
     *
     * Le `whitespace-nowrap` sur le texte est retiré à son tour : à 320 px en
     * confort 150 %, « 4,8 (204) » mesurait 113 px dans une colonne de 100 et
     * débordait de 12 px. Une note et sa population peuvent donc se placer
     * sur deux lignes dans ce cas extrême — c'est le compromis honnête.
     *
     * À taille normale (celle de tous les écrans réels), le bloc tient sur une
     * ligne à toutes les largeurs mesurées. À 150 % de zoom sur un écran de
     * 320 px, la priorité n'est plus l'esthétique de la ligne : c'est de
     * rester dans l'écran. Un indicateur qui sort de la page n'est plus un
     * indicateur.
     *
     * Trois tentatives auront été nécessaires, et audit-layout a désigné le
     * coupable à chaque fois. C'est le rôle d'une suite de mesure : répéter ce
     * que l'œil ne peut pas voir. */
    <p className={cn("inline-flex max-w-full items-center gap-1.5 text-caption text-ardoise-400", className)}>
      <span className="flex" aria-hidden="true">
        {Array.from({ length: 5 }).map((_, index) => (
          <svg
            key={index}
            width={compact ? 10 : 12}
            height={compact ? 10 : 12}
            viewBox="0 0 12 12"
            className={index < Math.round(average) ? "text-laiton-500" : "text-lin-300"}
            fill="currentColor"
          >
            <path d="M6 1l1.4 2.9 3.1.4-2.3 2.2.6 3.1L6 8.2 3.2 9.6l.6-3.1L1.5 4.3l3.1-.4L6 1z" />
          </svg>
        ))}
      </span>
      <span className="tabular-nums">
        {`${average.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}${compact ? "" : "/5"}${
          count > 0 ? ` (${count})` : ""
        }`}
      </span>
    </p>
  );
}

