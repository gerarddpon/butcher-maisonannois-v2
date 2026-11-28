/**
 * Persistance du portail — magasin JSON côté serveur.
 * ────────────────────────────────────────────────────────────────────────────
 * Le portail a besoin d'un état **serveur** : sessions en cookie HttpOnly,
 * vérification des droits à chaque requête, journal de consentement, file de
 * notifications. Le reste de la boutique persiste en `localStorage` (mode
 * démonstration), ce qui ne peut pas porter une session.
 *
 * Ce fichier JSON est un **stockage Mock uniquement**, pas un backend de
 * production. Il est écrit de façon atomique (fichier temporaire puis `rename`)
 * et gardé en mémoire dans le processus. La source API doit passer par des
 * repositories configurés; tant qu'un domaine n'a pas de contrat API qualifié,
 * toute tentative de retomber sur ce fichier échoue explicitement au lieu de
 * mélanger silencieusement JSON local et API.
 *
 * ⚠ Ce fichier ne doit être importé que depuis du code serveur. Les routes
 * client reçoivent les données déjà résolues; en mode API, `readDb`, `mutateDb`
 * et `resetDb` refusent l'accès à ce stockage Mock.
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { env } from "@/core/config/env";
import type { Order } from "@/core/domain/orders";

/* ── Entités ─────────────────────────────────────────────────────────────── */

export type CustomerStatus = "pending_verification" | "active" | "deletion_requested" | "anonymised";

export type PortalCustomer = {
  id: string;
  email: string;
  /** E-mail normalisé (minuscules, sans espaces) — l'unicité porte sur lui. */
  emailNormalized: string;
  firstName: string;
  lastName: string;
  phone: string;
  locale: "fr" | "de";
  status: CustomerStatus;
  passwordHash: string | null;
  emailVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Profil alimentaire déclaré (F-16) — informatif, ne remplace pas l'étiquetage. */
  allergens: string[];
  allergyNotes: string;
  butcheryNotes: string;
  marketingOptIn: boolean;
  smsOptIn: boolean;
  /** Date à laquelle l'anonymisation devient effective après suppression. */
  anonymiseAt: string | null;
  /**
   * Mise en pause. `null` = compte actif. Une pause coupe les envois
   * facultatifs et empêche la connexion, sans rien supprimer. Voir
   * `pauseAccount` pour ce que la pause fait — et ne fait pas.
   */
  pausedAt?: string | null;
  /**
   * Double facteur TOTP confirmé (F-14). Vivait dans le profil
   * professionnel ; or la référence le place sur « Sécurité et accès », à
   * côté du mot de passe, pour TOUT compte. Une protection qui n'existerait
   * que pour les professionnels serait une protection de façade — c'est le
   * particulier dont le compte est le plus souvent réutilisé ailleurs.
   */
  totpEnabledAt?: string | null;
};

export type PortalSession = {
  id: string;
  tokenHash: string;
  customerId: string;
  createdAt: string;
  lastSeenAt: string;
  absoluteExpiresAt: string;
  revokedAt: string | null;
  ipHash: string;
  userAgent: string;
  device: string;
};

export type ThrottleEntry = {
  key: string;
  windowStart: string;
  attempts: number;
  lockedUntil: string | null;
};

export type TokenKind =
  | "verify_email"
  | "reset_password"
  | "order_otp"
  | "order_access"
  | "email_change"
  | "marketing_optin";

export type PortalToken = {
  id: string;
  kind: TokenKind;
  /** Empreinte SHA-256 du secret — le secret en clair n'est jamais stocké. */
  hash: string;
  emailNormalized: string;
  customerId: string | null;
  /** Pour les jetons de commande : référence concernée. */
  orderRef: string | null;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  attempts: number;
};

export type Address = {
  id: string;
  customerId: string;
  label: string;
  recipient: string;
  street: string;
  postalCode: string;
  city: string;
  country: string;
  phone: string;
  /** Notes de livraison chiffrées au repos en production ; ici tronquées. */
  deliveryNotes: string;
  accessCode: string;
  isDefaultDelivery: boolean;
  isDefaultBilling: boolean;
  createdAt: string;
};

