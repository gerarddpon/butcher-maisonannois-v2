/**
 * Garde de session — le seul chemin par lequel une page du portail obtient
 * l'identité du client (spec H7 : « server-side checks, never trust the client »).
 *
 * `requireCustomer()` redirige vers la connexion en conservant la destination,
 * sans jamais la placer dans un cookie : un paramètre `?suite=` est suffisant et
 * se vérifie au retour (chemin interne uniquement, pour éviter une redirection
 * ouverte).
 */

import { redirect } from "next/navigation";
import { currentSession } from "./session";
import type { PortalCustomer } from "@/portal/data/store";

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
