"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";

/* ══════════════════════════════════════════════════════════════════════════
 * LES PIÈCES QUE LA RÉFÉRENCE EST FAITE DE
 * ════════════════════════════════════════════════════════════════════════
 * L'audit a compté, sur les dix-neuf routes du secteur : dix-huit ne
 * rendaient aucune image produit, aucune table, aucun onglet. Les pages
 * n'étaient pas mal agencées — elles étaient MAIGRES. Recolorer une page
 * maigre la laisse maigre.
 *
 * Ce fichier apporte les cinq pièces qui manquaient, et rien d'autre :
 *
 *   · `ProductRow`   — la ligne ancrée sur une PHOTO (commandes, avis,
 *                      cagnotte, favoris, atelier) ;
 *   · `Tabs`         — la navigation à deux ou trois vues d'un même écran ;
 *   · `Stars`        — la note, en lecture et en saisie ;
 *   · `StatCard`     — le grand chiffre avec son icône et sa légende ;
 *   · `StatusTable`  — la liste dense à pastilles de statut.
 *
 * Chaque pièce est adossée à ce que le service expose déjà. Aucune vue ne
 * recalcule une donnée d'affaires : elle reçoit, elle affiche.
 * ──────────────────────────────────────────────────────────────────────── */

/* ── LA PHOTO ─────────────────────────────────────────────────────────────
 * Le service garantit désormais une image pour chaque ligne (voir
 * `portal/services/orders.ts` : `lineImage`). Quand elle manque — une carte
 * cadeau, un article libre — on rend un médaillon typographique plutôt
 * qu'un carré gris : un trou dit « bug », une initialle dit « ce produit
 * n'a pas de photo, et c'est sans importance ».
 */
