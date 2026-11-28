import type { Order, OrderLine, OrderStatus, Payment } from "@/core/domain/orders";
import type { FulfilmentMode } from "@/core/domain/fulfilment";
import { computeDeposit } from "@/core/rules/deposit-engine";
import { mockDepositVersion } from "./rules";

/* Commandes de démonstration. Les montants d'arrhes ne sont pas saisis à la
 * main : ils sont calculés par le moteur sur la version de règles publiée,
 * exactement comme le fera le backend. */

type LineSeed = {
  productSlug: string;
  name: string;
  image?: string;
  pricePerKgCents: number;
  estimatedGrams: number;
  realGrams?: number;
  quantity?: number;
  saleMode?: "weight" | "piece" | "bundle";
  unitPriceCents?: number;
  depositClass?: "standard" | "sur-mesure" | "exception";
  leadTimeHours?: number;
  options?: { optionId: string; valueId: string; label: string }[];
  note?: string;
  badges?: string[];
};

const productMeta: Record<string, { image: string; badges: string[] }> = {
  "cote-de-boeuf-maturee-28-jours": { image: "/images/produits/cote-de-boeuf.jpg", badges: ["Maturé 28 jours"] },
  "merguez-canard": { image: "/images/produits/merguez.jpg", badges: ["Fait maison"] },
  "confit-canard-du-sud-ouest": { image: "/images/produits/confit-canard.jpg", badges: ["Confit 8 h"] },
  "magret-canard-sud-ouest": { image: "/images/produits/magret.jpg", badges: ["IGP"] },
  "gigot-agneau-limousin": { image: "/images/produits/gigot-agneau.jpg", badges: ["Sur os"] },
  "poulet-fermier-label-rouge": { image: "/images/produits/poulet-fermier.jpg", badges: ["Label Rouge"] },
  "entrecote-wagyu-bms-11": { image: "/images/produits/entrecote-wagyu.jpg", badges: ["Exception"] },
  "agneau-entier-mechoui": { image: "/images/produits/gigot-agneau.jpg", badges: ["Sur commande 72 h"] },
  "roti-de-veau-fermier": { image: "/images/produits/roti-veau.jpg", badges: ["Ficelé main"] },
  "filet-de-boeuf-charolais": { image: "/images/produits/filet-de-boeuf.jpg", badges: ["Paré main"] },
  "colis-barbecue-6-personnes": { image: "/images/produits/merguez.jpg", badges: ["−15 %"] },
};

const buildLine = (seed: LineSeed, index: number, weighedAt?: string): OrderLine => {
  const quantity = seed.quantity ?? 1;
  const meta = productMeta[seed.productSlug] ?? { image: "", badges: [] };
  const estimated =
    seed.saleMode && seed.saleMode !== "weight"
      ? (seed.unitPriceCents ?? 0) * quantity
      : Math.round((seed.pricePerKgCents * seed.estimatedGrams) / 1000) * quantity;
  const final =
    seed.realGrams !== undefined
      ? Math.round((seed.pricePerKgCents * seed.realGrams) / 1000) * quantity
      : null;
  return {
    id: `ol-${index + 1}`,
    productId: `p-${seed.productSlug}`,
    slug: seed.productSlug,
    name: seed.name,
    image: meta.image,
    saleMode: seed.saleMode ?? "weight",
    quantity,
    pricePerKgCents: seed.pricePerKgCents,
    estimatedGrams: seed.estimatedGrams,
    realGrams: seed.realGrams ?? null,
    estimatedTotalCents: estimated,
    finalTotalCents: final,
    varianceCents: final === null ? null : final - estimated,
    variancePercent:
      final === null || estimated === 0
        ? null
        : Number((((final - estimated) / estimated) * 100).toFixed(1)),
    depositClass: seed.depositClass ?? "standard",
    options: seed.options ?? [],
    note: seed.note,
    lineDepositCents: 0,
    weighedBy: seed.realGrams !== undefined ? "Antoine Roux" : undefined,
    weighedAt: seed.realGrams !== undefined ? weighedAt : undefined,
  };
};

type OrderSeed = {
  reference: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  mode: FulfilmentMode;
  storeId: string;
  storeName: string;
  slotLabel: string;
  slotDate: string;
  slotStart: string;
  status: OrderStatus;
  createdAt: string;
  lines: LineSeed[];
  tier: Parameters<typeof computeDeposit>[0]["tier"];
  channel?: "web" | "counter" | "phone";
  riskFlags?: string[];
  notes?: string;
  noShowAt?: string;
  timelineNote?: string;
};

