"use client";

import * as React from "react";
import { cn } from "@/shared/lib/cn";

/* Champs de formulaire accessibles : label toujours visible, aide reliée par
 * aria-describedby, erreur annoncée en role="alert" et bordure de danger.
 * Hauteur minimale 48 px, texte 16 px (pas de zoom iOS). */

type FieldShellProps = {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
  counter?: { current: number; max: number };
};

export function FieldShell({ id, label, hint, error, required, children, className, counter }: FieldShellProps) {
  /* ── `required` EST POSÉ PAR LA COQUILLE, PAS PAR CHAQUE APPELANT ────────
   * La coquille connaît déjà l'obligation : elle s'en sert pour l'astérisque
   * et pour le texte lu « (obligatoire) ». Elle ne la transmettait pourtant
   * pas au contrôle, et les appelants ne la répétaient pas non plus.
   *
   * Mesuré dans l'arbre d'accessibilité, avant correction :
   *   /commande  « Prénom (obligatoire) » · required=false
   *   /devis     « Nom (obligatoire) »    · required=false   (4 champs)
   * Le nom accessible disait donc l'obligation, l'ÉTAT ne la disait pas : un
   * lecteur d'écran qui annonce « requis » d'après l'attribut ne l'annonçait
   * pas, et la validation native ne s'appliquait pas.
   *
   * On l'ajoute ici, à la source, plutôt que dans huit appels : la coquille
   * enveloppe 89 champs, et un composant qui affiche « obligatoire » sans le
   * déclarer restera un piège tant que la règle vivra chez l'appelant.
   *
   * `cloneElement` atteint aussi les contrôles maison (`<Input>`, `<Select>`,
   * `<Textarea>`), qui étalent tous leurs `props` sur l'élément natif — un
   * filtre sur `type === "string"` les aurait manqués. Le cast est typé, pas
   * `any` : on ne fait que garantir la forme de la prop qu'on ajoute. */
  const requiredProp = required ? { required: true } : null;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-small font-semibold text-ardoise-800">
        {label}
        {required && <span className="ml-1 text-bordeaux-700" aria-hidden="true">*</span>}
        {required && <span className="sr-only"> (obligatoire)</span>}
      </label>
      {requiredProp && React.isValidElement(children)
        ? React.cloneElement(children as React.ReactElement<{ required?: boolean }>, requiredProp)
        : children}
      {counter && (
        <div className="flex justify-end">
          <span
            className={cn("text-caption tnum", counter.current > counter.max ? "text-danger-600" : "text-ardoise-400")}
            aria-live="polite"
          >
            {counter.current}/{counter.max}
          </span>
        </div>
      )}
      {/* L'aide d'un champ est lue avant la saisie : elle ne peut pas être le
        * plus petit texte du formulaire (12,5 px), ni un gris à 4,6:1 quand le
        * champ est en erreur juste au-dessus. */}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-small leading-snug text-ardoise-600">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="flex items-start gap-1.5 text-small font-semibold text-danger-700">
          <span aria-hidden="true">⚠</span>
          {error}
        </p>
      )}
    </div>
  );
}

const controlBase =
  "w-full rounded-md border bg-white px-3.5 text-body text-ardoise-900 placeholder:text-ardoise-400 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2";
