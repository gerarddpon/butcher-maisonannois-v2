/**
 * Retour d'action — le résultat d'un formulaire, sans JavaScript.
 * ────────────────────────────────────────────────────────────────────────────
 * Les Server Actions redirigent avec un code (`?ok=…`, `?erreur=…`) ; cette pièce
 * le traduit en message. Deux conséquences utiles :
 *   · le message survit à un rechargement et reste dans l'historique ;
 *   · il est annoncé par le lecteur d'écran, parce qu'il est *dans le document*
 *     au chargement, avec `role="status"` pour les succès et `role="alert"` pour
 *     les échecs — et non ajouté après coup par un script.
 */

import { Callout } from "./kit";
import { MESSAGES } from "@/portal/actions/forms";

const EXTRA: Record<string, string> = {
  "inscription-envoyee": "Compte créé. Ouvrez le message que nous venons d'envoyer pour confirmer votre adresse — le lien vaut 24 heures.",
  "inscription-existante":
    "Si cette adresse possède déjà un compte, un message vient de lui être envoyé avec la marche à suivre. Rien n'a été modifié.",
  "demande-envoyee": "Si un compte existe avec cette adresse, un message vient de partir. Le lien vaut 60 minutes et ne sert qu'une fois.",
  renvoye: "Un nouveau message de confirmation vient de partir.",
  "code-envoye": "Si cette commande existe, un code à six chiffres vient d'être envoyé à l'adresse enregistrée. Il vaut 10 minutes.",
  "email-change-envoyee": "Un message de confirmation est parti vers la nouvelle adresse, et un avis vers l'ancienne. Le changement ne prend effet qu'après confirmation.",
  "email-change-confirmee": "Votre adresse e-mail est à jour.",
  "retractation-enregistree": "Votre rétractation est enregistrée. L'accusé horodaté est affiché ci-dessous et vous a été envoyé.",
  "reclamation-enregistree": "Votre réclamation est enregistrée. Réponse attendue sous deux jours ouvrés.",
  "modification-enregistree": "La modification est enregistrée. Un message de confirmation vient de partir.",
  "annulation-enregistree": "La commande est annulée.",
  "solde-regle": "Le solde est réglé.",
  "profil-enregistre": "Vos informations sont à jour.",
  "mot-de-passe-modifie": "Votre mot de passe est modifié. Les autres sessions restent ouvertes : fermez-les si vous doutez.",
  "sessions-fermees": "Toutes les autres sessions ont été fermées.",
  "aucune-session": "Aucune autre session n'était ouverte.",
  "preference-enregistree": "Préférence enregistrée.",
  "adresse-enregistree": "Adresse enregistrée.",
  "adresse-supprimee": "Adresse supprimée.",
  "consentement-retire": "Votre accord est retiré, immédiatement et sans justification à donner.",
  "consentement-accorde": "Votre accord est enregistré et actif immédiatement : ce traitement ne passe par aucun message.",
  "consentement-confirme": "Votre accord est confirmé : vous recevrez nos offres. Le retrait reste à un clic.",
  "suppression-demandee": "Votre demande de suppression est enregistrée. Le détail figure ci-dessous.",
  "suppression-annulee": "Votre demande de suppression est annulée, votre compte reste actif.",
  "demande-enregistree": "Votre demande est enregistrée. Réponse sous un mois.",
  "export-pret": "Votre export est prêt : le lien de téléchargement figure ci-dessous.",
  "message-envoye": "Message envoyé.",
  deconnecte: "Vous êtes déconnecté.",
  "compte-en-pause":
    "Votre compte est en pause : plus aucun message facultatif ne vous sera adressé. Rien n'est supprimé, et la pause se lèvera à votre prochaine connexion.",
  reinitialise: "Mot de passe réinitialisé. Connectez-vous avec le nouveau.",
  bienvenue: "Votre adresse est confirmée. Bienvenue chez vous.",
};

