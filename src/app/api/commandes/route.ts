/**
 * ══ POST /api/commandes — la boutique dépose sa commande ══════════════════
 *
 * C'est le seul point par lequel une commande passée en boutique entre dans
 * l'espace client. Avant cette route, il n'existait pas : le tunnel écrivait
 * dans le `localStorage` du visiteur et le portail ne voyait rien.
 *
 * ── Qui a le droit de déposer quoi ────────────────────────────────────────
 * La commande doit être déposée **au nom de la personne qui la passe** :
 *
 *   · si une session client existe, l'adresse de la commande doit être celle
 *     du compte. Une commande pour l'adresse d'autrui est refusée — sans
 *     cette garde, n'importe qui pourrait remplir « Mes commandes » de
 *     quelqu'un d'autre, et transformer la page de suivi en outil
 *     d'énumération ;
 *   · si aucune session n'existe (commande en tant qu'invité), la commande
 *     est acceptée : c'est le parcours normal de la capture 17, où l'on suit
 *     sa commande avec son numéro et son adresse. Elle apparaîtra dans
 *     l'espace client le jour où la personne créera son compte avec **cette**
 *     adresse — c'est exactement le lien promis à la confirmation.
 *
 * ── Pourquoi une route et pas une action serveur ─────────────────────────
 * Une action serveur rattache son résultat à une page et rejoue son rendu ;
 * elle est faite pour un formulaire. Ici l'appelant est un tunnel client qui
 * doit savoir, avant de rediriger, si sa commande a bien été enregistrée. Une
 * route rend un statut et un corps JSON, ce qui est exactement la question
 * posée : « est-ce écrit, oui ou non ? »
 */

import { NextResponse } from "next/server";
import { currentCustomer } from "@/portal/auth/session";
import { normalizeEmail } from "@/portal/auth/tokens";
import type { Order } from "@/core/domain/orders";
import { ingestOrder } from "@/portal/services/orders-ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "corps-illisible" }, { status: 400 });
  }

  const order = (body as { order?: unknown })?.order;
  if (!order || typeof order !== "object") {
    return NextResponse.json({ error: "commande-manquante" }, { status: 400 });
  }

  const candidate = order as Order;
  const customer = await currentCustomer();

  /* Un compte connecté ne dépose que ses propres commandes. */
  if (customer && normalizeEmail(candidate.customerEmail ?? "") !== normalizeEmail(customer.email)) {
    return NextResponse.json({ error: "commande-d-un-autre-compte" }, { status: 403 });
  }

  const result = await ingestOrder(candidate);
  if (!result.ok) {
    const status = result.error === "conflit" ? 409 : 422;
    return NextResponse.json({ error: result.error }, { status });
  }

  return NextResponse.json(
    {
      reference: result.reference,
      created: result.created,
      invoiceNumber: result.invoiceNumber,
      /* La cagnotte RÉELLEMENT imputée. Le tunnel s'en sert pour rafraîchir le
       * solde affiché : si le serveur en a retenu moins que demandé, le client
       * doit le voir tout de suite, pas le découvrir sur sa facture. */
      wallet: result.wallet,
      pointsEarned: result.pointsEarned,
      /* L'adresse est résolue côté serveur : la confirmation s'en sert pour
       * proposer le lien vers l'espace client, sans que le navigateur ait à
       * décider de ce qu'il a le droit de voir. */
      compte: customer ? "connecte" : "invite",
    },
    { status: result.created ? 201 : 200 },
  );
}
