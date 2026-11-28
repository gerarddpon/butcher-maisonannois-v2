import "server-only";
import { redirect } from "next/navigation";
import { currentSession } from "./session";
import type { PortalCustomer } from "@/portal/data/store";

/**
 * Garde de session serveur (défense en profondeur avec `src/middleware.ts`).
 * Rejette toute URL externe sur `suite` pour empêcher les redirections ouvertes.
 */
export async function requireCustomer(next = "/account"): Promise<PortalCustomer> {
  const context = await currentSession();
  if (!context) redirect(`/account/login?suite=${encodeURIComponent(safeNext(next))}`);
  if (context.customer.status === "pending_verification") redirect("/account/verify?renvoyer=1");
  if (context.customer.status === "anonymised") redirect("/account/login");
  return context.customer;
}

/** N'accepte qu'un chemin interne : `//evil.com` et les URL absolues sont rejetés. */
export function safeNext(value: string | undefined, fallback = "/account"): string {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  return value;
}
