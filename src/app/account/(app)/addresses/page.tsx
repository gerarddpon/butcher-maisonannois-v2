import type { Metadata } from "next";
import { requireCustomer } from "@/portal/auth/guard";
import { addressesFor } from "@/portal/services/account";
import { saveAddressAction } from "@/portal/actions/account";
import { Block, DataList, DataRow, LegalNote, PortalPage } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { PortalStatus } from "@/portal/ui/portal-status";
import { AddressDeleteButton } from "./address-delete-button";
import { Button } from "@/shared/ui/button";
import { Checkbox, FieldShell, Input } from "@/shared/ui/field";

export const metadata: Metadata = { title: "Adresses" };
export const dynamic = "force-dynamic";

export default async function AddressesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer("/account/addresses");
  const addresses = addressesFor(customer.id);

  return (
    <PortalPage
      title="Livraison et facturation"
      lead="Les adresses servent aux livraisons et au calcul des frais. Elles ne sont jamais transmises à des tiers en dehors du transporteur qui exécute la commande."
    >
      <div className="space-y-6">
        <Feedback erreur={params.erreur} ok={params.ok} />

        {addresses.length === 0 ? (
          <p className="text-small text-ardoise-600">Aucune adresse enregistrée. Ajoutez-en une pour les livraisons.</p>
        ) : (
          /* `minmax(0,1fr)` : une colonne implicite vaut `auto`, donc la largeur
           * minimale du contenu, et refuse de rétrécir. */
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            {addresses.map((address) => (
              <li key={address.id} className="card-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold text-ardoise-900">{address.label}</p>
                  {/* Deux badges mesurent 311 px à 150 %. Sans repli, ils
                   * imposaient leur largeur à la carte entière et faisaient
                   * déborder la page de 50 px à 320 px. */}
                  <span className="flex flex-wrap gap-1.5">
                    {address.isDefaultDelivery ? <PortalStatus tone="brass">Livraison</PortalStatus> : null}
                    {address.isDefaultBilling ? <PortalStatus tone="outline">Facturation</PortalStatus> : null}
                  </span>
                </div>
                <DataList dense>
                  <DataRow label="Destinataire" value={address.recipient} />
                  <DataRow label="Adresse" value={`${address.street}, ${address.postalCode} ${address.city}`} hint={address.country} />
                  <DataRow label="Téléphone" value={address.phone || "—"} />
                  {address.deliveryNotes ? <DataRow label="Consignes" value={address.deliveryNotes} /> : null}
                  {address.accessCode ? <DataRow label="Code d'accès" value={address.accessCode} /> : null}
                </DataList>
                <AddressDeleteButton addressId={address.id} />
              </li>
            ))}
          </ul>
        )}

        <Block title="Ajouter une adresse" description="Le code postal est vérifié : cinq chiffres, comme sur un bordereau.">
          <form action={saveAddressAction} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FieldShell id="label" label="Nom de l'adresse" hint="Par exemple : Maison, Bureau, Parents.">
                <Input id="label" name="label" placeholder="Maison" />
              </FieldShell>
              <FieldShell id="recipient" label="Destinataire" required>
                <Input id="recipient" name="recipient" defaultValue={`${customer.firstName} ${customer.lastName}`} required autoComplete="name" />
              </FieldShell>
            </div>
            <FieldShell id="street" label="Numéro et voie" required>
              <Input id="street" name="street" required autoComplete="street-address" />
            </FieldShell>
            <div className="grid gap-4 sm:grid-cols-3">
              <FieldShell id="postalCode" label="Code postal" required>
                <Input id="postalCode" name="postalCode" required inputMode="numeric" pattern="[0-9]{5}" maxLength={5} autoComplete="postal-code" />
              </FieldShell>
              <FieldShell id="city" label="Ville" required>
                <Input id="city" name="city" required autoComplete="address-level2" />
              </FieldShell>
              <FieldShell id="country" label="Pays">
                <Input id="country" name="country" defaultValue="France" autoComplete="country-name" />
              </FieldShell>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FieldShell id="phoneAddress" label="Téléphone pour la livraison">
                <Input id="phoneAddress" name="phone" type="tel" defaultValue={customer.phone} autoComplete="tel" />
              </FieldShell>
              <FieldShell id="accessCode" label="Code d'accès / interphone" hint="Transmis au livreur uniquement.">
                <Input id="accessCode" name="accessCode" autoComplete="off" />
              </FieldShell>
            </div>
            <FieldShell id="deliveryNotes" label="Consignes de livraison">
              <Input id="deliveryNotes" name="deliveryNotes" placeholder="Sonner chez le gardien, laisser en chambre froide…" />
            </FieldShell>
            <fieldset className="space-y-2">
              <legend className="text-small font-semibold text-ardoise-700">Par défaut</legend>
              <Checkbox id="isDefaultDelivery" name="isDefaultDelivery" label="Adresse de livraison par défaut" />
              <Checkbox id="isDefaultBilling" name="isDefaultBilling" label="Adresse de facturation par défaut" />
            </fieldset>
            <Button type="submit" variant="primary">
              Enregistrer l'adresse
            </Button>
          </form>
        </Block>

        <LegalNote spec="F-14">
          Un code d'accès est une donnée sensible : il n'est affiché qu'ici et n'est communiqué qu'au transporteur de la commande en
          cours. Il est supprimé avec l'adresse.
        </LegalNote>
      </div>
    </PortalPage>
  );
}
