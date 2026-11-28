/**
 * F-13 · Créneaux réservables pour une modification de commande.
 *
 * L'écran et le Server Action utilisent le même calcul pur (`computeSlots`).
 * L'écran ne soumet qu'un choix opaque mode/date/heure; le serveur reconstruit
 * les disponibilités à partir des règles, de la configuration de la boutique
 * et des commandes actives, puis rejette tout choix périmé ou forgé.
 */

import type { FulfilmentMode, Slot } from "@/core/domain/fulfilment";
import type { Order } from "@/core/domain/orders";
import { computeSlots, deliveryCapacityKey, pickupCapacityKey, type SlotCapacityUsage } from "@/core/rules/slots";
import { portalRepositories } from "@/portal/repositories/factory";
import type { PortalRepositories } from "@/portal/repositories/contracts";

export type SlotChoice = { mode: FulfilmentMode; date: string; startTime: string };

const RESERVING_STATUSES = new Set<Order["status"]>([
  "paid_deposit",
  "confirmed",
  "in_preparation",
  "weighed",
  "ready",
  "shipped",
]);

const kgForOrder = (order: Order): number =>
  order.lines.reduce((total, line) => {
    const grams = line.realGrams ?? line.estimatedGrams ?? 0;
    const quantity = Number.isFinite(line.quantity) && line.quantity > 0 ? line.quantity : 1;
    return total + (Number.isFinite(grams) && grams > 0 ? grams * quantity : 0);
  }, 0) / 1000;

const kgForBasket = (order: Order): number => kgForOrder(order);

/**
 * Agrège une commande active par créneau. Le retrait ne consulte que `orders`;
 * la livraison conserve les deux métriques pour appliquer ses deux plafonds.
 */
export function capacityForOrders(
  orders: Order[],
  storeId: string,
  mode: FulfilmentMode,
  excludingReference?: string,
): SlotCapacityUsage[] {
  const capacity = new Map<string, SlotCapacityUsage>();

  for (const order of orders) {
    if (order.reference === excludingReference) continue;
    if (!RESERVING_STATUSES.has(order.status) || order.storeId !== storeId || order.mode !== mode) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(order.slotDate) || !/^\d{2}:\d{2}$/.test(order.slotStartTime)) continue;

    const key =
      mode === "pickup"
        ? pickupCapacityKey(storeId, order.slotDate, order.slotStartTime)
        : deliveryCapacityKey(storeId, order.slotDate);
    const current = capacity.get(key) ?? { slotKey: key, orders: 0, kg: 0 };
    current.orders += 1;
    current.kg += kgForOrder(order);
    capacity.set(key, current);
  }

  return [...capacity.values()];
}

export const slotChoiceValue = (slot: Pick<Slot, "mode" | "date" | "startTime">): string =>
  `${slot.mode}|${slot.date}|${slot.startTime}`;

export function parseSlotChoice(value: string): SlotChoice | null {
  const match = /^(pickup|delivery)\|(\d{4}-\d{2}-\d{2})\|((?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
  if (!match) return null;
  return { mode: match[1] as FulfilmentMode, date: match[2]!, startTime: match[3]! };
}

/**
 * P13-F05 · Lecture asynchrone via la fabrique serveur, utilisable identiquement
 * sous Mock et API. La disponibilité est calculée par le même moteur pur dans
 * `core/rules/slots`; seul le chargement des repositories change de source.
 */
export async function availableOrderChangeSlotsFromRepositories(
  order: Order,
  now = new Date(),
  repositories: PortalRepositories = portalRepositories(),
): Promise<Slot[]> {
  const store = await repositories.stores.findById(order.storeId);
  if (!store) return [];

  const [timing, capacityOrders, products] = await Promise.all([
    repositories.slotRules.getTimingRules(),
    repositories.orders.listForCapacity({ storeId: order.storeId }),
    Promise.all(order.lines.map((line) => repositories.catalogue.findPlanningDataBySlug(line.slug))),
  ]);
  const basketKg = kgForBasket(order);
  const productLeadTimeHours = Math.max(
    24,
    ...order.lines.map((line, index) => {
      const product = products[index];
      const optionHours = line.options.reduce((max, option) => Math.max(max, option.extraLeadHours ?? 0), 0);
      return (product?.leadTimeHours ?? timing.leadTimes.standard) + optionHours;
    }),
  );

  /* Résoudre la zone même si la commande actuelle est en retrait : un client
   * éligible doit pouvoir basculer vers la livraison, et inversement. */
  const zone = await repositories.deliveryZones.forOrder(order);
  const modes: FulfilmentMode[] = ["pickup", "delivery"];
  const slots = await Promise.all(modes.map(async (mode) => {
    const deliveryZone = mode === "delivery" ? zone : null;
    if (mode === "delivery" && !deliveryZone) return [];
    const leadTimeHours = Math.max(productLeadTimeHours, deliveryZone?.leadTimeHours ?? 0);
    const capacity = capacityForOrders(capacityOrders, order.storeId, mode, order.reference);
    return computeSlots({
      store,
      mode,
      leadTimeHours,
      basketKg,
      timing,
      capacity,
      zone: deliveryZone ?? undefined,
      now,
      days: timing.maxDaysAhead,
    }).filter((slot) => (slot.status === "available" || slot.status === "almost-full") && slot.allowsHeavyItems);
  }));
  return slots.flat();
}

/** Revalidation F-13 à l'écriture : recharge données et capacité du repository choisi. */
export async function availableOrderChangeSlotFromRepositories(
  order: Order,
  value: string,
  now = new Date(),
  repositories: PortalRepositories = portalRepositories(),
): Promise<Slot | null> {
  const choice = parseSlotChoice(value);
  if (!choice) return null;
  const current = await availableOrderChangeSlotsFromRepositories(order, now, repositories);
  return current.find((slot) => slot.mode === choice.mode && slot.date === choice.date && slot.startTime === choice.startTime) ?? null;
}