/**
 * Finalités de consentement. Deux familles distinctes, et c'est le point :
 *
 * `marketing_email` / `marketing_sms` sont des **communications** (on écrit au
 * client). `analytics` / `product_personalisation` sont des **traitements de
 * sa navigation ou de ses données** (on observe le client). La référence
 * 10.Vie-privee.jpg les sépare nettement : « Offres par e-mail » d'un côté,
 * « Mesure d'audience » et « Personnalisation des suggestions produits » de
 * l'autre. Les confondre sous « marketing_email » revenait à demander l'accord
 * pour recevoir des e-mails alors qu'on mesurait l'audience — deux choses que
 * le RGPD ne traite pas dans le même article.
 */
export type ConsentPurpose =
  | "marketing_email"
  | "marketing_sms"
  | "analytics"
  | "product_personalisation"
  | "events_invitations"
  | "profiling"
  | "essential";
export type ConsentRecord = {
  id: string;
  customerId: string;
  purpose: ConsentPurpose;
  channel: "email" | "sms" | "in_app";
  noticeVersion: string;
  grantedAt: string | null;
  withdrawnAt: string | null;
  source: string;
};

export type NotificationCategory =
  | "order_confirmation"
  | "order_ready"
  | "order_dispatched"
  | "delivery_reminder"
  | "payment_request"
  | "deposit_due"
  | "refund_processed"
  | "safety_notice"
  | "withdrawal_acknowledgement"
  | "claim_update"
  | "marketing";

export type NotificationPreference = {
  id: string;
  customerId: string;
  category: NotificationCategory;
  channel: "email" | "sms";
  enabled: boolean;
  /** Catégorie obligatoire : non modifiable (F-12a). */
  mandatory: boolean;
  /**
   * Ce que la mise en pause du compte a suspendu.
   *
   * Une pause ne doit pas effacer le choix du client : sans ce drapeau, la
   * reprise remettrait toutes les préférences à `false` et le client devrait
   * refaire ses réglages. Il vaut `true` tant que la pause dure, et retombe à
   * `false` à la reprise, quand `enabled` est rétabli.
   */
  suspendedByPause?: boolean;
};

export type OutboxNotification = {
  id: string;
  customerId: string | null;
  email: string;
  category: NotificationCategory;
  channel: "email" | "sms";
  subject: string;
  body: string;
  mandatory: boolean;
  status: "queued" | "sent" | "failed" | "suppressed";
  createdAt: string;
  sentAt: string | null;
  attempts: number;
  /** Référence de commande, pour la traçabilité. */
  orderRef: string | null;
};

export type WithdrawalStatus = "submitted" | "acknowledged" | "refunded" | "rejected";

export type WithdrawalRequest = {
  id: string;
  reference: string;
  orderRef: string;
  lineIds: string[];
  customerId: string | null;
  email: string;
  name: string;
  statement: string;
  /** Horodatage UTC de la confirmation (R1). */
  submittedAt: string;
  acknowledgedAt: string | null;
  status: WithdrawalStatus;
  refundDueAt: string;
  /** Montant concerné par la rétractation, en centimes. */
  amountCents: number;
  /** Art. 13(3) : retenue tant que le bien n'est pas renvoyé. */
  withheldUntilReturn: boolean;
  source: "member" | "guest";
};

export type ClaimStatus = "received" | "under_review" | "resolved" | "rejected";

export type ClaimMessage = { id: string; author: "customer" | "store"; body: string; at: string };

