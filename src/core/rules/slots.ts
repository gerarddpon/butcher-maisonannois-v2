import type { Slot, Store, TimingRules, DeliveryZone, FulfilmentMode } from "@/core/domain/fulfilment";

/* ────────────────────────────────────────────────────────────────────────────
 * CALCUL DES CRÉNEAUX — fonction pure, partagée boutique / back-office.
 *
 * Disponibilité = horaires boutique
 *               − fermetures et jours fériés
 *               − délai du panier le plus lent
 *               − heure limite de commande
 *               − capacité restante du créneau (retrait : commandes;
 *                 livraison : commandes + kilos)
 * ──────────────────────────────────────────────────────────────────────── */

/** Détection simple des jours fériés français (années courantes). */
const EASTER_OFFSETS: Record<number, string> = {
  2026: "2026-04-06", 2027: "2027-03-29", 2028: "2028-04-17",
};

export const frenchHolidays = (year: number): string[] => [
  `${year}-01-01`, `${year}-05-01`, `${year}-05-08`, `${year}-07-14`,
  `${year}-08-15`, `${year}-11-01`, `${year}-11-11`, `${year}-12-25`,
  EASTER_OFFSETS[year] ?? "",
  `${year}-12-24`, `${year}-12-26`,
].filter(Boolean);

export type SlotCapacityUsage = { slotKey: string; orders: number; kg: number };

/** Clé partagée par le calcul de disponibilité et les réservations serveur. */
export const pickupCapacityKey = (storeId: string, date: string, startTime: string) =>
  `${storeId}-${date}-${startTime}`;

/** Les tournées de livraison sont agrégées par boutique et jour. */
export const deliveryCapacityKey = (storeId: string, date: string) => `${storeId}-${date}-delivery`;

export type SlotQuery = {
  store: Store;
  mode: FulfilmentMode;
  /** Délai du panier, en heures (0 = catalogue vide → délai standard). */
  leadTimeHours: number;
  /** Poids total estimé du panier, en kilos. */
  basketKg: number;
  timing: TimingRules;
  capacity: SlotCapacityUsage[];
  zone?: DeliveryZone;
  now: Date;
  /** Nombre de jours à proposer. */
  days?: number;
};

const pad = (n: number) => String(n).padStart(2, "0");
const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const fromMinutes = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Libellé court : « sam. 31 oct. » */
const shortDate = (d: Date): string =>
  d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });

const labelRange = (hhmm: string) => hhmm.replace(":", "h");

