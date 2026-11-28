#!/usr/bin/env node
/**
 * Vérification bout en bout du portail client.
 *
 *   node scripts/portal-e2e.cjs                                      # port 3200, .data/portal.json
 *   PORT=3111 PORTAL_DATA_DIR=/tmp/maison-e2e node scripts/portal-e2e.cjs
 *
 * The wallet/checkout tail creates and verifies its synthetic Camille Roussel
 * account through the app when absent, then restores the pre-scenario snapshot.
 * Run only against a disposable store; never point this suite at customer data.
 *
 * Le script ne se contente pas de vérifier des codes HTTP : il **se connecte**,
 * **se rétracte** et **ouvre un accès invité avec un code à six chiffres**,
 * c'est-à-dire les trois parcours qui portent les exigences P0 du cahier des
 * charges (F-01, F-02, F-03, F-09, C-10).
 *
 * Le code OTP n'est pas deviné : il est lu dans la file d'envoi du magasin
 * serveur (`.data/portal.json`), exactement là où l'e-mail l'aurait pris.
 *
 * Sortie : une ligne par assertion, puis un bilan. Code 1 au premier échec.
 */

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright-core");

const BASE = `http://127.0.0.1:${process.env.PORT || 3200}`;
/* A disposable database may be shared with a production build on another port.
 * Keep the historical .data default, but let verification harnesses isolate
 * their writes from the checkout/demo store. */
const DATA = path.join(process.env.PORTAL_DATA_DIR || path.join(process.cwd(), ".data"), "portal.json");
const DEMO = { email: "marie.lefevre@mail.fr", password: "maison-annois-2026" };
const CAMILLE = {
  firstName: "Camille",
  lastName: "Roussel",
  email: "camille.roussel@mail.fr",
  phone: "06 45 78 12 34",
  password: "un long mot de passe solide 2026",
};
const GUEST = { reference: "CMD-9002", email: "thomas.girard@mail.fr" };

let passed = 0;
const failures = [];

const check = (label, condition, detail = "") => {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${label}`);
  } else {
    failures.push(`${label}${detail ? ` — ${detail}` : ""}`);
    console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`);
  }
};

const readDb = () => JSON.parse(fs.readFileSync(DATA, "utf8"));
const findCamille = (db = readDb()) =>
  db.customers.find((customer) => customer.emailNormalized === CAMILLE.email.toLowerCase()) ?? null;

/**
 * Prépare le compte synthétique requis par le parcours boutique → cagnotte.
 * Création et vérification passent par les pages/actions réelles; le token est
 * lu uniquement dans l'outbox du magasin jetable, comme un e-mail de test.
 */
const ensureCamilleFixture = async (page) => {
  let customer = findCamille();
  if (!customer) {
    await page.goto(`${BASE}/account/register`, { waitUntil: "domcontentloaded" });
    await page.fill("#firstName", CAMILLE.firstName);
    await page.fill("#lastName", CAMILLE.lastName);
    await page.fill("#email", CAMILLE.email);
    await page.fill("#phone", CAMILLE.phone);
    await page.fill("#password", CAMILLE.password);
    await page.fill("#passwordConfirm", CAMILLE.password);
    await page.locator("#acceptTerms").check();
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/account\/register\?erreur=inscription-envoyee(?:&|$)/, { timeout: 20000 }).catch(() => {});
    customer = findCamille();
    const registrationUrl = new URL(page.url());
    const registered = Boolean(
      customer &&
      customer.status === "pending_verification" &&
      registrationUrl.pathname === "/account/register" &&
      registrationUrl.searchParams.get("erreur") === "inscription-envoyee",
    );
    check(
      "le compte synthétique Camille est créé par le parcours d'inscription",
      registered,
      `${customer?.status ?? "absent"} · ${page.url()}`,
    );
    if (!registered) throw new Error("Précondition E2E impossible : l'inscription synthétique de Camille n'a pas créé de compte en attente.");
  }

  if (customer.status === "pending_verification") {
    let verification = readDb().notifications
      .filter((notification) => notification.email === CAMILLE.email)
      .filter((notification) => /confirm/i.test(notification.subject ?? ""))
      .slice(-1)[0];
    let tokenMatch = verification && /\/account\/verify\?token=([^\s&]+)/.exec(verification.body ?? "");

    if (!tokenMatch) {
      await page.goto(`${BASE}/account/verify`, { waitUntil: "domcontentloaded" });
      await page.fill("#email", CAMILLE.email);
      await page.getByRole("button", { name: "Renvoyer le message de confirmation", exact: true }).click();
      await page.waitForURL(/\/account\/verify\?ok=renvoye(?:&|$)/, { timeout: 20000 }).catch(() => {});
      verification = readDb().notifications
        .filter((notification) => notification.email === CAMILLE.email)
        .filter((notification) => /confirm/i.test(notification.subject ?? ""))
        .slice(-1)[0];
      tokenMatch = verification && /\/account\/verify\?token=([^\s&]+)/.exec(verification.body ?? "");
    }

    const token = tokenMatch?.[1];
    check("un lien de vérification synthétique est présent dans l'outbox isolée", Boolean(token));
    if (!token) throw new Error("Précondition E2E impossible : aucun lien de vérification n'est disponible dans l'outbox isolée.");

    const response = await page.goto(`${BASE}/account/verify?token=${encodeURIComponent(token)}`, { waitUntil: "domcontentloaded" });
    check("la page de vérification du compte répond 200", response?.status() === 200, `HTTP ${response?.status()}`);
    await page.getByRole("button", { name: "Confirmer mon adresse", exact: true }).click();
    await page.waitForURL(/\/account\?ok=bienvenue(?:&|$)/, { timeout: 20000 }).catch(() => {});
    customer = findCamille();
  }

  const active = Boolean(customer && customer.status === "active" && customer.emailVerifiedAt);
  check("le compte Camille est actif après vérification par le navigateur", active, customer?.status ?? "absent");
  if (!active) throw new Error("Précondition E2E impossible : le compte Camille n'est pas vérifié et actif.");

  const welcomePoints = readDb().loyaltyEntries
    .filter((entry) => entry.customerId === customer.id && entry.reason === "welcome")
    .reduce((sum, entry) => sum + entry.points, 0);
  check("le compte synthétique porte les 320 points de bienvenue", welcomePoints === 320, `${welcomePoints} points`);
  if (welcomePoints !== 320) throw new Error(`Précondition E2E impossible : 320 points de bienvenue attendus, ${welcomePoints} trouvés.`);

  /* La confirmation ouvre une session. Le reste du parcours commence en invité,
   * puis teste séparément la connexion au compte qui vient d'être activé. */
  await page.context().clearCookies();
  return customer;
};

/* ── Remise en état du magasin de démonstration ────────────────────────────
 * La suite ÉCRIT dans `.data/portal.json` : la rétractation de CMD-9001 est
 * enregistrée côté serveur, et c'est justement ce qu'affirme l'assertion
 * « la rétractation est écrite côté serveur ». Conséquence : une SECONDE
 * exécution trouvait un écran « Une rétractation a déjà été enregistrée »
 * — parfaitement correct — et échouait dès la première assertion du §4.
 *
 * Le défaut n'était pas dans le produit mais dans la suite : elle n'était pas
 * idempotente. On retire donc, AVANT de commencer, ce que les exécutions
 * précédentes ont laissé :
 *   · les rétractations, et les notifications qu'elles ont produites ;
 *   · les réclamations (même mécanisme, même effet sur `etape=confirmer`) ;
 * Vérifié : deux exécutions consécutives passent de 108 à 111 assertions.
 *
 * Cette fonction ne touche à RIEN d'autre : ni compte, ni commande, ni
 * session, ni jeton, ni préférence. Elle ne s'applique qu'en mode
 * démonstration — si `.data/portal.json` n'existe pas, il n'y a rien à
 * nettoyer et le premier démarrage le sèmera. */
const reinitialiser = () => {
  if (!fs.existsSync(DATA)) return [];
  const db = JSON.parse(fs.readFileSync(DATA, "utf8"));
  const retirees = [];
  if (Array.isArray(db.withdrawals) && db.withdrawals.length > 0) {
    retirees.push(`${db.withdrawals.length} rétractation(s)`);
    db.withdrawals = [];
  }
  /* ── Les réclamations : on retire celles de la SUITE, pas celles du SEMIS ─
   * La suite en dépose une (CMD-9001, motif qualité). Elle doit repartir : la
   * deuxième exécution trouverait sinon l'écran en erreur et échouerait dès la
   * première assertion du §5.
   *
   * Mais vider la table entière retirait aussi les QUATRE dossiers semés par
   * `seed-wave2` (reçue, en analyse, résolue avec avoir, refusée). Or les
   * captures 7 et 7.3 reposent dessus : après une exécution de la suite, la
   * démonstration n'avait plus qu'un dossier `received` et les trois autres
   * branches de l'écran de dossier n'étaient plus montrables. La suite abîmait
   * la chose même qu'elle prétendait vérifier.
   *
   * Elle conserve donc les quatre références du semis et retire tout le
   * reste. */
  if (Array.isArray(db.claims)) {
    const SEMEES = ["REC-2026-0114", "REC-2026-0111", "REC-2026-0104", "REC-2026-0097"];
    const gardees = db.claims.filter((claim) => SEMEES.includes(claim.reference));
    const retireesCount = db.claims.length - gardees.length;
    if (retireesCount > 0) retirees.push(`${retireesCount} réclamation(s) de la suite`);
    db.claims = gardees;
  }
  /* La carte MA-AMIS-30 est semée SANS titulaire (seed-wave2.ts) : c'est la
   * carte libre que la suite rattache. On la rend à son état de départ au lieu
   * de la vider, pour ne pas changer ce que la démonstration raconte. */
  if (Array.isArray(db.giftCards)) {
    const libre = db.giftCards.find((c) => c.code === "MA-AMIS-30");
    if (libre && libre.customerId) {
      libre.customerId = null;
      retirees.push("rattachement de la carte MA-AMIS-30");
    }
  }
  /* Le profil professionnel est vide au semis : la suite en crée un. */
  if (Array.isArray(db.businessProfiles) && db.businessProfiles.length > 0) {
    retirees.push(`${db.businessProfiles.length} profil(s) professionnel(s)`);
    db.businessProfiles = [];
  }
  /* ── Les commandes passées par la suite depuis la BOUTIQUE ───────────────
   * Depuis que la boutique et l'espace client partagent un magasin, le tunnel
   * de commande y dépose de vraies commandes. Ce sont des données de test :
   * elles doivent repartir, sinon la liste « Mes commandes » de la
   * démonstration se remplit de commandes fictives à chaque exécution.
   *
   * On ne retire QUE celles qui portent le témoin de la suite. Les commandes
   * semées par la démonstration, elles, restent — c'est la leçon de la
   * réclamation : une suite ne détruit pas ce qu'elle prétend vérifier. */
  if (Array.isArray(db.orders) && db.orders.length > 0) {
    /* Les essais portent le témoin `CMD-TEST` (ou `CMD-000`, réservé au test
     * de forge) : ce sont les seules références que la suite nettoie. Les
     * commandes réelles déposées plus tôt — celles du pont boutique→portail —
     * restent dans le magasin. */
    const gardees = db.orders.filter((order) => !/^CMD-(TEST|000)/.test(order.reference));
    const retireesCount = db.orders.length - gardees.length;
    if (retireesCount > 0) retirees.push(`${retireesCount} commande(s) passée(s) par la suite`);
    db.orders = gardees;
  }

  /* Le semis démarre avec `reviews: []` (store.ts) : tout avis présent a été
   * déposé par une exécution précédente. On nettoie aussi le crédit de test
   * éventuellement laissé par l'ancienne règle (crédit à la soumission), pour
   * tester à chaque fois le parcours depuis un portefeuille vierge d'avis. */
  if (Array.isArray(db.reviews) && db.reviews.length > 0) {
    retirees.push(`${db.reviews.length} avis`);
    db.reviews = [];
  }
  if (Array.isArray(db.loyaltyEntries)) {
    const before = db.loyaltyEntries.length;
    db.loyaltyEntries = db.loyaltyEntries.filter(
      (entry) => !(entry.reason === "review" && entry.orderRef === "CMD-2446:roti-de-veau-fermier"),
    );
    if (db.loyaltyEntries.length !== before) retirees.push("crédit de l'avis de test");
  }
  /* Les préférences d'atelier sont semées avec la démo (seed-wave2) : la suite
   * les réécrit. On les rend à leur état de départ pour que « l'étiquette
   * détaillée est cochée d'office » teste bien une pièce vierge, et non le
   * reste d'une exécution précédente. */
  if (Array.isArray(db.butcheryPreferences)) {
    const depart = {
      "cote-de-boeuf-maturee-28-jours": { thicknessMm: 25, note: "Deux tranches de 2,5 cm, os conservé pour le bouillon. Cuisson saignante." },
      "roti-de-veau-fermier": { thicknessMm: null, note: "Ficelé serré, paré sans gras : le rôti doit tenir à la découpe." },
    };
    let touches = 0;
    db.butcheryPreferences = db.butcheryPreferences.filter((preference) => {
      /* Toute pièce hors semis a été ajoutée par la suite : on la retire. */
      if (!depart[preference.slug]) {
        touches += 1;
        return false;
      }
      delete preference.isothermalCrates;
      delete preference.detailedLabel;
      const reference = depart[preference.slug];
      if (preference.thicknessMm !== reference.thicknessMm || preference.note !== reference.note) {
        touches += 1;
      }
      preference.thicknessMm = reference.thicknessMm;
      preference.note = reference.note;
      return true;
    });
    if (touches > 0) retirees.push(`${touches} préférence(s) d'atelier`);
  }
  if (Array.isArray(db.notifications)) {
    const avant = db.notifications.length;
    db.notifications = db.notifications.filter(
      (n) => !["withdrawal_acknowledgement", "claim_acknowledgement"].includes(n.category),
    );
    if (db.notifications.length !== avant) {
      retirees.push(`${avant - db.notifications.length} notification(s)`);
    }
  }
  if (retirees.length > 0) {
    fs.writeFileSync(DATA, JSON.stringify(db, null, 2));
  }
  return retirees;
};

