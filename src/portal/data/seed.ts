/**
 * Jeu de démonstration du portail.
 * ────────────────────────────────────────────────────────────────────────────
 * Le magasin serveur démarre vide : sans compte, la connexion ne serait pas
 * seulement vide, elle serait impossible. Ce module crée **une** cliente de
 * démonstration, avec de quoi exercer chaque écran :
 *
 *   · deux commandes en cours et une remise (facture, rétractation, réclamation) ;
 *   · un avis de rappel sur un lot, pour que la page « Sécurité produit » ait
 *     quelque chose de réel à montrer ;
 *   · une adresse de livraison, un consentement de service, aucune case
 *     marketing pré-cochée (la loi ne le permet pas).
 *
 * Identifiants de démonstration (affichés sur la page de connexion) :
 *   marie.lefevre@mail.fr · maison-annois-2026
 *
 * `ensureSeeded()` est idempotent et silencieux : il ne fait rien si la base
 * contient déjà des clientes, et il n'échoue jamais bruyamment en production
 * (si le magasin n'est pas inscriptible, les pages restent lisibles).
 */

import { randomUUID } from "node:crypto";
import { hashPassword } from "@/portal/auth/password";
import { readDb, mutateDb, type PortalCustomer } from "./store";
import { lotForLine } from "./traceability";
import { portalDemoOrders } from "./demo-orders";
import { seedWaveTwo } from "./seed-wave2";

export const DEMO_EMAIL = "marie.lefevre@mail.fr";
export const DEMO_PASSWORD = "maison-annois-2026";

let attempted = false;

export function ensureSeeded(): void {
  if (attempted) return;
  attempted = true;
  try {
    if (readDb().customers.length > 0) return;
    seed();
  } catch {
    /* Un magasin non inscriptible ne doit pas empêcher l'affichage : les pages
     * publiques du portail restent consultables. */
  }
}

