#!/usr/bin/env node
/**
 * Vérification de la **vitrine connectée** — le trou de couverture de l'étape 4.
 *
 *   node scripts/audit-session-vitrine.cjs            # port 3100 (vitrine)
 *   PORT=3100 BASE_URL=http://127.0.0.1:3100 node scripts/audit-session-vitrine.cjs
 *
 * Pourquoi ce script existe : `portal-e2e.cjs` couvre l'espace client, et
 * `audit-a11y.cjs` / `audit-ui.cjs` auditent la vitrine **en visiteur**. Aucun
 * des trois n'ouvrait `/compte` avec une session ouverte. C'est exactement par
 * cet interstice qu'est passée une régression de l'étape 4 : après unification
 * de l'identité, `/compte` demandait les commandes de l'UUID du compte (que la
 * boutique ne connaît pas) au lieu de la fiche boutique liée par e-mail. La vue
 * d'ensemble restait sur ses squelettes et « Mes commandes » annonçait « aucune
 * commande » à une cliente qui en avait cinq. Les quatre suites étaient vertes.
 *
 * Ce que le script affirme, en visiteur puis en membre :
 *   1. l'en-tête expose « Se connecter » à un visiteur, et le prénom à un membre ;
 *   2. le cœur et le compte mènent à des destinations différentes selon la session ;
 *   3. `/account` ne laisse **aucun** squelette après chargement (membre) ;
 *   4. `/account` affiche le nombre de commandes du compte ;
 *   5. `/account/orders` liste au moins une référence réelle ;
 *   6. `/compte` (retiré, Vague 4) mène à `/account` et la connexion y porte
 *      l'information de l'ancien état invité ;
 *   7. la page de confirmation ne propose « Créer mon compte » qu'au visiteur ;
 *   8. la fiche produit portant un rappel l'affiche sans passer par le portail ;
 *   9. aucune erreur JavaScript dans la console.
 *
 * Sortie : une ligne par assertion, puis un bilan. Code 1 au premier échec.
 */

const { chromium } = require("playwright-core");

const BASE = process.env.BASE_URL || `http://127.0.0.1:${process.env.PORT || 3100}`;
const DEMO = { email: "marie.lefevre@mail.fr", password: "maison-annois-2026" };

