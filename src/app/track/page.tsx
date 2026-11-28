import type { Metadata } from "next";
import { statusAccessAction } from "@/portal/actions/orders";
import Link from "next/link";
import { Callout, LegalNote, PortalLink, PortalPage } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { Button } from "@/shared/ui/button";
import { FieldShell, Input } from "@/shared/ui/field";
import { TrackAdvantages } from "@/features/tracking/track-advantages";
import { TrackReferenceField } from "@/features/tracking/track-reference-field";

export const metadata: Metadata = { title: "Suivre une commande", robots: { index: false, follow: false } };

export default async function TrackPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;

  return (
    <PortalPage
      eyebrow="Sans compte"
      title="Suivre une commande"
      lead={
        <>
          Votre numéro de commande est dans le message de confirmation (par exemple <strong>CMD-2452</strong>). Il ne donne accès à
          rien sans l'adresse ou le téléphone utilisés à la commande — c'est ce qui protège vos informations.
        </>
      }
    >
      {/* ══ DEUX COLONNES, COMME LA RÉFÉRENCE ══════════════════════════════
       * La page était une seule colonne de 1 100 px : le formulaire s'étirait
       * à la largeur du texte, et la colonne de droite de la capture — ce
       * qu'on gagne à ouvrir un compte — n'existait pas. Sur une page de
       * connexion, cette colonne fait un vrai travail : elle répond à « et si
       * je créais un compte ? » sans quitter la page qu'on est venu chercher.
       *
       * Le panneau est décoratif et secondaire : il passe SOUS le formulaire
       * sous 1 024 px, parce que celui-ci est la raison de la visite. */}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-10">
      <div className="min-w-0">
        <Feedback erreur={params.erreur} ok={params.ok} />

        {/* ── Une seule carte, comme la référence ──────────────────────────
         * L'explication et la saisie vivaient séparément : un encadré bleu
         * flottant d'un côté, un formulaire nu sur le fond crème de l'autre.
         * La capture 17 les réunit DANS la même carte blanche, avec la
         * question en tête et les champs dessous : on lit ce que le numéro
         * ouvre, puis on le saisit, sans jamais quitter le panneau.
         *
         * L'encadré garde sa teinte bleutée — c'est un rappel, pas un titre.
         * À l'intérieur d'une carte, un encadré coloré se lit comme une note,
         * ce qu'il est. */}
        <div className="rounded-lg border border-lin-300 bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
        <Callout tone="info" title="Ce que vous verrez avec ce numéro">
          <ul className="list-disc space-y-1 pl-4">
            <li>
              <strong>Le statut</strong> — « en préparation », « prête », « retirée » : accessible avec le numéro et l'e-mail ou le
              téléphone.
            </li>
            <li>
              <strong>Le détail</strong> — contenu, lots, factures, réclamation, et le formulaire de rétractation : un code à six
              chiffres vous est envoyé à l'adresse de la commande. Il vaut dix minutes et ne concerne que cette commande.
            </li>
          </ul>
          <p className="mt-2 text-small text-ardoise-700">
            Vous pouvez vous rétracter sans compte, depuis le détail d'une commande — le délai et ses exclusions y sont écrits.
          </p>
        </Callout>

        <form action={statusAccessAction} className="mt-5 space-y-4">
          {/* ── TRK-04 · le format se rappelle, il ne se devine pas ──────────
            * Deux audits ont relevé, à des degrés divers, que la récupération
            * après une faute de frappe était laissée au hasard. Le champ
            * portait « CMD-2452 » en `placeholder`, qui s'efface dès qu'on
            * commence à taper — c'est-à-dire exactement quand on en a besoin.
            *
            * Le format passe donc dans l'indication persistante, sous le
            * libellé, et le champ gagne `inputMode`/`autoCapitalize` pour que
            * le clavier d'un téléphone propose des majuscules. Rien de tout
            * cela ne relâche l'anti-énumération : le message de réponse reste
            * identique dans tous les cas, et aucune validation ne dit si le
            * numéro existe. On aide sur la FORME, jamais sur l'EXISTENCE. */}
          <FieldShell
            id="reference"
            label="Numéro de commande"
            required
            hint="Format : CMD suivi de quatre chiffres — par exemple CMD-2452. Il figure dans le message de confirmation."
          >
            <TrackReferenceField />
          </FieldShell>
          <FieldShell
            id="identity"
            label="E-mail ou téléphone de la commande"
            required
            hint="Le même que celui saisi au moment de la commande."
          >
            <Input
              id="identity"
              name="identity"
              required
              autoComplete="email"
              placeholder="(ex : marie@email.fr ou 06…)"
            />
          </FieldShell>
          <Button type="submit" variant="primary" size="lg">
            Voir le statut
          </Button>
        </form>

        <LegalNote spec="C-10 / G1–G2">
          Par sécurité, la réponse est toujours la même : « nous n'avons pas retrouvé cette commande avec ces informations ».
          Elle ne précise jamais si le numéro existe, ni si c'est l'adresse qui ne correspond pas — ce serait une façon de deviner
          qui a commandé quoi.
        </LegalNote>
        </div>

        {/* Les deux sorties vivent HORS de la carte : ce ne sont pas des
         * champs du formulaire, et les y laisser les ferait lire comme une
         * troisième option de saisie. */}
        <div className="mt-5 flex flex-wrap gap-5">
          <PortalLink href="/account/login" variant="quiet">
            J'ai un compte
          </PortalLink>
          <PortalLink href="/boutiques" variant="quiet">
            Passer une commande
          </PortalLink>
        </div>
      </div>

      <TrackAdvantages />
      </div>
    </PortalPage>
  );
}