function seed(): void {
  const now = new Date().toISOString();
  const marie: PortalCustomer = {
    id: randomUUID(),
    email: DEMO_EMAIL,
    emailNormalized: DEMO_EMAIL,
    firstName: "Marie",
    lastName: "Lefèvre",
    phone: "06 12 34 56 78",
    locale: "fr",
    status: "active",
    passwordHash: hashPassword(DEMO_PASSWORD),
    emailVerifiedAt: now,
    createdAt: now,
    updatedAt: now,
    allergens: ["lait", "sulfites"],
    allergyNotes: "Intolérance au lactose confirmée par un médecin. Éviter les préparations liées à la crème.",
    butcheryNotes: "Cuisson saignante sur les pièces de bœuf. Découpe en tranches de 2 cm pour les rôtis.",
    marketingOptIn: false,
    smsOptIn: false,
    anonymiseAt: null,
  };

  const addressId = randomUUID();

  mutateDb((db) => {
    db.customers.push(marie);

    db.addresses.push({
      id: addressId,
      customerId: marie.id,
      label: "Maison",
      recipient: "Marie Lefèvre",
      street: "8 rue des Lilas",
      postalCode: "95110",
      city: "Sannois",
      country: "France",
      phone: marie.phone,
      deliveryNotes: "Sonner à l'interphone « Lefèvre », laisser en chambre froide si absent.",
      accessCode: "A4271",
      isDefaultDelivery: true,
      isDefaultBilling: true,
      createdAt: now,
    });

    /* Consentement de service : il ne dépend pas d'un accord, il est constaté. */
    db.consents.push({
      id: randomUUID(),
      customerId: marie.id,
      purpose: "essential",
      channel: "in_app",
      noticeVersion: "2026-11-01",
      grantedAt: now,
      withdrawnAt: null,
      source: "registration",
    });

    /* CGV acceptées à l'inscription, versionnée (F-07). */
    db.legalAcceptances.push({
      id: randomUUID(),
      customerId: marie.id,
      email: marie.email,
      document: "cgv",
      version: "2026-11-01",
      acceptedAt: now,
      source: "registration",
    });

    db.audit.push({
      id: randomUUID(),
      at: now,
      actor: "system",
      action: "seed.demo_account",
      entity: marie.id,
      detail: "Compte de démonstration créé",
    });
  });

  /* Avis de rappel sur un lot réellement présent dans une commande remise : la
   * page « Sécurité produit » a ainsi un cas complet (motif, lot, conduite). */
  const order = portalDemoOrders[0];
  const riskyLine = order.lines.find((line) => line.slug.startsWith("cote-de-boeuf"));
  if (riskyLine) {
    const lot = lotForLine(riskyLine, order.createdAt);
    mutateDb((db) => {
      if (db.recalls.some((recall) => recall.lotCode === lot.lotCode)) return;
      db.recalls.push({
        id: randomUUID(),
        lotCode: lot.lotCode,
        productName: riskyLine.name,
        productSlug: riskyLine.slug,
        reason:
          "Présence possible de Listeria monocytogenes au-delà des critères du règlement (CE) n° 2073/2005, détectée lors d'un contrôle interne. Ne pas consommer, ne pas cuire.",
        severity: "warning",
        publishedAt: now,
        affectedOrderRefs: [order.reference],
        rappelConsoRef: "2026-11-0042",
        authorityNotifiedAt: now,
        notifiedAt: now,
      });
      db.audit.push({
        id: randomUUID(),
        at: now,
        actor: "system",
        action: "recall.published",
        entity: lot.lotCode,
        detail: `Avis de démonstration sur ${riskyLine.name}`,
      });
    });
  }

  /* Avis publié avec réponse d'atelier (capture 6.2).
   *
   * La référence montre trois avis publiés, chacun avec sa photo, sa date de
   * remise et ses actions. Le semis ne créait aucun avis : l'état « publié »
   * n'était observable qu'en passant par la modération d'un script. Ce cas
   * synthétique donne à l'écran une carte complète — note, critères, texte,
   * réponse datée de l'atelier — sans inventer de client : il est rattaché à
   * Marie et à une commande qu'elle a réellement retirée.
   *
   * La commande est `CMD-9003`, celle que la référence 6.2 nomme et que les
   * harnais savent retrouver (`data-review-order`). La suite d'invariants
   * travaille elle aussi sur cette commande, mais après `resetDb()` : elle ne
   * voit jamais ce semis, et la ligne de démonstration ne fausse donc ni le
   * crédit, ni le refus, ni le contrôle de doublon.
   *
   * Le crédit de 15 points n'est PAS écrit ici : il est dérivé de l'état
   * « publié » par le service de portefeuille, exactement comme en production
   * (voir `syncReviewCredits`). Écrire un crédit figé aurait créé deux sources
   * pour un même fait — et, dès qu'un avis repasse en relecture, une ligne
   * fantôme que personne ne sait plus annuler. */
  const reviewedOrder = portalDemoOrders.find((candidate) => candidate.reference === "CMD-9003");
  const reviewedLine = reviewedOrder?.lines.find((line) => line.slug === "roti-de-veau-fermier");
  if (reviewedOrder && reviewedLine) {
    mutateDb((db) => {
      if (db.reviews.some((review) => review.customerId === marie.id && review.orderRef === reviewedOrder.reference)) return;
      const publishedAt = new Date(Date.parse(reviewedOrder.createdAt) + 6 * 24 * 60 * 60 * 1000).toISOString();
      db.reviews.push({
        id: randomUUID(),
        customerId: marie.id,
        orderRef: reviewedOrder.reference,
        slug: reviewedLine.slug,
        productName: reviewedLine.name,
        rating: 5,
        title: "Une pièce d'orfèvre",
        body:
          "Rôti ficelé avec un soin rare, cuisson exactement comme demandée et le conseil de l'atelier au moment du retrait. " +
          "La ficelle se retire d'un geste : on sent le métier.",
        verifiedPurchase: true,
        tags: ["cut_quality", "preferences"],
        anonymous: false,
        status: "published",
        submittedAt: publishedAt,
        editedAt: null,
        publishedAt,
        rejectionReason: null,
        staffReply: {
          body: "Merci Marie, l'atelier a relayé votre mot au boucher qui a ficelé la pièce. À bientôt au comptoir !",
          actor: "staff:atelier",
          at: publishedAt,
        },
      });
      db.audit.push({
        id: randomUUID(),
        at: publishedAt,
        actor: "system",
        action: "seed.demo_review",
        entity: `${reviewedOrder.reference}:${reviewedLine.slug}`,
        detail: "Avis publié de démonstration, avec réponse d'atelier",
      });
    });
  }

  /* Vagues S6/S7 : cagnotte, bon motivé, préférences d'atelier. */
  seedWaveTwo(marie.id);
}
