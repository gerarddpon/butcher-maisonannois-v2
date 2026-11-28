import type { Order, Customer, WasteLog, AuditLogEntry, NotificationLog } from "@/core/domain/orders";
import { mockOrders } from "./data/orders";
import { mockCustomers } from "./data/customers";

/**
 * Persistance de démonstration.
 * En mode mock, les mutations (commande créée, pesée, changement de statut)
 * sont écrites dans le navigateur. En production, ces mêmes opérations
 * passent par l'API : les composants n'en savent rien.
 */

const ORDERS_KEY = "ma-mock-orders-v1";
const CUSTOMERS_KEY = "ma-mock-customers-v1";
const WASTE_KEY = "ma-mock-waste-v1";
const AUDIT_KEY = "ma-mock-audit-v1";
const NOTIF_KEY = "ma-mock-notifications-v1";

const canPersist = (): boolean => typeof window !== "undefined" && typeof window.localStorage !== "undefined";

const read = <T,>(key: string, fallback: T): T => {
  if (!canPersist()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const write = <T,>(key: string, value: T): void => {
  if (!canPersist()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota dépassé : la démonstration continue sans persistance */
  }
};

/* ── Commandes ──────────────────────────────────────────────────────────── */

export const loadOrders = (): Order[] => {
  const stored = read<Order[]>(ORDERS_KEY, []);
  const byRef = new Map(stored.map((order) => [order.reference, order]));
  return [...stored, ...mockOrders.filter((order) => !byRef.has(order.reference))];
};

export const saveOrder = (order: Order): void => {
  const stored = read<Order[]>(ORDERS_KEY, []);
  const next = [order, ...stored.filter((item) => item.reference !== order.reference)];
  write(ORDERS_KEY, next.slice(0, 60));
};

/* ── Clients ────────────────────────────────────────────────────────────── */

export const loadCustomers = (): Customer[] => {
  const stored = read<Customer[]>(CUSTOMERS_KEY, []);
  const byId = new Map(stored.map((customer) => [customer.id, customer]));
  return [...stored, ...mockCustomers.filter((customer) => !byId.has(customer.id))];
};

export const saveCustomer = (customer: Customer): void => {
  const stored = read<Customer[]>(CUSTOMERS_KEY, []);
  write(CUSTOMERS_KEY, [customer, ...stored.filter((item) => item.id !== customer.id)]);
};

/* ── Atelier : pertes, audit, notifications ─────────────────────────────── */

export const loadWaste = (): WasteLog[] => read<WasteLog[]>(WASTE_KEY, []);
export const saveWaste = (entry: WasteLog): void => write(WASTE_KEY, [entry, ...loadWaste()]);

export const loadAudit = (): AuditLogEntry[] => read<AuditLogEntry[]>(AUDIT_KEY, []);
export const saveAudit = (entry: AuditLogEntry): void => write(AUDIT_KEY, [entry, ...loadAudit()]);

export const loadNotifications = (): NotificationLog[] => read<NotificationLog[]>(NOTIF_KEY, []);
export const saveNotification = (entry: NotificationLog): void =>
  write(NOTIF_KEY, [entry, ...loadNotifications()]);
