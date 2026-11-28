import type { FacetDeclaration, Subcategory } from "@/core/domain/catalog";

/**
 * FACETTES PAR RAYON — déclaratives, vivantes en données.
 *
 * Chaque rayon déclare ici ses sous-rayons et ses facettes. Le service
 * calcule les compteurs à partir des fiches : impossible d'afficher une
 * facette que le rayon ne porte pas, impossible non plus d'oublier un
 * compteur.
 *
 * Deux règles de conception :
 *   1. **Spécificité** — on ne propose que les critères qu'un client de ce
 *      rayon utiliserait vraiment. Un « degré de maturation » dans les
 *      volailles n'a aucun sens ; une « variété de piment » dans le bœuf non
 *      plus. C'est la différence entre un filtre et un formulaire.
 *   2. **Ordre** — le plus discriminant d'abord (la découpe, l'espèce), le
 *      plus accessoire en dernier (les labels, le prix). Les bornes
 *      chiffrées ferment la marche : on ne filtre pas par prix avant d'avoir
 *      vu ce qu'il y a.
 */

export type CategoryFacetConfig = {
  subcategories: Subcategory[];
  filters: FacetDeclaration[];
};

/* Libellés de commodité ---------------------------------------------------- */

const convives: FacetDeclaration = {
  key: "guests",
  label: "Nombre de convives",
  type: "slider",
  source: { kind: "range", path: "portion" },
  unit: "pers.",
  numericBounds: { min: 1, max: 35, step: 1 },
  helpText: "Ne garde que les pièces dont la portion couvre ce nombre de convives.",
};

const prixKilo: FacetDeclaration = {
  key: "pricePerKg",
  label: "Prix au kilo",
  type: "range",
  source: { kind: "range", path: "pricePerKgCents" },
  unit: "€/kg",
  numericBounds: { min: 5, max: 200, step: 5 },
};

const labels: FacetDeclaration = {
  key: "labels",
  label: "Labels & certifications",
  type: "chips",
  source: { kind: "labels" },
  // Un rayon peut porter 8 signalétiques : au-delà de six, la liste se replie
  // derrière « N valeurs de plus » plutôt que d'allonger la colonne.
  collapsedValues: 6,
};

const origine: FacetDeclaration = {
  key: "origins",
  label: "Origine",
  type: "chips",
  source: { kind: "property", path: "origin" },
  // Neuf régions sur le catalogue entier : au-delà de six, la liste se replie.
  collapsedValues: 6,
};

const decoupe: FacetDeclaration = {
  key: "cutFamilies",
  label: "Type de découpe",
  type: "chips",
  source: { kind: "cutFamilies" },
  valueLabels: {
    "a-griller": "À griller",
    "a-rotir": "À rôtir",
    "a-mijoter": "À mijoter",
    "a-braiser": "À braiser",
    "a-pocher": "À pocher",
    "a-cuire-entier": "À cuire entier",
  },
  valueOrder: ["a-griller", "a-rotir", "a-mijoter", "a-braiser", "a-pocher", "a-cuire-entier"],
};

const homemade: FacetDeclaration = {
  key: "homemadeOnly",
  label: "Préparation",
  type: "toggle",
  source: { kind: "madeInHouse" },
  valueLabels: { oui: "Préparé dans notre atelier" },
  helpText: "Les pièces embossées, farcies ou cuites par le boucher, le matin même.",
};

/* Configurations ----------------------------------------------------------- */

