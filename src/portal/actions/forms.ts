/**
 * Boîte à outils commune aux Server Actions du portail.
 * ────────────────────────────────────────────────────────────────────────────
 * Le portail fonctionne **sans JavaScript** : un formulaire HTML, une action
 * serveur, une redirection qui porte le résultat dans l'URL (`?ok=…`, `?erreur=…`).
 * C'est plus robuste qu'un `useActionState` côté client, et c'est surtout la
 * seule façon de garantir que la rétractation et la connexion restent utilisables
 * sur un téléphone ancien ou avec un bloqueur de scripts.
 *
 * Aucun code d'erreur ne contient de donnée personnelle : les messages sont dans
 * `MESSAGES`, indexés par code.
 */

import { redirect } from "next/navigation";
import { REVIEW_POINTS } from "@/portal/services/reviews-tags";

export const str = (data: FormData, key: string, max = 2000): string => {
  const value = data.get(key);
  return typeof value === "string" ? value.slice(0, max) : "";
};

export const bool = (data: FormData, key: string): boolean => {
  const value = data.get(key);
  return value === "on" || value === "true" || value === "1";
};

export const list = (data: FormData, key: string): string[] =>
  data.getAll(key).filter((value): value is string => typeof value === "string");

export const withQuery = (path: string, params: Record<string, string | undefined>): string => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
  const query = search.toString();
  return query ? `${path}${path.includes("?") ? "&" : "?"}${query}` : path;
};

/** Redirige en portant le succès. Déclaré en `function` : TypeScript ne
 *  propage le `never` (et donc le rétrécissement de type après un échec) que
 *  pour une déclaration de fonction, pas pour une flèche exportée. */
export function done(path: string, code = "ok", extra: Record<string, string> = {}): never {
  redirect(withQuery(path, { ok: code, ...extra }));
}

/** Redirige en portant l'erreur — et l'ancre du champ fautif. */
export function fail(path: string, code: string, extra: Record<string, string> = {}): never {
  redirect(withQuery(path, { erreur: code, ...extra }));
}

/**
 * Messages destinés au client. Volontairement génériques sur tout ce qui
 * touche à l'existence d'un compte : deux codes différents pour « inconnu » et
 * « mot de passe faux » suffiraient à énumérer les clients.
 */
