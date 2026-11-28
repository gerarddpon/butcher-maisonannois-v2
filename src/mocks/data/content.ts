import type { Review, Recipe, WasteLog, AuditLogEntry, NotificationLog } from "@/core/domain/orders";

export const mockReviews: Review[] = [
  { id: "r1", productSlug: "cote-de-boeuf-maturee-28-jours", productName: "Côte de bœuf maturée", author: "Marie L.", rating: 5, title: "La meilleure côte de la région", body: "Maturée juste comme il faut, un goût de noisette incroyable. Le boucher m'a conseillé 3 cm d'épaisseur et 8 minutes de repos : parfait. Retirée samedi matin, encore fraîche.", createdAt: "2026-10-19T09:00:00.000Z", verified: true, source: "avis-verifies" },
  { id: "r2", productSlug: "poulet-fermier-label-rouge", productName: "Poulet fermier Label Rouge", author: "Pierre D.", rating: 5, title: "On sent la différence", body: "Le poulet est ferme, la peau fine, et la date d'abattage est sur la barquette. Rien à voir avec le poulet du supermarché. J'ai demandé la découpe en 8, la carcasse offerte pour le bouillon : un vrai plus.", createdAt: "2026-10-12T18:30:00.000Z", verified: true, source: "google" },
  { id: "r3", productSlug: "gigot-agneau-limousin", productName: "Gigot d'agneau", author: "Nadia B.", rating: 4, title: "Très bon mais un peu plus lourd que prévu", body: "2,15 kg au lieu de 2 kg, soit 5 € de plus. C'est expliqué sur le site (tolérance 5 %), donc pas de surprise. La cuisson conseillée était juste.", createdAt: "2026-10-05T11:20:00.000Z", verified: true, source: "avis-verifies", staffReply: "Merci Nadia, nous pesons au gramme près et l'écart est effectivement dans la tolérance artisanale. À bientôt au comptoir !" },
  { id: "r4", productSlug: "agneau-entier-mechoui", productName: "Agneau entier méchoui", author: "Farid K.", rating: 5, title: "Méchoui pour 32 personnes, réussi", body: "Commandé 5 jours avant, préparé et bridé par la Maison, broche prêtée. 3h45 de cuisson, tout le monde a demandé l'adresse. Le dépôt de 50 % m'a rassuré aussi : on sent qu'ils prennent ça au sérieux.", createdAt: "2026-09-28T20:00:00.000Z", verified: true, source: "avis-verifies" },
  { id: "r5", productSlug: "merguez-canard", productName: "Merguez de canard", author: "Julien M.", rating: 5, title: "Les piquantes sont redoutables", body: "Plus fines que les merguez classiques, et le gras de canard change tout. À feu moyen, jamais fort, sinon la peau éclate (le boucher me l'avait dit).", createdAt: "2026-09-14T19:45:00.000Z", verified: true, source: "google" },
  { id: "r6", productSlug: "cote-de-boeuf-maturee-28-jours", productName: "Côte de bœuf maturée", author: "Hélène P.", rating: 5, title: "Service impeccable au retrait", body: "Commande prête à l'heure, QR code scanné en 10 secondes, la côte était à la bonne température. On m'a même proposé de la parer autrement.", createdAt: "2026-08-30T10:15:00.000Z", verified: true, source: "avis-verifies" },
  /* ── Jeu complémentaire, ajouté avec PRD-05 ────────────────────────────
   * La fiche vedette annonce `ratings.count: 312` et ne publiait que deux
   * commentaires : une distribution calculée là-dessus aurait été un
   * contresens. Ces avis donnent à la pièce une population crédible — dont
   * DEUX notes basses, volontairement.
   *
   * C'est une décision de conception, pas un remplissage : une maison qui
   * n'affiche que des 5 étoiles n'est pas crue. Les critiques portent sur ce
   * que la maison sait assumer (écart de poids dans la tolérance, attente un
   * samedi chargé), et deux d'entre elles reçoivent une réponse. C'est ce que
   * la page des avis doit démontrer : on peut filtrer sur « 2 étoiles » et
   * trouver quelque chose.
   */
  { id: "r7", productSlug: "cote-de-boeuf-maturee-28-jours", productName: "Côte de bœuf maturée", author: "Sophie R.", rating: 5, title: "Pour un anniversaire, sans faute", body: "Quatre convives, 1,6 kg, cuisson demandée saignante. Le boucher a noté la consigne sur le sachet et a proposé de parer le gras. C'était exactement ce qu'on voulait.", createdAt: "2026-10-26T12:10:00.000Z", verified: true, source: "avis-verifies" },
  { id: "r8", productSlug: "cote-de-boeuf-maturee-28-jours", productName: "Côte de bœuf maturée", author: "Thomas G.", rating: 4, title: "Très bonne, un peu plus grasse", body: "La maturation est là, le goût aussi. Le persillé était un peu plus gras que sur la photo — ça reste dans le produit, mais je le signale.", createdAt: "2026-10-22T18:40:00.000Z", verified: true, source: "google" },
  { id: "r9", productSlug: "cote-de-boeuf-maturee-28-jours", productName: "Côte de bœuf maturée", author: "Amélie C.", rating: 5, title: "Le conseil de cuisson change tout", body: "3 cm d'épaisseur, 8 minutes de repos : je n'aurais jamais fait ça seule. C'est le genre de détail qui fait revenir.", createdAt: "2026-10-15T08:20:00.000Z", verified: true, source: "avis-verifies" },
  { id: "r10", productSlug: "cote-de-boeuf-maturee-28-jours", productName: "Côte de bœuf maturée", author: "Karim B.", rating: 3, title: "Bonne viande, attente au comptoir", body: "Rien à dire sur la pièce. Mais un samedi matin, j'ai attendu vingt minutes alors que la commande était prête à l'heure : le retrait n'était pas signalé.", createdAt: "2026-10-08T11:05:00.000Z", verified: true, source: "avis-verifies", staffReply: "Merci Karim, et désolé pour l'attente. Le samedi matin est notre pic : nous avons depuis ajouté un comptoir « retrait » séparé, à gauche en entrant." },
  { id: "r11", productSlug: "cote-de-boeuf-maturee-28-jours", productName: "Côte de bœuf maturée", author: "Brigitte M.", rating: 2, title: "Écart de poids expliqué, mais écart quand même", body: "Commandé pour 1,5 kg, reçu 1,57 kg. C'est dans les 5 % annoncés et le prix a été ajusté, donc je ne crie pas au vol ; mais 7 € de plus sur un budget serré, ça se sent.", createdAt: "2026-09-30T16:45:00.000Z", verified: true, source: "avis-verifies", staffReply: "Vous avez raison de le signaler, Brigitte : l'écart est encadré, pas invisible. Si vous préférez une pièce au poids exact, demandez-la au moment de la commande — nous la coupons à la demande au gramme près." },
  { id: "r12", productSlug: "cote-de-boeuf-maturee-28-jours", productName: "Côte de bœuf maturée", author: "Louis P.", rating: 5, title: "La meilleure que j'aie cuisinée", body: "Croûte à saisir à feu vif, comme c'est écrit sur la fiche. J'ai suivi pas à pas, c'était parfait. Livrée en Chronofresh, encore froide et bien emballée.", createdAt: "2026-09-21T19:30:00.000Z", verified: true, source: "google" },
  { id: "r13", productSlug: "cote-de-boeuf-maturee-28-jours", productName: "Côte de bœuf maturée", author: "Nathalie D.", rating: 4, title: "Parfait pour huit", body: "2,2 kg pour huit personnes, il en est resté un peu. Le calcul par personne sur le site était juste, c'est appréciable.", createdAt: "2026-09-12T13:15:00.000Z", verified: true, source: "avis-verifies" },
  { id: "r14", productSlug: "cote-de-boeuf-maturee-28-jours", productName: "Côte de bœuf maturée", author: "Franck A.", rating: 5, title: "Le goût de noisette, vraiment", body: "Je pensais que c'était du marketing. Non : 28 jours sur os, ça s'entend au goût. Rien à voir avec la côte du boucher du coin, à mon grand regret pour lui.", createdAt: "2026-09-03T10:50:00.000Z", verified: true, source: "avis-verifies" },
  { id: "r15", productSlug: "cote-de-boeuf-maturee-28-jours", productName: "Côte de bœuf maturée", author: "Camille V.", rating: 4, title: "Bonne surprise en livraison", body: "J'étais sceptique sur la viande livrée. Emballage réfrigéré sérieux, chaîne du froid respectée, et la pièce était nickel.", createdAt: "2026-08-24T17:25:00.000Z", verified: true, source: "google" },

];

