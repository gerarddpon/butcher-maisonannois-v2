/**
 * UI-01…UI-06 · Pièces d'interface du portail.
 * ────────────────────────────────────────────────────────────────────────────
 * Le portail réutilise le système de la maison (`shell`, `zone-key`,
 * `card-surface`, `overline`) au lieu d'inventer une seconde grammaire visuelle :
 * un client ne doit pas se demander s'il a changé de site en ouvrant son compte.
 *
 * Trois règles d'écriture tiennent dans ce fichier :
 *
 *   1. **Une information légale ne se cache pas** dans une infobulle : elle est
 *      dans le flux, en petit, avec sa référence (`LegalNote`).
 *   2. **Une échéance est une date, pas un sentiment** : `Deadline` affiche la
 *      date, le temps restant et ce qui se passe ensuite.
 *   3. **Une action indisponible dit pourquoi** : `ActionNote` affiche la raison
 *      et l'étape suivante fournies par le service d'habilitation — jamais un
 *      bouton grisé muet (WCAG 3.3.1, spec F-02).
 */

import * as React from "react";
import Link from "next/link";
import { Badge, type BadgeTone } from "@/shared/ui/badge";
import { IconAlert, IconArrow, IconCheck, IconClock, IconInfo, IconLock } from "@/shared/ui/icons";
import { formatEuros } from "@/core/utils/format";

export const cx = (...values: (string | false | null | undefined)[]): string => values.filter(Boolean).join(" ");

/* ── Structure de page ───────────────────────────────────────────────────── */

/* ── Découper un chapô en « ce qu'il faut savoir » / « le reste » ──────────
 * Les chapôs du portail sont écrits comme des paragraphes justifiés : la
 * première phrase dit ce que la page permet, les suivantes expliquent la
 * règle. On sépare à la **première fin de phrase** (point, point
 * d'interrogation ou d'exclamation suivi d'une espace), jamais au milieu.
 *
 * Le découpage est volontairement conservateur : s'il ne trouve pas de fin de
 * phrase dans la première moitié du texte, il ne coupe pas du tout (le chapô
 * reste entier). Mieux vaut un chapô long qu'une phrase amputée à contresens —
 * et cela vaut aussi pour le texte porté par des nœuds React plutôt que par
 * une simple chaîne : dans ce cas, on garde tout. */
function leadToText(lead: React.ReactNode): string | null {
  if (typeof lead === "string") return lead;
  if (typeof lead === "number") return String(lead);
  if (Array.isArray(lead) && lead.every((n) => typeof n === "string")) return lead.join("");
  /* Le cas réel des pages du portail : `lead={<> texte…</>}`. Le fragment
   * porte une seule chaîne dans `props.children` ; sans ce déroulé, aucun
   * chapô n'était reconnu et le dépli ne s'affichait nulle part — mesuré :
   * « En savoir plus » absent sur les quatre pages les plus longues. */
  if (React.isValidElement(lead)) {
    const children = (lead.props as { children?: React.ReactNode }).children;
    if (typeof children === "string") return children;
    if (Array.isArray(children) && children.every((n) => typeof n === "string")) return children.join("");
  }
  return null;
}

