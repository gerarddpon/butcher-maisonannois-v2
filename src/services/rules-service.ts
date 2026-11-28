import { http, simulateLatency } from "./http/client";
import { isMock } from "@/core/config/env";
import type { DepositRuleVersion, DepositDecision, Customer, ReliabilityScoreEvent, Role, StaffUser } from "@/core/domain/orders";
import type { FulfilmentMode } from "@/core/domain/fulfilment";
import { mockDepositVersion } from "@/mocks/data/rules";
import { mockCustomers, mockReliabilityEvents } from "@/mocks/data/customers";
import { loadCustomers, saveCustomer } from "@/mocks/persistence";
import { computeDeposit, type DepositContext } from "@/core/rules/deposit-engine";
import { computeScore, tierFromScore, type ReliabilityParams } from "@/core/rules/reliability";

export type DepositSimulationInput = {
  mode: FulfilmentMode;
  storeId: string;
  tier: DepositContext["tier"];
  lines: DepositContext["lines"];
  cartTotalCents: number;
  slotDate?: string;
};

export interface RulesService {
  getPublishedVersion(): Promise<DepositRuleVersion>;
  simulate(input: DepositSimulationInput): Promise<DepositDecision>;
  getCustomers(): Promise<Customer[]>;
  getCustomer(id: string): Promise<Customer | null>;
  getCustomerByEmail(email: string): Promise<Customer | null>;
  getReliabilityEvents(customerId: string): Promise<ReliabilityScoreEvent[]>;
  getReliabilityParams(): Promise<ReliabilityParams>;
  getRoles(): Promise<Role[]>;
  getStaff(): Promise<StaffUser[]>;
}

export const defaultReliabilityParams: ReliabilityParams = {
  startingScore: 50,
  pointsPerCollectedOrder: 5,
  maxCollectedBonus: 30,
  loyaltyBonus: 10,
  verifiedBonus: 5,
  noShowPoints: -25,
  lateCancelPoints: -10,
  paymentIncidentPoints: -15,
  decayHalfLifeMonths: 6,
  decayExpiryMonths: 18,
  tiers: {
    new: { minScore: 0, label: "Nouveau client", description: "Aucun historique." },
    reliable: { minScore: 70, label: "Fiable", description: "≥ 3 commandes retirées, aucun non-retrait sur 12 mois." },
    trusted: { minScore: 85, label: "Client de confiance", description: "≥ 10 commandes, aucun non-retrait." },
    watch: { minScore: 30, label: "À surveiller", description: "1 non-retrait ou 2 annulations tardives." },
    prepay: { minScore: 0, label: "Prépaiement obligatoire", description: "≥ 2 non-retraits sur 12 mois." },
  },
};

const mockRulesService: RulesService = {
  async getPublishedVersion() {
    await simulateLatency(100);
    return mockDepositVersion;
  },
  async simulate(input) {
    await simulateLatency(120);
    return computeDeposit(
      {
        mode: input.mode,
        storeId: input.storeId,
        cartTotalCents: input.cartTotalCents,
        tier: input.tier,
        lines: input.lines,
        slotDate: input.slotDate,
        now: new Date(),
      },
      mockDepositVersion,
    );
  },
  async getCustomers() {
    await simulateLatency(120);
    return loadCustomers();
  },
  async getCustomer(id) {
    await simulateLatency(80);
    return loadCustomers().find((c) => c.id === id) ?? null;
  },
  async getCustomerByEmail(email) {
    await simulateLatency(120);
    return loadCustomers().find((c) => c.email.toLowerCase() === email.trim().toLowerCase()) ?? null;
  },
  async getReliabilityEvents(customerId) {
    await simulateLatency(60);
    return mockReliabilityEvents.filter((e) => e.customerId === customerId);
  },
  async getReliabilityParams() {
    await simulateLatency(30);
    return defaultReliabilityParams;
  },
  async getRoles() {
    await simulateLatency(40);
    const { mockRoleDefinitions } = await import("@/mocks/data/rules");
    return mockRoleDefinitions;
  },
  async getStaff() {
    await simulateLatency(40);
    const { mockStaffUsers } = await import("@/mocks/data/rules");
    return mockStaffUsers;
  },
};

const apiRulesService: RulesService = {
  getPublishedVersion: () => http<DepositRuleVersion>("/deposit-rules/published"),
  simulate: (input) => http<DepositDecision>("/deposit-rules/simulate", { method: "POST", body: input }),
  getCustomers: () => http<Customer[]>("/customers"),
  getCustomer: (id) => http<Customer>(`/customers/${id}`),
  getCustomerByEmail: (email) => http<Customer>(`/customers/by-email?email=${encodeURIComponent(email)}`),
  getReliabilityEvents: (id) => http<ReliabilityScoreEvent[]>(`/customers/${id}/reliability-events`),
  getReliabilityParams: () => http<ReliabilityParams>("/settings/reliability"),
  getRoles: () => http<Role[]>("/roles"),
  getStaff: () => http<StaffUser[]>("/staff"),
};

export const rulesService: RulesService = isMock ? mockRulesService : apiRulesService;

/** Recalcul local du score : utile pour l'affichage instantané côté back-office. */
export const recalculateScore = (
  events: ReliabilityScoreEvent[],
  params: ReliabilityParams,
  counts: { ordersCount: number; noShowCount: number; manualTier?: Customer["tier"] },
) => {
  const score = computeScore(events, new Date(), params);
  return { score, tier: tierFromScore(score, params, counts) };
};
