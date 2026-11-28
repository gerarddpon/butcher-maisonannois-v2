import { env, isMock } from "@/core/config/env";
import { http } from "./http/client";
import type { Review, Recipe } from "@/core/domain/orders";
import type { GlossaryEntry } from "@/core/domain/catalog";
import { mockReviews, mockRecipes, mockGlossary, mockHeritageMilestones, mockFaq } from "@/mocks/data/content";
import { REVIEW_POINTS } from "@/portal/services/reviews-tags";

export type HeritageMilestone = { year: string; title: string; text: string };
export type FaqEntry = { id: string; category: string; question: string; answer: string };

export type PageContent = {
  slug: string;
  overline: string;
  title: string;
  intro: string;
  sections: { id: string; title: string; paragraphs: string[]; bullets?: string[] }[];
  updatedAt: string;
};

const simulateLatency = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/* Pages éditoriales et légales : le contenu vient du service, jamais d'un
 * composant. En production : CMS headless (voir §12 du cahier des charges). */
const mockPages: Record<string, PageContent> = {
  "notre-maison": {
    slug: "notre-maison",
    overline: "Depuis 1922",
    title: "Notre maison",
    intro:
      "Quatre générations de bouchers à Sannois. Une même idée : acheter l'animal, maturer la viande et découper devant vous. Rien d'autre.",
    sections: [
      {
        id: "histoire",
        title: "Cent ans de comptoir",
        paragraphs: [
          "En 1922, Émile Annois installe son étal au 12 rue du Marché, à Sannois. Il y vend le cochon élevé à deux communes de là et les volailles de la ferme voisine. Le comptoir en marbre, lui, est toujours en place.",
          "Aujourd'hui, la maison compte trois boutiques dans le Val-d'Oise et un abattoir de volailles qui lui appartient. Ce qui n'a pas changé : nous achetons les animaux entiers, nous les maturons sur os dans nos chambres froides, et nous les découpons à la commande.",
        ],
      },
      {
        id: "maturation",
        title: "La maturation, notre métier",
        paragraphs: [
          "La viande que nous vendons est maturée entre 21 et 45 jours sur os, à 2 °C et 78 % d'hygrométrie. Ce temps fait le goût : les enzymes attendrissent les fibres et concentrent les arômes.",
          "Chaque pièce porte sa date d'abattage, son origine et son nom d'éleveur. Si une pièce ne nous convient pas, elle ne passe pas en boutique : elle part en bouillon ou en croquettes, jamais dans votre assiette.",
        ],
        bullets: [
          "Bœuf : race Charolaise, élevage à la ferme du Vexin (60), maturation 28 à 45 jours.",
          "Veau : élevage sous la mère en Normandie, maturation 14 jours.",
          "Volaille : abattue sur place, vendue sous 48 h, jamais congelée.",
          "Charcuterie : faite le matin, sans conservateur autre que le sel et le salpêtre.",
        ],
      },
      {
        id: "atelier",
        title: "L'atelier et le comptoir",
        paragraphs: [
          "Derrière chaque boutique, un atelier. On y désosse, on y ficelle, on y prépare les méchouis commandés 72 h à l'avance. Le personnel est formé en interne : un boucher débutant travaille deux ans aux côtés d'un ancien avant de découper seul.",
          "Le comptoir Click & Collect est au fond de la boutique de Sannois : vous y présentez votre QR code, on vous remet la commande à la bonne température, ficelée et étiquetée.",
        ],
      },
    ],
    updatedAt: "2026-09-01",
  },
  avis: {
    slug: "avis",
    overline: "Retours clients",
    title: "Vos avis",
    intro: `Les avis sont recueillis après la remise d'une commande et relus avant publication, sans sélection selon la note. Un avis vérifié publié donne droit à ${REVIEW_POINTS} points fidélité.`,
    sections: [
      {
        id: "methode",
        title: "Comment nous collectons les avis",
        paragraphs: [
          "Un e-mail vous est envoyé le lendemain de la remise de votre commande. Seuls les clients ayant réellement retiré ou reçu une commande peuvent déposer un avis. Chaque avis publié est daté et rattaché à un achat vérifié.",
          `Après relecture humaine, chaque avis vérifié publié donne droit à ${REVIEW_POINTS} points, quel que soit le nombre d'étoiles. Aucun point n'est crédité au dépôt ni pour un avis non publié. La relecture ne peut écarter un avis que pour un motif légal (données personnelles, propos illicites ou hors sujet), jamais en raison de sa note; un refus est motivé.`,
          "Les notes portent sur quatre critères : qualité de la viande, justesse du poids, accueil au comptoir et respect du créneau.",
        ],
      },
    ],
    updatedAt: "2026-10-01",
  },
  cgv: {
    slug: "cgv",
    overline: "Cadre contractuel",
    title: "Conditions générales de vente",
    intro:
      "Ces conditions s'appliquent à toute commande passée sur maison-annois.fr, au comptoir ou par téléphone. Version en vigueur au 1er octobre 2026.",
    sections: [
      {
        id: "produits",
        title: "1. Produits et prix",
        paragraphs: [
          "Les prix sont indiqués en euros, toutes taxes comprises (TVA 5,5 % sur les viandes et produits alimentaires). Le prix au kilogramme est affiché pour chaque produit, en plus du prix estimé de la pièce.",
          "Les produits frais étant vendus au poids, le prix définitif est calculé après pesée. L'écart entre le poids estimé et le poids réel ne peut excéder 5 % en dessous et au-dessus pour les pièces calibrées ; au-delà, notre atelier vous appelle avant préparation et vous choisissez : accepter le poids réel, ou réduire la pièce au poids estimé.",
        ],
      },
      {
        id: "arhes",
        title: "2. Arrhes et acomptes",
        paragraphs: [
          "Les commandes dont le montant dépasse 50 € sont garanties par des arrhes, dont le montant est indiqué avant paiement. Les arrhes sont encaissées en ligne le jour de la commande ; le solde est réglé au retrait, après pesée.",
          "Les arrhes constituent un dédit : en cas d'annulation par le client moins de 24 h avant le créneau, ou en cas de non-retrait, elles restent acquises à la Maison. En cas d'annulation plus de 24 h à l'avance, elles sont remboursées intégralement.",
          "Pour les commandes qui le nécessitent (pièces d'exception, méchoui, agneau entier), un acompte de 50 % peut être demandé : il couvre l'achat de la pièce, engagé auprès de l'éleveur.",
        ],
      },
      {
        id: "retrait",
        title: "3. Retrait et livraison",
        paragraphs: [
          "Le retrait s'effectue au créneau choisi, dans la boutique sélectionnée. Passé 30 minutes après la fin du créneau, la commande est conservée en chambre froide jusqu'à la fermeture ; au-delà, elle est considérée comme non retirée.",
          "La livraison Chronofresh est proposée en 24/48 h, offerte à partir du seuil indiqué sur le site. La chaîne du froid est garantie jusqu'à la remise ; en cas de rupture, la commande est remboursée intégralement sur simple signalement sous 48 h.",
        ],
      },
      {
        id: "retractation",
        title: "4. Droit de rétractation",
        paragraphs: [
          "Conformément à l'article L221-28 5° du Code de la consommation, les produits frais et périssables ne bénéficient pas du droit de rétractation de 14 jours. Les conditions d'annulation et d'arrhes ci-dessus s'appliquent.",
        ],
      },
      {
        id: "litiges",
        title: "5. Litiges et médiation",
        paragraphs: [
          "En cas de litige, une solution amiable sera recherchée en priorité. À défaut, le médiateur de la consommation CM2C peut être saisi gratuitement. Le droit français est applicable.",
        ],
      },
    ],
    updatedAt: "2026-10-01",
  },
  "mentions-legales": {
    slug: "mentions-legales",
    overline: "Informations légales",
    title: "Mentions légales",
    intro: "Éditeur du site, hébergement et responsabilités.",
    sections: [
      {
        id: "editeur",
        title: "Éditeur",
        paragraphs: [
          "Maison Annois — Société par actions simplifiée au capital de 150 000 €, immatriculée au RCS de Pontoise sous le numéro 302 418 775.",
          "Siège social : 12 rue du Marché, 95110 Sannois. TVA intracommunautaire : FR 32 302418775. Directeur de la publication : Camille Annois.",
          `Contact : bonjour@maison-annois.fr — ${env.brand.phone} (du mardi au samedi, 8 h à 19 h 30).`,
        ],
      },
      {
        id: "hebergement",
        title: "Hébergement",
        paragraphs: [
          "Le site est hébergé dans l'Union européenne. Le prestataire d'hébergement et ses coordonnées sont disponibles sur demande auprès de l'éditeur.",
        ],
      },
      {
        id: "propriete",
        title: "Propriété intellectuelle",
        paragraphs: [
          "Les textes, photographies et éléments graphiques du site sont la propriété exclusive de Maison Annois. Toute reproduction sans autorisation écrite est interdite.",
        ],
      },
    ],
    updatedAt: "2026-09-01",
  },
  confidentialite: {
    slug: "confidentialite",
    overline: "Données personnelles",
    title: "Politique de confidentialité",
    intro: "Nous collectons le strict nécessaire pour préparer, peser et vous remettre vos commandes.",
    sections: [
      {
        id: "donnees",
        title: "Données collectées",
        paragraphs: [
          "Identité, coordonnées, historique de commandes, préférences de découpe et allergies déclarées. Les données bancaires ne sont jamais stockées par la Maison : elles sont traitées par notre prestataire de paiement, certifié PCI-DSS.",
        ],
      },
      {
        id: "durees",
        title: "Durées de conservation",
        paragraphs: [
          "Commandes et factures : 10 ans (obligation comptable). Profil client : 3 ans après le dernier achat. Consentements marketing : jusqu'au retrait du consentement. Allergies et notes boucher : tant que le compte est actif, supprimables à tout moment.",
        ],
      },
      {
        id: "droits",
        title: "Vos droits",
        paragraphs: [
          "Vous disposez d'un droit d'accès, de rectification, d'effacement, de limitation et de portabilité. Écrivez à donnees@maison-annois.fr : nous répondons sous 30 jours. Réclamation possible auprès de la CNIL.",
        ],
      },
    ],
    updatedAt: "2026-09-01",
  },
  cookies: {
    slug: "cookies",
    overline: "Traceurs",
    title: "Cookies et traceurs",
    intro: "Trois familles de traceurs, un seul consentement requis.",
    sections: [
      {
        id: "necessaires",
        title: "Strictement nécessaires (toujours actifs)",
        paragraphs: [
          "Session, panier, préférences d'affichage (texte agrandi, contraste élevé), sécurité du paiement. Ces traceurs ne peuvent pas être désactivés : sans eux, la commande ne fonctionne pas.",
        ],
      },
      {
        id: "mesure",
        title: "Mesure d'audience (consentement)",
        paragraphs: [
          "Statistiques anonymisées de visite, pour savoir quelles pages aident réellement à commander. Refus possible sans conséquence sur la navigation.",
        ],
      },
      {
        id: "marketing",
        title: "Marketing (consentement)",
        paragraphs: [
          "Personnalisation des recommandations et e-mails saisonniers. Aucun profilage n'est réalisé sur les données de santé ou les allergies.",
        ],
      },
    ],
    updatedAt: "2026-09-01",
  },
  faq: {
    slug: "faq",
    overline: "Aide",
    title: "Questions fréquentes",
    intro: "Les réponses aux questions que l'on nous pose au comptoir, et par téléphone.",
    sections: [
      {
        id: "commande",
        title: "Commander",
        paragraphs: [
          "Peut-on commander sans créer de compte ? Oui. Un e-mail et un numéro de téléphone suffisent : votre commande est ensuite retrouvable avec sa référence.",
          `Puis-je commander par téléphone ? Oui, au ${env.brand.phone}, du mardi au samedi de 8 h à 19 h 30. Le créneau est réservé immédiatement, le paiement des arrhes se fait par lien sécurisé si vous le souhaitez.`,
        ],
      },
      {
        /* Ancre `pesee` : toutes les mentions « ±5 % » et « pesée
         * transparente » du site renvoient ici (CNT-02). Un client qui clique
         * une promesse doit atterrir sur la phrase qui l'explique, pas en haut
         * d'une FAQ de trente questions. */
        id: "pesee",
        title: "Poids et prix",
        paragraphs: [
          "Pourquoi le prix change-t-il après la pesée ? Parce que la viande est vendue au kilo : nous pesons la pièce réelle et ajustons le prix dans la limite de ±5 %.",
          "Et si je veux exactement 1,5 kg ? Choisissez « poids précis » dans le sélecteur : la pièce est parée pour approcher ce poids, et le prix affiché est une estimation honnête, jamais un prix ferme.",
        ],
      },
      {
        id: "arhes",
        title: "Arrhes et annulation",
        paragraphs: [
          "Combien d'arrhes ? À partir de 50 € de commande, et 50 % pour les pièces d'exception. Le montant exact est toujours affiché avant paiement.",
          "Jusqu'à quand annuler ? Jusqu'à 24 h avant le créneau, avec remboursement intégral des arrhes. Ensuite, elles restent acquises.",
        ],
      },
      {
        id: "retrait",
        title: "Retrait et livraison",
        paragraphs: [
          "Où retirer ? Au comptoir Click & Collect de la boutique choisie, à l'heure du créneau. Présentez le QR code reçu par e-mail.",
          "Livrez-vous chez moi ? Oui, en Chronofresh 24/48 h partout en France métropolitaine, offert à partir du seuil affiché. En dessous, la participation est indiquée dans le panier.",
        ],
      },
    ],
    updatedAt: "2026-10-01",
  },
};