function splitLead(lead: React.ReactNode): { first: React.ReactNode; rest: React.ReactNode | null } {
  const text = leadToText(lead);
  if (!text) return { first: lead, rest: null };
  const cut = text.search(/[.!?]\s+[{A-ZÀ-Ý«"]/);
  if (cut === -1) return { first: lead, rest: null };
  const first = text.slice(0, cut + 1).trim();
  const rest = text.slice(cut + 1).trim();
  /* On ne coupe que si les deux parties ont de la substance : une phrase de
   * moins de 80 caractères ne dit pas assez pour se lire seule, et un reste de
   * moins de 40 caractères n'a pas besoin d'un dépli. Le seuil en pourcentage
   * a été essayé d'abord (62 %) et rejetait justement les chapôs à couper :
   * sur `/account/business`, la première phrase fait 71 % du texte. */
  if (first.length < 80 || rest.length < 40) return { first: lead, rest: null };
  return { first, rest };
}

const leadFirstSentence = (lead: React.ReactNode) => splitLead(lead).first;
const leadRest = (lead: React.ReactNode) => splitLead(lead).rest;

export function PortalPage({
  eyebrow,
  title,
  lead,
  actions,
  back,
  titleAddon,
  children,
}: {
  eyebrow?: string;
  title: string;
  /**
   * La pastille posée À CÔTÉ du titre, sur la même ligne de base.
   *
   * Écart B1 : le titre du détail de commande était l'ÉTAT (« Confirmée »),
   * et le numéro de commande n'existait plus qu'en sur-titre de 12,5 px. Deux
   * onglets ouverts sur deux commandes portaient donc le même titre. La
   * référence fait l'inverse — « Commande CMD-2483 » en H1, l'état en pastille
   * à côté — et c'est la seule composition qui tienne : le repère est stable,
   * l'état bouge, donc l'état est l'accessoire.
   *
   * Ce n'est pas `actions` : les actions sont des boutons, alignés à droite et
   * séparés. L'addon appartient au titre, il se lit avec lui.
   */
  titleAddon?: React.ReactNode;
  lead?: React.ReactNode;
  actions?: React.ReactNode;
  /**
   * Le retour, au-dessus du titre.
   *
   * Il n'existe pas pour faire joli : sur un écran de détail atteint depuis
   * une liste (un dossier de réclamation, une commande), le rail ne dit pas
   * d'où l'on vient, et le bouton « précédent » du navigateur n'est pas un
   * plan. Les captures 7, 7.2 et 7.3 mettent toutes un retour en haut à
   * gauche, avec le nom de l'écran quitté (« Retour aux réclamations »), pas
   * un « Retour » sec.
   */
  back?: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-5 sm:space-y-6">
      {back ? (
        <Link
          href={back.href}
          className="inline-flex min-h-11 items-center gap-1.5 text-small font-medium text-ardoise-700 hover:text-bordeaux-700 hover:underline hover:decoration-laiton-500 hover:underline-offset-4"
        >
          <span aria-hidden="true">←</span> {back.label}
        </Link>
      ) : null}
      <header className="space-y-2">
        {eyebrow ? <p className="overline">{eyebrow}</p> : null}
        <div className="flex flex-wrap items-end justify-between gap-4">
          {/* Partie 4.5 — le titre de page de l'espace client suit une échelle
           *  propre, plus basse que celle de la vitrine, jusqu'à 1 536 px.
           *
           *  Mesuré à 1 280 × 800 (13 pouces, l'écran le plus courant ici) :
           *  `--text-h1` y vaut 46 px pour une interligne de 57,5 px, dans une
           *  colonne utile de ~700 px à côté d'une barre latérale de 248 px.
           *  Un titre de 46 px pour « Vos commandes » n'ajoute pas de
           *  hiérarchie — le titre est déjà seul sur sa ligne — il retire de la
           *  hauteur, et sur cet écran la première carte de contenu
           *  commençait à 470 px (692 px sur la page commandes, sous le pli).
           *
           *  Le titre est donc à 2.375 rem (38 px) de 1 024 à 1 535 px, et
           *  reprend `text-h1` au-delà : sur un 24 pouces, la page respire à
           *  nouveau et le titre retrouve l'échelle de la vitrine. Aucun jeton
           *  nouveau : deux valeurs de la même échelle, choisies par palier. */}
          {/* ── Le titre est un REPÈRE, pas une annonce ─────────────────────
           * Il valait 38 px jusqu'à 1 536 px, puis reprenait `text-h1`, soit
           * 46 px sur un 24 pouces. Dans la colonne de travail, à côté d'un
           * rail de 264 px, c'est une annonce de magazine pour un écran où
           * l'on vient récupérer une commande.
           *
           * 28 → 34 px : il reste le plus gros texte de la page, il nomme,
           * et il rend 40 à 90 px de contenu utile sur les pages longues.
           * Même famille, même couleur, même graisse — seule l'échelle
           * change, et elle ne dépend plus du palier d'écran. */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="text-[clamp(1.75rem,1.4rem+1vw,2.125rem)] leading-[1.12] tracking-[-0.02em] text-ardoise-900">{title}</h1>
            {titleAddon ? <div className="shrink-0">{titleAddon}</div> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
        {lead ? (
          /* ── Le chapô, en une phrase ; le reste, sur demande ──────────────
           * Mesure du 31/10/2026 sur les dix-huit pages du compte : le chapô
           * occupait de 111 à 343 caractères avant le premier élément utile.
           * Sur `/account/business`, le premier formulaire commençait à
           * 704 px d'un écran de 844 — le client lisait trois paragraphes
           * avant de pouvoir agir, sur une page où il venait remplir un
           * formulaire.
           *
           * Chaque chapô porte deux choses : **ce que le client peut faire**
           * (première phrase, gardée) et **pourquoi c'est ainsi** (le reste,
           * replié). On ne coupe rien : on rend le second lisible à qui le
           * demande, au lieu de l'imposer à tous. Une page de compte n'est pas
           * un article.
           *
           * Le dépli est un `<details>` natif : il fonctionne sans
           * JavaScript, s'ouvre au clavier, et son résumé est une cible de
           * 44 px — aucun composant à maintenir. */
          <div className="measure space-y-1.5">
            <div className="text-body leading-relaxed text-ardoise-700">{leadFirstSentence(lead)}</div>
            {leadRest(lead) ? (
              <details className="group">
                <summary className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-small font-medium text-ardoise-600 underline decoration-lin-400 underline-offset-4 transition-colors hover:text-bordeaux-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700">
                  <span className="group-open:hidden">En savoir plus</span>
                  <span className="hidden group-open:inline">Réduire</span>
                </summary>
                <div className="mt-1.5 text-small leading-relaxed text-ardoise-600">{leadRest(lead)}</div>
              </details>
            ) : null}
          </div>
        ) : null}
      </header>
      {children}
    </div>
  );
}

export function Block({
  title,
  description,
  action,
  tone,
  equalHeight = false,
  children,
  id,
}: {
  /* `title` accepte un nœud : un titre de bloc porte parfois un lien (une
   * référence de dossier qui mène à son écran). Le rôle typographique est
   * porté par l'élément h2 et son jeton portail; un lien hérite ainsi de la
   * famille et de la graisse sans répétition dans chaque appelant. */
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  tone?: "key" | "plain";
  /** Réservé aux rangées en grille multi-colonnes où deux blocs doivent partager
   *  la même hauteur. Laisser à `false` dans les piles verticales (`space-y-*`)
   *  afin qu'un `height: 100%` ne fasse pas déborder chaque bloc par-dessus le
   *  pied de page. */
  equalHeight?: boolean;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    /* ── Une carte a un BORD et une ombre légère ───────────────────────────
     * Le fond blanc reste (palette du portail) ; c'est le BORD et l'ombre
     * courte qui font exister la carte sur le crème du portail. */
    <section
      id={id}
      className={cx(
        "min-w-0 rounded-lg border shadow-[var(--shadow-card)]",
        equalHeight && "flex h-full flex-col",
        tone === "key" ? "portal-zone-key" : "border-lin-200 bg-white",
        "p-4 sm:p-5",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 space-y-1">
          <h2 className="text-[1.0625rem] font-semibold leading-tight tracking-[-0.01em] text-ardoise-900">{title}</h2>
          {description ? <div className="measure text-small leading-relaxed text-ardoise-600">{description}</div> : null}
        </div>
        {action ? <div className="shrink-0 text-small">{action}</div> : null}
      </div>
      <div className={cx("mt-4 min-w-0", equalHeight && "flex flex-1 flex-col")}>{children}</div>
    </section>
  );
}

/* ── Données ─────────────────────────────────────────────────────────────── */

export function DataList({ children, dense }: { children: React.ReactNode; dense?: boolean }) {
  return <dl className={cx("divide-y divide-lin-200", dense ? "text-small" : "text-body")}>{children}</dl>;
}

export function DataRow({
  label,
  value,
  hint,
  strong,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-2.5">
      <dt className="text-ardoise-600">{label}</dt>
      <dd className={cx("text-right", strong ? "font-semibold text-ardoise-900" : "text-ardoise-800")}>
        {value}
        {hint ? <span className="mt-0.5 block text-small text-ardoise-600">{hint}</span> : null}
      </dd>
    </div>
  );
}

export const Money = ({ cents, className }: { cents: number; className?: string }) => (
  <span className={cx("tabular-nums", className)}>{formatEuros(cents)}</span>
);

/* ── Statuts ─────────────────────────────────────────────────────────────── */

/** Le ton vient du modèle de statut (`core/status.ts`) : une seule table de
 *  couleurs pour tout le portail, jamais une décision par écran. */
export function StatusPill({
  label,
  tone = "outline",
  hint,
  /* ── Deux densités, et elles ne sont pas interchangeables ────────────────
   * `md` est la pastille de LECTURE : 14 px, sans capitales, posée dans un
   * en-tête ou une carte où elle est seule avec du texte. Elle est bonne là
   * où on lit le statut comme une phrase.
   *
   * `sm` est la pastille de LISTE (écart A4) : elle doit se balayer du
   * regard, aligner les lignes d'une colonne et peser moins que la référence
   * de commande. La mesure de la référence donne ≈ 80 × 22 px, fond opaque
   * par état, texte en capitales — et c'est bien une pastille de balayage,
   * pas une étiquette produit : elle vit dans une colonne dont TOUTES les
   * entrées portent la même forme, donc l'œil compare des surfaces, pas des
   * mots. `text-caption` en capitales espacées à `leading-none` tient en
   * 22 px de haut sans descendre sous le plancher de 12 px de la maison.
   *
   * Le fond, lui, reste celui du modèle : `outline` et `slate` sont les deux
   * tons transparents ; en `sm` ils reçoivent le fond clair du portail pour
   * que la pastille existe au même titre que les autres. */
  size = "md",
}: {
  label: string;
  tone?: BadgeTone;
  hint?: string;
  size?: "sm" | "md";
}) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {size === "sm" ? (
        <Badge
          tone={tone === "outline" ? "brass" : tone}
          className={cx(
            "gap-0 px-2 py-[0.1875rem] text-[0.75rem] leading-none tracking-[0.08em]",
            /* `brass` porte le fond beige du portail : sur une ligne de liste
             * blanche, il donne le « neutre » sans reprendre le gris de la
             * vitrine. Le contour reste pour les tons qui l'exigent. */
            tone === "outline" && "border-transparent",
          )}
        >
          {label}
        </Badge>
      ) : (
        /* Le statut est l'information qu'on vient lire dans une liste de
         * commandes. Le badge partagé mesure 12,5 px en capitales espacées, ce
         * qui convient à une étiquette produit ; ici, on le porte à 14 px et on
         * retire les capitales, qui ralentissent la lecture des mots longs
         * (« EN PRÉPARATION »). La pastille de couleur reste, le libellé change
         * de forme, pas de sens. */
        <Badge tone={tone} className="text-small normal-case tracking-normal">
          {label}
        </Badge>
      )}
      {hint ? <span className="text-small text-ardoise-600">{hint}</span> : null}
    </span>
  );
}

/* ── Indicateurs ─────────────────────────────────────────────────────────── */

/**
 * CMP-01 · Quatre repères en tête du compte, lisibles d'un regard.
 *
 * Le constat, mesuré sur /account à 390 × 844 : la page annonçait traiter
 * quatre questions dans l'ordre — le prochain retrait, le solde, les
 * préférences, les accès — mais **le solde commençait à 1 643 px**, soit deux
 * écrans sous la ligne de flottaison. La question « combien je dois ? » n'était
 * pas répondable sans défiler, alors que c'est la deuxième qu'on se pose.
 *
 * ── Ce que ce composant n'est pas ──
 * Pas un tableau de bord. Aucune courbe, aucun graphique, aucun pourcentage :
 * la spécification UI-03 ne les prescrit pas, et une maison de boucherie n'a
 * pas à ressembler à un logiciel de gestion. Quatre couples « un chiffre, ce
 * qu'il compte » — rien de plus.
 *
 * ── Les trois règles d'écriture ──
 *   ① **Le chiffre ne va jamais seul.** « 3 » ne dit rien ; « 3 factures
 *      disponibles » dit tout. Le libellé est obligatoire dans le type.
 *   ② **Un indicateur à zéro n'est pas un indicateur.** Il occupe autant de
 *      place qu'un autre pour annoncer une absence : la page n'affiche pas la
 *      tuile, ou elle affiche un état vide qui, lui, propose un geste.
 *   ③ **Chaque tuile est une porte.** Elle mène là où l'on agit sur ce qu'elle
 *      compte. Un indicateur qu'on ne peut pas ouvrir est une décoration.
 */
export function Stat({
  label,
  value,
  detail,
  href,
  /** Le ton attire l'œil sur ce qui appelle une action (une somme due). */
  tone = "neutral",
}: {
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  href: string;
  tone?: "neutral" | "attention" | "clear";
}) {
  const ink =
    tone === "attention" ? "text-bordeaux-800" : tone === "clear" ? "text-sauge-700" : "text-ardoise-900";
  return (
    <Link
      href={href}
      className={cx(
        /* Rembourrage resserré sur téléphone (`p-3.5`) et largeur de libellé
         * tenue : une tuile à deux lignes de libellé coûtait 147 px de haut et
         * décalait les deux tuiles de sa rangée. À 390 px, la rangée doit tenir
         * en deux rangs courts — elle est là pour se lire d'un œil, pas pour
         * occuper l'écran que le prochain retrait attend. */
        "card-interactive flex h-full flex-col justify-between gap-1.5 p-3.5 sm:p-4",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
      )}
    >
      <span className="text-small font-medium leading-snug text-ardoise-600">{label}</span>
      <span>
        <span data-typography-role="metric" className={cx("block font-sans tabular-nums text-h2 leading-none", ink)}>{value}</span>
        {detail ? <span className="mt-1 block text-small leading-snug text-ardoise-600">{detail}</span> : null}
      </span>
    </Link>
  );
}

/**
 * Quatre au maximum, **deux par ligne dès le téléphone**.
 *
 * Une colonne simple à 390 px donnait quatre tuiles empilées sur 470 px de
 * haut : la rangée censée tenir dans le premier écran le remplissait à elle
 * seule, et repoussait le prochain retrait — la première question qu'on se pose
 * — sous la ligne de flottaison. Deux colonnes ramènent la rangée à deux rangs.
 */
export function StatStrip({ children }: { children: React.ReactNode }) {
  /* ── La grille se règle sur le NOMBRE de cartes, pas sur un maximum ────
   * Elle était figée à quatre colonnes au-delà de 1 024 px. Avec trois
   * repères — le cas courant dès qu'une commande est annulée : « commandes en
   * cours » disparaît, et il n'en reste que trois — la quatrième case restait
   * vide et la rangée s'arrêtait aux trois quarts de la page.
   *
   * On compte donc les enfants réellement rendus :
   *   1 carte  → pleine largeur
   *   2 cartes → deux moitiés
   *   3 cartes → trois tiers (plus de case vide)
   *   4 cartes et plus → quatre colonnes, comme avant
   *
   * `React.Children.count` compte les enfants rendus ; les appelants
   * construisent cette rangée en ternaires, donc un repère absent ne compte
   * pas. Aucune donnée n'est touchée : seule la répartition change. */
  /* `React.Children.count` compte aussi les `null` laissés par les ternaires
   * (`{live.length > 0 ? <Stat/> : null}`) : mesuré, 3 cartes rendues mais 4
   * enfants comptés, donc la grille restait à quatre colonnes et laissait une
   * case vide. `toArray` retire précisément les `null`, `undefined` et
   * booléens — c'est le compte des cartes RÉELLEMENT affichées. */
  const total = React.Children.toArray(children).length;
  const colonnes =
    total <= 1
      ? "grid-cols-1"
      : total === 2
        ? "grid-cols-1 min-[420px]:grid-cols-2"
        : total === 3
          ? "grid-cols-1 min-[420px]:grid-cols-3"
          : "grid-cols-2 lg:grid-cols-4";
  return <div className={`grid gap-3 ${colonnes}`}>{children}</div>;
}

/* ── États vides ─────────────────────────────────────────────────────────── */

/**
 * STA-01/STA-05 · Un état vide dit **ce qui manque**, **pourquoi**, et
 * **quoi faire maintenant**.
 *
 * Le constat de recette : sept pages écrivaient leur état vide à la main, et
 * toutes s'arrêtaient à la première phrase.
 *
 *     « Aucun mouvement d'arrhes. »
 *     « Aucun message pour l'instant. »
 *     « Aucune rétractation enregistrée. »
 *
 * Techniquement juste, humainement inutile : le client apprend qu'il n'y a
 * rien, pas ce qu'il peut y faire. Or un état vide est précisément le moment
 * où l'on découvre une fonction — c'est le meilleur endroit du produit pour
 * tendre la main, et c'est celui qu'on soigne le moins.
 *
 * Deux règles :
 *
 *   ① **Jamais de constat sans geste.** Le composant exige `action` ; son type
 *      ne l'accepte pas facultatif. Une page qui n'a vraiment rien à proposer
 *      n'affiche pas ce bloc — elle affiche une phrase, et c'est un autre cas.
 *   ② **Pas de ton d'excuse.** « Aucun message » est un fait, pas un échec :
 *      l'icône et la couleur restent celles d'une information neutre, jamais
 *      d'une alerte. Un état vide n'est pas une erreur.
 *
 * L'habillage reprend `card-surface` (le même que les tuiles et les blocs) : un
 * état vide appartient à la page, il ne flotte pas au-dessus d'elle.
 */
export function EmptyState({
  /** Ce qui manque, en une phrase constat, sans majuscule d'excuse. */
  title,
  /** Pourquoi c'est vide, ou quand cela se remplira. */
  description,
  /** Le geste qui fait avancer. Obligatoire : voir règle ①. */
  action,
  icon,
  /** `compact` dans une colonne étroite (une carte de commande, un panneau). */
  size = "md",
}: {
  title: string;
  description: React.ReactNode;
  action: React.ReactNode;
  icon?: React.ReactNode;
  size?: "md" | "compact";
}) {
  return (
    <div
      className={cx(
        /* Le pointillé est posé en entier (`border-style` ET couleur) plutôt
         * qu'avec `border-dashed` seul : `card-surface` est une `@utility` qui
         * déclare `border: 1px solid`, et rien ne garantit l'ordre des deux
         * règles dans la feuille. Deux utilitaires qui se disputent la même
         * propriété, c'est un style qui dépend du rang de compilation. */
        "card-surface flex flex-col items-start gap-2 [border-style:dashed] [border-color:var(--border-strong,var(--color-lin-400))]",
        size === "compact" ? "px-4 py-4" : "px-5 py-6",
      )}
    >
      {icon ? (
        <span aria-hidden="true" className="text-laiton-700">
          {icon}
        </span>
      ) : null}
      <p className={cx("font-semibold text-ardoise-900", size === "compact" ? "text-small" : "text-h4")}>
        {title}
      </p>
      <div className="max-w-prose text-small leading-relaxed text-ardoise-600">{description}</div>
      <div className="pt-1.5">{action}</div>
    </div>
  );
}

/* ── Messages ────────────────────────────────────────────────────────────── */

const CALLOUT_STYLES = {
  info: { wrap: "border-info-600/30 bg-info-100", icon: IconInfo, ink: "text-info-700" },
  warning: { wrap: "border-ocre-600/30 bg-ocre-100", icon: IconAlert, ink: "text-ocre-700" },
  danger: { wrap: "border-danger-600/30 bg-danger-100", icon: IconAlert, ink: "text-danger-700" },
  success: { wrap: "border-sauge-600/30 bg-sauge-100", icon: IconCheck, ink: "text-sauge-700" },
  legal: { wrap: "border-lin-300 bg-lin-100", icon: IconLock, ink: "text-ardoise-700" },
} as const;

export function Callout({
  tone = "info",
  title,
  children,
  action,
}: {
  tone?: keyof typeof CALLOUT_STYLES;
  title?: React.ReactNode;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  const style = CALLOUT_STYLES[tone];
  const Icon = style.icon;
  return (
    <div className={cx("rounded-md border px-4 py-3.5", style.wrap)}>
      <div className="flex gap-3">
        <Icon aria-hidden="true" className={cx("mt-0.5 size-5 shrink-0", style.ink)} />
        <div className="min-w-0 space-y-1.5 text-small leading-relaxed text-ardoise-700">
          {title ? <p className="font-semibold text-ardoise-900">{title}</p> : null}
          <div className="space-y-1.5">{children}</div>
          {action ? <div className="pt-1">{action}</div> : null}
        </div>
      </div>
    </div>
  );
}

/**
 * Référence légale, dans le flux, en petit — jamais en infobulle seule.
 *
 * Deux natures de référence, et il faut les distinguer :
 *
 *   · `reference` — la **citation utile au client** (« art. L. 214-1 C. conso. »).
 *     Elle est visible, c'est elle qui donne sa portée au texte ;
 *   · `spec` — l'**identifiant de spécification interne** (`R20`, `F-17 · R4`).
 *     Il n'apprend rien au client, et le voir imprimé donne l'impression d'un
 *     document de travail inachevé. Il passe donc en `data-spec` : présent dans
 *     le DOM pour la recette et les audits, absent de la lecture.
 *
 * Taille : `text-small` (14 px) et non `text-caption` (12,5 px). Une note
 * juridique est ce qui engage la maison ; elle ne peut pas être le plus petit
 * texte de la page. Le mode « Confort de lecture » la porte ensuite à 17,5 px.
 */
/**
 * Nom de boutique, côté client.
 *
 * Les documents (facture, bon de retrait) portent la dénomination complète —
 * c'est elle qui fait foi. Dans l'interface, « Maison Annois — Sannois »,
 * « Boutique de Sannois » et « Sannois » désignaient tour à tour le même lieu
 * sur le même écran. Une seule forme à l'écran : « Boutique de Sannois ».
 */
/**
 * Pluriel français, sans parenthèses.
 *
 * « 2 ARTICLE(S) » n'est pas une coquetterie : c'est le signe qu'un écran n'a
 * pas été relu. `plural(1, "article")` → « 1 article », `plural(0, "article")`
 * → « 0 article », `plural(2, "article")` → « 2 articles ». Le pluriel
 * irrégulier s'écrit en second argument.
 */
export const plural = (count: number, singular: string, pluralForm?: string): string => {
  /* Le pluriel français commence à **deux**, pas à « plus de deux » : `2` prenait
   * le singulier et l'écran affichait « 2 carte rattachées ». La règle vaut pour
   * les cas réguliers comme pour les irréguliers (« 1 bon utilisable »,
   * « 2 bons utilisables »). `0` reste au singulier, comme l'usage l'admet
   * (« 0 commande »). */
  if (count > 1) return `${count} ${pluralForm ?? `${singular}s`}`;
  return `${count} ${singular}`;
};

export const STORE_SHORT_LABEL = "Boutique de Sannois";

export const storeLabel = (formal?: string | null): string =>
  formal && formal.startsWith("Maison Annois") ? STORE_SHORT_LABEL : formal || STORE_SHORT_LABEL;

export function LegalNote({
  children,
  reference,
  spec,
}: {
  children: React.ReactNode;
  /** Citation légale, seule partie lisible. */
  reference?: string;
  /** Identifiant interne de spécification — jamais rendu visible. */
  spec?: string;
}) {
  return (
    <p className="text-small leading-relaxed text-ardoise-600" data-spec={spec || undefined}>
      {children}
      {reference ? <span className="text-ardoise-600"> — {reference}</span> : null}
    </p>
  );
}

/* ── Échéances ───────────────────────────────────────────────────────────── */

/* ── Fuseau EXPLICITE (défaut n° 12, axe 2) ────────────────────────────────
 * Ces formateurs sont partagés par des écrans SERVEUR et des composants
 * CLIENT (`review-composer`, `order-confirmation`, `reviews-page`,
 * `claim-wizard`). Sans `timeZone`, ils lisent le fuseau du processus : UTC
 * sur le serveur, Europe/Paris dans le navigateur d'une cliente française.
 * Entre 23 h et 00 h UTC, la même échéance s'écrit « jeudi 26 » côté serveur
 * et « vendredi 27 » côté client — deux textes pour un nœud, donc #418.
 * Mesuré : 2026-11-26T23:30:00Z → UTC « jeudi 26 novembre 2026 »,
 * Europe/Paris « vendredi 27 novembre 2026 ». */
const SITE_TIME_ZONE = "Europe/Paris";

const dateFormatter = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: SITE_TIME_ZONE });
const shortFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: SITE_TIME_ZONE });
/* Deux sessions « Ordinateur · Chrome » ne se distinguaient que par une date à
 * la journée. Pour un appareil connecté, l'heure est l'information : c'est elle
 * qui dit laquelle est la vôtre, maintenant. */
const dayTimeFormatter = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: SITE_TIME_ZONE,
});
const shortDayTimeFormatter = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: SITE_TIME_ZONE,
});