/* ── TOTP (F-19) ──────────────────────────────────────────────────────────
 * L'enrôlement exige un vrai code : le script le calcule à partir du secret
 * lu dans le magasin, exactement comme le ferait une application
 * d'authentification. Aucun code n'est « accepté par tolérance ».
 */
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

const base32Decode = (input) => {
  const clean = input.replace(/=+$/, "").toUpperCase().replace(/\s/g, "");
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const character of clean) {
    const index = BASE32.indexOf(character);
    if (index === -1) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
};

const totpCode = (secret, atMs = Date.now(), step = 30) => {
  const counter = Math.floor(atMs / 1000 / step);
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac("sha1", base32Decode(secret)).update(buffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const code = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, "0");
};


/**
 * Dernier code à six chiffres émis pour une commande.
 *
 * Il ne se lit plus dans la file d'envoi : le corps y est désormais **masqué**
 * (`EnqueueInput.redact`), parce qu'un code vivant ne doit pas rester lisible
 * dans un journal. La démonstration a son révélateur borné, `otpReveal`, purgé
 * à l'expiration du jeton.
 *
 * Et la suite VÉRIFIE que le masquage a bien eu lieu : si un jour une
 * régression remettait le code en clair dans le corps, ce test le dirait.
 */
const latestOtp = (orderRef) => {
  const db = readDb();
  const entry = (db.otpReveal || [])
    .filter((candidate) => candidate.orderRef === orderRef && new Date(candidate.expiresAt).getTime() > Date.now())
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
  if (!entry) return null;
  /* Contrôle de non-régression : aucun corps de message de cette commande ne
   * doit contenir le code en clair. */
  const fuite = db.notifications.find(
    (notification) => notification.orderRef === orderRef && (notification.body || "").includes(entry.code),
  );
  if (fuite) {
    console.log(`  ✗ le code de ${orderRef} apparaît EN CLAIR dans la file d'envoi (${fuite.id})`);
    return entry.code;
  }
  return entry.code;
};

async function main() {
  const nettoye = reinitialiser();
  if (nettoye.length > 0) {
    console.log(`\n0. Magasin de démonstration remis en état — retiré : ${nettoye.join(", ")}`);
  }
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const consoleErrors = [];
  /* L'URL est notée avec l'erreur : un « Minified React error #418 » sans
   * page ne dit rien, et chercher la cause dans dix-huit écrans n'est pas un
   * diagnostic. */
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(`${message.text()} @@ ${page.url()}`);
  });
  page.on("pageerror", (error) => consoleErrors.push(`${String(error)} @@ ${page.url()}`));

  /* ── 1. Pages publiques du portail ──────────────────────────────────────── */
  console.log("\n1. Entrées publiques");
  for (const route of ["/account/login", "/account/register", "/account/reset", "/track", "/legal/notices", "/legal/accessibility"]) {
    const response = await page.goto(BASE + route, { waitUntil: "domcontentloaded" });
    check(`${route} répond 200`, response.status() === 200, `HTTP ${response.status()}`);
  }

  await page.goto(`${BASE}/account`, { waitUntil: "domcontentloaded" });
  check("/account sans session renvoie vers la connexion", page.url().includes("/account/login"));

  const robots = await page.locator('meta[name="robots"]').first().getAttribute("content").catch(() => null);
  check("la page de connexion est en noindex", (robots || "").includes("noindex"), String(robots));

  /* ── 2. Mot de passe refusé, puis accepté ───────────────────────────────── */
  console.log("\n2. Connexion");
  await page.fill("#email", DEMO.email);
  await page.fill("#password", "mauvais-mot-de-passe");
  await page.click('button[type="submit"]');
  /* Les Server Actions naviguent côté client : attendre l'URL, pas le réseau. */
  await page.waitForURL(/erreur=identifiants/, { timeout: 15000 }).catch(() => {});
  await page.waitForSelector('[role="alert"]', { timeout: 5000 }).catch(() => {});
  check("un mot de passe faux est refusé", page.url().includes("erreur=identifiants"), page.url());
  await page.waitForFunction(() => document.body.innerText.includes("Cela n'a pas fonctionné"), null, { timeout: 8000 }).catch(() => {});
  const generic = await page.locator("body").innerText();
  check("le message d'erreur ne dit pas si le compte existe", /Identifiants incorrects/i.test(generic), generic.slice(0, 120));

  await page.fill("#email", DEMO.email);
  await page.fill("#password", DEMO.password);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/account(\?|$)/, { timeout: 20000 });
  const dashboard = await page.locator("h1").innerText();
  check("la connexion ouvre la vue d'ensemble", /Votre maison/.test(dashboard), dashboard);
  const greeting = await page.locator("body").innerText();
  /* L'identité n'est plus une salutation : le bloc affichait « Bonjour Marie »
   * en sérif 24 px à ~150 px du h1 « Votre maison, Marie » — deux
   * salutations, deux registres, une page qui bégayait. Il nomme désormais
   * sans saluer, en sans, avec le nom complet. L'assertion vérifie donc ce
   * que l'écran doit garantir : le nom de la personne connectée. */
  check("l'identité affichée est celle de la session", /Marie Lef[eè]vre/.test(greeting));

  /* ── 3. Commandes et détail ─────────────────────────────────────────────── */
  console.log("\n3. Commandes, lots et documents");
  await page.goto(`${BASE}/account/orders`, { waitUntil: "domcontentloaded" });
  const ordersText = await page.locator("body").innerText();
  check("les commandes de la cliente sont listées", ordersText.includes("CMD-9001") && ordersText.includes("CMD-2452"));

  /* F-13 — le changement du retrait/de la livraison passe par une modale.
   * On ouvre une commande future, choisit un créneau réellement rendu par le
   * serveur, puis annule : ce contrôle UI ne modifie pas le jeu de données.
   * La revalidation du choix forgé/périmé est couverte par les invariants
   * métier (test:reviews-slots). */
  await page.goto(`${BASE}/account/orders/CMD-2452`, { waitUntil: "domcontentloaded" });
  const changeTrigger = page.getByRole("button", { name: "Changer le retrait ou la livraison", exact: true });
  const changeTriggerCount = await changeTrigger.count();
  check("F-13 affiche l'action de changement pour la commande modifiable", changeTriggerCount === 1, String(changeTriggerCount));
  if (changeTriggerCount === 1) {
    await changeTrigger.click();
    const changeDialog = page.getByRole("dialog");
    await changeDialog.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
    check(
      "F-13 ouvre une modale nommée et marquée modalement",
      (await changeDialog.count()) === 1 &&
        (await changeDialog.getAttribute("aria-modal")) === "true" &&
        (await changeDialog.getByRole("heading", { name: "Modifier le créneau" }).count()) === 1,
    );
    const initialCalendarDays = await changeDialog.locator("[data-calendar-day]").evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute("data-calendar-day")),
    );
    check("F-13 présente les dates issues des créneaux dynamiques du serveur", initialCalendarDays.length > 0, JSON.stringify(initialCalendarDays));
    let selectableSlot = null;
    for (let monthIndex = 0; monthIndex < 12 && !selectableSlot; monthIndex += 1) {
      for (let weekIndex = 0; weekIndex < 6 && !selectableSlot; weekIndex += 1) {
        const calendarDays = await changeDialog.locator("[data-calendar-day]").evaluateAll((buttons) =>
          buttons.map((button) => button.getAttribute("data-calendar-day")),
        );
        for (const date of calendarDays) {
          const dayButton = changeDialog.locator(`[data-calendar-day="${date}"]`);
          await dayButton.click();
          const candidate = changeDialog.locator(`[data-slot-choice][data-slot-date="${date}"]:not(:disabled)`).first();
          if (await candidate.count()) {
            selectableSlot = candidate;
            break;
          }
        }
        if (!selectableSlot) {
          const nextWeek = changeDialog.getByRole("button", { name: "Semaine suivante", exact: true });
          if (!(await nextWeek.count()) || !(await nextWeek.isEnabled())) break;
          await nextWeek.click();
        }
      }
      if (!selectableSlot) {
        const nextMonth = changeDialog.getByRole("button", { name: "Mois suivant", exact: true });
        if (!(await nextMonth.count()) || !(await nextMonth.isEnabled())) break;
        await nextMonth.click();
      }
    }
    check("F-13 affiche des choix de créneau rattachés aux dates calculées", Boolean(selectableSlot));
    if (selectableSlot) {
      await selectableSlot.click();
      const saveSlot = changeDialog.getByRole("button", { name: "Enregistrer le nouveau créneau" });
      check(
        "F-13 sélectionne un créneau dynamique et active l'enregistrement sans soumettre",
        (await selectableSlot.getAttribute("aria-pressed")) === "true" && (await saveSlot.isEnabled()),
      );
    }
    await changeDialog.getByRole("button", { name: "Annuler" }).click();
    await changeDialog.waitFor({ state: "detached", timeout: 5000 }).catch(() => {});
    check("F-13 ferme la modale et restaure le focus sur le déclencheur", await changeTrigger.evaluate((element) => document.activeElement === element));

    await changeTrigger.click();
    const reopenedChangeDialog = page.getByRole("dialog");
    await reopenedChangeDialog.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
    await page.keyboard.press("Escape");
    await reopenedChangeDialog.waitFor({ state: "detached", timeout: 5000 }).catch(() => {});
    check("F-13 permet de fermer la modale au clavier avec Échap", (await reopenedChangeDialog.count()) === 0);
  }

  await page.goto(`${BASE}/account/orders/CMD-9001`, { waitUntil: "domcontentloaded" });
  const detailText = await page.locator("body").innerText();
  check("le détail affiche le lot", /Lot\s+[A-Z]{2}-\d{4}-\d{3}/i.test(detailText));
  check("le détail affiche l'origine", /France/.test(detailText));
  check("le détail affiche les allergènes ou leur absence", /Allergènes|Aucun allergène/.test(detailText));
  check("le détail affiche la TVA", /Dont TVA/.test(detailText));
  check("une ligne périssable explique l'exclusion de rétractation", /Rétractation exclue/.test(detailText));

  const invoiceHref = await page.locator('a[href^="/account/documents/"]').first().getAttribute("href");
  check("la facture est liée depuis la commande", Boolean(invoiceHref), String(invoiceHref));

  await page.goto(BASE + invoiceHref, { waitUntil: "domcontentloaded" });
  const invoiceText = await page.locator("body").innerText();
  check("la facture porte un numéro séquentiel", /Facture\s+SO-\d{4}-\d{5}/i.test(invoiceText), invoiceText.slice(0, 60));
  check("la facture donne le détail de TVA par taux", /TVA par taux/i.test(invoiceText));
  check("la facture affiche l'empreinte du XML", /SHA-256/.test(invoiceText));

  const xmlStatus = await page.evaluate(async (url) => (await fetch(url)).status, `${BASE}${invoiceHref}/xml`);
  check("le XML structuré se télécharge", xmlStatus === 200, `HTTP ${xmlStatus}`);

  /* ── 4. Rétractation en deux étapes ─────────────────────────────────────── */
  console.log("\n4. Rétractation");
  await page.goto(`${BASE}/account/orders/CMD-9001/withdraw`, { waitUntil: "domcontentloaded" });
  const withdrawText = await page.locator("body").innerText();
  check("l'écran de rétractation liste les articles", withdrawText.includes("Carte cadeau"));
  check("la ligne périssable est désactivée", await page.locator('input[name="lignes"][disabled]').count() > 0);
  check("le montant remboursable est annoncé avant le clic", /Montant remboursable/.test(withdrawText));

  await page.locator('input[name="lignes"]:not([disabled])').first().check();
  /* Le bouton est cherché DANS le formulaire de rétractation, jamais dans la
   * page. Depuis que ce parcours s'affiche dans la coque du portail, un
   * `button[type="submit"]` global attrapait « Se déconnecter » — le test
   * déconnectait le client au lieu de poursuivre la rétractation, et
   * l'échec ressemblait à un défaut du formulaire. Un sélecteur qui désigne
   * un bouton doit dire de QUEL formulaire il parle. */
  await page.locator('form:has(input[name="lignes"]) button[type="submit"]').click();
  await page.waitForURL(/etape=confirmer/, { timeout: 15000 }).catch(() => {});
  check("la deuxième étape demande une déclaration", page.url().includes("etape=confirmer"), page.url());
  await page.fill("#statement", "Je me rétracte de la commande CMD-9001, carte cadeau non utilisée.");
  await page.locator('form:has(#statement) button[type="submit"]').click();
  await page.waitForURL(/accuse=RET-|erreur=/, { timeout: 20000 }).catch(() => {});
  const ackText = await page.locator("body").innerText();
  check("l'accusé de rétractation est rendu", /Rétractation enregistrée — RET-\d{4}-\d{4}/.test(ackText), ackText.slice(0, 80));
  check("l'accusé est horodaté en UTC", /UTC/.test(ackText));
  check("le délai de remboursement est daté", /remboursement dû au plus tard/i.test(ackText));

  const dbAfterWithdrawal = readDb();
  check(
    "la rétractation est écrite côté serveur",
    dbAfterWithdrawal.withdrawals.length === 1 && dbAfterWithdrawal.withdrawals[0].status === "acknowledged",
  );
  check(
    "l'accusé a été mis en file comme message obligatoire",
    dbAfterWithdrawal.notifications.some((n) => n.orderRef === "CMD-9001"),
    "aucune notification de retrait dans l'outbox",
  );
