import type { ID } from "./catalog";

export type FulfilmentMode = "pickup" | "delivery";

export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 0;

export type OpeningHours = {
  /** 0 = dimanche … 6 = samedi */
  weekday: Weekday;
  label: string;
  /** "08:00" */
  open: string;
  close: string;
  /** Pause déjeuner éventuelle. */
  breakFrom?: string;
  breakTo?: string;
};

export type Store = {
  id: ID;
  slug: string;
  name: string;
  shortName: string;
  type: "boutique" | "atelier";
  address: { line1: string; postalCode: string; city: string };
  phone: string;
  email: string;
  hours: OpeningHours[];
  /** Coordonnées pour la carte. */
  geo: { lat: number; lng: number };
  distanceKm?: number;
  services: string[];
  pickupInstructions: string;
  parking: string;
  specialties: string[];
  image: string;
  /** Statut calculé côté service à partir des horaires. */
  openNow?: boolean;
  closingLabel?: string;
  /** Phrase d'état prêt à afficher : « Fermé · ouvre mardi à 8h ». */
  statusLabel?: string;
  /** Capacité maximale de commandes par créneau de 30 min. */
  slotCapacity: { maxOrders: number; maxKg: number };
  /** Zone de livraison locale (courses réfrigérées). */
  localDeliveryPostcodes?: string[];
};

export type SlotKind = "pickup" | "delivery-window" | "delivery-day";

export type SlotStatus = "available" | "almost-full" | "full" | "unavailable";

export type Slot = {
  id: string;
  storeId: ID;
  mode: FulfilmentMode;
  kind: SlotKind;
  /** ISO date (YYYY-MM-DD) du créneau. */
  date: string;
  startTime: string;
  endTime: string;
  /** Libellé prêt à afficher : « sam. 14 déc. · 10h30 – 11h00 ». */
  label: string;
  shortLabel: string;
  status: SlotStatus;
  remaining: number;
  capacity: number;
  /** Motif lisible en cas d'indisponibilité (« Fermé », « Atelier complet »). */
  reason?: string;
  /** Date limite de commande pour ce créneau (ISO). */
  cutoffAt: string;
  /** Délai de préparation appliqué, en heures. */
  leadTimeHours: number;
  /** Le créneau accepte-t-il les grosses pièces / méchouis ? */
  allowsHeavyItems: boolean;
};

export type DeliveryZone = {
  id: ID;
  label: string;
  postcodes: string[];
  carrier: "chronofresh" | "coursier-local" | "retrait";
  /** Frais fixes en centimes. */
  feeCents: number;
  /** Seuil de gratuité, en centimes (0 = jamais offert). */
  freeAboveCents: number;
  /** Jours de livraison proposés. */
  deliveryDays: Weekday[];
  /** Fenêtres horaires proposées pour ce transporteur. */
  windows: { startTime: string; endTime: string; label: string }[];
  leadTimeHours: number;
  coldChainHours: number;
  maxWeightKg: number;
  description: string;
};

export type TimingRules = {
  /** Délais standard par classe de produit (heures). */
  leadTimes: {
    standard: number;
    customCut: number;
    heavyRoast: number;
    exception: number;
    eventOrder: number;
  };
  /** Heure limite de commande pour une préparation le lendemain. */
  cutoffHour: number;
  /** Heure limite d'expédition Chronofresh. */
  shipmentCutoffHour: number;
  /** Heure limite passée laquelle un créneau du jour est retiré. */
  slotBookingCutoffMinutes: number;
  /** Durée de conservation d'une commande prête avant retour en stock (h). */
  pickupHoldHours: number;
  /** Délai de grâce avant de marquer un no-show (h). */
  noShowGraceHours: number;
  /** Fenêtre maximale de réservation à l'avance (jours). */
  maxDaysAhead: number;
};

export type FulfilmentSelection = {
  mode: FulfilmentMode;
  storeId?: ID;
  slotId?: string;
  /** Code postal saisi pour la livraison. */
  postcode?: string;
  zoneId?: ID;
  /** Rappel de l'affichage : « Retrait · Boutique de Sannois · sam. 14 déc. 10h30 ». */
  label?: string;
  /** Renseigné dès que le client a confirmé son choix. */
  confirmed: boolean;
};
