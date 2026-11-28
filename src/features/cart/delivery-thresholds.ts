/**
 * Seuils de livraison — valeurs d'attente, jamais valeurs de vérité.
 *
 * Avant qu'une zone ne soit résolue (panier vide, code postal non saisi),
 * l'interface a besoin d'annoncer un ordre de grandeur : « plus que 12,00 €
 * pour la livraison offerte ». Elle le fait avec ces constantes.
 *
 * Dès que `fulfilmentService.resolveZone(postcode)` répond, ce sont
 * `DeliveryZone.feeCents` et `DeliveryZone.freeAboveCents` qui font foi, et
 * l'interface bascule dessus (voir `FulfilmentPanel`). Aucune règle
 * commerciale n'est donc décidée ici : on ne fait qu'éviter à trois écrans
 * de redéclarer trois fois le même nombre provisoire.
 *
 * Règle de projet respectée : aucun barème d'arrhes, de tolérance de pesée,
 * de capacité ou de délai n'apparaît dans un composant — ces montants-là
 * viennent tous de `DepositRuleVersion` / des services.
 */
export const PROVISIONAL_DELIVERY_FEE_CENTS = 1290;
export const PROVISIONAL_FREE_ABOVE_CENTS = 9900;
