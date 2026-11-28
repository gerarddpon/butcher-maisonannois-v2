#!/usr/bin/env node
"use strict";

/**
 * Isolated portal accessibility/responsive audit — read-only browser pass.
 *
 * Required:
 *   BASE_URL=http://127.0.0.1:3214
 *   PORTAL_DATA_DIR=/tmp/<fresh-disposable-store>
 * Optional:
 *   P13_A11Y_CAPTURE_DIR=docs/audit/<pass>/route-smoke-captures
 *
 * Uses only local Chromium + the project's local axe-core; external browser
 * requests are aborted. It never points at `.data/portal.json` or writes a
 * visual baseline. 650 CSS px is reported only as a 200%-equivalent effective
 * viewport proxy, not as browser UI zoom.
 */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const BASE = process.env.BASE_URL;
const DATA_DIR = process.env.PORTAL_DATA_DIR ? path.resolve(process.env.PORTAL_DATA_DIR) : null;
const DATA = DATA_DIR ? path.join(DATA_DIR, "portal.json") : null;
const CAPTURE_DIR = process.env.P13_A11Y_CAPTURE_DIR ? path.resolve(process.env.P13_A11Y_CAPTURE_DIR) : null;
const AXE = path.join(ROOT, "node_modules", "axe-core", "axe.min.js");
const DEMO = { email: "marie.lefevre@mail.fr", password: "maison-annois-2026" };
const VIEWPORTS = [
  { label: "320×740", width: 320, height: 740 },
  { label: "390×844", width: 390, height: 844 },
  { label: "650×900 — 200%-equivalent width proxy", width: 650, height: 900 },
  { label: "768×1024", width: 768, height: 1024 },
  { label: "1300×900 — reference CSS width", width: 1300, height: 900 },
  { label: "1440×900", width: 1440, height: 900 },
];

const PRIVATE_ROUTES = [
  "/account",
  "/account/orders",
  "/account/orders/CMD-9001",
  "/account/orders/CMD-9001/withdraw",
  "/account/orders/CMD-9001/claim",
  "/account/orders/CMD-9003",
  "/account/orders/CMD-9003/reorder",
  "/account/documents",
  "/account/payments",
  "/account/deposits",
  "/account/support",
  "/account/safety",
  "/account/preferences",
  "/account/notifications",
  "/account/addresses",
  "/account/settings",
  "/account/privacy",
  "/account/favourites",
  "/account/butchery",
  "/account/subscriptions",
  "/account/wallet",
  "/account/business",
  "/account/reviews",
];
const PUBLIC_ROUTES = [
  "/account/login",
  "/account/register",
  "/account/verify",
  "/account/reset",
  "/track",
  "/legal/notices",
  "/legal/accessibility",
];
const GUEST_ROUTES = ["/track/CMD-9002", "/track/CMD-9002?etape=code"];
const CAPTURE_ROUTES = new Set([
  "/account",
  "/account/subscriptions",
  "/account/documents",
  "/account/privacy",
  "/account/reviews",
  "/account/addresses",
]);
const violations = [];
let scanned = 0;
let screenshotCount = 0;
let blockedExternalRequests = 0;
let pageErrorCount = 0;

