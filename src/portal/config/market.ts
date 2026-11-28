/**
 * F-22 · Registre de configuration marché et légale.
 * ────────────────────────────────────────────────────────────────────────────
 * Une seule couche, versionnée et datée d'effet, lue par TOUT le portail :
 * éligibilité au droit de rétractation par catégorie, base de TVA sur les
 * acomptes, nature juridique des arrhes, durées de conservation, mentions
 * obligatoires des documents, règles de coupure par boutique.
 *
 * Deux principes non négociables (spec §3 et §6 F-22) :
 *   1. **Aucune règle légale n'est écrite en dur dans un composant.** Tout
 *      résout vers une clé de configuration, et `LEGAL_RULE_KEYS` énumère ces
 *      clés pour qu'un contrôle automatique puisse le prouver.
 *   2. **Une modification de règle ne réécrit jamais le passé.** Chaque
 *      commande recopie la version de configuration appliquée
 *      (`configVersion`) au moment de sa conclusion ; les documents financiers
 *      recopient eux aussi cette version. `getMarketConfig()` accepte donc une
 *      date et rend la version alors en vigueur.
 */

export type MarketId = "FR" | "DE";

/** Clé de règle légale — une par ligne du tableau R1…R21 de la spec. */
export type LegalRuleKey =
  | "R1.withdrawal.function"
  | "R2.withdrawal.exceptions"
  | "R3.withdrawal.window"
  | "R4.withdrawal.continuing"
  | "R5.checkout.pay_label"
  | "R6.traceability.lots"
  | "R7.origin.batch"
  | "R8.coldchain.storage"
  | "R9.allergens"
  | "R10.price_reduction.reference"
  | "R11.invoice.retention"
  | "R12.vat.advance_payment"
  | "R13.sepa.prenotification"
  | "R14.sca"
  | "R15.gdpr"
  | "R16.accessibility"
  | "R17.einvoicing"
  | "R18.mediation"
  | "R19.conformity_warranty"
  | "R20.deposits.arrhes_acompte"
  | "R21.recall";

export type CategoryRule = {
  /** Libellé du rayon, pour les écrans. */
  label: string;
  /** Denrée périssable menacée d'altération rapide (L. 112-1-1 I C. conso.). */
  perishable: boolean;
  /** Éligible au droit de rétractation (Art. 16 CRD). */
  withdrawable: boolean;
  /** Motif légal affiché au client quand la rétractation est exclue. */
  withdrawalExclusionReason?: string;
  /** Délai de réclamation qualité, en jours — ne raccourcit JAMAIS la garantie
   *  légale de conformité de deux ans (L. 217-12). */
  qualityClaimDays: number;
  /** Règle des 30 jours sur le prix de référence (R10) : exclue pour les
   *  denrées périssables. */
  priorPriceRule: boolean;
  /** Taux de TVA du rayon, configuré par marché. */
  vatRate: number;
  /** Famille de mention de TVA (alimentaire frais, préparé, non-alimentaire). */
  vatFamily: "food_fresh" | "food_prepared" | "non_food";
};

export type MarketSettings = {
  id: MarketId;
  label: string;
  locale: string;
  currency: "EUR";
  timeZone: string;
  /** Base d'exigibilité de la TVA sur les acomptes (R12). */
  vatOnAdvance: "on_receipt" | "on_invoice";
  vatAdvanceBasis: string;
  retention: {
    /** Conservation commerciale, en années (R11). */
    commercialYears: number;
    /** Conservation fiscale, en années. */
    fiscalYears: number;
    note: string;
  };
  /** Nature juridique par défaut d'un versement d'avance (R20). */
  defaultDepositNature: "arrhes" | "acompte";
  /** Remboursement doublé si le professionnel se retire (arrhes). */
  doubleRefundOnProfessionalWithdrawal: boolean;
  /** Intérêts légaux : à partir de combien de mois (biens meubles). */
  depositInterestAfterMonths: number;
  /** Délai de rétractation, en jours (R3). */
  withdrawalDays: number;
  /** Délai de remboursement après notification, en jours (R3). */
  refundDays: number;
  /** Préavis SEPA minimal, en jours calendaires (R13). */
  sepaPreNotificationDays: number;
  /** Mention de médiation (R18). */
  mediator: { name: string; url: string; address: string } | null;
  /** Champs obligatoires sur les factures (R11, R17). */
  invoiceMentions: string[];
};

