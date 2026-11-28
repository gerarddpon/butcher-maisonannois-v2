import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { requireCustomer } from "@/portal/auth/guard";
import { deleteButcheryPreferenceAction, saveButcheryPreferenceAction } from "@/portal/actions/butchery";
import {
  CRATE_DEPOSIT_CENTS,
  CROSS_CONTACT_DISCLAIMER,
  MAX_CRATES,
  GRIND_OPTIONS,
  NOTE_MAX,
  PACKAGING_OPTIONS,
  SUGGESTED_SLUGS,
  TYING_OPTIONS,
  TRIM_OPTIONS,
  familyOf,
  preferencesFor,
  summary,
} from "@/portal/services/butchery";
import { productBySlug } from "@/portal/data/catalogue";
import { CuttingConsigne } from "./cutting-consigne";
import { Block, Callout, LegalNote, PortalLink, PortalPage, StatusPill, shortDate, plural } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { Button } from "@/shared/ui/button";
import { Checkbox, FieldShell, Input, Select, Textarea } from "@/shared/ui/field";

export const metadata: Metadata = { title: "Préférences d'atelier" };
export const dynamic = "force-dynamic";

const products = SUGGESTED_SLUGS.map((slug) => productBySlug(slug)).filter((product): product is NonNullable<typeof product> => product !== null);

