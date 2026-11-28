import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signInAction } from "@/portal/actions/auth";
import { currentSession } from "@/portal/auth/session";
import { safeNext } from "@/portal/auth/guard";
import { AuthAside, AuthShell } from "@/portal/ui/shell";
import { Callout, LegalNote, PortalLink } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { OauthButton } from "@/portal/ui/oauth-button";
import { Button } from "@/shared/ui/button";
import { FieldShell, Input } from "@/shared/ui/field";
import { PasswordField } from "@/shared/ui/password-field";

export const metadata: Metadata = { title: "Connexion", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const session = await currentSession();
  const suite = safeNext(params.suite);
  if (session) redirect(suite);

  /* ── AUT-01 · les identifiants de démonstration ───────────────────────────
   * Ils étaient imprimés dans le HTML servi à tous, y compris en production,
   * sous un encadré qui affichait une serrure. Deux audits l'ont relevé, avec
   * deux gravités différentes : l'un en faisait une faille, l'autre un détail.
   * Ni l'un ni l'autre n'a tout à fait raison — le compte ne contient aucune
   * donnée réelle, donc il n'y a pas d'exposition ; mais un visiteur qui lit un
   * mot de passe en clair en conclut que le site est une maquette.
   *
   * La sortie tient en un drapeau : la maison garde un jeu de démonstration
   * jouable (`npm run demo` pose `NEXT_PUBLIC_DEMO=1`), et la production ne
   * sert que le formulaire. Un `robots: noindex` ne suffisait pas : il empêche
   * l'indexation, pas la lecture. */
  const demoEnabled = process.env.NEXT_PUBLIC_DEMO === "1";

  return (
    <AuthShell
      title="Se connecter"
      /* AUT-04 · le formulaire passait sous le pli à 390 × 844 : mesuré, le
       * bouton se fermait à 862 px pour une fenêtre de 844, et la barre fixe
       * commençait à 787. L'introduction de trois lignes y contribuait ; elle
       * revient à une phrase, le reste vivant dans l'encadré de droite — qui
       * est précisément là pour porter les objections. */
      lead={<>Vos commandes, vos factures, vos préférences. Facultatif : une commande sans compte fonctionne.</>}
      aside={
        <AuthAside
          illustration="lock"
          title="Pas de compte ?"
          action={
            <Link
              href="/track"
              className="inline-flex min-h-11 items-center justify-center rounded-pill border border-ardoise-900 bg-transparent px-5 text-small font-semibold text-ardoise-900 transition-colors hover:bg-ardoise-900 hover:text-lin-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            >
              Continuer sans compte
            </Link>
          }
          footnote="Aucune donnée personnelle ne circule dans l'adresse des pages : un numéro de commande ne donne accès à rien sans preuve de son contrôle."
        >
          <p>
            Vous pouvez commander, verser des arrhes et suivre votre commande avec seulement un e-mail ou un téléphone.
            Le suivi complet s&apos;ouvre avec un code à six chiffres.
          </p>
        </AuthAside>
      }
    >
      <form action={signInAction} className="space-y-5" noValidate>
        <Feedback erreur={params.erreur} ok={params.ok} />
        <input type="hidden" name="suite" value={suite === "/account" ? "" : suite} />
        {demoEnabled ? (
          <Callout tone="legal" title="Compte de démonstration">
            <p>
              <strong>marie.lefevre@mail.fr</strong> · mot de passe <strong>maison-annois-2026</strong>. Commandes, factures et
              réclamations sont déjà en place pour exercer chaque écran.
            </p>
          </Callout>
        ) : null}
        <FieldShell id="email" label="Adresse e-mail" required>
          <Input id="email" name="email" type="email" autoComplete="email" required enterKeyHint="next" />
        </FieldShell>
        {/* AUT-02 · l'œil est là. Pas de jauge ni de règles à la connexion :
         * on ne réapprend pas à quelqu'un le mot de passe qu'il a déjà. */}
        <PasswordField id="password" name="password" label="Mot de passe" autoComplete="current-password" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="submit" variant="primary" size="lg">
            Se connecter
          </Button>
          <Link
            href="/account/reset"
            /* A relevé que le lien « Mot de passe oublié » mesurait 17 px de
             * haut et se lisait comme une décoration dorée. C'est pourtant la
             * sortie de secours de qui vient d'échouer. */
            className="inline-flex min-h-11 items-center text-small font-medium text-ardoise-700 underline decoration-laiton-500 underline-offset-4 hover:text-bordeaux-700"
          >
            Mot de passe oublié
          </Link>
        </div>
        {/* ── Place du bouton Google ──────────────────────────────────────
         * SOUS le formulaire, après un « OU », comme la capture 14. Le mettre
         * au-dessus ferait du fournisseur d'identité la voie principale d'une
         * maison qui existe par son comptoir : on vient ici avec son adresse,
         * et Google reste l'alternative qu'on propose. */}
        <OauthButton next={suite} />
        <p className="text-small text-ardoise-600">
          Pas encore de compte ?{" "}
          <Link href="/account/register" className="font-semibold text-bordeaux-700 underline underline-offset-4">
            En créer un
          </Link>{" "}
          — cela prend une minute, et reste facultatif.
        </p>
      </form>
    </AuthShell>
  );
}
