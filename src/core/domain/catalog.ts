/**
 * Domaine « Catalogue » — aucune donnée ici, uniquement des contrats.
 * Toute valeur affichée provient d'un service (mock ou API réelle).
 */

export type ID = string;

/** Mode de vente : au kilo, à la pièce, ou en colis composé. */
export type SaleMode = "weight" | "piece" | "bundle";

/** Classe d'acompte portée par la fiche produit (moteur R1). */
export type DepositClass = "standard" | "sur-mesure" | "exception";

/** Méthodes de cuisson normalisées (badges + filtres). */
export type CookingMethod =
  | "grill"
  | "roast"
  | "braise"
  | "stew"
  | "pan"
  | "poach"
  | "raw";

/** Type de découpe fonctionnelle (filtre « à griller / à mijoter »…). */
export type CutFamily =
  | "a-griller"
  | "a-rotir"
  | "a-mijoter"
  | "a-braiser"
  | "a-pocher"
  | "a-cuire-entier";

export type CertificationKey =
  | "label-rouge"
  | "aop-igp"
  | "bio-ab"
  | "bleu-blanc-coeur"
  | "vbf"
  | "halal"
  | "igp-volaille";

export type Label = {
  key: CertificationKey;
  /** Libellé affiché — configurable par le back-office. */
  shortLabel: string;
  fullLabel: string;
  /** Justification légale ou technique, affichée dans la fiche produit. */
  description: string;
  /** Couleur de badge (token de design system, pas un hex libre). */
  tone: "brass" | "success" | "slate" | "bordeaux" | "info";
};

export type Media = {
  id: string;
  /** URL relative ou absolue fournie par le service média. */
  src: string;
  alt: string;
  kind:
    | "packshot"
    | "illustration"
    | "board"
    | "cooked"
    | "marbling"
    | "video"
    | "editorial";
  width?: number;
  height?: number;
};

/** Repère d'échelle d'une pièce : ce que la photo ne peut pas dire.
 *  Fourni par le rayon (mesure au billot), jamais calculé côté interface. */
export type PieceScale = {
  /** Longueur de la pièce de référence, en centimètres. */
  lengthCm: number;
  /** Épaisseur de découpe recommandée, en centimètres (pièces sciées). */
  thicknessCm?: number;
  /** Poids de la pièce de référence, en grammes. */
  referenceGrams?: number;
};

export type Origin = {
  country: string;
  region?: string;
  /** Éleveur / atelier nommé quand la traçabilité le permet. */
  producer?: string;
  /** Détail légal : né / élevé / abattu / découpé en … */
  legalMentions: { step: string; place: string }[];
};

export type Maturation = {
  days: number;
  method: "sur-os" | "sous-vide" | "cave-a-sel" | "sec";
  note?: string;
};

export type Persillage = {
  /** Échelle BMS 1–12 (bœuf uniquement). */
  bms: number;
  note?: string;
};

/** Règle de portion : la brique de base du Smart Weight Selector. */
export type PortionRule = {
  /** Grammage conseillé par personne, appétit normal. */
  gramsPerPerson: number;
  /** Bornes de commande, en grammes. */
  minGrams: number;
  maxGrams: number;
  /** Pas du curseur et du champ numérique (50, 100…). */
  step: number;
  /** Points d'accroche du curseur. */
  snapPoints: number[];
  /** Nombre de convives couverts par défaut (pré-remplissage). */
  defaultGuests: number;
  /** Valeur par défaut hors mode convives. */
  defaultGrams: number;
  /** Libellé de la référence de portion, ex. « 1 côte de 1,2 kg ≈ 2–3 pers. ». */
  portionHint?: string;
  /** Au-delà, on déclenche le message « grosse pièce » (+24 h, acompte). */
  heavyGrams: number;
};

export type ProductVariant = {
  id: ID;
  /** Format proposé : 300 g, 500 g, 1 kg, ¼ d'agneau… */
  label: string;
  grams?: number;
  priceCents?: number;
  pricePerKgCents?: number;
  /** Le format peut-il être épuisé indépendamment du produit ? */
  available: boolean;
};

export type PreparationOption = {
  id: string;
  label: string;
  help?: string;
  /** Choix unique ou multiple. */
  type: "single" | "multi" | "text";
  values?: { id: string; label: string; help?: string; surchargeCents?: number }[];
  defaultValue?: string;
  /** Impact sur le délai de préparation (heures ajoutées). */
  extraLeadHours?: number;
  /** Impact sur la classe d'acompte. */
  depositClassImpact?: DepositClass;
  maxLength?: number;
};

