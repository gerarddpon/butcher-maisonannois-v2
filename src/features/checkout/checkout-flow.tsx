"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useCartStore, cartSubtotalCents, cartLeadTimeHours, cartTotalGrams, slowestLine } from "@/features/cart/cart-store";
import { scrollBehavior } from "@/features/preferences/reduced-motion";
import { useCheckoutStore } from "@/features/checkout/checkout-store";
import { useSessionStore, effectiveTier } from "@/features/session/session-store";
import { rulesService } from "@/services/rules-service";
import { orderService } from "@/services/order-service";
import { depositOrder } from "@/services/order-deposit";
import { fulfilmentService } from "@/services/fulfilment-service";
import { env } from "@/core/config/env";
import type { DepositDecision } from "@/core/domain/orders";
import type { Slot } from "@/core/domain/fulfilment";
import { formatEuros, formatWeight, toleranceBand } from "@/core/utils/format";
import { AccordionTrigger, Button, Checkbox, EmptyState, FieldShell, Input, RadioCard } from "@/shared/ui";
import { TrustLink } from "@/shared/components/trust-link";
import { FulfilmentPanel } from "@/features/cart/fulfilment-panel";
import { cn } from "@/shared/lib/cn";
import { IconLock, IconPickup } from "@/shared/ui/icons";
import { toast } from "@/shared/ui/toast";
import { useModalBehaviour } from "@/shared/ui/use-modal-behaviour";
import { PROVISIONAL_DELIVERY_FEE_CENTS, PROVISIONAL_FREE_ABOVE_CENTS } from "@/features/cart/delivery-thresholds";


/* Checkout en 3 étapes. Validation Zod + React Hook Form par étape,
 * arrhes recalculées à chaque changement par le service de règles
 * (autorité serveur en production), et récapitulatif toujours visible. */

const identitySchema = z.object({
  firstName: z.string().min(2, "Indiquez votre prénom (2 caractères minimum)."),
  lastName: z.string().min(2, "Indiquez votre nom (2 caractères minimum)."),
  email: z.string().min(1, "L'adresse e-mail est nécessaire pour vous envoyer la confirmation.").email("Cette adresse e-mail semble incomplète (ex. prenom@mail.fr)."),
  phone: z
    .string()
    .min(1, "Le numéro de téléphone nous permet de vous joindre en cas de besoin.")
    .regex(/^(?:\+33|0)[1-9](?:[ .-]?\d{2}){4}$/, "Numéro français attendu : 06 12 34 56 78."),
  createAccount: z.boolean().optional(),
  marketingOptIn: z.boolean(),
  smsOptIn: z.boolean(),
  /** Adresse requise uniquement en mode livraison (validée à l'étape 2). */
  addressLine: z.string().optional(),
  postcode: z.string().optional(),
  city: z.string().optional(),
});

const termsSchema = z.object({
  acceptTerms: z.boolean().refine((value) => value === true, {
    message: "Vous devez accepter les conditions générales de vente pour commander.",
  }),
});

type TermsForm = z.infer<typeof termsSchema>;

type IdentityForm = z.infer<typeof identitySchema>;

