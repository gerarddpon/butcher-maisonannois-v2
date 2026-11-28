import { env } from "@/core/config/env";
import type { Store, DeliveryZone, TimingRules } from "@/core/domain/fulfilment";

/* Horaires, capacités et zones : ce sont des données de configuration,
 * poussées par le back-office. Rien n'est figé dans les composants. */

const pick = (values: string[]) => values;

export const mockStores: Store[] = [
  {
    id: "store-sannois",
    slug: "sannois",
    name: "Maison Annois — Sannois",
    shortName: "Boutique de Sannois",
    type: "boutique",
    address: { line1: "12 rue du Marché", postalCode: "95110", city: "Sannois" },
    /* Le numéro de la boutique DÉRIVE de la configuration : même règle que
     * partout ailleurs (« aucune valeur commerciale en dur »). Un magasin
     * peut avoir sa propre ligne ; tant qu'il n'en a pas, il affiche celle de
     * la Maison — et changer `NEXT_PUBLIC_BRAND_PHONE` change les dix. */
    phone: env.brand.phone,
    email: "sannois@maison-annois.fr",
    hours: [
      { weekday: 1, label: "Lundi", open: "Fermé", close: "Fermé" },
      { weekday: 2, label: "Mardi", open: "08:00", close: "19:30" },
      { weekday: 3, label: "Mercredi", open: "08:00", close: "19:30" },
      { weekday: 4, label: "Jeudi", open: "08:00", close: "19:30" },
      { weekday: 5, label: "Vendredi", open: "08:00", close: "19:30" },
      { weekday: 6, label: "Samedi", open: "08:00", close: "19:30" },
      { weekday: 0, label: "Dimanche", open: "08:00", close: "12:30" },
    ],
    geo: { lat: 48.9706, lng: 2.2571 },
    distanceKm: 1.2,
    services: ["Click & Collect", "Comptoir de retrait dédié", "Abattoir de volailles", "Parking gratuit 30 min"],
    pickupInstructions:
      "Entrez par la porte de droite (celle du milieu de la vitrine n'est pas automatisée). Le comptoir Click & Collect est au fond à gauche : présentez votre QR code, un boucher vous remet votre commande à la bonne température.",
    parking: "Parking gratuit de la place du Marché, à 40 m (30 min gratuites).",
    specialties: ["Cave de maturation sur os", "Abattoir de volailles sur place", "Charcuterie maison"],
    image: "/images/produits/cote-de-boeuf.jpg",
    slotCapacity: { maxOrders: 8, maxKg: 90 },
    localDeliveryPostcodes: pick(["95110", "95120", "95130", "95100", "95220"]),
  },
  {
    id: "store-franconville",
    slug: "franconville",
    name: "Maison Annois — Franconville",
    shortName: "Boutique de Franconville",
    type: "boutique",
    address: { line1: "3 bis avenue du Général Leclerc", postalCode: "95130", city: "Franconville" },
    phone: "01 39 47 12 13",
    email: "franconville@maison-annois.fr",
    hours: [
      { weekday: 1, label: "Lundi", open: "Fermé", close: "Fermé" },
      { weekday: 2, label: "Mardi", open: "08:30", close: "19:45" },
      { weekday: 3, label: "Mercredi", open: "08:30", close: "19:45" },
      { weekday: 4, label: "Jeudi", open: "08:30", close: "19:45" },
      { weekday: 5, label: "Vendredi", open: "08:30", close: "19:45" },
      { weekday: 6, label: "Samedi", open: "08:00", close: "20:00" },
      { weekday: 0, label: "Dimanche", open: "08:00", close: "13:00" },
    ],
    geo: { lat: 48.9846, lng: 2.2356 },
    distanceKm: 4.8,
    services: ["Click & Collect", "Livraison locale réfrigérée", "Parking commerçant"],
    pickupInstructions:
      "Le comptoir de retrait est à droite en entrant. Pour les commandes de plus de 5 kg, présentez-vous au service découpe, un boucher vous accompagnera.",
    parking: "Parking du marché couvert, 2 h gratuites avec ticket validé.",
    specialties: ["Comptoir traiteur", "Volaille découpée minute", "Colis famille"],
    image: "/images/produits/roti-veau.jpg",
    slotCapacity: { maxOrders: 6, maxKg: 60 },
    localDeliveryPostcodes: pick(["95130", "95110", "95230", "95140"]),
  },
  {
    id: "store-ermont",
    slug: "ermont",
    name: "Maison Annois — Ermont",
    shortName: "Boutique d'Ermont",
    type: "boutique",
    address: { line1: "27 rue du Général Leclerc", postalCode: "95120", city: "Ermont" },
    phone: "01 39 47 12 14",
    email: "ermont@maison-annois.fr",
    hours: [
      { weekday: 1, label: "Lundi", open: "Fermé", close: "Fermé" },
      { weekday: 2, label: "Mardi", open: "Fermé", close: "Fermé" },
      { weekday: 3, label: "Mercredi", open: "08:00", close: "19:00" },
      { weekday: 4, label: "Jeudi", open: "08:00", close: "19:00" },
      { weekday: 5, label: "Vendredi", open: "08:00", close: "19:00" },
      { weekday: 6, label: "Samedi", open: "08:00", close: "19:00" },
      { weekday: 0, label: "Dimanche", open: "08:30", close: "12:00" },
    ],
    geo: { lat: 48.9905, lng: 2.2581 },
    distanceKm: 2.9,
    services: ["Click & Collect", "Retrait le matin uniquement"],
    pickupInstructions:
      "Boutique de quartier : le retrait se fait au comptoir, présentez votre QR code ou votre nom. Le samedi matin est très fréquenté, privilégiez 10h–11h.",
    parking: "Stationnement gratuit en épi devant la boutique (20 min).",
    specialties: ["Spécialités de saison", "Petites quantités à la coupe"],
    image: "/images/produits/gigot-agneau.jpg",
    slotCapacity: { maxOrders: 4, maxKg: 35 },
  },
];

