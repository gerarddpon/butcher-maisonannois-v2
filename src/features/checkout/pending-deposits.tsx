"use client";

import * as React from "react";
import { flushPendingOrders } from "@/services/order-deposit";

/**
 * ══ LE TAMPON DES DÉPÔTS, VIDÉ À LA PREMIÈRE OCCASION ═════════════════════
 *
 * Une commande peut être conclue alors que le dépôt serveur n'aboutit pas :
 * onglet fermé trop tôt, réseau coupé une seconde, serveur qui redémarre. Dans
 * ce cas elle est gardée dans une file locale (`order-deposit.ts`) plutôt
 * qu'être perdue pour l'espace client — alors qu'elle existe, elle, côté
 * boutique.
 *
 * Ce composant ne rend rien. Il vit dans la mise en page de la boutique et
 * vide la file à chaque affichage : dès que le serveur répond, les commandes
 * en attente rejoignent « Mes commandes » sans que personne n'ait à y penser.
 *
 * ── Pourquoi pas un `setInterval` ────────────────────────────────────────
 * Une minuterie qui interroge le serveur toutes les trente secondes pour un
 * cas qui arrive une fois par mois serait du bruit permanent pour un
 * incident rare. On essaie quand l'utilisateur navigue — c'est-à-dire quand il
 * est là — et l'on s'arrête dès un échec : réessayer en boucle contre un
 * serveur absent ne fait qu'user la batterie.
 */
export function PendingDeposits() {
  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      /* Un léger différé : on laisse la page se peindre avant de parler au
       * réseau. Un dépôt n'est jamais urgent au point de retarder l'affichage. */
      await new Promise((resolve) => setTimeout(resolve, 600));
      if (cancelled) return;
      await flushPendingOrders();
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
