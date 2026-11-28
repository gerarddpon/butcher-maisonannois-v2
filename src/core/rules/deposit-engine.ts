import type { CartLine, DepositDecision, DepositRule, DepositRuleVersion, CustomerTier } from "@/core/domain/orders";
import type { FulfilmentMode } from "@/core/domain/fulfilment";
import { roundUpToEuro } from "@/core/utils/format";

/* ────────────────────────────────────────────────────────────────────────────
 * MOTEUR D'ARRHES — implémentation de référence, pure et testable.
 * La même fonction est exécutée côté serveur (autorité) et côté client
 * (aperçu immédiat dans le panier). Aucune valeur métier n'est en dur :
 * tout vient de la DepositRuleVersion publiée par le back-office.
 * ──────────────────────────────────────────────────────────────────────── */

export type DepositLine = {
  id: string;
  slug: string;
  depositClass: CartLine["depositClass"];
  estimatedTotalCents: number;
  estimatedGrams: number;
  quantity: number;
  leadTimeHours: number;
  badges: string[];
};

export type DepositContext = {
  mode: FulfilmentMode;
  storeId?: string;
  cartTotalCents: number;
  lines: DepositLine[];
  tier: CustomerTier;
  /** Date du créneau (ISO) — sert à décider empreinte vs capture. */
  slotDate?: string;
  now?: Date;
};

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

const lineGrams = (line: DepositLine): number =>
  line.estimatedGrams * Math.max(1, line.quantity);

/** Une condition de règle est-elle remplie ? */
export function ruleMatches(rule: DepositRule, ctx: DepositContext, now: Date): boolean {
  if (!rule.enabled) return false;

  // Portée
  if (rule.scope.modes && !rule.scope.modes.includes(ctx.mode)) return false;
  if (rule.scope.storeIds?.length && ctx.storeId && !rule.scope.storeIds.includes(ctx.storeId)) return false;
  if (rule.scope.validFrom && new Date(rule.scope.validFrom) > now) return false;
  if (rule.scope.validTo && new Date(rule.scope.validTo) < now) return false;

  const c = rule.conditions;
  if (c.customerTiers?.length && !c.customerTiers.includes(ctx.tier)) return false;
  if (c.minCartTotalCents !== undefined && ctx.cartTotalCents < c.minCartTotalCents) return false;
  if (c.maxCartTotalCents !== undefined && ctx.cartTotalCents > c.maxCartTotalCents) return false;

  // Les conditions « ligne » sont satisfaites si AU MOINS une ligne du panier les remplit.
  const lineMatches = (line: DepositLine): boolean => {
    if (c.depositClasses?.length && !c.depositClasses.includes(line.depositClass)) return false;
    if (c.minLineWeightGrams !== undefined && lineGrams(line) < c.minLineWeightGrams) return false;
    if (c.leadTimeOverHours !== undefined && line.leadTimeHours < c.leadTimeOverHours) return false;
    if (c.productTags?.length) {
      const hasTag = c.productTags.some((tag) => line.badges.some((b) => b.toLowerCase().includes(tag.toLowerCase())));
      if (!hasTag) return false;
    }
    return true;
  };

  const hasLineConditions =
    c.depositClasses !== undefined ||
    c.minLineWeightGrams !== undefined ||
    c.leadTimeOverHours !== undefined ||
    c.productTags !== undefined;

  if (hasLineConditions) return ctx.lines.some(lineMatches);
  return true;
}

/** Montant d'arrhes produit par une règle, en centimes. */
export function applyAction(
  rule: DepositRule,
  ctx: DepositContext,
  concernedLineIds: string[],
): number {
  const base =
    rule.calculationBase === "concerned-lines"
      ? sum(ctx.lines.filter((l) => concernedLineIds.includes(l.id)).map((l) => l.estimatedTotalCents))
      : ctx.cartTotalCents;

  const a = rule.action;
  switch (a.kind) {
    case "percent":
      return Math.round((base * a.percent) / 100);
    case "fixed":
      return a.amountCents;
    case "higher-of":
      return Math.max(Math.round((base * a.percent) / 100), a.amountCents);
    case "full":
      return ctx.cartTotalCents;
    case "waiver":
      return 0;
    case "customer-choice":
      return 0;
    default:
      return 0;
  }
}

