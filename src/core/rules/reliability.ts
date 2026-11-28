import type { ReliabilityEventType, CustomerTier, ReliabilityScoreEvent } from "@/core/domain/orders";
import type { TimingRules } from "@/core/domain/fulfilment";

/* ────────────────────────────────────────────────────────────────────────────
 * SCORE DE FIABILITÉ (R4) — calcul pur, auditable.
 * Le score est interne : il ne sert qu'à moduler les arrhes. Le client ne voit
 * jamais de note négative, seulement des bénéfices (« Client fidèle : … »).
 * ──────────────────────────────────────────────────────────────────────── */

export type ReliabilityParams = {
  startingScore: number;
  pointsPerCollectedOrder: number;
  maxCollectedBonus: number;
  loyaltyBonus: number;
  verifiedBonus: number;
  noShowPoints: number;
  lateCancelPoints: number;
  paymentIncidentPoints: number;
  /** Mois après lesquels une pénalité perd la moitié de son poids. */
  decayHalfLifeMonths: number;
  /** Mois après lesquels une pénalité disparaît. */
  decayExpiryMonths: number;
  tiers: Record<CustomerTier, { minScore: number; label: string; description: string }>;
};

export const computeScore = (events: ReliabilityScoreEvent[], now: Date, params: ReliabilityParams): number => {
  const score = events.reduce((total, event) => {
    if (event.points >= 0) return total + event.points;
    const ageMonths =
      (now.getTime() - new Date(event.occurredAt).getTime()) / (1000 * 60 * 60 * 24 * 30.44);
    if (ageMonths >= params.decayExpiryMonths) return total;
    const factor =
      ageMonths >= params.decayHalfLifeMonths ? 0.5 : 1;
    return total + event.points * factor;
  }, params.startingScore);

  return Math.max(0, Math.min(100, Math.round(score)));
};

export const tierFromScore = (score: number, params: ReliabilityParams, overrides: {
  noShowCount: number;
  ordersCount: number;
  manual?: CustomerTier;
}): CustomerTier => {
  if (overrides.manual) return overrides.manual;
  if (score >= 85 && overrides.ordersCount >= 10 && overrides.noShowCount === 0) return "trusted";
  if (score >= 70 && overrides.ordersCount >= 3 && overrides.noShowCount === 0) return "reliable";
  if (overrides.noShowCount >= 2 || score < 25) return "prepay";
  if (overrides.noShowCount >= 1 || score < 45) return "watch";
  return "new";
};

/** Bénéfice affiché au client — toujours positif. */
export const customerFacingBenefit = (tier: CustomerTier, standardCounterMaxCents: number): string | undefined => {
  switch (tier) {
    case "reliable":
      return `Client fidèle : arrhes réduites de moitié et règlement au retrait possible jusqu'à ${(standardCounterMaxCents * 12 / 10 / 100).toFixed(0)} €.`;
    case "trusted":
      return "Client de confiance : aucun arrhes demandé sur vos commandes courantes.";
    default:
      return undefined;
  }
};

export type LeadTimeInput = {
  lines: { leadTimeHours: number; depositClass: string }[];
  mode: "pickup" | "delivery";
  timing: TimingRules;
};

/** Délai de préparation du panier = le plus lent des articles + marge de service. */
export const cartLeadTimeHours = ({ lines, mode, timing }: LeadTimeInput): number => {
  const slowest = lines.reduce((max, line) => Math.max(max, line.leadTimeHours), 0);
  const base = slowest || timing.leadTimes.standard;
  return mode === "delivery" ? base + timing.leadTimes.standard : base;
};