export type StoreCutoff = {
  /** Heures avant le créneau pour une catégorie donnée. */
  categoryCutoffHours: Record<string, number>;
  /** Heures avant le créneau pour la modification de créneau / boutique. */
  fulfilmentChangeHours: number;
  /** Délai avant créneau en deçà duquel l'annulation libre n'est plus offerte. */
  cancellationHours: number;
  /** Heures après le créneau avant marquage « non retirée ». */
  notCollectedGraceHours: number;
};

export type MarketConfig = {
  /** Version lisible et datée — recopiée sur commandes et documents. */
  version: string;
  effectiveFrom: string;
  defaultMarket: MarketId;
  markets: Record<MarketId, MarketSettings>;
  categoryRules: Record<string, CategoryRule>;
  cutoffs: { default: StoreCutoff; byStore: Record<string, Partial<StoreCutoff>> };
  deposit: {
    /** Pfand (contenants consignés) : traitement fiscal par type. */
    pfandTaxTreatment: Record<"reusable" | "single_use", "outside_scope" | "standard_rate">;
    /** Le montant des arrhes ne peut pas dépasser ce taux du panier. */
    maxDepositPercent: number;
    /** Nature juridique du versement d'avance (R20) : arrhes par défaut en FR. */
    defaultNature: "arrhes" | "acompte";
    /** Plafond du double remboursement dû par le professionnel, en centimes. */
    doubleRefundCapCents: number;
    /** Libellés légaux, rendus tels quels à l'écran. */
    notes: { arrhes: string; acompte: string; balance: string; pfand: string };
  };
  priceReduction: {
    /** Fenêtre de référence du prix le plus bas antérieur (R10), en jours. */
    referenceWindowDays: number;
  };
  legal: Record<LegalRuleKey, { reference: string; configKey: string }>;
};

/* ── Version en vigueur ──────────────────────────────────────────────────── */

