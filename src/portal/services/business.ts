/**
 * F-19 · Comptes professionnels et facturation structurée.
 * ────────────────────────────────────────────────────────────────────────────
 * Le point le plus facile à rater de tout le cahier des charges est ici, et il
 * est une **interdiction** : une vente B2C ne doit jamais produire de facture
 * électronique structurée. Le e-invoicing concerne les transactions B2B ; les
 * ventes aux particuliers relèvent du seul e-reporting (R17).
 *
 * D'où `invoiceModeFor()` : c'est la seule fonction qui décide du format, et
 * elle ne le fait qu'à partir du profil professionnel **et** de la nature du
 * client. Une facture de particulier garde `customerSiren = null` et
 * `structuredEInvoice = false`, quoi qu'il arrive.
 *
 * Deux autres exigences :
 *   · TOTP **obligatoire** pour un compte professionnel (F-14 → F-19) ;
 *   · les comptes B2B sont **exclus** du droit de rétractation de 14 jours
 *     (art. L. 221-3 : contrat conclu pour les besoins d'une activité
 *     professionnelle), ce qui doit être dit, pas subi.
 */

import { randomUUID } from "node:crypto";
import { readDb, mutateDb, type BusinessProfile } from "@/portal/data/store";
import { verifyTotp } from "@/portal/auth/totp";

export const SIREN_PATTERN = /^\d{3}\s?\d{3}\s?\d{3}$/;
export const VAT_PATTERN = /^[A-Z]{2}\s?[0-9A-Z]{2}\s?\d{3}\s?\d{3}\s?\d{3}$/;

/* ══ DEUX NUMÉROS QUI SE VÉRIFIENT EUX-MÊMES ═══════════════════════════════
 * GAP-20. Le SIREN et la TVA intracommunautaire étaient contrôlés en FORME
 * seulement : neuf chiffres, une clé de deux caractères, et l'on acceptait.
 * « 123 456 789 » passait. Cette faute-là finit sur une facture — et une
 * facture au mauvais SIREN n'est pas une faute de frappe, c'est une pièce
 * comptable inutilisable pour le client, découverte des semaines plus tard.
 *
 * ── Ce que l'arithmétique permet, sans annuaire ───────────────────────────
 * Le SIREN porte une clé de Luhn (doublement des rangs pairs, somme des
 * chiffres, multiple de dix). La TVA française porte la clé `(12 + 3 × (SIREN
 * mod 97)) mod 97`. Ces deux règles **rejettent les fautes de frappe** sans
 * appeler personne : c'est le minimum qu'on peut exiger d'un formulaire qui
 * prétend enregistrer un numéro d'entreprise.
 *
 * ── Ce que cela ne fait PAS ──────────────────────────────────────────────
 * Cela ne dit pas que l'entreprise existe, ni qu'elle est en activité, ni que
 * le numéro lui appartient. Seul un annuaire (INSEE SIRENE, VIES) le dit. Un
 * numéro arithmétiquement valide peut désigner une société fermée depuis dix
 * ans. C'est pourquoi l'écran continue de dire « déclaratif, non vérifié »
 * quand la vérification de registre n'a pas eu lieu — un contrôle de forme
 * n'est pas une vérification, et les confondre serait exactement le mensonge
 * que ce projet s'interdit.
 * ─────────────────────────────────────────────────────────────────────── */

/** Clé de Luhn — celle des cartes bancaires, et celle du SIREN. */
export function luhnValid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  let sum = 0;
  let double = false;
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let value = Number(digits[index]);
    if (double) {
      value *= 2;
      if (value > 9) value -= 9;
    }
    sum += value;
    double = !double;
  }
  return sum % 10 === 0;
}

/** Un SIREN de neuf chiffres dont la clé de Luhn est juste. */
export function sirenValid(raw: string): boolean {
  const digits = raw.replace(/\s/g, "");
  return /^\d{9}$/.test(digits) && luhnValid(digits);
}

/**
 * Un numéro de TVA intracommunautaire.
 *
 * — **France (FR)** : clé `(12 + 3 × (SIREN mod 97)) mod 97`, comparée aux deux
 *   caractères du numéro. C'est la seule règle vérifiable hors ligne.
 * — **Autre État membre** : on ne peut contrôler que la forme (préfixe à deux
 *   lettres, neuf à douze caractères). On ne devine pas la règle d'un pays
 *   qu'on ne connaît pas — une heuristique fausse rejetterait des numéros
 *   parfaitement valides, ce qui est pire que de ne rien dire.
 */
export function vatValid(raw: string): boolean {
  const compact = raw.replace(/\s/g, "").toUpperCase();
  if (!VAT_PATTERN.test(compact)) return false;
  if (!compact.startsWith("FR")) return true;
  const key = compact.slice(2, 4);
  const siren = compact.slice(4);
  if (!/^\d{9}$/.test(siren)) return false;
  const expected = (12 + 3 * (Number(siren) % 97)) % 97;
  /* Une clé peut être numérique ou lettre+chiffre (« F3 »), mais la valeur
   * est toujours comprise entre 0 et 96. */
  if (/^\d{2}$/.test(key)) return Number(key) === expected;
  const alphabet = "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const numeric = alphabet.indexOf(key[0]) * 10 + alphabet.indexOf(key[1]);
  return numeric === expected;
}