export const mockTiming: TimingRules = {
  leadTimes: {
    standard: 2,        // produits sur stock : 2 h si commande avant l'heure limite
    customCut: 24,      // découpe sur mesure, rôti ficelé
    heavyRoast: 24,     // > 1,5 kg
    exception: 48,      // Wagyu, Ibérique, maturé
    eventOrder: 72,     // agneau entier, méchoui
  },
  cutoffHour: 18,             // après 18h, rien avant 10h le lendemain
  shipmentCutoffHour: 13,     // Chronofresh enlève à 14h
  slotBookingCutoffMinutes: 90,
  pickupHoldHours: 24,
  noShowGraceHours: 4,
  maxDaysAhead: 30,
};

export const mockDeliveryZones: DeliveryZone[] = [
  {
    id: "zone-local-95",
    label: "Livraison locale réfrigérée · Val-d'Oise",
    postcodes: ["95110", "95120", "95130", "95100", "95220", "95230", "95140", "95150"],
    carrier: "coursier-local",
    feeCents: 590,
    freeAboveCents: 9900,
    deliveryDays: [2, 3, 4, 5, 6],
    windows: [
      { startTime: "09:00", endTime: "12:00", label: "Matinée (9h–12h)" },
      { startTime: "14:00", endTime: "18:00", label: "Après-midi (14h–18h)" },
    ],
    leadTimeHours: 24,
    coldChainHours: 6,
    maxWeightKg: 20,
    description:
      "Notre coursier réfrigéré livre lui-même dans le Val-d'Oise. Vous êtes prévenu par SMS 30 minutes avant, et si vous êtes absent nous laissons la caisse isotherme dans votre hall si l'accès est sécurisé.",
  },
  {
    id: "zone-chronofresh-fr",
    label: "Livraison réfrigérée Chronofresh · France métropolitaine",
    postcodes: ["*"],
    carrier: "chronofresh",
    feeCents: 1290,
    freeAboveCents: 9900,
    deliveryDays: [2, 3, 4, 5, 6],
    windows: [{ startTime: "08:00", endTime: "13:00", label: "Matinée (8h–13h)" }],
    leadTimeHours: 24,
    coldChainHours: 48,
    maxWeightKg: 30,
    description:
      "Colis isotherme, plaques eutectiques, température garantie 0–4 °C pendant 48 h. Expédition la veille de votre créneau, livraison du mardi au samedi matin. Le numéro de suivi vous est envoyé par SMS.",
  },
];
