import { http, simulateLatency } from "./http/client";
import { isMock } from "@/core/config/env";
import type { CartLine } from "@/core/domain/orders";
import type { Order, OrderStatus, Payment, WasteLog, AuditLogEntry, NotificationLog, Review, Recipe } from "@/core/domain/orders";
import { mockOrders } from "@/mocks/data/orders";
import { loadOrders, saveOrder, loadWaste, saveWaste, loadAudit, saveAudit, loadNotifications, saveNotification } from "@/mocks/persistence";
import { mockWasteLogs, mockAuditLog, mockNotificationLog, mockReviews, mockRecipes, mockGlossary, mockFaq, mockHeritageMilestones, mockReassuranceMessages } from "@/mocks/data/content";

export type CreateOrderInput = {
  customer: { firstName: string; lastName: string; email: string; phone: string; marketingOptIn: boolean };
  mode: "pickup" | "delivery";
  storeId: string;
  slotId: string;
  /**
   * Le créneau tel que le client l'a VU (« Mer. 18 nov. · 11h00 – 11h30 »).
   *
   * Sans lui, la commande retombait sur « à confirmer » — et ce libellé
   * remontait jusque dans l'espace client, où le client lisait qu'il n'avait
   * pas de créneau alors qu'il venait d'en choisir un. Un créneau existe au
   * moment où il est choisi ; le taire demande au client de nous croire sur
   * parole, et il a raison de ne pas le faire.
   *
   * On reçoit aussi la fin, pour que la fenêtre de retrait s'affiche entière.
   */
  slotLabel?: string;
  slotEndTime?: string;
  /**
   * Cagnotte imputée sur cette commande, en centimes (GAP-12).
   *
   * Le tunnel l'a calculée depuis le solde du compte et l'a affichée ; la
   * commande la porte pour que le montant dû corresponde à ce que le client a
   * lu. Le débit des points, lui, se fait côté serveur à l'ingestion — un
   * client ne débite pas son propre porte-monnaie.
   */
  walletCents?: number;
  lines: CartLine[];
  notes?: string;
  paymentIntentId?: string;
  /** Mode de règlement choisi par le client quand il a le choix. */
  paymentChoice?: "deposit" | "online-full" | "counter";
  /** Arrhes calculées côté serveur (autorité) — recalculées ici par sécurité. */
  depositCents: number;
};

export type WeighingInput = { orderId: string; lines: { lineId: string; realGrams: number }[]; staffName: string };

export interface OrderService {
  createOrder(input: CreateOrderInput): Promise<Order>;
  getOrder(reference: string): Promise<Order | null>;
  getOrders(filter?: { customerId?: string; status?: OrderStatus[]; storeId?: string }): Promise<Order[]>;
  weighOrder(input: WeighingInput): Promise<Order>;
  transitionStatus(orderId: string, to: OrderStatus, staffName: string, reason?: string): Promise<Order>;
  /** Paiement simulé (Stripe côté serveur en production). */
  createPaymentIntent(amountCents: number, metadata: Record<string, string>): Promise<{ clientSecret: string; id: string }>;
  confirmPayment(orderId: string, amountCents: number, type: Payment["type"]): Promise<Payment>;
  getReviews(productSlug?: string): Promise<Review[]>;
  getRecipes(): Promise<Recipe[]>;
  getRecipe(slug: string): Promise<Recipe | null>;
  getWasteLogs(): Promise<WasteLog[]>;
  getAuditLog(): Promise<AuditLogEntry[]>;
  getNotificationLog(): Promise<NotificationLog[]>;
  getGlossary(): Promise<typeof mockGlossary>;
  getFaq(): Promise<typeof mockFaq>;
  getHeritage(): Promise<typeof mockHeritageMilestones>;
  getReassurance(): Promise<string[]>;
}

/* En mode démonstration, les mutations sont persistées dans le navigateur :
 * la confirmation de commande, la pesée et les changements de statut restent
 * visibles après un rechargement. Le backend réel prend le relais en mode api. */
const memoryOrders: Order[] = loadOrders();
const persistOrder = (order: Order): void => saveOrder(order);

const isoNow = () => new Date().toISOString();