const asDate = (value: string | Date): Date => (typeof value === "string" ? new Date(value) : value);

export const longDate = (value: string | Date): string => dateFormatter.format(asDate(value));
export const shortDate = (value: string | Date): string => shortFormatter.format(asDate(value));
export const longDateTime = (value: string | Date): string => dayTimeFormatter.format(asDate(value));
export const shortDateTime = (value: string | Date): string => shortDayTimeFormatter.format(asDate(value));

/** Temps restant, dit en français utile (« dans 3 jours », « aujourd'hui »). */
export function relativeDays(iso: string | Date): string {
  const target = typeof iso === "string" ? new Date(iso) : iso;
  const days = Math.ceil((target.getTime() - Date.now()) / 86_400_000);
  if (days < 0) return `écoulé depuis ${Math.abs(days)} jour${Math.abs(days) > 1 ? "s" : ""}`;
  if (days === 0) return "aujourd'hui";
  if (days === 1) return "demain";
  return `dans ${days} jours`;
}

export function Deadline({ at, label, tone = "info" }: { at: string | Date; label: React.ReactNode; tone?: "info" | "warning" | "danger" }) {
  const iso = typeof at === "string" ? at : at.toISOString();
  const ink = tone === "danger" ? "text-danger-700" : tone === "warning" ? "text-ocre-700" : "text-info-700";
  return (
    <span className="inline-flex items-start gap-1.5 text-small leading-snug">
      <IconClock aria-hidden="true" className={cx("mt-px size-4 shrink-0", ink)} />
      <span className="text-ardoise-700">
        {label} <strong className="font-semibold text-ardoise-900">{shortDate(iso)}</strong>{" "}
        <span className="text-ardoise-500">({relativeDays(iso)})</span>
      </span>
    </span>
  );
}