let ok = 0;
const failures = [];
function check(label, condition, detail = "") {
  if (condition) {
    ok += 1;
    console.log(`  ✓ ${label}`);
  } else {
    failures.push(label);
    console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

const text = async (page) => (await page.locator("body").innerText()).replace(/\s+/g, " ");

async function login(page) {
  await page.goto(`${BASE}/account/login`, { waitUntil: "domcontentloaded" });
  await page.fill("#email", DEMO.email);
  await page.fill("#password", DEMO.password);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/account(\?|$)/, { timeout: 20000 });
}

(async () => {
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  /* ── 1. Visiteur ───────────────────────────────────────────────────────── */
  console.log("\n1. Vitrine en visiteur");
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  /* Le libellé du lien de compte est « Compte — se connecter », et non plus
   * « Se connecter » seul : WCAG 2.5.3 exige que le nom accessible contienne
   * le texte VISIBLE, et le rail affiche « Compte » sous l'icône. L'assertion
   * mesurait l'ancien libellé ; elle mesure désormais la même intention — le
   * visiteur comprend qu'il peut se connecter, et le lien l'y mène avec un
   * retour vers la page d'où il vient. */
  const guestAccountLabel = await page
    .locator('header a[aria-label]')
    .evaluateAll((links) => links.map((link) => link.getAttribute("aria-label")).join(" | "))
    .catch(() => "");
  check("l'en-tête annonce la connexion au visiteur", /Compte — se connecter/.test(guestAccountLabel), guestAccountLabel);
  const guestAccountHref = await page.locator('header a[aria-label^="Compte — se connecter"]').first().getAttribute("href").catch(() => null);
  check(
    "le lien de compte vise la connexion avec retour",
    Boolean(guestAccountHref && guestAccountHref.startsWith("/account/login?suite=")),
    String(guestAccountHref),
  );
  const guestFav = await page.locator('header a[aria-label^="Mes favoris"]').first().getAttribute("href").catch(() => null);
  /* Vague 4 : `/compte/favoris` n'existe plus. Le carnet de visiteur vit sur le
   * serveur (cookie `ma_visitor`, Décision #5) et s'affiche sur la même page que
   * pour un membre — rattaché au compte à la connexion. Le visiteur n'est donc
   * plus envoyé sur une page « à part ». */
  check("le cœur mène aux favoris du carnet visiteur", guestFav === "/account/favourites", String(guestFav));

  /* ── Décommissionnement (Vague 4) ────────────────────────────────────────
   * `/compte` redirige en permanence vers `/account`. Un visiteur qui y arrive
   * tombe sur la page de connexion, qui porte désormais l'information que
   * l'ancien état invité portait : commander sans compte, suivre avec un code.
   * On vérifie la redirection ET l'information — pas seulement l'absence de 404. */
  const avantRedirection = page.url();
  await page.goto(`${BASE}/compte`, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  check("`/compte` mène à l'espace client", new URL(page.url()).pathname === "/account/login", page.url());
  const guestLogin = await text(page);
  check("la connexion dit qu'on peut commander sans compte", /commande sans compte/.test(guestLogin));
  check("la connexion propose le suivi par code", /Suivre une commande sans compte/.test(guestLogin));
  check("la connexion ne laisse aucun squelette", (await page.locator(".animate-pulse").count()) === 0);
  /* ── Ce que l'ancien état invité portait, et où il vit maintenant ────────
   * `/compte` hors session proposait trois raccourcis (Mes favoris, Composer
   * une commande, La boutique) et une phrase honnête. La page a été retirée ;
   * ses trois destinations existent toujours, atteignables depuis l'en-tête et
   * le pied de page. On vérifie donc qu'elles **restent joignables** depuis
   * l'écran où le visiteur arrive — une information qui survit à sa page. */
  await page.goto(`${BASE}/account/login`, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  const destinations = await page.evaluate(() => {
    const liens = [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute("href"));
    return {
      favoris: liens.includes("/account/favourites"),
      boutique: liens.includes("/boutique") || liens.some((h) => h?.startsWith("/boutique/")),
      suivre: liens.some((h) => h === "/track" || h?.startsWith("/track/")),
    };
  });
  check(
    "depuis la connexion, favoris, boutique et suivi restent joignables",
    destinations.favoris && destinations.boutique && destinations.suivre,
    JSON.stringify(destinations),
  );

  await page.goto(`${BASE}/commande/confirmation?ref=CMD-2452`, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  const guestConfirmation = await text(page);
  check("la confirmation propose de créer un compte au visiteur", /Garder cette commande sous la main/.test(guestConfirmation));
  check("la confirmation propose le suivi sans compte", /Suivre sans compte/.test(guestConfirmation));

  /* ── 2. Membre ─────────────────────────────────────────────────────────── */
  console.log("\n2. Vitrine en membre");
  await login(page);

  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  const memberHeader = await page.locator("header").first().innerText();
  check("l'en-tête ne propose plus de se connecter", !/Se connecter/.test(memberHeader));
  const memberAccountHref = await page.locator('header a[aria-label^="Compte —"]').first().getAttribute("href").catch(() => null);
  check("le lien de compte vise l'espace client", memberAccountHref === "/account", String(memberAccountHref));
  const memberFav = await page.locator('header a[aria-label^="Mes favoris"]').first().getAttribute("href").catch(() => null);
  check("le cœur vise les favoris du compte", memberFav === "/account/favourites", String(memberFav));

  await page.goto(`${BASE}/account`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const memberCompte = await text(page);
  /* Le bloc d'identité ne salue plus (voir lot portail) : il nomme. Ce que
   * l'écran doit garantir, c'est que la session affichée est la bonne — le
   * nom de la personne connectée, pas une formule de politesse qui la
   * portait par accident. */
  check("`/account` affiche l'identité de la session", /Marie Lef[eè]vre/.test(memberCompte), memberCompte.slice(0, 80));
  check(
    "`/account` ne laisse aucun squelette après chargement",
    (await page.locator(".animate-pulse").count()) === 0,
    `${await page.locator(".animate-pulse").count()} squelette(s)`,
  );
  /* Le bandeau d'identité et le corps de page peuvent diverger : c'est
   * exactement ce qui s'est produit pendant la régression (bandeau « 5
   * commandes », corps « aucun achat rattaché »). On affirme donc les deux,
   * et on exige un nombre strictement positif — `\d+` seul validait « 0 ». */
  /* L'assertion d'origine cherchait la PREMIÈRE occurrence de « N commandes »
   * dans le texte de la page. Sur `/account`, la tuile « Réclamations
   * ouvertes » précède la ligne « Commandes depuis l'ouverture du compte » :
   * quand la tuile vaut 1, le texte se lit « 1 / Commandes depuis… » et
   * `innerText` rend « 1\nCommandes » — le test passait par accident. Quand
   * la tuile vaut 0, plus d'adjacence, et le test échouait alors que la page
   * était correcte. On vise donc la ligne qui porte le décompte, dans les
   * deux sens de lecture : la valeur qui la SUIT (tuile empilée) ou celle
   * qui la PRÉCÈDE (ligne étiquette/valeur). */
  const LIGNE = "Commandes depuis l'ouverture du compte";
  const idx = memberCompte.indexOf(LIGNE);
  const apres = idx >= 0 ? (memberCompte.slice(idx + LIGNE.length, idx + LIGNE.length + 24).match(/^\s*(\d+)/) || [])[1] : undefined;
  const avant = idx >= 0 ? (memberCompte.slice(Math.max(0, idx - 24), idx).match(/(\d+)\s*$/) || [])[1] : undefined;
  const orderCount = Number(apres ?? avant ?? 0);
  check("`/account` annonce au moins une commande", orderCount >= 1, `lu : ${orderCount} (ligne « ${LIGNE} » présente : ${idx >= 0})`);
  check(
    "`/account` n'affiche pas l'état « aucune commande »",
    !/Aucun achat n'est encore rattaché/.test(memberCompte),
  );
  check("`/account` montre la prochaine commande avec sa référence", /Commande CMD-\d{4}/.test(memberCompte));
  check("`/account` ne dit plus que tout est « sur cet appareil »", !/pas\s+sur un compte en ligne/.test(memberCompte));

  await page.goto(`${BASE}/account/orders`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  const memberOrders = await text(page);
  check("`/account/orders` liste une commande réelle", /CMD-\d{4}/.test(memberOrders), memberOrders.slice(0, 80));
  check("`/account/orders` n'annonce pas un panier vide", !/Aucune commande dans cette vue/.test(memberOrders));

  await page.goto(`${BASE}/account/favourites`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  check("`/account/favourites` liste le carnet du compte", /favoris/i.test(await text(page)));

  await page.goto(`${BASE}/commande/confirmation?ref=CMD-2452`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  check("la confirmation ne propose plus de créer un compte à un membre", !/Garder cette commande sous la main/.test(await text(page)));

  /* ── 3. Rappel produit, indépendant de l'ordre des visites ─────────────── */
  console.log("\n3. Sécurité produit");
  await page.goto(`${BASE}/boutique/boeuf/cote-de-boeuf-maturee-28-jours`, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  check("la fiche produit concernée affiche l'avis de rappel", /AVIS DE RAPPEL EN COURS/i.test(await text(page)));

  /* ── 4. Console ────────────────────────────────────────────────────────── */
  console.log("\n4. Propreté");
  check("aucune erreur JavaScript dans la console", errors.length === 0, errors.slice(0, 2).join(" | "));

  await browser.close();
  console.log(`\n${ok} assertion(s) réussie(s), ${failures.length} échec(s).`);
  if (failures.length > 0) process.exit(1);
})().catch((error) => {
  console.error("\nErreur fatale :", error.message.split("\n")[0]);
  process.exit(1);
});