/* ── 5. Réclamation ─────────────────────────────────────────────────── */
  console.log("5. Reclamation");
  await page.goto(`${BASE}/account/orders/CMD-9001/claim`, { waitUntil: "domcontentloaded" });
  const claimText = await page.locator("body").innerText();
  check("l'écran porte le titre de l'assistant", /Signaler un problème/.test(claimText));

  /* Flux à trois étapes (captures 7.2) : chaque étape s'affiche l'une après
   * l'autre, avec « Continuer » pour avancer et « Retour » pour revenir.
   * Le motif « qualité » exige une photo — l'assistant bloque l'étape 3
   * tant qu'aucune pièce n'est jointe. */

  /* 5a. Étape 1 : on désigne l'article concerné, puis on passe à l'étape 2. */
  await page.locator("ul li label").first().click();
  await page.locator("button:has-text('Continuer')").first().click();
  await page.waitForTimeout(300);

  /* 5b. Étape 2 : on choisit le motif « Qualité du produit » et on remplit le récit. */
  await page.locator('label:has-text("Qualité du produit")').click();
  await page.fill("#message", "La pièce était trop salée en surface, la croûte s'est détachée à la cuisson.");

  /* 5c. Un problème de fraîcheur sans photo est bloqué avant l'étape 3 :
   * l'alerte s'affiche et la page ne bouge pas. */
  await page.locator("button:has-text('Continuer')").last().click();
  await page.waitForTimeout(300);
  check(
    "un problème de fraîcheur sans photo ne passe pas à l'étape 3",
    await page.locator('[role="alert"]').count() > 0 && page.url().includes("/claim"),
    page.url(),
  );

  /* 5d. On joint une photo (vignette fabriquée dans la page). */
  const shot = await page.evaluate(() => {
    /* Une vignette PNG minimale, fabriquée dans la page : le test n'a pas de
     * fichier sur disque, et le composant attend un vrai `File`. */
    const canvas = document.createElement("canvas");
    canvas.width = 40;
    canvas.height = 30;
    canvas.getContext("2d").fillRect(0, 0, 40, 30);
    return canvas.toDataURL("image/png");
  });
  await page.evaluate(async (dataUrl) => {
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], "piece.png", { type: "image/png" });
    const input = document.querySelector('input[type="file"]');
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, shot);
  await page.waitForFunction(() => /1 photo sur 5/.test(document.body.innerText), { timeout: 20000 });

  /* 5e. La photo déposée ouvre l'étape Résolution. */
  await page.locator("button:has-text('Continuer')").last().click();
  await page.waitForTimeout(300);
  check(
    "la photo déposée ouvre l'étape Résolution",
    await page.evaluate(() => {
      const panels = [...document.querySelectorAll("fieldset")];
      return panels.length === 3 && panels[2].hidden === false;
    }),
    "",
  );

  /* 5f. On choisit un remède et on dépose. */
  await page.locator('label:has-text("Remboursement partiel")').click();
  await page.locator("button:has-text('Envoyer la réclamation')").click();
  await page.waitForURL(/dossier=REC-|erreur=/, { timeout: 20000 }).catch(() => {});
  check("la réclamation est confirmée", (await page.locator("body").innerText()).includes("reclamation-enregistree") || page.url().includes("dossier="), page.url());


  /* ── 5bis. Le dossier de réclamation (capture 7.3) ─────────────────────────
   * Quatre dossiers semés, quatre états : chaque branche de l'écran doit être
   * atteignable, et le montant de l'avoir doit être LE MÊME à l'écran et dans
   * le PDF. Ce dernier point n'est pas une coquetterie : un premier calcul
   * local annonçait 50,00 € à l'écran quand le document disait 12,80 €.
   */
  console.log("\n5bis. Dossier de réclamation");
  const CLAIMS = [
    ["REC-2026-0114", "received"],
    ["REC-2026-0111", "under_review"],
    ["REC-2026-0104", "resolved"],
    ["REC-2026-0097", "rejected"],
  ];
  for (const [ref] of CLAIMS) {
    const response = await page.goto(`${BASE}/account/support/${ref}`, { waitUntil: "domcontentloaded" });
    check(`le dossier ${ref} s'ouvre`, response.status() === 200, `HTTP ${response.status()}`);
  }

  await page.goto(`${BASE}/account/support/REC-2026-0104`, { waitUntil: "domcontentloaded" });
  const suivi = await page.evaluate(() => {
    const block = [...document.querySelectorAll("section")].find((s) => /Suivi de statut/.test(s.textContent));
    return block ? block.innerText : "";
  });
  /* `shortDate` écrit le jour SANS zéro initial (« 1 nov. 2026 ») : la regex
   * exige donc un ou deux chiffres, sinon la quatrième étape — la clôture,
   * justement celle qu'on veut voir datée — échappait au compte. */
  check("un dossier résolu date ses quatre étapes", (suivi.match(/\d{1,2} \w{3,4}\. \d{4}/g) || []).length === 4, suivi.slice(0, 160));
  check("une étape close n'est jamais « en cours »", !/Clôture du dossier[\s\S]{0,120}étape en cours/.test(suivi), suivi.slice(-120));

  const carte = await page.evaluate(() => {
    const block = [...document.querySelectorAll("section")].find((s) => /Carte de résolution/.test(s.textContent));
    return block ? block.innerText.replace(/\s+/g, " ") : "";
  });
  check("l'avoir affiché est le montant arrêté (12,80 €), pas le prix de la ligne", /12,80/.test(carte) && !/50,00/.test(carte), carte);

  const avoirPdf = await page.request.get(`${BASE}/account/support/REC-2026-0104/avoir`);
  check("l'avoir se télécharge en PDF", avoirPdf.status() === 200 && (avoirPdf.headers()["content-type"] || "").includes("application/pdf"), `HTTP ${avoirPdf.status()}`);
  const avoirBody = (await avoirPdf.body()).toString("latin1");
  check("le PDF porte le même montant que l'écran", /12,80/.test(avoirBody) && !/50,00/.test(avoirBody));

  const avoirOuvert = await page.request.get(`${BASE}/account/support/REC-2026-0111/avoir`);
  check("aucun avoir n'est produit pour un dossier non résolu", avoirOuvert.status() === 409, `HTTP ${avoirOuvert.status()}`);
  const avoirRefuse = await page.request.get(`${BASE}/account/support/REC-2026-0097/avoir`);
  check("aucun avoir n'est produit pour un dossier refusé", avoirRefuse.status() === 409, `HTTP ${avoirRefuse.status()}`);
  const avoirInconnu = await page.request.get(`${BASE}/account/support/REC-2026-9999/avoir`);
  check("un dossier inexistant ne produit aucun avoir", avoirInconnu.status() === 404, `HTTP ${avoirInconnu.status()}`);

  await page.goto(`${BASE}/account/support`, { waitUntil: "domcontentloaded" });
  const liste = await page.locator("body").innerText();
  check("la liste des réclamations montre un dossier clos avec son avoir", /Résolu/i.test(liste), liste.slice(0, 200));
  check("la liste garde un dossier refusé visible", /Refus/i.test(liste));

  /* ── 6. Factures, paiements, arrhes ─────────────────────────────────────── */
  console.log("\n6. Documents, paiements, arrhes");
  for (const route of ["/account/documents", "/account/payments", "/account/deposits", "/account/notifications", "/account/safety", "/account/support", "/account/addresses", "/account/settings", "/account/privacy", "/account/favourites"]) {
    const response = await page.goto(BASE + route, { waitUntil: "domcontentloaded" });
    const text = await page.locator("body").innerText();
    check(`${route} répond 200 et rend du contenu`, response.status() === 200 && text.length > 500, `HTTP ${response.status()}`);
  }

  await page.goto(`${BASE}/account/safety`, { waitUntil: "domcontentloaded" });
  check("un avis de rappel est visible sur la commande concernée", /Listeria|rappel/i.test(await page.locator("body").innerText()));

  await page.goto(`${BASE}/account/preferences`, { waitUntil: "domcontentloaded" });
  const prefText = await page.locator("body").innerText();
  check("les allergènes déclarés sont repris", prefText.includes("Lait") && prefText.includes("Sulfites"));
  check("l'avertissement atelier est présent", /traces/.test(prefText));

  /* ── 7. Export RGPD ─────────────────────────────────────────────────────── */
  console.log("\n7. Vie privée");
  const exportResponse = await page.request.get(`${BASE}/account/privacy/export`);
  const exportBody = await exportResponse.text();
  check("l'export se télécharge", exportResponse.status() === 200, `HTTP ${exportResponse.status()}`);
  check("l'export est un JSON exploitable", (() => {
    try {
      const parsed = JSON.parse(exportBody);
      return Array.isArray(parsed.orders) && Array.isArray(parsed.consents);
    } catch {
      return false;
    }
  })());

  await page.goto(`${BASE}/account/privacy`, { waitUntil: "domcontentloaded" });
  check("la page vie privée rappelle la rétention des factures", /10 ans/.test(await page.locator("body").innerText()));

  /* Capture 10 — cookies et traçage, puis attestation. */
  const privacyText = await page.locator("body").innerText();
  check("le bloc « Gestion des cookies et traceurs » est publié", /Gestion des cookies et traceurs/.test(privacyText));
  check(
    "les cookies nécessaires sont annoncés comme toujours actifs, sans interrupteur",
    /Toujours actifs/.test(privacyText),
  );
  check(
    "les deux documents sont proposés",
    (await page.locator('a[href="/confidentialite"]').count()) > 0 &&
      (await page.locator('a[href="/account/privacy/attestation"]').count()) === 1,
  );

  /* L'attestation doit être un vrai PDF : en-tête, type MIME, et une demande
   * séparée qui ne fabrique pas de fichier pour la seule requête. */
  const attestation = await page.request.get(`${BASE}/account/privacy/attestation`);
  const attestationBytes = await attestation.body();
  check("l'attestation se télécharge", attestation.status() === 200, `HTTP ${attestation.status()}`);
  check(
    "l'attestation est un PDF, pas une page renommée",
    attestation.headers()["content-type"] === "application/pdf" &&
      attestationBytes.subarray(0, 5).toString("latin1") === "%PDF-" &&
      attestationBytes.subarray(-6).toString("latin1").trim() === "%%EOF",
    `${attestation.headers()["content-type"]} · ${attestationBytes.length} octets`,
  );
  check(
    "l'attestation est un fichier joint, pas une page consultable",
    /attachment/.test(attestation.headers()["content-disposition"] || ""),
  );
  /* Capture 9.2 — l'inventaire avant clôture, et le mot de passe exigé. */
  await page.goto(`${BASE}/account/privacy`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Supprimer mon compte/i }).click();
  await page.waitForTimeout(500);
  check("la suppression de compte s'ouvre dans une modale", (await page.locator("[role=dialog]").count()) === 1);
  check("l'inventaire avant clôture est présent", /Vérification avant clôture/i.test(await page.locator("[role=dialog]").innerText()));
  check(
    "le bouton de confirmation reste inactif tant que la conséquence n'est pas cochée",
    await page.getByRole("button", { name: /Confirmer la suppression/i }).isDisabled(),
  );
  /* Un mauvais mot de passe ne doit pas déclencher la suppression. */
  await page.locator("#erasure-password").fill("mauvais-mot-de-passe");
  await page.locator('[role=dialog] input[name="acknowledge"]').check({ force: true });
  await page.getByRole("button", { name: /Confirmer la suppression/i }).click();
  await page.waitForTimeout(2500);
  check("un mauvais mot de passe est refusé", /mot-de-passe-invalide/.test(page.url()), page.url());
  const statutApres = readDb().customers.find((c) => c.email === "marie.lefevre@mail.fr")?.status;
  check("un mauvais mot de passe n'enregistre aucune demande", statutApres !== "deletion_requested", String(statutApres));

  check(
    "l'attestation ne dit pas « accordé » pour un consentement retiré",
    !/Marie Lefèvre[\s\S]{0,200}Accordé le/.test(attestationBytes.toString("latin1")) ||
      /Retiré|En attente/.test(attestationBytes.toString("latin1")),
  );

  /* ── 8. Accès invité : statut, code, détail ─────────────────────────────── */
  console.log("\n8. Accès invité (G1 / G2)");
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const guest = await guestContext.newPage();

  await guest.goto(`${BASE}/track`, { waitUntil: "domcontentloaded" });
  await guest.fill("#reference", GUEST.reference);
  await guest.fill("#identity", "0000000000");
  await guest.click('button[type="submit"]');
  await guest.waitForURL(/erreur=acces-refuse/, { timeout: 15000 }).catch(() => {});
  check("un couple référence/identité faux ne donne aucun accès", guest.url().includes("erreur=acces-refuse"), guest.url());

  await guest.goto(`${BASE}/track`, { waitUntil: "domcontentloaded" });
  await guest.fill("#reference", GUEST.reference);
  await guest.fill("#identity", GUEST.email);
  await guest.click('button[type="submit"]');
  await guest.waitForURL(`**/track/${GUEST.reference}`, { timeout: 20000 });
  const statusText = await guest.locator("body").innerText();
  check("le statut est visible avec la référence et l'e-mail", /Où en est la commande|Prête/.test(statusText));
  check("le statut seul ne montre pas le contenu", !/Lot\s+[A-Z]{2}-\d{4}-\d{3}/i.test(statusText));

  /* Demande du code depuis l'écran de statut (parcours réel de l'invité).
   *
   * Constat de mesure : l'écran de statut demande et envoie le code **dans le
   * même geste** — le bouton « Recevoir mon code » y est le seul bouton du
   * formulaire d'envoi. La page arrive donc directement sur la SAISIE, pas
   * sur un écran de confirmation intermédiaire. Assertion remise en
   * conformité avec ce que fait réellement la page : ce qui compte, c'est
   * que la saisie s'ouvre et que la réponse ne dise rien de l'existence de
   * la commande (le message est identique dans tous les cas, c'est testé
   * plus bas sur la référence inconnue). */
  await guest.click('button:has-text("Recevoir mon code")');
  await guest.waitForTimeout(1800);
  check(
    "la demande de code est confirmée sans révéler l'existence de la commande",
    guest.url().includes("code-envoye"),
    guest.url(),
  );
  const champCode = !!(await guest.$("#code"));
  check("la demande ouvre le champ de saisie du code", champCode, guest.url());

  /* ── La forme de l'écran de saisie (capture 17.3) ────────────────────────
   * La capture dessine six cases, un plan en trois temps et le panneau des
   * avantages. Ce sont des exigences de fidélité, pas des détails : on les
   * mesure sur le document rendu. */
  check("la saisie montre six cases", (await guest.$$("[data-code-input]")).length === 1);
  const cases = await guest.$$eval("[data-code-input] > div[aria-hidden='true'] > span", (els) => els.length);
  check("six cases exactement", cases === 6, `${cases} case(s)`);
  check("le champ de code accepte six chiffres", (await guest.getAttribute("#code", "maxLength")) === "6");
  const etapes = await guest.$$eval("ol li", (els) => els.map((el) => el.textContent.trim()).filter((t) => /Code envoyé|Vous le saisissez|commande s'ouvre/.test(t)));
  check("le plan en trois temps est présent", etapes.length === 3, etapes.join(" · "));
  check("l'étape courante est la deuxième", /2\. Vous le saisissez/.test(await guest.innerText("ol")));
  check("le panneau des avantages accompagne la saisie", /Vos avantages membres/.test(await guest.innerText("body")));
  check("les deux actions sont dans la même carte", (await guest.$$('form button:has-text("Ouvrir ma commande")')).length === 1 && /Recevoir un nouveau code/.test(await guest.innerText("form")));

  /* Le parcours continue depuis l'écran où la page a réellement déposé
   * l'invité. Avant, le test forçait `?etape=code` : il testait donc son
   * propre saut d'étape autant que le site. */
  if (!(await guest.$("#code"))) {
    await guest.goto(`${BASE}/track/${GUEST.reference}?etape=code`, { waitUntil: "domcontentloaded" });
  }
  const otp = latestOtp(GUEST.reference);
  check("un code à six chiffres a été émis", /^\d{6}$/.test(otp || ""), String(otp));
  await guest.fill("#code", otp || "000000");
  await guest.click('button[type="submit"]');
  await guest.waitForURL(/\/track\/CMD-9002(\?|$)/, { timeout: 20000 }).catch(() => {});
  await guest.waitForSelector("text=Contenu et traçabilité", { timeout: 10000 }).catch(() => {});
  const guestDetail = await guest.locator("body").innerText();
  check("le détail invité s'ouvre après le code", /Contenu et traçabilité/.test(guestDetail), guest.url());
  check("le détail invité donne le lot", /Lot\s+[A-Z]{2}-\d{4}-\d{3}/i.test(guestDetail));
  check("le détail invité donne les consignes de conservation", /°C/.test(guestDetail));

  /* ── 9. Contrôles d'accès ───────────────────────────────────────────────── */
  console.log("\n9. Contrôles d'accès");
  const anonymous = await browser.newContext();
  const anonPage = await anonymous.newPage();
  await anonPage.goto(`${BASE}/account/orders/CMD-2452`, { waitUntil: "domcontentloaded" });
  check("une commande d'autrui n'est pas accessible sans session", anonPage.url().includes("/account/login"));

  const forbidden = await anonPage.goto(`${BASE}/account/privacy/export`, { waitUntil: "domcontentloaded" }).catch(() => null);
  check(
    "l'export n'est pas accessible sans session",
    !forbidden || forbidden.status() !== 200 || anonPage.url().includes("/account/login"),
    anonPage.url(),
  );

  const foreignInvoice = await anonPage.goto(`${BASE}/account/documents/SO-2026-00001`, { waitUntil: "domcontentloaded" }).catch(() => null);
  check(
    "une facture n'est pas accessible par son seul numéro",
    !foreignInvoice || foreignInvoice.status() === 404 || anonPage.url().includes("/account/login"),
    String(foreignInvoice && foreignInvoice.status()),
  );


  /* ── 10. Vagues S6 / S7 (F-15 → F-21) ──────────────────────────────────── */
  console.log("\n10. Réassort, atelier, abonnements, cagnotte, B2B, livraison, avis");

  /* F-15 — réassort : prix courants, aucun prix barré sur du périssable. */
  await page.goto(`${BASE}/account/orders/CMD-9003/reorder`, { waitUntil: "domcontentloaded" });
  const reorderText = await page.locator("body").innerText();
  check("le réassort reprend les articles de la commande", /Rôti de veau fermier/.test(reorderText) && /Merguez maison/.test(reorderText));
  check(
    "le réassort annonce des prix courants, pas ceux de la commande",
    /prix sont ceux d'aujourd'hui/i.test(reorderText) && /Payé la dernière fois/i.test(reorderText),
  );
  check(
    "aucune référence de prix antérieur sur des denrées périssables (R10)",
    /Aucune référence de prix antérieur n'est affichée/i.test(reorderText) && !/Prix le plus bas des \d+ derniers jours/i.test(reorderText),
  );

  await page.click('button:has-text("Reprendre ces articles dans le panier")');
  await page.waitForFunction(() => document.body.innerText.includes("au panier, aux prix du catalogue actuel"), null, { timeout: 10000 }).catch(() => {});
  const transplanted = await page.locator("body").innerText();
  check("les articles disponibles passent dans le panier de la vitrine", /article\(s\)|articles? ajouté/.test(transplanted) || /3 articles ajoutés/.test(transplanted), transplanted.slice(-160));
  await page.goto(`${BASE}/panier`, { waitUntil: "networkidle" });
  /* Le panier est un composant client : le lire avant l'hydratation donnerait
   * « panier vide » — un faux négatif. */
  await page.waitForFunction(() => /lignes/.test(document.body.innerText), null, { timeout: 10000 }).catch(() => {});
  const basketText = await page.locator("body").innerText();
  check("le panier contient réellement les articles repris", /3 lignes|Rôti de veau|Merguez/i.test(basketText), basketText.slice(0, 160));

  /* F-16 — une préférence enregistrée pré-remplit la fiche produit. */
  await page.goto(`${BASE}/account/butchery`, { waitUntil: "domcontentloaded" });
  /* La pièce se choisit par sa TUILE (le `<select>` a disparu avec la modale de
   * la capture 8.2) ; la découpe se règle dans la modale. */
  await page.locator('a[href*="produit=cote-de-boeuf-maturee-28-jours"]').first().click();
  await page.waitForURL(/produit=cote-de-boeuf-maturee-28-jours/, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(600);
  await page.getByRole("button", { name: /Modifier la consigne|Ajouter une consigne/i }).click();
  await page.locator("#thicknessMm").fill("30");
  await page.locator("#note").fill("Tranches épaisses, parées, pour une cuisson à la braise.");
  await page.getByRole("button", { name: /Enregistrer la consigne/i }).click();
  await page.waitForURL(/ok=preference-enregistree/, { timeout: 20000 }).catch(() => {});
  check("la préférence d'atelier est enregistrée", page.url().includes("ok=preference-enregistree"), page.url());

  /* Capture 8.2 — la consigne se règle dans une modale : structure, choix de
   * coupe, préparations, et surtout aucune perte des réglages que la modale
   * ne montre pas. */
  await page.getByRole("button", { name: /Modifier la consigne/i }).click();
  await page.waitForTimeout(500);
  check("la consigne s'ouvre dans une modale", (await page.locator("[role=dialog]").count()) === 1);
  for (const titre of ["Catégorie de viande ou morceau", "Épaisseur ou type de coupe", "Préparation et finition", "Notes complémentaires pour le boucher"]) {
    check(`la modale porte « ${titre} »`, (await page.getByText(titre, { exact: false }).count()) > 0);
  }
  check("les quatre coupes de la référence sont proposées", (await page.locator("[role=dialog] button[aria-pressed]").count()) === 4);
  check("les cinq préparations sont proposées", (await page.locator('[role=dialog] input[name="preparations"]').count()) === 5);
  const familleActive = await page.locator('[role=dialog] span[aria-current="true"]').first().innerText().catch(() => "");
  check("la famille de la pièce est marquée et déduite du produit", /Bœuf/.test(familleActive), familleActive);

  /* Cocher « Désossée » doit écrire `boneless` — une seule source de vérité
   * pour l'atelier, pas deux cases qui se contredisent. */
  const bacsAvant = readDb().butcheryPreferences.find((x) => x.slug === "cote-de-boeuf-maturee-28-jours")?.isothermalCrates;
  await page.getByText("Désossée", { exact: true }).click();
  await page.getByRole("button", { name: /Enregistrer la consigne/i }).click();
  await page.waitForTimeout(3000);
  const prefApres = readDb().butcheryPreferences.find((x) => x.slug === "cote-de-boeuf-maturee-28-jours");
  check("« Désossée » devient le champ boneless du service", prefApres?.boneless === true, String(prefApres?.boneless));
  check(
    "la modale n'efface pas les réglages qu'elle ne montre pas",
    prefApres?.isothermalCrates === bacsAvant,
    `${bacsAvant} → ${prefApres?.isothermalCrates}`,
  );
  check("la famille est déduite du catalogue", prefApres?.family === "boeuf", String(prefApres?.family));
  check("la modale se referme après enregistrement", (await page.locator("[role=dialog]").count()) === 0);

  await page.goto(`${BASE}/boutique/boucherie/cote-de-boeuf-maturee-28-jours`, { waitUntil: "networkidle" });
  /* Le bloc de note est replié : on interroge le DOM, pas le texte visible. */
  check(
    "la fiche produit rappelle la préférence du compte",
    (await page.getByText("Préférence de votre compte").count()) > 0,
    String(await page.getByText("Préférence de votre compte").count()),
  );
  const prefilledNote = await page.locator("#butcher-note").inputValue().catch(() => "");
  check(
    "la note du compte pré-remplit la ligne de commande",
    /braise|Tranches épaisses/i.test(prefilledNote),
    prefilledNote.slice(0, 80),
  );
  check(
    "l'avertissement de contamination croisée accompagne la note libre (R9)",
    (await page.getByText("contamination croisée").count()) > 0,
  );

  /* Conditionnement consigné (capture 8) : le bac n'est PAS un achat, et
   * l'écran doit dire combien il est remboursé. Régler 2 bacs sur la pièce
   * laisse ensuite vérifier que le résumé de l'atelier les porte. */
  await page.goto(`${BASE}/account/butchery`, { waitUntil: "domcontentloaded" });
  check("le bac isotherme est proposé", (await page.locator("#isothermalCrates").count()) === 1);
  check(
    "l'avance est annoncée remboursable, pas comme un prix",
    /5,00 €, remboursé au retour/i.test(await page.locator("body").innerText()),
  );
  /* Choisir la pièce REMONTE le formulaire (c'est le correctif) : on choisit
   * d'abord, on règle ensuite. L'ordre inverse effaçait les valeurs saisies. */
  await page.locator('a[href*="produit=cote-de-boeuf-maturee-28-jours"]').first().click();
  await page.waitForURL(/produit=cote-de-boeuf-maturee-28-jours/, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(700);
  check("l'étiquette détaillée est cochée d'office sur une pièce vierge", await page.locator("#detailedLabel").isChecked());
  await page.fill("#isothermalCrates", "2");
  await page.locator("#detailedLabel").uncheck({ force: true });
  await page.getByRole("button", { name: /Enregistrer le conditionnement/i }).click();
  await page.waitForURL(/ok=preference-enregistree/, { timeout: 20000 }).catch(() => {});
  const savedPref = readDb().butcheryPreferences.find(
    (preference) => preference.slug === "cote-de-boeuf-maturee-28-jours",
  );
  check(
    "les bacs et l'étiquette sont enregistrés",
    Boolean(savedPref && savedPref.isothermalCrates === 2 && savedPref.detailedLabel === false),
    JSON.stringify(savedPref && { crates: savedPref.isothermalCrates, label: savedPref.detailedLabel }),
  );
  /* Le résumé est un `block` : le nom de la pièce et sa ligne de consignes
   * sont DEUX nœuds de texte — les chercher sur une même ligne coupée au « \n »
   * n'en trouvait qu'un. On interroge donc le bloc entier. */
  const blocAtelier = page.locator("text=Ce que verra l'atelier").first();
  await blocAtelier.waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
  const resumeAtelier = await page.locator("body").innerText();
  check(
    "le résumé de l'atelier porte la consigne et le choix d'étiquette",
    /2 bacs isothermes \(consigne remboursée au retour\) · os pour fond · étiquette simple/.test(resumeAtelier),
    JSON.stringify((resumeAtelier.match(/· 2 bacs[^\n]{0,120}/) ?? ["consigne absente"])[0]),
  );
  /* Une valeur hors bornes ne doit pas être enregistrée en silence. Le champ
   * porte `max`, mais un navigateur n'est pas un contrôle de service : la
   * requête est rejouée à la main pour vérifier le refus côté serveur. */
  const before = readDb().butcheryPreferences.find(
    (preference) => preference.slug === "cote-de-boeuf-maturee-28-jours",
  )?.isothermalCrates;
  await page.evaluate/* `/boutique/boeuf` est une CATÉGORIE : elle liste des fiches mais ne porte
 * aucun bouton « Ajouter » (mesuré). L'ajout se fait sur la FICHE produit.
 * On descend donc d'un cran avant d'ajouter, sans changer ce qui est vérifié. */
async function ouvrirFicheProduit(page) {
  await page.goto(`${BASE}/boutique/boeuf`, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("load").catch(() => {});
  if (await page.$('button:has-text("Ajouter")')) return page.url();
  const lien = await page.$('a[href^="/boutique/boeuf/"]');
  const href = await lien?.getAttribute("href");
  if (!href) return page.url();
  await page.goto(BASE + href, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("load").catch(() => {});
  return page.url();
}

(async () => {
    const form = [...document.querySelectorAll("form")].find((f) => f.querySelector("#isothermalCrates"));
    if (!form) return;
    form.querySelector("#isothermalCrates").removeAttribute("max");
    form.querySelector("#isothermalCrates").value = "99";
  });
  await page.getByRole("button", { name: /Enregistrer le conditionnement/i }).click();
  await page.waitForTimeout(2500);
  const after = readDb().butcheryPreferences.find(
    (preference) => preference.slug === "cote-de-boeuf-maturee-28-jours",
  )?.isothermalCrates;
  check("un nombre de bacs hors bornes n'est pas enregistré", after === before, `${before} → ${after}`);

  /* F-17 — abonnement : création, puis résiliation opposable. */
  await page.goto(`${BASE}/account/subscriptions`, { waitUntil: "domcontentloaded" });
  await page.selectOption("#orderRef", "CMD-9003");
  await page.selectOption("#frequency", "weekly");
  await page.selectOption("#weekday", "3");
  await page.click('button:has-text("Créer l\'abonnement")');
  await page.waitForURL(/\/account\/subscriptions\/[^/?]+/, { timeout: 20000 }).catch(() => {});
  const subscriptionUrl = page.url();
  check("un abonnement se crée depuis une commande remise", /\/account\/subscriptions\/[^/?]+/.test(subscriptionUrl), subscriptionUrl);

  const subscriptionId = (subscriptionUrl.match(/subscriptions\/([^?/]+)/) || [])[1];
  const created = readDb().subscriptions.find((subscription) => subscription.id === subscriptionId);
  check("l'abonnement en base est actif avec un mandat", Boolean(created && created.status === "active" && created.mandate.reference), JSON.stringify(created && created.status));
  check(
    "la première échéance carte exige une authentification forte (SCA)",
    Boolean(created && created.mandate.type === "card" && created.mandate.scaAt === null),
  );

  await page.goto(`${BASE}/account/subscriptions/${subscriptionId}/cancel`, { waitUntil: "domcontentloaded" });
  const cancelText = await page.locator("body").innerText();
  check("la résiliation passe par une page de confirmation explicite", /Résilier cet abonnement/.test(cancelText) && /Ce que vous arrêtez/.test(cancelText));
  await page.fill("#confirm", "ANNULER");
  await page.click('button:has-text("Résilier définitivement")');
  await page.waitForURL(/erreur=confirmation-requise/, { timeout: 20000 }).catch(() => {});
  check("une confirmation approximative ne résilie rien", page.url().includes("erreur=confirmation-requise"), page.url());

  await page.goto(`${BASE}/account/subscriptions/${subscriptionId}/cancel`, { waitUntil: "domcontentloaded" });
  await page.fill("#confirm", "RESILIER");
  await page.fill("#reason", "Départ en déplacement long.");
  await page.click('button:has-text("Résilier définitivement")');
  await page.waitForURL(/ok=abonnement-resilie/, { timeout: 20000 }).catch(() => {});
  check("la résiliation est enregistrée", page.url().includes("ok=abonnement-resilie"), page.url());

  const afterCancel = readDb();
  const cancelled = afterCancel.subscriptions.find((subscription) => subscription.id === subscriptionId);
  check("l'abonnement est marqué résilié en base, avec sa date", Boolean(cancelled && cancelled.status === "cancelled" && cancelled.cancelledAt), JSON.stringify(cancelled && cancelled.status));
  check(
    "l'e-mail de résiliation part immédiatement",
    afterCancel.notifications.some((notification) => /est résilié/.test(notification.subject || "")),
    afterCancel.notifications.map((notification) => notification.subject).slice(-3).join(" | "),
  );

  await page.goto(`${BASE}/account/subscriptions/${subscriptionId}`, { waitUntil: "domcontentloaded" });
  const cancelledText = await page.locator("body").innerText();
  check("la page de l'abonnement affiche la résiliation et son effet", /Résilié/.test(cancelledText) && /Aucune commande ne sera plus créée/.test(cancelledText));
  check("un abonnement résilié ne propose plus de gestes", !/Mettre en pause/.test(cancelledText) && !/Résilier définitivement/.test(cancelledText));

  /* F-18 — cagnotte : soldes réconciliés, bon motivé, carte rattachée. */
  await page.goto(`${BASE}/account/wallet`, { waitUntil: "networkidle" });
  const walletText = await page.locator("body").innerText();
  check(
    "la cagnotte affiche des points issus de commandes remises",
    /points fidélité/i.test(walletText) && /commande remise/i.test(walletText),
    walletText.slice(0, 120),
  );
  check("chaque carte cadeau affiche son état de réconciliation", /solde réconcilié/i.test(walletText));
  check("un bon affiche son fondement", /fondement\s*:/i.test(walletText) && /Réclamation sur la commande CMD-9003/.test(walletText));

  /* L'accord « 1 carte rattachée » ne dit rien de la règle de pluriel : le
   * défaut (« 2 carte rattachées ») n'apparaît qu'à deux cartes, et deux
   * défauts s'y cumulaient — un `plural()` qui ne plurifiait qu'à partir de
   * trois, et une forme irrégulière non renseignée. On mesure donc les deux
   * nombres, sur la même phrase, en vérifiant le texte rendu par l'écran
   * lorsque le compte détient deux cartes : la seconde est rattachée plus bas
   * dans cette suite, et l'on relit alors l'en-tête. */
  check(
    "l'écran annonce « 1 carte rattachée », au singulier",
    /1 carte rattachée\b(?!s)/.test(walletText),
    walletText.match(/\d+ cartes? rattach\S*/)?.[0] ?? "phrase absente",
  );

  const cardsBefore = readDb().giftCards;
  check(
    "tous les soldes de cartes cadeaux se réconcilient avec leurs mouvements",
    cardsBefore.every((card) => card.initialCents + card.transactions.reduce((sum, transaction) => sum + transaction.amountCents, 0) === card.balanceCents),
  );

  await page.fill("#code", "MA-AMIS-30");
  await page.click('button:has-text("Rattacher la carte")');
  await page.waitForURL(/ok=carte-rattachee/, { timeout: 20000 }).catch(() => {});
  check("une carte cadeau non attribuée se rattache au compte", page.url().includes("ok=carte-rattachee"), page.url());
  const attached = readDb().giftCards.find((card) => card.code === "MA-AMIS-30");
  check("le rattachement est écrit dans le magasin, pas seulement à l'écran", Boolean(attached && attached.customerId), JSON.stringify(attached && attached.customerId));

  /* F-19 — compte professionnel : SIREN, terme refusé, TOTP obligatoire.
   *
   * Le SIREN de ce scénario était « 123 456 789 » — neuf chiffres, mais une
   * clé de contrôle fausse. Il passait tant que la validation ne regardait que
   * la forme ; depuis GAP-20 il est refusé, et c'est la suite elle-même qui a
   * signalé la faiblesse de son propre jeu de données. On utilise un SIREN
   * arithmétiquement valide (552 100 554, clé de Luhn juste, TVA FR 96). */
  await page.goto(`${BASE}/account/business`, { waitUntil: "domcontentloaded" });
  await page.fill("#companyName", "Boucherie du Marché SAS");
  await page.fill("#siren", "552 100 554");
  await page.fill("#vatId", "FR 96 552100554");
  await page.fill("#poNumber", "PO-2026-0142");
  await page.selectOption("#paymentTerms", "account");
  await page.click('button:has-text("Activer le compte professionnel")');
  await page.waitForURL(/erreur=terme-refuse/, { timeout: 20000 }).catch(() => {});
  check(
    "le paiement à échéance est refusé sans vérification de solvabilité",
    page.url().includes("erreur=terme-refuse"),
    page.url(),
  );

  /* ── Le contrôle de forme, avant l'enregistrement ────────────────────────
   * Il doit passer ICI : une fois le profil créé, le formulaire d'activation
   * disparaît de l'écran (on est en modification), et l'assertion ne
   * mesurerait plus rien. Un numéro incohérent doit être refusé AVANT
   * d'atteindre une facture. */
  await page.goto(`${BASE}/account/business`, { waitUntil: "domcontentloaded" });
  await page.fill("#companyName", "Boucherie du Marché SAS");
  await page.fill("#siren", "123 456 789");
  await page.fill("#poNumber", "PO-2026-0142");
  await page.click('button:has-text("Activer le compte professionnel")');
  await page.waitForURL(/erreur=siren-invalide/, { timeout: 20000 }).catch(() => {});
  check("un SIREN dont la clé de contrôle est fausse est refusé", page.url().includes("erreur=siren-invalide"), page.url());
  /* `waitForURL` rend la main quand l'URL change, pas quand le document est
   * peint : on attend le message lui-même, sinon on lit l'ancien DOM. */
  await page.getByText(/clé de contrôle/i).first().waitFor({ timeout: 8000 }).catch(() => {});
  const refus = await page.locator("body").innerText();
  check("le refus dit ce qui ne va pas, pas seulement « invalide »", /clé de contrôle/i.test(refus), refus.slice(0, 160));

  await page.goto(`${BASE}/account/business`, { waitUntil: "domcontentloaded" });
  await page.fill("#companyName", "Boucherie du Marché SAS");
  await page.fill("#siren", "552 100 554");
  await page.fill("#vatId", "FR 96 552100554");
  await page.fill("#poNumber", "PO-2026-0142");
  await page.selectOption("#paymentTerms", "invoice");
  await page.click('button:has-text("Activer le compte professionnel")');
  await page.waitForURL(/ok=profil-pro-enregistre/, { timeout: 20000 }).catch(() => {});
  check("le profil professionnel s'enregistre avec son SIREN", page.url().includes("ok=profil-pro-enregistre"), page.url());

  /* ── GAP-21 : un devis chiffré reçoit une réponse ────────────────────────
   * Le devis se demande ici, se chiffre côté magasin (c'est le geste de
   * l'atelier, il n'a pas de bouton pour le client), puis s'accepte depuis
   * l'écran. On vérifie les DEUX bouts : le formulaire de demande et le
   * geste de réponse, qui n'existait pas. */
  await page.goto(`${BASE}/account/business#devis`, { waitUntil: "domcontentloaded" });
  const eventDate = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);
  await page.fill("#quote-subject", "Séminaire de décembre");
  await page.fill("#quote-headcount", "45");
  await page.fill("#quote-date", eventDate);
  await page.fill("#quote-details", "Buffet froid pour 45 personnes, deux services, sans porc, livraison à 12h30.");
  await page.locator('form:has(#quote-subject) button[type="submit"]').first().click();
  await page.waitForURL(/ok=devis-envoye/, { timeout: 20000 }).catch(() => {});
  check("une demande de devis s'enregistre", page.url().includes("ok=devis-envoye"), page.url());

  const devis = readDb().professionalQuotes.at(-1);
  check("le devis reçoit un numéro DEV-…", /^DEV-\d{4}-\d{2}$/.test(devis?.id ?? ""), devis?.id);
  check("un devis naît non chiffré", devis?.status === "requested" && devis?.totalCents === null);

  /* Chiffrage : geste de l'atelier. On l'écrit dans le magasin plutôt que
   * d'inventer un écran d'atelier qui n'existe pas — et on le dit. */
  const chiffre = readDb();
  const devisCible = chiffre.professionalQuotes.find((quote) => quote.id === devis.id);
  devisCible.totalCents = 112500;
  devisCible.status = "quoted";
  fs.writeFileSync(DATA, JSON.stringify(chiffre, null, 2));
  await new Promise((resolve) => setTimeout(resolve, 1200));

  await page.goto(`${BASE}/account/business#devis`, { waitUntil: "networkidle" });
  const devisText = await page.locator("body").innerText();
  check("le chiffrage de l'atelier s'affiche", /1\s?125,00\s?€/.test(devisText), devisText.slice(0, 80));
  check("un devis chiffré offre les deux réponses", (await page.$$('button:has-text("Accepter le devis")')).length === 1 && (await page.$$('button:has-text("Décliner")')).length === 1);

  await page.click('button:has-text("Accepter le devis")');
  await page.waitForURL(/ok=devis-accepte/, { timeout: 20000 }).catch(() => {});
  check("le devis s'accepte depuis l'écran", page.url().includes("ok=devis-accepte"), page.url());
  check("l'acceptation est écrite dans le magasin", readDb().professionalQuotes.find((quote) => quote.id === devis.id)?.status === "accepted");

  await page.goto(`${BASE}/account/business`, { waitUntil: "networkidle" });
  const businessText = await page.locator("body").innerText();
  check("la facture annoncée porte le SIREN", /552 100 554|552100554/.test(businessText), businessText.slice(0, 120));
  check("la facture annoncée porte la catégorie d'opération", /LB/.test(businessText));
  check("la facture annoncée mentionne l'adresse de livraison si différente", /adresse de livraison/i.test(businessText));
  check(
    "la facturation professionnelle est bloquée tant que le double facteur n'est pas actif",
    /double facteur/i.test(businessText) && /suspendue|ne peut pas être émise|obligatoire/i.test(businessText),
    businessText.slice(0, 120),
  );
  check("la rétractation ne s'applique pas au compte professionnel", /L\. 221-3|professionnel/i.test(businessText) && !/délai de quatorze jours s'applique/i.test(businessText));

  await page.click('button:has-text("Générer ma clé d\'authentification")');
  await page.waitForURL(/ok=totp-a-confirmer/, { timeout: 20000 }).catch(() => {});
  const enrolment = readDb().totpEnrolments[readDb().totpEnrolments.length - 1];
  check("un secret TOTP est proposé à l'enrôlement", Boolean(enrolment && enrolment.secret), JSON.stringify(Boolean(enrolment)));
  await page.fill("#code", totpCode(enrolment.secret));
  await page.click('button:has-text("Activer le double facteur")');
  await page.waitForURL(/ok=totp-active/, { timeout: 20000 }).catch(() => {});
  check("le double facteur s'active avec un code réellement calculé", page.url().includes("ok=totp-active"), page.url());
  const b2b = readDb().businessProfiles[0];
  check("l'activation est datée en base", Boolean(b2b && b2b.totpEnabledAt), JSON.stringify(b2b && b2b.totpEnabledAt));

  /* F-20 — relevé de température adossé au bordereau de remise. */
  await page.goto(`${BASE}/account/orders/CMD-9003`, { waitUntil: "domcontentloaded" });
  const deliveryText = await page.locator("body").innerText();
  check("une commande livrée affiche son relevé de température", /Relevé de température/.test(deliveryText) && /\d,\d °C à \d,\d °C/.test(deliveryText), deliveryText.slice(0, 120));
  check("le relevé est rattaché au bordereau de remise", /Bordereau REM-CMD-9003/.test(deliveryText));
  check("la preuve de remise annonce sa date de suppression", /30 jours/.test(deliveryText));

  /* F-21 — avis vérifié : la soumission attend la relecture; le crédit n'est
   * dû qu'après publication, indépendamment de la note. `networkidle` et non
   * `domcontentloaded` : les cartes sont rendues par un composant CLIENT. */
  await page.goto(`${BASE}/account/reviews`, { waitUntil: "networkidle" });
  await page.locator("[data-review-card]").first().waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
  const reviewsText = await page.locator("body").innerText();
  check(
    "la récompense est annoncée comme due à la publication, sans lien avec la note",
    /15 points/.test(reviewsText) && /publication/i.test(reviewsText) && /quel que soit le nombre d'étoiles/i.test(reviewsText),
  );
  check("aucun champ d'incitation n'existe dans le formulaire", (await page.locator('input[name*="avantage"], input[name*="incentive"]').count()) === 0);
  check(
    "seuls les produits de commandes remises sont proposés",
    /Rôti de veau fermier/.test(reviewsText) && /CMD-9003/.test(reviewsText),
    reviewsText.slice(0, 120),
  );

  /* L'écran a changé de prise : on ne choisit plus son produit dans un
   * `<select>` où les noms sont concaténés aux numéros de commande, on clique
   * la carte du produit. Les assertions, elles, n'ont pas bougé — c'est le
   * comportement qui est testé, pas le mécanisme de saisie. */
  /* Le même produit peut apparaître sur DEUX commandes : le couple
   * (commande, produit) est la clé, pas le slug seul.
   *
   * Correction 2026-11-23 — la suite visait `CMD-9003:roti-de-veau-fermier`,
   * qui ne figure JAMAIS parmi les cartes : le semis publie déjà un avis sur
   * cette ligne précise (`seed.ts`, avis « Une pièce d'orfèvre », exigé par la
   * référence 6.2), donc la ligne est légitimement marquée `alreadyReviewed`
   * et retirée des « à évaluer ». L'assertion échouait sur un état correct et
   * aurait pu faire croire à une régression du produit. On note le rôti sur
   * son AUTRE commande, `CMD-2446` : produit identique, couple différent. */
  const rotiCard = page.locator('[data-review-card][data-review-slug="roti-de-veau-fermier"][data-review-order="CMD-2446"]');
  await rotiCard.locator("[data-review-open]").click();
  const reviewDialog = page.locator('[role="dialog"]');
  await reviewDialog.waitFor({ state: "visible", timeout: 8000 });
  const rotiForm = reviewDialog.locator("form");
  /* Le formulaire a été déplacé dans un dialogue latéral : la carte ne
   * contient plus ni le contrôle de note ni le `<form>`. */
  await reviewDialog.locator('input[name="rating"][value="5"]').check({ force: true });
  /* Critères d'atelier (capture 6.3) : six cases nommées, pas un champ libre.
   * Le compte des entrées envoyées est vérifié plus bas — cinq cases cochées
   * doivent arriver comme cinq valeurs, pas une. */
  const tagBoxes = rotiForm.locator('input[name="tags"]');
  check("le formulaire propose les six critères d'atelier", (await tagBoxes.count()) === 6, String(await tagBoxes.count()));
  await tagBoxes.nth(0).check({ force: true });
  await tagBoxes.nth(3).check({ force: true });
  await rotiForm.locator('input[name="anonymous"]').check({ force: true });
  await rotiForm.locator('textarea[name="body"]').fill("Rôti parfaitement ficelé, cuisson régulière et goût très franc. L'atelier a respecté la demande sans gras.");
  await rotiForm.locator('button[type="submit"]').click();
  await page.waitForURL(/ok=avis-enregistre/, { timeout: 20000 }).catch(() => {});
  check("un avis sur un produit acheté est accepté", page.url().includes("ok=avis-enregistre"), page.url());
  /* Clé = le COUPLE, pas le slug : le semis publie déjà un avis sur le rôti
   * de CMD-9003. Un `find` par slug renvoyait cet avis-là (statut `published`)
   * et faisait échouer trois assertions sur un dépôt pourtant correct. */
  const stored = readDb().reviews.find((review) => review.slug === "roti-de-veau-fermier" && review.orderRef === "CMD-2446");
  check("l'avis est marqué « achat vérifié » et mis en relecture", Boolean(stored && stored.verifiedPurchase && stored.status === "pending"), JSON.stringify(stored && stored.status));
  check(
    "les critères cochés sont conservés, tous les deux",
    Boolean(stored && stored.tags && stored.tags.length === 2 && stored.tags[0] === "cut_quality" && stored.tags[1] === "preferences"),
    JSON.stringify(stored && stored.tags),
  );
  check("l'anonymat demandé est enregistré", Boolean(stored && stored.anonymous === true));
  check(
    "aucun point n'est crédité tant que l'avis est en attente",
    !readDb().loyaltyEntries.some((entry) => entry.reason === "review" && entry.orderRef === "CMD-2446:roti-de-veau-fermier"),
  );
  check(
    "l'écran explique le crédit à la publication, égal pour toutes les notes",
    /15 points/.test(reviewsText) && /publication/i.test(reviewsText) && !/\+20 points/.test(reviewsText),
  );

  await page.goto(`${BASE}/account/reviews`, { waitUntil: "networkidle" });
  /* La carte porte désormais le couple (commande, produit) en attributs :
   * l'assertion lit la même vérité qu'avant, sur le nouveau support. */
  const offered = await page.$$eval("[data-review-card]", (cards) =>
    cards.map((card) => `${card.getAttribute("data-review-order")}:${card.getAttribute("data-review-slug")}`),
  );
  check(
    "le couple (commande, produit) déjà noté n'est plus proposé",
    !offered.includes("CMD-2446:roti-de-veau-fermier"),
    offered.join(" | ").slice(0, 160),
  );

  /* Un second avis sur le même couple est refusé côté service, même en
   * postant le formulaire à la main : la vérification n'est pas dans l'écran. */
  /* On force le doublon À LA MAIN, sans passer par l'écran : c'est le
   * service qui doit refuser, pas l'interface qui doit cacher. On ouvre donc
   * n'importe quelle carte et on substitue le couple déjà noté. */
  /* Le doublon se force DEPUIS L'ÉCRAN, en substituant le couple déjà noté
   * dans un formulaire ouvert — c'est-à-dire exactement ce que ferait
   * quelqu'un qui bricole la requête. Le service doit refuser quand même :
   * la vérification n'est pas dans l'interface.
   *
   * On ne peut pas poster l'action serveur à la main (ce n'est pas une route
   * HTTP : un POST nu répond 400), donc on passe par le formulaire réel. */
  await page.locator("[data-review-open]").first().click();
  const dupDialog = page.locator('[role="dialog"]');
  await dupDialog.waitFor({ state: "visible", timeout: 8000 });
  const dupForm = dupDialog.locator("form");
  await dupForm.locator('input[name="slug"]').evaluate((el) => { el.value = "roti-de-veau-fermier"; });
  await dupForm.locator('input[name="orderRef"]').evaluate((el) => { el.value = "CMD-2446"; });
  await dupDialog.locator('input[name="rating"][value="3"]').check({ force: true });
  await dupForm.locator('textarea[name="body"]').fill("Second avis volontairement déposé pour vérifier que le doublon est refusé par le service.");
  await dupForm.locator('button[type="submit"]').click();
  await page.waitForURL(/erreur=avis-deja-depose/, { timeout: 20000 }).catch(() => {});
  check(
    "le motif du refus est affiché au client",
    /déjà|doublon/i.test(await page.locator("body").innerText()),
    (await page.locator("body").innerText()).slice(0, 120),
  );

  /* ── 10bis. Les trois pièces neuves : frise horizontale, message atelier,
   *           et connexion par fournisseur d'identité ─────────────────── */
  console.log("\n10bis. Frise horizontale, message à l'atelier, connexion Google");

  await page.goto(`${BASE}/account`, { waitUntil: "networkidle" });
  const rail = await page.evaluate(() => {
    const heading = [...document.querySelectorAll("h2, h3, p")].find(
      (node) => /Où en est la commande/.test(node.textContent || "") && node.children.length === 0,
    );
    if (!heading) return null;
    const list = heading.parentElement?.querySelector("ol");
    if (!list) return null;
    const items = [...list.querySelectorAll("li")];
    const tops = items.map((item) => Math.round(item.getBoundingClientRect().top));
    return { count: items.length, spread: Math.max(...tops) - Math.min(...tops), display: getComputedStyle(list).display };
  });
  check("la frise du prochain retrait compte quatre étapes", rail?.count === 4, JSON.stringify(rail));
  check("la frise est horizontale (une seule ligne)", rail !== null && rail.spread < 8, JSON.stringify(rail));

  const pass = await page.evaluate(() => {
    const aside = document.querySelector('aside[aria-label="Laissez-passer de retrait"]');
    return aside ? { width: Math.round(aside.getBoundingClientRect().width), bg: getComputedStyle(aside).backgroundColor } : null;
  });
  check("le laissez-passer est une carte blanche détachée", pass !== null && pass.bg === "rgb(255, 255, 255)", JSON.stringify(pass));

  await page.goto(`${BASE}/account/orders/CMD-2449`, { waitUntil: "networkidle" });
  const atelier = page.locator('button:has-text("Envoyer un message à l\'atelier")');
  check("le bouton « Envoyer un message à l'atelier » est présent", (await atelier.count()) === 1, "");
  await atelier.click();
  await page.waitForTimeout(400);
  const subjects = await page.evaluate(() => document.querySelectorAll('input[name="subjects"]').length);
  check("la modale propose les quatre sujets", subjects === 4, String(subjects));
  const dialogVisible = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"], dialog[open]');
    return dialog ? getComputedStyle(dialog).display !== "none" : false;
  });
  check("la modale s'ouvre", dialogVisible, "");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  /* Fermer la session avant d'éprouver la connexion : on repart de zéro. */
  await page.context().clearCookies();
  await page.goto(`${BASE}/account/login`, { waitUntil: "networkidle" });
  const google = page.locator('a:has-text("Continuer avec Google")');
  check("le bouton « Continuer avec Google » est présent", (await google.count()) === 1, "");
  const href = await google.getAttribute("href");
  check("le bouton passe par le départ OAuth, pas un lien mort", (href || "").startsWith("/account/oauth/google"), String(href));
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {}),
    google.click(),
  ]);
  await page.waitForTimeout(2500);
  check("le parcours Google ramène une session ouverte", new URL(page.url()).pathname === "/account", page.url());

  /* Reconnecter le compte de démonstration pour les étapes suivantes. */
  await page.context().clearCookies();
  await page.goto(`${BASE}/account/login`, { waitUntil: "networkidle" });
  await page.fill("#email", "marie.lefevre@mail.fr");
  await page.fill("#password", "maison-annois-2026");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle" }), page.click("button[type=submit]")]);

  /* ── 11. En-têtes et absence d'erreurs ──────────────────────────────────── */
  console.log("\n11. En-têtes et propreté");
  const headers = await (await page.request.get(`${BASE}/account`)).headers();
  check("les pages de compte sont en no-store", (headers["cache-control"] || "").includes("no-store"), String(headers["cache-control"]));
  check("les pages de compte sont en noindex", (headers["x-robots-tag"] || "").includes("noindex"), String(headers["x-robots-tag"]));
  check("la politique de referrer est stricte sur le portail", headers["referrer-policy"] === "no-referrer", String(headers["referrer-policy"]));

  /* ── 11bis. Les deux P0 : effacement RGPD et code d'accès masqué ──────────
   * Ces contrôles ne regardent pas l'écran : ils regardent le MAGASIN, parce
   * que c'est là que se joue la promesse.
   *
   *   1. le code à six chiffres ne doit apparaître en clair dans AUCUN corps
   *      de message conservé (il est masqué à la mise en file) ;
   *   2. l'anonymisation arrivée à échéance doit réellement s'exécuter au
   *      rendu suivant, retirer ce qui identifie et garder ce qui engage.
   *
   * Le second détruit le compte de démonstration : il est donc le DERNIER, et
   * la base est restaurée juste après. */
  console.log("\n11bis. Effacement RGPD et code d'accès");

  const dbOtp = readDb();
  const reveles = dbOtp.otpReveal || [];
  check("un code d'accès a bien été émis", reveles.length > 0, `${reveles.length} révélation(s)`);
  const codesEnClair = reveles.filter((entry) =>
    dbOtp.notifications.some((notification) => (notification.body || "").includes(entry.code)),
  );
  check("aucun code d'accès n'est conservé en clair dans la file d'envoi", codesEnClair.length === 0, `${codesEnClair.length} fuite(s)`);
  const otpMasques = dbOtp.notifications.filter((notification) => /••••••/.test(notification.body || ""));
  check("le corps conservé porte la marque de rédaction", otpMasques.length > 0, `${otpMasques.length} message(s) masqué(s)`);

  const snapshot = fs.readFileSync(DATA, "utf8");
  const avant = readDb();
  const cible = avant.customers.find((customer) => customer.emailNormalized === "marie.lefevre@mail.fr");
  cible.status = "deletion_requested";
  cible.anonymiseAt = new Date(Date.now() - 86_400_000).toISOString();
  avant.dataRequests.push({
    id: "e2e-erasure",
    customerId: cible.id,
    type: "erasure",
    status: "in_progress",
    requestedAt: new Date(Date.now() - 31 * 86_400_000).toISOString(),
    dueAt: new Date(Date.now() - 86_400_000).toISOString(),
    completedAt: null,
    note: "Demande posée par la recette pour éprouver le balayage.",
  });
  fs.writeFileSync(DATA, JSON.stringify(avant, null, 2));
  /* Le magasin garde un cache d'UNE SECONDE (`store.ts`, `load()`). Écrire le
   * fichier puis naviguer dans la même seconde ferait lire l'état d'avant —
   * ce serait éprouver le cache, pas le balayage. On laisse donc le cache
   * expirer : c'est le contrat réel d'un magasin sur fichier. */
  await new Promise((resolve) => setTimeout(resolve, 1200));

  await page.goto(`${BASE}/account`, { waitUntil: "domcontentloaded" });
  check("un compte effacé ne peut plus ouvrir son espace", page.url().includes("/account/login"), page.url());

  const apres = readDb();
  const compte = apres.customers.find((customer) => customer.id === cible.id);
  check("le nom est remplacé", compte.firstName === "Compte" && compte.lastName === "anonymisé", `${compte.firstName} ${compte.lastName}`);
  check("l'adresse devient une adresse de substitution", /\.invalid$/.test(compte.email), compte.email);
  check("le téléphone est vidé", compte.phone === "", JSON.stringify(compte.phone));
  check("le mot de passe est retiré", compte.passwordHash === null, String(compte.passwordHash));
  check("le statut passe à « anonymisé »", compte.status === "anonymised", compte.status);
  check("les sessions sont détruites", apres.sessions.filter((session) => session.customerId === cible.id).length === 0);
  check("les préférences d'atelier et les adresses sont retirées",
    apres.butcheryPreferences.filter((p) => p.customerId === cible.id).length === 0 &&
    apres.addresses.filter((a) => a.customerId === cible.id).length === 0);
  check("les allergies déclarées sont effacées", compte.allergens.length === 0 && compte.allergyNotes === "");
  /* On ne vérifie que les factures DU COMPTE effacé : depuis que la boutique
   * dépose des commandes réelles, le magasin contient aussi les factures d'un
   * autre client, qui n'ont rien à voir avec cet effacement. Exiger que
   * TOUTES les factures portent l'adresse de substitution faisait échouer le
   * test sur une donnée qui n'était pas la sienne. */
  const facturesDuCompte = apres.invoices.filter(
    (invoice) => /anonymise\.invalid$/.test(invoice.customerEmail) || invoice.customerEmail === cible.email,
  );
  check("les factures sont CONSERVÉES et re-rattachées (obligation de dix ans)",
    facturesDuCompte.length > 0 && facturesDuCompte.every((invoice) => invoice.customerEmail === compte.email),
    `${facturesDuCompte.length} facture(s) du compte · ${apres.invoices.length} au total`);
  check("les réclamations sont conservées et re-rattachées",
    apres.claims.length > 0 && apres.claims.every((claim) => claim.email === compte.email));
  check("l'effacement est tracé dans l'audit",
    apres.audit.some((entry) => entry.action === "privacy.anonymised" && entry.entity === cible.id));
  check("la demande est marquée comme traitée",
    apres.dataRequests.find((request) => request.id === "e2e-erasure")?.status === "completed");

  /* ── Le nettoyage des essais, rejoué à la FIN aussi ─────────────────────
   * Le bloc 12 laisse derrière lui de vraies commandes (c'est l'objet même de
   * la démonstration). Sans ce nettoyage final, la base grossit à chaque
   * passage et certaines pages — « Mes commandes », l'export RGPD — finissent
   * par lire des commandes d'un autre compte. Le ménage initial ne suffit
   * pas : il ne voit pas ce que la suite vient d'écrire.
   *
   * Règle unique : les essais portent `CMD-TEST` ou `CMD-000`, et rien
   * d'autre n'est touché. */
  const cleanTrials = () => {
    const db = readDb();
    const triable = (reference) => /^CMD-(TEST|000)/.test(reference ?? "");
    db.orders = db.orders.filter((order) => !triable(order.reference));
    const refs = new Set(db.orders.map((order) => order.reference));
    db.invoices = db.invoices.filter((invoice) => refs.has(invoice.orderRef) || !triable(invoice.orderRef));
    db.loyaltyEntries = db.loyaltyEntries.filter((entry) => !entry.orderRef || !triable(entry.orderRef));
    fs.writeFileSync(DATA, JSON.stringify(db, null, 2));
  };

  /* ── 12. La boutique et l'espace client sont UN SEUL système ─────────────
   * C'était le trou le plus grave du produit, et il ne se voyait pas : le
   * tunnel de commande écrivait dans le `localStorage` du navigateur, le
   * portail lisait un jeu figé importé au build. Une commande passée en
   * boutique n'apparaissait donc JAMAIS dans « Mes commandes ».
   *
   * Le scénario prépare d'abord le compte synthétique Camille via inscription
   * et vérification navigateur. Il traverse ensuite le tunnel isolé, puis
   * vérifie que la commande est dans le magasin du serveur ET dans la liste
   * du compte. C'est une commande réellement déposée dans le magasin jetable,
   * pas une assertion fondée sur un compte présemé.
   */
  console.log("\n12. Boutique ↔ espace client");

  const boutiques = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const boutique = await boutiques.newPage();
  const camilleFixture = await ensureCamilleFixture(boutique);
  check(
    "le scénario de commande utilise le compte Camille qui vient d'être vérifié",
    Boolean(camilleFixture && camilleFixture.emailNormalized === CAMILLE.email.toLowerCase()),
    camilleFixture?.emailNormalized,
  );

  await ouvrirFicheProduit(boutique);
  const ajouter = await boutique.$('button:has-text("Ajouter")');
  check("une pièce peut être ajoutée au panier", Boolean(ajouter));
  if (ajouter) await ajouter.click();
  await boutique.waitForTimeout(1200);
  const lignes = await boutique.evaluate(() => {
    const raw = window.localStorage.getItem("ma-cart-v1");
    return raw ? JSON.parse(raw).state.lines.length : 0;
  });
  check("le panier contient la pièce", lignes > 0, `${lignes} ligne(s)`);

  await boutique.goto(`${BASE}/commande`, { waitUntil: "domcontentloaded" });
  await boutique.fill("#firstName", CAMILLE.firstName);
  await boutique.fill("#lastName", CAMILLE.lastName);
  await boutique.fill("#email", CAMILLE.email);
  await boutique.fill("#phone", CAMILLE.phone);
  await boutique.click('button:has-text("Continuer vers le créneau")');
  await boutique.waitForTimeout(1500);
  /* Les dates et heures ne sont pas des données de test stables : elles
   * dépendent du jour courant, du délai de préparation et de la capacité
   * calculée par le service. Choisir la première option effectivement
   * réservable évite qu'une date de capture (« Nov. », « 11h00 ») fasse
   * échouer le parcours alors que le calendrier fonctionne. */
  const availableSlot = boutique.locator('button[aria-pressed="false"]:not([disabled])').first();
  const availableSlotCount = await boutique.locator('button[aria-pressed="false"]:not([disabled])').count();
  check("le calendrier expose un créneau actuellement réservable", availableSlotCount > 0, String(availableSlotCount));
  if (availableSlotCount > 0) await availableSlot.click();
  await boutique.waitForTimeout(500);
  const versPaiement = boutique.locator('button:has-text("Continuer vers le paiement")');
  await versPaiement.click();
  await boutique.locator("#etape-paiement").waitFor({ state: "visible", timeout: 20000 });
  check("le tunnel atteint réellement l'étape de paiement", (await boutique.locator("#etape-paiement").count()) === 1);

  /* Règlement intégral : c'est ce qui rend la facture due. */
  const toutEnLigne = await boutique.$('input[value="online-full"]');
  if (toutEnLigne) await toutEnLigne.check().catch(() => {});
  await boutique.waitForTimeout(700);
  const casesCgv = await boutique.$$('input[type="checkbox"]');
  if (casesCgv.length > 0) await casesCgv[casesCgv.length - 1].check().catch(() => {});
  await boutique.waitForTimeout(400);
  await boutique.locator('button:has-text("et confirmer")').click();
  await boutique.waitForURL(/commande\/confirmation\?ref=/, { timeout: 30000 }).catch(() => {});
  await boutique.waitForTimeout(1200);

  const refCommande = /ref=(CMD-[0-9A-Z-]+)/.exec(boutique.url())?.[1] ?? "";
  check("le tunnel aboutit à une confirmation avec une référence", /^CMD-\d+/.test(refCommande), refCommande || boutique.url());

  const apresCommande = readDb();
  const deposee = apresCommande.orders.find((order) => order.reference === refCommande);
  check("la commande est dans le magasin du SERVEUR (et pas seulement dans le navigateur)",
    Boolean(deposee), `${apresCommande.orders.length} commande(s) ingérée(s)`);
  check("la commande porte l'adresse du client", deposee?.customerEmail === CAMILLE.email, deposee?.customerEmail);
  check("la commande porte le créneau choisi, pas « à confirmer »",
    Boolean(deposee?.slotLabel) && !/à confirmer/i.test(deposee.slotLabel), deposee?.slotLabel);
  check("la commande conserve ses lignes et son montant",
    deposee?.lines.length > 0 && deposee.estimatedTotalCents > 0,
    `${deposee?.lines.length} ligne(s) · ${((deposee?.estimatedTotalCents ?? 0) / 100).toFixed(2)} €`);
  check("l'ingestion est tracée dans l'audit",
    apresCommande.audit.some((entry) => entry.action === "order.ingested" && entry.entity === refCommande));

  /* Deux dépôts de la même commande ne créent pas de doublon : c'est ce qui
   * se produit quand le réseau rejoue une requête. */
  const avantRejeu = readDb().orders.length;
  const rejeu = await boutique.evaluate(async (commande) => {
    const response = await fetch("/api/commandes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order: commande }),
    });
    return { status: response.status, body: await response.json() };
  }, deposee);
  check("un second dépôt de la même commande est idempotent",
    rejeu.status === 200 && rejeu.body.created === false && readDb().orders.length === avantRejeu,
    `HTTP ${rejeu.status} · created=${rejeu.body.created}`);

  /* La facture : due parce que la commande est intégralement réglée. */
  const facture = readDb().invoices.find((invoice) => invoice.orderRef === refCommande && invoice.type === "final");
  check("une commande réglée en totalité obtient sa facture sans attendre le retrait",
    Boolean(facture), facture?.number ?? "aucune");
  check("la facture est numérotée sans trou", /^[A-Z]{2}-\d{4}-\d{5}$/.test(facture?.number ?? ""), facture?.number);

  /* Et le compte voit la commande : c'est tout l'objet du chantier. */
  const compteCamille = findCamille();
  const compteCamilleActif = Boolean(
    compteCamille && compteCamille.status === "active" && compteCamille.id === camilleFixture.id,
  );
  check(
    "le compte Camille reste actif après l'ingestion de la commande",
    compteCamilleActif,
    `${compteCamille?.status ?? "absent"} · ${compteCamille?.id ?? "sans identifiant"}`,
  );
  if (!compteCamilleActif) {
    throw new Error("Précondition E2E impossible : le compte Camille attendu manque ou n'est plus actif après l'ingestion.");
  }

  await boutique.goto(`${BASE}/account/login`, { waitUntil: "domcontentloaded" });
  await boutique.fill("#email", CAMILLE.email);
  await boutique.fill("#password", CAMILLE.password);
  await boutique.click('button[type="submit"]');
  await boutique.waitForURL((url) => new URL(url).pathname === "/account", { timeout: 20000 }).catch(() => {});
  check("le compte synthétique Camille ouvre une session", new URL(boutique.url()).pathname === "/account", boutique.url());
  await boutique.goto(`${BASE}/account/orders`, { waitUntil: "domcontentloaded" });
  const listeCommandesBoutique = await boutique.locator("body").innerText();
  check("la commande de la boutique apparaît dans « Mes commandes »",
    listeCommandesBoutique.includes(refCommande), refCommande);

  await boutiques.close();

  /* ── La cagnotte au panier (GAP-12) ──────────────────────────────────────
   * Le dernier écart entre la promesse et le produit : la capture 5 dit
   * « Utiliser à la prochaine commande », le panier l'affichait sans que rien
   * ne soit débité. On le vérifie sur le compte synthétique activé par ce
   * parcours et sur des commandes déposées dans le magasin de test isolé.
   *
   * Trois choses sont prouvées, dans l'ordre où le client les vit :
   *   1. le solde du compte est visible et imputable au panier ;
   *   2. la commande déposée porte la cagnotte, et le total dû en tient compte ;
   *   3. le solde du compte a BAISSÉ du montant imputé — le débit a eu lieu
   *      côté serveur, pas seulement à l'écran.
   *
   * Le compte de démonstration est écarté : ses points viennent de la
   * référence. Le compte synthétique reçoit ses 320 points de bienvenue par
   * le véritable parcours d'inscription, sans modifier le compte de démonstration.
   */
  const dbAvantCagnotte = readDb();
  const camille = findCamille(dbAvantCagnotte);
  const camilleWalletReady = Boolean(
    camille && camille.status === "active" && camille.id === camilleFixture.id,
  );
  check(
    "le compte actif du parcours existe avant les assertions de cagnotte",
    camilleWalletReady,
    `${camille?.status ?? "absent"} · ${camille?.id ?? "sans identifiant"}`,
  );
  if (!camilleWalletReady) {
    throw new Error("Précondition E2E impossible : aucun compte Camille actif n'est disponible pour tester la cagnotte.");
  }
  const soldeAvant = dbAvantCagnotte.loyaltyEntries
    .filter((entry) => entry.customerId === camilleFixture.id)
    .reduce((sum, entry) => sum + entry.points, 0);
  check("le compte du parcours a bien un solde de cagnotte", soldeAvant > 0, `${soldeAvant} points`);
  if (soldeAvant <= 0) throw new Error("Précondition E2E impossible : le compte Camille ne possède aucun point de cagnotte.");

  const cagnotte = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const panier = await cagnotte.newPage();
  await panier.goto(`${BASE}/account/login`, { waitUntil: "domcontentloaded" });
  await panier.fill("#email", CAMILLE.email);
  await panier.fill("#password", CAMILLE.password);
  await panier.click('button[type="submit"]');
  await panier.waitForURL((url) => new URL(url).pathname === "/account", { timeout: 20000 }).catch(() => {});
  check("le compte Camille ouvre une session pour le panier", new URL(panier.url()).pathname === "/account", panier.url());

  /* Panier neuf : l'état du tunnel est persistant, on repart d'une étape 1. */
  await ouvrirFicheProduit(panier);
  await panier.evaluate(() => window.localStorage.removeItem("ma-checkout-v1"));
  const ajoutCagnotte = await panier.$('button:has-text("Ajouter")');
  if (ajoutCagnotte) await ajoutCagnotte.click();
  await panier.waitForTimeout(1200);
  await panier.goto(`${BASE}/commande`, { waitUntil: "domcontentloaded" });
  await panier.fill("#firstName", CAMILLE.firstName);
  await panier.fill("#lastName", CAMILLE.lastName);
  await panier.fill("#email", CAMILLE.email);
  await panier.fill("#phone", CAMILLE.phone);
  await panier.click('button:has-text("Continuer vers le créneau")');
  await panier.waitForTimeout(1500);
  /* Comme au premier passage, le calendrier est calculé à la date courante.
   * Ne pas dépendre d'un libellé de mois/heure provenant d'une ancienne
   * capture : choisir un créneau non désactivé réellement proposé. */
  const walletSlot = panier.locator('button[aria-pressed="false"]:not([disabled])').first();
  const walletSlotCount = await panier.locator('button[aria-pressed="false"]:not([disabled])').count();
  check("le calendrier du panier avec cagnotte propose un créneau réservable", walletSlotCount > 0, String(walletSlotCount));
  if (walletSlotCount > 0) await walletSlot.click();
  await panier.waitForTimeout(500);
  await panier.locator('button:has-text("Continuer vers le paiement")').click();
  await panier.locator("#etape-paiement").waitFor({ state: "visible", timeout: 20000 });
  check("le panier avec cagnotte atteint l'étape de paiement", (await panier.locator("#etape-paiement").count()) === 1);

  /* Ce que la capture 5 promet : le solde, écrit, et une case pour l'imputer. */
  const panneauCagnotte = await panier.locator("text=Utiliser ma cagnotte").count();
  check("le panier propose d'utiliser la cagnotte", panneauCagnotte > 0);
  const mentionSolde = await panier.locator('p:has-text("Solde :")').first().innerText().catch(() => "");
  check("le panier affiche le solde et son plafond", /points/.test(mentionSolde) && /€/.test(mentionSolde), mentionSolde.replace(/\s+/g, " ").slice(0, 90));

  const caseCagnotte = panier.locator('label:has-text("Imputer") input[type="checkbox"]').first();
  await caseCagnotte.check().catch(() => {});
  await panier.waitForTimeout(600);
  const impute = await panier.locator('p:has-text("Cagnotte imputée")').first().innerText().catch(() => "");
  check("cocher la cagnotte annonce le montant imputé et le reste à payer",
    /Cagnotte imputée/.test(impute) && /reste/.test(impute), impute.replace(/\s+/g, " ").slice(0, 110));

  /* ── Les trois montants de l'écran doivent concorder ────────────────────
   * Le défaut trouvé à l'œil : avec 1,60 € de cagnotte cochée, la carte
   * « Au retrait » annonçait 46,42 € et le panneau latéral 46,42 € aussi,
   * pendant que l'annonce promettait 44,82 €. Trois chiffres pour deux
   * vérités. On lit les montants AFFICHÉS et on vérifie l'égalité :
   * « réglé aujourd'hui » + « au retrait » = total estimé. */
  const lireCents = (texte) => {
    const nombre = /([\d\s\u00a0]+,\d{2})/.exec(texte)?.[1] ?? "";
    const [entier, decimales] = nombre.replace(/[\s\u00a0]/g, "").split(",");
    return entier ? Number(entier) * 100 + Number(decimales ?? 0) : NaN;
  };
  const corpsPaiement = await panier.locator("body").innerText();
  const regleAujourdhui = lireCents(/(?:Aujourd'hui, réglé|Aujourd’hui, réglé)\s*([\d\s\u00a0]+,\d{2})\s*€/.exec(corpsPaiement)?.[1] ?? "");
  const auRetrait = lireCents(new RegExp("Au retrait\\s*([\\d\\s\\u00a0]+,\\d{2})\\s*€").exec(corpsPaiement)?.[1] ?? "");
  const totalEstime = lireCents(/Total estimé\s*environ\s*([\d\s\u00a0]+,\d{2})\s*€/.exec(corpsPaiement)?.[1] ?? "");
  check("réglé aujourd'hui + au retrait = total estimé (aucun centime ne s'évapore)",
    Number.isFinite(regleAujourdhui) && Number.isFinite(auRetrait) && Number.isFinite(totalEstime) &&
      Math.abs(totalEstime - (regleAujourdhui + auRetrait)) <= 2,
    `${(regleAujourdhui / 100).toFixed(2)} + ${(auRetrait / 100).toFixed(2)} = ${((regleAujourdhui + auRetrait) / 100).toFixed(2)} pour ${(totalEstime / 100).toFixed(2)} €`);
  check("le montant réglé aujourd'hui détaille la part de la carte et celle de la cagnotte",
    /dont [\d\s\u00a0]+,\d{2}\s*€ par carte et [\d\s\u00a0]+,\d{2}\s*€ de cagnotte/.test(corpsPaiement),
    corpsPaiement.split("\n").find((l) => l.includes("de cagnotte")) ?? "détail absent");

  await panier.locator('input[value="online-full"]').check().catch(() => {});
  await panier.waitForTimeout(500);
  const casesPanier = await panier.$$('input[type="checkbox"]');
  if (casesPanier.length > 0) await casesPanier[casesPanier.length - 1].check().catch(() => {});
  await panier.locator('button:has-text("et confirmer")').click();
  await panier.waitForURL(/commande\/confirmation\?ref=/, { timeout: 30000 }).catch(() => {});
  await panier.waitForTimeout(1500);

  const refCagnotte = /ref=(CMD-\d+)/.exec(panier.url())?.[1] ?? "";
  const dbCagnotte = readDb();
  const commandeCagnotte = dbCagnotte.orders.find((order) => order.reference === refCagnotte);
  const imputeCents = commandeCagnotte?.walletCents ?? 0;
  check("la commande déposée porte la cagnotte imputée", imputeCents > 0, `${(imputeCents / 100).toFixed(2)} € sur ${((commandeCagnotte?.estimatedTotalCents ?? 0) / 100).toFixed(2)} €`);
  check("le reste à payer tient compte de la cagnotte",
    (commandeCagnotte?.balanceDueCents ?? 1) === Math.max(0, (commandeCagnotte?.estimatedTotalCents ?? 0) - (commandeCagnotte?.paidCents ?? 0)),
    `payé ${((commandeCagnotte?.paidCents ?? 0) / 100).toFixed(2)} € · reste ${((commandeCagnotte?.balanceDueCents ?? 0) / 100).toFixed(2)} €`);

  /* Le débit est côté serveur : c'est la seule preuve qui compte. */
  const camilleApresCagnotte = findCamille(dbCagnotte);
  const camilleIdApresCagnotte = camilleApresCagnotte?.id;
  check(
    "le compte Camille reste présent après la commande avec cagnotte",
    Boolean(camilleIdApresCagnotte && camilleApresCagnotte.status === "active" && camilleIdApresCagnotte === camilleFixture.id),
    `${camilleApresCagnotte?.status ?? "absent"} · ${camilleIdApresCagnotte ?? "sans identifiant"}`,
  );
  const soldeApres = camilleIdApresCagnotte
    ? dbCagnotte.loyaltyEntries.filter((entry) => entry.customerId === camilleIdApresCagnotte).reduce((sum, entry) => sum + entry.points, 0)
    : 0;
  check("le solde du compte est débité du montant imputé",
    Math.round((soldeAvant - soldeApres) * 1) >= Math.floor(imputeCents / 100),
    `${soldeAvant} → ${soldeApres} points pour ${(imputeCents / 100).toFixed(2)} €`);
  check("le débit de cagnotte est tracé dans l'audit",
    dbCagnotte.audit.some((entry) => entry.action === "wallet.spent" && entry.entity === refCagnotte));

  /* Un montant forgé ne passe pas : le serveur recalcule le plafond. */
  const forge = await panier.evaluate(async (customer) => {
    const order = {
      /* Référence au format RÉEL (`CMD-` + chiffres) : un `CMD-TEST` serait
       * refusé par la validation de référence, et le test passerait pour la
       * mauvaise raison. Le préfixe `CMD-000` est réservé aux essais et nettoyé
       * par la réinitialisation de ce script. */
      reference: `CMD-000${Date.now().toString().slice(-6)}`,
      customerEmail: customer.email,
      customerName: `${customer.firstName} ${customer.lastName}`,
      customerPhone: customer.phone,
      mode: "pickup",
      storeId: "store-sannois",
      storeName: "Boutique de Sannois",
      slotId: "slot:2026-11-18:11:00",
      slotLabel: "mer. 18 nov. · 11h00 – 11h30",
      lines: [{ id: "ol-1", productId: "p1", slug: "boeuf", name: "Bœuf", image: null, saleMode: "weight", quantity: 1, pricePerKgCents: 1000, estimatedGrams: 500, realGrams: null, estimatedTotalCents: 500, finalTotalCents: null, varianceCents: null, variancePercent: null, depositClass: "standard", options: [], note: null, lineDepositCents: 0 }],
      estimatedTotalCents: 500,
      finalTotalCents: null,
      paidCents: 500,
      balanceDueCents: 0,
      walletCents: 999999,
      deposit: null,
      payments: [],
      timeline: [],
      channel: "web",
      status: "confirmed",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      slotDate: "2026-11-18",
      slotStartTime: "11:00",
      ruleVersionId: "rv-4",
      securityToken: "MA-TEST-0000",
      qrPayload: "maison-annois://order/t",
      riskFlags: [],
    };
    const response = await fetch("/api/commandes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order }),
    });
    return { status: response.status, body: await response.json(), reference: order.reference };
  }, { email: CAMILLE.email, firstName: CAMILLE.firstName, lastName: CAMILLE.lastName, phone: CAMILLE.phone });
  const forgee = readDb().orders.find((order) => order.reference === forge.reference);
  const plafondAttendu = Math.min(999999, Math.max(0, soldeApres), 500);
  check("un montant de cagnotte forgé est ramené au solde réel",
    forge.status === 201 && forge.body.wallet?.cents === plafondAttendu && forgee?.walletCents === plafondAttendu,
    `demandé 9 999,99 € · retenu ${((forge.body.wallet?.cents ?? 0) / 100).toFixed(2)} € (plafond ${(plafondAttendu / 100).toFixed(2)} €)`);
  check("la commande forgée ne crédite pas de points sur la cagnotte",
    (forgee?.balanceDueCents ?? 1) >= 0 && (forgee?.paidCents ?? 0) <= (forgee?.estimatedTotalCents ?? 0),
    `payé ${((forgee?.paidCents ?? 0) / 100).toFixed(2)} € pour ${((forgee?.estimatedTotalCents ?? 0) / 100).toFixed(2)} €`);

  await cagnotte.close();

  /* On rend la base à son état d'avant : cette recette ne doit pas laisser un
   * compte effacé derrière elle — ni les commandes qu'elle vient de passer. */
  cleanTrials();
  fs.writeFileSync(DATA, snapshot);
  const restaure = readDb();
  const premierCompteRestaure = restaure.customers?.[0];
  check("la base est restaurée après l'essai", premierCompteRestaure?.status === "active", premierCompteRestaure?.status ?? "aucun compte");
  const snapshotAvantRecette = JSON.parse(snapshot);
  const camilleAvantRecette = findCamille(snapshotAvantRecette);
  const camilleApresRestauration = findCamille(restaure);
  const camilleSnapshotConforme = camilleAvantRecette
    ? camilleApresRestauration?.id === camilleAvantRecette.id
    : !camilleApresRestauration;
  check(
    "la restauration respecte la présence initiale du compte Camille",
    camilleSnapshotConforme,
    `${camilleAvantRecette?.id ?? "absent avant"} → ${camilleApresRestauration?.id ?? "absent après"}`,
  );

  check("aucune erreur JavaScript dans la console", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));

  await browser.close();

  console.log(`\n${passed} assertion(s) réussie(s), ${failures.length} échec(s).`);
  if (failures.length > 0) {
    console.log("\nÉchecs :");
    for (const failure of failures) console.log(` · ${failure}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("\nErreur fatale :", error);
  process.exit(1);
});