export const ROLE_LABEL: Record<BusinessProfile["role"], { label: string; detail: string }> = {
  buyer: { label: "Acheteur", detail: "Peut commander et suivre les factures." },
  approver: { label: "Approbateur", detail: "Valide les commandes au-delà du seuil et les factures." },
  viewer: { label: "Lecteur", detail: "Consulte les commandes et les documents, sans commander." },
};

export function businessFor(customerId: string): BusinessProfile | null {
  return readDb().businessProfiles.find((profile) => profile.customerId === customerId) ?? null;
}

export type BusinessInput = {
  companyName: string;
  siren: string;
  vatId: string;
  poNumber: string;
  role: BusinessProfile["role"];
  paymentTerms: BusinessProfile["paymentTerms"];
};

export function saveBusinessProfile(
  customerId: string,
  input: BusinessInput,
): { ok: true; profile: BusinessProfile } | { ok: false; error: string; field?: string } {
  const company = input.companyName.trim();
  const siren = input.siren.replace(/\s/g, "");
  const vatId = input.vatId.trim().toUpperCase();

  if (company.length < 2) return { ok: false, error: "Indiquez la raison sociale.", field: "companyName" };
  if (!/^\d{9}$/.test(siren)) return { ok: false, error: "Le SIREN comporte neuf chiffres.", field: "siren" };
  /* La clé de Luhn attrape la faute de frappe avant la facture. Le message dit
   * ce qui ne va pas, pas seulement que « c'est invalide » : un numéro recopié
   * de travers se corrige en regardant le neuvième chiffre. */
  if (!sirenValid(siren)) {
    return { ok: false, error: "Ce SIREN n'est pas cohérent : sa clé de contrôle ne correspond pas. Vérifiez les neuf chiffres.", field: "siren" };
  }
  if (vatId && !vatValid(vatId)) {
    return { ok: false, error: "Ce numéro de TVA intracommunautaire n'est pas cohérent : pour la France, la clé se déduit du SIREN. Vérifiez-le.", field: "vatId" };
  }
  if (input.paymentTerms === "account") {
    return {
      ok: false,
      error:
        "Le paiement à échéance suppose une vérification de solvabilité effectuée par la maison : la demande est enregistrée, le régime reste au comptant en attendant la décision.",
      field: "paymentTerms",
    };
  }

  const now = new Date().toISOString();
  const profile = mutateDb((db) => {
    const existing = db.businessProfiles.find((candidate) => candidate.customerId === customerId);
    if (existing) {
      Object.assign(existing, {
        companyName: company,
        siren,
        vatId,
        poNumber: input.poNumber.slice(0, 40),
        role: input.role,
        paymentTerms: input.paymentTerms,
        updatedAt: now,
      });
      return existing;
    }
    const created: BusinessProfile = {
      customerId,
      companyName: company,
      siren,
      vatId,
      poNumber: input.poNumber.slice(0, 40),
      role: input.role,
      paymentTerms: input.paymentTerms,
      creditCheckedAt: null,
      totpEnabledAt: null,
      createdAt: now,
      updatedAt: now,
    };
    db.businessProfiles.push(created);
    db.audit.push({
      id: randomUUID(),
      at: now,
      actor: `customer:${customerId}`,
      action: "business.profile_saved",
      entity: customerId,
      detail: `${company} — SIREN ${siren}`,
    });
    return created;
  });

  return { ok: true, profile };
}

export function removeBusinessProfile(customerId: string): void {
  mutateDb((db) => {
    db.businessProfiles = db.businessProfiles.filter((profile) => profile.customerId !== customerId);
    db.audit.push({
      id: randomUUID(),
      at: new Date().toISOString(),
      actor: `customer:${customerId}`,
      action: "business.profile_removed",
      entity: customerId,
      detail: "Retour au régime particulier",
    });
  });
}

/* ── TOTP obligatoire (F-14 → F-19) ──────────────────────────────────────── */

/**
 * Confirme un enrôlement TOTP.
 *
 * Le double facteur était réservé aux comptes professionnels — une garde
 * héritée du jour où il n'était qu'une exigence de facturation. La référence
 * le place sur « Sécurité et accès », au même rang que le mot de passe, pour
 * tout compte : on ne refuse donc plus le particulier. La date est écrite sur
 * le client ; le profil professionnel la recopie, parce que la facture
 * structurée en dépend (`readiness` lit toujours le profil).
 */
export function enableTotp(customerId: string, secret: string, code: string): { ok: boolean; error?: string } {
  if (!verifyTotp(secret, code)) return { ok: false, error: "Ce code ne correspond pas. Vérifiez l'horloge de votre application." };
  mutateDb((db) => {
    const now = new Date().toISOString();
    const customer = db.customers.find((candidate) => candidate.id === customerId);
    if (customer) customer.totpEnabledAt = now;
    const profile = db.businessProfiles.find((candidate) => candidate.customerId === customerId);
    if (profile) profile.totpEnabledAt = now;
  });
  return { ok: true };
}

