import type { OrderStatus, RoleKey, TransitionActor } from "@/core/domain/orders";

/* ────────────────────────────────────────────────────────────────────────────
 * MACHINE À ÉTATS DES COMMANDES — transitions autorisées, déclencheurs,
 * notifications. Source unique de vérité partagée storefront / back-office.
 * ──────────────────────────────────────────────────────────────────────── */

export type Transition = {
  from: OrderStatus;
  to: OrderStatus;
  label: string;
  /** Qui peut déclencher la transition. */
  roles: TransitionActor[];
  trigger: "customer" | "staff" | "system" | "payment";
  /** Notification envoyée (clé de template). */
  notification?: string;
  /** Garde-fou : la transition exige un poids réel saisi. */
  requiresWeighing?: boolean;
  requiresReason?: boolean;
};

export const ORDER_STATUS_META: Record<OrderStatus, { label: string; tone: string; description: string }> = {
  draft: { label: "Brouillon", tone: "neutral", description: "Panier en cours, non validé." },
  pending_payment: { label: "En attente de paiement", tone: "warning", description: "Le client doit régler les arrhes ou le montant total." },
  paid_deposit: { label: "Arrhes réglées", tone: "info", description: "Arrhes encaissés, en attente de confirmation atelier." },
  confirmed: { label: "Confirmée", tone: "info", description: "Commande validée, planifiée dans la liste de découpe." },
  in_preparation: { label: "En préparation", tone: "brass", description: "Le boucher découpe et prépare la commande." },
  weighed: { label: "Pesée", tone: "brass", description: "Poids réel saisi, prix final calculé, solde à régler." },
  ready: { label: "Prête au retrait", tone: "success", description: "Commande prête au comptoir Click & Collect." },
  shipped: { label: "Expédiée", tone: "success", description: "Colis remis au transporteur réfrigéré." },
  collected: { label: "Retirée", tone: "success", description: "Commande remise au client, solde encaissé." },
  closed: { label: "Clôturée", tone: "neutral", description: "Cycle terminé, facture disponible." },
  cancelled: { label: "Annulée", tone: "danger", description: "Commande annulée, remboursement éventuel." },
  no_show: { label: "Non retirée", tone: "danger", description: "Le client ne s'est pas présenté dans le délai de grâce." },
};

export const ORDER_TRANSITIONS: Transition[] = [
  { from: "draft", to: "pending_payment", label: "Envoyer au paiement", roles: ["owner", "manager", "counter"], trigger: "customer" },
  { from: "pending_payment", to: "paid_deposit", label: "Paiement reçu", roles: ["owner", "manager", "counter"], trigger: "payment", notification: "order_confirmation" },
  { from: "pending_payment", to: "confirmed", label: "Valider sans paiement (comptoir)", roles: ["owner", "manager", "counter"], trigger: "staff", notification: "order_confirmation", requiresReason: true },
  { from: "paid_deposit", to: "confirmed", label: "Confirmer", roles: ["owner", "manager"], trigger: "staff" },
  { from: "confirmed", to: "in_preparation", label: "Lancer la préparation", roles: ["owner", "manager", "butcher"], trigger: "staff", notification: "order_in_preparation" },
  { from: "in_preparation", to: "weighed", label: "Enregistrer le poids réel", roles: ["owner", "manager", "butcher"], trigger: "staff", notification: "order_weighed" },
  { from: "weighed", to: "ready", label: "Marquer prête au retrait", roles: ["owner", "manager", "butcher", "counter"], trigger: "staff", notification: "order_ready_pickup", requiresWeighing: true },
  { from: "weighed", to: "shipped", label: "Remettre au transporteur", roles: ["owner", "manager", "butcher"], trigger: "staff", notification: "order_shipped", requiresWeighing: true },
  { from: "ready", to: "collected", label: "Remise au client (QR)", roles: ["owner", "manager", "counter"], trigger: "staff" },
  { from: "shipped", to: "closed", label: "Livraison confirmée", roles: ["owner", "manager"], trigger: "system" },
  { from: "collected", to: "closed", label: "Clôturer", roles: ["owner", "manager", "counter"], trigger: "staff" },
  { from: "ready", to: "no_show", label: "Marquer non retirée", roles: ["owner", "manager"], trigger: "staff", notification: "order_no_show", requiresReason: true },
  { from: "confirmed", to: "cancelled", label: "Annuler", roles: ["owner", "manager", "customer"], trigger: "staff", requiresReason: true },
  { from: "in_preparation", to: "cancelled", label: "Annuler (produit entamé)", roles: ["owner", "manager"], trigger: "staff", requiresReason: true },
  { from: "no_show", to: "closed", label: "Clôturer après non-retrait", roles: ["owner", "manager"], trigger: "staff" },
];

export const canTransition = (from: OrderStatus, to: OrderStatus, actor: TransitionActor): boolean => {
  const transition = ORDER_TRANSITIONS.find((tr) => tr.from === from && tr.to === to);
  return transition ? transition.roles.includes(actor) : false;
};

export const availableTransitions = (from: OrderStatus, actor: TransitionActor): Transition[] =>
  ORDER_TRANSITIONS.filter((t) => t.from === from && t.roles.includes(actor));

/** Colonnes du Kanban atelier. */
export const KANBAN_COLUMNS: { key: OrderStatus; label: string; hint: string }[] = [
  { key: "paid_deposit", label: "Nouvelles", hint: "À confirmer par l'atelier" },
  { key: "confirmed", label: "À découper", hint: "Figureront sur la liste de découpe" },
  { key: "in_preparation", label: "En préparation", hint: "En cours de découpe" },
  { key: "weighed", label: "Pesées", hint: "Solde à encaisser" },
  { key: "ready", label: "Prêtes", hint: "En attente du retrait" },
  { key: "shipped", label: "Expédiées", hint: "Suivi transporteur" },
];