const V2026_11: MarketConfig = {
  version: "2026.11.1",
  effectiveFrom: "2026-11-01T00:00:00.000Z",
  defaultMarket: "FR",
  markets: {
    FR: {
      id: "FR",
      label: "France",
      locale: "fr-FR",
      currency: "EUR",
      timeZone: "Europe/Paris",
      vatOnAdvance: "on_receipt",
      vatAdvanceBasis: "CGI art. 269 2-a — TVA exigible à l'encaissement",
      retention: {
        commercialYears: 10,
        fiscalYears: 6,
        note: "10 ans commercial (L. 123-22 C. com.) et 6 ans fiscal (L. 102 B LPF) ; la pratique récente aligne le fiscal sur 10 ans. Le moteur retient la durée la plus longue.",
      },
      defaultDepositNature: "arrhes",
      doubleRefundOnProfessionalWithdrawal: true,
      depositInterestAfterMonths: 3,
      withdrawalDays: 14,
      refundDays: 14,
      sepaPreNotificationDays: 14,
      mediator: {
        name: "CM2C — Centre de médiation de la consommation de services aux particuliers",
        url: "https://www.cm2c.net",
        address: "14 rue Saint Jean, 75017 Paris",
      },
      invoiceMentions: [
        "identité de l'émetteur et de la boutique qui exécute",
        "numéro de TVA intracommunautaire",
        "date d'émission et date de livraison",
        "identité du client",
        "quantités, prix unitaire au kilo",
        "montants hors taxes, TVA par taux, total",
        "arrhes et consignes sur des lignes distinctes",
        "mode de paiement et conditions de règlement",
        "SIREN du client (B2B)",
        "adresse de livraison si différente de l'adresse de facturation",
        "catégorie d'opération (LB / PS / LBPS)",
        "option TVA sur les débits",
      ],
    },
    DE: {
      id: "DE",
      label: "Allemagne",
      locale: "de-DE",
      currency: "EUR",
      timeZone: "Europe/Berlin",
      vatOnAdvance: "on_receipt",
      vatAdvanceBasis: "§ 13 UStG — TVA exigible à l'encaissement de l'acompte",
      retention: {
        commercialYears: 8,
        fiscalYears: 8,
        note: "8 ans depuis le 1er janvier 2025 (BEG IV ; § 14b UStG, § 147 AO), rétroactif pour les factures dont la période n'était pas expirée au 31 décembre 2024. Livres et comptes annuels : 10 ans.",
      },
      defaultDepositNature: "arrhes",
      doubleRefundOnProfessionalWithdrawal: true,
      depositInterestAfterMonths: 3,
      withdrawalDays: 14,
      refundDays: 14,
      sepaPreNotificationDays: 14,
      mediator: null,
      invoiceMentions: [
        "nom et adresse du prestataire et du client",
        "numéro fiscal et numéro d'identification TVA",
        "date de facture et date de prestation",
        "quantités et nature de la prestation",
        "rémunération par taux de TVA et taux appliqué",
        "montant de la TVA et total",
      ],
    },
  },

  /* ── Règles par catégorie ───────────────────────────────────────────────
   * Les rayons de la maison. `perishable` et `withdrawable` viennent des
   * textes : la viande fraîche est exclue par l'Art. 16(d) CRD, les colis de
   * produits non périssables et les cartes cadeaux restent dans le champ. */
  categoryRules: {
    boeuf: {
      label: "Bœuf & Génisse",
      perishable: true,
      withdrawable: false,
      withdrawalExclusionReason:
        "Viande fraîche : denrée susceptible de se détériorer ou de périmer rapidement (art. L. 221-28 4° C. conso., Art. 16(d) CRD). La garantie de conformité de deux ans reste ouverte.",
      qualityClaimDays: 3,
      priorPriceRule: false,
      vatRate: 5.5,
      vatFamily: "food_fresh",
    },
    veau: {
      label: "Veau",
      perishable: true,
      withdrawable: false,
      withdrawalExclusionReason:
        "Viande fraîche : denrée périssable (art. L. 221-28 4° C. conso.). La garantie de conformité de deux ans reste ouverte.",
      qualityClaimDays: 3,
      priorPriceRule: false,
      vatRate: 5.5,
      vatFamily: "food_fresh",
    },
    agneau: {
      label: "Agneau",
      perishable: true,
      withdrawable: false,
      withdrawalExclusionReason:
        "Viande fraîche : denrée périssable (art. L. 221-28 4° C. conso.). La garantie de conformité de deux ans reste ouverte.",
      qualityClaimDays: 3,
      priorPriceRule: false,
      vatRate: 5.5,
      vatFamily: "food_fresh",
    },
    canard: {
      label: "Canard & Charcuterie",
      perishable: true,
      withdrawable: false,
      withdrawalExclusionReason:
        "Charcuterie et viande fraîches : denrées périssables (art. L. 221-28 4° C. conso.).",
      qualityClaimDays: 3,
      priorPriceRule: false,
      vatRate: 5.5,
      vatFamily: "food_fresh",
    },
    volailles: {
      label: "Volailles",
      perishable: true,
      withdrawable: false,
      withdrawalExclusionReason: "Volaille fraîche : denrée périssable (art. L. 221-28 4° C. conso.).",
      qualityClaimDays: 3,
      priorPriceRule: false,
      vatRate: 5.5,
      vatFamily: "food_fresh",
    },
    "preparations-maison": {
      label: "Préparations Maison",
      perishable: true,
      withdrawable: false,
      withdrawalExclusionReason:
        "Plat préparé à la demande : bien confectionné selon les spécifications du consommateur (art. L. 221-28 3° C. conso.).",
      qualityClaimDays: 2,
      priorPriceRule: false,
      vatRate: 10,
      vatFamily: "food_prepared",
    },
    mechoui: {
      label: "Méchoui & Réceptions",
      perishable: true,
      withdrawable: false,
      withdrawalExclusionReason:
        "Pièce confectionnée sur commande selon les spécifications du consommateur (art. L. 221-28 3° C. conso.).",
      qualityClaimDays: 3,
      priorPriceRule: false,
      vatRate: 10,
      vatFamily: "food_prepared",
    },
    colis: {
      label: "Colis & Coffrets",
      perishable: true,
      withdrawable: false,
      withdrawalExclusionReason:
        "Colis composés de denrées périssables : l'ensemble suit le régime de la viande fraîche (art. L. 221-28 4° C. conso.).",
      qualityClaimDays: 7,
      priorPriceRule: false,
      vatRate: 5.5,
      vatFamily: "food_fresh",
    },
    /* Hors catalogue actuel, mais configurés : la boutique vend des cartes
     * cadeaux en boutique, et la règle doit exister avant le premier écran. */
    "cartes-cadeaux": {
      label: "Cartes cadeaux",
      perishable: false,
      withdrawable: true,
      qualityClaimDays: 30,
      priorPriceRule: true,
      vatRate: 20,
      vatFamily: "non_food",
    },
    accessoires: {
      label: "Accessoires & consommables",
      perishable: false,
      withdrawable: true,
      qualityClaimDays: 30,
      priorPriceRule: true,
      vatRate: 20,
      vatFamily: "non_food",
    },
  },

  cutoffs: {
    default: {
      categoryCutoffHours: {
        boeuf: 24,
        veau: 24,
        agneau: 24,
        canard: 24,
        volailles: 24,
        "preparations-maison": 24,
        mechoui: 72,
        colis: 48,
      },
      fulfilmentChangeHours: 24,
      cancellationHours: 24,
      notCollectedGraceHours: 24,
    },
    byStore: {
      "store-sannois": { fulfilmentChangeHours: 24, cancellationHours: 24 },
    },
  },

  deposit: {
    /* Le traitement fiscal des contenains consignés est un point ouvert de la
     * spec (13.2) : on ne prétend pas trancher. La configuration porte donc le
     * choix, avec l'option « hors champ » pour les contenants réutilisables. */
    pfandTaxTreatment: { reusable: "outside_scope", single_use: "standard_rate" },
    maxDepositPercent: 50,
    defaultNature: "arrhes",
    doubleRefundCapCents: 30_000,
    notes: {
      arrhes:
        "Arrhes (art. L. 214-1 C. conso) : si vous renoncez, elles restent acquises à la boutique ; si la boutique n'exécute pas, elles vous sont rendues doublées.",
      acompte:
        "Acompte : ce n'est pas des arrhes. En cas de renoncement, chaque partie reprend sa prestation ; l'acompte vous est restitué sous déduction du travail engagé.",
      balance: "Le solde est réglé au retrait ou à la livraison, une fois la commande pesée.",
      pfand:
        "Contenant consigné : la consigne n'est pas un prix, elle est remboursée au retour du contenant et n'entre pas dans l'assiette de TVA.",
    },
  },

  priceReduction: { referenceWindowDays: 30 },

  legal: {
    "R1.withdrawal.function": {
      reference: "Art. 11a CRD (Dir. (UE) 2023/2673) ; C. conso. L. 221-21 et D. 221-5 ; en vigueur le 19 juin 2026",
      configKey: "withdrawal.function_enabled",
    },
    "R2.withdrawal.exceptions": {
      reference: "Art. 16 CRD ; C. conso. L. 221-28",
      configKey: "categoryRules.*.withdrawable",
    },
    "R3.withdrawal.window": {
      reference: "Art. 9, 13, 14 CRD",
      configKey: "markets.*.withdrawalDays / refundDays",
    },
    "R4.withdrawal.continuing": {
      reference: "§ 312k BGB",
      configKey: "subscriptions.cancellation_enabled",
    },
    "R5.checkout.pay_label": {
      reference: "Art. 8(2) CRD",
      configKey: "checkout.pay_label_audited",
    },
    "R6.traceability.lots": {
      reference: "Règlement (CE) 178/2002 art. 18 et 19",
      configKey: "traceability.lots_visible",
    },
    "R7.origin.batch": {
      reference: "Règlement (CE) 1760/2000 ; règlement d'exécution (UE) 1337/2013",
      configKey: "traceability.origin_fields",
    },
    "R8.coldchain.storage": {
      reference: "Règlement (CE) 853/2004 annexe III",
      configKey: "fulfilment.storage_instructions",
    },
    "R9.allergens": {
      reference: "Règlement (UE) 1169/2011",
      configKey: "orders.allergens_snapshot",
    },
    "R10.price_reduction.reference": {
      reference: "Dir. (UE) 2019/2161 ; C. conso. L. 112-1-1 I",
      configKey: "priceReduction.referenceWindowDays / categoryRules.*.priorPriceRule",
    },
    "R11.invoice.retention": {
      reference: "§ 14 UStG ; art. 242 nonies A CGI ; Dir. TVA art. 233",
      configKey: "markets.*.retention",
    },
    "R12.vat.advance_payment": {
      reference: "§ 13 UStG ; CGI art. 269 2-a",
      configKey: "markets.*.vatOnAdvance",
    },
    "R13.sepa.prenotification": {
      reference: "Règlement (UE) 260/2012 ; mandat SEPA Core",
      configKey: "markets.*.sepaPreNotificationDays",
    },
    "R14.sca": {
      reference: "DSP2 art. 97",
      configKey: "payments.sca_required",
    },
    "R15.gdpr": {
      reference: "RGPD art. 7, 12-21, 32, 33, 34",
      configKey: "privacy.*",
    },
    "R16.accessibility": {
      reference: "Dir. (UE) 2019/882 ; EN 301 549 v4.1.1 (WCAG 2.2 AA) ; RGAA 4.1.2",
      configKey: "accessibility.target",
    },
    "R17.einvoicing": {
      reference: "Décret n° 2026-677 ; arrêté du 27 juillet 2026 ; annuaire",
      configKey: "documents.einvoicing_mentions",
    },
    "R18.mediation": {
      reference: "C. conso. L. 616-1 et R. 616-1",
      configKey: "markets.*.mediator",
    },
    "R19.conformity_warranty": {
      reference: "C. conso. L. 217-7 et L. 217-12 ; Dir. (UE) 2019/771",
      configKey: "claims.conformity_warranty_years",
    },
    "R20.deposits.arrhes_acompte": {
      reference: "C. conso. L. 214-1",
      configKey: "markets.*.defaultDepositNature / doubleRefundOnProfessionalWithdrawal",
    },
    "R21.recall": {
      reference: "Règlement (CE) 178/2002 art. 19 ; C. conso. L. 423-3 ; RappelConso",
      configKey: "recalls.declaration_required",
    },
  },
};