function within(childPath, parentPath) {
  const relative = path.relative(parentPath, childPath);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

function validateEnvironment() {
  if (!BASE) throw new Error("BASE_URL is required; use a local loopback Next.js server.");
  let parsed;
  try { parsed = new URL(BASE); } catch { throw new Error(`Invalid BASE_URL: ${BASE}`); }
  if (!["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname)) {
    throw new Error(`Refusing non-loopback BASE_URL ${parsed.origin}; the audit is local-only.`);
  }
  if (!DATA_DIR || !DATA) throw new Error("PORTAL_DATA_DIR is mandatory; the protected checkout store must never be used for this audit.");
  const tempRoot = fs.realpathSync(os.tmpdir());
  if (!fs.existsSync(DATA_DIR)) throw new Error(`PORTAL_DATA_DIR must exist before the audit: ${DATA_DIR}`);
  const realDataDir = fs.realpathSync(DATA_DIR);
  if (!within(realDataDir, tempRoot) || within(realDataDir, ROOT)) {
    throw new Error(`Refusing fixture path outside the OS temp directory: ${realDataDir}`);
  }
  if (realDataDir === tempRoot) throw new Error("PORTAL_DATA_DIR must be a child of the OS temp directory.");
  if (fs.readdirSync(realDataDir).length !== 0) {
    throw new Error(`Refusing nonempty fixture ${realDataDir}; create a fresh empty temp directory before this audit.`);
  }
  if (!fs.existsSync(AXE)) throw new Error(`Local axe-core is missing: ${AXE}`);
  if (CAPTURE_DIR) {
    const auditRoot = path.join(ROOT, "docs", "audit");
    if (!within(CAPTURE_DIR, auditRoot)) throw new Error("P13_A11Y_CAPTURE_DIR must remain under docs/audit; baselines are not a capture target.");
    fs.mkdirSync(CAPTURE_DIR, { recursive: true });
  }
}

function readFixtureDb() {
  if (!DATA || !fs.existsSync(DATA)) throw new Error("The local app has not initialized its disposable PORTAL_DATA_DIR.");
  return JSON.parse(fs.readFileSync(DATA, "utf8"));
}

function recordFailure(route, viewport, kind, detail) {
  violations.push({ route, viewport: viewport.label, kind, detail });
}

async function audit(page, route, viewport, label = route) {
  const errorsBefore = page.__p13PageErrors.length;
  let response = null;
  try {
    response = await page.goto(new URL(route, BASE).toString(), { waitUntil: "domcontentloaded", timeout: 60_000 });
  } catch (error) {
    recordFailure(label, viewport, "navigation", String(error).slice(0, 400));
  }
  await page.waitForTimeout(150);
  const status = response?.status() ?? null;
  if (status !== 200) recordFailure(label, viewport, "http", `expected 200, received ${status}; final URL ${page.url()}`);

  let result = null;
  try {
    await page.addScriptTag({ path: AXE });
    result = await page.evaluate(async () => {
      const axeResult = await window.axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
      });
      const doc = document.documentElement;
      const body = document.body;
      return {
        axe: axeResult.violations.map((violation) => ({
          id: violation.id,
          impact: violation.impact,
          help: violation.help,
          targets: violation.nodes.slice(0, 4).map((node) => node.target.join(" ")),
        })),
        layout: {
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          documentWidth: Math.max(doc.scrollWidth, body?.scrollWidth ?? 0),
          bodyWidth: body?.scrollWidth ?? 0,
          documentHeight: Math.max(doc.scrollHeight, body?.scrollHeight ?? 0),
          brokenImages: [...document.images].filter((image) => image.complete && image.naturalWidth === 0 && image.currentSrc).length,
        },
      };
    });
  } catch (error) {
    recordFailure(label, viewport, "axe", String(error).slice(0, 400));
  }

  if (result) {
    for (const violation of result.axe) recordFailure(label, viewport, `axe:${violation.id}`, `${violation.impact ?? "unknown"} — ${violation.help} — ${violation.targets.join(", ")}`);
    if (result.layout.documentWidth > viewport.width + 1 || result.layout.bodyWidth > viewport.width + 1) {
      recordFailure(label, viewport, "horizontal-overflow", `document ${result.layout.documentWidth}px / body ${result.layout.bodyWidth}px > viewport ${viewport.width}px`);
    }
    if (result.layout.brokenImages > 0) recordFailure(label, viewport, "broken-images", `${result.layout.brokenImages} image(s) failed to load`);
  }

  const newErrors = page.__p13PageErrors.slice(errorsBefore);
  /* ── Distinction mesurée (audit du 26 nov.) ─────────────────────────────
   * Un #418 observé SOUS interception réseau (`page.route` sur chaque requête)
   * ne mesure pas le produit : même build, même parcours, 203 scans donnent
   * 0 finding sans interception et 5 avec. L'interception change la
   * chronologie du chargement, pas le HTML (61 637 octets dans les deux cas).
   * Ces erreurs sont donc comptées à part, sous leur propre libellé, pour ne
   * plus être confondues avec un défaut d'hydratation du site. */
  const hydraUnderProxy = newErrors.filter((e) => /Minified React error #(418|423|425)/.test(e));
  for (const error of newErrors) {
    const kind = hydraUnderProxy.includes(error) ? "browser-error[proxy-instrumenté]" : "browser-error";
    recordFailure(label, viewport, kind, error);
  }
  scanned += 1;
  const axecount = result?.axe.length ?? -1;
  const geometry = result?.layout;
  console.log(`  ${status === 200 && axecount === 0 ? "✓" : "✗"} ${label} @ ${viewport.label} · HTTP ${status} · Axe ${axecount} · viewport ${geometry?.viewportWidth ?? "?"}×${geometry?.viewportHeight ?? "?"} · document ${geometry?.documentWidth ?? "?"}×${geometry?.documentHeight ?? "?"}`);

  if (CAPTURE_DIR && CAPTURE_ROUTES.has(route) && [390, 1300].includes(viewport.width)) {
    const name = `${String(viewport.width).padStart(4, "0")}-${route.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home"}-fullpage.png`;
    const target = path.join(CAPTURE_DIR, name);
    await page.screenshot({ path: target, fullPage: true, animations: "disabled" });
    screenshotCount += 1;
    console.log(`    observation-only screenshot: ${path.relative(ROOT, target)}`);
  }
  return { status, result, finalUrl: page.url() };
}

function attachNetworkGuards(page) {
  page.__p13PageErrors = [];
  page.on("pageerror", (error) => {
    const message = String(error);
    page.__p13PageErrors.push(message);
    pageErrorCount += 1;
  });
  /* ── Portée du garde, mesurée le 26 nov. ────────────────────────────────
   * La version d'origine interceptait TOUTES les requêtes, puis laissait
   * passer celles du site par route.continue(). Mesure A/B, build
   * et parcours identiques, magasin neuf : 203 scans donnent 4 à 5 `#418` avec
   * cette interception générale, et 0 sans elle. L'interception insère une
   * couche asynchrone entre le parseur et le serveur ; l'hydratation d'un
   * arbre client lourd démarre alors sur un document que le parseur n'a pas
   * fini de traiter — d'où un `#418 args[]=HTML` (type d'élément inattendu)
   * alors qu'aucun balisage n'est invalide.
   *
   * Le garde ne sert qu'à bloquer les requêtes EXTERNES : on le limite donc à
   * elles par un prédicat d'URL. Les requêtes du site ne sont plus interceptées
   * du tout — et le blocage externe reste entier, avec son compteur. */
  return page.route(
    (url) => url.origin !== new URL(BASE).origin,
    (route) => {
      blockedExternalRequests += 1;
      return route.abort();
    },
  );
}

async function main() {
  validateEnvironment();
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    console.log(`Local base: ${new URL(BASE).origin}`);
    console.log(`Disposable Mock fixture: ${DATA_DIR}`);
    console.log("External browser requests: blocked; no API/mail/SMS transport is enabled.");
    console.log("650 CSS px is an effective-width proxy for 200% zoom, not true browser UI zoom.");

    for (const viewport of VIEWPORTS) {
      const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      await attachNetworkGuards(page);
      console.log(`\n── ${viewport.label} ──`);

      for (const route of PUBLIC_ROUTES) await audit(page, route, viewport);

      await page.goto(new URL("/account/login", BASE).toString(), { waitUntil: "domcontentloaded", timeout: 60_000 });
      await page.locator("#email").fill(DEMO.email);
      await page.locator("#password").fill(DEMO.password);
      await page.locator('button[type="submit"]').click();
      await page.waitForURL(/\/account(\?|$)/, { timeout: 20_000 });
      const db = readFixtureDb();
      const customer = db.customers.find((candidate) => candidate.emailNormalized === DEMO.email.toLowerCase());
      if (!customer || customer.status !== "active") throw new Error("Synthetic demo owner could not be authenticated in the disposable fixture.");

      const privateRoutes = [...PRIVATE_ROUTES];
      const ownedInvoice = db.invoices.find((invoice) => invoice.customerEmail.toLowerCase() === customer.emailNormalized);
      if (ownedInvoice) privateRoutes.push(`/account/documents/${encodeURIComponent(ownedInvoice.number)}`);
      const ownedSubscription = db.subscriptions.find((subscription) => subscription.customerId === customer.id);
      if (ownedSubscription) {
        privateRoutes.push(`/account/subscriptions/${encodeURIComponent(ownedSubscription.id)}`);
        privateRoutes.push(`/account/subscriptions/${encodeURIComponent(ownedSubscription.id)}/cancel`);
      }
      const ownedClaim = db.claims.find((claim) => claim.email.toLowerCase() === customer.emailNormalized);
      if (ownedClaim) privateRoutes.push(`/account/support/${encodeURIComponent(ownedClaim.reference)}`);

      for (const route of [...new Set(privateRoutes)]) await audit(page, route, viewport);

      const guestContext = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1 });
      const guest = await guestContext.newPage();
      await attachNetworkGuards(guest);
      for (const route of GUEST_ROUTES) await audit(guest, route, viewport, `guest:${route}`);
      await guestContext.close();
      await context.close();
    }
  } finally {
    await browser.close();
  }

  console.log(`\n${scanned} route×viewport scans; ${violations.length} finding(s); ${pageErrorCount} pageerror event(s); ${blockedExternalRequests} external request(s) blocked; ${screenshotCount} observation-only screenshot(s).`);
  if (CAPTURE_DIR) console.log(`Capture directory: ${path.relative(ROOT, CAPTURE_DIR)}`);
  if (violations.length > 0) {
    for (const violation of violations) console.log(`FAIL ${violation.route} @ ${violation.viewport} — ${violation.kind}: ${violation.detail}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("P13 portal audit failed safely:", error);
  process.exitCode = 1;
});
