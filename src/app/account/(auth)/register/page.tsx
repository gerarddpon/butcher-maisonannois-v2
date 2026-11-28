import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signUpAction } from "@/portal/actions/auth";
import { currentSession } from "@/portal/auth/session";
import { MIN_LENGTH } from "@/portal/auth/password";
import { AuthAside, AuthShell } from "@/portal/ui/shell";
import { Callout, LegalNote, PortalLink } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { OauthButton } from "@/portal/ui/oauth-button";
import { Button } from "@/shared/ui/button";
import { Checkbox, FieldShell, Input } from "@/shared/ui/field";
import { PasswordField } from "@/shared/ui/password-field";

export const metadata: Metadata = { title: "Créer un compte", robots: { index: false, follow: false } };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  if (await currentSession()) redirect("/account");

  return (
    <AuthShell
      title="Créer un compte"
      lead={
        <>
          Le compte sert à <em>retrouver</em> vos commandes et vos factures, pas à commander. Vos allergies déclarées seront
          rappelées à l'atelier à chaque commande.
        </>
      }
      aside={
        <AuthAside
          illustration="bag"
          title="Ce que nous demandons, et pourquoi"
          action={
            <Link
              href="/track"
              className="inline-flex min-h-11 items-center justify-center rounded-pill border border-ardoise-900 px-5 text-small font-semibold text-ardoise-900 transition-colors hover:bg-ardoise-900 hover:text-lin-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            >
              Préférer commander sans compte
            </Link>
          }
          footnote="Aucun compte n'est créé à votre insu, aucun profil publicitaire n'est établi, et l'adresse e-mail ne sert jamais à vous revendre quoi que ce soit."
        >
          <ul className="mx-auto max-w-[34ch] space-y-1.5 text-left">
            <li>Nom et prénom : pour l&apos;étiquette du colis et la facture.</li>
            <li>Téléphone : pour vous prévenir qu&apos;une commande est prête.</li>
            <li>E-mail : pour confirmer votre adresse et vous envoyer vos documents.</li>
          </ul>
        </AuthAside>
      }
    >
      <form action={signUpAction} className="space-y-4" noValidate>
        <Feedback erreur={params.erreur} ok={params.ok} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
          <FieldShell id="firstName" label="Prénom" required>
            <Input id="firstName" name="firstName" autoComplete="given-name" required />
          </FieldShell>
          <FieldShell id="lastName" label="Nom" required>
            <Input id="lastName" name="lastName" autoComplete="family-name" required />
          </FieldShell>
        </div>
        <FieldShell id="email" label="Adresse e-mail" required hint="Sert à confirmer votre compte et à recevoir vos factures.">
          {/* L'adresse arrive pré-remplie quand on vient d'une commande passée en
            * invité : la commande est rattachée au compte par cette adresse, et
            * une lettre de différence suffit à la perdre. */}
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            inputMode="email"
            defaultValue={params.email}
          />
        </FieldShell>
        <FieldShell id="phone" label="Téléphone" required hint="Pour les notifications de commande. Jamais utilisé à des fins publicitaires sans votre accord.">
          <Input id="phone" name="phone" type="tel" autoComplete="tel" required inputMode="tel" placeholder="06 12 34 56 78" />
        </FieldShell>
        {/* ── AUT-02 / AUT-03 · règles visibles, mot de passe affichable ──────
         * Avant : deux champs muets, `type="password"`, sans œil et sans règle.
         * Les contraintes n'apparaissaient qu'en échec de soumission — la
         * découverte des règles se faisait donc en se trompant. `MIN_LENGTH`
         * est importé de `auth/password`, la règle affichée est celle que le
         * serveur applique réellement.
         *
         * Pleine largeur, et non plus deux colonnes : la jauge de robustesse et
         * le rappel des règles ont besoin de la largeur, et à 390 px deux
         * colonnes de champs de mot de passe n'ont jamais tenu de toute façon. */}
        <PasswordField
          id="password"
          name="password"
          label="Mot de passe"
          autoComplete="new-password"
          minLength={MIN_LENGTH}
          showRules
        />
        <PasswordField
          id="passwordConfirm"
          name="passwordConfirm"
          label="Confirmer le mot de passe"
          autoComplete="new-password"
        />
        <Checkbox
          id="acceptTerms"
          name="acceptTerms"
          label={
            <>
              J'accepte les{" "}
              <Link href="/legal/notices" className="underline underline-offset-2">
                conditions générales
              </Link>{" "}
              et la{" "}
              <Link href="/legal/notices" className="underline underline-offset-2">
                politique de confidentialité
              </Link>
              .
            </>
          }
        />
        {/* Deux issues côte à côte, comme la capture 13 : s'inscrire, ou
          * aller voir la boutique avant de s'engager. Le second bouton est
          * bordé, jamais plein — une page ne propose qu'une action principale,
          * et ici c'est l'inscription. */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button type="submit" variant="primary" size="lg">
            Créer mon compte
          </Button>
          <Link
            href="/boutique"
            className="inline-flex min-h-11 items-center justify-center rounded-pill border border-ardoise-900 px-5 text-small font-semibold text-ardoise-900 transition-colors hover:bg-ardoise-900 hover:text-lin-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          >
            Découvrir la boutique
          </Link>
        </div>
        <OauthButton next="/account" />
        <LegalNote spec="F-03">
          Aucune rotation de mot de passe ne vous sera imposée. Les mots de passe figurant dans des fuites connues sont refusés.
        </LegalNote>
      </form>
    </AuthShell>
  );
}