export function ProductThumb({
  src,
  alt,
  size = 64,
  fallback,
  className,
}: {
  src?: string | null;
  alt: string;
  size?: number;
  fallback?: string;
  className?: string;
}) {
  const letter = (fallback ?? alt ?? "?").trim().charAt(0).toUpperCase();
  return (
    <span
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-md border border-lin-200 bg-[var(--color-zone-100)] ${className ?? ""}`}
      style={{ width: size, height: size }}
    >
      {src ? (
        <Image
          src={src}
          alt=""
          width={size}
          height={size}
          className="size-full object-cover"
          sizes={`${size}px`}
        />
      ) : (
        <span aria-hidden="true" className="font-sans text-[1.25rem] leading-none text-ardoise-700">
          {letter}
        </span>
      )}
    </span>
  );
}

/* ── LA LIGNE DE PRODUIT ──────────────────────────────────────────────────
 * La brique de base de la référence : elle apparaît dans les avis, dans le
 * détail de commande, dans les favoris, dans l'atelier, dans la cagnotte.
 * Sa forme est toujours la même — photo à gauche, identité au centre, méta
 * et action à droite — pour que l'œil réapprenne UNE fois.
 */
export function ProductRow({
  image,
  title,
  reference,
  meta,
  note,
  aside,
  action,
  href,
  className,
}: {
  image?: string | null;
  title: React.ReactNode;
  /** Numéro de commande, lot, date — la ligne d'identification. */
  reference?: React.ReactNode;
  /** Précisions : poids, origine, DLC, motif. */
  meta?: React.ReactNode;
  /** Note en étoiles, si la ligne en porte une. */
  note?: React.ReactNode;
  /** Colonne de droite : prix, statut, compteur. */
  aside?: React.ReactNode;
  /** Action sous la ligne (« Évaluer ce produit », « Voir le détail »). */
  action?: React.ReactNode;
  href?: string;
  className?: string;
}) {
  const body = (
    <div className={`flex items-start gap-3 sm:gap-4 ${className ?? ""}`}>
      <ProductThumb src={image} alt={typeof title === "string" ? title : "Produit"} size={64} fallback={typeof title === "string" ? title : undefined} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="min-w-0 font-semibold leading-snug text-ardoise-900">{title}</p>
          {aside ? <div className="shrink-0 text-small tabular-nums text-ardoise-800">{aside}</div> : null}
        </div>
        {reference ? <p className="mt-0.5 text-small leading-snug text-ardoise-700">{reference}</p> : null}
        {meta ? <div className="mt-1 text-small leading-snug text-ardoise-600">{meta}</div> : null}
        {note ? <div className="mt-1.5">{note}</div> : null}
        {action ? <div className="mt-2.5">{action}</div> : null}
      </div>
    </div>
  );
  return href ? (
    <Link
      href={href}
      className="block rounded-md p-1 -m-1 transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
    >
      {body}
    </Link>
  ) : (
    body
  );
}

/* ── LES ONGLETS ──────────────────────────────────────────────────────────
 * Deux vues d'un même écran, jamais deux pages. La référence s'en sert pour
 * « À évaluer / Avis publiés » et « En cours / Terminées ».
 *
 * Un `<button role="tab">` avec `aria-selected`, pas un lien : changer
 * d'onglet ne change pas d'URL et ne recharge rien. Le clavier suit le
 * motif ARIA — flèches gauche/droite, Début/Fin.
 */
export function Tabs({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { id: string; label: string; count?: number }[];
  value: string;
  onChange: (id: string) => void;
  label: string;
}) {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    const last = tabs.length - 1;
    let next: number | null = null;
    if (e.key === "ArrowRight") next = index === last ? 0 : index + 1;
    if (e.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = last;
    if (next === null) return;
    e.preventDefault();
    onChange(tabs[next].id);
    refs.current[next]?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-lin-300">
      {tabs.map((tab, i) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`panel-${tab.id}`}
            id={`tab-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={`-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 px-0.5 pb-2 pt-1 text-small font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700 ${
              selected
                ? "border-bordeaux-700 text-ardoise-900"
                : "border-transparent text-ardoise-600 hover:text-ardoise-900"
            }`}
          >
            {tab.label}
            {typeof tab.count === "number" ? (
              <span
                className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-caption tabular-nums ${
                  selected ? "bg-bordeaux-700 text-lin-50" : "bg-[var(--color-zone-100)] text-ardoise-800"
                }`}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/* ── LA NOTE ──────────────────────────────────────────────────────────────
 * Deux usages, un seul contrôle. En lecture, cinq étoiles pleines ou vides
 * et le nombre annoncé en `aria-label` — pas cinq images muettes. En
 * saisie, de vrais boutons radio, ce qui donne le clavier et la lecture
 * d'écran gratuitement et sans script.
 */
export function Stars({
  value,
  max = 5,
  onChange,
  label = "Note",
  size = 18,
  name,
  formId,
}: {
  value: number;
  max?: number;
  /** Fourni → mode saisie. Absent → lecture seule. */
  onChange?: (note: number) => void;
  label?: string;
  size?: number;
  /**
   * L'`id` du formulaire auquel rattacher les boutons radio.
   *
   * Indispensable ici : la note est affichée DANS la carte produit, au-dessus
   * du `<form>`, parce que c'est là qu'on la lit. Sans `form="…"`, un bouton
   * radio hors du formulaire ne part pas avec lui — le service recevait un
   * avis sans note et le refusait. L'attribut `form` est prévu exactement
   * pour ce cas : le contrôle reste où le design le veut, et se comporte
   * comme s'il était dans le formulaire.
   */
  formId?: string;
  /**
   * Le nom du champ envoyé avec le formulaire. Il n'existait pas, et c'est un
   * vrai défaut : les boutons radio s'appelaient tous « Note » et un champ
   * caché du même nom vivait dans le formulaire, si bien que le navigateur
   * envoyait la valeur du champ caché — c'est-à-dire zéro — malgré une note
   * choisie. Le service refusait alors un avis que le client venait d'écrire.
   * Trouvé par la suite e2e, pas à l'œil.
   */
  name?: string;
}) {
  const [hover, setHover] = React.useState<number | null>(null);
  const shown = hover ?? value;

  if (!onChange) {
    return (
      <span className="inline-flex items-center gap-0.5" aria-label={`${value} sur ${max}`} role="img">
        {Array.from({ length: max }, (_, i) => (
          <Star key={i} filled={i < value} size={size} />
        ))}
      </span>
    );
  }

  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label={label}>
      {Array.from({ length: max }, (_, i) => {
        const n = i + 1;
        return (
          <label
            key={n}
            className="cursor-pointer rounded p-0.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-bordeaux-700"
            onMouseEnter={() => setHover(n)}
            onMouseLeave={() => setHover(null)}
          >
            <input
              type="radio"
              name={name ?? label}
              value={n}
              form={formId}
              checked={value === n}
              onChange={() => onChange(n)}
              className="sr-only"
              aria-label={`${n} sur ${max}`}
            />
            <Star filled={n <= shown} size={size + 6} />
          </label>
        );
      })}
      <span className="ml-1 text-small text-ardoise-700">{value > 0 ? `${value}/${max}` : "Cliquez pour noter"}</span>
    </div>
  );
}

function Star({ filled, size }: { filled: boolean; size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={filled ? "text-laiton-600" : "text-lin-400"}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinejoin="round"
    >
      <path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.9-5.3-2.9-5.3 2.9 1.1-5.9L3.5 9.7l5.9-.8z" />
    </svg>
  );
}

/* ── LE GRAND CHIFFRE ─────────────────────────────────────────────────────
 * La référence en pose quatre en haut de « Mes réclamations » et quatre sur
 * la vue d'ensemble. Le chiffre est en sérif tabulaire, l'icône en tête, la
 * légende en dessous : trois rangs de lecture, un seul objet.
 */
export function StatCard({
  icon,
  label,
  value,
  unit,
  footnote,
  tone = "plain",
  action,
}: {
  icon?: React.ReactNode;
  label: string;
  value: React.ReactNode;
  unit?: string;
  footnote?: React.ReactNode;
  tone?: "plain" | "key" | "alert";
  action?: React.ReactNode;
}) {
  const toneClass =
    tone === "key"
      ? "portal-zone-key"
      : tone === "alert"
        ? "border-ardoise-900 bg-[var(--color-zone-100)]"
        : "border-lin-200 bg-white";
  return (
    <div className={`flex flex-col rounded-lg border p-4 sm:p-5 ${toneClass}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-small font-semibold uppercase tracking-[0.08em] text-ardoise-700">{label}</p>
        {icon ? (
          <span aria-hidden="true" className="shrink-0 text-ardoise-700">
            {icon}
          </span>
        ) : null}
      </div>
      <p data-typography-role="metric" className="mt-2 font-sans text-[clamp(1.75rem,1.4rem+1.4vw,2.25rem)] leading-none tabular-nums text-ardoise-900">
        {value}
        {unit ? <span className="ml-1 text-[0.5em] text-ardoise-700">{unit}</span> : null}
      </p>
      {footnote ? <p className="mt-2 text-small leading-snug text-ardoise-700">{footnote}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

/* ── LA TABLE DE STATUT ───────────────────────────────────────────────────
 * La référence y range ses réclamations : n°, commande, produit, motif,
 * date, statut. Sur téléphone, une table ne se lit pas — elle se replie en
 * fiches. Le même balisage, deux présentations : `<table>` au-delà de `sm`,
 * liste de fiches en dessous. On ne supprime pas les colonnes, on les
 * empile.
 */
export function StatusTable({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: { key: string; label: string; numeric?: boolean }[];
  rows: {
    id: string;
    cells: Record<string, React.ReactNode>;
    /** La cellule qui porte le statut — mise en avant sur téléphone. */
    statusKey?: string;
  }[];
}) {
  return (
    <div>
      <table className="hidden w-full border-collapse text-small sm:table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-lin-300 text-left">
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={`pb-2 pr-3 font-semibold text-ardoise-700 ${c.numeric ? "text-right" : ""}`}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-lin-200 last:border-0">
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={`py-2.5 pr-3 align-top text-ardoise-800 ${c.numeric ? "text-right tabular-nums" : ""}`}
                >
                  {row.cells[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="space-y-3 sm:hidden">
        {rows.map((row) => (
          <li key={row.id} className="rounded-md border border-lin-200 p-3">
            <dl className="space-y-1">
              {columns.map((c) => (
                <div key={c.key} className="flex items-baseline justify-between gap-3">
                  <dt className="text-caption uppercase tracking-[0.06em] text-ardoise-600">{c.label}</dt>
                  <dd className="min-w-0 text-right text-small text-ardoise-900">{row.cells[c.key]}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}


