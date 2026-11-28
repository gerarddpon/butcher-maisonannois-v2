"use client";

import * as React from "react";
import Link from "next/link";
import QRCode from "qrcode";
import type { Order } from "@/core/domain/orders";
import type { Store } from "@/core/domain/fulfilment";
import { formatEuros, formatWeight, formatLongDate, formatTime } from "@/core/utils/format";
import { Badge, Button } from "@/shared/ui";
import { env } from "@/core/config/env";
import { IconClock, IconPickup, IconScale } from "@/shared/ui/icons";
import { useSessionStore } from "@/features/session/session-store";

/* Confirmation : QR code, montants, timeline des prochaines étapes,
 * ajout au calendrier (.ics) généré côté client, contact. */

export function OrderConfirmation({ order, store }: { order: Order; store: Store }) {
  const [qr, setQr] = React.useState<string>("");
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    QRCode.toDataURL(order.qrPayload, { margin: 1, width: 320, color: { dark: "#121316", light: "#FBF9F5" } })
      .then(setQr)
      .catch(() => setQr(""));
  }, [order.qrPayload]);

  const paid = order.paidCents;
  const remaining = Math.max(0, order.estimatedTotalCents - paid);

  const downloadIcs = () => {
    const start = new Date(`${order.slotDate}T${order.slotStartTime}:00`);
    const end = new Date(start.getTime() + 30 * 60000);
    const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Maison Annois//Click and Collect//FR",
      "BEGIN:VEVENT",
      `UID:${order.reference}@maison-annois.fr`,
      `DTSTAMP:${stamp(new Date())}`,
      `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(end)}`,
      `SUMMARY:Retrait Maison Annois — ${order.reference}`,
      `LOCATION:${store.name}, ${store.address.line1}, ${store.address.postalCode} ${store.address.city}`,
      `DESCRIPTION:Présentez votre QR code au comptoir Click & Collect. Solde estimé à régler : ${formatEuros(remaining)}.`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `retrait-maison-annois-${order.reference}.ics`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const copyReference = async () => {
    try {
      await navigator.clipboard.writeText(order.reference);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="stamp">
        <p className="overline text-bordeaux-700">Commande confirmée</p>
        <h1 className="mt-2 font-serif text-h1 leading-tight text-ardoise-900">Merci, {order.customerName.split(" ")[0]}.</h1>
        <p className="measure-tight mt-2.5 text-body leading-relaxed text-ardoise-600">
          Votre commande <strong className="tabular-nums text-ardoise-900">{order.reference}</strong> est enregistrée.
          Vous recevrez un e-mail de confirmation, puis un SMS dès que votre pièce sera pesée.
        </p>
      </div>

      {/* ── La suite du parcours, pour un visiteur ────────────────────────
        * La commande est enregistrée, et rien ne dit comment la retrouver
        * demain. Le bloc n'apparaît qu'à un visiteur : à un membre, il
        * proposerait un compte qu'il a déjà. L'adresse est passée en clair
        * dans le lien — c'est celle de la commande qui vient d'être passée,
        * et elle n'est pas un secret : elle est affichée plus haut sur la
        * page. Le compte, lui, se crée dans l'espace client, avec un mot de
        * passe : la commande y sera rattachée par cette même adresse. */}
      <OrderFollowUp email={order.customerEmail} reference={order.reference} />

      <div className="mt-8 grid gap-5 md:grid-cols-[1fr_20rem]">
        <div className="space-y-5">
          {/* Créneau */}
          <section className="rounded-xl bg-white p-5 shadow-[var(--shadow-card)] sm:p-6" aria-labelledby="creneau-confirme">
            <p className="flex items-center gap-1.5 text-small font-semibold tracking-[0.02em] text-ardoise-400">
              <IconPickup size={13} /> {order.mode === "pickup" ? "Retrait" : "Livraison"}
            </p>
            <h2 id="creneau-confirme" className="mt-1.5 text-h3 leading-tight text-ardoise-900">
              {formatLongDate(order.slotDate)} · {formatTime(order.slotStartTime)}
            </h2>
            {order.mode === "pickup" ? (
              <>
                <p className="mt-1 text-small text-ardoise-600">
                  {store.name} — {store.address.line1}, {store.address.postalCode} {store.address.city}
                </p>
                <p className="mt-3 rounded-md bg-lin-100 p-3 text-caption leading-relaxed text-ardoise-600">
                  {store.pickupInstructions}
                </p>
                <p className="mt-2 text-caption text-ardoise-500">{store.parking}</p>
              </>
            ) : (
              <p className="mt-1 text-small text-ardoise-600">
                Colis réfrigéré Chronofresh · vous recevrez le numéro de suivi par SMS. Température garantie 0–4 °C
                pendant 48 h.
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={downloadIcs}>
                Ajouter à mon agenda
              </Button>
              <Button variant="ghost" size="sm" onClick={copyReference}>
                {copied ? "Référence copiée ✓" : "Copier la référence"}
              </Button>
            </div>
          </section>

          {/* Montants */}
          <section className="bg-lin-50 border border-lin-200 rounded-lg p-5 sm:p-6" aria-labelledby="montants-confirme">
            <p className="flex items-center gap-1.5 text-small font-semibold tracking-[0.02em] text-ardoise-400">
              <IconScale size={13} /> Règlement
            </p>
            <h2 id="montants-confirme" className="mt-1.5 text-h3 leading-tight text-ardoise-900">
              Ce que vous avez réglé
            </h2>
            <dl className="mt-3 space-y-2 text-small">
              <div className="flex justify-between">
                <dt className="text-ardoise-500">Payé aujourd'hui en ligne</dt>
                <dd className="font-semibold tabular-nums text-ardoise-900">{formatEuros(paid)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ardoise-500">Solde estimé {order.mode === "pickup" ? "au retrait" : "après pesée"}</dt>
                <dd className="tabular-nums text-ardoise-900">{formatEuros(remaining)}</dd>
              </div>
              <div className="flex justify-between border-t border-lin-200 pt-2">
                <dt className="text-ardoise-500">Total estimé</dt>
                <dd className="text-h4 tabular-nums text-bordeaux-700">environ {formatEuros(order.estimatedTotalCents)}</dd>
              </div>
            </dl>
            <p className="mt-3 rounded-md bg-white/70 p-3 text-caption leading-relaxed text-ardoise-600">
              Le prix final sera calculé sur le poids réel de votre pièce, dans la limite de +5 % du montant estimé. S'il
              est inférieur, la différence vous est remboursée automatiquement.
            </p>
          </section>

          {/* Prochaines étapes */}
          <section className="rounded-xl bg-white p-5 shadow-[var(--shadow-card)] sm:p-6" aria-labelledby="etapes-confirme">
            <p className="flex items-center gap-1.5 text-small font-semibold tracking-[0.02em] text-ardoise-400">
              <IconClock size={13} /> Suivi
            </p>
            <h2 id="etapes-confirme" className="mt-1.5 text-h3 leading-tight text-ardoise-900">
              Ce qui se passe maintenant
            </h2>
            <ol className="mt-3 space-y-3">
              {[
                { title: "Nous préparons votre commande", text: "Elle entre dans la liste de découpe de l'atelier, la veille de votre créneau.", done: true },
                { title: "Pesée au gramme", text: "Vous recevez un SMS et un e-mail avec le poids réel et le montant final.", done: false },
                { title: order.mode === "pickup" ? "Prête au retrait" : "Expédition Chronofresh", text: order.mode === "pickup" ? "Présentez votre QR code au comptoir : 30 secondes." : "Un numéro de suivi vous est envoyé dès la remise au transporteur.", done: false },
                { title: "Votre avis nous intéresse", text: "Un e-mail vous est envoyé le lendemain pour noter votre expérience.", done: false },
              ].map((item, index) => (
                <li key={item.title} className="flex gap-3">
                  <span
                    className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-caption font-bold ${item.done ? "bg-sauge-600 text-white" : "border border-lin-400 text-ardoise-500"}`}
                    aria-hidden="true"
                  >
                    {item.done ? "✓" : index + 1}
                  </span>
                  <span>
                    <span className="block text-small font-semibold text-ardoise-900">{item.title}</span>
                    <span className="mt-0.5 block text-caption text-ardoise-500">{item.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        {/* QR + récap */}
        <aside className="space-y-5">
          <section className="rounded-xl bg-white p-5 text-center shadow-[var(--shadow-card)] sm:p-6" aria-labelledby="qr-titre">
            <h2 id="qr-titre" className="text-h4 text-ardoise-900">Votre QR code de retrait</h2>
            <div className="mx-auto mt-3 flex size-48 items-center justify-center rounded-xs border border-lin-200 bg-lin-50 p-2">
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt={`QR code de retrait de la commande ${order.reference}`} width={192} height={192} />
              ) : (
                <span className="skeleton size-full" />
              )}
            </div>
            <p className="mt-3 text-caption text-ardoise-500">
              Référence <strong className="tabular-nums text-ardoise-900">{order.reference}</strong>
              <br />
              Jeton de sécurité <strong className="tabular-nums text-ardoise-900">{order.securityToken}</strong>
            </p>
            <p className="mt-2 text-caption text-ardoise-400">
              Ce code contient uniquement votre référence : aucune donnée personnelle n'y figure.
            </p>
          </section>

          <section className="zone-block p-5 sm:p-6" aria-labelledby="recap-titre">
            <h2 id="recap-titre" className="text-h4 text-ardoise-900">Détail</h2>
            <ul className="mt-3 divide-y divide-lin-200">
              {order.lines.map((line) => (
                <li key={line.id} className="py-2.5">
                  <div className="flex justify-between gap-2">
                    <p className="text-caption font-semibold text-ardoise-900">{line.name}</p>
                    <p className="shrink-0 text-caption font-semibold tabular-nums text-ardoise-900">
                      {formatEuros(line.estimatedTotalCents)}
                    </p>
                  </div>
                  <p className="mt-0.5 text-caption tnum text-ardoise-500">
                    {line.estimatedGrams ? `environ ${formatWeight(line.estimatedGrams * line.quantity)} · ` : ""}
                    {formatEuros(line.pricePerKgCents)}/kg
                  </p>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2 border-t border-lin-200 pt-3">
              <Badge tone="success">Confirmée</Badge>
              <Badge tone="outline">{order.mode === "pickup" ? "Retrait boutique" : "Livraison réfrigérée"}</Badge>
            </div>
          </section>

          <section className="rounded-xl bg-ardoise-900 p-5 text-caption text-lin-100">
            <p className="text-h4 text-lin-50">Une question sur cette commande ?</p>
            <a
              href={`tel:${env.brand.phone.replace(/\s/g, "")}`}
              className="mt-2 inline-flex min-h-11 items-center gap-2 text-small font-semibold tabular-nums text-laiton-300 hover:text-laiton-200"
            >
              {env.brand.phone}
            </a>
            <p className="mt-1 text-lin-100/70">Munissez-vous de votre référence.</p>
            {/* Le lien portait vers la liste des commandes ; il porte
              * maintenant sur *cette* commande, sur le suivi public qui ne
              * demande pas de compte (la référence est passée en chemin, elle
              * est déjà affichée en clair sur la page). */}
            <Link
              href={`/track/${order.reference}`}
              className="link-action mt-3 inline-flex min-h-11 items-center text-small font-medium text-lin-50"
            >
              Suivre ma commande <span aria-hidden="true">→</span>
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * SUITE DU PARCOURS
 *
 * Séparé du corps de la page pour une raison simple : il dépend de l'état de
 * session, qui n'est connu qu'au navigateur, alors que la page de confirmation
 * est rendue côté serveur. Le bloc est donc client, minuscule, et ne rend rien
 * tant que l'état n'est pas connu — jamais de « créez un compte » clignotant
 * devant quelqu'un qui est déjà connecté.
 * ──────────────────────────────────────────────────────────────────────── */
function OrderFollowUp({ email, reference }: { email: string; reference: string }) {
  const { status } = useSessionStore();
  if (status !== "guest") return null;

  return (
    <section className="mt-6 rounded-xl border border-lin-300 bg-lin-50 p-5">
      <h2 className="text-h4 text-ardoise-900">Garder cette commande sous la main</h2>
      <p className="measure mt-1.5 text-small leading-relaxed text-ardoise-600">
        Sans compte, gardez la référence <strong className="tabular-nums text-ardoise-900">{reference}</strong> : elle suffit à
        suivre la commande et à retrouver le laissez-passer de retrait. Avec un compte créé à l'adresse{" "}
        <strong className="text-ardoise-900">{email}</strong>, cette commande, ses factures et son QR code vous suivent sur
        n'importe quel appareil.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <Link
          href={`/account/register?email=${encodeURIComponent(email)}`}
          className="inline-flex min-h-11 items-center rounded-md bg-ardoise-900 px-4 text-small font-semibold text-lin-50 transition-colors hover:bg-ardoise-800"
        >
          Créer mon compte
        </Link>
        <Link href={`/track/${reference}`} className="link-action inline-flex min-h-11 items-center text-small font-medium text-bordeaux-700">
          Suivre sans compte <span aria-hidden="true">→</span>
        </Link>
      </div>
    </section>
  );
}