/* ── Actions indisponibles — la raison, pas le silence ───────────────────── */

/**
 * Pourquoi une action est indisponible — **et quoi faire à la place**.
 *
 * L'audit a raison sur ce point, et c'est le constat qui coûte le plus cher :
 * un état bloqué se terminait par « la boutique ne peut plus honorer cette
 * action », point final. Un client qui lit ça n'a plus qu'à fermer l'onglet.
 * Quand on sait pourquoi une action est fermée, on sait presque toujours
 * quelle porte reste ouverte : l'appel au comptoir, la politique d'annulation,
 * le formulaire de réclamation.
 *
 * `action` accepte donc un lien (`href`) ou un téléphone (`tel:`). Le lien est
 * toujours rendu comme un lien — jamais comme un « bouton » qui n'en serait pas
 * un — et son libellé dit ce qu'il fait.
 */
export function ActionNote({
  reason,
  nextStep,
  action,
}: {
  reason?: string;
  nextStep?: string;
  action?: { href: string; label: string };
}) {
  if (!reason) return null;
  return (
    <div className="text-small leading-relaxed text-ardoise-600">
      <p>{reason}</p>
      {nextStep ? <p className="mt-0.5">{nextStep}</p> : null}
      {action ? (
        <a
          href={action.href}
          className="mt-1.5 inline-flex min-h-11 items-center text-small font-semibold text-ardoise-900 underline decoration-laiton-500 underline-offset-4 hover:text-bordeaux-700 hover:decoration-bordeaux-700"
        >
          {action.label}
        </a>
      ) : null}
    </div>
  );
}