const seedToOrder = (seed: OrderSeed): Order => {
  /* Pesée et mise à disposition s'ancrent sur le créneau de **cette** commande,
   * jamais sur une constante : une commande pesée l'avant-veille d'un retrait
   * passé et une commande pesée la veille d'un retrait à venir ne peuvent pas
   * partager le même horodatage. */
  const weighedAt = instantsAgo(weighedDaysFor(seed), 7, 20);
  const readyAt = instantsAgo(Math.min(weighedDaysFor(seed) + 1, 0), 8, 5);
  const lines = seed.lines.map((line, index) => buildLine(line, index, weighedAt));
  const estimatedTotalCents = lines.reduce((t, l) => t + l.estimatedTotalCents, 0);
  const weighed = lines.every((l) => l.realGrams !== null);
  const finalTotalCents = weighed ? lines.reduce((t, l) => t + (l.finalTotalCents ?? 0), 0) : null;

  const deposit = computeDeposit(
    {
      mode: seed.mode,
      storeId: seed.storeId,
      cartTotalCents: estimatedTotalCents,
      tier: seed.tier,
      lines: lines.map((l) => ({
        id: l.id,
        depositClass: l.depositClass,
        estimatedTotalCents: l.estimatedTotalCents,
        estimatedGrams: l.estimatedGrams ?? 0,
        quantity: l.quantity,
        leadTimeHours: {
          standard: 24, "sur-mesure": 24, exception: 48,
        }[l.depositClass],
        slug: l.slug,
        badges: productMeta[l.slug]?.badges ?? [],
      })),
      now: new Date(seed.createdAt),
    },
    mockDepositVersion,
  );

  const paidCents =
    seed.status === "pending_payment" || seed.status === "draft" ? 0 : deposit.amountCents;

  const payments: Payment[] = paidCents > 0
    ? [{
        id: `pay-${seed.reference}`,
        orderId: seed.reference,
        type: deposit.amountCents >= estimatedTotalCents ? "full" : "deposit",
        status: "captured",
        amountCents: paidCents,
        capturedCents: paidCents,
        refundedCents: 0,
        method: "card",
        provider: "stripe",
        providerRef: `pi_${seed.reference.toLowerCase()}`,
        createdAt: seed.createdAt,
      }]
    : [];

  /* Une commande emportée est soldée : le solde se règle au comptoir, à la
   * remise. Sans ce versement, une commande « Retirée » affichait « Reste à
   * régler 37,76 € » — un dû sur une marchandise déjà partie, que le comptoir
   * ne pouvait pas encaisser. Seules les commandes jamais remises (`no_show`,
   * `cancelled`) gardent un solde, et c'est au titre des arrhes retenues. */
  const handedOver = seed.status === "collected" || seed.status === "closed";
  const balanceCents = handedOver ? Math.max(0, (finalTotalCents ?? estimatedTotalCents) - paidCents) : 0;
  if (balanceCents > 0) {
    payments.push({
      id: `pay-balance-${seed.reference}`,
      orderId: seed.reference,
      type: "balance",
      status: "captured",
      amountCents: balanceCents,
      capturedCents: balanceCents,
      refundedCents: 0,
      method: "card",
      provider: "stripe",
      providerRef: `pi_${seed.reference.toLowerCase()}_bal`,
      createdAt: readyAt,
    });
  }

  return {
    id: seed.reference,
    reference: seed.reference,
    customerId: seed.customerId,
    customerName: seed.customerName,
    customerEmail: seed.customerEmail,
    customerPhone: seed.customerPhone,
    channel: seed.channel ?? "web",
    status: seed.status,
    mode: seed.mode,
    storeId: seed.storeId,
    storeName: seed.storeName,
    slotId: `slot-${seed.slotDate}-${seed.slotStart}`,
    slotLabel: seed.slotLabel,
    slotDate: seed.slotDate,
    slotStartTime: seed.slotStart,
    lines,
    estimatedTotalCents,
    finalTotalCents,
    deposit,
    payments,
    paidCents: paidCents + balanceCents,
    balanceDueCents: Math.max(0, (finalTotalCents ?? estimatedTotalCents) - paidCents - balanceCents),
    createdAt: seed.createdAt,
    updatedAt: seed.createdAt,
    preparationDueAt: `${seed.slotDate}T06:00:00.000Z`,
    weighingCompletedAt: weighed ? weighedAt : undefined,
    readyAt: seed.status === "ready" || seed.status === "collected" ? readyAt : undefined,
    noShowAt: seed.noShowAt,
    timeline: [
      { id: "tl-1", orderId: seed.reference, status: "paid_deposit", at: seed.createdAt, authorName: "Système", channel: "system", message: "Arrhes encaissés, commande transmise à l'atelier." },
      ...(seed.timelineNote
        ? [{ id: "tl-2", orderId: seed.reference, status: seed.status, at: weighedAt, authorName: "Antoine Roux", channel: "staff" as const, message: seed.timelineNote }]
        : []),
    ],
    ruleVersionId: mockDepositVersion.id,
    securityToken: `MA-${seed.reference.slice(-4)}-${(estimatedTotalCents % 9973).toString(36).toUpperCase()}`,
    qrPayload: `maison-annois://order/${seed.reference}?t=${estimatedTotalCents}`,
    notes: seed.notes,
    riskFlags: seed.riskFlags ?? [],
    channelStaffName: (seed.channel ?? "web") !== "web" ? "Sabrina Lopez" : undefined,
  };
};