export function computeSlots(query: SlotQuery): Slot[] {
  const { store, mode, leadTimeHours, timing, capacity, zone, now } = query;
  const configuredDays = timing.maxDaysAhead > 0 ? timing.maxDaysAhead : 8;
  const requestedDays = query.days ?? configuredDays;
  const dayCount = Math.min(configuredDays, Math.max(0, Math.floor(requestedDays)));
  const slots: Slot[] = [];
  const holidayYears = new Set<number>([now.getFullYear(), new Date(now.getTime() + dayCount * 86_400_000).getFullYear()]);
  const holidays = new Set([...holidayYears].flatMap((year) => frenchHolidays(year)));
  const safeBasketKg = Number.isFinite(query.basketKg) && query.basketKg >= 0 ? query.basketKg : Number.POSITIVE_INFINITY;
  const safeLeadTimeHours = Number.isFinite(leadTimeHours) ? Math.max(0, leadTimeHours) : 0;
  const minimumCutoffHours = Math.max(0, timing.slotBookingCutoffMinutes / 60);
  const earliest = new Date(now.getTime() + Math.max(safeLeadTimeHours, minimumCutoffHours) * 3600 * 1000);

  for (let offset = 0; offset < dayCount; offset += 1) {
    const day = new Date(now);
    day.setDate(day.getDate() + offset);
    day.setHours(0, 0, 0, 0);
    const dateKey = isoDate(day);

    if (holidays.has(dateKey)) continue;

    if (mode === "pickup") {
      const hours = store.hours.find((h) => h.weekday === day.getDay());
      if (!hours || hours.open === "Fermé" || hours.close === "Fermé") continue;
      const opensAt = toMinutes(hours.open);
      const closesAt = toMinutes(hours.close);
      if (!Number.isFinite(opensAt) || !Number.isFinite(closesAt) || closesAt <= opensAt) continue;

      window: for (let m = opensAt; m + 30 <= closesAt; m += 30) {
        const start = fromMinutes(m);
        const end = fromMinutes(m + 30);
        const breakFrom = hours.breakFrom ? toMinutes(hours.breakFrom) : null;
        const breakTo = hours.breakTo ? toMinutes(hours.breakTo) : null;
        if (breakFrom !== null && breakTo !== null && m < breakTo && m + 30 > breakFrom) continue window;

        const slotDate = new Date(day);
        slotDate.setHours(Math.floor(m / 60), m % 60, 0, 0);
        const key = pickupCapacityKey(store.id, dateKey, start);
        const used = capacity.find((entry) => entry.slotKey === key) ?? { orders: 0, kg: 0 };
        const remaining = Math.max(0, store.slotCapacity.maxOrders - used.orders);

        let status: Slot["status"] = "available";
        let reason: string | undefined;

        if (slotDate < earliest) {
          status = "unavailable";
          reason =
            safeLeadTimeHours >= 72
              ? "Préparation 72 h : premier créneau possible à cette date"
              : safeLeadTimeHours >= 24
                ? "Découpe sur mesure : préparation 24 h"
                : "Délai de préparation insuffisant";
        } else if (remaining === 0) {
          /* Le retrait est dimensionné par le nombre de commandes, pas par le
           * poids cumulé. Le poids d'une grosse pièce ne bloque pas ce mode. */
          status = "full";
          reason = "Créneau complet";
        } else if (remaining <= 2) {
          status = "almost-full";
        }

        slots.push({
          id: `${store.id}:${dateKey}:${start}`,
          storeId: store.id,
          mode,
          kind: "pickup",
          date: dateKey,
          startTime: start,
          endTime: end,
          label: `${shortDate(day)} · ${labelRange(start)} – ${labelRange(end)}`,
          shortLabel: labelRange(start),
          status,
          remaining,
          capacity: store.slotCapacity.maxOrders,
          reason,
          cutoffAt: new Date(slotDate.getTime() - safeLeadTimeHours * 3600 * 1000).toISOString(),
          leadTimeHours: safeLeadTimeHours,
          allowsHeavyItems: true,
        });
        if (remaining === 0) continue window;
      }
      continue;
    }

    // Livraison : les fenêtres d'une tournée partagent les capacités du jour.
    if (zone && !zone.deliveryDays.includes(day.getDay() as never)) continue;
    const key = deliveryCapacityKey(store.id, dateKey);
    const used = capacity.find((entry) => entry.slotKey === key) ?? { orders: 0, kg: 0 };
    const orderCapacity = store.slotCapacity.maxOrders;
    const remaining = Math.max(0, orderCapacity - used.orders);
    const kgLeft = Math.max(0, store.slotCapacity.maxKg - used.kg);
    const windows = zone?.windows ?? [{ startTime: "08:00", endTime: "13:00", label: "Matinée" }];

    for (const window of windows) {
      const startMinutes = toMinutes(window.startTime);
      if (!Number.isFinite(startMinutes)) continue;
      const slotDate = new Date(day);
      slotDate.setHours(Math.floor(startMinutes / 60), startMinutes % 60, 0, 0);
      if (slotDate < earliest) continue;

      const zoneAllowsBasket = safeBasketKg <= (zone?.maxWeightKg ?? 30);
      let status: Slot["status"] = "available";
      let reason: string | undefined;
      if (!zoneAllowsBasket) {
        status = "unavailable";
        reason = `Le poids dépasse la limite de livraison (${zone?.maxWeightKg ?? 30} kg).`;
      } else if (remaining === 0 || kgLeft < safeBasketKg) {
        status = "full";
        reason = remaining === 0 ? "Tournée complète" : "Capacité de livraison en kilos atteinte";
      } else if (remaining <= 2) {
        status = "almost-full";
      }

      slots.push({
        id: `${store.id}:${dateKey}:${window.startTime}`,
        storeId: store.id,
        mode: "delivery",
        kind: zone?.carrier === "chronofresh" ? "delivery-day" : "delivery-window",
        date: dateKey,
        startTime: window.startTime,
        endTime: window.endTime,
        label: `${shortDate(day)} · ${window.label}`,
        shortLabel: window.label,
        status,
        remaining,
        capacity: orderCapacity,
        reason,
        cutoffAt: new Date(slotDate.getTime() - safeLeadTimeHours * 3600 * 1000).toISOString(),
        leadTimeHours: safeLeadTimeHours,
        allowsHeavyItems: zoneAllowsBasket,
      });
    }
  }

  return slots;
}

/** Premier créneau réellement disponible — sert au calcul de délai affiché. */
export const firstAvailableSlot = (slots: Slot[]): Slot | undefined =>
  slots.find((s) => s.status === "available" || s.status === "almost-full");

/** Regroupement par jour pour l'affichage calendrier. */
export const groupSlotsByDay = (slots: Slot[]): { date: string; label: string; slots: Slot[] }[] => {
  const map = new Map<string, Slot[]>();
  slots.forEach((slot) => {
    const list = map.get(slot.date) ?? [];
    list.push(slot);
    map.set(slot.date, list);
  });
  return [...map.entries()].map(([date, list]) => ({
    date,
    label: list[0]?.label.split(" · ")[0] ?? date,
    slots: list,
  }));
};
