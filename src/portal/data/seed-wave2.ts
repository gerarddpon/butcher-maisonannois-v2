/**
 * Jeu de démonstration — vagues S6/S7 (F-15 → F-21).
 * ────────────────────────────────────────────────────────────────────────────
 * Séparé du seed principal pour rester lisible : ce bloc ne crée pas de compte,
 * il **alimente** la cliente de démonstration en faits vérifiables, sans quoi
 * les écrans de la vague 2 seraient vides et donc invérifiables :
 *
 *   · une carte cadeau achetée dans CMD-9001 puis partiellement utilisée sur
 *     CMD-9003 — la réconciliation (initial + mouvements = solde) a de quoi
 *     s'exercer ;
 *   · une carte cadeau **non attribuée**, pour le parcours « ajouter une carte » ;
 *   · des points adossés aux deux commandes remises, avec leur date d'expiration ;
 *   · un bon de 5 € dont le fondement est écrit (geste commercial sur retard) ;
 *   · deux préférences d'atelier, pour que la vitrine ait quelque chose à
 *     pré-remplir (F-16).
 *
 * Aucun de ces objets n'est « offert » par le portail : chacun est rattaché à une
 * commande, une réclamation ou une date, et le lien est affiché à l'écran.
 */

import { randomUUID } from "node:crypto";
import { mutateDb, readDb, type ClaimPhoto, type GiftCard } from "./store";
import { portalDemoOrders } from "./demo-orders";
import { lotForLine } from "./traceability";

const DAY = 86_400_000;

const at = (daysAgo: number): string => new Date(Date.now() - daysAgo * DAY).toISOString();
const inDays = (days: number): string => new Date(Date.now() + days * DAY).toISOString();

