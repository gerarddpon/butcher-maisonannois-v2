/**
 * Accès gradué aux commandes (C-10).
 * ────────────────────────────────────────────────────────────────────────────
 * Trois niveaux, et un seul jeton par commande :
 *
 *   G1 — numéro de commande **et** e-mail ou téléphone : statut seul. Rien à
 *        prouver de plus, rien à divulguer de plus. Le statut est déjà dans
 *        l'e-mail de confirmation ; l'écran ne fait que le remettre à jour.
 *   G2 — code à six chiffres envoyé à l'adresse de la commande : détail, lots,
 *        factures, réclamation, rétractation. Le jeton posé au succès ne vaut
 *        que pour **cette** commande et expire en 30 minutes.
 *   Membre — session de compte : tout, sur toutes ses commandes.
 *
 * Aucun jeton n'est lisible par le client au-delà du cookie qu'il porte, et
 * aucune page ne prend un identifiant de commande pour un droit.
 */

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Order } from "@/core/domain/orders";
import { checkToken } from "@/portal/auth/tokens";
import { currentSession, ORDER_COOKIE, orderCookieSecure, grantOrderAccess, revokeOrderAccess } from "@/portal/auth/session";
import { normalizeEmail } from "@/portal/auth/tokens";
import { portalOrderByReference } from "@/portal/services/portal-orders";

export type AccessLevel = "member" | "guest" | "status" | "none";

export type OrderAccess =
  | { level: "member"; order: Order }
  | { level: "guest"; order: Order; email: string }
  | { level: "status"; order: Order }
  | { level: "none" };

/** Niveau d'accès effectif pour une commande donnée. */
export async function orderAccess(reference: string): Promise<OrderAccess> {
  const order = await portalOrderByReference(reference);
  if (!order) return { level: "none" };

  const session = await currentSession();
  if (session) {
    const mine =
      normalizeEmail(order.customerEmail) === session.customer.emailNormalized ||
      order.customerId === session.customer.id;
    if (mine) return { level: "member", order };
  }

  const store = await cookies();
  const secret = store.get(ORDER_COOKIE)?.value;
  if (secret) {
    const check = checkToken(secret, "order_access");
    if (check.ok && check.token.orderRef?.toUpperCase() === order.reference.toUpperCase()) {
      return { level: "guest", order, email: check.token.emailNormalized };
    }
  }

  /* Accès « statut » : accordé par la page de suivi après vérification du couple
   * référence + e-mail/téléphone, matérialisé par un cookie court. */
  const statusSecret = store.get(`${ORDER_COOKIE}_status`)?.value;
  if (statusSecret) {
    const check = checkToken(statusSecret, "order_access");
    if (check.ok && check.token.orderRef?.toUpperCase() === order.reference.toUpperCase()) {
      return { level: "status", order };
    }
  }

  return { level: "none" };
}

/** Exige le détail : redirige vers la demande de code si nécessaire. */
export async function requireOrderDetail(reference: string): Promise<Extract<OrderAccess, { level: "member" | "guest" }>> {
  const access = await orderAccess(reference);
  if (access.level === "member" || access.level === "guest") return access;
  if (access.level === "none") redirect("/track?erreur=commande-introuvable");
  redirect(`/track/${encodeURIComponent(access.order.reference)}?etape=code`);
}

export async function openOrderSession(secret: string): Promise<void> {
  await grantOrderAccess(secret, await orderCookieSecure());
}

export async function closeOrderSession(): Promise<void> {
  await revokeOrderAccess();
  const store = await cookies();
  store.delete(`${ORDER_COOKIE}_status`);
}

/**
 * Ouvre l'accès « statut » (G1) : un jeton court, lié à une commande, posé après
 * vérification du couple référence + e-mail **ou** téléphone.
 */
export async function openStatusAccess(secret: string): Promise<void> {
  const store = await cookies();
  store.set(`${ORDER_COOKIE}_status`, secret, {
    httpOnly: true,
    sameSite: "lax",
    secure: await orderCookieSecure(),
    path: "/",
    maxAge: 30 * 60,
  });
}