/**
 * Ancre temporelle du jeu de démonstration.
 * ────────────────────────────────────────────────────────────────────────────
 * Les graines ci-dessous décrivent une **chronologie relative** : une commande
 * confirmée il y a trois jours pour un retrait dans deux jours, une commande
 * retirée hier, un rendez-vous manqué il y a une semaine. Écrites en dates
 * absolues, elles vieillissaient : au 11 novembre, le tableau de bord de la
 * cliente annonçait encore « Votre prochain retrait — samedi 31 octobre »,
 * onze jours dans le passé, et « 2 commandes en cours » sur des commandes dont
 * les créneaux étaient dépassés.
 *
 * La chronologie est donc reconstruite à chaque démarrage, ancrée sur l'instant
 * présent. L'écart entre deux dates — ce que raconte chaque scénario — est
 * conservé à l'identique ; seule l'origine du calendrier change. Le jeu reste
 * ainsi vrai en démonstration comme en recette, sans jamais coder une date.
 *
 * `ANCHOR` est figé une fois pour toutes au chargement du module : deux appels
 * à `daysFromNow()` dans la même exécution retombent sur la même origine, et
 * deux serveurs démarrés à des moments différents ne se contredisent pas au
 * sein d'une même page.
 */
const ANCHOR = new Date();

/**
 * Un instant à `days` jours de l'ancre. Les commandes étant toutes passées, le
 * décalage est négatif : l'heure d'origine est conservée, sans jamais pouvoir
 * franchir l'instant présent (`Math.min` borne à maintenant moins une minute).
 * Sans cette borne, un décalage de 0 jour à 18 h produirait une commande créée
 * « dans quatre heures » — un horodatage impossible à défendre.
 */
const instantsAgo = (days: number, hour = 10, minute = 0): string => {
  const date = new Date(ANCHOR);
  date.setDate(date.getDate() + days);
  date.setHours(hour, minute, 0, 0);
  const ceiling = ANCHOR.getTime() - 60_000;
  return new Date(Math.min(date.getTime(), ceiling)).toISOString();
};

/**
 * Combien de jours séparent la pesée du créneau de la commande. Une commande
 * pesée est prête le matin même du retrait ; une commande pesée dont le créneau
 * est passé a été pesée la veille. On ne devine pas : on lit le décalage déjà
 * porté par le statut et le créneau.
 */
const weighedDaysFor = (seed: OrderSeed): number => {
  const slot = new Date(`${seed.slotDate}T12:00:00`).getTime();
  const days = Math.round((slot - ANCHOR.getTime()) / 86_400_000);
  return days >= 0 ? days - 1 : days - 1;
};

/** Une date locale `YYYY-MM-DD` à `days` jours de l'ancre (le jour seulement). */
const dateFromNow = (days: number): string => {
  const date = new Date(ANCHOR);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
};

/**
 * « sam. 31 oct. · 10h00 – 10h30 » — reconstruit depuis la date et les heures.
 * Le libellé suit le créneau : il ne peut plus annoncer un jour que la date ne
 * dit pas. `formatSlot` existe déjà dans `core/utils` et produit exactement ce
 * format ; on ne le réimporte pas ici pour garder `mocks/data` sans dépendance
 * vers la couche noyau, qui s'appuie elle-même sur ces mocks dans les tests.
 */
