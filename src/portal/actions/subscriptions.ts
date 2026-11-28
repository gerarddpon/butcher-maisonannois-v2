"use server";

/**
 * Server Actions — abonnements (F-17).
 * ────────────────────────────────────────────────────────────────────────────
 * Aucun de ces gestes ne modifie un mandat à partir de ce que le formulaire
 * prétend : l'abonnement est relu côté serveur, rattaché au client de la session,
 * puis la mutation passe par le service qui tient les invariants (préavis,
 * résiliation définitive, SCA puis mandat).
 *
 * La résiliation demande une confirmation en deux temps — un formulaire de
 * contrôle, puis une page de confirmation qui affiche la date et l'e-mail
 * envoyé. C'est l'exigence R4 : on ne résilie pas « au clic », on résilie avec
 * une trace.
 */

import { revalidatePath } from "next/cache";
import { requireCustomer } from "@/portal/auth/guard";
import { findOrder } from "@/portal/services/orders";
import { cancel, createFromOrder, pause, resume, skipNext, updateItems } from "@/portal/services/subscriptions";
import type { SubscriptionFrequency } from "@/portal/data/store";
import { done, fail, list, str } from "./forms";

const path = (id?: string): string => (id ? `/account/subscriptions/${id}` : "/account/subscriptions");

export async function createSubscriptionAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/subscriptions");
  const order = await findOrder(str(data, "orderRef", 40).toUpperCase());

  /* La commande doit être **au client connecté** : l'adresse vient de la
   * session, jamais du formulaire. */
  if (!order || order.customerEmail.toLowerCase() !== customer.email.toLowerCase()) {
    fail(path(), "commande-introuvable");
  }
  if (order.status !== "collected" && order.status !== "closed") {
    fail(path(), "abonnement-commande-non-remise");
  }

  const frequency = str(data, "frequency", 20) === "biweekly" ? "biweekly" : "weekly";
  const weekday = Number.parseInt(str(data, "weekday", 2), 10);
  const mandateType = str(data, "mandateType", 10) === "sepa" ? "sepa" : "card";

  const result = await createFromOrder({
    customerId: customer.id,
    email: customer.email,
    order,
    frequency: frequency as SubscriptionFrequency,
    weekday: Number.isFinite(weekday) ? weekday : 3,
    note: str(data, "note", 280),
    mandateType,
  });
  if (!result.ok) fail(path(), "abonnement-refuse");
  revalidatePath("/account/subscriptions");
  done(`/account/subscriptions/${result.subscription.id}`, "abonnement-cree");
}

export async function pauseSubscriptionAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/subscriptions");
  const id = str(data, "id", 60);
  const result = pause(customer.id, id);
  if (!result.ok) fail(path(id), "action-indisponible");
  revalidatePath(path(id));
  done(path(id), "abonnement-en-pause");
}

export async function resumeSubscriptionAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/subscriptions");
  const id = str(data, "id", 60);
  const result = resume(customer.id, id);
  if (!result.ok) fail(path(id), "action-indisponible");
  revalidatePath(path(id));
  done(path(id), "abonnement-repris");
}

export async function skipSubscriptionAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/subscriptions");
  const id = str(data, "id", 60);
  const result = skipNext(customer.id, id);
  if (!result.ok) fail(path(id), "action-indisponible");
  revalidatePath(path(id));
  done(path(id), "cycle-saute");
}

export async function updateSubscriptionItemsAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/subscriptions");
  const id = str(data, "id", 60);
  const slugs = list(data, "slug");
  const items = slugs.map((slug) => ({ slug, quantity: Number.parseInt(str(data, `quantity:${slug}`, 2) || "0", 10) || 0 }));
  const result = updateItems(customer.id, id, items);
  if (!result.ok) fail(path(id), "abonnement-vide");
  revalidatePath(path(id));
  done(path(id), "abonnement-modifie");
}

/** Étape 2 de la résiliation : le formulaire de confirmation, avec motif. */
export async function cancelSubscriptionAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/subscriptions");
  const id = str(data, "id", 60);
  if (str(data, "confirm", 20) !== "RESILIER") fail(path(id), "confirmation-requise");
  const result = await cancel(customer.id, id, customer.email, str(data, "reason", 200));
  if (!result.ok) fail(path(id), "action-indisponible");
  revalidatePath("/account/subscriptions");
  done(path(id), "abonnement-resilie");
}