/** Versions publiées, de la plus récente à la plus ancienne. */
const REGISTRY: MarketConfig[] = [V2026_11];

/**
 * Configuration en vigueur à une date donnée.
 * Sans date : la version la plus récente (comportement des écrans).
 * Avec date : celle qui était en vigueur — c'est ce qui garantit qu'une
 * commande passée ne change pas de règles parce qu'on en a publié de nouvelles.
 */
export function getMarketConfig(at?: Date | string): MarketConfig {
  const when = at ? new Date(at).getTime() : Number.POSITIVE_INFINITY;
  const candidates = REGISTRY.filter((config) => new Date(config.effectiveFrom).getTime() <= when).sort(
    (a, b) => new Date(b.effectiveFrom).getTime() - new Date(a.effectiveFrom).getTime(),
  );
  return candidates[0] ?? REGISTRY[REGISTRY.length - 1];
}

export const marketSettings = (market: MarketId = getMarketConfig().defaultMarket): MarketSettings =>
  getMarketConfig().markets[market];

/** Règle d'une catégorie, avec repli explicite sur « accessoires » (non périssable). */
export function categoryRule(slug: string, config: MarketConfig = getMarketConfig()): CategoryRule {
  return config.categoryRules[slug] ?? config.categoryRules.accessoires;
}

/** Heures de coupure applicables à une boutique pour une catégorie. */
export function cutoffFor(storeId: string, categorySlug: string, config = getMarketConfig()): number {
  const store = config.cutoffs.byStore[storeId] ?? {};
  const merged = { ...config.cutoffs.default, ...store };
  return merged.categoryCutoffHours[categorySlug] ?? merged.fulfilmentChangeHours;
}