const mockOrderService: OrderService = {
  async createOrder(input) {
    await simulateLatency(420);
    /* ── La référence doit être unique, et elle ne l'était pas ────────────
     * `2500 + memoryOrders.length` numérote à partir de la liste du
     * NAVIGATEUR. Deux personnes, ou deux profils de navigateur, obtenaient
     * donc la même référence pour deux commandes différentes : mesuré
     * `CMD-2510` deux fois. En base, cela ne se voyait pas parce que chaque
     * navigation avait sa propre liste ; depuis que la commande rejoint un
     * magasin serveur commun, une collision écrase une commande réelle.
     *
     * La référence porte maintenant la date et un suffixe aléatoire : deux
     * commandes créées à la même seconde ne se rencontrent pas. Le format
     * `CMD-` suivi de chiffres reste (c'est celui que la capture 17 montre
     * et celui que le formulaire de suivi valide) — les chiffres sont
     * simplement tirés, pas comptés. */
    const stamp = Date.now().toString().slice(-6);
    const suffix = Math.floor(Math.random() * 900 + 100);
    const reference = `CMD-${stamp}${suffix}`;
    const lines = input.lines.map((line, index) => ({
      id: `ol-${index + 1}`,
      productId: line.productId,
      slug: line.slug,
      name: line.name,
      image: line.image,
      saleMode: line.saleMode,
      quantity: line.quantity,
      pricePerKgCents: line.pricePerKgCents,
      estimatedGrams: line.estimatedGrams,
      realGrams: null,
      estimatedTotalCents: line.estimatedTotalCents,
      finalTotalCents: null,
      varianceCents: null,
      variancePercent: null,
      depositClass: line.depositClass,
      options: line.options,
      note: line.note,
      lineDepositCents: 0,
    }));
    const estimatedTotalCents = lines.reduce((t, l) => t + l.estimatedTotalCents, 0);
    /* ── Ce qui a été payé, et avec quoi ──────────────────────────────────
     * `depositCents` est le montant passés sur la CARTE : le tunnel l'a déjà
     * diminué de la cagnotte. On recompose donc le règlement en deux parts
     * (carte + cagnotte) au lieu de laisser la cagnotte disparaître du
     * document : sans les deux parts, une commande soldée par la cagnotte
     * afficherait « reste à payer » alors que le client n'a rien à devoir.
     *
     * La cagnotte est ici bornée au reliquat ; le serveur la réexamine à
     * l'ingestion avec le solde réel du compte. */
    const cardCents = Math.max(0, Math.min(input.depositCents, estimatedTotalCents));
    const walletCents = Math.max(0, Math.min(Math.floor(input.walletCents ?? 0), estimatedTotalCents - cardCents));
    const paidCents = cardCents + walletCents;
    const order: Order = {
      id: reference,
      reference,
      customerId: `cust-${input.customer.email.replace(/[^a-z0-9]/gi, "").slice(0, 10)}`,
      customerName: `${input.customer.firstName} ${input.customer.lastName}`,
      customerEmail: input.customer.email,
      customerPhone: input.customer.phone,
      channel: "web",
      status: "confirmed",
      mode: input.mode,
      storeId: input.storeId,
      storeName: "Boutique de Sannois",
      slotId: input.slotId,
      slotLabel: input.slotLabel ?? "à confirmer",
      slotDate: input.slotId.split(":")[1] ?? isoNow().slice(0, 10),
      slotStartTime: input.slotId.split(":")[2] ?? "10:00",
      /* `endTime` n'existe pas dans le modèle de commande ; la fin du créneau
       * se déduit de la fenêtre affichée, qui la porte déjà dans son libellé. */
      lines,
      estimatedTotalCents,
      finalTotalCents: null,
      deposit: {
        amountCents: cardCents,
        balanceCents: Math.max(0, estimatedTotalCents - paidCents),
        percent: estimatedTotalCents ? Math.round((paidCents / estimatedTotalCents) * 100) : 0,
        concernedLineIds: lines.map((l) => l.id),
        appliedRules: [],
        customerExplanation: "",
        onlineChoiceAllowed: true,
        counterAllowed: input.mode === "pickup",
        reasons: [],
        ruleVersionId: "rv-4",
        computedAt: isoNow(),
      },
      payments: cardCents > 0
        ? [{
            id: `pay-${reference}`,
            orderId: reference,
            type: "deposit",
            status: "captured",
            amountCents: cardCents,
            capturedCents: cardCents,
            refundedCents: 0,
            method: "card",
            provider: "stripe",
            providerRef: input.paymentIntentId ?? `pi_${reference}`,
            createdAt: isoNow(),
          }]
        : [],
      paidCents,
      walletCents,
      balanceDueCents: Math.max(0, estimatedTotalCents - paidCents),
      createdAt: isoNow(),
      updatedAt: isoNow(),
      preparationDueAt: isoNow(),
      timeline: [{
        id: "tl-1",
        orderId: reference,
        status: "confirmed",
        at: isoNow(),
        authorName: "Système",
        channel: "system",
        message: `Commande confirmée · ${cardCents > 0 ? "arrhes encaissés" : walletCents > 0 ? "cagnotte imputée" : "règlement au retrait"}.`,
      }],
      ruleVersionId: "rv-4",
      securityToken: `MA-${reference.slice(-4)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      qrPayload: `maison-annois://order/${reference}`,
      notes: input.notes,
      riskFlags: [],
    };
    memoryOrders.unshift(order);
    persistOrder(order);
    return order;
  },

  async getOrder(reference) {
    await simulateLatency(120);
    return memoryOrders.find((o) => o.reference === reference || o.id === reference) ?? null;
  },

  async getOrders(filter = {}) {
    await simulateLatency(180);
    let items = [...memoryOrders];
    if (filter.customerId) items = items.filter((o) => o.customerId === filter.customerId);
    if (filter.storeId) items = items.filter((o) => o.storeId === filter.storeId);
    if (filter.status?.length) items = items.filter((o) => filter.status!.includes(o.status));
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async weighOrder({ orderId, lines, staffName }) {
    await simulateLatency(320);
    const order = memoryOrders.find((o) => o.reference === orderId);
    if (!order) throw new Error("Commande introuvable");
    lines.forEach(({ lineId, realGrams }) => {
      const line = order.lines.find((l) => l.id === lineId);
      if (!line || line.saleMode !== "weight") return;
      line.realGrams = realGrams;
      line.finalTotalCents = Math.round((line.pricePerKgCents * realGrams) / 1000) * line.quantity;
      line.varianceCents = line.finalTotalCents - line.estimatedTotalCents;
      line.variancePercent = Number(((line.varianceCents / line.estimatedTotalCents) * 100).toFixed(1));
      line.weighedAt = isoNow();
      line.weighedBy = staffName;
    });
    const weighed = order.lines.every((l) => l.realGrams !== null || l.saleMode !== "weight");
    if (weighed) {
      order.finalTotalCents = order.lines.reduce((t, l) => t + (l.finalTotalCents ?? l.estimatedTotalCents), 0);
      order.balanceDueCents = Math.max(0, order.finalTotalCents - order.paidCents);
      order.status = "weighed";
      order.weighingCompletedAt = isoNow();
      order.timeline.push({
        id: `tl-${order.timeline.length + 1}`,
        orderId: order.reference,
        status: "weighed",
        at: isoNow(),
        authorName: staffName,
        channel: "staff",
        message: "Poids réel enregistré, prix final calculé.",
      });
    }
    persistOrder(order);
    return order;
  },

  async transitionStatus(orderId, to, staffName, reason) {
    await simulateLatency(220);
    const order = memoryOrders.find((o) => o.reference === orderId);
    if (!order) throw new Error("Commande introuvable");
    order.status = to;
    order.updatedAt = isoNow();
    if (to === "collected") order.collectedAt = isoNow();
    if (to === "no_show") order.noShowAt = isoNow();
    order.timeline.push({
      id: `tl-${order.timeline.length + 1}`,
      orderId: order.reference,
      status: to,
      at: isoNow(),
      authorName: staffName,
      channel: "staff",
      message: reason ?? "Statut mis à jour.",
    });
    persistOrder(order);
    saveNotification({
      id: `n-${Date.now()}`,
      orderId: order.reference,
      customerId: order.customerId,
      templateKey: to === "ready" ? "order_ready_pickup" : to === "weighed" ? "order_weighed" : to === "no_show" ? "order_no_show" : "order_confirmation",
      channel: "email",
      recipient: order.customerEmail,
      sentAt: isoNow(),
      status: "sent",
      consentBasis: "transactional",
    });
    return order;
  },

  async createPaymentIntent(amountCents, metadata) {
    await simulateLatency(300);
    return { clientSecret: `pi_demo_secret_${Math.random().toString(36).slice(2, 14)}`, id: `pi_demo_${Object.keys(metadata).length}` };
  },

  async confirmPayment(orderId, amountCents, type) {
    await simulateLatency(260);
    const order = memoryOrders.find((o) => o.reference === orderId);
    const payment: Payment = {
      id: `pay-${orderId}-${Date.now()}`,
      orderId,
      type,
      status: "captured",
      amountCents,
      capturedCents: amountCents,
      refundedCents: 0,
      method: "card",
      provider: "stripe",
      providerRef: `pi_${Date.now()}`,
      createdAt: isoNow(),
    };
    if (order) {
      order.payments.push(payment);
      order.paidCents += amountCents;
      order.balanceDueCents = Math.max(0, (order.finalTotalCents ?? order.estimatedTotalCents) - order.paidCents);
      persistOrder(order);
    }
    return payment;
  },

  async getReviews(productSlug) {
    await simulateLatency(100);
    return productSlug ? mockReviews.filter((r) => r.productSlug === productSlug) : mockReviews;
  },
  async getRecipes() {
    await simulateLatency(80);
    return mockRecipes;
  },
  async getRecipe(slug) {
    await simulateLatency(60);
    return mockRecipes.find((r) => r.slug === slug) ?? null;
  },
  async getWasteLogs() {
    await simulateLatency(60);
    return [...loadWaste(), ...mockWasteLogs];
  },
  async getAuditLog() {
    await simulateLatency(60);
    return [...loadAudit(), ...mockAuditLog];
  },
  async getNotificationLog() {
    await simulateLatency(60);
    return [...loadNotifications(), ...mockNotificationLog];
  },
  async getGlossary() {
    await simulateLatency(30);
    return mockGlossary;
  },
  async getFaq() {
    await simulateLatency(40);
    return mockFaq;
  },
  async getHeritage() {
    await simulateLatency(40);
    return mockHeritageMilestones;
  },
  async getReassurance() {
    await simulateLatency(20);
    return mockReassuranceMessages;
  },
};

const apiOrderService: OrderService = {
  createOrder: (input) => http<Order>("/orders", { method: "POST", body: input }),
  getOrder: (reference) => http<Order>(`/orders/${reference}`),
  getOrders: (filter = {}) => http<Order[]>(`/orders?${new URLSearchParams(filter as Record<string, string>).toString()}`),
  weighOrder: (input) => http<Order>(`/orders/${input.orderId}/weighing`, { method: "POST", body: input }),
  transitionStatus: (orderId, to, staffName, reason) =>
    http<Order>(`/orders/${orderId}/status`, { method: "PATCH", body: { to, staffName, reason } }),
  createPaymentIntent: (amountCents, metadata) =>
    http<{ clientSecret: string; id: string }>("/payments/intent", { method: "POST", body: { amountCents, metadata } }),
  confirmPayment: (orderId, amountCents, type) =>
    http<Payment>(`/orders/${orderId}/payments`, { method: "POST", body: { amountCents, type } }),
  getReviews: (slug) => http<Review[]>(`/reviews${slug ? `?product=${slug}` : ""}`),
  getRecipes: () => http<Recipe[]>("/recipes"),
  getRecipe: (slug) => http<Recipe>(`/recipes/${slug}`),
  getWasteLogs: () => http<WasteLog[]>("/waste-logs"),
  getAuditLog: () => http<AuditLogEntry[]>("/audit-log"),
  getNotificationLog: () => http<NotificationLog[]>("/notifications"),
  getGlossary: () => http("/glossary"),
  getFaq: () => http("/faq"),
  getHeritage: () => http("/heritage"),
  getReassurance: () => http<string[]>("/reassurance"),
};

export const orderService: OrderService = isMock ? mockOrderService : apiOrderService;