const slotLabelFrom = (date: string, start: string, end: string): string => {
  const at = new Date(`${date}T12:00:00`);
  const day = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" })
    .format(at)
    .replace(/^(\w+)/, (word) => word.charAt(0).toUpperCase() + word.slice(1));
  const time = (value: string) => value.replace(":", "h").replace(/h00$/, "h");
  return `${day} · ${time(start)} – ${time(end)}`;
};

/** Même jour, sans heures : les livraisons annoncent une plage, pas un créneau. */
const dayLabelFrom = (date: string, suffix: string): string =>
  `${slotLabelFrom(date, "00:00", "23:59").split(" · ")[0]} · ${suffix}`;

const orderSeeds: OrderSeed[] = [
  {
    reference: "CMD-2452",
    customerId: "cust-marie",
    customerName: "Marie Lefèvre",
    customerEmail: "marie.lefevre@mail.fr",
    customerPhone: "+33 6 12 34 56 78",
    mode: "pickup",
    storeId: "store-sannois",
    storeName: "Boutique de Sannois",
    slotLabel: slotLabelFrom(dateFromNow(2), "10:00", "10:30"),
    slotDate: dateFromNow(2),
    slotStart: "10:00",
    status: "confirmed",
    createdAt: instantsAgo(-5, 18, 12),
    tier: "trusted",
    lines: [
      {
        productSlug: "cote-de-boeuf-maturee-28-jours",
        name: "Côte de bœuf maturée sur os",
        pricePerKgCents: 4990,
        estimatedGrams: 1300,
        depositClass: "sur-mesure",
        leadTimeHours: 24,
        options: [
          { optionId: "epaisseur", valueId: "3cm", label: "Épaisseur 3 cm" },
          { optionId: "parage", valueId: "standard", label: "Parée, ficelée" },
        ],
        note: "Bien persillée si possible, merci !",
      },
      {
        productSlug: "merguez-canard",
        name: "Merguez maison",
        pricePerKgCents: 1899,
        estimatedGrams: 600,
        leadTimeHours: 0,
        options: [{ optionId: "force", valueId: "douce", label: "Douces" }],
      },
    ],
  },
  {
    reference: "CMD-2451",
    customerId: "cust-julien",
    customerName: "Julien Mercier",
    customerEmail: "j.mercier@mail.fr",
    customerPhone: "+33 6 98 76 54 32",
    mode: "delivery",
    storeId: "store-franconville",
    storeName: "Boutique de Franconville",
    slotLabel: dayLabelFrom(dateFromNow(1), "Chronofresh matinée"),
    slotDate: dateFromNow(1),
    slotStart: "08:00",
    status: "paid_deposit",
    createdAt: instantsAgo(-4, 6, 2),
    tier: "reliable",
    lines: [
      {
        productSlug: "colis-barbecue-6-personnes",
        name: "Colis Barbecue · 6 personnes",
        pricePerKgCents: 0,
        unitPriceCents: 8900,
        saleMode: "bundle",
        estimatedGrams: 3200,
        leadTimeHours: 24,
      },
      {
        productSlug: "merguez-canard",
        name: "Merguez maison · piquantes",
        pricePerKgCents: 1899,
        estimatedGrams: 1000,
        leadTimeHours: 0,
        options: [{ optionId: "force", valueId: "piquante", label: "Piquantes" }],
      },
    ],
  },
  {
    reference: "CMD-2450",
    customerId: "cust-comptoir",
    customerName: "Le Comptoir des Halles",
    customerEmail: "achats@comptoirdeshalles.fr",
    customerPhone: "+33 1 39 47 88 20",
    mode: "delivery",
    storeId: "store-sannois",
    storeName: "Boutique de Sannois",
    slotLabel: dayLabelFrom(dateFromNow(1), "Coursier local 9h–12h"),
    slotDate: dateFromNow(1),
    slotStart: "09:00",
    status: "in_preparation",
    createdAt: instantsAgo(-5, 9, 30),
    tier: "trusted",
    channel: "phone",
    riskFlags: ["Client professionnel"],
    lines: [
      {
        productSlug: "entrecote-wagyu-bms-11",
        name: "Entrecôte Wagyu BMS 11",
        pricePerKgCents: 15000,
        estimatedGrams: 1200,
        depositClass: "exception",
        leadTimeHours: 48,
        options: [{ optionId: "epaisseur", valueId: "2cm", label: "Épaisseur 2 cm" }],
      },
      {
        productSlug: "filet-de-boeuf-charolais",
        name: "Filet de bœuf paré",
        pricePerKgCents: 7900,
        estimatedGrams: 2000,
        leadTimeHours: 24,
        options: [{ optionId: "decoupe", valueId: "tournedos", label: "Tournedos 4 cm" }],
      },
      {
        productSlug: "poulet-fermier-label-rouge",
        name: "Poulet fermier Label Rouge",
        pricePerKgCents: 1490,
        estimatedGrams: 3200,
        quantity: 2,
        leadTimeHours: 0,
        options: [{ optionId: "decoupe", valueId: "decoupe8", label: "Découpé en 8" }],
      },
    ],
    notes: "Livraison avant 9h, entrée de service rue des Halles. Facture mensuelle.",
  },
  {
    reference: "CMD-2449",
    customerId: "cust-marie",
    customerName: "Marie Lefèvre",
    customerEmail: "marie.lefevre@mail.fr",
    customerPhone: "+33 6 12 34 56 78",
    mode: "pickup",
    storeId: "store-sannois",
    storeName: "Boutique de Sannois",
    slotLabel: slotLabelFrom(dateFromNow(1), "17:00", "17:30"),
    slotDate: dateFromNow(1),
    slotStart: "17:00",
    status: "weighed",
    createdAt: instantsAgo(-6, 20, 40),
    tier: "trusted",
    timelineNote: "Pesée : 1,34 kg au lieu de 1,30 kg (+3,1 %, dans la tolérance).",
    lines: [
      {
        productSlug: "cote-de-boeuf-maturee-28-jours",
        name: "Côte de bœuf maturée sur os",
        pricePerKgCents: 4990,
        estimatedGrams: 1300,
        realGrams: 1340,
        depositClass: "sur-mesure",
        leadTimeHours: 24,
        options: [{ optionId: "epaisseur", valueId: "3cm", label: "Épaisseur 3 cm" }],
      },
      {
        productSlug: "merguez-canard",
        name: "Merguez maison",
        pricePerKgCents: 1899,
        estimatedGrams: 500,
        realGrams: 512,
        leadTimeHours: 0,
        options: [{ optionId: "force", valueId: "piquante", label: "Piquantes" }],
      },
    ],
  },
  {
    reference: "CMD-2448",
    customerId: "cust-sophie",
    customerName: "Sophie Bernard",
    customerEmail: "sophie.bernard@mail.fr",
    customerPhone: "+33 7 11 22 33 44",
    mode: "pickup",
    storeId: "store-sannois",
    storeName: "Boutique de Sannois",
    slotLabel: slotLabelFrom(dateFromNow(1), "16:00", "16:30"),
    slotDate: dateFromNow(1),
    slotStart: "16:00",
    status: "in_preparation",
    createdAt: instantsAgo(-5, 21, 15),
    tier: "watch",
    riskFlags: ["1 non-retrait en 2026", "Arrhes minimum 30 %"],
    lines: [
      {
        productSlug: "gigot-agneau-limousin",
        name: "Gigot d'agneau du Limousin",
        pricePerKgCents: 3400,
        estimatedGrams: 2000,
        leadTimeHours: 24,
        options: [{ optionId: "format", valueId: "raccourci", label: "Raccourci" }],
      },
    ],
  },
  {
    reference: "CMD-2447",
    customerId: "cust-julien",
    customerName: "Julien Mercier",
    customerEmail: "j.mercier@mail.fr",
    customerPhone: "+33 6 98 76 54 32",
    mode: "pickup",
    storeId: "store-franconville",
    storeName: "Boutique de Franconville",
    slotLabel: slotLabelFrom(dateFromNow(1), "11:30", "12:00"),
    slotDate: dateFromNow(1),
    slotStart: "11:30",
    status: "ready",
    createdAt: instantsAgo(-6, 11, 20),
    tier: "reliable",
    timelineNote: "Pesée et mise en barquette : prête au comptoir 2.",
    lines: [
      {
        productSlug: "poulet-fermier-label-rouge",
        name: "Poulet fermier Label Rouge",
        pricePerKgCents: 1490,
        estimatedGrams: 1600,
        realGrams: 1625,
        leadTimeHours: 0,
        options: [{ optionId: "decoupe", valueId: "entier", label: "Entier, ficelé" }],
      },
      {
        productSlug: "merguez-canard",
        name: "Merguez maison · piquantes",
        pricePerKgCents: 1899,
        estimatedGrams: 800,
        realGrams: 790,
        leadTimeHours: 0,
        options: [{ optionId: "force", valueId: "piquante", label: "Piquantes" }],
      },
    ],
  },
  {
    reference: "CMD-2446",
    customerId: "cust-marie",
    customerName: "Marie Lefèvre",
    customerEmail: "marie.lefevre@mail.fr",
    customerPhone: "+33 6 12 34 56 78",
    mode: "pickup",
    storeId: "store-sannois",
    storeName: "Boutique de Sannois",
    slotLabel: slotLabelFrom(dateFromNow(-3), "10:00", "10:30"),
    slotDate: dateFromNow(-3),
    slotStart: "10:00",
    status: "collected",
    createdAt: instantsAgo(-8, 9, 0),
    tier: "trusted",
    timelineNote: "Retirée à 10h07, solde réglé par carte (CB sans contact).",
    lines: [
      {
        productSlug: "roti-de-veau-fermier",
        name: "Rôti de veau fermier ficelé",
        pricePerKgCents: 3200,
        estimatedGrams: 1200,
        realGrams: 1180,
        leadTimeHours: 24,
      },
    ],
  },
  {
    reference: "CMD-2445",
    customerId: "cust-julien",
    customerName: "Julien Mercier",
    customerEmail: "j.mercier@mail.fr",
    customerPhone: "+33 6 98 76 54 32",
    mode: "delivery",
    storeId: "store-franconville",
    storeName: "Boutique de Franconville",
    slotLabel: dayLabelFrom(dateFromNow(-5), "Chronofresh matinée"),
    slotDate: dateFromNow(-5),
    slotStart: "08:00",
    status: "closed",
    createdAt: instantsAgo(-10, 14, 10),
    tier: "reliable",
    lines: [
      {
        productSlug: "colis-barbecue-6-personnes",
        name: "Colis Barbecue · 6 personnes",
        pricePerKgCents: 0,
        unitPriceCents: 8900,
        saleMode: "bundle",
        estimatedGrams: 3200,
        leadTimeHours: 24,
      },
    ],
  },
  {
    reference: "CMD-2444",
    customerId: "cust-sophie",
    customerName: "Sophie Bernard",
    customerEmail: "sophie.bernard@mail.fr",
    customerPhone: "+33 7 11 22 33 44",
    mode: "pickup",
    storeId: "store-sannois",
    storeName: "Boutique de Sannois",
    slotLabel: slotLabelFrom(dateFromNow(-5), "10:30", "11:00"),
    slotDate: dateFromNow(-5),
    slotStart: "10:30",
    status: "no_show",
    createdAt: instantsAgo(-10, 19, 0),
    tier: "watch",
    noShowAt: instantsAgo(-5, 14, 30),
    riskFlags: ["Délai de grâce dépassé", "Arrhes conservées"],
    notes: "Client non joignable (2 appels, SMS resté sans réponse).",
    timelineNote: "Non-retrait constaté à 14h30 après 4 h de délai de grâce.",
    lines: [
      {
        productSlug: "gigot-agneau-limousin",
        name: "Gigot d'agneau du Limousin",
        pricePerKgCents: 3400,
        estimatedGrams: 2000,
        realGrams: 1980,
        leadTimeHours: 24,
      },
    ],
  },
  {
    reference: "CMD-2443",
    customerId: "cust-comptoir",
    customerName: "Le Comptoir des Halles",
    customerEmail: "achats@comptoirdeshalles.fr",
    customerPhone: "+33 1 39 47 88 20",
    mode: "delivery",
    storeId: "store-sannois",
    storeName: "Boutique de Sannois",
    slotLabel: dayLabelFrom(dateFromNow(-9), "Coursier local 9h–12h"),
    slotDate: dateFromNow(-9),
    slotStart: "09:00",
    status: "cancelled",
    createdAt: instantsAgo(-13, 10, 0),
    tier: "trusted",
    notes: "Annulée par le restaurant : changement de menu. Aucun frais.",
    lines: [
      {
        productSlug: "filet-de-boeuf-charolais",
        name: "Filet de bœuf paré",
        pricePerKgCents: 7900,
        estimatedGrams: 3000,
        leadTimeHours: 24,
      },
    ],
  },
];

export const mockOrders: Order[] = orderSeeds.map(seedToOrder);
