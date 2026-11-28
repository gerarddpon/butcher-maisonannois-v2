import type { Metadata } from "next";
import { resendVerificationAction, verifyEmailAction } from "@/portal/actions/auth";
import { AuthAside, AuthShell } from "@/portal/ui/shell";
import { Callout, LegalNote } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { Button } from "@/shared/ui/button";
import { FieldShell, Input } from "@/shared/ui/field";

export const metadata: Metadata = { title: "Confirmer votre adresse", robots: { index: false, follow: false } };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const token = params.token;

  return (
    <AuthShell
      title="Confirmer votre adresse"
      lead="Une adresse non confirmée ne peut pas servir : c'est elle qui reçoit vos factures et vos accusés. La confirmation ouvre aussi votre espace client."
      aside={
        <AuthAside
          illustration="butcher"
          title="Le lien ne fonctionne pas ?"
          footnote="Pensez à regarder dans les indésirables : un premier message de la Maison y tombe souvent. Ajoutez notre adresse à vos contacts pour les suivants."
        >
          <p>
            Il est valable 24 heures. Demandez-en un nouveau ci-dessous : l&apos;ancien est invalidé au moment de
            l&apos;envoi, pour qu&apos;un message intercepté ne reste pas utilisable.
          </p>
        </AuthAside>
      }
    >
      <div className="space-y-5">
        <Feedback erreur={params.erreur} ok={params.ok} />
        {token ? (
          <form action={verifyEmailAction} className="space-y-4">
            <input type="hidden" name="token" value={token} />
            <p className="text-body text-ardoise-700">
              Votre lien est prêt. Un clic suffit — nous enregistrons l'horodatage de la confirmation.
            </p>
            <Button type="submit" variant="primary" size="lg">
              Confirmer mon adresse
            </Button>
          </form>
        ) : (
          <p className="text-body text-ardoise-700">
            Ouvrez le message reçu à l'inscription, puis cliquez sur le lien. Rien reçu ? Saisissez votre adresse pour en
            obtenir un nouveau.
          </p>
        )}

        <form action={resendVerificationAction} className="space-y-4 border-t border-lin-200 pt-5">
          <FieldShell id="email" label="Adresse e-mail" hint="Un nouveau message remplace le précédent.">
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </FieldShell>
          <Button type="submit" variant="secondary">
            Renvoyer le message de confirmation
          </Button>
        </form>
        <LegalNote spec="F-03">
          Le message n'indique jamais si un compte existe déjà : cette information n'appartient qu'à celui qui contrôle l'adresse.
        </LegalNote>
      </div>
    </AuthShell>
  );
}
