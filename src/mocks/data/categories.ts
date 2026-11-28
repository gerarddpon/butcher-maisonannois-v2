import type { Category } from "@/core/domain/catalog";
import { categoryFacets, defaultFilters } from "./facets";
import { mockProducts } from "./products";
import { extraProducts } from "./products-extra";

/* Le nombre de pièces d'un rayon est **compté**, jamais saisi : une constante
 * recopiée à la main finit toujours par mentir. */
const countOf = (slug: string) =>
  [...mockProducts, ...extraProducts].filter((product) => product.categorySlug === slug && product.available).length;

/* Visuel de rayon : PNG **détouré** (fond transparent, 669 × 373, ratio 16:9),
 * à ne pas confondre avec le packshot produit qui reste un JPEG sur fond clair.
 *
 * `RAYONS_ASSET_VERSION` n'est pas décoratif : les dix visuels ont été
 * remplacés **sous le même nom de fichier** (livraison du 7 novembre 2026). Un
 * CDN, un service worker ou un cache navigateur qui garde la réponse par URL
 * continuerait de servir l'ancienne image, et personne ne verrait la mise à
 * jour. Le jeton entre dans l'URL, donc dans la clé de cache, sans qu'aucun
 * fichier ni aucune référence ne change de nom. À incrémenter à chaque
 * remplacement d'asset.
 */
export const RAYONS_ASSET_VERSION = "2026-11";
const img = (name: string) => `/images/rayons/${name}.png?v=${RAYONS_ASSET_VERSION}`;