export const mockRecipes: Recipe[] = [
  {
    id: "rec1",
    slug: "cote-de-boeuf-a-la-bordelaise",
    title: "Côte de bœuf à la bordelaise",
    subtitle: "La cuisson que le boucher recommande, sans fioriture",
    image: "/images/produits/cote-maturee-cuite.jpg",
    prepMinutes: 10,
    cookMinutes: 18,
    servings: 4,
    ingredients: [
      { label: "Côte de bœuf maturée", quantity: "1,3 kg", productSlug: "cote-de-boeuf-maturee-28-jours" },
      { label: "Fleur de sel de Guérande", quantity: "1 c. à café" },
      { label: "Poivre concassé", quantity: "1 c. à café" },
      { label: "Beurre demi-sel", quantity: "30 g" },
      { label: "Thym", quantity: "2 branches" },
    ],
    steps: [
      "Sortez la côte 20 minutes avant cuisson : elle doit être à température ambiante.",
      "Salez-la généreusement à la fleur de sel juste avant de la saisir.",
      "Feu très vif, 4 minutes par face, puis 6 minutes sur la tranche pour le gras.",
      "Ajoutez beurre et thym, arrosez à la cuillère pendant 1 minute.",
      "Laissez reposer 8 minutes sous un papier sulfurisé : c'est là que le jus se répartit.",
      "Tranchez en suivant l'os, poivrez au dernier moment.",
    ],
    recommendedCutSlugs: ["cote-de-boeuf-maturee-28-jours", "filet-de-boeuf-charolais"],
  },
  {
    id: "rec2",
    slug: "mechoui-agneau-six-heures",
    title: "Méchoui à la broche",
    subtitle: "Le déroulé heure par heure pour un agneau de 18 kg",
    image: "/images/produits/gigot-agneau.jpg",
    prepMinutes: 45,
    cookMinutes: 240,
    servings: 30,
    ingredients: [
      { label: "Agneau entier préparé", quantity: "1 pièce (16–20 kg)", productSlug: "agneau-entier-mechoui" },
      { label: "Sel de mer", quantity: "300 g" },
      { label: "Cumin moulu", quantity: "80 g" },
      { label: "Paprika", quantity: "60 g" },
      { label: "Ail", quantity: "8 gousses" },
      { label: "Charbon de bois", quantity: "10 kg" },
    ],
    steps: [
      "La veille : sortez l'agneau du froid, laissez-le 12 h à 8 °C maximum.",
      "Montez la broche, équilibrez la pièce : elle doit tourner sans à-coup.",
      "Allumez le feu 45 minutes avant, braises à 60 cm sous la bête.",
      "Comptez 3 h 30 à 4 h. Arrosez toutes les 20 minutes, jamais d'huile d'olive avant la 2e heure.",
      "Retournez la pièce à mi-cuisson, salez et épicez en deux temps.",
      "Repos 30 minutes sous aluminium avant le découpage : la bête finit de cuire.",
    ],
    recommendedCutSlugs: ["agneau-entier-mechoui"],
  },
  {
    id: "rec3",
    slug: "pot-au-feu-du-mardi",
    title: "Pot-au-feu du mardi",
    subtitle: "Le plat qui remplit la maison et règle la question des restes",
    image: "/images/produits/roti-veau.jpg",
    prepMinutes: 25,
    cookMinutes: 180,
    servings: 6,
    ingredients: [
      { label: "Paleron et macreuse", quantity: "1,5 kg" },
      { label: "Os à moelle", quantity: "6 morceaux" },
      { label: "Carottes", quantity: "6" },
      { label: "Poireaux", quantity: "3" },
      { label: "Bouquet garni", quantity: "1" },
      { label: "Gros sel", quantity: "1 c. à soupe" },
    ],
    steps: [
      "Démarrez la viande à l'eau froide, écumez doucement pendant 20 minutes.",
      "Ajoutez les légumes coupés en gros morceaux, salez.",
      "Frémissez 2 h 30 à 90 °C : jamais un bouillon, toujours un frémissement.",
      "Ajoutez les os à moelle 20 minutes avant la fin.",
      "Servez le bouillon en entrée, puis la viande avec cornichons et moutarde.",
    ],
    recommendedCutSlugs: ["cote-de-boeuf-maturee-28-jours", "roti-de-veau-fermier"],
  },
];