export type Claim = {
  id: string;
  reference: string;
  orderRef: string;
  lineId: string;
  lotCode: string | null;
  reason: "quality" | "wrong_item" | "weight" | "missing_item" | "transport_damage" | "recall";
  remedy: "refund" | "partial_refund" | "replacement" | "credit";
  message: string;
  status: ClaimStatus;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
  customerId: string | null;
  email: string;
  messages: ClaimMessage[];
  /** Réclamation issue d'un rappel : elle reste liée au rappel (F-11a). */
  recallId: string | null;
  /**
   * Pièces jointes (Décision #8). **Optionnel** et non requis : les
   * réclamations déjà enregistrées dans le magasin n'en ont pas, et une
   * donnée historique ne se réécrit pas pour faire plaisir à un type. Les
   * lecteurs écrivent `claim.photos ?? []`.
   *
   * On ne stocke **que la fiche de la photo**, jamais son contenu : la
   * démonstration n'a pas de stockage binaire, et un magasin JSON n'est pas
   * un seau d'octets. En production, `url` pointerait vers le stockage objet
   * et le fichier ne passerait jamais par le magasin.
   */
  photos?: ClaimPhoto[];
  /**
   * Poids déclaré par le client, en grammes (capture 7.2). Optionnel comme
   * `photos` : les dossiers antérieurs n'en ont pas, et un champ qu'on
   * n'exigeait pas ne se réécrit pas rétroactivement.
   */
  weightGrams?: number | null;
  /**
   * L'histoire du dossier, une entrée par changement d'étape.
   *
   * La capture 7.3 date CHAQUE étape (« Dossier reçu — 2 nov. », « Analyse de
   * l'atelier — 2 nov. »). `createdAt` et `updatedAt` ne suffisent pas : ils
   * disent le premier et le dernier événement, donc ils mentiraient sur les
   * étapes intermédiaires — un dossier ouvert le 2 et rouvert le 9 afficherait
   * « 2 nov. » sur les deux lignes.
   *
   * Optionnel : les dossiers antérieurs n'en ont pas. Les lecteurs écrivent
   * `claim.history ?? []` et **n'affichent aucune date qu'ils ne connaissent
   * pas** plutôt que de la déduire.
   */
  history?: ClaimStep[];
  /**
   * Le montant de l'avoir, en centimes — **décidé par la boutique**, jamais
   * recalculé par un écran. `null` ou absent : l'avoir n'est pas encore
   * arrêté. Voir `creditAmountFor` pour la règle complète.
   */
  creditCents?: number | null;
};

/** Un passage d'étape, horodaté. `step` nomme l'étape atteinte. */
export type ClaimStep = {
  step: "received" | "under_review" | "proposal" | "closed";
  at: string;
  /** Auteur du changement : la boutique (toujours, sauf `received`). */
  actor: "customer" | "store";
};

/* `ClaimPhoto` vit dans `core/domain/claims` : le formulaire est un composant
 * client et ne peut pas importer ce fichier (il lit le disque). Le magasin le
 * ré-exporte pour que les lecteurs serveur n'aient qu'un point d'entrée. */
export type { ClaimPhoto } from "@/core/domain/claims";
import type { ClaimPhoto } from "@/core/domain/claims";

/**
 * Message du client à l'ATELIER, rattaché à une commande (écran « Envoyer un
 * message à l'atelier », capture 3.3).
 *
 * Ce n'est pas une réclamation : une réclamation constate un défaut après
 * coup et ouvre un droit (avoir, remplacement). Un message d'atelier est une
 * CONSIGNE qui arrive avant la préparation — « découpez plus fin », « pas
 * d'emballage sous vide » — et l'atelier la lit sur le bon de préparation.
 * Deux objets, deux vies : les confondre ferait apparaître des « dossiers
 * SAV » là où le client a juste demandé une épaisseur.
 */
/* `AtelierSubject` vit dans `services/atelier-constants` : la modale est un
 * composant client et ne peut pas importer ce fichier, qui lit le disque. */
export type { AtelierSubject } from "@/portal/services/atelier-constants";
import type { AtelierSubject } from "@/portal/services/atelier-constants";

export type AtelierMessage = {
  id: string;
  customerId: string;
  email: string;
  orderRef: string;
  /** Sujets cochés. Plusieurs possibles : une découpe ET un conditionnement. */
  subjects: AtelierSubject[];
  body: string;
  /** Pièce jointe éventuelle — fiche seulement, jamais les octets. */
  attachment: { name: string; type: string; size: number; kind: "image" | "document" } | null;
  createdAt: string;
  /** Lue par l'atelier ? Un message non lu s'affiche comme tel côté client. */
  readByAtelierAt: string | null;
};

export type Invoice = {
  id: string;
  orderRef: string;
  customerId: string | null;
  type: "final" | "advance" | "credit";
  /** Numérotation sans trou, par émetteur (boutique). */
  number: string;
  issuerName: string;
  issuerStore: string;
  issuerVatId: string;
  customerName: string;
  customerEmail: string;
  customerSiren: string | null;
  deliveryAddress: string | null;
  operationCategory: "LB" | "PS" | "LBPS";
  vatOnDebits: boolean;
  issueDate: string;
  supplyDate: string;
  netCents: number;
  vatCents: number;
  totalCents: number;
  vatBreakdown: { rate: number; baseCents: number; vatCents: number }[];
  /** Empreinte du XML structuré — l'original d'archive (R11, C-04). */
  xmlSha256: string;
  xmlKey: string;
  /** Version de configuration appliquée au moment de l'émission. */
  configVersion: string;
  retentionUntil: string;
  /** Transmission à la plateforme de facturation électronique (obligation 2026-2027). */
  transmissionStatus: "pending" | "sent" | "failed" | "not_required";
  /** Horodatage de la dernière tentative de transmission. */
  transmittedAt: string | null;
  /** Plateforme de dématérialisation partenaire (PDP) ou « Chorus Pro ». */
  transmissionPlatform: string | null;
  /** Référence de retour de la plateforme, le cas échéant. */
  transmissionRef: string | null;
};