/** Le double facteur est-il actif pour ce compte (particulier ou professionnel) ? */
export function totpStateFor(customerId: string): { enabled: boolean; enabledAt: string | null } {
  const db = readDb();
  const customer = db.customers.find((candidate) => candidate.id === customerId);
  const profile = db.businessProfiles.find((candidate) => candidate.customerId === customerId);
  const enabledAt = customer?.totpEnabledAt ?? profile?.totpEnabledAt ?? null;
  return { enabled: Boolean(enabledAt), enabledAt };
}

export type BusinessReadiness = {
  active: boolean;
  totpRequired: boolean;
  totpEnabled: boolean;
  blocked: boolean;
  blockReason: string | null;
  checks: { label: string; ok: boolean; detail: string }[];
};

/** Ce qui manque pour qu'un compte professionnel soit réellement opérationnel. */
export function readiness(customerId: string): BusinessReadiness {
  const profile = businessFor(customerId);
  if (!profile) {
    return {
      active: false,
      totpRequired: false,
      totpEnabled: false,
      blocked: false,
      blockReason: null,
      checks: [],
    };
  }
  const totpEnabled = Boolean(totpStateFor(customerId).enabledAt ?? profile.totpEnabledAt);
  const checks = [
    {
      label: "SIREN renseigné et cohérent",
      ok: sirenValid(profile.siren),
      detail: "Mention obligatoire sur la facture (R17). La clé de contrôle est vérifiée ; l'existence de l'entreprise, non.",
    },
    {
      label: "Numéro de TVA intracommunautaire",
      ok: profile.vatId.length > 0 && vatValid(profile.vatId),
      detail: "Exigé pour l'autoliquidation et l'e-reporting. Pour la France, la clé est recalculée depuis le SIREN.",
    },
    { label: "Numéro de commande (PO)", ok: profile.poNumber.length > 0, detail: "Reporté sur chaque facture si fourni." },
    {
      label: "Double facteur activé",
      ok: totpEnabled,
      detail: "Obligatoire pour les comptes professionnels : une facture à neuf chiffres n'est pas protégée par un seul mot de passe.",
    },
    {
      label: "Vérification de solvabilité",
      ok: Boolean(profile.creditCheckedAt),
      detail: "Conditionne le paiement à échéance. Tant qu'elle n'est pas faite, le règlement reste au comptant.",
    },
  ];

  const blocked = !totpEnabled;
  return {
    active: true,
    totpRequired: true,
    totpEnabled,
    blocked,
    blockReason: blocked
      ? "Le double facteur doit être activé pour émettre des factures professionnelles : c'est une exigence de sécurité, pas une formalité."
      : null,
    checks,
  };
}

/* ── Format de facture : la seule décision autorisée ─────────────────────── */

export type InvoiceMode = {
  /** Facture électronique structurée (B2B uniquement). */
  structured: boolean;
  /** E-reporting seul (B2C) : jamais de facture structurée envoyée au client. */
  eReportingOnly: boolean;
  mention: string;
  siren: string | null;
  operationCategory: "LB";
  eInvoiceProfile: string | null;
};

/**
 * `customerIsBusiness` n'est jamais déduit d'un domaine d'e-mail ni d'un SIREN
 * saisi par hasard : il vient du profil professionnel du compte (F-19).
 */
export function invoiceModeFor(customerId: string | null, now = new Date()): InvoiceMode {
  const profile = customerId ? businessFor(customerId) : null;
  if (!profile) {
    return {
      structured: false,
      eReportingOnly: true,
      siren: null,
      operationCategory: "LB",
      eInvoiceProfile: null,
      mention:
        "Vente à un particulier : facture au format lisible, transmise au client. Les données sont déclarées par e-reporting — aucune facture électronique structurée n'est envoyée.",
    };
  }
  const ready = Boolean(profile.totpEnabledAt);
  return {
    structured: ready,
    eReportingOnly: false,
    siren: profile.siren,
    operationCategory: "LB",
    eInvoiceProfile: ready ? "Factur-X / CII — profil BASIC, XML original d'archive" : null,
    mention: ready
      ? `Facture professionnelle : SIREN ${profile.siren}, numéro de commande ${profile.poNumber || "non fourni"}, catégorie d'opération LB, envoyée au format structuré.`
      : "Profil professionnel incomplet : double facteur non activé, la facture structurée ne peut pas être émise.",
  };
}

/** Les comptes professionnels sont hors du droit de rétractation de 14 jours. */
export function withdrawalApplies(customerId: string | null): { applies: boolean; reason: string } {
  const profile = customerId ? businessFor(customerId) : null;
  if (!profile) return { applies: true, reason: "" };
  return {
    applies: false,
    reason:
      "Contrat conclu pour les besoins d'une activité professionnelle : le droit de rétractation de quatorze jours ne s'applique pas (art. L. 221-3 C. conso.). Les garanties légales, elles, restent dues.",
  };
}
