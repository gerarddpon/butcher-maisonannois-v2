/**
 * Laissez-passer de retrait — QR et code, générés côté serveur.
 * ────────────────────────────────────────────────────────────────────────────
 * L'ancien `/compte` affichait un QR de retrait sur la confirmation de commande : c'est
 * ce que le boucher scanne au comptoir, et le seul élément du parcours qui
 * évite de faire l'aller-retour nom → numéro de commande à voix haute. Le
 * portail ne l'avait pas. Il est ici.
 *
 * Trois précautions :
 *
 *   · le QR est produit **sur le serveur** (`qrcode`), pas par un script CDN :
 *     la page se lit sans JavaScript, et aucune donnée de commande ne part vers
 *     un tiers ;
 *   · la charge utile est le jeton de la commande (`maison-annois://order/…`),
 *     **jamais** le numéro seul : un numéro de commande scanne et s'énonce,
 *     un jeton signe la remise ;
 *   · l'image est rendue en `<img>` avec un texte alternatif qui dit à quoi
 *     elle sert — un QR sans alternative est un carré gris pour un lecteur
 *     d'écran.
 */

import QRCode from "qrcode";
import type { Order } from "@/core/domain/orders";

export type PickupPass = {
  /** Image du QR, prête pour `<img src>`. */
  dataUrl: string;
  /** Code à énoncer au comptoir (« AN-9001 »). */
  code: string;
  /** Charge utile encodée, utile aux tests et au support. */
  payload: string;
};

const PASS_COLOURS = { dark: "#121316", light: "#ffffff" } as const;

export async function pickupPassFor(order: Pick<Order, "reference" | "qrPayload" | "securityToken">): Promise<PickupPass> {
  const payload = order.qrPayload || `maison-annois://order/${order.reference}`;
  const dataUrl = await QRCode.toDataURL(payload, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 320,
    color: PASS_COLOURS,
  });
  return { dataUrl, code: order.securityToken || order.reference, payload };
}

/**
 * Le retrait est-il encore à venir ? Un laissez-passer n'a de sens que tant que
 * la commande attend son porteur : il disparaît une fois la commande remise,
 * annulée ou non honorée.
 */
export const passIsRelevant = (order: Pick<Order, "status">): boolean =>
  !["collected", "closed", "cancelled", "no_show"].includes(order.status);