export type Recall = {
  id: string;
  lotCode: string;
  productName: string;
  /**
   * Référence catalogue de la pièce visée.
   *
   * `productName` est le nom **commercial** saisi au moment du rappel
   * (« Côte de bœuf maturée 28 jours » dans une commande) ; le catalogue, lui,
   * publie « Côte de bœuf maturée sur os ». Comparer les deux à la chaîne ne
   * marchait pas, et une correspondance approximative aurait annoncé un rappel
   * sur la mauvaise pièce. Le slug est donc la clé, le nom ne sert que de
   * repli pour les rappels antérieurs.
   */
  productSlug?: string;
  reason: string;
  severity: "info" | "warning" | "critical";
  publishedAt: string;
  affectedOrderRefs: string[];
  rappelConsoRef: string;
  authorityNotifiedAt: string;
  /** Notices envoyées — e-mail et SMS, insensibles à l'opposition marketing. */
  notifiedAt: string | null;
};

/**
 * Modifications apportées par le client à une commande déjà passée.
 * ────────────────────────────────────────────────────────────────────────────
 * Le portail ne possède pas la commande (H4) : il consigne une **demande** que
 * le service de commande applique. En démonstration, cette consigne tient lieu
 * de service de commande ; les écrans, eux, lisent déjà la commande fusionnée.
 * Les champs absents signifient « inchangé », jamais « effacé ».
 */

/* ── Vague 2 · abonnements, cagnotte, B2B, avis, livraison, favoris ─────── */

export type SubscriptionStatus = "active" | "paused" | "cancelled";
export type SubscriptionFrequency = "weekly" | "fortnightly";

export type SubscriptionItem = {
  slug: string;
  name: string;
  /** Poids visé en grammes (produits au poids) ou null. */
  grams: number | null;
  quantity: number;
  pricePerKgCents: number;
};

/**
 * Abonnement (F-17). Le statut `cancelled` est définitif : c'est lui que le
 * planificateur consulte avant de créer une commande, pas un champ d'affichage
 * (acceptance : « a cancelled subscription cannot create an order »).
 */
export type Subscription = {
  id: string;
  reference: string;
  customerId: string;
  status: SubscriptionStatus;
  frequency: SubscriptionFrequency;
  /** 1 = lundi … 7 = dimanche. */
  weekday: number;
  storeId: string;
  addressId: string | null;
  slotLabel: string;
  items: SubscriptionItem[];
  note: string;
  createdAt: string;
  updatedAt: string;
  cancelledAt: string | null;
  /** Prochaine date de préparation, recalculée à chaque cycle. */
  nextRunAt: string;
  /** Cycle suivant sauté à la demande du client (une fois). */
  skippedRunAt: string | null;
  /** Mandat de paiement récurrent : SCA faite à la première échéance. */
  mandate: {
    type: "card" | "sepa";
    reference: string;
    scaAt: string | null;
    /** Référence de mandat pour les paiements initiés par le commerçant. */
    mitReference: string | null;
  };
};

export type LoyaltyEntry = {
  id: string;
  customerId: string;
  at: string;
  points: number;
  /**
   * `welcome` : les points de bienvenue, versés une fois à la première commande
   * d'un compte. Ils ne viennent d'aucune commande — ils portent donc leur
   * fondement en clair (`basis`) et se lisent comme un geste de la Maison, pas
   * comme un gain.
   */
  reason: "order" | "review" | "adjust" | "expire" | "welcome";
  orderRef: string | null;
  /** Le fait qui justifie ce mouvement, en clair. Nul quand il est évident. */
  basis?: string | null;
  /** Les points expirent : la date est publiée, pas cachée. */
  expiresAt: string | null;
};