const controlOk = "border-lin-400 focus-visible:border-ardoise-900 focus-visible:outline-bordeaux-700 hover:border-ardoise-900/30";
const controlError = "border-danger-600 bg-danger-100/40 focus-visible:outline-danger-700";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  /** Texte court à droite, DANS le cadre (« g », « € »). */
  suffix?: string;
  /**
   * Repère **cliquable** à droite, dans le cadre — la visée du champ numéro de
   * commande (capture 17). Distinct de `suffix` : un texte se lit, un repère
   * s'active. Il reçoit donc le focus clavier et un nom accessible.
   *
   * Le champ n'est pas un scanner : le bouton ne prétend pas lire une caméra
   * qui n'existe pas. Il place le curseur et dit ce qu'on attend. Un bouton
   * qui ne ferait rien serait pire que pas de bouton.
   */
  suffixAction?: { label: string; onClick: () => void; icon: React.ReactNode };
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, invalid, suffix, suffixAction, ...props },
  ref,
) {
  return (
    <div className="relative flex items-center">
      <input
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(
          controlBase,
          "h-12",
          invalid ? controlError : controlOk,
          (suffix || suffixAction) && "pr-14",
          suffixAction && "pr-14",
          className,
        )}
        {...props}
      />
      {suffix && !suffixAction && (
        <span className="pointer-events-none absolute right-3 text-small font-medium text-ardoise-500">{suffix}</span>
      )}
      {suffixAction && (
        <button
          type="button"
          onClick={suffixAction.onClick}
          aria-label={suffixAction.label}
          title={suffixAction.label}
          className="absolute right-2 grid h-8 w-8 place-items-center rounded-sm text-ardoise-500 transition-colors hover:text-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-bordeaux-700"
        >
          {suffixAction.icon}
        </button>
      )}
    </div>
  );
});

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(
  function Textarea({ className, invalid, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(controlBase, "min-h-24 py-3", invalid ? controlError : controlOk, className)}
        {...props}
      />
    );
  },
);

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }>(
  function Select({ className, invalid, children, ...props }, ref) {
    return (
      <select
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(controlBase, "h-12 appearance-none bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%2020%2020%22%20fill%3D%22none%22%20stroke%3D%22%234b5058%22%20stroke-width%3D%221.5%22%3E%3Cpath%20d%3D%22M6%208l4%204%204-4%22/%3E%3C/svg%3E')] bg-[length:20px] bg-[right_0.75rem_center] bg-no-repeat pr-10", invalid ? controlError : controlOk, className)}
        {...props}
      >
        {children}
      </select>
    );
  },
);