export default async function ButcheryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer("/account/butchery");

  const preferences = await preferencesFor(customer.id);
  const focused = params.produit && products.some((product) => product.slug === params.produit) ? params.produit : products[0]?.slug;
  const current = preferences.find((preference) => preference.slug === focused);
  /* La famille dérive de la catégorie du produit, jamais du formulaire.
   * Elle est affichée même avant le premier enregistrement (GAP-25). */
  const focusedProduct = productBySlug(focused ?? "");
  const focusedFamily = focusedProduct ? familyOf(focusedProduct.categorySlug) : null;

  return (
    <PortalPage
      title="Vos préférences de découpe"
      lead={
        <>
          Épaisseur, parage, ficelage, conditionnement : ces consignes partent sur le bon de l'atelier à chaque commande, et
          pré-remplissent la ligne du produit concerné dans la boutique. Une préférence par produit, pas un réglage global — une côte
          de bœuf et un rôti ne se découpent pas pareil.
        </>
      }
      actions={<StatusPill label={plural(preferences.length, "préférence")} tone="outline" />}
    >
      <div className="space-y-6">
        <Feedback erreur={params.erreur} ok={params.ok} />

        {preferences.length > 0 ? (
          <Block title="Enregistrées" description="Elles s'appliquent dès votre prochaine commande, sans rien ressaisir.">
            <ul className="divide-y divide-lin-200">
              {preferences.map((preference) => {
                const product = productBySlug(preference.slug);
                return (
                  <li key={preference.id} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <p className="text-body font-semibold text-ardoise-900">{product?.name ?? preference.slug}</p>
                      <span className="text-small text-ardoise-600">modifiée le {shortDate(preference.updatedAt)}</span>
                    </div>
                    <p className="mt-1 text-small text-ardoise-700">{summary(preference)}</p>
                    {preference.note ? <p className="mt-1 text-small text-ardoise-600">« {preference.note} »</p> : null}
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <PortalLink href={`/account/butchery?produit=${preference.slug}`} variant="quiet">
                        Modifier
                      </PortalLink>
                      <form action={deleteButcheryPreferenceAction}>
                        <input type="hidden" name="slug" value={preference.slug} />
                        <Button type="submit" variant="link" size="sm">
                          Supprimer
                        </Button>
                      </form>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Block>
        ) : (
          <Callout tone="info" title="Aucune préférence enregistrée">
            <p>
              Vous pouvez commander sans rien régler : l'atelier applique alors les découpes de la maison. Une préférence n'est utile
              que si vous voulez la même chose à chaque fois.
            </p>
          </Callout>
        )}

        {/* ══ LES PIÈCES DE L'ATELIER, EN CARTES ═══════════════════════════
         * La référence ne propose pas un `<select>` de produits : elle montre
         * les pièces en cartes, avec leur photo et un bouton « Ajouter ».
         * On choisit une pièce parce qu'on la RECONNAÎT, pas parce qu'on a
         * trouvé son nom dans une liste déroulante de deux cents entrées.
         *
         * La carte sélectionnée fait glisser le formulaire plus bas, déjà
         * pointé sur elle : le choix reste un lien ordinaire, donc il
         * fonctionne sans JavaScript et se partage par URL. */}
        <Block title="Choisir une pièce" description="Une préférence par produit. Sélectionnez la pièce à régler.">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {products.map((product) => {
              const active = product.slug === focused;
              const saved = preferences.some((preference) => preference.slug === product.slug);
              return (
                <li key={product.slug}>
                  <Link
                    href={`/account/butchery?produit=${product.slug}`}
                    aria-current={active ? "true" : undefined}
                    className={`flex h-full flex-col overflow-hidden rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700 ${
                      active
                        ? "border-ardoise-900 bg-white shadow-[inset_0_0_0_1px_var(--color-ardoise-900)]"
                        : "border-lin-200 bg-white hover:border-lin-400"
                    }`}
                  >
                    <span className="relative aspect-[4/3] w-full bg-[var(--color-zone-100)]">
                      <Image src={product.media[0]?.src ?? ""} alt="" fill sizes="180px" className="object-cover" />
                    </span>
                    <span className="flex flex-1 flex-col p-2.5">
                      <span className="text-small font-semibold leading-snug text-ardoise-900">{product.name}</span>
                      <span className="mt-auto pt-2">
                        {saved ? (
                          <StatusPill label="Réglée" tone="success" />
                        ) : (
                          <span className="inline-flex items-center gap-1 text-small font-semibold text-bordeaux-700">
                            <span aria-hidden="true">+</span> Ajouter
                          </span>
                        )}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Block>

        <Block
          title={current ? "Modifier une consigne" : "Ajouter une consigne de découpe"}
          description="Une consigne par pièce. Elle part sur le bon de l'atelier à chaque commande et pré-remplit la ligne du produit."
        >
          <div className="flex flex-wrap items-center gap-3">
            <CuttingConsigne
              key={focused}
              product={{ slug: current?.slug ?? focused, name: productBySlug(focused)?.name ?? focused }}
              saved={
                current
                  ? {
                      thicknessMm: current.thicknessMm,
                      trim: current.trim,
                      boneless: current.boneless,
                      portionGrams: current.portionGrams,
                      roastTying: current.roastTying,
                      packaging: current.packaging,
                      note: current.note,
                      preparations: current.preparations,
                      family: current.family,
                      bonesForStock: current.bonesForStock,
                      isothermalCrates: current.isothermalCrates ?? 0,
                      detailedLabel: current.detailedLabel !== false,
                      minceGrindMm: current.minceGrindMm,
                    }
                  : null
              }
              family={focusedFamily}
              justSaved={params.ok === "preference-enregistree"}
            />
            <p className="text-small text-ardoise-700">
              {current
                ? "Les réglages de cette pièce s'appliquent dès votre prochaine commande."
                : "Aucune consigne sur cette pièce : l'atelier applique la découpe de la maison."}
            </p>
          </div>
        </Block>

        {/* Le conditionnement consigné n'est pas de la découpe : il garde sa
          * place sur la page, son propre formulaire, et ses deux champs. */}
        <Block
          title="Conditionnement consigné"
          description="Le bac n'est pas un achat : l'avance est remboursée au retour."
        >
          <form action={saveButcheryPreferenceAction} className="space-y-4">
            <input type="hidden" name="slug" value={focused} />
            <input type="hidden" name="thicknessMm" value={current?.thicknessMm ?? ""} />
            <input type="hidden" name="trim" value={current?.trim ?? "parée"} />
            <input type="hidden" name="roastTying" value={current?.roastTying ?? "ficelée"} />
            <input type="hidden" name="packaging" value={current?.packaging ?? "papier"} />
            <input type="hidden" name="note" value={current?.note ?? ""} />
            <input type="hidden" name="portionGrams" value={current?.portionGrams ?? ""} />
            <input type="hidden" name="minceGrindMm" value={current?.minceGrindMm ?? ""} />
            <input type="hidden" name="boneless" value={current?.boneless ? "on" : ""} />
            <input type="hidden" name="bonesForStock" value={current?.bonesForStock ? "on" : ""} />
{/* Conditionnement consigné (capture 8). Le bac n'est pas un
              * achat : l'avance est remboursée au retour, et l'écran le dit
              * à côté du chiffre. */}
            <fieldset className="space-y-2 rounded-md border border-lin-200 p-3">
              <legend className="px-1 text-small font-semibold text-ardoise-900">Conditionnement consigné</legend>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <FieldShell id="isothermalCrates" label="Bacs isothermes" hint={`Bac consigné ${(CRATE_DEPOSIT_CENTS / 100).toFixed(2).replace(".", ",")} €, remboursé au retour. De 0 à ${MAX_CRATES}.`}>
                  <Input
                    id="isothermalCrates"
                    name="isothermalCrates"
                    type="number"
                    min={0}
                    max={MAX_CRATES}
                    step={1}
                    defaultValue={current?.isothermalCrates ?? 0}
                    className="max-w-[8rem]"
                  />
                </FieldShell>
                <p className="text-small leading-relaxed text-ardoise-700">
                  L&apos;avance n&apos;est pas un prix : elle vous est rendue quand le bac revient au comptoir, vide ou non.
                </p>
              </div>
              <Checkbox
                id="detailedLabel"
                name="detailedLabel"
                defaultChecked={current ? current.detailedLabel !== false : true}
                label="Étiquette détaillée : poids net, numéro de lot, conseils de cuisson"
              />
            </fieldset>
            <Button type="submit" variant="secondary">
              Enregistrer le conditionnement
            </Button>
          </form>
        </Block>

        <Block title="Ce que verra l'atelier" description="Le résumé est celui imprimé sur le bon de découpe — pas une reformulation marketing.">
          {preferences.length === 0 ? (
            <p className="text-small text-ardoise-700">Rien pour l'instant : l'atelier appliquera ses découpes habituelles.</p>
          ) : (
            <ul className="space-y-2 text-small text-ardoise-800">
              {preferences.map((preference) => (
                <li key={`résumé-${preference.id}`}>
                  <strong className="font-semibold">{productBySlug(preference.slug)?.name ?? preference.slug}</strong> — {summary(preference)}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3">
            <LegalNote spec="F-16 · R9">
              Toute note libre acceptée par la maison — ici comme sur la fiche produit — est accompagnée de l'avertissement de
              contamination croisée. Un atelier de boucherie manipule l'ensemble des allergènes : l'absence totale de traces ne peut
              pas être garantie.
            </LegalNote>
          </div>
        </Block>
      </div>
    </PortalPage>
  );
}
