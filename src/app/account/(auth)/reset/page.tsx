import type { Metadata } from "next";
import { requestResetAction, resetPasswordAction } from "@/portal/actions/auth";
import { MIN_LENGTH } from "@/portal/auth/password";
import { AuthAside, AuthShell } from "@/portal/ui/shell";
import { Callout, LegalNote } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { Button } from "@/shared/ui/button";
import { FieldShell, Input } from "@/shared/ui/field";

export const metadata: Metadata = { title: "Mot de passe oublié", robots: { index: false, follow: false } };

export default async function ResetPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const token = params.token;

  return (
    <AuthShell
      title={token ? "Choisir un nouveau mot de passe" : "Mot de passe oublié"}
      lead={
        token
          ? "Ce lien ne sert qu'une fois, et pendant 60 minutes. Toutes vos sessions ouvertes seront fermées après le changement."
          : "Saisissez votre adresse : si un compte y est rattaché, un lien vous sera envoyé. La réponse est la même dans tous les cas."
      }
      aside={
        <AuthAside
          illustration="lock"
          title="Bon à savoir"
          footnote="Perte d'accès à votre boîte e-mail ? Contactez le comptoir ou notre service client : la vérification d'identité se fait alors manuellement, au téléphone."
        >
          <p>
            Nous ne vous demanderons <strong className="font-semibold text-ardoise-900">jamais</strong> votre mot de passe
            par téléphone ni par e-mail. Un message qui le réclame n&apos;est pas de nous.
          </p>
        </AuthAside>
      }
    >
      <div className="space-y-5">
        <Feedback erreur={params.erreur} ok={params.ok} />
        {token ? (
          <form action={resetPasswordAction} className="space-y-4" noValidate>
            <input type="hidden" name="token" value={token} />
            <FieldShell id="password" label="Nouveau mot de passe" required hint={`${MIN_LENGTH} caractères minimum.`}>
              <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={MIN_LENGTH} />
            </FieldShell>
            <FieldShell id="passwordConfirm" label="Confirmer" required>
              <Input id="passwordConfirm" name="passwordConfirm" type="password" autoComplete="new-password" required />
            </FieldShell>
            <Button type="submit" variant="primary" size="lg">
              Enregistrer le nouveau mot de passe
            </Button>
          </form>
        ) : (
          <form action={requestResetAction} className="space-y-4" noValidate>
            <FieldShell id="email" label="Adresse e-mail" required>
              <Input id="email" name="email" type="email" autoComplete="email" required />
            </FieldShell>
            <Button type="submit" variant="primary" size="lg">
              Recevoir un lien
            </Button>
          </form>
        )}
        <LegalNote spec="F-03">
          Lien valable 60 minutes, à usage unique. Un changement de mot de passe ferme toutes les sessions : c'est le seul moyen
          de reprendre la main sur un compte compromis.
        </LegalNote>
      </div>
    </AuthShell>
  );
}
