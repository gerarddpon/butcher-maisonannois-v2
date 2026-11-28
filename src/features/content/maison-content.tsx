"use client";

import * as React from "react";
import Link from "next/link";
import { useServiceQuery } from "@/shared/lib/use-service";
import { contentService } from "@/services/content-service";
import type { HeritageMilestone } from "@/services/content-service";
import { fulfilmentService } from "@/services/fulfilment-service";
import type { Store } from "@/core/domain/fulfilment";
import { SectionHeader, Skeleton } from "@/shared/ui";
import { IconPhone } from "@/shared/ui/icons";

/* Page « Notre Maison » — récit, frise, atelier, équipe, boutiques.
 *  Refonte : la une devient une bande éditoriale (photo ronde + chiffres en
 *  ligne), la frise une ligne de temps horizontale, l'atelier une liste
 *  numérotée sans pastilles cerclées, l'équipe des fiches sans carte. */
export function MaisonContent() {
  const { data: milestones } = useServiceQuery(() => contentService.getHeritage(), []);
  const { data: stores } = useServiceQuery(() => fulfilmentService.getStores(), []);

  return (
    <div>
      {/* ── Une ─────────────────────────────────────────────────────── */}
      <section className="shell-wide pb-12 pt-10 lg:pb-16 lg:pt-14">
        <div className="grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16">
          <div>
            <p className="overline text-bordeaux-700">Sannois · Val-d'Oise · depuis 1922</p>
            <h1 className="mt-3 font-serif text-h1 leading-[1.06] text-ardoise-900">Le goût du temps juste</h1>
            <p className="measure mt-5 text-lead leading-relaxed text-ardoise-600">
              Quatre générations de bouchers, trois boutiques, un abattoir de volailles qui nous appartient. Nous
              achetons l'animal entier, nous le maturons sur os, nous le découpons pour vous, à la commande.
            </p>

            <dl className="mt-9 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-lin-200 pt-6 sm:grid-cols-4">
              {[
                ["1922", "Premier étal"],
                ["3", "Boutiques"],
                ["28 j", "Maturation bœuf"],
                ["100 %", "Volailles abattues sur place"],
              ].map(([value, label]) => (
                <div key={label}>
                  <dd className="font-serif text-[1.625rem] leading-none tabular-nums text-ardoise-900">{value}</dd>
                  <dt className="mt-1.5 text-caption leading-snug text-ardoise-500">{label}</dt>
                </div>
              ))}
            </dl>
          </div>

          <div className="overflow-hidden rounded-xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/hero-atelier.jpg"
              alt="Le comptoir en marbre de la boucherie Annois, à Sannois"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* ── Frise ───────────────────────────────────────────────────── */}
      <section className="bg-lin-100/70 py-12 lg:py-16">
        <div className="shell-wide">
          <SectionHeader
            overline="Frise"
            title="Cent ans, cinq dates"
            description="Les dates qui expliquent notre façon de travailler aujourd'hui."
          />
          <ol className="mt-9 grid gap-6 sm:grid-cols-2 lg:grid-cols-5 lg:gap-5">
            {(milestones ?? []).map((milestone: HeritageMilestone) => (
              <li key={milestone.year} className="border-t border-ardoise-900/15 pt-4">
                <p className="font-serif text-[1.375rem] leading-none tabular-nums text-bordeaux-700">{milestone.year}</p>
                <p className="mt-2 text-small font-semibold leading-snug text-ardoise-900">{milestone.title}</p>
                <p className="mt-1.5 text-caption leading-relaxed text-ardoise-600">{milestone.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Atelier + équipe ────────────────────────────────────────── */}
      <section className="shell-wide py-12 lg:py-16">
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
          <div>
            <SectionHeader overline="Atelier" title="Ce qui se passe avant votre assiette" />
            <ul className="mt-7 space-y-6">
              {[
                ["Achat d'animaux entiers", "Chez quatre éleveurs du Vexin et de Normandie, que nous connaissons depuis plus de vingt ans. Pas d'intermédiaire."],
                ["Maturation sur os", "Entre 21 et 45 jours à 2 °C et 78 % d'hygrométrie, dans nos caves. Le temps fait l'attendrissement et le goût."],
                ["Découpe à la commande", "Votre pièce est parée, ficelée et étiquetée le matin du retrait — jamais avant."],
                ["Pesée devant vous", "La pièce est pesée au gramme. Le prix définitif est calculé à ce moment-là, dans la limite de ±5 %."],
              ].map(([title, body], index) => (
                <li key={title} className="flex gap-4 border-t border-lin-200 pt-5 first:border-t-0 first:pt-0">
                  <span className="w-6 shrink-0 font-serif text-small tabular-nums text-laiton-600" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <p className="text-small font-semibold text-ardoise-900">{title}</p>
                    <p className="mt-1 text-small leading-relaxed text-ardoise-600">{body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <SectionHeader overline="Équipe" title="Les visages au comptoir" />
            <ul className="mt-7 grid gap-x-6 gap-y-7 sm:grid-cols-2">
              {[
                ["Hélène Annois", "Quatrième génération, gérante", "Choisit les carcasses et tient le comptoir le samedi."],
                ["Karim Belhadj", "Chef boucher, Sannois", "Découpe, maturation, formation des apprentis."],
                ["Sophie Marchand", "Charcutière, Franconville", "Terrines, saucisses, jambons : tout est fait le matin."],
                ["Thomas Renard", "Responsable Click & Collect", "Prépare, pèse et remet les commandes en ligne."],
              ].map(([name, role, bio]) => (
                <li key={name} className="border-t border-lin-200 pt-4">
                  <p className="text-h4 leading-snug text-ardoise-900">{name}</p>
                  <p className="mt-0.5 text-small font-semibold tracking-[0.02em] text-laiton-700">{role}</p>
                  <p className="mt-2 text-caption leading-relaxed text-ardoise-600">{bio}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ── Boutiques ───────────────────────────────────────────────── */}
      <section className="bg-lin-100/70 py-12 lg:py-16">
        <div className="shell-wide">
          <SectionHeader
            overline="Boutiques"
            title="Trois comptoirs, un seul atelier"
            action={
              <Link href="/boutiques" className="link-action text-small font-medium text-ardoise-900 focus-visible:underline">
                Horaires et adresses <span aria-hidden="true">→</span>
              </Link>
            }
          />
          <ul className="mt-8 grid gap-4 sm:grid-cols-3">
            {(stores ?? []).map((store: Store) => (
              <li key={store.id} className="rounded-lg bg-white/70 p-5">
                <p className="text-h4 leading-snug text-ardoise-900">{store.name}</p>
                <p className="mt-1.5 text-caption leading-relaxed text-ardoise-600">
                  {store.address.line1}
                  <br />
                  {store.address.postalCode} {store.address.city}
                </p>
                <a
                  href={`tel:${store.phone.replace(/\s/g, "")}`}
                  className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-caption font-semibold tabular-nums text-ardoise-900 hover:text-bordeaux-700"
                >
                  <IconPhone size={13} />
                  {store.phone}
                </a>
                <p className="mt-2 flex flex-wrap gap-1.5">
                  {store.specialties.slice(0, 3).map((specialty) => (
                    <span
                      key={specialty}
                      className="rounded-pill bg-lin-100 px-2.5 py-1 text-small font-medium tracking-[0.02em] text-ardoise-600"
                    >
                      {specialty}
                    </span>
                  ))}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {!milestones && <Skeleton className="mx-auto h-32 max-w-[1280px]" />}
    </div>
  );
}
