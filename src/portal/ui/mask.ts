/* Masquage d'une adresse e-mail, partagé serveur/client.
 *
 * Ce module ne porte PAS de `"use client"` : la page Suivi est un composant
 * serveur et doit pouvoir appeler `masquerEmail` directement. Placée dans
 * `resend-code.tsx` (qui est client), la fonction devenait invisible au
 * serveur — le rendu levait une 500 « Attempted to call masquerEmail() from
 * the server but masquerEmail is on the client ». Une fonction pure n'a rien
 * à faire dans un module client.
 */

/** `marie.lefevre@mail.fr` → `m***@mail.fr`. Assez pour reconnaître sa
 *  propre adresse, pas assez pour en découvrir une autre. */
export function masquerEmail(email: string): string {
  const [local, domaine] = email.split("@");
  if (!local || !domaine) return "l'adresse de la commande";
  return `${local.slice(0, 1)}***@${domaine}`;
}