/* ── Espace professionnel ────────────────────────────────────────────────
 * Le lien du pied de page existait, la page non (404). Plutôt que de retirer
 * le lien — les bouchers de quartier vivent de ces comptes — on ouvre la page
 * et on y dit franchement ce qui n'est pas encore automatisé : l'ouverture de
 * compte se fait au comptoir, pas par un formulaire qui n'existe pas. */
mockPages["professionnels"] = {
  slug: "professionnels",
  overline: "Restaurateurs, collectivités, comités",
  title: "Espace professionnel",
  intro:
    "Nous fournissons une trentaine de cuisines du Val-d'Oise : restaurants, cantines, traiteurs et comités d'entreprise. Même viande, même découpe, mêmes prix au kilo que le comptoir — avec un interlocuteur unique et des factures mensuelles.",
  sections: [
    {
      id: "conditions",
      title: "Ce que comprend un compte professionnel",
      paragraphs: [
        "Le compte donne accès aux mêmes pièces que la boutique, y compris les pièces de découpe non proposées au détail (faux-filet entier, épaule en pièces de 5 kg, carcasses de volaille). Le prix au kilo est celui affiché, sans majoration de service.",
        "Les commandes sont préparées à la demande, pesées et étiquetées à votre nom. Vous récupérez au comptoir de Sannois entre 7 h et 9 h, avant le service, ou nous livrons sur votre zone avec notre propre camion frigorifique.",
      ],
      bullets: [
        "Facturation mensuelle, une facture par boutique émettrice, TVA au taux de la viande.",
        "Bon de commande possible par téléphone ou par e-mail, avant 16 h la veille.",
        "Le prix au kilo est garanti sur la semaine pour les pièces courantes.",
        "Pas d'abonnement, pas de minimum de commande : la relation s'arrête quand vous le décidez.",
      ],
    },
    {
      id: "ouverture",
      title: "Ouvrir un compte — au comptoir, pas en ligne",
      paragraphs: [
        "L'ouverture d'un compte professionnel se fait avec un boucher, pas dans un formulaire : il faut vérifier ensemble les découpes, les grammages et les jours de livraison, et cela prend vingt minutes.",
      ],
      bullets: [
        "Passez à la boutique de Sannois, du mardi au samedi, entre 8 h et 12 h.",
        `Ou appelez le ${env.brand.phone} en demandant le service professionnel.`,
        "Pièces à apporter : extrait Kbis ou numéro SIRET, et une pièce d'identité.",
        "Le compte est actif le lendemain, sans période d'essai ni frais de dossier.",
      ],
    },
  ],
  updatedAt: "2026-10-01",
};


