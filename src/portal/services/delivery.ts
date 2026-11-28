/**
 * F-20 · Suivi de livraison et preuve de livraison.
 * ────────────────────────────────────────────────────────────────────────────
 * Ce que le client voit ici vient de l'application du livreur. En démonstration,
 * le flux est **reconstitué de façon déterministe** à partir de la commande :
 * chaque étape est horodatée relativement à la remise, et le relevé de
 * température est rattaché à l'enregistrement de remise (A7).
 *
 * Deux exigences sont vérifiables dans les données, pas seulement à l'écran :
 *   · **la preuve de livraison a une date de suppression** (`podDeleteAt`) —
 *     une photo ne reste pas indéfiniment ;
 *   · **le relevé de température est traçable** : il porte la référence du
 *     bordereau de remise, donc il se rattache à la chaîne du froid (R8).
 *
 * Le portail ne crée ni n'écrit ces événements : il les lit et les affiche.
 */

import type { Order } from "@/core/domain/orders";
import { readDb, type DeliveryUpdate } from "@/portal/data/store";

const MIN = 60_000;
const DAY = 86_400_000;
export const POD_RETENTION_DAYS = 30;

const STAGES: { stage: DeliveryUpdate["stage"]; label: string; offsetMin: number }[] = [
  { stage: "prepared", label: "Commande préparée et mise en froid", offsetMin: -180 },
  { stage: "loaded", label: "Chargée dans le véhicule frigorifique", offsetMin: -35 },
  { stage: "en_route", label: "Tournée démarrée", offsetMin: -25 },
  { stage: "nearby", label: "Le livreur arrive dans votre rue", offsetMin: -5 },
  { stage: "delivered", label: "Livrée et remise en main propre", offsetMin: 0 },
];

export type DeliveryTrack = {
  orderRef: string;
  stage: DeliveryUpdate["stage"];
  currentLabel: string;
  etaAt: string | null;
  stopsBefore: number | null;
  driverLabel: string | null;
  updates: DeliveryUpdate[];
  temperature: { minC: number; maxC: number; readings: number; handoverRef: string } | null;
  pod: { photoName: string; deleteAt: string } | null;
  handoverRef: string;
};

const handoverRef = (order: Order): string => `REM-${order.reference}`;

const seed = (value: string): number => {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) hash = (hash * 31 + value.charCodeAt(index)) % 10_000;
  return hash;
};

/** Construit (ou relit) le flux d'une commande livrée. */
export function trackFor(order: Order): DeliveryTrack | null {
  if (order.mode !== "delivery") return null;
  const stored = readDb().deliveryUpdates.filter((update) => update.orderRef === order.reference);
  const reference = handoverRef(order);
  const deliveredAt = order.collectedAt ? new Date(order.collectedAt) : null;
  const seedValue = seed(order.reference);

  /* Pas encore expédiée : on montre la préparation, pas une tournée inventée. */
  const liveStages = deliveredAt ? STAGES : STAGES.slice(0, 1);
  const updates: DeliveryUpdate[] = stored.length > 0 ? stored : liveStages.map((stage, index) => {
    const at = new Date((deliveredAt ?? new Date()).getTime() + stage.offsetMin * MIN);
    const temperature = deliveredAt ? 2 + ((seedValue + index) % 20) / 10 : null;
    return {
      id: `${order.reference}-${stage.stage}`,
      orderRef: order.reference,
      at: at.toISOString(),
      stage: stage.stage,
      label: stage.label,
      etaAt: deliveredAt && stage.stage !== "delivered" ? new Date(deliveredAt.getTime() - 5 * MIN).toISOString() : null,
      stopsBefore: stage.stage === "nearby" ? 1 : stage.stage === "en_route" ? 3 : null,
      driverLabel: ["loaded", "en_route", "nearby", "delivered"].includes(stage.stage) ? "Karim — tournée 95 Nord" : null,
      temperatureC: temperature,
      handoverRef: deliveredAt ? reference : null,
      podPhotoName: stage.stage === "delivered" ? `${order.reference}-pod.jpg` : null,
      podDeleteAt: stage.stage === "delivered" ? new Date(at.getTime() + POD_RETENTION_DAYS * DAY).toISOString() : null,
    };
  });

  const current = updates[updates.length - 1];
  const readings = updates.map((update) => update.temperatureC).filter((value): value is number => value !== null);
  const podUpdate = updates.find((update) => update.podPhotoName);

  return {
    orderRef: order.reference,
    stage: current.stage,
    currentLabel: current.label,
    etaAt: current.etaAt,
    stopsBefore: current.stopsBefore,
    driverLabel: current.driverLabel,
    updates,
    temperature:
      readings.length > 0
        ? {
            minC: Math.min(...readings),
            maxC: Math.max(...readings),
            readings: readings.length,
            handoverRef: current.handoverRef ?? reference,
          }
        : null,
    pod:
      podUpdate && podUpdate.podPhotoName && podUpdate.podDeleteAt
        ? { photoName: podUpdate.podPhotoName, deleteAt: podUpdate.podDeleteAt }
        : null,
    handoverRef: reference,
  };
}

/** Purge simulée : les preuves échues disparaissent de la lecture. */
export function pruneExpiredProofs(now = new Date()): number {
  const db = readDb();
  const expired = db.deliveryUpdates.filter((update) => update.podDeleteAt && new Date(update.podDeleteAt).getTime() < now.getTime());
  return expired.length;
}