export type Voucher = {
  id: string;
  customerId: string;
  code: string;
  label: string;
  amountCents: number;
  /** Base d'émission : aucun bon sans fondement enregistré (F-18). */
  basis: string;
  issuedAt: string;
  expiresAt: string;
  usedAt: string | null;
  usedOrderRef: string | null;
};

export type GiftCard = {
  id: string;
  code: string;
  customerId: string | null;
  initialCents: number;
  balanceCents: number;
  issuedAt: string;
  expiresAt: string | null;
  /** Journal : le solde se réconcilie avec ses mouvements, jamais « à vue ». */
  transactions: { at: string; amountCents: number; orderRef: string | null; label: string }[];
};

export type BusinessProfile = {
  customerId: string;
  companyName: string;
  siren: string;
  vatId: string;
  poNumber: string;
  role: "buyer" | "approver" | "viewer";
  paymentTerms: "immediate" | "account";
  creditCheckedAt: string | null;
  totpEnabledAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ReviewStatus = "published" | "pending" | "rejected";

/* `ReviewTag` vit dans `services/reviews-tags` : le formulaire est un composant
 * client et ne peut pas importer ce fichier, qui lit le disque. */
export type { ReviewTag } from "@/portal/services/reviews-tags";
import type { ReviewTag } from "@/portal/services/reviews-tags";

/**
 * Avis (F-21). `verifiedPurchase` n'est pas une case à cocher : il est déduit
 * d'une commande remise contenant la ligne, au moment de la soumission. Le crédit
 * de fidélité éventuel vit dans le registre du portefeuille et n'est écrit qu'à
 * la publication de l'avis.
 */
export type Review = {
  id: string;
  customerId: string;
  orderRef: string;
  slug: string;
  productName: string;
  rating: 1 | 2 | 3 | 4 | 5;
  title: string;
  body: string;
  verifiedPurchase: boolean;
  /**
   * Critères d'atelier cochés par le client (capture 6.3).
   *
   * Ils ne remplacent pas la note : une note de 4/5 dit « bien », ces critères
   * disent *pourquoi*. C'est ce qui permet à l'atelier de lire « découpe trop
   * fine » plutôt que « 3 étoiles ». Optionnels — un avis d'une phrase reste
   * un avis, et exiger six cases découragerait d'écrire.
   */
  tags?: ReviewTag[];
  /**
   * Avis publié sous l'initiale et le prénom, sans nom complet (capture 6.3).
   * Le pseudo affiché est calculé au rendu, pas stocké : il suit le prénom du
   * compte s'il change, sans laisser traîner une ancienne identité.
   */
  anonymous?: boolean;
  status: ReviewStatus;
  /**
   * Dernier envoi du client. Une modification repasse l'avis en relecture :
   * c'est `submittedAt` qui recule quand le texte change, et `editedAt` qui
   * dit qu'il a déjà été publié une fois. Sans ce champ, la page ne pouvait
   * pas distinguer « jamais publié » de « publié puis modifié », et la
   * référence 6.2 comme le registre d'audit perdaient la trace du geste.
   */
  submittedAt: string;
  editedAt?: string | null;
  publishedAt: string | null;
  rejectionReason: string | null;
  /**
   * Réponse de l'atelier publiée sous l'avis (capture 6.2 : « Réponse de
   * l'Atelier de Sannois »). Elle est écrite par le personnel, jamais par le
   * client — même règle que la modération : le service exige une identité et
   * la refuse si elle est vide.
   */
  staffReply?: ReviewStaffReply | null;
};

export type ReviewStaffReply = {
  /** Texte affiché tel quel, attribué à l'atelier. */
  body: string;
  /** Identité du membre du personnel qui a répondu, pour la trace d'audit. */
  actor: string;
  at: string;
};

export type DeliveryUpdate = {
  id: string;
  orderRef: string;
  at: string;
  stage: "prepared" | "loaded" | "en_route" | "nearby" | "delivered" | "failed";
  label: string;
  etaAt: string | null;
  stopsBefore: number | null;
  driverLabel: string | null;
  /** Relevé de température de la chaîne du froid (R8). */
  temperatureC: number | null;
  handoverRef: string | null;
  podPhotoName: string | null;
  /** Une preuve de livraison est supprimée à échéance : la date est publique. */
  podDeleteAt: string | null;
};

export type ButcheryPreference = {
  id: string;
  customerId: string;
  slug: string;
  thicknessMm: number | null;
  /**
   * Famille de la pièce (capture 8.2), déduite du catalogue au moment de
   * l'enregistrement. Elle n'est pas saisie : le produit la porte déjà.
   */
  family?: string;
  trim: "parée" | "non parée" | "sans gras" | "avec gras";
  /**
   * Préparations cochées (capture 8.2 : « Parée », « Ficelée », « Bardée »…).
   *
   * `trim` et `boneless` restent la source de vérité pour l'atelier — ces
   * cases les recoupent. Une préférence enregistrée avant aujourd'hui n'en a
   * pas : `undefined` n'est pas « rien de coché ».
   */
  preparations?: string[];
  boneless: boolean;
  minceGrindMm: number | null;
  portionGrams: number | null;
  roastTying: "ficelée" | "non ficelée" | "en filet";
  packaging: "sous-vide" | "papier" | "barquette";
  /**
   * Nombre de bacs isothermes consignés demandés (capture 8). `0` = aucun.
   *
   * Consignés, donc **remboursés au retour** — pas facturés. Le montant est
   * une avance de garantie, distincte du prix de la marchandise : c'est
   * pourquoi le champ vit ici et pas dans le panier.
   */
  isothermalCrates: number;
  bonesForStock: boolean;
  /**
   * Étiquette détaillée : poids net, numéro de lot, conseils de cuisson
   * (capture 8, « coché/actif » par défaut).
   *
   * Le défaut est `true` : la mention légale de lot n'est pas une option
   * commerciale, c'est une obligation. L'interrupteur existe pour un client
   * qui n'en veut pas sur le paquet cadeau, pas pour la maison.
   */
  detailedLabel: boolean;
  note: string;
  updatedAt: string;
};

/**
 * Code de récupération du double facteur. **Le code en clair n'est jamais
 * stocké** : seule son empreinte SHA-256 l'est. Un `usedAt` renseigné vaut
 * consommation — on garde la ligne pour pouvoir dire combien il en reste.
 */
/**
 * Devis professionnel. Voir `services/quotes` : un devis n'est pas une
 * commande — il n'a ni panier, ni créneau, ni prix avant réponse.
 */
export type ProfessionalQuote = {
  /** `DEV-AAAA-NN` — le numéro que le client cite au téléphone. */
  id: string;
  customerId: string;
  email: string;
  subject: string;
  details: string;
  headcount: number;
  eventDate: string;
  status: "requested" | "quoted" | "accepted" | "declined";
  /** `null` tant que l'atelier n'a pas chiffré : on n'invente pas un montant. */
  totalCents: number | null;
  createdAt: string;
  answeredAt: string | null;
};

export type RecoveryCode = {
  id: string;
  customerId: string;
  hash: string;
  createdAt: string;
  usedAt: string | null;
};

export type TotpEnrolment = {
  customerId: string;
  secret: string;
  createdAt: string;
  expiresAt: string;
};

/**
 * Favori — **une seule source, le serveur** (Décision #5).
 *
 * `owner` répond à « à qui est ce favori » sans jamais créer un second carnet :
 *
 *   · `{ kind: "customer", id }` — un compte authentifié ;
 *   · `{ kind: "visitor", id }`  — un visiteur sans compte, identifié par un
 *     cookie `HttpOnly` signé, qui ne contient **aucun favori** : seulement un
 *     identifiant opaque. Ses favoris vivent ici, comme ceux du compte.
 *
 * Un visiteur qui ouvre un compte fait réaffecter ses lignes (`claimVisitor`),
 * pas recopier une liste depuis un navigateur. Il n'existe donc jamais deux
 * carnets à réconcilier.
 */
export type FavouriteOwner = { kind: "customer"; id: string } | { kind: "visitor"; id: string };

export type FavouriteRecord = {
  id: string;
  /** Propriétaire du favori. Remplace l'ancien `customerId` (migration lue). */
  owner: FavouriteOwner;
  slug: string;
  createdAt: string;
  /** Horodatage de la reprise par un compte, quand le favori vient d'un visiteur. */
  claimedAt?: string;
};

export type OrderOverride = {
  mode?: "pickup" | "delivery";
  slotLabel?: string;
  slotDate?: string;
  slotStartTime?: string;
  cancelledAt?: string | null;
  /* ── Le MOTIF de l'annulation ─────────────────────────────────────────
   * Une annulation sans motif écrit n'est pas auditable : ni la boutique ni
   * le client ne peuvent plus dire pourquoi la commande a été défaite, et
   * un litige sur les arrhes (art. L. 214-1) se règle alors sur des
   * souvenirs. Le motif est enregistré avec la même horodatage que
   * `cancelledAt`, et il est facultatif : le client peut très bien ne pas
   * vouloir s'expliquer.
   *
   * Borné à 280 caractères par l'action — un champ de formulaire n'est pas
   * un dépôt de texte libre. */
  cancellationReason?: string | null;
  balanceSettledAt?: string | null;
  note?: string;
};

export type DataRequestType = "export" | "erasure" | "rectification" | "objection" | "restriction";

/** Voir `PortalDb.otpReveal` : une fuite de démonstration, bornée et datée. */
export type OtpRevealEntry = {
  orderRef: string;
  email: string;
  code: string;
  createdAt: string;
  expiresAt: string;
};

export type DataRequest = {
  id: string;
  customerId: string;
  type: DataRequestType;
  status: "received" | "in_progress" | "completed" | "cancelled";
  requestedAt: string;
  /** Échéance légale : un mois (Art. 12(3)). */
  dueAt: string;
  completedAt: string | null;
  note: string;
};

export type AuditEntry = {
  id: string;
  at: string;
  actor: string;
  action: string;
  entity: string;
  detail: string;
};

export type LegalAcceptance = {
  id: string;
  customerId: string | null;
  email: string;
  document: "cgv" | "privacy" | "withdrawal_policy";
  version: string;
  acceptedAt: string;
  source: string;
};

/* ── Magasin ─────────────────────────────────────────────────────────────── */

/**
 * ══ LA COMMANDE, TELLE QUE LE SERVEUR LA GARDE ════════════════════════════
 * Jusqu'ici, les commandes vivaient dans un tableau en mémoire du NAVIGATEUR
 * (`mocks/persistence.ts` → `localStorage`), et le portail lisait un jeu figé
 * (`mocks/data/orders.ts`). Les deux moitiés du produit ne se parlaient donc
 * pas : une commande passée en boutique n'apparaissait jamais dans « Mes
 * commandes ». C'est ce trou que cette table comble.
 *
 * ── Ce qui est stocké, et ce qui est conservé tel quel ──
 * La commande arrive de la boutique déjà complète — lignes, prix figés au
 * moment de la conclusion, arrhes, créneau, empreinte de sécurité. Le serveur
 * ne la recalcule pas : il la **range**. Une commande est un fait accompli ;
 * la rejouer contre le catalogue d'aujourd'hui donnerait un autre prix que
 * celui que le client a vu.
 *
 * ── Pourquoi pas la table `orders` de la boutique ? ──
 * Il n'y en a pas. `mockOrders` est un fichier TypeScript importé, pas une
 * base. Le magasin du portail est le seul état mutable du projet : c'est donc
 * lui qui reçoit la commande, et `services/orders.ts` la fusionne avec le jeu
 * de démonstration au lieu de l'ignorer.
 */
export type StoredOrder = Order & {
  /** Adresse normalisée — clé de rattachement au compte, jamais fournie par le client. */
  emailNormalized?: string;
  /** Trace d'ingestion : d'où vient la commande, et quand. */
  ingestedAt?: string;
};

export type PortalDb = {
  version: 1;
  customers: PortalCustomer[];
  sessions: PortalSession[];
  throttle: ThrottleEntry[];
  tokens: PortalToken[];
  addresses: Address[];
  consents: ConsentRecord[];
  notificationPreferences: NotificationPreference[];
  /**
   * ══ LE RÉVÉLATEUR DE DÉMONSTRATION ══════════════════════════════════════
   * Les codes à six chiffres ne sont **plus conservés en clair** dans la file
   * d'envoi (voir `EnqueueInput.redact`). Or une démonstration sans boîte
   * mail doit rester vérifiable : la recette lit le code quelque part.
   *
   * Ce magasin-ci est ce « quelque part » — et il est **assumé comme une
   * faille de démonstration**, pas comme une fonctionnalité :
   *   · une seule entrée par commande, la dernière émise ;
   *   · purgée dès que le TTL du jeton est passé (`expiresAt`) ;
   *   · vidée à chaque émission, jamais cumulée ;
   *   · `enabled` faux dès qu'un vrai fournisseur d'e-mail est branché, et
   *     alors la clé n'est même plus écrite.
   *
   * En production : cette table n'existe pas, et le mail est le seul chemin.
   */
  otpReveal: OtpRevealEntry[];
  notifications: OutboxNotification[];
  withdrawals: WithdrawalRequest[];
  claims: Claim[];
  /** Commandes conclues depuis la boutique (voir `StoredOrder`). */
  orders: StoredOrder[];
  invoices: Invoice[];
  invoiceSequences: Record<string, number>;
  recalls: Recall[];
  dataRequests: DataRequest[];
  orderOverrides: Record<string, OrderOverride>;
  subscriptions: Subscription[];
  loyaltyEntries: LoyaltyEntry[];
  vouchers: Voucher[];
  giftCards: GiftCard[];
  businessProfiles: BusinessProfile[];
  reviews: Review[];
  deliveryUpdates: DeliveryUpdate[];
  butcheryPreferences: ButcheryPreference[];
  favourites: FavouriteRecord[];
  totpEnrolments: TotpEnrolment[];
  recoveryCodes: RecoveryCode[];
  professionalQuotes: ProfessionalQuote[];
  atelierMessages: AtelierMessage[];
  audit: AuditEntry[];
  legalAcceptances: LegalAcceptance[];
};

const EMPTY: PortalDb = {
  version: 1,
  customers: [],
  sessions: [],
  throttle: [],
  tokens: [],
  addresses: [],
  consents: [],
  notificationPreferences: [],
  otpReveal: [],
  notifications: [],
  withdrawals: [],
  claims: [],
  orders: [],
  invoices: [],
  invoiceSequences: {},
  recalls: [],
  dataRequests: [],
  orderOverrides: {},
  subscriptions: [],
  loyaltyEntries: [],
  vouchers: [],
  giftCards: [],
  businessProfiles: [],
  reviews: [],
  deliveryUpdates: [],
  butcheryPreferences: [],
  favourites: [],
  totpEnrolments: [],
  recoveryCodes: [],
  professionalQuotes: [],
  atelierMessages: [],
  audit: [],
  legalAcceptances: [],
};

const DATA_DIR = process.env.PORTAL_DATA_DIR || join(process.cwd(), ".data");
const FILE = join(DATA_DIR, "portal.json");

/* Cache processus : le fichier est relu au premier accès, puis à chaque
 * écriture par un autre processus (cas rare en développement). */
let cache: PortalDb | null = null;
let cacheStamp = 0;

function assertMockStoreMode(): void {
  if (env.dataSource !== "mock") {
    throw new Error(
      "Portal JSON store is Mock-only; API mode must use a configured repository. Refusing local JSON fallback.",
    );
  }
}

function load(): PortalDb {
  assertMockStoreMode();
  if (cache && Date.now() - cacheStamp < 1000) return cache;
  if (!existsSync(FILE)) {
    cache = structuredClone(EMPTY);
    cacheStamp = Date.now();
    return cache;
  }
  try {
    const parsed = JSON.parse(readFileSync(FILE, "utf8")) as PortalDb;
    cache = { ...structuredClone(EMPTY), ...parsed };
  } catch {
    cache = structuredClone(EMPTY);
  }
  cacheStamp = Date.now();
  return cache;
}

function persist(db: PortalDb): void {
  mkdirSync(dirname(FILE), { recursive: true });
  const temporary = `${FILE}.${process.pid}.tmp`;
  writeFileSync(temporary, JSON.stringify(db, null, 2), "utf8");
  renameSync(temporary, FILE);
  cache = db;
  cacheStamp = Date.now();
}

/** Lecture seule — copie défensive pour que l'appelant ne mute pas le cache. */
export function readDb(): PortalDb {
  return structuredClone(load());
}

/**
 * Mutation atomique : la fonction reçoit une copie, la modifie, et le résultat
 * est écrit d'un seul coup. Une exception laisse le magasin intact.
 */
export function mutateDb<T>(mutator: (db: PortalDb) => T): T {
  assertMockStoreMode();
  const draft = structuredClone(load());
  const result = mutator(draft);
  persist(draft);
  return result;
}

/** Remise à zéro — utilisée par les vérifications automatisées. */
export function resetDb(): void {
  assertMockStoreMode();
  persist(structuredClone(EMPTY));
}

export const dbPath = FILE;