export const mockCategories: Category[] = [
  {
    id: "cat-boeuf",
    slug: "boeuf",
    name: "Bœuf & Génisse",
    tagline: "Races à viande, maturées sur os",
    editorialTitle: "Le bœuf, notre première passion depuis 1922",
    editorialText:
      "Nous sélectionnons des génisses de race à viande — Charolaise, Limousine, Blonde d'Aquitaine — chez trois éleveurs du Val-d'Oise et de Normandie. Chaque pièce finit dans notre cave à maturation entre 21 et 45 jours, sur os, à 1,5 °C. Le boucher la pare devant vous : c'est ce temps qui donne ce goût de noisette que l'on ne retrouve nulle part ailleurs.",
    image: img("cote-de-boeuf"),
    productCount: countOf("boeuf"),
    position: 1,
    enabled: true,
    seo: {
      title: "Bœuf maturé & génisse",
      description:
        "Côte de bœuf, entrecôte, filet : bœufs de race maturés sur os de 21 à 45 jours chez Maison Annois à Sannois. Retrait boutique ou livraison réfrigérée.",
    },
    subcategories: categoryFacets["boeuf"]?.subcategories,
    filters: categoryFacets["boeuf"]?.filters ?? defaultFilters,
  },
  {
    id: "cat-veau",
    slug: "veau",
    name: "Veau",
    tagline: "Veau fermier élevé sous la mère",
    editorialTitle: "Un veau rose, ferme, jamais pâle",
    editorialText:
      "Le veau que nous vendons est élevé sous la mère en Corrèze : chair rosée, texture ferme, goût délicat. Une noix ficelée main pour le rôti du dimanche, une escalope pour la milanaise, une épaule pour la blanquette. Comptez 180 à 200 g par personne pour un rôti sans os.",
    image: img("roti-veau"),
    productCount: countOf("veau"),
    position: 2,
    enabled: true,
    seo: {
      title: "Veau fermier",
      description: "Rôti de veau ficelé main, escalope, veau sous la mère de Corrèze. Découpe à la commande.",
    },
    subcategories: categoryFacets["veau"]?.subcategories,
    filters: categoryFacets["veau"]?.filters ?? defaultFilters,
  },
  {
    id: "cat-agneau",
    slug: "agneau",
    name: "Agneau",
    tagline: "Gigot, côtelette, mouflon, méchoui",
    editorialTitle: "L'agneau du dimanche et des grandes tablées",
    editorialText:
      "Agneau de Lait des Pyrénées ou agneau du Limousin selon la saison. Le gigot sur os reste notre meilleure vente : 300 à 350 g par personne si l'os reste en place. Pour les grandes occasions, l'agneau entier ou le quart d'agneau reviennent à l'honneur — comptez 72 heures de préparation.",
    image: img("gigot-agneau"),
    productCount: countOf("agneau"),
    position: 3,
    enabled: true,
    seo: {
      title: "Agneau : gigot, méchoui, agneau entier",
      description: "Gigot d'agneau sur os, agneau entier ou demi-agneau pour méchoui. Préparation 72 h. Retrait et livraison réfrigérée.",
    },
    subcategories: categoryFacets["agneau"]?.subcategories,
    filters: categoryFacets["agneau"]?.filters ?? defaultFilters,
  },
  {
    id: "cat-canard",
    slug: "canard",
    name: "Canard & Charcuterie",
    tagline: "Canard du Sud-Ouest, charcuterie maison",
    editorialTitle: "Le canard, du magret au confit",
    editorialText:
      "Le canard arrive entier du Sud-Ouest et se travaille ici : magrets levés à la main, cuisses mises en confit dans la graisse de la maison, gésiers confits, rillettes effilées au couteau. C'est la volaille grasse que l'on sert pour les repas qui comptent — et celle qui supporte le mieux la cuisson longue.",
    /* Décision #2 — le rapport §4.5 signalait deux visuels sans référence.
     * « Canard & Charcuterie » prend `confit-canard` : la pièce qui représente
     * le mieux le rayon (le confit est ce que la Maison en tire), plutôt que le
     * magret qui ouvrait une seconde fois la même volaille. */
    image: img("confit-canard"),
    productCount: countOf("canard"),
    position: 4,
    enabled: true,
    seo: {
      title: "Canard & charcuterie maison",
      description:
        "Magret du Sud-Ouest, confit de canard, gésiers, rillettes et pâté en croûte faits dans notre atelier. Prix au kilo TTC, retrait ou livraison réfrigérée.",
    },
    subcategories: categoryFacets["canard"]?.subcategories,
    filters: categoryFacets["canard"]?.filters ?? defaultFilters,
  },
  {
    id: "cat-volaille",
    slug: "volailles",
    name: "Volailles de notre abattoir",
    tagline: "Abattues sur place, mardi et vendredi",
    editorialTitle: "Nos volailles, notre ferme, notre abattoir",
    editorialText:
      "Nos poulets sont élevés 110 jours en plein air, à raison de 10 bêtes au mètre carré. Ils sont abattus chaque mardi et chaque vendredi matin dans l'abattoir de la Maison, à 40 mètres de l'atelier de découpe. La date d'abattage est imprimée sur chaque barquette : c'est notre garantie de fraîcheur, et ce qui rend le goût différent.",
    image: img("poulet-fermier"),
    productCount: countOf("volailles"),
    position: 5,
    enabled: true,
    seo: {
      title: "Volailles fermières abattues sur place",
      description: "Poulet fermier Label Rouge, suprêmes, abattus dans notre atelier du Val-d'Oise. Fraîcheur datée, retrait le lendemain.",
    },
    subcategories: categoryFacets["volailles"]?.subcategories,
    filters: categoryFacets["volailles"]?.filters ?? defaultFilters,
  },
  {
    id: "cat-preparations",
    slug: "preparations-maison",
    name: "Préparations Maison",
    tagline: "Prêtes à cuisiner, faites le matin",
    editorialTitle: "Les préparations du boucher",
    editorialText:
      "Ces préparations sont réalisées dans notre laboratoire, à partir des viandes du magasin : brochettes marinées, farces, paupiettes, cordons bleus. Aucun additif, aucun colorant. Un doute sur les allergènes ? Chaque fiche liste les ingrédients au détail (règlement INCO).",
    /* Décision #2 — « Préparations Maison » prend `merguez` : la préparation
     * emblématique du laboratoire.
     *
     * Le visuel `saucisse-toulouse.png` avait été LIBÉRÉ par cette substitution
     * (il ne servait qu'ici) et n'a jamais retrouvé de rayon : il a été supprimé,
     * pas résorbé. C'est le seul fichier de `public/images/rayons` dans ce cas —
     * vérifié en confrontant les dix fichiers à toutes les références du code.
     * (`magret.png`, lui, reste utilisé : c'est le visuel de la fiche produit
     * `magret-canard-sud-ouest`, pas un visuel de rayon.) */
    image: img("merguez"),
    productCount: countOf("preparations-maison"),
    position: 6,
    enabled: true,
    seo: {
      title: "Préparations maison",
      description: "Brochettes marinées, farces, paupiettes préparées le matin dans notre laboratoire.",
    },
    subcategories: categoryFacets["preparations-maison"]?.subcategories,
    filters: categoryFacets["preparations-maison"]?.filters ?? defaultFilters,
  },
  {
    id: "cat-mechoui",
    slug: "mechoui",
    name: "Méchoui & Réceptions",
    tagline: "Agneau entier, pièces festives",
    editorialTitle: "Le méchoui, une affaire de spécialiste",
    editorialText:
      "Un méchoui réussi commence 72 heures avant. Nous choisissons un agneau de 16 à 20 kg, nous le préparons (bride, assaisonnement) et nous pouvons fournir la broche, le charbon et le sel de mer. Pour les mariages, communions et Aïd, réservez tôt : nous limitons volontairement le nombre de pièces par week-end pour garantir la qualité.",
    image: img("cotelettes-agneau"),
    productCount: countOf("mechoui"),
    position: 7,
    enabled: true,
    seo: {
      title: "Méchoui : agneau entier, demi-agneau",
      description: "Agneau entier 16–20 kg, demi ou quart d'agneau pour méchoui. Préparation 72 h, conseils de cuisson, broche disponible.",
    },
    subcategories: categoryFacets["mechoui"]?.subcategories,
    filters: categoryFacets["mechoui"]?.filters ?? defaultFilters,
  },
  {
    id: "cat-colis",
    slug: "colis",
    name: "Colis & Coffrets",
    tagline: "Composés par nos bouchers, remisés",
    editorialTitle: "Le colis, l'idée simple pour la semaine",
    editorialText:
      "Un colis, c'est le panier que le boucher composerait pour vous : un équilibre entre grillade, rôti et pièces à mijoter, avec le sous-vide qui prolonge la conservation. Moins chère qu'au détail, plus pratique à ranger.",
    image: img("colis-boeuf"),
    productCount: countOf("colis"),
    position: 8,
    enabled: true,
    seo: {
      title: "Colis de viande & coffrets",
      description: "Colis Barbecue, Famille, Pot-au-feu. Composés par nos bouchers, de 8 à 20 % moins cher qu'au détail.",
    },
    subcategories: categoryFacets["colis"]?.subcategories,
    filters: categoryFacets["colis"]?.filters ?? defaultFilters,
  },
];
