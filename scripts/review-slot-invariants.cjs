#!/usr/bin/env node
/**
 * Invariants de F-13 et F-21 sans framework de test additionnel.
 *
 * TypeScript est transpile à la volée uniquement pour ce test métier. Toutes
 * les écritures du magasin portail sont isolées dans un dossier temporaire.
 */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "maison-annois-invariants-"));
process.env.PORTAL_DATA_DIR = DATA_DIR;
process.env.NEXT_PUBLIC_DATA_SOURCE = "mock";
process.env.TZ = "UTC";
process.chdir(ROOT);

const originalResolveFilename = Module._resolveFilename;
Module._resolveFilename = function resolveWorkspaceAlias(request, parent, isMain, options) {
  if (request.startsWith("@/")) {
    const base = path.join(ROOT, "src", request.slice(2));
    const candidate = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, path.join(base, "index.ts")].find((file) => {
      try {
        return fs.statSync(file).isFile();
      } catch {
        return false;
      }
    });
    if (!candidate) throw new Error(`Module workspace introuvable : ${request}`);
    return originalResolveFilename.call(this, candidate, parent, isMain, options);
  }
  return originalResolveFilename.call(this, request, parent, isMain, options);
};

const transpile = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const result = ts.transpileModule(source, {
    fileName: filename,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      moduleResolution: ts.ModuleResolutionKind.NodeJs,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  });
  module._compile(result.outputText, filename);
};
require.extensions[".ts"] = transpile;
require.extensions[".tsx"] = transpile;

const { resetDb, readDb, mutateDb } = require("@/portal/data/store");
const { submitReview, moderate } = require("@/portal/services/reviews");
const { REVIEW_POINTS } = require("@/portal/services/reviews-tags");
const { ordersForEmail } = require("@/portal/services/orders");
const { computeSlots, deliveryCapacityKey, pickupCapacityKey } = require("@/core/rules/slots");
const {
  availableOrderChangeSlotsFromRepositories,
  availableOrderChangeSlotFromRepositories,
  capacityForOrders,
  slotChoiceValue,
} = require("@/portal/services/order-slots");
const { createMockPortalRepositories } = require("@/portal/repositories/mock");
const { portalRepositories } = require("@/portal/repositories/factory");
const { portalOrderByReference, savePortalOrderFulfilment } = require("@/portal/services/portal-orders");
const { mockStores, mockTiming, mockDeliveryZones } = require("@/mocks/data/fulfilment");

let checks = 0;
const check = (label, condition = true) => {
  assert.ok(condition, label);
  checks += 1;
  console.log(`  ✓ ${label}`);
};

const reviewInput = (order, line, rating) => ({
  customerId: "customer-review-invariants",
  email: order.customerEmail,
  orderRef: order.reference,
  slug: line.slug,
  rating,
  title: "Retour après préparation",
  body: "La préparation était soignée et le produit correspondait à ma commande.",
  tags: [],
  anonymous: false,
});