/** Applique le modificateur CRM (R4) au montant calculé. */
function applyCrmModifier(
  amountCents: number,
  rule: DepositRule,
  tier: CustomerTier,
  cartTotalCents: number,
): { amountCents: number; note?: string } {
  const m = rule.crmModifier;
  if (!m || m.tier !== tier) return { amountCents };

  switch (m.effect) {
    case "halve":
      return { amountCents: Math.round(amountCents / 2), note: "Avantage fidélité : arrhes réduites de moitié." };
    case "cap-at": {
      const cap = Math.round((cartTotalCents * (m.value ?? 30)) / 100);
      return amountCents > cap
        ? { amountCents: cap, note: `Avantage fidélité : arrhes plafonnées à ${m.value ?? 30} %.` }
        : { amountCents };
    }
    case "waive":
      return { amountCents: 0, note: "Avantage fidélité : aucun arrhes demandé." };
    case "force-full":
      return { amountCents: cartTotalCents, note: "Paiement en ligne demandé." };
    default:
      return { amountCents };
  }
}

/** Explication client, jamais technique. */
function buildExplanation(
  percent: number,
  amountCents: number,
  cartTotalCents: number,
  mode: FulfilmentMode,
  counterAllowed: boolean,
): string {
  const euros = (c: number) => `${(c / 100).toFixed(2).replace(".", ",")} €`;
  if (mode === "delivery") {
    return `Livraison réfrigérée : la commande est réglée en totalité en ligne (${euros(amountCents)}). Le prix final est ajusté après pesée, avec remboursement immédiat de la différence si votre pièce est plus légère.`;
  }
  if (amountCents === 0) {
    return "Aucun arrhes n'est demandé : vous réglerez la totalité au retrait, après pesée. Le montant estimé est indiqué à titre indicatif.";
  }
  if (percent >= 100) {
    return `Le règlement intégral est demandé en ligne (${euros(amountCents)}). Le montant final sera ajusté au poids réel, sans dépasser le montant estimé majoré de la tolérance.`;
  }
  return `Aujourd'hui, vous réglez ${euros(amountCents)} d'arrhes (${percent} % du montant estimé). Le solde, ${euros(Math.max(0, cartTotalCents - amountCents))}, est calculé sur le poids réel de votre pièce et réglé ${counterAllowed ? "en boutique lors du retrait" : "en ligne avant expédition"}.`;
}

/**
 * Résolution : on évalue toutes les règles actives, on garde le résultat le plus
 * strict (montant le plus élevé) sauf règle marquée « override », puis on applique
 * le modificateur CRM, le plancher, le plafond, l'arrondi et la borne haute.
 */