export function Checkbox({
  id,
  label,
  hint,
  error,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { id: string; label: React.ReactNode; hint?: string; error?: string }) {
  return (
    <div className="flex flex-col gap-1">
      {/* Case de 24 px : la case de 20 px d'origine restait sous le minimum de
        * 24 × 24 du critère 2.5.8, et se cochait mal au pouce. Le libellé est
        * cliquable sur 44 px de haut, ce qui donne la vraie cible. */}
      <div className="flex items-start gap-3">
        <input
          id={id}
          type="checkbox"
          aria-invalid={!!error || undefined}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className="mt-0.5 size-6 shrink-0 cursor-pointer rounded-xs border-lin-400 accent-bordeaux-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          {...props}
        />
        {/* ── Le libellé est du TEXTE, pas une rangée de boîtes ────────────
         * Il était en `flex`. Or un enfant flex ne se comporte plus comme du
         * texte : chaque nœud de texte devient une boîte anonyme et chaque
         * `<Link>` une boîte à part. Sur une phrase qui contient deux liens —
         * « J'accepte les *conditions générales* et la *politique de
         * confidentialité* » — la phrase se coupait donc en cinq colonnes,
         * chacune justifiée sur sa largeur. Mesuré à 390 px : trois mots par
         * ligne, des trous de 40 px entre eux, et le sens à reconstituer.
         *
         * `flex` ne servait qu'à obtenir la hauteur de cible de 44 px. Un
         * `block` avec `min-h-11` et le même rembourrage la donne aussi, et
         * laisse la phrase se composer comme une phrase. Les liens restent
         * cliquables et soulignés au milieu du texte. */}
        <label htmlFor={id} className="block min-h-11 cursor-pointer py-1.5 text-small leading-snug text-ardoise-800">
          {label}
        </label>
      </div>
      {hint && !error && <p id={`${id}-hint`} className="pl-9 text-small text-ardoise-600">{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className="pl-9 text-small font-semibold text-danger-700">⚠ {error}</p>
      )}
    </div>
  );
}

/** Segmented control accessible (radio group), cible 44 px. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
  size = "md",
  stack = false,
}: {
  options: {
    value: T;
    label: string;
    /** Second grain, rendu SOUS le libellé. Sert aux écarts chiffrés
     *  (« −20 % ») : il garde le nom de l'option lisible en entier et
     *  donne aux trois boîtes la même tenue sur deux lignes. */
    detail?: string;
    icon?: React.ReactNode;
    disabled?: boolean;
  }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
  size?: "sm" | "md";
  /** Empile les options sous 640 px : deux libellés longs (« Par convives »,
   *  « Au poids exact ») ne tenaient pas côte à côte dans 358 px et se
   *  cassaient sur deux lignes, doublant la hauteur du groupe. */
  stack?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        /* Groupe de choix : rayon de contrôle (12 px), pas de pilule. Le
         * rayon extérieur dépasse d'un cran celui des segments pour que la
         * forme reste concentrique (12 + 2 px de padding ≈ 14). */
        /* Rayon de contrôle (12-14 px), jamais une pilule. */
        "rounded-[14px] border border-lin-400 bg-white p-0.5",
        stack ? "flex flex-col gap-0.5 sm:inline-flex sm:flex-row sm:gap-0" : "inline-flex w-full",
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              /* `min-w-0` : en `flex-1`, le bouton refuse par défaut de
               * descendre sous son libellé insécable (« Gros appétit +25 % »).
               * Mesuré à 320 px en confort 150 % : 91 px garantis dans une
               * colonne de 212, et 14 px hors page sur chaque fiche produit.
               * Le libellé peut désormais se replier sur deux lignes. */
              /* `flex-1` distribuait la largeur à parts ÉGALES : trois options
               * recevaient 88 px chacune, quand « Petit appétit −20 % » en
               * demande 115 et « Normal » 30. La plus longue se repliait donc
               * sur deux lignes et demie pendant que la plus courte nageait
               * dans le vide.
               *
               * `flex-auto` répartit au prorata du contenu (`flex-grow:1` +
               * `flex-basis:auto`) : chaque libellé obtient ce qu'il lui faut,
               * l'espace restant est partagé, et la rangée garde la largeur du
               * parent. Les options courtes cessent d'être surdimensionnées
               * sans que les longues soient étranglées — c'est la seule
               * répartition qui tienne les deux cas à la fois. */
              "flex min-w-0 flex-auto cursor-pointer items-center justify-center gap-1.5 rounded-control text-center font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-bordeaux-700",
              /* Les libellés d'option sont volontairement un cran sous le
               * corps de texte : « Par convives », « Au poids exact » sont
               * des choix, pas des titres. La cible reste à 44 px. */
              /* Les libellés d'option passent un cran sous la légende, mais
               * PAS sous le plancher de la maison. L'ancien réglage forçait
               * 11 px quel que soit `size` — le ternaire ne distinguait plus
               * que le padding, si bien que le paramètre mentait sur son effet.
               *
               * 12,5 px (`md`) et 12 px (`sm`) préservent la hiérarchie
               * « Appétit » (légende) > « Normal » (option) tout en restant
               * lisibles au confort 150 %, où 11 px devenaient franchement
               * pénibles. La cible tactile reste à 44 px : c'est elle qui
               * porte le confort de frappe, pas le corps du texte. */
              size === "md" ? "min-h-11 px-3 text-caption" : "min-h-11 px-2.5 text-[0.75rem]",
              active ? "bg-ardoise-900 text-lin-50" : "text-ardoise-600 hover:bg-lin-100 hover:text-ardoise-900",
              option.disabled && "cursor-not-allowed opacity-40",
            )}
          >
            {option.icon}
            {/* Une option segmentée a TOUJOURS deux lignes de tenue : le nom,
             * puis son détail. Sans cela, « Petit appétit −20 % » se repliait
             * sur deux lignes quand « Normal » n'en prenait qu'une, et les
             * trois boîtes d'une même rangée se désalignaient verticalement
             * — défaut visible sur chaque fiche produit au poids.
             *
             * `whitespace-nowrap` n'est PAS posé : un libellé long doit
             * pouvoir se replier sur téléphone. C'est la présence constante
             * du second grain qui tient l'alignement, pas une interdiction de
             * replier. */}
            <span className="flex min-w-0 flex-col items-center leading-tight">
              <span>{option.label}</span>
              {option.detail && option.detail !== "·" && (
                /* PAS d'`opacity` ici. La première version posait `opacity-70`
                 * pour distinguer le détail du libellé : axe-core a relevé
                 * `color-contrast` (sérieux) sur les deux largeurs, sur le
                 * sélecteur d'appétit de `/boutique/agneau/gigot-agneau-limousin`.
                 * Sur un texte de 12 px déjà au plancher, 70 % d'opacité fait
                 * tomber le contraste sous 4,5:1.
                 *
                 * La distinction se fait donc par la GRAISSE et la taille
                 * (normal contre semibold), pas par la transparence : elle
                 * reste visible sans dégrader la lisibilité. Un détail qu'on
                 * ne peut plus lire n'est plus un détail, c'est un défaut. */
                <span className="text-[0.75rem] font-normal tabular-nums">{option.detail}</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * ACCORDÉON — UN SEUL COMPORTEMENT POUR TOUS LES `<details>` DU SITE.
 *
 * Constat de la recette (point 1.6) : les accordéons ne se ressemblaient pas.
 * Le lexique de la fiche produit avait un chevron et un fond au survol, la FAQ
 * un « + » qui pivote, et l'encart du paiement d'avance **aucun repère** — une
 * ligne de texte qui, au clic, dépliait une explication sans prévenir. Un
 * composant ne se reconnaissait donc pas comme dépliable d'une page à l'autre.
 *
 * Décision : une enveloppe `Accordion` (et son `AccordionTrigger`) qui garantit
 * les quatre signaux, quel que soit l'habillage demandé par l'appelant :
 *
 *   ① un chevron permanent, qui pivote à l'ouverture (propriété `rotate`, seule
 *      façon fiable de lire l'état en Tailwind 4) ;
 *   ② un curseur `pointer` sur toute la ligne de titre ;
 *   ③ un fond qui répond au survol — franc mais discret (`lin-50` → `lin-100`) ;
 *   ④ un anneau de focus clavier, et la sémantique native de `<details>`
 *      (`summary` → `aria-expanded` implicite, ouverture au clavier).
 *
 * L'habillage reste à l'appelant : la FAQ garde sa ligne de filets, le lexique
 * son fond blanc, l'encart de paiement sa taille de légende. Seuls les signaux
 * d'interaction sont mutualisés — c'est ce qui manquait.
 * ──────────────────────────────────────────────────────────────────────── */

export function AccordionChevron({ className }: { className?: string }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      /* `group-open:` cible le `<details>` parent : le chevron dit l'état
       * sans JavaScript, et reste juste même sans hydratation. */
      className={cn("shrink-0 transition-transform duration-200 group-open:rotate-180", className)}
    >
      <path d="m4 6 4 4 4-4" />
    </svg>
  );
}

export function Accordion({
  children,
  className,
  ...rest
}: React.DetailsHTMLAttributes<HTMLDetailsElement>) {
  return (
    <details className={cn("group", className)} {...rest}>
      {children}
    </details>
  );
}

export function AccordionTrigger({
  children,
  className,
  /** `plain` : ligne nue (FAQ, lexique) — le survol pose un fond.
   *  `inline` : déclencheur « lien » dans un paragraphe (paiement d'avance) —
   *  le chevron suffit, le fond resterait incongru. */
  variant = "plain",
  ...rest
}: React.HTMLAttributes<HTMLElement> & { variant?: "plain" | "inline" }) {
  return (
    <summary
      className={cn(
        "flex cursor-pointer list-none items-center justify-between gap-3 transition-colors [&::-webkit-details-marker]:hidden",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
        variant === "plain"
          ? "min-h-12 rounded-control px-2 py-3 hover:bg-lin-100"
          : "inline-flex gap-1.5 rounded-[4px] hover:text-bordeaux-700 hover:underline hover:underline-offset-4",
        className,
      )}
      {...rest}
    >
      <span className="min-w-0">{children}</span>
      <AccordionChevron className={variant === "inline" ? "ml-0.5" : undefined} />
    </summary>
  );
}