async function main() {
try {
  resetDb();

  console.log("\nF-21 · attribution des points à la publication");
  const order = (await ordersForEmail("marie.lefevre@mail.fr")).find((candidate) => candidate.reference === "CMD-9003");
  assert.ok(order, "la commande de test CMD-9003 doit exister dans les données de démonstration");
  const [oneStarLine, fiveStarLine, rejectedLine] = order.lines;
  assert.ok(oneStarLine && fiveStarLine && rejectedLine, "CMD-9003 doit contenir trois produits de test distincts");

  const oneStar = await submitReview(reviewInput(order, oneStarLine, 1));
  check("la soumission crée un avis vérifié en attente", oneStar.ok && oneStar.review.verifiedPurchase && oneStar.review.status === "pending");
  check("la soumission ne crédite aucun point", oneStar.ok && oneStar.pointsAwarded === 0 && readDb().loyaltyEntries.length === 0);

  const missingActor = moderate(oneStar.review.id, "publish", "", "");
  check("la modération sans identité de personnel est refusée", !missingActor.ok && readDb().reviews[0].status === "pending");

  const publishedOneStar = moderate(oneStar.review.id, "publish", "", "staff:review-invariants");
  check("la publication d'un avis 1 étoile crédite 15 points", publishedOneStar.ok && publishedOneStar.pointsAwarded === REVIEW_POINTS);
  check(
    "le statut, le crédit et la trace d'audit sont enregistrés ensemble",
    readDb().reviews.find((review) => review.id === oneStar.review.id)?.status === "published" &&
      readDb().loyaltyEntries.some((entry) => entry.reason === "review" && entry.orderRef === `${order.reference}:${oneStarLine.slug}` && entry.points === REVIEW_POINTS) &&
      readDb().audit.some((entry) => entry.action === "review.published" && entry.actor === "staff:review-invariants"),
  );

  const auditCountBeforeReplay = readDb().audit.length;
  const replay = moderate(oneStar.review.id, "publish", "", "staff:review-invariants");
  check("rejouer une publication ne crédite pas deux fois", replay.ok && replay.pointsAwarded === 0 && readDb().loyaltyEntries.length === 1);
  check("le rejeu n'ajoute pas de nouvelle trace de modération", readDb().audit.length === auditCountBeforeReplay);

  const fiveStar = await submitReview(reviewInput(order, fiveStarLine, 5));
  check("la soumission d'un avis 5 étoiles reste sans crédit", fiveStar.ok && fiveStar.pointsAwarded === 0);
  const publishedFiveStar = moderate(fiveStar.review.id, "publish", "", "staff:review-invariants");
  check("la publication d'un avis 5 étoiles crédite le même montant", publishedFiveStar.ok && publishedFiveStar.pointsAwarded === REVIEW_POINTS);

  const rejected = await submitReview(reviewInput(order, rejectedLine, 3));
  assert.ok(rejected.ok);
  const shortReason = moderate(rejected.review.id, "reject", "non", "staff:review-invariants");
  check("un refus sans motif suffisant est bloqué", !shortReason.ok && readDb().reviews.find((review) => review.id === rejected.review.id)?.status === "pending");
  const rejectedResult = moderate(rejected.review.id, "reject", "Contenu hors sujet", "staff:review-invariants");
  check("un avis refusé n'ouvre aucun crédit", rejectedResult.ok && rejectedResult.pointsAwarded === 0 && readDb().loyaltyEntries.length === 2);
  check("le motif du refus est conservé", readDb().reviews.find((review) => review.id === rejected.review.id)?.rejectionReason === "Contenu hors sujet");

  const duplicate = submitReview(reviewInput(order, oneStarLine, 4));
  check("un doublon commande-produit reste refusé", !duplicate.ok);

  console.log("\nF-13 · capacités de retrait et livraison");
  const store = mockStores.find((candidate) => candidate.id === "store-sannois");
  assert.ok(store, "la boutique de test doit exister");
  const now = new Date("2026-11-02T08:00:00.000Z");
  const date = "2026-11-03"; // mardi : boutique ouverte, pas de jour férié
  const baseQuery = {
    store,
    leadTimeHours: 0,
    timing: { ...mockTiming, slotBookingCutoffMinutes: 0, maxDaysAhead: 3 },
    now,
    days: 3,
  };

  const repositories = createMockPortalRepositories();
  const noSavedAddress = await availableOrderChangeSlotsFromRepositories(order, now, repositories);
  check("aucune zone de livraison n'est inventée sans adresse enregistrée", noSavedAddress.every((slot) => slot.mode !== "delivery"));
  mutateDb((db) => {
    db.customers.push({ id: "slot-customer", email: order.customerEmail, emailNormalized: order.customerEmail.toLowerCase() });
    db.addresses.push({
      id: "slot-address",
      customerId: "slot-customer",
      postalCode: "95110",
      isDefaultDelivery: true,
    });
  });
  const withSavedAddress = await availableOrderChangeSlotsFromRepositories(order, now, repositories);
  check("une adresse enregistrée dans une zone éligible réactive les créneaux de livraison", withSavedAddress.some((slot) => slot.mode === "delivery"));
  const validPickup = withSavedAddress.find((slot) => slot.mode === "pickup");
  assert.ok(validPickup, "un créneau de retrait disponible doit exister pour le test");
  const acceptedChoice = await availableOrderChangeSlotFromRepositories(order, slotChoiceValue(validPickup), now, repositories);
  check("le service accepte un slotChoice actuellement réservable", acceptedChoice?.id === validPickup.id);
  check(
    "un slotChoice forgé hors horaires est refusé par la revalidation",
    (await availableOrderChangeSlotFromRepositories(order, "pickup|2026-11-03|07:30", now, repositories)) === null,
  );
  check(
    "un slotChoice mal formé est refusé",
    (await availableOrderChangeSlotFromRepositories(order, "pickup|demain|midi", now, repositories)) === null,
  );

  const selectedChange = {
    mode: validPickup.mode,
    slotDate: validPickup.date,
    slotStartTime: validPickup.startTime,
    slotLabel: `Retrait · ${validPickup.label}`,
    note: "créneau révisé par le test de contrat",
  };
  const savedChange = await savePortalOrderFulfilment(order.reference, selectedChange, "test:f13-contract");
  const reloadedChange = await portalOrderByReference(order.reference);
  check(
    "un créneau recalculé est sauvegardé via le repository configuré",
    portalRepositories().source === "mock" && savedChange.slotStartTime === validPickup.startTime && reloadedChange?.slotStartTime === validPickup.startTime,
  );
  check(
    "la sauvegarde F-13 conserve son acteur dans l'audit mock temporaire",
    readDb().audit.some((entry) => entry.actor === "test:f13-contract" && entry.entity === order.reference),
  );

  const pickup = computeSlots({
    ...baseQuery,
    mode: "pickup",
    basketKg: 1000,
    capacity: [{ slotKey: pickupCapacityKey(store.id, date, "10:00"), orders: store.slotCapacity.maxOrders - 1, kg: 9999 }],
  }).find((slot) => slot.date === date && slot.startTime === "10:00");
  check("le retrait applique le nombre de commandes, sans plafond de kilos", pickup?.status === "almost-full" && pickup.remaining === 1 && pickup.allowsHeavyItems);

  const localZone = mockDeliveryZones.find((zone) => zone.carrier === "coursier-local");
  assert.ok(localZone, "la zone locale de test doit exister");
  const deliveryByKg = computeSlots({
    ...baseQuery,
    mode: "delivery",
    zone: localZone,
    basketKg: 10,
    capacity: [{ slotKey: deliveryCapacityKey(store.id, date), orders: 0, kg: store.slotCapacity.maxKg - 5 }],
  }).find((slot) => slot.date === date);
  check("la livraison bloque quand le cumul des kilos dépasse le plafond", deliveryByKg?.status === "full");

  const deliveryByOrders = computeSlots({
    ...baseQuery,
    mode: "delivery",
    zone: localZone,
    basketKg: 1,
    capacity: [{ slotKey: deliveryCapacityKey(store.id, date), orders: store.slotCapacity.maxOrders, kg: 0 }],
  }).filter((slot) => slot.date === date);
  check("la livraison bloque aussi au plafond de commandes", deliveryByOrders.length === 2 && deliveryByOrders.every((slot) => slot.status === "full"));

  const dailyWindows = computeSlots({
    ...baseQuery,
    mode: "delivery",
    zone: localZone,
    basketKg: 5,
    capacity: [{ slotKey: deliveryCapacityKey(store.id, date), orders: store.slotCapacity.maxOrders - 1, kg: 20 }],
  }).filter((slot) => slot.date === date);
  check("les fenêtres de livraison d'une journée partagent la même capacité", dailyWindows.length === 2 && dailyWindows[0].remaining === dailyWindows[1].remaining);

  const activeOrder = (reference, mode, startTime, kg, status = "confirmed", storeId = store.id) => ({
    reference,
    storeId,
    mode,
    status,
    slotDate: date,
    slotStartTime: startTime,
    lines: [{ quantity: 1, estimatedGrams: kg * 1000, realGrams: null }],
  });
  const usageDelivery = capacityForOrders(
    [
      activeOrder("CMD-A", "delivery", "09:00", 6),
      activeOrder("CMD-B", "delivery", "14:00", 4),
      activeOrder("CMD-C", "delivery", "09:00", 8, "collected"),
      activeOrder("CMD-D", "delivery", "09:00", 9, "confirmed", "store-franconville"),
    ],
    store.id,
    "delivery",
  );
  check("l'agrégat serveur réunit les commandes actives de toutes les fenêtres", usageDelivery.length === 1 && usageDelivery[0].orders === 2 && usageDelivery[0].kg === 10);

  const usagePickup = capacityForOrders(
    [activeOrder("CMD-E", "pickup", "10:00", 80), activeOrder("CMD-F", "pickup", "10:00", 7, "cancelled")],
    store.id,
    "pickup",
    "CMD-E",
  );
  check("l'agrégat exclut la commande modifiée et les commandes annulées", usagePickup.length === 0);

  console.log(`\n${checks} invariants réussis.`);
} finally {
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
}
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
