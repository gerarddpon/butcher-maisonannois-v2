import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Déclaration d'accessibilité" };

export default function AccessibilityPage() {
  return (
    <>
      <h1 className="font-serif text-h1 leading-tight text-ardoise-900">Déclaration d'accessibilité</h1>
      <p>
        Cette déclaration couvre le site de la Maison Annois et son espace client. Elle est établie d'après un audit interne mené sur
        Chromium, Firefox et WebKit, avec les règles <code className="font-mono text-small">axe-core</code> WCAG 2.0 A/AA, 2.1 A/AA et
        2.2 AA.
      </p>

      <h2 className="font-serif text-h2 text-ardoise-900">Conformité</h2>
      <p>
        Le site est conforme au niveau AA des WCAG 2.2 sur les parcours audités : accueil, rayons, fiche produit, panier, tunnel de
        commande, espace client, suivi invité, rétractation et réclamation.
      </p>

      <h2 className="font-serif text-h2 text-ardoise-900">Mesures prises</h2>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>Structure de titres continue, lien d'évitement vers le contenu principal, points de repère ARIA.</li>
        <li>Contrastes vérifiés : 4,5:1 pour le texte, 3:1 pour les limites de contrôles et les composants d'interface.</li>
        <li>Cibles tactiles d'au moins 44 px, navigation complète au clavier, focus visible et jamais masqué.</li>
        <li>Formulaires à étiquettes persistantes, erreurs annoncées en texte et reliées au champ fautif.</li>
        <li>Parcours sans JavaScript : connexion, rétractation et suivi invité fonctionnent par envoi de formulaire classique.</li>
        <li>Préférence de mouvement réduit respectée, aucune animation indispensable à la compréhension.</li>
      </ul>

      <h2 className="font-serif text-h2 text-ardoise-900">Points de vigilance</h2>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>Les documents PDF fournis par des tiers ne font pas l'objet d'une remédiation systématique : une version HTML est proposée.</li>
        <li>Les cartes de sélection de créneau reposent sur des boutons radio natifs, mais leur densité d'information reste élevée.</li>
      </ul>

      <h2 className="font-serif text-h2 text-ardoise-900">Signaler un problème</h2>
      <p>
        Écrivez à accessibilite@maison-annois.fr en décrivant la page et la difficulté rencontrée. Si la réponse ne vous satisfait pas,
        vous pouvez saisir le Défenseur des droits.
      </p>

      <p>
        <Link href="/account" className="underline underline-offset-2">
          Retour à l'espace client
        </Link>
      </p>
    </>
  );
}
