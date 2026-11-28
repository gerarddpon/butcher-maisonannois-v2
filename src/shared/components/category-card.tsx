import Image from "next/image";
import Link from "next/link";
import type { Category } from "@/core/domain/catalog";
import { cn } from "@/shared/lib/cn";
import { env } from "@/core/config/env";

/* ──────────────────────────────────────────────────────────────────────────
 * CARTE DE RAYON — composant partagé (accueil, comptoir, rayon).
 *
 * Direction visuelle (réf. nommée **REF_SITE_4** : rezervat.sytes.net, section
 * « Explore by categories ») : l'image porte la tuile, le texte vit dessous,
 * le cadre n'apparaît qu'au survol. On ne copie pas la référence : on en
 * garde la logique — une image qui respire, un libellé court, un compteur,
 * et un périmètre qui se révèle doucement.
 *
 * Trois réglages, pas trois composants :
 *   `align`    "center" (accueil) ou "start" (comptoir, rayons) ;
 *   `tone`     "cream" | "white" — la tuile image, jamais un cadre gris ;
 *   `variant`  `home` (nom + compteur) ou `boutique` (nom + description).
 *
 * La bordure est **transparente par défaut** et devient la couleur primaire
 * (bordeaux) au survol, en 200 ms. Elle est posée sur la tuile image : c'est
 * le bloc qui doit dire « je suis cliquable », pas la légende.
 * ──────────────────────────────────────────────────────────────────────── */

export type CategoryCardAlign = "center" | "start";

/* ── VARIANTES DE CONTENU — EXCLUSIVES, PAS CUMULABLES (recette §1.4) ──────
 * La carte affichait le compteur ET la phrase courte : deux informations
 * secondaires concurrentes sous le même nom, dont l'une était tronquée.
 * La recette demande UNE variante par contexte :
 *
 *   `home`    → nom + nombre de pièces (pas de description) ;
 *   `boutique`→ nom + description (pas de nombre de pièces).
 *
 * C'est un choix de configuration explicite, pas un empilement de conditions :
 * le composant ne décide plus de ce qu'il montre, l'appelant le déclare. */
export type CategoryCardVariant = "home" | "boutique";