export const categoryFacets: Record<string, CategoryFacetConfig> = {
  boeuf: {
    subcategories: [
      { slug: "grillades", name: "Grillades", tagline: "Côtes, entrecôtes, pavés", position: 1 },
      { slug: "rotis", name: "Rôtis & filets", tagline: "À cuire au four", position: 2 },
      { slug: "mijotes", name: "Mijotés & braisés", tagline: "Paleron, joue, gîte", position: 3 },
      { slug: "maturation", name: "Pièces maturées", tagline: "21 à 45 jours de cave", position: 4 },
      { slug: "abats", name: "Abats & bas morceaux", tagline: "Foie, queue, onglet", position: 5 },
    ],
    filters: [
      {
        key: "race",
        label: "Race",
        type: "chips",
        source: { kind: "attributes", group: "race" },
        valueOrder: ["Charolaise", "Limousine", "Blonde d'Aquitaine", "Normande", "Wagyu", "Angus"],
        helpText: "La race décide du grain de la viande autant que la cuisson.",
      },
      decoupe,
      {
        key: "maturation",
        label: "Maturation",
        type: "chips",
        source: { kind: "attributes", group: "maturation" },
        valueLabels: {
          "0-14": "Moins de 14 jours",
          "21": "21 jours",
          "28": "28 jours",
          "35": "35 jours",
          "45+": "45 jours et plus",
        },
        valueOrder: ["0-14", "21", "28", "35", "45+"],
      },
      {
        key: "persillage",
        label: "Persillé (échelle BMS)",
        type: "chips",
        source: { kind: "attributes", group: "persillage" },
        valueLabels: { "2-4": "Fin (2–4)", "5-7": "Moyen (5–7)", "8-12": "Marbré (8–12)" },
        valueOrder: ["2-4", "5-7", "8-12"],
        helpText: "Plus le persillé est élevé, plus la pièce est moelleuse et riche.",
      },
      {
        key: "os",
        label: "Présentation",
        type: "chips",
        source: { kind: "attributes", group: "os" },
        valueLabels: { avec: "Sur os", sans: "Désossée" },
        valueOrder: ["avec", "sans"],
      },
      {
        key: "cuisson",
        label: "Cuisson conseillée",
        type: "chips",
        source: { kind: "cookingMethods" },
        valueLabels: {
          grill: "Grillade",
          roast: "Rôti",
          braise: "Braisé",
          stew: "Mijoté",
          pan: "À la poêle",
          poach: "Poché",
          raw: "Cru",
        },
      },
      labels,
      origine,
      prixKilo,
      convives,
    ],
  },

  veau: {
    subcategories: [
      { slug: "rotis", name: "Rôtis & noix", tagline: "Ficelés main", position: 1 },
      { slug: "escalopes", name: "Escalopes & grenadins", tagline: "Cuisson rapide", position: 2 },
      { slug: "mijotes", name: "Blanquette & mijotés", tagline: "Épaule, collier", position: 3 },
      { slug: "abats", name: "Abats", tagline: "Ris, foie, rognons", position: 4 },
    ],
    filters: [
      {
        key: "age",
        label: "Âge de l'animal",
        type: "chips",
        source: { kind: "attributes", group: "age" },
        valueLabels: { lait: "Veau de lait", fermier: "Veau fermier", rose: "Veau rosé" },
        valueOrder: ["lait", "fermier", "rose"],
        helpText: "Le veau de lait a une chair très claire ; le veau rosé, plus ferme et plus goûteux.",
      },
      {
        key: "elevage",
        label: "Élevage",
        type: "chips",
        source: { kind: "attributes", group: "elevage" },
        valueLabels: { "sous-la-mere": "Sous la mère", "plein-air": "Plein air", "stabulation": "Stabulation libre" },
      },
      decoupe,
      {
        key: "os",
        label: "Présentation",
        type: "chips",
        source: { kind: "attributes", group: "os" },
        valueLabels: { avec: "Sur os", sans: "Désossée" },
        valueOrder: ["avec", "sans"],
      },
      labels,
      origine,
      prixKilo,
      convives,
    ],
  },

  agneau: {
    subcategories: [
      { slug: "gigot-epaule", name: "Gigot & épaule", tagline: "Le dimanche", position: 1 },
      { slug: "cotelettes", name: "Côtelettes & grillades", tagline: "Au feu de bois", position: 2 },
      { slug: "mijotes", name: "Navarin & mijotés", tagline: "Collier, poitrine", position: 3 },
      { slug: "entier", name: "Agneau entier", tagline: "Méchoui, grandes tablées", position: 4 },
    ],
    filters: [
      {
        key: "origine",
        label: "Origine de l'agneau",
        type: "chips",
        source: { kind: "attributes", group: "origineAgneau" },
        valueOrder: ["Pyrénées", "Limousin", "Île-de-France", "Irlande"],
        helpText: "Nous privilégions les agneaux français ; l'origine est toujours affichée sur la fiche.",
      },
      {
        key: "age",
        label: "Âge",
        type: "chips",
        source: { kind: "attributes", group: "age" },
        valueLabels: { lait: "Agneau de lait", jeune: "Agneau jeune", mouton: "Mouton" },
        valueOrder: ["lait", "jeune", "mouton"],
      },
      decoupe,
      {
        key: "os",
        label: "Présentation",
        type: "chips",
        source: { kind: "attributes", group: "os" },
        valueLabels: { avec: "Sur os", sans: "Désossée" },
        valueOrder: ["avec", "sans"],
      },
      labels,
      prixKilo,
      convives,
    ],
  },

  canard: {
    subcategories: [
      { slug: "magrets", name: "Magrets & filets", tagline: "Levés à la main", position: 1 },
      { slug: "confit", name: "Confit & cuisses", tagline: "Cuits dans la graisse", position: 2 },
      { slug: "gesiers", name: "Gésiers & abats", tagline: "Confits, pour les salades", position: 3 },
      { slug: "terrines", name: "Rillettes & pâtés", tagline: "À tartiner", position: 4 },
    ],
    filters: [
      {
        key: "familleCanard",
        label: "Famille",
        type: "chips",
        source: { kind: "attributes", group: "familleCanard" },
        valueLabels: { magret: "Magret", confit: "Confit", gesier: "Gésier", rillette: "Rillettes & pâté" },
        valueOrder: ["magret", "confit", "gesier", "rillette"],
      },
      {
        key: "familleCharcuterie",
        label: "Famille de charcuterie",
        type: "chips",
        source: { kind: "attributes", group: "familleCharcuterie" },
        valueLabels: { crue: "À cuire", seche: "Séchée", cuite: "Cuite", terrine: "Terrine & rillettes" },
        valueOrder: ["crue", "cuite", "seche", "terrine"],
      },
      {
        key: "piment",
        label: "Relevé",
        type: "chips",
        source: { kind: "attributes", group: "piment" },
        valueLabels: { doux: "Doux", moyen: "Moyennement épicé", fort: "Relevé" },
        valueOrder: ["doux", "moyen", "fort"],
      },
      {
        key: "race",
        label: "Origine du canard",
        type: "chips",
        source: { kind: "attributes", group: "raceCanard" },
        valueOrder: ["Canard du Sud-Ouest", "Canard de Challans", "Canard fermier"],
      },
      homemade,
      {
        key: "allergenes",
        label: "Sans allergène majeur",
        type: "chips",
        source: { kind: "array", path: "allergens" },
        valueLabels: { gluten: "Gluten", moutarde: "Moutarde", lait: "Lait", oeuf: "Œuf", ail: "Ail", "fruits-coque": "Fruits à coque" },
        valueOrder: ["gluten", "moutarde", "lait"],
        helpText: "Nos fiches listent tous les allergènes au détail (règlement INCO).",
      },
      labels,
      prixKilo,
    ],
  },

  volailles: {
    subcategories: [
      { slug: "entieres", name: "Volailles entières", tagline: "À rôtir", position: 1 },
      { slug: "decoupes", name: "Découpes", tagline: "Suprêmes, cuisses", position: 2 },
      { slug: "abats", name: "Abats & foies", tagline: "Pour les connaisseurs", position: 3 },
      { slug: "pretes", name: "Prêtes à cuire", tagline: "Marinées, farcies", position: 4 },
    ],
    filters: [
      {
        key: "espece",
        label: "Espèce",
        type: "chips",
        source: { kind: "attributes", group: "espece" },
        valueOrder: ["Poulet", "Pintade", "Canard", "Dinde", "Chapon"],
      },
      {
        key: "elevage",
        label: "Élevage",
        type: "chips",
        source: { kind: "attributes", group: "elevageVolaille" },
        valueLabels: { "plein-air": "Plein air", "bio": "Bio", "label-rouge": "Label Rouge", "fermier": "Fermier" },
        valueOrder: ["plein-air", "fermier", "label-rouge", "bio"],
      },
      {
        key: "abattage",
        label: "Abattage",
        type: "chips",
        source: { kind: "attributes", group: "abattage" },
        valueLabels: { atelier: "Notre abattoir", externe: "Abattoir partenaire" },
        exclusive: true,
      },
      {
        key: "poids",
        label: "Poids de la pièce",
        type: "chips",
        source: { kind: "attributes", group: "poidsBand" },
        valueLabels: { "-1.5": "Moins de 1,5 kg", "1.5-2.5": "1,5 à 2,5 kg", "2.5+": "Plus de 2,5 kg" },
        valueOrder: ["-1.5", "1.5-2.5", "2.5+"],
      },
      decoupe,
      labels,
      prixKilo,
      convives,
    ],
  },

  "preparations-maison": {
    subcategories: [
      { slug: "brochettes", name: "Brochettes & marinés", tagline: "Prêts pour le feu", position: 1 },
      { slug: "farces", name: "Farces & paupiettes", tagline: "Assemblés main", position: 2 },
      { slug: "panes", name: "Panés", tagline: "Cordon bleu, escalopes", position: 3 },
      { slug: "plats", name: "Plats préparés", tagline: "À réchauffer", position: 4 },
    ],
    filters: [
      {
        key: "cuisson",
        label: "Cuisson",
        type: "chips",
        source: { kind: "cookingMethods" },
        valueLabels: { grill: "Barbecue", pan: "À la poêle", roast: "Au four", stew: "À mijoter", raw: "Sans cuisson" },
        valueOrder: ["grill", "pan", "roast", "stew", "raw"],
      },
      {
        key: "preparation",
        label: "Temps de préparation",
        type: "chips",
        source: { kind: "attributes", group: "tempsCuisson" },
        valueLabels: { "-15": "Moins de 15 min", "15-30": "15 à 30 min", "30+": "Plus de 30 min" },
        valueOrder: ["-15", "15-30", "30+"],
      },
      {
        key: "piment",
        label: "Relevé",
        type: "chips",
        source: { kind: "attributes", group: "piment" },
        valueLabels: { doux: "Doux", moyen: "Moyennement épicé", fort: "Relevé" },
        valueOrder: ["doux", "moyen", "fort"],
      },
      homemade,
      {
        key: "allergenes",
        label: "Sans allergène majeur",
        type: "chips",
        source: { kind: "array", path: "allergens" },
        valueLabels: { gluten: "Gluten", lait: "Lait", oeuf: "Œuf", moutarde: "Moutarde" },
        valueOrder: ["gluten", "lait", "oeuf", "moutarde"],
      },
      prixKilo,
      convives,
    ],
  },

  mechoui: {
    subcategories: [
      { slug: "entier", name: "Agneau entier", tagline: "25 à 35 convives", position: 1 },
      { slug: "demi-quart", name: "Demi & quart", tagline: "12 à 18 convives", position: 2 },
      { slug: "pieces-festives", name: "Pièces festives", tagline: "Épaule, gigot, selle", position: 3 },
      { slug: "materiel", name: "Matériel & accessoires", tagline: "Broche, charbon, sel", position: 4 },
    ],
    filters: [
      {
        key: "format",
        label: "Format",
        type: "chips",
        source: { kind: "attributes", group: "format" },
        valueLabels: { entier: "Agneau entier", demi: "Demi-agneau", quart: "Quart d'agneau", piece: "Pièce festive" },
        valueOrder: ["entier", "demi", "quart", "piece"],
        exclusive: true,
      },
      {
        key: "assaisonnement",
        label: "Assaisonnement",
        type: "chips",
        source: { kind: "attributes", group: "assaisonnement" },
        valueLabels: { nature: "Nature", traditionnel: "Traditionnel", releve: "Relevé" },
        valueOrder: ["nature", "traditionnel", "releve"],
      },
      {
        key: "materielInclus",
        label: "Matériel fourni",
        type: "toggle",
        source: { kind: "attributes", group: "materielInclus" },
        helpText: "Broche, charbon, sel de mer : nous prêtons le matériel sur ces pièces.",
      },
      {
        key: "delai",
        label: "Délai de préparation",
        type: "chips",
        source: { kind: "attributes", group: "delaiBand" },
        valueLabels: { "48": "48 heures", "72": "72 heures", "96+": "4 jours et plus" },
        valueOrder: ["48", "72", "96+"],
      },
      prixKilo,
      convives,
    ],
  },

  colis: {
    subcategories: [
      { slug: "barbecue", name: "Barbecue", tagline: "Pour le feu", position: 1 },
      { slug: "famille", name: "Famille & semaine", tagline: "Le panier du boucher", position: 2 },
      { slug: "festif", name: "Festif", tagline: "Fêtes et grandes tablées", position: 3 },
      { slug: "decouverte", name: "Découverte", tagline: "Petits formats, petits prix", position: 4 },
    ],
    filters: [
      {
        key: "contenu",
        label: "Contenu dominant",
        type: "chips",
        source: { kind: "attributes", group: "contenu" },
        valueLabels: { boeuf: "Bœuf", canard: "Canard", volaille: "Volaille", agneau: "Agneau", mixte: "Assortiment" },
        valueOrder: ["boeuf", "canard", "volaille", "agneau", "mixte"],
      },
      {
        key: "economie",
        label: "Économie par rapport au détail",
        type: "chips",
        source: { kind: "attributes", group: "economieBand" },
        valueLabels: { "-10": "Jusqu'à 10 %", "10-15": "10 à 15 %", "15+": "15 % et plus" },
        valueOrder: ["-10", "10-15", "15+"],
      },
      {
        key: "poidsTotal",
        label: "Poids du colis",
        type: "chips",
        source: { kind: "attributes", group: "poidsColisBand" },
        valueLabels: { "-3": "Moins de 3 kg", "3-6": "3 à 6 kg", "6+": "Plus de 6 kg" },
        valueOrder: ["-3", "3-6", "6+"],
      },
      convives,
      prixKilo,
    ],
  },
};

/** Rayon sans configuration déclarée : on retombe sur les facettes communes,
 *  calculées à partir de toutes les fiches. Rien ne casse, rien n'invente. */
/* Facettes du catalogue entier. Le rayon est le premier critère quand on
 * regarde les 48 fiches d'un coup : sans lui, « À griller » mélange le bœuf et
 * le poulet mariné. La préparation en atelier traverse aussi tous les rayons. */
const rayon: FacetDeclaration = {
  key: "rayon",
  label: "Rayon",
  type: "chips",
  source: { kind: "category" },
  collapsedValues: 8,
};

/* Deuxième niveau, sur le catalogue entier : « je veux des saucisses », pas
 * « je veux le rayon canard ». Sans lui, il fallait ouvrir huit rayons. */
const sousRayon: FacetDeclaration = {
  key: "sous-rayon",
  label: "Type de pièce",
  type: "chips",
  source: { kind: "subcategory" },
  collapsedValues: 10,
};

export const defaultFilters: FacetDeclaration[] = [rayon, sousRayon, decoupe, homemade, labels, origine, prixKilo, convives];
