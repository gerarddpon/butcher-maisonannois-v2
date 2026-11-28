/**
 * Formatage français centralisé.
 * Règle Maison : prix TTC, 1 234,56 €, 1,2 kg / 450 g, « sam. 14 déc. », « 10h30 ».
 * Les montants circulent en centimes dans tout le domaine : la conversion se fait
 * uniquement à l'affichage.
 */

const euroFormatter = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const euroCompactFormatter = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });

export const formatEuros = (cents: number): string => euroFormatter.format(cents / 100);

export const formatEurosRounded = (cents: number): string =>
  euroCompactFormatter.format(Math.round(cents / 100));

/** « 49,90 €/kg » */
export const formatPricePerKg = (cents: number): string => `${euroFormatter.format(cents / 100)}/kg`;

/** « 1,2 kg » / « 450 g » / « 1 kg » */
export const formatWeight = (grams: number): string => {
  if (grams < 1000) return `${Math.round(grams)} g`;
  const kg = grams / 1000;
  const decimals = Number.isInteger(kg) ? 0 : kg * 10 % 1 === 0 ? 1 : 2;
  return `${numberFormatter.format(Number(kg.toFixed(decimals)))} kg`;
};

export const formatNumber = (value: number): string => numberFormatter.format(value);

/**
 * « 28 min » / « 1 h 15 » / « 4 h 45 » / « 2 h ».
 *
 * ── Pourquoi ce formateur existe ───────────────────────────────────────────
 * La liste des recettes affichait « 285 min » à côté de « 28 min ». Les deux
 * valeurs sont exactes, mais 285 minutes ne se lisent pas : personne ne
 * convertit de tête, et l'échelle des trois recettes de la page devenait
 * incomparable — 28, 285, 205.
 *
 * Au-delà de l'heure, le temps s'écrit en heures ET minutes ; en dessous, en
 * minutes seules. C'est la convention française, et elle rend les durées
 * comparables d'un coup d'œil : 28 min · 4 h 45 · 3 h 25.
 *
 * Les minutes nulles ne s'écrivent pas (« 2 h », pas « 2 h 00 ») : une
 * précision qui n'existe pas n'a pas à être affichée.
 */
export const formatDuration = (minutes: number): string => {
  const total = Math.max(0, Math.round(minutes));
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest}`;
};

/** « 1,2 kg » sans espace insécable problématique en aria-label */
export const formatWeightSpoken = (grams: number): string => {
  if (grams < 1000) return `${Math.round(grams)} grammes`;
  const kg = grams / 1000;
  return `${numberFormatter.format(Number(kg.toFixed(2)))} kilogrammes`;
};

const WEEKDAYS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const MONTHS = [
  "janv.", "févr.", "mars", "avr.", "mai", "juin",
  "juil.", "août", "sept.", "oct.", "nov.", "déc.",
];

/**
 * ── Fuseau EXPLICITE, pour tous les formateurs de date ────────────────────
 *
 * Ce module est importé par des composants SERVEUR et CLIENT (défaut n° 12).
 * Or `Date#getDay()`, `getDate()`, `getMonth()`, `toLocaleDateString()` sans
 * `timeZone` et `Intl.DateTimeFormat` sans `timeZone` lisent **le fuseau du
 * processus** :
 *
 *   · le serveur Node tourne en UTC (`date` : « Thu Nov 26 … GMT+0000 ») ;
 *   · le navigateur d'une cliente française tourne en Europe/Paris (+1 h).
 *
 * Mesure, instant `2026-11-26T23:30:00Z` :
 *   serveur UTC          → « jeudi 26 novembre 2026 »   (getDay()=4, getDate()=26)
 *   Paris explicite      → « vendredi 27 novembre 2026 »
 *
 * Entre 00 h et 01 h heure de Paris (23 h–00 h UTC), le serveur rend donc une
 * date et le client en hydrate une autre : deux textes différents pour un même
 * nœud. C'est la définition du `#418`. Et même hors hydratation, la date
 * affichée serait celle de Greenwich, pas celle du magasin.
 *
 * La Maison n'a qu'un fuseau : celui de la démonstration.
 */
const SITE_TIME_ZONE = "Europe/Paris";

const weekdayShort = new Intl.DateTimeFormat("fr-FR", { weekday: "short", timeZone: SITE_TIME_ZONE });
const dayNumber = new Intl.DateTimeFormat("fr-FR", { day: "numeric", timeZone: SITE_TIME_ZONE });
const monthShort = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: SITE_TIME_ZONE });

/** « sam. 14 déc. » */
export const formatShortDate = (iso: string | Date): string => {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  /* Découpage explicite plutôt que `getDay()/getDate()/getMonth()` : les trois
   * dépendent du fuseau du processus (voir SITE_TIME_ZONE ci-dessus). */
  return `${weekdayShort.format(d)} ${dayNumber.format(d)} ${monthShort.format(d)}`;
};

/** « samedi 14 décembre 2026 » */
export const formatLongDate = (iso: string | Date): string => {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: SITE_TIME_ZONE,
  });
};

/** « 10h30 » */
export const formatTime = (hhmm: string): string => hhmm.replace(":", "h").replace(/h00$/, "h");

/** « 10h30 – 11h00 » */
export const formatTimeRange = (start: string, end: string): string =>
  `${formatTime(start)} – ${formatTime(end)}`;

/** « mar. 14 déc. · 10h30 – 11h00 » */
export const formatSlot = (date: string, start: string, end: string): string =>
  `${formatShortDate(date)} · ${formatTimeRange(start, end)}`;

/** Écart relatif lisible : "+4,2 %" */
export const formatPercentDelta = (value: number): string =>
  `${value > 0 ? "+" : ""}${numberFormatter.format(Number(value.toFixed(1)))} %`;

/** Plage de tolérance : { min, max } en centimes */
export const toleranceBand = (cents: number, tolerancePercent: number) => ({
  minCents: Math.floor(cents * (1 - tolerancePercent / 100)),
  maxCents: Math.ceil(cents * (1 + tolerancePercent / 100)),
});

/** Arrondi à l'euro supérieur (règle d'acompte par défaut). */
export const roundUpToEuro = (cents: number): number => Math.ceil(cents / 100) * 100;

export const pluralize = (count: number, singular: string, plural = `${singular}s`): string =>
  `${count} ${count > 1 ? plural : singular}`;

/** « 1,24 kg » → point de mesure pour les annonces lecteur d'écran */
export const gramsToKg = (grams: number): number => Math.round(grams) / 1000;