import type { GlossaryEntry } from "@/core/domain/catalog";

export type { GlossaryEntry };

export const mockGlossary: GlossaryEntry[] = [
  {
    key: "maturation",
    term: "Maturation",
    short: "Le temps fait le goût",
    definition:
      "Le bœuf repose sur os dans notre cave à 1,5 °C pendant 21 à 45 jours. La viande perd de l'eau et concentre ses arômes, ce qui donne un goût plus profond, légèrement noisette. Ce n'est pas une viande plus vieille : c'est une viande plus concentrée.",
    example: "Notre côte de bœuf est maturée 28 jours, la T-bone 45 jours.",
  },
  {
    key: "bms",
    term: "BMS (Beef Marbling Standard)",
    short: "Note de persillé de 1 à 12",
    definition:
      "Échelle japonaise qui mesure la finesse du gras dans la viande, de 1 (maigre) à 12 (exceptionnel). À partir de 8, on parle de persillé exceptionnel : le gras fond à la cuisson et rend la viande très tendre.",
    example: "Notre Wagyu est BMS 11, une charolaise standard se situe autour de 4 à 5.",
  },
  {
    key: "persillage",
    term: "Persillage",
    short: "Les fines veines de gras",
    definition:
      "Le persillé, c'est le gras intramusculaire visible en fines veines blanches. Plus il est fin, plus la viande reste moelleuse et goûteuse à la cuisson. Il ne faut pas le confondre avec le gras de couverture, que l'on pare.",
    example: "Une presa ibérique est très persillée ; un filet de bœuf l'est très peu.",
  },
  {
    key: "mechoui",
    term: "Méchoui",
    short: "Agneau rôti à la broche",
    definition:
      "Tradition d'Afrique du Nord reprise dans les fêtes familiales françaises : un agneau entier rôti à la broche au-dessus de braises, pendant 3 à 4 heures. Chez nous, la pièce est bridée et assaisonnée 72 heures à l'avance.",
    example: "Agneau entier de 16 à 20 kg pour 25 à 35 convives.",
  },
  {
    key: "tolerance",
    term: "Tolérance artisanale (± 5 %)",
    short: "Le poids réel n'est jamais identique au poids estimé",
    definition:
      "Une pièce découpée à la main ne pèse jamais exactement le poids demandé. Nous pesons votre commande au gramme et ajustons le prix. Vous ne paierez jamais plus de 5 % au-dessus du montant estimé indiqué : au-delà, la Maison prend la différence en charge.",
    example: "Une côte estimée 64,87 € sera facturée entre 61,63 € et 68,11 €.",
  },
];