export type CookingGuide = {
  method: CookingMethod;
  label: string;
  durationLabel: string;
  restingLabel?: string;
  coreTemperatures?: { doneness: string; celsius: number }[];
};

export type Allergen = {
  key: string;
  label: string;
  /** « contient » ou « traces éventuelles ». */
  presence: "contains" | "traces";
};

export type Product = {
  id: ID;
  slug: string;
  name: string;
  /** Nom court pour les listes et le panier. */
  shortName: string;
  categoryId: ID;
  categorySlug: string;
  saleMode: SaleMode;
  /** Prix au kilo en centimes — source de vérité tarifaire. */
  pricePerKgCents: number;
  /** Prix à la pièce si saleMode = piece. */
  unitPriceCents?: number;
  /** Prix « à partir de » calculé pour les produits à variantes. */
  fromPriceCents?: number;
  /** Mention légale du prix pour les produits à variantes. */
  priceFromLabel?: string;
  variants: ProductVariant[];
  badges: string[];
  summary: string;
  description: string;
  /** Une ligne de faits clés : « Charolaise · France · Maturé 28 j ». */
  keyFacts: string[];
  media: Media[];
  origin: Origin;
  breed?: string;
  maturation?: Maturation;
  persillage?: Persillage;
  labels: Label[];
  portion: PortionRule;
  /** Sous-rayon d'appartenance (doit exister dans `Category.subcategories`). */
  subcategorySlug?: string;
  /** Attributs propres au rayon : { convives: 8, tranchage: "fin" }. */
  attributes?: Record<string, ProductAttributeValue>;
  /** Pièce embossée, farcie, ficelée ou cuite dans notre atelier — critère
   *  transversal, donc un drapeau et non un attribut de rayon. Renseigné par
   *  le back-office ; jamais déduit du libellé. */
  madeInHouse?: boolean;
  /** Grille nutritionnelle pour 100 g — support des facettes chiffrées. */
  nutrition?: NutritionFact;
  /** Repère d'échelle affiché sur la galerie (facultatif : toutes les
   *  pièces ne se mesurent pas — une merguez n'a pas de longueur utile). */
  scale?: PieceScale;
  preparationOptions: PreparationOption[];
  cookingGuides: CookingGuide[];
  storage: { fridge: string; freezer: string; afterOpening?: string };
  allergens: Allergen[];
  ingredients?: string[];
  butcherTip?: { quote: string; author: string; role: string; portrait?: string };
  ratings: { average: number; count: number };
  seasonality?: string[];
  depositClass: DepositClass;
  /** Délai de préparation minimum en heures (0 = sur stock). */
  leadTimeHours: number;
  /** Points d'entrée pédagogiques (BMS, maturation, persillage…). */
  glossaryKeys?: string[];
  crossSellSlugs: string[];
  bundle?: {
    servings: number;
    estimatedGrams: number;
    savingPercent: number;
    contents: { label: string; grams: number }[];
    tiers?: { minItems: number; discountPercent: number }[];
  };
  available: boolean;
  popularity: number;
  isNew: boolean;
  isBestSeller: boolean;
};

export type Category = {
  id: ID;
  slug: string;
  name: string;
  tagline: string;
  editorialTitle: string;
  editorialText: string;
  image: string;
  productCount: number;
  position: number;
  /** Permet d'activer/désactiver un rayon sans toucher au code. */
  enabled: boolean;
  /** Méta SEO. */
  seo: { title: string; description: string };
  /** Sous-rayons : ce que le comptoir nomme spontanément. */
  subcategories?: Subcategory[];
  /** Facettes propres au rayon, dans l'ordre d'affichage. */
  filters?: FacetDeclaration[];
};

/* ──────────────────────────────────────────────────────────────────────────
 * FACETTES
 * Un rayon ne se filtre pas comme un autre : on ne cherche pas un « degré de
 * maturation » dans la charcuterie, ni une « variété de piment » dans le bœuf.
 * La fabrique de facettes est donc **déclarative** : chaque rayon décrit ses
 * facettes dans ses données (`Category.filters`), et le service les calcule.
 * L'interface, elle, ne connaît qu'un type de facette et sait toutes les
 * rendre — aucun `if (categorie === "boeuf")` n'existe côté composant.
 * ────────────────────────────────────────────────────────────────────────── */

/** D'où vient la valeur filtrée. Chaque source est une propriété réelle du
 *  produit : aucune facette ne peut inventer une valeur que la fiche ne porte
 *  pas (c'est ce qui casse le plus souvent quand on ajoute des filtres). */
