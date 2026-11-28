/**
 * F-06 · Traçabilité — lecture du système de lots.
 * ────────────────────────────────────────────────────────────────────────────
 * Le portail ne crée ni ne modifie jamais un lot (spec §8.1 : « Lots, origin,
 * batch — système de traçabilité, lecture seule »). En démonstration, ce
 * module **simule** ce système de façon déterministe : à partir du produit et
 * de la date de découpe, il rend un code de lot stable, une date de découpe, une
 * date limite d'utilisation et un numéro d'établissement agréé.
 *
 * Les données réglementaires, elles, ne sont pas simulées : origine (pays de
 * naissance, d'élevage, d'abattage), allergènes et consignes de conservation
 * sont lus dans le catalogue du produit, qui les porte déjà (R7, R8, R9).
 *
 * Quand le vrai système de lots sera branché, seule cette fonction change : les
 * écrans lisent `LotInfo`, pas le catalogue.
 */

import type { OrderLine } from "@/core/domain/orders";
import { productBySlug, categorySlugOf } from "./catalogue";
import type { Product } from "@/core/domain/catalog";

export type LotInfo = {
  lotCode: string;
  productName: string;
  cutDate: string;
  bestBefore: string;
  storage: { fridge: string; freezer: string; afterOpening?: string };
  allergens: { label: string; presence: "contains" | "traces" }[];
  origin: {
    country: string;
    region?: string;
    producer?: string;
    legalMentions: { step: string; place: string }[];
  } | null;
  /** Numéro d'établissement agréé — obligatoire pour les viandes (R7). */
  establishment: string | null;
  /** Pays d'élevage / d'abattage, extraits des mentions légales. */
  rearedIn: string | null;
  slaughteredIn: string | null;
};

const ESTABLISHMENT: Record<string, string> = {
  boeuf: "FR 95 008 001 CE",
  veau: "FR 95 008 002 CE",
  agneau: "FR 95 008 003 CE",
  canard: "FR 95 008 004 CE",
  volailles: "FR 95 008 005 CE",
  "preparations-maison": "FR 95 008 006 CE",
  mechoui: "FR 95 008 007 CE",
  colis: "FR 95 008 001 CE",
};

/* Un contenant ou une carte cadeau ne se « consomme » pas : on n'affiche pas de
 * date limite pour ces rayons (voir plus bas). */
const NON_PERISHABLE = new Set(["accessoires"]);

const SHELF_LIFE_DAYS: Record<string, number> = {
  boeuf: 5,
  veau: 4,
  agneau: 4,
  canard: 4,
  volailles: 3,
  "preparations-maison": 2,
  mechoui: 3,
  colis: 3,
};

const hashSeed = (value: string): number => {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) % 1_000_000;
  }
  return hash;
};

const addDays = (iso: string, days: number): string => {
  const date = new Date(iso);
  date.setDate(date.getDate() + days);
  return date.toISOString();
};

/**
 * Lot d'une ligne de commande.
 * `orderDate` sert de graine : le même produit commandé le même jour dans deux
 * commandes différentes partage le lot, ce qui est le comportement réel d'une
 * découpe (un lot, plusieurs commandes).
 */
export function lotForLine(line: OrderLine, orderDate: string): LotInfo {
  const product: Product | null = productBySlug(line.slug);
  const categorySlug = categorySlugOf(line.slug);
  const seed = hashSeed(`${line.slug}:${orderDate.slice(0, 10)}`);
  const lotCode = `${categorySlug.slice(0, 2).toUpperCase()}-${orderDate.slice(2, 4)}${orderDate.slice(5, 7)}-${String(seed % 1000).padStart(3, "0")}`;

  const legalMentions = product?.origin?.legalMentions ?? [];
  const rearedIn = legalMentions.find((mention) => /élev/i.test(mention.step))?.place ?? null;
  const slaughteredIn = legalMentions.find((mention) => /abatt/i.test(mention.step))?.place ?? null;

  const perishable = !NON_PERISHABLE.has(categorySlug);

  return {
    lotCode,
    productName: line.name,
    cutDate: orderDate,
    /* Pas de date limite pour un article non périssable : afficher « à consommer
     * jusqu'au » sur une carte cadeau serait une information fausse. */
    bestBefore: perishable ? addDays(orderDate, SHELF_LIFE_DAYS[categorySlug] ?? 3) : "",
    storage: perishable
      ? (product?.storage ?? { fridge: "À conserver entre 0 et 4 °C", freezer: "Congélation à −18 °C" })
      : { fridge: "À conserver à l'abri de la lumière et de l'humidité", freezer: "Ne pas congeler" },
    allergens: (product?.allergens ?? []).map((allergen) => ({ label: allergen.label, presence: allergen.presence })),
    origin: product?.origin
      ? {
          country: product.origin.country,
          region: product.origin.region,
          producer: product.origin.producer,
          legalMentions,
        }
      : null,
    establishment: ESTABLISHMENT[categorySlug] ?? null,
    rearedIn,
    slaughteredIn,
  };
}

/** Lots d'une commande, dans l'ordre des lignes. */
export function lotsForOrder(lines: OrderLine[], orderDate: string): LotInfo[] {
  return lines.map((line) => lotForLine(line, orderDate));
}
