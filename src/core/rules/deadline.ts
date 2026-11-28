/* ─────────────────────────────────────────────────────────────────────────
 * CRT-04 · « Il vous reste 3 h 12 pour garder samedi 10 h 00 »
 *
 * La règle du plan est celle qui a déjà guidé DIS-03 : **dérivé, jamais écrit
 * à la main**. Le compte à rebours n'est donc pas une préférence d'affichage,
 * c'est la lecture d'une échéance qui vient du moteur de créneaux.
 *
 * ── D'où vient l'échéance ────────────────────────────────────────────────
 * `computeSlots` pose sur CHAQUE créneau un `cutoffAt` : l'instant au-delà
 * duquel ce créneau ne peut plus être tenu, calculé comme
 * `début du créneau − délai de préparation du panier`. Rien n'est ajouté ici.
 * Le compte à rebours ne fait que soustraire cet instant de « maintenant ».
 *
 * ── Le point qui compte : il doit être INFLUENÇABLE PAR LE BACK-END ───────
 * C'est la demande explicite, et elle a une conséquence de conception. Un
 * jour, la vraie API rendra ses créneaux — et c'est elle qui fera autorité :
 * un créneau peut être fermé pour cause de rush, un délai de préparation peut
 * être rallongé un 24 décembre, une échéance peut être avancée par l'atelier.
 * Une valeur calculée dans le navigateur ne pourrait pas le savoir.
 *
 * D'où `resolveDeadline()`, qui accepte TROIS sources, dans cet ordre :
 *
 *   1. `serverDeadline` — une échéance ISO rendue par l'API avec le créneau.
 *      Elle gagne toujours : c'est la seule qui sache ce que la boutique sait.
 *   2. `slot.cutoffAt` — l'échéance du moteur de créneaux, quand elle est là.
 *   3. rien — et alors on n'affiche rien. Un compte à rebours inventé est
 *      pire qu'aucun : il crée une promesse que la maison ne tiendra pas.
 *
 * Le jour où l'API réelle renverra `deadlineAt`, il n'y aura **rien à changer
 * dans l'interface** : `resolveDeadline` prendra la première source et le
 * reste suivra. C'est ce qui rend la fonctionnalité « influençable » sans
 * réécriture.
 *
 * ── Ce que l'affichage doit à l'honnêteté ─────────────────────────────────
 *   · l'échéance est affichée en clair (jour, heure), pas seulement en
 *     décompte : « 3 h 12 » ne dit pas de quoi ;
 *   · passé l'échéance, on ne montre pas « 0 h 00 » : on dit que le créneau
 *     n'est plus garanti et on propose d'en choisir un autre — c'est vrai, le
 *     moteur le retirera de la liste au prochain calcul ;
 *   · au-delà d'un jour, le décompte en heures perd son sens : on affiche la
 *     date et on cesse de compter les minutes.
 * ───────────────────────────────────────────────────────────────────────── */

export type DeadlineSource = {
  /** Échéance ISO rendue par le back-end. Prioritaire sur tout le reste. */
  serverDeadline?: string | null;
  /** Échéance portée par le créneau du moteur (`Slot.cutoffAt`). */
  slot?: { cutoffAt?: string | null } | null;
  /** Instant de référence — injectable pour les tests, jamais `Date.now()` en dur. */
  now?: Date;
};

export type Deadline = {
  /** Instant d'échéance retenu. */
  at: Date;
  /** D'où il vient : utile au diagnostic et aux tests. */
  source: "server" | "slot";
  /** Millisecondes restantes (peut être négatif si l'échéance est passée). */
  remainingMs: number;
  /** Vrai si l'échéance est encore tenable. */
  open: boolean;
  /** Vrai si l'on compte en heures plutôt qu'en jours (moins de 36 h). */
  sameWindow: boolean;
  /** Libellé du décompte : « 3 h 12 », « 27 min », « 2 j ». */
  label: string;
  /** Phrase complète d'aide à la décision. */
  sentence: string;
};

const deux = (n: number) => String(n).padStart(2, "0");

/** « sam. 10 nov. à 10h00 » — jamais d'heure seule, jamais de compte seul. */
export function formatEcheance(date: Date): string {
  const jour = date.toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const heure = `${deux(date.getHours())}h${deux(date.getMinutes())}`;
  return `${jour} à ${heure}`;
}

/**
 * Résout l'échéance à afficher. Rend `null` s'il n'y a rien de fiable.
 * Ne lève jamais : une échéance illisible vaut une absence d'échéance.
 */
export function resolveDeadline({ serverDeadline, slot, now = new Date() }: DeadlineSource): Deadline | null {
  /* 1. Le back-end d'abord. `serverDeadline` peut être une chaîne vide ou
   *    « null » côté JSON : on ne se fie qu'à une date valide. */
  let at: Date | null = null;
  let source: Deadline["source"] = "server";
  for (const [candidat, origine] of [
    [serverDeadline, "server"],
    [slot?.cutoffAt, "slot"],
  ] as const) {
    if (!candidat) continue;
    const date = new Date(candidat);
    if (!Number.isNaN(date.getTime())) {
      at = date;
      source = origine;
      break;
    }
  }
  if (!at) return null;

  const remainingMs = at.getTime() - now.getTime();
  const open = remainingMs > 0;
  const heures = Math.floor(remainingMs / 3_600_000);
  const sameWindow = remainingMs < 36 * 3_600_000;

  let label: string;
  if (!open) {
    label = "délai dépassé";
  } else if (remainingMs >= 36 * 3_600_000) {
    const jours = Math.floor(remainingMs / 86_400_000);
    label = `${jours} j`;
  } else if (heures >= 1) {
    const minutes = Math.floor((remainingMs % 3_600_000) / 60_000);
    label = `${heures} h ${deux(minutes)}`;
  } else {
    const minutes = Math.max(1, Math.floor(remainingMs / 60_000));
    label = `${minutes} min`;
  }

  const quand = formatEcheance(at);
  const sentence = open
    ? `Commandez dans ${label} pour garder le créneau du ${quand}.`
    : `Le délai pour le créneau du ${quand} est passé : choisissez-en un autre, les places restantes s'affichent en temps réel.`;

  return { at, source, remainingMs, open, sameWindow, label, sentence };
}