/* ── Liens ───────────────────────────────────────────────────────────────── */

const ArrowIcon = () => <IconArrow aria-hidden="true" className="size-4 shrink-0" />;

export function PortalLink({
  href,
  children,
  variant = "inline",
}: {
  href: string;
  children: React.ReactNode;
  variant?: "inline" | "block" | "quiet";
}) {
  if (variant === "block") {
    return (
      <Link
        href={href}
        /* Partie 4.4 — un lien-carte se distingue d'un simple encadré : il
         * porte le même relief que la carte interactive et le bouton primaire.
         * Au repos l'ombre est là (sinon il faut deviner que c'est cliquable) ;
         * au survol elle s'ouvre avec la bordure laiton. */
        className="group flex items-center justify-between gap-3 rounded-md border border-lin-300 bg-white px-4 py-3 text-body text-ardoise-800 shadow-[var(--shadow-minded)] transition-[background-color,border-color,box-shadow] duration-200 hover:border-laiton-500 hover:bg-lin-100 hover:shadow-[var(--shadow-minded-hover)]"
      >
        <span className="min-w-0 font-medium">{children}</span>
        <span className="text-laiton-600 transition-transform group-hover:translate-x-0.5">
          <ArrowIcon />
        </span>
      </Link>
    );
  }
  return (
    <Link
      href={href}
      /* `min-h-11` : ces liens se présentent seuls sur une ligne (« Arrhes,
       * acomptes et consignes »), ce ne sont pas des liens dans une phrase. Ils
       * mesuraient 22 px de haut, sous le minimum de 24 px du critère 2.5.8. */
      className={cx(
        "inline-flex min-h-11 items-center gap-1.5 underline decoration-laiton-500 decoration-1 underline-offset-4 py-1 transition-colors hover:text-bordeaux-700 hover:decoration-bordeaux-700",
        variant === "quiet" ? "text-small text-ardoise-600" : "text-body text-ardoise-800",
      )}
    >
      {children}
      <ArrowIcon />
    </Link>
  );
}