/* ── Livraison & retrait, allergènes & origines ─────────────────────────── */
mockPages["livraison-retrait"] = {
  slug: "livraison-retrait",
  overline: "Comment recevoir votre commande",
  title: "Livraison et retrait",
  intro:
    "Deux façons de recevoir votre viande : le retrait au comptoir Click & Collect, ou la livraison réfrigérée Chronofresh. Dans les deux cas, la chaîne du froid est garantie jusqu'à la remise.",
  sections: [
    {
      id: "click-and-collect",
      title: "Retrait en boutique — gratuit",
      paragraphs: [
        "Vous choisissez un créneau de 30 minutes dans la boutique que vous préférez. Votre commande est préparée, pesée et étiquetée le matin même : elle vous attend au comptoir Click & Collect, au fond de la boutique.",
        "Présentez le QR code reçu par e-mail. Un boucher vous remet la commande à la bonne température, avec le ticket de pesée. Passé 30 minutes après la fin du créneau, la commande est conservée en chambre froide jusqu'à la fermeture.",
      ],
      bullets: [
        "Délai minimum : 0 h pour les volailles et merguez, 24 h pour les pièces à maturer, 48 h pour le Wagyu, 72 h pour le méchoui.",
        "Aucun frais. Le créneau est garanti : nous limitons le nombre de commandes par tranche de 30 minutes.",
        "Pesée devant vous si vous le souhaitez : le solde est réglé au comptoir.",
      ],
    },
    {
      id: "chronofresh",
      title: "Livraison réfrigérée Chronofresh — 24/48 h",
      paragraphs: [
        "Expédition en colis réfrigéré, remise en main propre contre signature, partout en France métropolitaine. Participation de 12,90 €, offerte dès 99 € de commande.",
        "La chaîne du froid est contrôlée par traceur de température dans chaque colis. En cas de rupture constatée à la réception, signalez-le sous 48 h : la commande est remboursée intégralement.",
      ],
      bullets: [
        "Jours d'expédition : lundi à jeudi. Pas d'expédition le vendredi (risque de colis bloqué le week-end).",
        "Créneaux de livraison indicatifs de 8 h à 18 h le lendemain ou le surlendemain.",
        "Les pièces livrées ne sont pas pesées devant vous : le poids réel est enregistré par l'atelier et indiqué sur la facture.",
      ],
    },
    {
      id: "chronofresh",
      title: "Capacités et jours de fermeture",
      paragraphs: [
        "Nos ateliers sont fermés le dimanche et le lundi. Les créneaux correspondants n'apparaissent jamais dans le calendrier, et les délais de préparation ne comptent que les jours travaillés.",
        "Pour les périodes de pointe (fêtes de fin d'année, Pâques, Fête des mères), les capacités par créneau sont réduites : réservez dès que possible, le calendrier affiche les créneaux réellement disponibles.",
      ],
    },
  ],
  updatedAt: "2026-10-01",
};