export type FacetSource =
  | { kind: "property"; path: keyof Product }
  | { kind: "array"; path: keyof Product }
  | { kind: "labels" }
  | { kind: "badges" }
  | { kind: "madeInHouse" }
  | { kind: "attributes"; group?: string }
  | { kind: "nutrition"; metric: NutritionMetric }
  | { kind: "cookingMethods" }
  | { kind: "cutFamilies" }
  | { kind: "subcategory" }
  | { kind: "category" }
  | { kind: "range"; path: keyof Product };

/** Mesures chiffrées filtrables (grille nutritionnelle pour 100 g). */
export type NutritionMetric =
  | "proteines"
  | "lipides"
  | "sel"
  | "energie"
  | "omega3";

export type NutritionFact = {
  /** Grammes pour 100 g de produit cru. */
  proteines: number;
  lipides: number;
  /** Grammes de sel pour 100 g. */
  sel: number;
  /** Kilocalories pour 100 g. */
  energie: number;
  /** Milligrammes d'oméga-3 pour 100 g (démarche Bleu-Blanc-Cœur). */
  omega3?: number;
};

/** Attribut libre d'un rayon : nombre de convives, tranchage, piment…
 *  Le produit en porte la valeur exacte, déclarée dans le rayon. */
export type ProductAttributeValue = string | number | boolean;

export type FilterFacet = {
  key: string;
  label: string;
  type: "chips" | "range" | "toggle" | "slider";
  values?: {
    value: string;
    label: string;
    /** Nombre de pièces du périmètre qui portent cette valeur. */
    count: number;
    /** Nombre de pièces qu'on obtiendrait en cochant cette valeur **avec les
     *  filtres déjà posés**. Absent = égal à `count` (aucun filtre actif). */
    liveCount?: number;
  }[];
  unit?: string;
  helpText?: string;
  /** Une seule valeur possible (boutons radio déguisés en puces). */
  exclusive?: boolean;
  /** Nombre de valeurs affichées avant le dépliant « tout voir ». */
  collapsedValues?: number;
};

/** Déclaration d'une facette par un rayon — la donnée, pas l'interface. */
export type FacetDeclaration = {
  key: string;
  label: string;
  type: FilterFacet["type"];
  source: FacetSource;
  /** Libellés lisibles par valeur, quand la valeur brute est un code. */
  valueLabels?: Record<string, string>;
  /** Ordre imposé des valeurs (ex. poids croissant, degrés de cuisson). */
  valueOrder?: string[];
  helpText?: string;
  unit?: string;
  /** Le nom de l'attribut quand `source.kind === "attributes"`. */
  attribute?: string;
  exclusive?: boolean;
  collapsedValues?: number;
  /** Pour les facettes numériques : bornes affichées. */
  numericBounds?: { min: number; max: number; step: number };
};

export type Subcategory = {
  slug: string;
  name: string;
  /** Deux mots qui disent ce qu'on y trouve. */
  tagline: string;
  /** Rang dans le rayon. */
  position: number;
};

export type CatalogueQuery = {
  categorySlug?: string;
  /** Sous-rayon (filtre principal de la navigation). */
  subcategorySlug?: string;
  search?: string;
  /** Critères libres : clé de facette → valeurs retenues.
   *  Une même clé portant plusieurs valeurs est un « OU » ; deux clés
   *  différentes sont un « ET » — c'est la convention du commerce. */
  facets?: Record<string, string[]>;
  /** Bornes numériques (prix au kilo, convives…), en unités de la facette. */
  ranges?: Record<string, { min?: number; max?: number }>;
  cutFamilies?: string[];
  cookingMethods?: string[];
  origins?: string[];
  maturationDays?: number[];
  labels?: string[];
  guests?: number;
  maxPricePerKgCents?: number;
  availableForSlot?: string;
  homemadeOnly?: boolean;
  sort?: "recommended" | "price-asc" | "price-desc" | "new" | "best-sellers";
  page?: number;
  pageSize?: number;
};

export type CatalogueResult = {
  /** Facettes qui n'offrent aucun choix dans le périmètre : à afficher comme
   *  constat, pas comme filtre. */
  constantFacets?: FilterFacet[];
  items: Product[];
  total: number;
  facets: FilterFacet[];
  page: number;
  pageSize: number;
};

/** Terme du glossaire boucher, affiché au survol dans les fiches produit. */
export type GlossaryEntry = {
  key: string;
  term: string;
  short: string;
  definition: string;
  example: string;
};