/* ── Grille de vignettes (raccourcis du tableau de bord) ─────────────────── */

export function TileGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2">{children}</div>;
}

export function Tile({
  href,
  title,
  detail,
  meta,
  icon,
}: {
  href: string;
  title: string;
  detail: string;
  meta?: React.ReactNode;
  /**
   * L'icône de la tuile. La référence en met une sur chacune des six tuiles
   * d'accès rapide, et ce n'est pas ornemental : six tuiles de même forme,
   * de même taille et de même graisse se distinguent d'abord par leur
   * pictogramme, ensuite par leur titre. Sans icône, l'œil doit lire six
   * fois pour trouver la bonne.
   */
  icon?: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="card-interactive flex h-full flex-col gap-1.5 p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
    >
      <span className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2.5">
          {icon ? (
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-md bg-[var(--color-zone-100)] text-ardoise-800">
              {icon}
            </span>
          ) : null}
          <span className="text-h4 font-semibold text-ardoise-900">{title}</span>
        </span>
        <span className="mt-1 shrink-0 text-laiton-600">
          <ArrowIcon />
        </span>
      </span>
      <span className="text-small leading-relaxed text-ardoise-600">{detail}</span>
      {meta ? (
        <span className="mt-auto pt-2">
          {/* Écart F8 — dans la référence, le compteur de chaque tuile est une
            * PASTILLE posée en pied de carte, et c'est elle qui aligne
            * visuellement les six tuiles : trois colonnes de texte de longueurs
            * différentes, une même ligne de pastilles en bas. En texte nu, la
            * rangée se termine en dents de scie.
            *
            * Le fond est `zone-100` et non une couleur d'état : un compteur
            * n'est ni bon ni mauvais, il compte. Le mettre en couleur d'alerte
            * ferait clignoter « 2 en cours » comme un retard. */}
          <span className="inline-flex items-center rounded-pill bg-[var(--color-zone-100)] px-2.5 py-1 text-caption font-semibold leading-none tracking-[0.02em] text-ardoise-800">
            {meta}
          </span>
        </span>
      ) : null}
    </Link>
  );
}