mockPages["allergenes-origines"] = {
  slug: "allergenes-origines",
  overline: "Transparence",
  title: "Allergènes et origines",
  intro:
    "L'origine de chaque pièce et les allergènes de chaque préparation sont disponibles en boutique sur demande écrite, et ici pour les préparations les plus courantes.",
  sections: [
    {
      id: "origines",
      title: "Origine des viandes",
      paragraphs: [
        "Toutes nos viandes sont nées, élevées et abattues en France. Les noms d'éleveurs figurent sur les étiquettes, avec le numéro de lot.",
      ],
      bullets: [
        "Bœuf Charolais — fermes du Vexin français (60), abattage à Sannois.",
        "Veau fermier — Normandie, élevage sous la mère.",
        "Agneau — Causses et Vexin, selon la saison.",
        "Canard — élevé dans le Gers, magrets levés et confits à Franconville.",
        "Volaille — abattoir de la Maison à Sannois, 40 m de l'atelier.",
      ],
    },
    {
      id: "allergenes",
      title: "Allergènes de nos préparations",
      paragraphs: [
        "Les viandes nues ne contiennent pas d'allergène. Les préparations (marinades, panures, charcuteries, sauces) peuvent contenir les allergènes listés ci-dessous, conformément au règlement INCO (UE) 1169/2011.",
      ],
      bullets: [
        "Merguez de canard : gluten, moutarde, sulfites.",
        "Panures et beignets : gluten, œuf, lait.",
        "Terrines et rillettes : sulfites, lait (selon recette).",
        "Marinades et bouillons : céleri, moutarde, sulfites.",
        "Sauces servies à part : moutarde, œuf, lait.",
      ],
    },
    {
      id: "allergies-profil",
      title: "Déclarer une allergie",
      paragraphs: [
        "Vous pouvez enregistrer vos allergies dans votre compte : elles apparaissent en rouge sur le bon de préparation en atelier, jamais sur un document visible au comptoir.",
        "En cas d'allergie sévère, appelez la boutique avant de commander : nous vérifions la composition du lot avec le charcutier.",
      ],
    },
  ],
  updatedAt: "2026-10-01",
};

