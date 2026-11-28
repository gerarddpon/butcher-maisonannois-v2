import { http, simulateLatency } from "./http/client";
import { isMock } from "@/core/config/env";
import type { DeliveryZone, FulfilmentMode, Slot, Store, TimingRules } from "@/core/domain/fulfilment";
import { mockDeliveryZones, mockStores, mockTiming } from "@/mocks/data/fulfilment";
import { computeSlots, deliveryCapacityKey, pickupCapacityKey } from "@/core/rules/slots";

export type SlotRequest = {
  storeId: string;
  mode: FulfilmentMode;
  postcode?: string;
  leadTimeHours: number;
  basketKg: number;
  days?: number;
};

export interface FulfilmentService {
  getStores(): Promise<Store[]>;
  getStore(slugOrId: string): Promise<Store | null>;
  getTimingRules(): Promise<TimingRules>;
  getDeliveryZones(): Promise<DeliveryZone[]>;
  resolveZone(postcode: string): Promise<DeliveryZone | null>;
  getSlots(request: SlotRequest): Promise<Slot[]>;
}

const isOpenNow = (store: Store, now = new Date()): boolean => {
  const today = store.hours.find((h) => h.weekday === now.getDay());
  if (!today || today.open === "Fermé") return false;
  const minutes = now.getHours() * 60 + now.getMinutes();
  const open = Number(today.open.slice(0, 2)) * 60 + Number(today.open.slice(3, 5));
  const close = Number(today.close.slice(0, 2)) * 60 + Number(today.close.slice(3, 5));
  return minutes >= open && minutes < close;
};

/* ── Statut d'ouverture : une phrase, pas un point ────────────────────────
 * L'audit relève que trois pages affichaient « Fermé » — un point gris et un
 * mot — sans jamais dire quand la boutique rouvre. Le client doit pouvoir
 * décider tout de suite : « j'appelle demain matin » ou « je commande, je
 * passerai samedi ». On calcule donc, côté service, l'état ET le prochain
 * moment utile, à partir des horaires publiés — source unique, comme pour
 * les créneaux. Aucune page ne recompose la phrase dans son coin.
 *
 *   « Ouvert · ferme à 19h30 »
 *   « Fermé · ouvre mardi à 8h »
 *   « Fermé · ouvre dans 40 minutes » (le cas qui compte au comptoir)
 */
const dayLabel = (weekday: number) =>
  ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"][weekday % 7];

const timeLabel = (hhmm: string) => hhmm.replace(":00", "h").replace(":", "h");

/* ── CNT-03 · le statut Ouvert/Fermé, et de QUI il parle ──────────────────
 *
 * L'audit reprochait au site d'afficher un statut d'ouverture sans dire à
 * quelle boutique il se rapporte — « trois horaires concurrents » sur une
 * même page. Vérifié : le défaut n'existe pas ici, et la raison pour laquelle
 * il ne peut pas exister mérite d'être écrite, sinon quelqu'un le
 * « simplifiera » un jour.
 *
 * Ce statut n'est pas une constante : il est CALCULÉ, par boutique, à partir
 * de SES horaires (ouverture, fermeture, coupure méridienne, jour fermé) et
 * de l'heure courante. Il ne peut donc pas y avoir un drapeau global qui
 * contredise le tableau d'horaires juste en dessous — les deux sortent de la
 * même donnée. Il est de plus toujours rendu DANS le bloc qui nomme la
 * boutique (`stores-page`, `fulfilment-panel`, `home-sections`), jamais dans
 * un en-tête général : un statut n'a de sens qu'accolé à un lieu.
 *
 * Le libellé est actionnable plutôt que binaire — « Fermé · ouvre dans 25
 * minutes », « Ouvert · ferme à 19h30 » : on ne dit pas seulement l'état, on
 * dit ce qu'il permet de décider. Et il est honnête sur l'incertitude : la
 * coupure méridienne est traitée comme une fermeture, pas comme une
 * ouverture, parce que c'est ce que voit le client devant la porte.
 */