/* ── Repère de progression (frise de statut) ─────────────────────────────── */

/**
 * Frise de progression.
 *
 * Deux orientations, une seule sémantique. La VERTICALE sert au détail d'une
 * commande : chaque étape y porte une date ou un motif, et la lecture de haut
 * en bas suit la chronologie. L'HORIZONTALE sert au tableau de bord, comme
 * dans la référence : quatre étapes qui tiennent sur une ligne, pour répondre
 * d'un regard à « où en est-on ? » sans dérouler un paragraphe.
 */
export function Timeline({
  steps,
  orientation = "vertical",
}: {
  steps: { label: string; hint?: string; at?: string; state: "done" | "current" | "todo" }[];
  orientation?: "vertical" | "horizontal";
}) {
  if (orientation === "horizontal") return <TimelineHorizontal steps={steps} />;
  return (
    <ol className="space-y-0">
      {steps.map((step, index) => {
        const last = index === steps.length - 1;
        return (
          <li key={`${step.label}-${index}`} className="relative flex gap-3.5 pb-5 last:pb-0">
            {!last ? (
              <span
                aria-hidden="true"
                className={cx("absolute left-[9px] top-5 h-full w-px", step.state === "done" ? "bg-laiton-500" : "bg-lin-300")}
              />
            ) : null}
            <span
              aria-hidden="true"
              className={cx(
                "relative z-10 mt-1 grid size-[19px] shrink-0 place-items-center rounded-full border",
                step.state === "done"
                  ? "border-laiton-600 bg-laiton-600 text-lin-50"
                  : step.state === "current"
                    ? "border-bordeaux-700 bg-white text-bordeaux-700"
                    : "border-lin-400 bg-white text-lin-400",
              )}
            >
              {step.state === "done" ? <IconCheck className="size-3" /> : <span className="size-1.5 rounded-full bg-current" />}
            </span>
            <div className="min-w-0">
              <p
                className={cx(
                  "text-small leading-snug",
                  step.state === "todo" ? "text-ardoise-700" : "font-semibold text-ardoise-900",
                )}
              >
                {step.label}
              </p>
              {step.hint ? <p className="mt-0.5 text-small leading-snug text-ardoise-600">{step.hint}</p> : null}
              {step.at ? <p className="text-small text-ardoise-600">{shortDate(step.at)}</p> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * La variante horizontale. Chaque étape est une pastille posée sur un rail :
 * cochée (faite), cerclée de bordeaux (en cours), vide (à venir). Le libellé
 * passe SOUS la pastille et le rail traverse la ligne à hauteur des centres.
 *
 * Sur téléphone, les libellés raccourcissent mais ne sont jamais tronqués : la
 * grille a quatre colonnes égales et chaque libellé a droit à deux lignes. Une
 * frise qui coupe « En préparation » en « En prépa… » ne dit plus rien.
 */
function TimelineHorizontal({ steps }: { steps: { label: string; state: "done" | "current" | "todo" }[] }) {
  return (
    <ol className="grid grid-cols-4 gap-1">
      {steps.map((step, index) => {
        const last = index === steps.length - 1;
        return (
          <li key={`${step.label}-${index}`} className="relative flex flex-col items-center text-center">
            {/* Le rail part du centre de la pastille vers la suivante. Il est
              * décoratif : c'est le texte qui porte l'information. */}
            {!last ? (
              <span
                aria-hidden="true"
                className={cx(
                  "absolute left-1/2 top-[11px] h-px w-full",
                  step.state === "done" ? "bg-laiton-600" : "bg-lin-400",
                )}
              />
            ) : null}
            <span
              aria-hidden="true"
              className={cx(
                "relative z-10 grid size-[23px] place-items-center rounded-full border",
                step.state === "done"
                  ? "border-laiton-600 bg-laiton-600 text-lin-50"
                  : step.state === "current"
                    ? "border-bordeaux-700 bg-white text-bordeaux-700"
                    : "border-lin-400 bg-white text-lin-400",
              )}
            >
              {step.state === "done" ? <IconCheck className="size-3.5" /> : <span className="size-1.5 rounded-full bg-current" />}
            </span>
            <span
              className={cx(
                "mt-2 block px-0.5 text-caption leading-tight",
                step.state === "todo" ? "text-ardoise-600" : "font-semibold text-ardoise-900",
              )}
            >
              {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