export function seedWaveTwo(customerId: string): void {
  const existing = readDb();
  if (existing.giftCards.length > 0) return;

  const collected = portalDemoOrders.find((order) => order.reference === "CMD-9001");
  const delivered = portalDemoOrders.find((order) => order.reference === "CMD-9003");

  /* ── Cartes cadeaux ─────────────────────────────────────────────────────── */
  const purchased: GiftCard = {
    id: randomUUID(),
    code: "MA-CADEAU-50",
    customerId,
    initialCents: 5000,
    balanceCents: 3720,
    issuedAt: collected?.createdAt ?? at(9),
    expiresAt: null,
    /* `initialCents` est le montant de l'émission ; les mouvements ne
     * comptent que les utilisations. La réconciliation est donc
     * `initial + Σ mouvements = solde` — l'émission n'est pas un mouvement,
     * sinon elle serait comptée deux fois. */
    transactions: [
      { at: delivered?.collectedAt ?? at(6), amountCents: -1280, orderRef: "CMD-9003", label: "Solde réglé par carte cadeau sur la commande CMD-9003" },
    ],
  };

  const offered: GiftCard = {
    id: randomUUID(),
    code: "MA-AMIS-30",
    customerId: null,
    initialCents: 3000,
    balanceCents: 3000,
    issuedAt: at(12),
    expiresAt: inDays(300),
    transactions: [],
  };

  /* ── Points ─────────────────────────────────────────────────────────────── */
  const points: { points: number; orderRef: string; at: string }[] = [
    { points: 68, orderRef: "CMD-9001", at: collected?.collectedAt ?? at(3) },
    { points: 62, orderRef: "CMD-9003", at: delivered?.collectedAt ?? at(6) },
  ];

  mutateDb((db) => {
    db.giftCards.push(purchased, offered);

    for (const entry of points) {
      db.loyaltyEntries.push({
        id: randomUUID(),
        customerId,
        at: entry.at,
        points: entry.points,
        reason: "order",
        orderRef: entry.orderRef,
        /* Les points expirent : la date est publiée, pas cachée. */
        expiresAt: new Date(new Date(entry.at).getTime() + 730 * DAY).toISOString(),
      });
    }

    db.vouchers.push({
      id: randomUUID(),
      customerId,
      code: "BON-RETARD-5",
      label: "Geste commercial — retard de tournée",
      amountCents: 500,
      /* Fondement enregistré : sans lui, le bon n'aurait pas été émis (F-18). */
      basis: "Réclamation sur la commande CMD-9003 : tournée arrivée 45 min après le créneau, geste validé par le service client.",
      issuedAt: at(5),
      expiresAt: inDays(360),
      usedAt: null,
      usedOrderRef: null,
    });

    db.butcheryPreferences.push(
      {
        id: randomUUID(),
        customerId,
        slug: "cote-de-boeuf-maturee-28-jours",
        thicknessMm: 25,
        trim: "parée",
        boneless: false,
        minceGrindMm: null,
        portionGrams: null,
        roastTying: "ficelée",
        packaging: "papier",
        isothermalCrates: 0,
        bonesForStock: true,
        detailedLabel: true,
        note: "Deux tranches de 2,5 cm, os conservé pour le bouillon. Cuisson saignante.",
        updatedAt: at(4),
      },
      {
        id: randomUUID(),
        customerId,
        slug: "roti-de-veau-fermier",
        thicknessMm: null,
        trim: "sans gras",
        boneless: true,
        minceGrindMm: null,
        portionGrams: 1200,
        roastTying: "ficelée",
        packaging: "sous-vide",
        isothermalCrates: 0,
        bonesForStock: false,
        detailedLabel: true,
        note: "Ficelé serré, paré sans gras : le rôti doit tenir à la découpe.",
        updatedAt: at(4),
      },
    );

    db.audit.push({
      id: randomUUID(),
      at: new Date().toISOString(),
      actor: "system",
      action: "seed.wave_two",
      entity: customerId,
      detail: "Carte cadeau réconciliée, points de commande, bon motivé, préférences d'atelier",
    });

    /* ══ QUATRE DOSSIERS, QUATRE ÉTATS ═════════════════════════════════════
     * La capture 7 montre une table où cohabitent « En cours d'analyse » et
     * « Résolu – Avoir émis ». Notre démonstration n'en avait qu'un, au
     * premier état : les trois autres branches de l'écran de dossier
     * (analyse, résolution avec avoir, refus) n'étaient donc **montrables
     * nulle part** — ni pour le comité, ni pour la recette.
     *
     * On sème les quatre. Chacun porte son `history`, donc chaque étape est
     * datée : c'est ce qui permet de vérifier la correction du défaut V-33
     * sans attendre qu'un vrai dossier bouge.
     *
     * Les statuts sont écrits ici, en données, et non par des appels de
     * service : un semis ne doit pas dépendre de l'ordre d'exécution de ses
     * propres effets.
     */
    const claimLines = (orderRef: string) =>
      portalDemoOrders.find((order) => order.reference === orderRef)?.lines[0];
    const first9001 = claimLines("CMD-9001");
    const first9003 = claimLines("CMD-9003");
    const first9002 = claimLines("CMD-9002");

    const base = {
      email: "marie.lefevre@mail.fr",
      customerId,
      recallId: null,
      rejectionReason: null as string | null,
      photos: [] as ClaimPhoto[],
    };

    db.claims.push(
      /* 1 — reçue, la plus récente : le dossier que la liste ouvrait déjà. */
      {
        id: randomUUID(),
        reference: "REC-2026-0114",
        orderRef: "CMD-9001",
        lineId: first9001?.id ?? "ligne-1",
        lotCode: first9001 ? lotForLine(first9001, at(9)).lotCode : null,
        reason: "quality",
        remedy: "partial_refund",
        message: "La pièce était trop salée en surface, la croûte s'est détachée à la cuisson.",
        status: "received",
        createdAt: at(2),
        updatedAt: at(2),
        messages: [
          { id: randomUUID(), author: "customer", body: "La pièce était trop salée en surface, la croûte s'est détachée à la cuisson.", at: at(2) },
        ],
        weightGrams: 800,
        history: [{ step: "received", at: at(2), actor: "customer" }],
        ...base,
      },
      /* 2 — en cours d'analyse : la boutique a répondu. */
      {
        id: randomUUID(),
        reference: "REC-2026-0111",
        orderRef: "CMD-9003",
        lineId: first9003?.id ?? "ligne-2",
        lotCode: first9003 ? lotForLine(first9003, at(6)).lotCode : null,
        reason: "wrong_item",
        remedy: "replacement",
        message: "J'ai reçu du rôti de veau au lieu du magret commandé.",
        status: "under_review",
        createdAt: at(7),
        updatedAt: at(5),
        messages: [
          { id: randomUUID(), author: "customer", body: "J'ai reçu du rôti de veau au lieu du magret commandé.", at: at(7) },
          { id: randomUUID(), author: "store", body: "Bonjour Marie, nous vérifions le bon de préparation du lot. Nous revenons vers vous sous 48 h.", at: at(5) },
        ],
        history: [
          { step: "received", at: at(7), actor: "customer" },
          { step: "under_review", at: at(5), actor: "store" },
        ],
        ...base,
      },
      /* 3 — résolue avec avoir : c'est CETTE ligne que la carte de résolution
       *     doit savoir afficher (montant, validité, PDF actif). */
      {
        id: randomUUID(),
        reference: "REC-2026-0104",
        orderRef: "CMD-9001",
        lineId: first9001?.id ?? "ligne-1",
        lotCode: first9001 ? lotForLine(first9001, at(9)).lotCode : null,
        reason: "weight",
        remedy: "refund",
        message: "Le poids indiqué sur l'étiquette ne correspond pas à celui pesé à la maison (640 g au lieu de 800 g).",
        status: "resolved",
        createdAt: at(18),
        updatedAt: at(15),
        messages: [
          { id: randomUUID(), author: "customer", body: "Le poids indiqué sur l'étiquette ne correspond pas à celui pesé à la maison (640 g au lieu de 800 g).", at: at(18) },
          { id: randomUUID(), author: "store", body: "Vous avez raison : la pesée de la veille a été reportée sur cette étiquette. Nous vous avons émis un avoir de 12,80 €.", at: at(16) },
        ],
        weightGrams: 640,
        /* 12,80 € — l'écart de poids (160 g au tarif de la pièce), et non le
         * prix de la ligne. C'est le chiffre que la boutique écrit dans le
         * fil : les deux doivent sortir du même endroit. */
        creditCents: 1280,
        history: [
          { step: "received", at: at(18), actor: "customer" },
          { step: "under_review", at: at(17), actor: "store" },
          { step: "proposal", at: at(16), actor: "store" },
          { step: "closed", at: at(15), actor: "store" },
        ],
        ...base,
      },
      /* 4 — refusée, avec son motif. Un refus sans motif est une fin de
       *     non-recevoir ; l'écran doit pouvoir l'afficher. */
      {
        id: randomUUID(),
        reference: "REC-2026-0097",
        orderRef: "CMD-9002",
        lineId: first9002?.id ?? "ligne-3",
        lotCode: first9002 ? lotForLine(first9002, at(25)).lotCode : null,
        reason: "quality",
        remedy: "refund",
        message: "La viande n'était pas fraîche à la réception.",
        status: "rejected",
        createdAt: at(26),
        updatedAt: at(24),
        messages: [
          { id: randomUUID(), author: "customer", body: "La viande n'était pas fraîche à la réception.", at: at(26) },
          { id: randomUUID(), author: "store", body: "Votre réclamation est arrivée 25 jours après le retrait ; le délai qualité du rayon est de 3 jours.", at: at(24) },
        ],
        history: [
          { step: "received", at: at(26), actor: "customer" },
          { step: "under_review", at: at(25), actor: "store" },
          { step: "closed", at: at(24), actor: "store" },
        ],
        ...base,
        rejectionReason:
          "La commande a été retirée le 3 novembre à 17 h 30 et la réclamation déposée le 28, soit au-delà du délai qualité de 3 jours applicable au rayon boucherie. La garantie légale de conformité reste ouverte deux ans.",
      },
    );
  });
}