export function computeDeposit(ctx: DepositContext, version: DepositRuleVersion): DepositDecision {
  const now = ctx.now ?? new Date();
  const tolerancePercent = version.parameters.tolerancePercent;

  // 1) Évaluation
  const evaluations = version.rules
    .filter((rule) => ruleMatches(rule, ctx, now))
    .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id))
    .map((rule) => {
      const concernedLineIds = ctx.lines
        .filter((line) =>
          rule.conditions.depositClasses?.length
            ? rule.conditions.depositClasses.includes(line.depositClass)
            : true,
        )
        .map((line) => line.id);
      const rawAmount = applyAction(rule, ctx, concernedLineIds);
      const base =
        rule.calculationBase === "concerned-lines"
          ? sum(ctx.lines.filter((l) => concernedLineIds.includes(l.id)).map((l) => l.estimatedTotalCents))
          : ctx.cartTotalCents;
      const percent =
        rule.action.kind === "percent" ? rule.action.percent
        : rule.action.kind === "higher-of" ? rule.action.percent
        : base > 0 ? Math.round((rawAmount / base) * 100) : 0;
      return { rule, rawAmount, base, percent, concernedLineIds };
    });

  if (evaluations.length === 0) {
    return {
      amountCents: 0,
      balanceCents: ctx.cartTotalCents,
      percent: 0,
      concernedLineIds: [],
      appliedRules: [],
      customerExplanation: buildExplanation(0, 0, ctx.cartTotalCents, ctx.mode, true),
      onlineChoiceAllowed: true,
      counterAllowed: true,
      reasons: ["Aucune règle d'arrhes ne s'applique à ce panier."],
      ruleVersionId: version.id,
      computedAt: now.toISOString(),
    };
  }

  // 2) Le plus strict gagne, sauf override explicite
  const overrides = evaluations.filter((e) => e.rule.override);
  const pool = overrides.length ? overrides : evaluations;
  const strictest = pool.reduce((best, current) => {
    const bestEffective = best.rawAmount === 0 ? 0 : best.rawAmount;
    // « full » et « waiver » sont d'office strict / permissif
    if (current.rule.action.kind === "full") return current;
    if (best.rule.action.kind === "full") return best;
    return current.rawAmount > bestEffective ? current : best;
  }, pool[0]!);

  let amountCents = strictest.rawAmount;
  let percent = strictest.percent;
  const reasons: string[] = [];
  const appliedRules = evaluations.map((e) => ({
    ruleId: e.rule.id,
    name: e.rule.name,
    sentence: `${e.rule.customerText} → ${(e.rawAmount / 100).toFixed(2).replace(".", ",")} €`,
    amountCents: e.rawAmount,
    overriddenBy: e.rule.id === strictest.rule.id ? undefined : strictest.rule.name,
  }));

  if (strictest.rawAmount > 0) reasons.push(strictest.rule.customerText);

  // 3) Modificateur CRM
  const crm = applyCrmModifier(amountCents, strictest.rule, ctx.tier, ctx.cartTotalCents);
  if (crm.note) {
    amountCents = crm.amountCents;
    percent = ctx.cartTotalCents > 0 ? Math.round((amountCents / ctx.cartTotalCents) * 100) : 0;
    reasons.push(crm.note);
  }

  // 4) Plancher / plafond / arrondi
  if (amountCents > 0) {
    if (strictest.rule.floorCents) amountCents = Math.max(amountCents, strictest.rule.floorCents);
    if (strictest.rule.capCents) amountCents = Math.min(amountCents, strictest.rule.capCents);
    if (strictest.rule.rounding === "up-to-euro") amountCents = roundUpToEuro(amountCents);
  }

  // 5) Jamais plus que le total majoré de la tolérance
  const hardMax = Math.round(ctx.cartTotalCents * (1 + tolerancePercent / 100));
  if (amountCents > hardMax) amountCents = hardMax;
  if (amountCents > ctx.cartTotalCents) amountCents = ctx.cartTotalCents;

  // 6) Choix laissé au client
  const onlineChoiceAllowed =
    strictest.rule.action.kind === "customer-choice" ||
    (ctx.mode === "pickup" && amountCents > 0 && amountCents < ctx.cartTotalCents);

  const counterAllowed = ctx.mode === "pickup";

  return {
    amountCents,
    balanceCents: Math.max(0, ctx.cartTotalCents - amountCents),
    percent,
    concernedLineIds: strictest.concernedLineIds,
    appliedRules,
    customerExplanation: buildExplanation(percent, amountCents, ctx.cartTotalCents, ctx.mode, counterAllowed),
    onlineChoiceAllowed,
    counterAllowed,
    reasons: reasons.length ? reasons : [strictest.rule.customerText],
    ruleVersionId: version.id,
    computedAt: now.toISOString(),
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * Pseudo-code de référence (documenté ici, implémenté ci-dessus) :
 *
 *   FONCTION calculerArhes(panier, mode, boutique, client, versionRegles):
 *     resultats ← []
 *     POUR CHAQUE regle DANS versionRegles.rules TRIÉES PAR priorité:
 *       SI regle.active ET portée_ok(regle) ET conditions_ok(regle, panier, client) ALORS
 *         lignes ← lignes_concernées(regle, panier)
 *         base   ← SI regle.base = "lignes" ALORS somme(lignes.prix_estimé) SINON panier.total_estimé
 *         montant ← appliquer(regle.action, base)          # pourcentage | fixe | max(des deux) | intégral | 0
 *         resultats.ajouter({regle, montant, lignes})
 *     SI resultats est vide ALORS RETOURNER 0
 *     SI une regle est marquée "override" ALORS pool ← overrides SINON pool ← resultats
 *     retenu ← pool.max_par_montant                          # « le plus strict gagne »
 *     montant ← appliquer_modificateur_crm(retenu, client.niveau)
 *     montant ← max(montant, retenu.plancher)
 *     montant ← min(montant, retenu.plafond)
 *     montant ← arrondir(montant, retenu.arrondi)            # à l'euro supérieur par défaut
 *     montant ← min(montant, panier.total_estimé × (1 + tolérance))
 *     RETOURNER { montant, solde, règles_appliquées, explication_client, version_id }
 * ──────────────────────────────────────────────────────────────────────── */