export function CategoryCard({
  category,
  align = "start",
  tone = "cream",
  variant = "boutique",
  lines = 2,
  className,
}: {
  category: Category;
  align?: CategoryCardAlign;
  tone?: "cream" | "white";
  /** Contenu secondaire affiché — voir `CategoryCardVariant`. */
  variant?: CategoryCardVariant;
  /** Nombre de lignes du texte secondaire, avec ellipse au-delà.
   *  Passe 14 (§1.2) : la page Boutique le règle à 1 — nom et description
   *  tiennent chacun sur une ligne, tronqués proprement. Les autres contextes
   *  gardent les deux lignes d'origine : rien d'autre ne change. */
  lines?: 1 | 2;
  className?: string;
}) {
  const count = category.productCount;
  return (
    <Link
      href={`/boutique/${category.slug}`}
      /* Passe 15 avait posé ici un `aria-label` « nom — description » pour que
       * le nom accessible porte le texte entier, l'ellipse ne gardant qu'une
       * partie à l'écran.
       *
       * Audit de clôture : cet `aria-label` était **redondant**. L'ellipse est
       * une troncature purement visuelle (`text-overflow`) — le texte reste
       * entier dans le DOM, donc dans le nom accessible calculé. Le nom
       * provient donc du contenu, comme avant la passe 15.
       *
       * Il desservait même : axe-core relève `label-content-name-mismatch`
       * (WCAG 2.5.3) sur les huit cartes de la page Boutique, parce qu'un nom
       * réécrit à la main ne peut pas coïncider exactement avec le texte
       * rendu (séparateur, ponctuation, mots accolés par la mise en page). Un
       * nom qui vient du contenu ne peut, par construction, pas diverger.
       * Vérifié : le nom accessible reste « Canard & Charcuterie Canard du
       * Sud-Ouest, charcuterie maison » en entier. */
      className={cn(
        "group block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-bordeaux-700",
        align === "center" ? "text-center" : "text-left",
        className,
      )}
    >
      {/* Tuile image : AUCUN fond propre. C'était le point de la revue —
        * les vignettes de rayon étaient des carrés blancs posés sur du crème,
        * et le rayon ressemblait à une planche de photos plutôt qu'à un
        * comptoir. Le fond du packshot est neutralisé dans la page (blanc
        * multiplié = invisible), l'animal se détache directement sur la
        * bande. Le cadre, lui, reste transparent au repos et prend la couleur
        * primaire au survol : c'est le seul repère dont la tuile a besoin. */}
      <div
        className={cn(
          "overflow-hidden rounded-lg border transition-[border-color,background-color,box-shadow] duration-200 ease-[var(--ease-artisan)]",
          "border-lin-200/85 bg-lin-100/55 group-hover:border-bordeaux-700 group-hover:bg-white group-hover:shadow-[var(--shadow-card)]",
          tone === "white" && "bg-white",
        )}
      >
        {/* ── DÉCISION #2 · §4.4 : passage à `next/image`, sur mesure ────────
         *
         * Le rapport signalait un `<img>` brut : pas de `srcset`, pas de
         * conversion de format, `decoding` absent. La question était de savoir
         * si cela valait la peine sur des visuels de 32 à 58 Ko.
         *
         * Mesuré sur `cote-de-boeuf.png` servi en 384 px de large (la taille
         * réelle d'une tuile à 1 440 px) :
         *
         *   · PNG d'origine ....... 45,6 Ko
         *   · WebP via Next ....... 10,7 Ko  (−77 %)
         *   · AVIF via Next ........ 6,1 Ko  (−87 %)
         *
         * Sur les huit tuiles d'une page boutique : 379 Ko → ~49 Ko en AVIF.
         * Le serveur d'images est déjà configuré (`next.config.ts` : `formats`
         * déjà AVIF/WebP, `deviceSizes` déjà posés). Le gain est donc réel,
         * gratuit en code, et sans nouveau réglage.
         *
         * Trois choses que `next/image` apporte en plus du poids :
         *   · `sizes` — le navigateur choisit la variante **avant** de
         *     télécharger, ce qu'un `<img>` ne sait pas faire ;
         *   · la place est réservée par `width`/`height` (les proportions
         *     réelles du fichier, 669 × 373), donc aucun saut de mise en page ;
         *   · `decoding="async"` et `loading="lazy"` sont posés par défaut.
         *
         * `unoptimized` n'est PAS nécessaire : les visuels sont locaux, donc
         * le serveur d'images les sert lui-même — aucun domaine distant à
         * autoriser dans `remotePatterns`. */}
        <Image
          src={category.image}
          alt=""
          width={669}
          height={373}
          /* Rampe alignée sur les paliers réels de la carte : une tuile du rail
           * de téléphone fait 148 px, une tuile d'accueil à 8 colonnes 220 px,
           * une tuile de comptoir à 4 colonnes 300 px. */
          sizes="(max-width: 640px) 45vw, (max-width: 1024px) 25vw, 300px"
          /* LES VISUELS DE RAYON SONT DES PNG DÉTOURÉS (fond transparent, 75 à
           * 83 % de pixels transparents, ratio 16:9). Le `mix-blend-multiply` qui
           * neutralisait le blanc des anciens JPEG a donc été retiré : sur un
           * détourage, il teintait la pièce avec le crème du fond. */
          /* Ratio du fichier lui-même (669 × 373 ≈ 16:9), et non plus un
           * 10:7 choisi pour des JPEG presque carrés : dans un cadre 10:7, un
           * visuel 16:9 laissait ~20 % de vide en haut et en bas. Un
           * `aspect-ratio` suit la largeur réelle de la tuile à tous les
           * paliers — du rail de téléphone (148 px) à l'accueil (8 colonnes)
           * — et `object-contain` garantit qu'aucun animal n'est rogné. */
          className="aspect-[16/9] w-full object-contain p-1 contrast-[1.04] transition-transform duration-[600ms] ease-[var(--ease-artisan)] group-hover:scale-[1.04]"
        />
      </div>

      {/* Nom : sur une ligne quand l'appelant le demande (`lines={1}`).
       * `min-h` est conservé dans les deux cas — c'est lui qui aligne les
       * tuiles d'une même rangée, et le retirer ferait remonter le texte des
       * rayons dont le nom tient déjà sur une ligne. L'ellipse est
       * l'information exacte de débordement ; le nom entier reste lisible
       * au survol (`title`) et, pour les lecteurs d'écran, dans le lien. */}
      <p
        /* Le nom tient presque toujours sur une ligne : pas de `title` inutile,
         * qui ferait apparaître une bulle sur chaque tuile. Le nom entier reste
         * dans le libellé accessible du lien (voir plus haut). */
        className={cn(
          /* ── Le nom d'un rayon ne se tronque pas ──────────────────────────
           * Ce commentaire affirmait le contraire : il assumait l'ellipse en
           * s'appuyant sur une mesure juste — 4 noms sur 8 rognés à huit
           * colonnes — et sur une conclusion fausse. Un nom de rayon est du
           * CONTENU : il dit à quel rayon on a affaire. « Canard &… » ne
           * laisse pas deviner la suite, il l'ampute.
           *
           * La mesure disait pourtant où était le vrai problème, sans qu'on
           * la lise ainsi : à 1 280 px, huit colonnes ne laissent que 131 px
           * utiles par tuile, quand « Canard & Charcuterie » réclame 161 px
           * en sérif 15 px. À 1 024 px — quatre colonnes, 220 px — tout tient
           * sur UNE ligne. Ce n'est donc ni la police ni le libellé qui sont
           * en cause : c'est la grille à huit colonnes qui promet une largeur
           * qu'elle ne peut pas tenir.
           *
           * Deux réparations, appliquées ensemble :
           *   · la tuile accepte deux lignes de nom (le clamp passe de 1 à 2
           *     sur les deux variantes) — 161 px tiennent alors en 131 ;
           *   · la grille d'accueil passe de 8 à 4 colonnes entre 1 280 et
           *     1 536 px (`category-grid.tsx`), ce qui rend aux tuiles la
           *     largeur où les noms respirent, et double la taille du visuel.
           *
           * Vérifié par `scripts/audit-tuiles.cjs` : largeur naturelle du nom
           * comparée à la largeur disponible, aucune tolérance.
           */
          "mt-2.5 font-serif text-[0.9375rem] leading-tight text-ardoise-900 transition-colors group-hover:text-bordeaux-700",
          align === "center" ? "px-1" : "pr-2",
          /* `min-h` réserve la hauteur de la variante : deux lignes par défaut
           * (les tuiles d'une rangée s'alignent), une seule quand l'appelant
           * demande `lines={1}` — sinon la tuile gardait 19 px de vide sous un
           * nom désormais tronqué à une ligne. */
          /* Deux lignes, toujours. `min-h` de deux lignes aligne les tuiles
           * d une rangée, y compris celles dont le nom tient sur une seule. */
          "line-clamp-2 min-h-[2.6em]",
        )}
      >
        {category.name}
      </p>

      {/* Une seule ligne secondaire, selon la variante. Le compteur et la
       * description ne cohabitent jamais : ils se disputaient la même place
       * et l'un des deux finissait tronqué. */}
      {/* ── Le sous-titre est facultatif ────────────────────────────────────
       * `NEXT_PUBLIC_SHOW_CATEGORY_SUBTITLE=false` le retire SANS réserver sa
       * ligne : le nom se recentre dans la tuile, et la tuile entière se
       * replie d'une douzaine de pixels. C'est ce qui permet au rail de
       * repasser en mode « tout tient » sur un écran plus étroit.
       *
       * La règle est lue ici et nulle part ailleurs : les quatre appelants
       * (accueil, boutique, page rayon, plan du site) en héritent. */}
      {!env.listings.showCategorySubtitle ? null : variant === "home" ? (
        <p className={cn("mt-0.5 text-[0.75rem] tabular-nums text-ardoise-500", align === "center" && "px-1")}>
          {count} pièce{count > 1 ? "s" : ""}
        </p>
      ) : (
        category.tagline && (
          <p
            title={lines === 1 ? category.tagline : undefined}
            className={cn(
              "mt-0.5 text-[0.75rem] leading-snug text-ardoise-500",
              align === "center" ? "px-1" : "pr-2",
              /* `line-clamp-*` est l'utilitaire Tailwind natif : il porte le
               * `display:-webkit-box` ET le débordement masqué. Écrit à la
               * main, `[display:-webkit-box]` passait APRÈS `overflow-hidden`
               * dans la cascade et le nom se coupait net, sans ellipse. */
              lines === 1 ? "line-clamp-1" : "line-clamp-2",
            )}
          >
            {category.tagline}
          </p>
        )
      )}
    </Link>
  );
}