export function CheckoutFlow() {
  const router = useRouter();
  const { lines, fulfilment, setFulfilment } = useCartStore();
  const { customer } = useSessionStore();
  /* Le solde de cagnotte, lu par sélecteur — donc un crochet : il doit être
   * appelé à chaque rendu, avant tout retour anticipé (voir `useWallet`). */
  const wallet = useSessionStore((state) => state.wallet);
  const { step, setStep, draft, patchDraft, deposit, setDeposit, setLastOrder, submitting, setSubmitting } = useCheckoutStore();

  const [slots, setSlots] = React.useState<Slot[]>([]);
  const [loadingSlots, setLoadingSlots] = React.useState(true);
  const [showFulfilment, setShowFulfilment] = React.useState(false);
  /* Même contrat que le tiroir de filtres : le panneau se déclarait
   * `aria-modal` sans focus initial, sans piège de tabulation et sans
   * Échap. Il n'est pas atteignable par la navigation testée (le bouton
   * « Changer de mode » du panier reste en dehors du tunnel), mais la
   * promesse était la même, et le crochet est déjà là. */
  const fulfilmentRef = useModalBehaviour<HTMLDivElement>({
    open: showFulfilment,
    onClose: () => setShowFulfilment(false),
  });
  const [paymentError, setPaymentError] = React.useState<string | null>(null);
  const [touchedDeposit, setTouchedDeposit] = React.useState(false);
  /* ── La cagnotte (GAP-12) ──────────────────────────────────────────────
   * Déclaré ICI, avec les autres états, et non plus bas : le panier vide
   * rend un écran d'attente avant le formulaire, et un état déclaré après ce
   * retour anticipé change le nombre de crochets entre deux rendus — React
   * lève alors « Rendered more hooks than during the previous render » (#310)
   * dès que l'on ouvre /commande avec un panier. */
  const [useWallet, setUseWallet] = React.useState(false);

  const subtotal = cartSubtotalCents(lines);
  const grams = cartTotalGrams(lines);
  const leadHours = cartLeadTimeHours(lines, 24);
  const slow = slowestLine(lines);
  const deliveryFee = fulfilment.mode === "delivery" ? (subtotal >= PROVISIONAL_FREE_ABOVE_CENTS ? 0 : PROVISIONAL_DELIVERY_FEE_CENTS) : 0;
  const totalWithDelivery = subtotal + deliveryFee;
  const band = toleranceBand(totalWithDelivery, 5);

  const chosenSlot = slots.find((slot) => slot.id === fulfilment.slotId);

  const {
    register,
    handleSubmit,
    formState: { errors },
    watch,
    setValue,
  } = useForm<IdentityForm>({
    resolver: zodResolver(identitySchema),
    mode: "onBlur",
    defaultValues: {
      firstName: draft.firstName || customer?.firstName || "",
      lastName: draft.lastName || customer?.lastName || "",
      email: draft.email || customer?.email || "",
      phone: draft.phone || customer?.phone || "",
      createAccount: draft.createAccount,
      marketingOptIn: draft.marketingOptIn,
      smsOptIn: draft.smsOptIn,
      addressLine: draft.addressLine ?? "",
      postcode: draft.postcode ?? "",
      city: draft.city ?? "",
    },
  });

  const termsForm = useForm<TermsForm>({
    resolver: zodResolver(termsSchema),
    mode: "onChange",
    defaultValues: { acceptTerms: false },
  });

  const formValues = watch();

  React.useEffect(() => {
    if (!fulfilment.storeId) return;
    setLoadingSlots(true);
    fulfilmentService
      .getSlots({
        storeId: fulfilment.storeId,
        mode: fulfilment.mode,
        leadTimeHours: leadHours,
        basketKg: grams / 1000,
        days: 10,
      })
      .then((result) => setSlots(result))
      .finally(() => setLoadingSlots(false));
  }, [fulfilment.storeId, fulfilment.mode, leadHours, grams]);

  React.useEffect(() => {
    if (lines.length === 0) return;
    const tier = effectiveTier(customer);
    rulesService
      .simulate({
        mode: fulfilment.mode,
        storeId: fulfilment.storeId ?? "store-sannois",
        tier,
        cartTotalCents: totalWithDelivery,
        lines: lines.map((line) => ({
          id: line.id,
          slug: line.slug,
          depositClass: line.depositClass,
          estimatedTotalCents: line.estimatedTotalCents,
          estimatedGrams: line.estimatedGrams,
          quantity: line.quantity,
          leadTimeHours: line.leadTimeHours,
          badges: line.badges,
        })),
        slotDate: chosenSlot?.date,
      })
      .then((decision) => {
        setDeposit(decision);
        setTouchedDeposit(true);
      })
      .catch(() => setPaymentError("Le calcul des arrhes a échoué. Réessayez dans un instant."));
  }, [lines, fulfilment.mode, fulfilment.storeId, totalWithDelivery, customer, chosenSlot?.date, setDeposit]);

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          icon={<IconPickup size={30} />}
          /* `h1` et non `h2` : sur cette page, l'état vide EST le contenu —
           * il n'y a aucun titre au-dessus de lui. Le rendre en `h2` laissait
           * la page sans titre de niveau 1 (mesuré : `0 h1` sur `/commande`
           * sans panier), et un lecteur d'écran n'avait aucune entrée pour
           * annoncer « où suis-je ». */
          headingLevel={1}
          title="Votre panier est vide"
          description="Ajoutez une pièce depuis la boutique : nous vous proposerons un créneau de retrait ou de livraison."
          action={<Link href="/boutique" className="inline-flex h-12 items-center rounded-md bg-bordeaux-700 px-5 text-small font-semibold text-lin-50">Découvrir le comptoir</Link>}
        />
      </div>
    );
  }

  const identityValid = Boolean(
    formValues.firstName &&
      formValues.email &&
      formValues.phone &&
      (fulfilment.mode !== "delivery" || (formValues.addressLine && formValues.postcode && formValues.city)),
  );

  const goToStep2 = handleSubmit((values) => {
    patchDraft(values);
    setStep(2);
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  });

  const goToStep3 = () => {
    if (!fulfilment.slotId) {
      toast({ tone: "warning", title: "Choisissez d'abord un créneau", description: "Le créneau garantit que votre pièce sera prête à l'heure." });
      setShowFulfilment(true);
      return;
    }
    setStep(3);
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  };

  /* ── La cagnotte (GAP-12) ──────────────────────────────────────────────
   * Le panier est un composant client : il ne connaît pas le solde, et il ne
   * doit pas le deviner. Il le reçoit de `/api/session`, une seule fois, et
   * n'engage que ce que le plafond autorise — le montant à payer. Le serveur
   * revérifie de toute façon à l'ingestion : ici, on n'affiche pas une
   * promesse qu'on ne tiendra pas. */
  const walletApplicable = wallet ? Math.min(wallet.balanceCents, totalWithDelivery) : 0;
  const walletCents = useWallet ? walletApplicable : 0;

  /* Ce que la CARTE paie pour un montant donné : le montant moins la cagnotte
   imputée. Sert aux libellés d'options et au total « à payer aujourd'hui » —
   une seule formule, sinon les trois chiffres divergent. */
  const cardFor = (brutCents: number) => Math.max(0, brutCents - walletCents);

  /* ── Ce qui est réglé aujourd'hui, cagnotte comprise ──────────────────
   * La cagnotte n'est pas un paiement de plus : elle COUVRE une part de ce
   * qui est dû. Elle prend donc la place de la carte sur le montant du jour,
   * et si elle le dépasse, l'excédent allège le solde du retrait. D'où le
   * maximum, et non une addition — additionner `deposit.amountCents` et la
   * cagnotte comptait deux fois la même somme (mesuré : 43,22 € au lieu de
   * 44,82 € au retrait, sur 89,82 € de commande avec 1,60 € de cagnotte). */
  const settledToday = (() => {
    if (!deposit) return 0;
    const brut =
      draft.paymentChoice === "counter" ? 0 : draft.paymentChoice === "online-full" ? totalWithDelivery : deposit.amountCents;
    return Math.min(totalWithDelivery, Math.max(walletCents, brut));
  })();
  const balanceAfterWallet = Math.max(0, totalWithDelivery - settledToday);

  const amountToday = (() => {
    if (!deposit) return 0;
    const brut = (() => {
      if (draft.paymentChoice === "online-full") return totalWithDelivery;
      if (draft.paymentChoice === "counter") return 0;
      return deposit.amountCents;
    })();
    /* La cagnotte ne peut pas rendre un montant négatif : on la plafonne sur
     * ce qui reste à régler aujourd'hui, pas sur le total. */
    return Math.max(0, brut - walletCents);
  })();

  const payAndConfirm = async () => {
    const termsOk = await termsForm.trigger();
    if (!termsOk) {
      toast({ tone: "danger", title: "Conditions générales non acceptées", description: "Cochez la case pour valider votre commande." });
      return;
    }
    setSubmitting(true);
    setPaymentError(null);
    try {
      // Simulation d'un PaymentIntent Stripe (côté serveur en production).
      await orderService.createPaymentIntent(amountToday, {
        mode: fulfilment.mode,
        storeId: fulfilment.storeId ?? "",
        slotId: fulfilment.slotId ?? "",
      });
      const order = await orderService.createOrder({
        customer: {
          firstName: draft.firstName || formValues.firstName,
          lastName: draft.lastName || formValues.lastName,
          email: draft.email || formValues.email,
          phone: draft.phone || formValues.phone,
          marketingOptIn: !!formValues.marketingOptIn,
        },
        mode: fulfilment.mode,
        storeId: fulfilment.storeId ?? "store-sannois",
        slotId: fulfilment.slotId ?? "",
        slotLabel: chosenSlot?.label,
        slotEndTime: chosenSlot?.endTime,
        walletCents,
        lines,
        paymentChoice: draft.paymentChoice,
        depositCents: amountToday,
      });
      setLastOrder(order);

      /* ── La commande part au serveur, et c'est ce qui la rend visible ───
       * Sans ce dépôt, elle restait dans le `localStorage` de ce navigateur :
       * « Mes commandes » ne la voyait jamais, et le lien proposé sur la
       * confirmation menait à un espace client où la commande n'existait pas.
       *
       * On attend la réponse — quelques dizaines de millisecondes — parce que
       * la page de confirmation affiche « votre commande est dans votre
       * espace » : elle doit pouvoir le dire sans mentir. Si le dépôt échoue,
       * il est mis en file et repartira ; la confirmation reste affichée,
       * parce que la commande, elle, existe bel et bien. */
      const depot = await depositOrder(order);
      /* Le serveur vient de débiter la cagnotte : on lui redemande le solde
       * plutôt que de le recalculer localement. Si le montant retenu diffère
       * de celui annoncé (le solde avait bougé), c'est sa réponse qui fait foi
       * et le client le voit sur sa cagnotte, pas sur une facture trois
       * semaines plus tard. */
      if (depot.ok && depot.wallet.cents > 0) {
        void useSessionStore.getState().refreshIdentity();
      }

      /* La case « créer mon compte » ne connecte plus personne ici.
       *
       * Avant, la boutique fabriquait une session à partir de l'adresse saisie
       * (`getCustomerByEmail`, sans mot de passe) : on devenait « client »
       * parce qu'on avait tapé une adresse connue. Un compte se crée désormais
       * dans l'espace client, avec un mot de passe, et la commande qui vient
       * d'être passée y est déjà rattachée par son adresse e-mail — la page de
       * confirmation propose le lien avec le bon retour (`suite`). */
      useCartStore.getState().clear();
      router.push(`/commande/confirmation?ref=${order.reference}`);
    } catch {
      setPaymentError("Le paiement n'a pas abouti. Aucun montant n'a été débité. Vérifiez vos informations ou essayez une autre carte.");
      setSubmitting(false);
    }
  };

  const steps = [
    { n: 1, label: "Coordonnées" },
    { n: 2, label: "Créneau" },
    { n: 3, label: "Paiement" },
  ] as const;

  return (
    <div className="mx-auto w-full max-w-[1200px] px-5 py-8 lg:py-12">
      <p className="overline mb-3 text-bordeaux-700">Commande</p>

      {/* Progression */}
      <ol className="flex items-center gap-2" aria-label="Étapes de la commande">
        {steps.map((item, index) => {
          const state = step === item.n ? "current" : step > item.n ? "done" : "todo";
          return (
            <li key={item.n} className="flex flex-1 items-center gap-2">
              <button
                type="button"
                onClick={() => item.n < step && setStep(item.n as 1 | 2 | 3)}
                aria-current={state === "current" ? "step" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-2 text-small font-medium transition-colors",
                  state === "current" && "text-ardoise-900",
                  state === "done" && "text-ardoise-700 hover:text-bordeaux-700",
                  state === "todo" && "text-ardoise-400",
                )}
              >
                <span
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full border text-caption font-semibold tabular-nums",
                    state === "current" && "border-ardoise-900 bg-ardoise-900 text-lin-50",
                    state === "done" && "border-bordeaux-700 bg-bordeaux-700 text-lin-50",
                    state === "todo" && "border-lin-400 text-ardoise-400",
                  )}
                >
                  {state === "done" ? "✓" : item.n}
                </span>
                {/* Libellé masqué sous 640 px : les trois étapes plus les
                  * traits de liaison demandaient 490 px pour 390 disponibles, et
                  * « Paiement » sortait de l'écran. On ne garde que le numéro
                  * — l'étape courante est quand même nommée dans le titre juste
                  * en dessous — et le lien reste, avec son nom accessible. */}
                <span className="hidden sm:inline">{item.label}</span>
                <span className="sr-only sm:hidden">{item.label}</span>
                {/* Sous 640 px, seule la pastille est visible : le bouton ne
                  * mesurait alors que 28 px de large pour 44 de haut. Une cible
                  * de la taille de son dessin n'est pas une cible. Ce rembourrage
                  * porte la zone cliquable à 44 × 44 sans déplacer le cercle
                  * d'un pixel — il faut `-mx-2` pour annuler l'effet du `px-2`,
                  * sinon les trois étapes se décalent de 16 px au total. */}
                <span className="-mx-2 h-11 w-11 sm:hidden" aria-hidden="true" />
              </button>
              {index < steps.length - 1 && <span className="h-px flex-1 bg-lin-300" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>

      {/* `grid-cols-1` explicite AVANT le seuil : sans lui, les pistes
        * implicites d'une grille se dimensionnent sur le contenu (`auto`) — le
        * calendrier des créneaux, large de 843 px, étirait donc la page
        * entière à l'étape 2. C'était exactement le débordement signalé. */}
      <div className="mt-8 grid min-w-0 grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
        <div className="min-w-0">
          {/* ── Étape 1 : coordonnées ─────────────────────────────── */}
          {step === 1 && (
            <section aria-labelledby="etape-coordonnees">
              <h1 id="etape-coordonnees" className="font-serif text-h2 text-ardoise-900">Vos coordonnées</h1>
              <p className="mt-1 text-small text-ardoise-500">
                Vous pouvez commander sans créer de compte. Nous n'envoyons que les messages liés à votre commande.
              </p>

              <form onSubmit={goToStep2} className="mt-6 grid gap-4 sm:grid-cols-2" noValidate>
                <FieldShell id="firstName" label="Prénom" required error={errors.firstName?.message}>
                  <Input id="firstName" autoComplete="given-name" invalid={!!errors.firstName} {...register("firstName")} />
                </FieldShell>
                <FieldShell id="lastName" label="Nom" required error={errors.lastName?.message}>
                  <Input id="lastName" autoComplete="family-name" invalid={!!errors.lastName} {...register("lastName")} />
                </FieldShell>
                <FieldShell id="email" label="Adresse e-mail" required error={errors.email?.message} hint="Pour le récapitulatif, la confirmation de pesée et la facture.">
                  <Input id="email" type="email" inputMode="email" autoComplete="email" invalid={!!errors.email} {...register("email")} />
                </FieldShell>
                <FieldShell id="phone" label="Téléphone mobile" required error={errors.phone?.message} hint="Format français : 06 12 34 56 78. Sert au SMS « commande prête ».">
                  <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" invalid={!!errors.phone} {...register("phone")} />
                </FieldShell>

                {fulfilment.mode === "delivery" && (
                  <fieldset className="sm:col-span-2 grid gap-4 zone-block p-4 sm:grid-cols-3">
                    <legend className="px-1 text-small font-semibold text-ardoise-900">Adresse de livraison</legend>
                    <div className="sm:col-span-3">
                      <FieldShell id="addressLine" label="Numéro et rue" required error={errors.addressLine?.message}>
                        <Input id="addressLine" autoComplete="address-line1" invalid={!!errors.addressLine} {...register("addressLine")} />
                      </FieldShell>
                    </div>
                    <FieldShell id="postcode" label="Code postal" required error={errors.postcode?.message}>
                      <Input id="postcode" inputMode="numeric" maxLength={5} autoComplete="postal-code" invalid={!!errors.postcode} {...register("postcode")} />
                    </FieldShell>
                    <div className="sm:col-span-2">
                      <FieldShell id="city" label="Ville" required error={errors.city?.message}>
                        <Input id="city" autoComplete="address-level2" invalid={!!errors.city} {...register("city")} />
                      </FieldShell>
                    </div>
                  </fieldset>
                )}

                <div className="sm:col-span-2 space-y-3 zone-block p-4">
                  <p className="text-small font-semibold text-ardoise-900">Mes préférences</p>
                  <Checkbox id="marketingOptIn" label="Je souhaite recevoir les arrivages et les idées recettes de la Maison (2 e-mails par mois maximum)." {...register("marketingOptIn")} />
                  <Checkbox id="smsOptIn" label="Je souhaite recevoir un SMS de rappel 2 h avant mon créneau." {...register("smsOptIn")} />
                  {!customer && (
                    <Checkbox id="createAccount" label="Créer mon compte pour retrouver mes commandes et mes favoris." {...register("createAccount")} />
                  )}
                </div>

                <div className="sm:col-span-2">
                  {/* ── LE BOUTON DIT CE QU'IL ATTEND, ET LE DIT AUSSI À LA MACHINE ──
                   * Le texte d'aide existait, mais il nommait trois des quatre
                   * champs exigés : `identityValid` réclame le prénom, l'e-mail,
                   * le téléphone — ET le nom. Un utilisateur qui avait rempli
                   * les trois premiers lisait « renseignez prénom, e-mail et
                   * téléphone » alors qu'il ne lui manquait que le nom.
                   *
                   * Et ce texte n'était relié à rien : mesuré dans l'arbre
                   * d'accessibilité, le bouton ne portait aucune `description`.
                   *
                   * `aria-describedby` le rattache au bouton, qui est `disabled`
                   * donc hors de l'ordre de tabulation : le message reste
                   * lisible à l'œil, et le nom du bouton se suffit à lui-même
                   * pour qui l'atteint au clavier par un autre chemin. Le
                   * formulaire porte `noValidate` : `required` n'affiche donc
                   * aucune bulle native, et c'est bien ce message qui informe.
                   */}
                  <Button
                    type="submit"
                    size="lg"
                    fullWidth
                    disabled={!identityValid}
                    aria-describedby={!identityValid ? "etape1-aide" : undefined}
                  >
                    Continuer vers le créneau
                  </Button>
                  {!identityValid && (
                    <p id="etape1-aide" className="mt-2 text-center text-caption text-ardoise-500">
                      Renseignez prénom, nom, e-mail et téléphone pour continuer.
                    </p>
                  )}
                </div>
              </form>
            </section>
          )}

          {/* ── Étape 2 : mode & créneau ──────────────────────────── */}
          {step === 2 && (
            <section aria-labelledby="etape-creneau">
              <h1 id="etape-creneau" className="font-serif text-h2 text-ardoise-900">Mode de réception et créneau</h1>
              <p className="mt-1 text-small text-ardoise-500">
                Le créneau est calculé à partir de la préparation la plus longue de votre panier
                {slow && slow.leadTimeHours > 24 ? ` (« ${slow.name} » : ${slow.leadTimeHours} h)` : ""}.
              </p>

              <div className="mt-5 zone-block p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-small font-semibold text-ardoise-900">
                      {fulfilment.mode === "pickup" ? "Retrait en boutique" : "Livraison réfrigérée"}
                    </p>
                    <p className="text-caption text-ardoise-500">
                      {chosenSlot ? chosenSlot.label : "Aucun créneau sélectionné"}
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => setShowFulfilment(true)}>
                    Modifier
                  </Button>
                </div>
              </div>

              {loadingSlots ? (
                <div className="mt-4 skeleton h-24 rounded" />
              ) : (
                <SlotCalendar
                  slots={slots}
                  selectedId={fulfilment.slotId}
                  onSelect={(slot) =>
                    setFulfilment({
                      slotId: slot.id,
                      label: `${fulfilment.mode === "pickup" ? "Retrait" : "Livraison"} · ${slot.label}`,
                      confirmed: true,
                    })
                  }
                />
              )}

              <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                <Button variant="secondary" size="lg" onClick={() => setStep(1)}>
                  Retour
                </Button>
                <Button size="lg" fullWidth onClick={goToStep3}>
                  Continuer vers le paiement
                </Button>
              </div>
            </section>
          )}

          {/* ── Étape 3 : paiement ────────────────────────────────── */}
          {step === 3 && deposit && (
            <section aria-labelledby="etape-paiement">
              <h1 id="etape-paiement" className="font-serif text-h2 text-ardoise-900">Paiement</h1>

              {/* Bloc « ce qui est payé aujourd'hui » */}
              <div className="mt-5 rounded-xl bg-white p-5 shadow-[var(--shadow-card)] ring-1 ring-lin-200">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg bg-bordeaux-100/50 p-4">
                    <p className="text-small font-semibold tracking-[0.02em] text-bordeaux-800">Aujourd&apos;hui, réglé</p>
                    <p className="mt-1.5 font-serif text-[1.75rem] leading-none tabular-nums text-bordeaux-700">{formatEuros(settledToday)}</p>
                    <p className="mt-0.5 text-caption text-bordeaux-800">
                      {/* Le détail des moyens : la carte, puis la cagnotte. Un
                        * seul chiffre sans cela laisse croire que la cagnotte
                        * n'a pas été prise en compte. */}
                      {settledToday === 0
                        ? "Aucun montant réglé aujourd'hui"
                        : walletCents > 0
                          ? `dont ${formatEuros(amountToday)} par carte et ${formatEuros(walletCents)} de cagnotte`
                          : deposit.percent >= 100
                            ? "Totalité de la commande"
                            : `Arrhes · ${deposit.percent} % du montant estimé`}
                    </p>
                  </div>
                  <div className="zone-block p-4">
                    <p className="text-small font-semibold tracking-[0.02em] text-ardoise-400">
                      {fulfilment.mode === "pickup" ? "Au retrait" : "Après pesée"}
                    </p>
                    {/* ── Le solde au retrait ne redisparaît pas ─────────────
                      * `total - ce qui est payé aujourd'hui` compte la
                      * cagnotte comme un paiement : avec 1,60 € imputés, il
                      * annonçait 46,42 € au retrait pour un total de 89,82 €.
                      * Or la cagnotte ne règle pas la commande, elle la
                      * DIMINUE : le solde est le total moins ce que la carte a
                      * payé, moins la cagnotte — c'est-à-dire exactement le
                      * reste affiché au-dessus des trois options de règlement,
                      * et le `balanceDueCents` que le serveur rangera. */}
                    <p className="mt-1.5 font-serif text-[1.75rem] leading-none tabular-nums text-ardoise-900">
                      {formatEuros(balanceAfterWallet)}
                    </p>
                    <p className="mt-0.5 text-caption text-ardoise-600">Ajusté sur le poids réel</p>
                  </div>
                </div>

                <p className="mt-3 zone-block p-3.5 text-caption leading-relaxed text-ardoise-600">
                  {/* Le texte du service dit « vous réglez 45,00 € ». Vrai
                    * avant la cagnotte, faux après : on rappelle le montant
                    * réellement débité, puis on rend la phrase du service pour
                    * la règle elle-même (arrhes, solde, poids réel). */}
                  {walletCents > 0 ? (
                    <>
                      Sur un total estimé de {formatEuros(totalWithDelivery)}, la carte règle{" "}
                      {formatEuros(amountToday)} et votre cagnotte en couvre {formatEuros(walletCents)}.{' '}
                    </>
                  ) : null}
                  {deposit.customerExplanation}
                </p>

                {/* ── « Utiliser ma cagnotte » (capture 5, GAP-12) ─────────
                  * La capture 5 promet « Utiliser à la prochaine commande » :
                  * le bouton existait, le tunnel ne savait rien en faire. Il
                  * est ici, avec son plafond écrit noir sur blanc — un client
                  * qui coche et découvre un montant réduit sans explication
                  * douterait du reste.
                  *
                  * Le contrôle n'apparaît que pour un compte connecté ayant un
                  * solde : proposer zéro euro à un invité serait du bruit. */}
                {wallet && wallet.balanceCents > 0 ? (
                  <div className="mt-3 rounded-lg border border-lin-300 bg-lin-50 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-small font-semibold text-ardoise-900">Utiliser ma cagnotte</p>
                        <p className="mt-0.5 text-caption leading-relaxed text-ardoise-600">
                          Solde : <strong className="tabular-nums">{wallet.points} points</strong> ·{" "}
                          <strong className="tabular-nums">{formatEuros(wallet.balanceCents)}</strong>. Imputable sur cette
                          commande : <strong className="tabular-nums">{formatEuros(walletApplicable)}</strong>
                          {walletApplicable < wallet.balanceCents ? " — plafonné au montant à payer." : "."}
                        </p>
                      </div>
                      <label className="flex shrink-0 items-center gap-2 text-small font-medium text-ardoise-800">
                        <input
                          type="checkbox"
                          checked={useWallet}
                          onChange={(event) => setUseWallet(event.target.checked)}
                          className="size-5 accent-bordeaux-700"
                        />
                        <span>Imputer {formatEuros(walletApplicable)}</span>
                      </label>
                    </div>
                    {useWallet ? (
                      <p className="mt-2 text-caption font-medium text-ardoise-800" aria-live="polite">
                        Cagnotte imputée : <span className="tabular-nums">{formatEuros(walletCents)}</span> — il reste{" "}
                        <span className="tabular-nums">{formatEuros(totalWithDelivery - walletCents)}</span> à régler au
                        total sur la commande, dont <span className="tabular-nums">{formatEuros(balanceAfterWallet)}</span>{" "}
                        au retrait.
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {deposit.onlineChoiceAllowed && (
                  <fieldset className="mt-4">
                    <legend className="text-small font-semibold tracking-[0.02em] text-ardoise-400">Comment souhaitez-vous régler ?</legend>
                    <div className="mt-2 space-y-2">
                      {/* ── Les libellés portent le montant RÉELLEMENT débité ──
                        * Avec la cagnotte cochée, « Régler 45 € d'arrhes » devient
                        * faux si la carte n'est débitée que de 12 €. Les trois
                        * options sont donc recalculées : ce qu'on annonce ici est
                        * exactement ce qui sera demandé à la carte (voir
                        * `cardFor` et `amountToday`). Un arrhes dont la cagnotte
                        * couvre l'intégralité est un arrhes à 0 € — il se dit
                        * aussi. */}
                      <RadioCard
                        name="paymentChoice"
                        value="deposit"
                        checked={draft.paymentChoice === "deposit"}
                        onChange={() => patchDraft({ paymentChoice: "deposit" })}
                        title={`Régler ${formatEuros(cardFor(deposit.amountCents))} d'arrhes maintenant`}
                        description={`Solde de ${formatEuros(Math.max(0, totalWithDelivery - deposit.amountCents))} au retrait, sur le poids réel.`}
                        recommended
                      />
                      <RadioCard
                        name="paymentChoice"
                        value="online-full"
                        checked={draft.paymentChoice === "online-full"}
                        onChange={() => patchDraft({ paymentChoice: "online-full" })}
                        title={`Tout régler en ligne (${formatEuros(cardFor(totalWithDelivery))})`}
                        description="Si votre pièce est plus légère, la différence vous est remboursée sous 3 jours."
                      />
                      <RadioCard
                        name="paymentChoice"
                        value="counter"
                        checked={draft.paymentChoice === "counter"}
                        onChange={() => patchDraft({ paymentChoice: "counter" })}
                        title="Tout régler au retrait"
                        description="Possible car votre panier est standard et inférieur au seuil d'arrhes."
                      />
                    </div>
                  </fieldset>
                )}

                <details className="group mt-3">
                  <AccordionTrigger
                    variant="inline"
                    className="text-caption font-medium text-ardoise-600"
                  >
                    Pourquoi ce paiement d'avance ?
                  </AccordionTrigger>
                  <p className="mt-2 text-caption text-ardoise-600">
                    Votre pièce est découpée spécialement pour vous. Les arrhes protègent l'artisan contre les
                    non-retraits, qui représentent chaque année plusieurs centaines d'euros de marchandise perdue. Ils
                    sont encadrés par l'article L214-1 du Code de la consommation et détaillés dans nos CGV. Annulation
                    gratuite jusqu'à 24 h avant le créneau.
                  </p>
                </details>
              </div>

              {/* Paiement simulé — Stripe Elements en production */}
              <div className="mt-5 rounded-xl bg-white p-5 shadow-[var(--shadow-card)]">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-h3 text-ardoise-900">Carte bancaire</h2>
                  {/* CNT-02 : « 3-D Secure · PCI-DSS » est l'affirmation la plus
                    * technique du site, et elle ne s'expliquait nulle part. La
                    * page de confidentialité dit qui traite les données et à
                    * quel titre — c'est la seule démonstration possible côté
                    * client : la Maison ne stocke rien, elle ne peut donc pas
                    * montrer grand-chose d'autre que son prestataire. */}
                  <TrustLink trust="paiement" className="gap-1.5 text-caption font-semibold text-sauge-700 hover:text-sauge-700">
                    <IconLock size={14} /> 3-D Secure · PCI-DSS
                  </TrustLink>
                </div>
                <p className="mt-1 text-caption text-ardoise-500">
                  Vos données bancaires sont saisies dans un cadre sécurisé fourni par notre prestataire de paiement.
                  Elles ne transitent jamais par nos serveurs.
                </p>

                <div className="mt-4 rounded-xs border border-dashed border-lin-400 bg-lin-50 p-4">
                  <p className="text-small font-semibold tracking-[0.02em] text-ardoise-500">Démonstration</p>
                  <p className="mt-1 text-small text-ardoise-600">
                    Emplacement du composant <strong>Stripe Payment Element</strong> ({env.payment.provider}). En
                    production, la clé publique <code className="rounded bg-lin-200 px-1 text-caption">{env.payment.publishableKey.slice(0, 12)}…</code>{" "}
                    est chargée depuis les variables d'environnement et les créations d'intention de paiement sont faites
                    côté serveur.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {["Visa", "Mastercard", "Apple Pay", "Google Pay"].map((method) => (
                      <span key={method} className="rounded border border-lin-400 bg-white px-2 py-1 text-caption font-semibold text-ardoise-600">
                        {method}
                      </span>
                    ))}
                  </div>
                </div>

                {paymentError && (
                  <p role="alert" className="mt-3 rounded-xs bg-danger-100 p-3 text-caption font-semibold text-danger-700">
                    ⚠ {paymentError}
                  </p>
                )}

                <div className="mt-4 space-y-3">
                  <Checkbox
                    id="acceptTerms"
                    label={
                      <span>
                        J'accepte les <Link href="/cgv" className="font-semibold text-bordeaux-700 underline underline-offset-2">conditions générales de vente</Link>{" "}
                        et les conditions d'arrhes : annulation gratuite jusqu'à 24 h avant le créneau, arrhes conservés
                        ensuite. Les produits frais ne bénéficient pas du droit de rétractation de 14 jours (art. L221-28).
                      </span>
                    }
                    {...termsForm.register("acceptTerms")}
                    error={termsForm.formState.errors.acceptTerms?.message}
                  />
                  <Button
                    size="xl"
                    fullWidth
                    loading={submitting}
                    onClick={payAndConfirm}
                    disabled={!termsForm.watch("acceptTerms") || submitting}
                  >
                    {submitting ? "Paiement en cours…" : `Payer ${formatEuros(amountToday)} et confirmer`}
                  </Button>
                  <p className="text-center text-caption text-ardoise-500">
                    En payant, vous recevez immédiatement votre confirmation par e-mail et votre QR code de retrait.
                  </p>
                </div>
              </div>

              <Button variant="ghost" size="sm" className="mt-3" onClick={() => setStep(2)}>
                ← Retour au créneau
              </Button>
            </section>
          )}
        </div>

        {/* ── Récapitulatif collant ─────────────────────────────── */}
        <aside aria-label="Récapitulatif de commande">
          <div className="lg:sticky lg:top-28">
            <div className="bg-lin-50 border border-lin-200 rounded-lg p-5">
              <h2 className="text-h4 text-ardoise-900">Votre commande</h2>
              <ul className="mt-3 divide-y divide-lin-300">
                {lines.map((line) => (
                  <li key={line.id} className="flex gap-3 py-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={line.image} alt="" width={44} height={44} className="size-11 shrink-0 rounded object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="text-caption font-semibold text-ardoise-900">{line.name}</p>
                      <p className="text-caption tnum text-ardoise-600">
                        {line.saleMode === "weight" ? `${((line.estimatedGrams * line.quantity) / 1000).toFixed(2).replace(".", ",")} kg` : line.variantLabel} · {line.quantity} ×
                      </p>
                    </div>
                    <p className="text-caption font-semibold tabular-nums text-ardoise-900">{formatEuros(line.estimatedTotalCents)}</p>
                  </li>
                ))}
              </ul>

              <dl className="mt-3 space-y-1.5 border-t border-lin-200 pt-3 text-caption">
                <div className="flex justify-between">
                  <dt className="text-ardoise-600">Poids estimé total</dt>
                  <dd className="tnum font-semibold text-ardoise-900">{formatWeight(grams)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ardoise-600">Sous-total estimé</dt>
                  <dd className="tnum text-ardoise-900">{formatEuros(subtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ardoise-600">{fulfilment.mode === "pickup" ? "Retrait" : "Livraison réfrigérée"}</dt>
                  <dd className="tnum text-ardoise-900">{deliveryFee === 0 ? "Offerte" : formatEuros(deliveryFee)}</dd>
                </div>
                <div className="flex justify-between border-t border-lin-200 pt-1.5">
                  <dt className="font-semibold text-ardoise-900">Total estimé</dt>
                  <dd className="text-h4 tabular-nums text-bordeaux-800">environ {formatEuros(totalWithDelivery)}</dd>
                </div>
              </dl>

              {/* Recette §5.2 : plus de carte dans la carte. L'information
                * contractuelle (la fourchette) reste à sa place, portée par
                * une règle bordeaux et non plus par une deuxième surface
                * claire posée sur la crème. */}
              <p className="mt-3 border-l-2 border-bordeaux-700 pl-2.5 text-caption tnum leading-relaxed text-ardoise-600">
                Montant final entre <strong className="text-ardoise-900">{formatEuros(band.minCents)}</strong> et{" "}
                <strong className="text-ardoise-900">{formatEuros(band.maxCents)}</strong> après pesée (tolérance ±5 %).
              </p>

              {deposit && (
                <div className="mt-3 border-t border-lin-200 pt-3">
                  {/* ── CRT-03 · le reçu en lignes nommées ──────────────────
                   * L'audit B demandait « estimé, maximum facturé, réglé
                   * aujourd'hui, solde au retrait ». Les quatre chiffres
                   * existaient déjà, mais dispersés sur trois paragraphes et
                   * deux filets, avec deux façons de nommer le même moment
                   * (« À payer aujourd'hui » ici, « Au retrait » là) : il
                   * fallait les recomposer mentalement pour savoir ce qu'on
                   * allait être débité.
                   *
                   * Les voici dans un tableau unique, dans l'ordre où la
                   * question se pose, chacun nommé par ce qu'il EST et non
                   * par le moment où il tombe. Le « maximum facturé » est la
                   * borne haute de la fourchette déjà affichée au-dessus —
                   * on ne la recalcule pas, on la nomme : c'est ce que P3
                   * exige, un prix qui ne peut jamais surprendre.
                   *
                   * Aucune ligne n'est conditionnelle à un arrondi, un tiers
                   * ou une promotion : la maison ne montre pas un compte
                   * qu'elle ne saurait pas tenir au centime près. */}
                  <p className="text-caption font-semibold uppercase tracking-[0.12em] text-laiton-700">
                    Ce que vous payez
                  </p>
                  <dl className="mt-2 space-y-1.5 text-caption">
                    <div className="flex flex-wrap justify-between gap-x-3">
                      <dt className="text-ardoise-600">Prix estimé</dt>
                      <dd className="tabular-nums text-ardoise-900">{formatEuros(totalWithDelivery)}</dd>
                    </div>
                    <div className="flex flex-wrap justify-between gap-x-3">
                      <dt className="text-ardoise-600">Maximum facturé</dt>
                      <dd className="tabular-nums text-ardoise-900">
                        {formatEuros(band.maxCents + deliveryFee)}
                      </dd>
                    </div>
                    <div className="flex flex-wrap justify-between gap-x-3 border-t border-lin-200 pt-1.5">
                      <dt className="font-semibold text-ardoise-900">Réglé aujourd&apos;hui</dt>
                      {/* Cagnotte comprise : elle règle la commande au même
                        * titre que la carte, elle n'en est qu'un autre moyen.
                        * « Débité sur la carte » ci-contre dit, lui, ce que
                        * la banque verra. */}
                      <dd className="font-semibold tabular-nums text-bordeaux-800">{formatEuros(settledToday)}</dd>
                    </div>
                    <div className="flex flex-wrap justify-between gap-x-3">
                      <dt className="text-ardoise-600">
                        {fulfilment.mode === "pickup" ? "Solde au retrait (après pesée)" : "Solde après pesée"}
                      </dt>
                      <dd className="tabular-nums text-ardoise-900">
                        {formatEuros(balanceAfterWallet)}
                        {band.maxCents > band.minCents && (
                          <span className="text-ardoise-600">
                            {" "}à {formatEuros(Math.max(0, band.maxCents + deliveryFee - settledToday))}
                          </span>
                        )}
                      </dd>
                    </div>
                  </dl>
                  <ul className="mt-2 space-y-1">
                    {deposit.reasons.slice(0, 3).map((reason) => (
                      <li key={reason} className="flex gap-1.5 text-caption text-ardoise-600">
                        <span aria-hidden="true">◆</span>
                        {reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="mt-3 zone-block p-4 text-caption leading-relaxed text-ardoise-600">
              <p className="flex items-center gap-2 font-semibold text-ardoise-900">
                <IconLock size={14} /> Paiement sécurisé
              </p>
              <p className="mt-1">
                Carte bancaire via {env.payment.provider} · 3-D Secure · aucune donnée bancaire stockée par la Maison.
              </p>
              <p className="mt-2 font-semibold text-ardoise-900">Besoin d'aide ?</p>
              <a href={`tel:${env.brand.phone.replace(/\s/g, "")}`} className="tabular-nums underline underline-offset-2">
                {env.brand.phone}
              </a>{" "}
              — sur les horaires publiés du comptoir.
            </div>
          </div>
        </aside>
      </div>

      {/* Panneau de modification du créneau */}
      {showFulfilment && (
        <div className="fixed inset-0 z-[70] flex overscroll-contain" role="dialog" aria-modal="true" aria-label="Choisir le mode de réception">
          <div className="absolute inset-0 bg-ardoise-900/45" onClick={() => setShowFulfilment(false)} />
          <div
            ref={fulfilmentRef}
            tabIndex={-1}
            className="relative z-10 ml-auto h-full w-[min(94vw,30rem)] overflow-y-auto bg-lin-50 p-5 outline-none"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-h3">Mode de réception</h2>
              <button type="button" onClick={() => setShowFulfilment(false)} aria-label="Fermer" className="flex size-11 items-center justify-center rounded-full hover:bg-lin-200">
                ✕
              </button>
            </div>
            <div className="mt-4">
              <FulfilmentPanel onDone={() => setShowFulfilment(false)} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


/* Calendrier des créneaux : un jour à la fois, premier jour disponible
 * présélectionné. Évite le mur de boutons et reste lisible sur mobile. */
function SlotCalendar({
  slots,
  selectedId,
  onSelect,
}: {
  slots: Slot[];
  selectedId?: string;
  onSelect: (slot: Slot) => void;
}) {
  const days = React.useMemo(() => {
    const map = new Map<string, Slot[]>();
    slots.forEach((slot) => {
      const list = map.get(slot.date) ?? [];
      list.push(slot);
      map.set(slot.date, list);
    });
    return [...map.entries()].map(([date, list]) => ({ date, list }));
  }, [slots]);

  const firstAvailable = days.findIndex((day) => day.list.some((slot) => slot.status === "available" || slot.status === "almost-full"));
  const [dayIndex, setDayIndex] = React.useState(Math.max(0, firstAvailable));

  React.useEffect(() => {
    const index = days.findIndex((day) => day.list.some((slot) => slot.id === selectedId));
    if (index >= 0) setDayIndex(index);
  }, [selectedId, days]);

  const active = days[Math.min(dayIndex, Math.max(0, days.length - 1))];
  const availableCount = (list: Slot[]) => list.filter((slot) => slot.status === "available" || slot.status === "almost-full").length;

  return (
    <div className="mt-4 min-w-0 max-w-full zone-block p-4">
      <p className="text-small font-semibold tracking-[0.02em] text-ardoise-400">Choisir un jour</p>
      <div className="-mx-1 mt-2 flex min-w-0 gap-1.5 overflow-x-auto px-1 pb-2 [scrollbar-width:thin]" role="tablist" aria-label="Jours disponibles">
        {days.map((day, index) => {
          const count = availableCount(day.list);
          return (
            <button
              key={day.date}
              role="tab"
              aria-selected={index === dayIndex}
              onClick={() => setDayIndex(index)}
              disabled={count === 0}
              className={cn(
                "min-h-14 shrink-0 cursor-pointer rounded-control border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
                index === dayIndex
                  ? "border-ardoise-900 bg-ardoise-900 text-lin-50 shadow-[var(--shadow-lifted)]"
                  : "border-lin-400 bg-lin-50 text-ardoise-700 hover:border-ardoise-500 hover:bg-lin-100",
                count === 0 && "cursor-not-allowed border-transparent bg-lin-100/60 text-ardoise-400 hover:bg-lin-100/60",
              )}
            >
              <span className={cn("block whitespace-nowrap text-caption capitalize", index === dayIndex && "font-semibold")}>
                {new Date(day.date).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })}
              </span>
              <span className={cn("mt-1 block text-caption", index === dayIndex ? "text-laiton-300" : "text-ardoise-500")}>
                {count === 0 ? "Complet" : `${count} créneau${count > 1 ? "x" : ""}`}
              </span>
            </button>
          );
        })}
      </div>

      <p className="mt-5 text-small font-semibold tracking-[0.02em] text-ardoise-400">
        {active ? `Créneaux du ${new Date(active.date).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}` : "Aucun créneau"}
      </p>
      <div className="mt-2.5 grid min-w-0 grid-cols-2 gap-2 min-[420px]:grid-cols-3 sm:grid-cols-4 xl:grid-cols-5">
        {active?.list.map((slot) => {
          const disabled = slot.status === "full" || slot.status === "unavailable";
          const selected = slot.id === selectedId;
          return (
            <button
              key={slot.id}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              title={slot.reason}
              onClick={() => onSelect(slot)}
              className={cn(
                "min-h-13 min-w-0 cursor-pointer rounded-control border px-2.5 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
                selected && "border-ardoise-900 bg-ardoise-900 text-lin-50",
                !selected && !disabled && "border-lin-400 bg-white hover:border-ardoise-500 hover:bg-lin-50",
                disabled && "cursor-not-allowed border-transparent bg-lin-100/60 text-ardoise-400",
              )}
            >
              <span className="block truncate text-small font-semibold tabular-nums">{slot.shortLabel}</span>
              <span className={cn("block text-caption", selected ? "text-lin-200" : "text-ardoise-500")}>
                {slot.status === "almost-full"
                  ? `Plus que ${slot.remaining}`
                  : slot.status === "full"
                    ? "Complet"
                    : slot.status === "unavailable"
                      ? slot.reason ?? "Indisponible"
                      : "Disponible"}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-caption text-ardoise-500">
        Les créneaux grisés ne respectent pas le délai de préparation de votre panier le plus lent.
      </p>
    </div>
  );
}
