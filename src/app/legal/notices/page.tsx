import type { Metadata } from "next";
import Link from "next/link";
import { getMarketConfig } from "@/portal/config/market";

export const metadata: Metadata = { title: "Mentions légales et confidentialité" };

export default function NoticesPage() {
  const config = getMarketConfig();

  return (
    <>
      <h1 className="font-serif text-h1 leading-tight text-ardoise-900">Mentions légales et confidentialité</h1>
      <p className="text-caption text-ardoise-500">Version de règles {config.version} — en vigueur depuis le 1ᵉʳ novembre 2026.</p>

      <h2 className="font-serif text-h2 text-ardoise-900">Éditeur</h2>
      <p>
        Maison Annois SAS — 12 rue du Marché, 95110 Sannois. TVA FR 12 345 678 901. Contact : contact@maison-annois.fr. Directeur de
        la publication : la direction. Hébergement : à préciser à la mise en production.
      </p>

      <h2 className="font-serif text-h2 text-ardoise-900">Données personnelles</h2>
      <p>
        Responsable de traitement : Maison Annois SAS. Délégué à la protection des données : donnees@maison-annois.fr. Vous pouvez
        exercer vos droits depuis votre espace (<Link href="/account/privacy" className="underline underline-offset-2">vie privée</Link>)
        ou par courrier. Réponse sous un mois.
      </p>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>Commandes et factures : exécution du contrat, puis obligation légale de conservation (10 ans).</li>
        <li>Notifications de service : exécution du contrat. Offres commerciales : consentement, retirable à tout moment.</li>
        <li>Allergies déclarées : consentement explicite, usage limité à la préparation des commandes.</li>
        <li>Journaux de sécurité : intérêt légitime (lutte contre la fraude), 6 mois, adresses IP hachées.</li>
      </ul>

      <h2 className="font-serif text-h2 text-ardoise-900">Médiation et litiges</h2>
      <p>
        En cas de désaccord non résolu, vous pouvez recourir gratuitement au médiateur de la consommation (art. L. 612-1 C. conso.),
        dont les coordonnées sont communiquées avec la réponse à toute réclamation. La plateforme européenne de règlement en ligne des
        litiges reste accessible.
      </p>

      <h2 className="font-serif text-h2 text-ardoise-900">Rétractation</h2>
      <p>
        Quatorze jours à compter de la remise, sans motif. Les denrées périssables en sont exclues (art. L. 221-28 4° C. conso.), ce
        qui est indiqué ligne par ligne avant la commande. Le formulaire est accessible{" "}
        <Link href="/track" className="underline underline-offset-2">sans compte</Link>.
      </p>

      <h2 className="font-serif text-h2 text-ardoise-900">Accessibilité</h2>
      <p>
        Le site vise le niveau AA des WCAG 2.2. La{" "}
        <Link href="/legal/accessibility" className="underline underline-offset-2">déclaration d'accessibilité</Link> détaille les
        mesures prises et les points de vigilance connus.
      </p>
    </>
  );
}