/** Codes d'erreur un peu plus explicites que le message générique. */
const ERRORS: Record<string, string> = {
  "acces-refuse": "Impossible de retrouver cette commande avec ces informations. Vérifiez le numéro et l'adresse utilisée à la commande.",
  "code-expire": "Ce code a expiré. Demandez-en un nouveau.",
  "code-incorrect": "Ce code ne correspond pas. Il reste quelques essais avant de devoir en demander un autre.",
  "trop-d-essais": "Trop d'essais. Demandez un nouveau code, ou appelez la boutique.",
  "commande-introuvable": "Cette commande n'existe pas ou n'est pas accessible sans code.",
  identifiants: "Identifiants incorrects. Vérifiez votre adresse e-mail et votre mot de passe.",
  verrouille: "Trop de tentatives. Patientez quelques minutes avant de réessayer.",
  "email-non-verifie": "Votre adresse n'est pas encore confirmée. Ouvrez le message de confirmation, ou demandez-en un nouveau.",
  "lien-invalide": "Ce lien n'est plus valable. Demandez-en un nouveau.",
  "creneau-verrouille": "La préparation a commencé : les modifications en ligne sont closes. Appelez la boutique, nous ajustons encore si possible.",
  "creneau-indisponible": "Ce créneau n'est plus réservable ou ne respecte pas les horaires, délais, zone ou capacité. Choisissez un autre créneau dans la liste.",
  "action-indisponible": "Cette action n'est pas disponible pour cette commande.",
  "retractation-fermee": "La rétractation n'est pas ouverte pour cette commande : le délai est écoulé, ou les articles en sont exclus.",
  "reclamation-fermee": "La réclamation n'est pas ouverte pour cette commande.",
  "confirmation-requise": "Cochez « Je comprends que la suppression est définitive » pour valider.",
  "mot-de-passe-invalide": "Le mot de passe ne correspond pas : la suppression n'a pas été demandée.",
  "adresse-incomplete": "Complétez le destinataire, la voie, le code postal (5 chiffres) et la ville.",
  "mot-de-passe-court": "Le mot de passe doit contenir au moins 12 caractères.",
  "mot-de-passe-faible": "Ce mot de passe est trop devinable : préférez une phrase de plusieurs mots.",
  "mot-de-passe-different": "Les deux mots de passe ne correspondent pas.",
  "mot-de-passe-incorrect": "Le mot de passe actuel est incorrect.",
  "mot-de-passe-identique": "Choisissez un mot de passe différent de l'actuel.",
  "mot-de-passe-externe": "Ce compte se connecte avec un fournisseur externe : le mot de passe se change chez lui.",
  "conditions-requises": "Les conditions générales doivent être acceptées pour créer un compte.",
  "telephone-invalide": "Ce numéro de téléphone ne semble pas valide.",
  "export-indisponible": "L'export n'a pas pu être produit. Réessayez, ou écrivez à donnees@maison-annois.fr.",
  "photo-requise":
    "Un problème de fraîcheur demande au moins une photo : sans elle, l'atelier ne peut pas juger. Ajoutez-la, puis renvoyez.",
  "oauth-refusee": "La connexion avec Google a été annulée. Vous pouvez réessayer, ou vous connecter par e-mail.",
  "oauth-invalide": "La connexion avec Google n'a pas pu être vérifiée. Réessayez depuis cet écran.",
  "oauth-indisponible": "Le fournisseur de connexion n'a pas répondu. Réessayez dans un instant, ou connectez-vous par e-mail.",
};

export function messageFor(code: string, kind: "ok" | "erreur"): string {
  const map = kind === "ok" ? EXTRA : ERRORS;
  return map[code] ?? MESSAGES[code] ?? (kind === "ok" ? "C'est enregistré." : "L'action n'a pas pu être effectuée.");
}

export function Feedback({ ok, erreur }: { ok?: string; erreur?: string }) {
  if (erreur) {
    return (
      <div role="alert">
        <Callout tone="danger" title="Cela n'a pas fonctionné">
          {messageFor(erreur, "erreur")}
        </Callout>
      </div>
    );
  }
  if (ok) {
    return (
      <div role="status">
        <Callout tone="success">{messageFor(ok, "ok")}</Callout>
      </div>
    );
  }
  return null;
}