export const MESSAGES: Record<string, string> = {
  "session-courante": "La session que vous utilisez se ferme avec « Se déconnecter ».",
  "session-inconnue": "Cette session n'existe plus : la liste a été actualisée, réessayez.",
  ok: "C'est enregistré.",
  // Connexion / compte
  identifiants: "Identifiants incorrects. Vérifiez votre adresse e-mail et votre mot de passe.",
  verrouille: "Trop de tentatives. Réessayez dans quelques minutes.",
  "email-invalide": "Cette adresse e-mail n'est pas valide.",
  "email-non-verifie": "Votre adresse n'est pas encore confirmée : ouvrez le message que nous vous avons envoyé.",
  "mot-de-passe-court": "Le mot de passe doit contenir au moins 12 caractères.",
  "mot-de-passe-faible": "Ce mot de passe est trop devinable : choisissez une phrase de plusieurs mots.",
  "mot-de-passe-different": "Les deux mots de passe ne correspondent pas.",
  "mot-de-passe-incorrect": "Le mot de passe actuel est incorrect.",
  "mot-de-passe-identique": "Choisissez un mot de passe différent de l'actuel.",
  "mot-de-passe-externe": "Ce compte se connecte avec un fournisseur externe : le mot de passe se change chez lui.",
  "conditions-requises": "Les conditions générales doivent être acceptées pour créer un compte.",
  "champ-requis": "Un champ obligatoire est vide.",
  "telephone-invalide": "Ce numéro de téléphone ne semble pas valide.",
  "lien-invalide": "Ce lien n'est plus valable. Demandez-en un nouveau.",
  "admin-seulement": "Cette action appartient à la boutique.",
  // Commandes
  "commande-introuvable": "Cette commande n'existe pas.",
  "action-indisponible": "Cette action n'est plus disponible pour cette commande.",
  "code-incorrect": "Ce code ne correspond pas. Vérifiez le message reçu.",
  "code-expire": "Ce code a expiré. Demandez-en un nouveau.",
  "trop-d-essais": "Trop d'essais : demandez un nouveau code.",
  "creneau-verrouille": "La commande est entrée en préparation : appelez la boutique pour la modifier.",
  // Rétractation
  "lignes-requises": "Sélectionnez au moins un article.",
  "declaration-courte": "Indiquez en une phrase votre décision de vous rétracter.",
  "retractation-fermee": "La rétractation n'est pas ouverte pour cette commande.",
  // Réclamation
  "reclamation-fermee": "La réclamation n'est pas ouverte pour cette commande.",
  "message-court": "Décrivez le problème en quelques mots.",
  // Vie privée
  "confirmation-requise": "Saisissez le mot CONFIRMER pour valider la suppression.",
  "export-indisponible": "L'export n'a pas pu être produit. Réessayez ou écrivez-nous.",
  // Adresses
  "adresse-incomplete": "Complétez le destinataire, la voie, le code postal (5 chiffres) et la ville.",
  // Notifications
  "marketing-seulement": "Seules les préférences marketing sont modifiables.",
  "consentement-en-attente": "Un message vient de partir : votre accord ne sera actif qu'après confirmation.",
  "consentement-accorde": "Votre accord est enregistré et actif immédiatement : ce traitement ne passe par aucun message.",
  // Abonnements (F-17)
  "abonnement-cree": "Votre abonnement est actif : le premier cycle est annoncé trois jours avant.",
  "abonnement-commande-non-remise": "Un abonnement se crée à partir d'une commande déjà retirée ou livrée.",
  "abonnement-refuse": "L'abonnement n'a pas pu être créé. Vérifiez le jour de la semaine.",
  "abonnement-en-pause": "Abonnement en pause : rien n'est préparé ni prélevé jusqu'à sa reprise.",
  "abonnement-repris": "Abonnement repris : la prochaine échéance est recalculée.",
  "cycle-saute": "Le cycle à venir est sauté. Le suivant est préparé normalement.",
  "abonnement-modifie": "Les quantités de votre abonnement sont à jour.",
  "abonnement-vide": "Un abonnement doit contenir au moins un article.",
  "abonnement-resilie": "Abonnement résilié. Aucune commande ne sera plus créée, aucun prélèvement n'aura lieu.",
  // Cagnotte et cartes cadeaux (F-18)
  "carte-rattachee": "Carte cadeau ajoutée : son solde apparaît dans votre cagnotte.",
  "carte-inconnue": "Ce code ne correspond à aucune carte cadeau.",
  "carte-expiree": "Cette carte cadeau est arrivée à expiration.",
  "carte-deja-rattachee": "Cette carte est déjà sur votre compte.",
  "carte-deja-utilisee": "Cette carte est rattachée à un autre compte : écrivez-nous pour un transfert.",
  // Compte professionnel (F-19)
  "profil-pro-enregistre": "Profil professionnel enregistré. La facture porte désormais votre SIREN.",
  "profil-pro-supprime": "Profil professionnel supprimé : votre compte repasse au régime particulier.",
  /* Le message distingue les deux échecs, parce qu'ils appellent deux gestes
   * différents : neuf chiffres manquants, c'est une saisie incomplète ; une
   * clé de contrôle fausse, c'est un chiffre recopié de travers. Dire
   * seulement « invalide » obligerait à recompter les neuf chiffres à l'œil. */
  "siren-invalide": "Le SIREN n'est pas cohérent : neuf chiffres, et une clé de contrôle (le neuvième chiffre) qui ne correspond pas. Vérifiez la saisie.",
  "tva-invalide": "Ce numéro de TVA intracommunautaire n'est pas cohérent. Pour la France, la clé se déduit du SIREN : vérifiez les deux numéros.",
  "terme-refuse":
    "Le paiement à échéance suppose une vérification de solvabilité : la demande est enregistrée, le régime reste au comptant en attendant la décision de la maison.",
  "totp-a-confirmer": "Scannez le QR code, puis saisissez le code à six chiffres pour activer la double authentification.",
  "totp-active": "Double authentification active. Un code à six chiffres sera demandé à chaque connexion depuis un appareil inconnu.",
  "totp-deja-actif": "Le double facteur est déjà actif sur ce compte.",
  "totp-desactive": "Double facteur retiré. Seul votre mot de passe protège désormais ce compte.",
  "totp-incorrect": "Ce code ne correspond pas. Vérifiez l'heure de votre téléphone et réessayez.",
  "totp-expire": "L'enrôlement a expiré (15 minutes). Recommencez pour obtenir un nouveau secret.",
  "totp-annule": "Enrôlement annulé : aucune double authentification n'a été activée.",
  // Avis (F-21)
  "avis-enregistre": `Merci : votre avis vérifié est enregistré et attend une relecture humaine. S'il est publié, ${REVIEW_POINTS} points seront crédités à ce moment-là, quel que soit le nombre d'étoiles.`,

  "avis-deja-depose": "Vous avez déjà donné votre avis sur ce produit pour cette commande.",
  "avis-avant-remise": "Un avis ne peut être déposé qu'après le retrait ou la livraison.",
  "avis-trop-court": "Ajoutez quelques mots (20 caractères minimum) pour que l'avis soit utile.",
  "note-requise": "Choisissez une note entre 1 et 5 étoiles.",
  "avis-non-verifie": "Cet avis n'a pas pu être rattaché à un achat : il ne peut pas être publié.",
  "avis-modifie": "Votre avis est modifié et repasse en relecture. Toute publication et le crédit qui l'accompagnait sont retirés jusqu'à la nouvelle décision de l'atelier.",
  "avis-supprime": "Votre avis est supprimé. Le crédit de fidélité qu'il avait ouvert, s'il y en avait un, est annulé.",
  "avis-introuvable": "Cet avis n'existe plus : la page a été actualisée.",
  "avis-non-modifiable": "Un avis non publié ne se modifie pas. Vous pouvez le supprimer et en déposer un nouveau.",
  // Atelier (F-16)
  "preference-enregistree": "Préférence d'atelier enregistrée : elle pré-remplira vos prochaines commandes.",
  "devis-envoye":
    "Votre demande de devis est enregistrée. L'atelier vous répond sous deux jours ouvrés, avec un chiffrage et une date de confirmation.",
  /* GAP-21 — répondre à un devis chiffré. Les messages disent ce qui vient de
   * se passer ET ce qui se passe ensuite : accepter n'est pas commander, et
   * laisser croire le contraire ferait attendre un buffet qui n'a pas été
   * commandé. */
  "devis-accepte":
    "Devis accepté. L'atelier est prévenu et vous rappelle pour arrêter le menu et le créneau ; la commande se saisit avec lui, un buffet ne se remplit pas depuis un panier.",
  "devis-refuse": "Devis décliné, sans engagement de votre part. La demande reste dans votre historique.",
  "devis-pas-chiffre": "Ce devis n'est pas encore chiffré : il n'y a rien à accepter tant que l'atelier n'a pas répondu.",
  "devis-deja-repondu": "Ce devis a déjà reçu votre réponse. Écrivez-nous si vous voulez revenir dessus.",
  "devis-introuvable": "Nous n'avons pas retrouvé ce devis sur votre compte.",
  "devis-sujet": "Donnez un intitulé à votre devis (trois caractères au moins).",
  "devis-detail": "Décrivez votre besoin en vingt caractères au moins : ce que l'atelier ne sait pas ne peut pas être chiffré.",
  "devis-effectif": "Indiquez un effectif entre 1 et 5 000 personnes.",
  "devis-date": "Choisissez une date d'événement à venir : un devis pour aujourd'hui ne peut plus être préparé.",
  "consentements-retires": "Vos choix sont enregistrés : tous les traitements facultatifs sont refusés. Les messages nécessaires à vos commandes continuent.",
  "consentements-accordes": "Vos choix sont enregistrés : tous les traitements facultatifs sont acceptés. Vous pouvez revenir sur chacun, ou tout refuser.",
  "consentements-attente":
    "Un message de confirmation vient de partir : votre accord ne prendra effet qu'après le clic. Nous ne consentons jamais à votre place.",
  "canaux-enregistres": "Votre numéro de téléphone est à jour : les prochains messages partiront sur celui-ci.",
  "atelier-message-envoye":
    "Message transmis à l'atelier. Il sera lu avant la préparation, et vous recevrez une confirmation par e-mail.",
  "atelier-commande": "Cette commande n'est pas rattachée à votre compte : le message n'a pas été envoyé.",
  "atelier-sujet": "Choisissez au moins un sujet : un message sans sujet n'oriente pas l'atelier.",
  "atelier-message": "Précisez votre demande en quelques mots avant l'envoi.",
  "atelier-piece": "La pièce jointe dépasse 5 Mo. Joignez une photo ou un document plus léger.",
  "preference-supprimee": "Préférence supprimée. Vos prochaines commandes repartent des réglages par défaut.",
  "epaisseur-invalide": "Épaisseur attendue entre 5 et 60 mm.",
  "portion-invalide": "Poids de portion attendu entre 80 g et 2 kg.",
  // Favoris (F-15)
  "favoris-importes": "Favoris importés depuis cet appareil.",
  "favoris-deja-la": "Ces favoris sont déjà dans votre compte.",
  "favori-ajoute": "Produit ajouté à vos favoris.",
  "favori-retire": "Produit retiré de vos favoris.",
  "aucun-favori": "Aucun favori à importer depuis cet appareil.",
  "produit-inconnu": "Ce produit n'est plus au catalogue.",
};
