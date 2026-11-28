import type { Metadata } from "next";
import { requireCustomer } from "@/portal/auth/guard";
import { consentsFor } from "@/portal/services/account";
import { updateProfileAction } from "@/portal/actions/account";
import { confirmConsentAction } from "@/portal/actions/account";
import { ALLERGENS, allergenLabel } from "@/portal/config/allergens";
import { Block, Callout, LegalNote, PortalLink, PortalPage } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { Button } from "@/shared/ui/button";
import { Checkbox, FieldShell, Input, Textarea } from "@/shared/ui/field";

export const metadata: Metadata = { title: "Préférences" };
export const dynamic = "force-dynamic";

export default async function PreferencesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer("/account/preferences");
  const consents = await consentsFor(customer.id);
  const pendingConsent = consents.find((consent) => consent.pending);

  return (
    <PortalPage
      title="Préférences d'atelier"
      lead={
        <>
          Ce que vous déclarez ici est lu par l'atelier avant chaque commande — pas par un algorithme. Les allergènes sont une
          information de sécurité : ils sont affichés sur la fiche de préparation, jamais utilisés à des fins commerciales.
        </>
      }
    >
      <div className="space-y-6">
        <Feedback erreur={params.erreur} ok={params.ok} />

        {params.confirm && pendingConsent ? (
          <form action={confirmConsentAction}>
            <input type="hidden" name="secret" value={params.confirm} />
            <Callout tone="info" title="Confirmer votre accord (double opt-in)" action={<Button type="submit" variant="primary" size="sm">Confirmer</Button>}>
              <p>
                Vous avez demandé à recevoir : {pendingConsent.label}. Le consentement ne prend effet qu'après ce clic, et se retire
                en un geste depuis cette page ou depuis « Vie privée ».
              </p>
            </Callout>
          </form>
        ) : null}

        <form action={updateProfileAction} className="space-y-6">
          <Block title="Vous joindre" description="Ces informations servent aux notifications de commande, jamais à de la prospection sans accord.">
            <div className="grid gap-4 sm:grid-cols-2">
              <FieldShell id="firstName" label="Prénom" required>
                <Input id="firstName" name="firstName" defaultValue={customer.firstName} autoComplete="given-name" required />
              </FieldShell>
              <FieldShell id="lastName" label="Nom" required>
                <Input id="lastName" name="lastName" defaultValue={customer.lastName} autoComplete="family-name" required />
              </FieldShell>
              <FieldShell id="phone" label="Téléphone" required hint="Utilisé pour « votre commande est prête ».">
                <Input id="phone" name="phone" type="tel" defaultValue={customer.phone} autoComplete="tel" required />
              </FieldShell>
            </div>
            <div className="mt-3">
              <LegalNote spec="F-14">
                Pour changer d'adresse e-mail, passez par{" "}
                <PortalLink href="/account/settings" variant="quiet">
                  Compte et sécurité
                </PortalLink>{" "}
                : un changement d'adresse se confirme depuis la nouvelle adresse.
              </LegalNote>
            </div>
          </Block>

          <Block
            title="Allergènes et intolérances"
            description="Cochez ce qui vous concerne. L'atelier vérifie la composition de chaque préparation avant de la préparer."
          >
            <fieldset>
              <legend className="sr-only">Allergènes déclarés</legend>
              <ul className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                {ALLERGENS.map((allergen) => (
                  <li key={allergen.key}>
                    <Checkbox
                      id={`allergen-${allergen.key}`}
                      name="allergens"
                      value={allergen.key}
                      defaultChecked={customer.allergens.includes(allergen.key)}
                      label={
                        <>
                          {allergen.label}
                          {allergen.hint ? <span className="block text-small font-normal text-ardoise-500">{allergen.hint}</span> : null}
                        </>
                      }
                    />
                  </li>
                ))}
              </ul>
            </fieldset>
            <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4">
              <FieldShell
                id="allergyNotes"
                label="Précisions sur vos allergies"
                hint="Par exemple : réaction sévère, avis médical, seuil de tolérance. Ne saisissez pas de données de santé détaillées si ce n'est pas nécessaire."
              >
                <Textarea id="allergyNotes" name="allergyNotes" rows={3} defaultValue={customer.allergyNotes} />
              </FieldShell>
              <FieldShell id="butcheryNotes" label="Consignes d'atelier" hint="Découpe, épaisseur, maturation, cuisson, conditionnement.">
                <Textarea id="butcheryNotes" name="butcheryNotes" rows={3} defaultValue={customer.butcheryNotes} />
              </FieldShell>
            </div>
            <div className="mt-4">
              <Callout tone="warning" title="Une allergie n'est pas une préférence">
                <p>
                  Nous faisons le maximum en atelier, mais un atelier de boucherie manipule l'ensemble des allergènes : nous ne
                  pouvons pas garantir l'absence totale de traces. En cas d'allergie sévère, appelez la boutique avant de commander.
                </p>
              </Callout>
            </div>
          </Block>

          <Block title="Aperçu de ce que verra l'atelier">
            <p className="text-small leading-relaxed text-ardoise-700">
              {customer.allergens.length > 0 ? (
                <>
                  <strong className="font-semibold">Allergènes :</strong> {customer.allergens.map(allergenLabel).join(", ")}.
                </>
              ) : (
                <>Aucune allergie déclarée à ce jour.</>
              )}
            </p>
            {customer.butcheryNotes ? <p className="mt-2 text-small text-ardoise-700">« {customer.butcheryNotes} »</p> : null}
          </Block>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" size="lg">
              Enregistrer mes préférences
            </Button>
            <PortalLink href="/account/privacy" variant="quiet">
              Gérer mes consentements
            </PortalLink>
          </div>
        </form>
      </div>
    </PortalPage>
  );
}
