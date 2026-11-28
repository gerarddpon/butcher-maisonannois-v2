"use server";

/**
 * Server Actions — cagnotte, bons et cartes cadeaux (F-18).
 * ────────────────────────────────────────────────────────────────────────────
 * Une seule opération est ouverte au client : **rattacher** à son compte une
 * carte cadeau qu'il possède déjà. Aucune action ne crée de valeur : le portail
 * n'émet ni point ni bon depuis l'espace client — un bon vient d'un geste
 * motivé, une carte d'un achat. C'est la contrepartie du critère « aucun bon
 * émis sans fondement enregistré ».
 *
 * Le code est vérifié en temps constant côté service ; le rattachement est
 * journalisé (qui, quand, quelle carte) pour que la réconciliation reste
 * auditable.
 */

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { requireCustomer } from "@/portal/auth/guard";
import { mutateDb } from "@/portal/data/store";
import { giftCardByCode } from "@/portal/services/wallet";
import { done, fail, str } from "./forms";

export async function attachGiftCardAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/wallet");
  const code = str(data, "code", 40).trim().toUpperCase();
  if (!code) fail("/account/wallet", "carte-inconnue");

  const card = giftCardByCode(code);
  if (!card) fail("/account/wallet", "carte-inconnue");
  if (card.expiresAt && new Date(card.expiresAt).getTime() < Date.now()) fail("/account/wallet", "carte-expiree");
  if (card.customerId === customer.id) fail("/account/wallet", "carte-deja-rattachee");
  /* Une carte déjà rattachée à un autre compte ne se « transfère » pas par
   * saisie de code : c'est une opération de service client, tracée. */
  if (card.customerId && card.customerId !== customer.id) fail("/account/wallet", "carte-deja-utilisee");

  mutateDb((db) => {
    const target = db.giftCards.find((candidate) => candidate.id === card.id);
    if (!target) return;
    target.customerId = customer.id;
    db.audit.push({
      id: randomUUID(),
      at: new Date().toISOString(),
      actor: `customer:${customer.id}`,
      action: "giftcard.attached",
      entity: target.code,
      detail: `Rattachement au compte · solde ${(target.balanceCents / 100).toFixed(2)} €`,
    });
  });

  revalidatePath("/account/wallet");
  done("/account/wallet", "carte-rattachee");
}