export type ContentService = {
  getPage(slug: string): Promise<PageContent | null>;
  getReviews(productId?: string): Promise<Review[]>;
  getRecipes(): Promise<Recipe[]>;
  getRecipe(slug: string): Promise<Recipe | null>;
  getGlossary(): Promise<GlossaryEntry[]>;
  getHeritage(): Promise<HeritageMilestone[]>;
  getFaq(): Promise<FaqEntry[]>;
};

const apiContentService: ContentService = {
  getPage: (slug) => http<PageContent>(`/content/pages/${slug}`),
  getReviews: (productId) => http<Review[]>(`/reviews${productId ? `?productId=${productId}` : ""}`),
  getRecipes: () => http<Recipe[]>("/recipes"),
  getRecipe: (slug) => http<Recipe>(`/recipes/${slug}`),
  getGlossary: () => http<GlossaryEntry[]>("/content/glossary"),
  getHeritage: () => http<HeritageMilestone[]>("/content/heritage"),
  getFaq: () => http<FaqEntry[]>("/content/faq"),
};

const mockContentService: ContentService = {
  async getPage(slug) {
    await simulateLatency(80);
    return mockPages[slug] ?? null;
  },
  async getReviews(productId) {
    await simulateLatency(80);
    return productId ? mockReviews.filter((review) => review.productSlug === productId) : mockReviews;
  },
  async getRecipes() {
    await simulateLatency(80);
    return mockRecipes;
  },
  async getRecipe(slug) {
    await simulateLatency(80);
    return mockRecipes.find((recipe) => recipe.slug === slug) ?? null;
  },
  async getGlossary() {
    await simulateLatency(60);
    return mockGlossary;
  },
  async getHeritage() {
    await simulateLatency(60);
    return mockHeritageMilestones;
  },
  async getFaq() {
    await simulateLatency(60);
    return mockFaq;
  },
};

export const contentService: ContentService = isMock ? mockContentService : apiContentService;