export const mockReassuranceMessages: string[] = [
  "Livraison frigorifique Chronofresh 24/48 h · offerte dès 99 €",
  "Retrait gratuit en boutique · préparé à l'heure de votre créneau",
  "Découpé à la commande par nos artisans",
  "Note 4,8/5 — 1 240 avis vérifiés",
  "Volailles abattues sur place chaque mardi et vendredi",
];

export const mockFaq = [
  {
    id: "faq1",
    category: "Poids & prix",
    question: "Pourquoi le prix final n'est-il pas exactement celui que j'ai vu ?",
    answer:
      "Parce qu'une pièce coupée à la main ne pèse jamais exactement le poids demandé. Vous choisissez une estimation (par nombre de convives ou au poids), notre boucher pèse votre pièce au gramme, et le montant final est ajusté. La différence ne dépasse jamais 5 % : au-delà, la Maison prend la charge. Vous ne payez jamais plus de 105 % du montant estimé.",
  },
  {
    id: "faq2",
    category: "Paiement",
    question: "Qu'est-ce que les arrhes, et pourquoi me demandez-vous une somme aujourd'hui ?",
    answer:
      "Vos pièces sont découpées spécialement pour vous : si vous ne venez pas, elles ne peuvent pas être revendues. Les arrhes réservent votre découpe. Vous réglez entre 20 % et 50 % aujourd'hui, le reste au retrait, sur le poids réel. Pour un petit panier standard, vous pouvez tout régler sur place.",
  },
  {
    id: "faq3",
    category: "Retrait",
    question: "Combien de temps ma commande est-elle conservée ?",
    answer:
      "24 heures après votre créneau. Passé ce délai, nous vous appelons. Au-delà, la commande est considérée comme non retirée et les arrhes restent acquis à la Maison, car la viande a été découpée pour vous.",
  },
  {
    id: "faq4",
    category: "Livraison",
    question: "Ma viande arrive-t-elle vraiment au frais ?",
    answer:
      "Oui. Elle voyage dans une caisse isotherme avec des plaques eutectiques, à 0–4 °C, et reste à bonne température 48 h. À réception, placez-la immédiatement au réfrigérateur. Si le colis paraît abîmé, refusez-le et appelez-nous : nous relançons une préparation.",
  },
  {
    id: "faq5",
    category: "Allergènes",
    question: "Vos préparations contiennent-elles des allergènes ?",
    answer:
      "Chaque fiche produit liste les ingrédients au détail et les allergènes présents ou en traces, conformément au règlement INCO. Nos merguez contiennent de la moutarde et peuvent contenir des traces de gluten. En cas d'allergie sévère, appelez la boutique : nous vérifions le lot avec le laboratoire.",
  },
  {
    id: "faq6",
    category: "Annulation",
    question: "Puis-je annuler ma commande ?",
    answer:
      "Oui, jusqu'à 24 h avant le créneau : nous vous remboursons intégralement. Moins de 24 h avant, les arrhes restent acquis car la préparation a commencé. Les produits frais étant exclus du droit de rétractation de 14 jours (article L221-28 du Code de la consommation), les conditions ci-dessus s'appliquent.",
  },
];

