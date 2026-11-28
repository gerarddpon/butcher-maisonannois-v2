"use client";

import * as React from "react";
import Link from "next/link";
import { useServiceQuery } from "@/shared/lib/use-service";
import { contentService } from "@/services/content-service";
import { catalogueService } from "@/services/catalogue-service";
import type { Product } from "@/core/domain/catalog";
import type { Recipe } from "@/core/domain/orders";
import { formatDuration, formatEuros } from "@/core/utils/format";
import { Skeleton } from "@/shared/ui";

/* Recettes : chaque ingrédient renvoie vers la découpe correspondante du
 * catalogue, avec le poids conseillé pour le nombre de convives.
 *  Refonte : grille éditoriale (photo + texte, sans carte), fiche recette en
 *  deux colonnes avec ingrédients collants et étapes numérotées en filet. */
export function RecipesIndex() {
  const { data: recipes, loading } = useServiceQuery(() => contentService.getRecipes(), []);

  return (
    <div className="shell-wide py-10 lg:py-14">
      <header className="max-w-2xl">
        <p className="overline text-bordeaux-700">Atelier cuisine</p>
        <h1 className="mt-2 font-serif text-h1 leading-tight text-ardoise-900">Recettes de la Maison</h1>
        <p className="measure mt-3 text-lead leading-relaxed text-ardoise-600">
          Les recettes que nos bouchers cuisinent chez eux, écrites pour les découpes que nous vendons. Temps de
          préparation, cuisson et poids conseillé par convive.
        </p>
      </header>

      {loading && (
        <ul className="mt-10 grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <li key={index}>
              <Skeleton className="aspect-[3/2] w-full rounded-lg" />
            </li>
          ))}
        </ul>
      )}

      <ul className="mt-10 grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
        {(recipes ?? []).map((recipe: Recipe) => (
          <li key={recipe.id}>
            <Link
              href={`/recettes/${recipe.slug}`}
              className="group block h-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-bordeaux-700"
            >
              <div className="overflow-hidden rounded-lg bg-lin-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={recipe.image}
                  alt=""
                  className="aspect-[3/2] w-full object-cover transition-transform duration-[600ms] ease-[var(--ease-artisan)] group-hover:scale-[1.04]"
                />
              </div>
              <p className="mt-3.5 text-caption tabular-nums text-ardoise-400">
                {formatDuration(recipe.prepMinutes + recipe.cookMinutes)}
                <span className="px-1.5 text-ardoise-300" aria-hidden="true">·</span>
                {recipe.servings} convives
              </p>
              <h2 className="mt-1 text-h4 leading-snug text-ardoise-900 transition-colors group-hover:text-bordeaux-700">
                {recipe.title}
              </h2>
              <p className="mt-1 line-clamp-2 text-caption leading-relaxed text-ardoise-500">{recipe.subtitle}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RecipeDetail({ slug }: { slug: string }) {
  const { data: recipe } = useServiceQuery(() => contentService.getRecipe(slug), [slug]);
  const { data: catalogue } = useServiceQuery(() => catalogueService.getProducts(), []);

  if (!recipe) {
    return (
      <div className="shell-wide py-16">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="mt-4 h-64 w-full rounded-lg" />
      </div>
    );
  }

  const bySlug = new Map<string, Product>((catalogue?.items ?? []).map((product) => [product.slug, product]));

  return (
    <article className="shell-wide py-10 lg:py-14">
      <Link href="/recettes" className="link-action text-caption font-medium text-ardoise-600">
        <span aria-hidden="true">←</span> Toutes les recettes
      </Link>

      <header className="mt-5 max-w-3xl">
        <p className="text-caption tabular-nums text-ardoise-500">
          {formatDuration(recipe.prepMinutes)} de préparation
          <span className="px-1.5 text-ardoise-300" aria-hidden="true">·</span>
          {formatDuration(recipe.cookMinutes)} de cuisson
          <span className="px-1.5 text-ardoise-300" aria-hidden="true">·</span>
          {recipe.servings} convives
        </p>
        <h1 className="mt-2 font-serif text-h1 leading-[1.08] text-ardoise-900">{recipe.title}</h1>
        <p className="measure mt-3 text-lead leading-relaxed text-ardoise-600">{recipe.subtitle}</p>
      </header>

      <div className="mt-8 overflow-hidden rounded-xl bg-lin-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={recipe.image} alt={`${recipe.title} — plat dressé`} className="aspect-[16/9] w-full object-cover" />
      </div>

      <div className="mt-12 grid gap-12 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-16">
        {/* Ingrédients */}
        <section aria-labelledby="ingredients" className="lg:sticky lg:top-28">
          <h2 id="ingredients" className="text-h3 text-ardoise-900">
            Ingrédients
          </h2>
          <ul className="mt-4">
            {recipe.ingredients.map((ingredient) => {
              const product = ingredient.productSlug ? bySlug.get(ingredient.productSlug) : undefined;
              return (
                <li key={ingredient.label} className="border-t border-lin-200 py-3 last:border-b">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-small font-medium text-ardoise-900">{ingredient.label}</p>
                    <p className="shrink-0 text-caption tabular-nums text-ardoise-500">{ingredient.quantity}</p>
                  </div>
                  {product && (
                    <Link
                      href={`/boutique/${product.categorySlug}/${product.slug}`}
                      className="link-quiet mt-1 inline-block text-caption font-medium text-ardoise-600"
                    >
                      {product.shortName} — {formatEuros(product.pricePerKgCents)}/kg
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>

          {recipe.recommendedCutSlugs.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-1.5">
              {recipe.recommendedCutSlugs.map((slugName) => {
                const product = bySlug.get(slugName);
                if (!product) return null;
                return (
                  <Link
                    key={slugName}
                    href={`/boutique/${product.categorySlug}/${product.slug}`}
                    className="rounded-pill bg-lin-100 px-3 py-1.5 text-caption font-medium text-ardoise-700 transition-colors hover:bg-lin-200"
                  >
                    {product.shortName}
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Préparation */}
        <section aria-labelledby="etapes">
          <h2 id="etapes" className="text-h3 text-ardoise-900">
            Préparation
          </h2>
          <ol className="mt-5">
            {recipe.steps.map((step, index) => (
              <li key={step.slice(0, 20)} className="flex gap-5 border-t border-lin-200 py-5 first:border-t-0 first:pt-0">
                <span
                  className="w-7 shrink-0 pt-1 font-serif text-small tabular-nums text-laiton-600"
                  aria-hidden="true"
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <p className="measure text-body leading-relaxed text-ardoise-700">{step}</p>
              </li>
            ))}
          </ol>

          <figure className="mt-8 rounded-xl bg-ardoise-900 p-6">
            <figcaption className="text-caption font-semibold uppercase tracking-[0.16em] text-laiton-300">
              Le conseil du boucher
            </figcaption>
            <p className="measure mt-2 text-small leading-relaxed text-lin-100">
              Sortez la pièce 30 minutes avant cuisson : une viande à température ambiante perd moins de jus. Salez au
              dernier moment, poivrez après cuisson.
            </p>
          </figure>
        </section>
      </div>
    </article>
  );
}
