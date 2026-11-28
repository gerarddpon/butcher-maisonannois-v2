import type { Order } from "@/core/domain/orders";
import type { FulfilmentChange, OrderOverridePatch } from "@/portal/repositories/contracts";
import type { OrderView } from "@/portal/services/orders";
import { storeInfo } from "@/portal/services/orders";
import { portalRepositories } from "@/portal/repositories/factory";

/** Lectures serveur destinées aux parcours branchés sur P13-F05. */
export function portalOrderByReference(reference: string): Promise<Order | null> {
  return portalRepositories().orders.findByReference(reference);
}

export function portalOrdersForCustomer(email: string): Promise<Order[]> {
  return portalRepositories().orders.listForCustomerEmail(email);
}

export function portalStoreInfo(storeId: string): Promise<OrderView["store"]> {
  return storeInfo(storeId);
}

export function savePortalOrderOverride(reference: string, patch: OrderOverridePatch, actor: string): Promise<Order> {
  return portalRepositories().orders.applyOverride(reference, patch, actor);
}

export function savePortalOrderFulfilment(reference: string, change: FulfilmentChange, actor: string): Promise<Order> {
  return portalRepositories().orders.updateFulfilment(reference, change, actor);
}