export const mockHeritageMilestones = [
  { year: "1922", title: "Léon Annois ouvre son étal", text: "Sur la place du marché de Sannois, un étal de bois et une balance Roberval." },
  { year: "1968", title: "La cave de maturation", text: "Jean, le fils, creuse la cave à 1,5 °C qui sert encore aujourd'hui." },
  { year: "1994", title: "L'abattoir de volailles", text: "La famille installe son propre abattoir, à 40 m de l'atelier. Fraîcheur datée." },
  { year: "2011", title: "Trois boutiques", text: "Franconville puis Ermont rejoignent Sannois ; les trois ateliers partagent la même découpe." },
  { year: "2026", title: "La commande en ligne", text: "Hélène, quatrième génération, ouvre le comptoir numérique — même découpe, même pesée." },
];

export const mockWasteLogs: WasteLog[] = [
  { id: "w1", orderId: "CMD-2444", orderLineId: "ol-1", productName: "Gigot d'agneau du Limousin", grams: 1980, valueCents: 6732, reason: "no-show", depositRetainedCents: 3400, loggedAt: "2026-10-24T14:35:00.000Z", loggedBy: "Karim Benali", recoveryAction: "remise-50", note: "Proposé à −50 % en fin de matinée, vendu à 16h." },
  { id: "w2", orderId: "CMD-2431", orderLineId: "ol-1", productName: "Côte de bœuf maturée", grams: 1200, valueCents: 5988, reason: "late-cancellation", depositRetainedCents: 1800, loggedAt: "2026-10-11T08:20:00.000Z", loggedBy: "Antoine Roux", recoveryAction: "transformation", note: "Transformée en steaks hachés maturés, vendue le jour même." },
  { id: "w3", orderId: "CMD-2408", orderLineId: "ol-2", productName: "Merguez maison", grams: 500, valueCents: 950, reason: "quality", depositRetainedCents: 0, loggedAt: "2026-09-29T12:00:00.000Z", loggedBy: "Sabrina Lopez", recoveryAction: "perte-seche", note: "Lot trop salé, retiré de la vente." },
];

export const mockAuditLog: AuditLogEntry[] = [
  { id: "a1", at: "2026-09-02T10:12:00.000Z", actorName: "Hélène Annois", actorRole: "Propriétaire", entity: "deposit-rule", entityId: "rv-4", action: "publish", before: "Seuil R2 = 150 €", after: "Seuil R2 = 120 € · minimum 40 €", reason: "Trop de non-retraits sur les paniers 130–150 € en août." },
  { id: "a2", at: "2026-10-26T16:40:00.000Z", actorName: "Karim Benali", actorRole: "Gérant", entity: "customer", entityId: "cust-sophie", action: "override", after: "Niveau « À surveiller » conservé", reason: "Second non-retrait évité de justesse, client injoignable." },
  { id: "a3", at: "2026-10-27T07:20:00.000Z", actorName: "Antoine Roux", actorRole: "Boucher", entity: "order", entityId: "CMD-2449", action: "update", after: "Poids réel saisi : 1 340 g / 512 g", reason: "Pesée du matin." },
];

export const mockNotificationLog: NotificationLog[] = [
  { id: "n1", orderId: "CMD-2452", customerId: "cust-marie", templateKey: "order_confirmation", channel: "email", recipient: "marie.lefevre@mail.fr", sentAt: "2026-10-26T18:12:30.000Z", status: "delivered", consentBasis: "transactional" },
  { id: "n2", orderId: "CMD-2452", customerId: "cust-marie", templateKey: "order_confirmation", channel: "sms", recipient: "+33 6 12 34 56 78", sentAt: "2026-10-26T18:12:35.000Z", status: "delivered", consentBasis: "opt-in" },
  { id: "n3", orderId: "CMD-2449", customerId: "cust-marie", templateKey: "order_weighed", channel: "sms", recipient: "+33 6 12 34 56 78", sentAt: "2026-10-27T07:21:00.000Z", status: "delivered", consentBasis: "opt-in" },
  { id: "n4", orderId: "CMD-2444", customerId: "cust-sophie", templateKey: "order_no_show", channel: "email", recipient: "sophie.bernard@mail.fr", sentAt: "2026-10-24T14:36:00.000Z", status: "sent", consentBasis: "transactional" },
];