function openStatus(store: Store): { openNow: boolean; statusLabel: string } {
  const now = new Date();
  const day = now.getDay();
  const minutes = now.getHours() * 60 + now.getMinutes();
  const toMin = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    return h * 60 + m;
  };

  const today = store.hours.find((h) => h.weekday === day);
  if (today && today.open !== "Fermé") {
    const opens = toMin(today.open);
    const closes = toMin(today.close);
    const breakFrom = today.breakFrom ? toMin(today.breakFrom) : null;
    const breakTo = today.breakTo ? toMin(today.breakTo) : null;

    if (minutes < opens) {
      const wait = opens - minutes;
      return {
        openNow: false,
        statusLabel: wait <= 90 ? `Fermé · ouvre dans ${wait} minutes` : `Fermé · ouvre aujourd’hui à ${timeLabel(today.open)}`,
      };
    }
    if (breakFrom !== null && breakTo !== null && minutes >= breakFrom && minutes < breakTo) {
      return { openNow: false, statusLabel: `Fermé · réouvre à ${timeLabel(today.breakTo!)}` };
    }
    if (minutes < closes) {
      const left = closes - minutes;
      return {
        openNow: true,
        statusLabel: left <= 60 ? `Ouvert · ferme dans ${left} minutes` : `Ouvert · ferme à ${timeLabel(today.close)}`,
      };
    }
  }

  /* Fermé pour aujourd'hui : on cherche le prochain jour ouvré, sur sept jours. */
  for (let offset = 1; offset <= 7; offset += 1) {
    const weekday = (day + offset) % 7;
    const slot = store.hours.find((h) => h.weekday === weekday);
    if (slot && slot.open !== "Fermé") {
      const when = offset === 1 ? "demain" : dayLabel(weekday);
      return { openNow: false, statusLabel: `Fermé · ouvre ${when} à ${timeLabel(slot.open)}` };
    }
  }
  return { openNow: false, statusLabel: "Fermé" };
}

const hydrateStore = (store: Store): Store => {
  const status = openStatus(store);
  const today = store.hours.find((h) => h.weekday === new Date().getDay());
  return {
    ...store,
    openNow: status.openNow,
    closingLabel: today && today.open !== "Fermé" ? today.close : undefined,
    statusLabel: status.statusLabel,
  };
};

/* Occupation simulée : le back-office renverrait les réservations réelles.
 * On marque quelques créneaux comme presque pleins / complets pour que les
 * états d'interface soient démontrables. */
const mockCapacity = (day: string): { slotKey: string; orders: number; kg: number }[] => [
  { slotKey: pickupCapacityKey("store-sannois", day, "10:00"), orders: 6, kg: 70 },
  { slotKey: pickupCapacityKey("store-sannois", day, "10:30"), orders: 8, kg: 90 },
  { slotKey: pickupCapacityKey("store-sannois", day, "17:30"), orders: 7, kg: 82 },
  /* Les deux tournées de livraison d'un jour partagent leurs plafonds. */
  { slotKey: deliveryCapacityKey("store-sannois", day), orders: 6, kg: 70 },
];

const mockFulfilmentService: FulfilmentService = {
  async getStores() {
    await simulateLatency(120);
    return mockStores.map(hydrateStore);
  },
  async getStore(slugOrId) {
    await simulateLatency(80);
    const found = mockStores.find((s) => s.slug === slugOrId || s.id === slugOrId);
    return found ? hydrateStore(found) : null;
  },
  async getTimingRules() {
    await simulateLatency(40);
    return mockTiming;
  },
  async getDeliveryZones() {
    await simulateLatency(60);
    return mockDeliveryZones;
  },
  async resolveZone(postcode) {
    await simulateLatency(220);
    const clean = postcode.trim();
    const local = mockDeliveryZones.find((z) => z.postcodes.includes(clean));
    if (local) return local;
    if (/^\d{5}$/.test(clean)) {
      const national = mockDeliveryZones.find((z) => z.carrier === "chronofresh");
      return national ?? null;
    }
    return null;
  },
  async getSlots({ storeId, mode, leadTimeHours, basketKg, days }) {
    await simulateLatency(180);
    const store = mockStores.find((s) => s.id === storeId) ?? mockStores[0]!;
    const now = new Date();
    const capacity = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((offset) => {
      const day = new Date(now);
      day.setDate(day.getDate() + offset);
      const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
      return mockCapacity(key);
    });
    return computeSlots({
      store,
      mode,
      leadTimeHours,
      basketKg,
      timing: mockTiming,
      capacity,
      zone: mockDeliveryZones[0],
      now,
      days,
    });
  },
};

const apiFulfilmentService: FulfilmentService = {
  getStores: () => http<Store[]>("/stores"),
  getStore: (id) => http<Store>(`/stores/${id}`),
  getTimingRules: () => http<TimingRules>("/settings/timing"),
  getDeliveryZones: () => http<DeliveryZone[]>("/delivery-zones"),
  resolveZone: (postcode) => http<DeliveryZone>(`/delivery-zones/resolve?postcode=${postcode}`),
  getSlots: (request) =>
    http<Slot[]>("/slots", { method: "POST", body: request }),
};

export const fulfilmentService: FulfilmentService = isMock ? mockFulfilmentService : apiFulfilmentService;
