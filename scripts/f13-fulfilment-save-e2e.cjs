#!/usr/bin/env node
/**
 * Isolated F-13 integration check for the change-fulfilment Server Action.
 *
 * Safety contract:
 *   - Requires a new/empty PORTAL_DATA_DIR under the OS temp directory and
 *     outside the checkout; refuses a nonempty directory or a symlink.
 *   - Starts its own loopback-only Next.js dev server with mock/demo settings
 *     and that exact data directory; it never attaches to an arbitrary server.
 *   - Saves one currently rendered server choice for the synthetic demo order,
 *     then submits malformed and well-formed-but-unavailable values and proves
 *     neither rejection mutates the saved override or its audit count.
 *   - Never uses a customer database, production server, or existing store.
 *
 * Example:
 *   PORTAL_DATA_DIR="$(mktemp -d /tmp/maison-f13-save-XXXXXX)" \
 *     npm run test:f13-change-fulfilment
 *
 * The disposable fixture is intentionally retained after the test for evidence.
 */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = process.env.PORTAL_DATA_DIR ? path.resolve(process.env.PORTAL_DATA_DIR) : null;
const DATA_FILE = DATA_DIR ? path.join(DATA_DIR, "portal.json") : null;
const REFERENCE = "CMD-2452";
const DEMO = { email: "marie.lefevre@mail.fr", password: "maison-annois-2026" };
const SERVER_START_TIMEOUT_MS = 120_000;

function isWithin(childPath, parentPath) {
  const relative = path.relative(parentPath, childPath);
  return relative === "" || (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

function requireFreshDisposableStore() {
  if (!DATA_DIR || !DATA_FILE) {
    throw new Error("PORTAL_DATA_DIR is required and must point to a fresh disposable directory under the OS temp directory.");
  }

  const root = fs.realpathSync(ROOT);
  const tempRoot = fs.realpathSync(os.tmpdir());
  if (DATA_DIR === tempRoot || !isWithin(DATA_DIR, tempRoot)) {
    throw new Error(`Refusing non-temporary portal data path ${DATA_DIR}; choose a unique child of ${tempRoot}.`);
  }
  if (isWithin(DATA_DIR, root)) {
    throw new Error(`Refusing a data path inside the checkout at ${DATA_DIR}.`);
  }

  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const stats = fs.lstatSync(DATA_DIR);
  if (stats.isSymbolicLink() || !stats.isDirectory()) {
    throw new Error(`Refusing non-directory or symlink fixture path ${DATA_DIR}.`);
  }
  const realDataDir = fs.realpathSync(DATA_DIR);
  if (!isWithin(realDataDir, tempRoot) || isWithin(realDataDir, root)) {
    throw new Error(`Refusing fixture path whose resolved location is not isolated: ${realDataDir}.`);
  }
  if (fs.readdirSync(realDataDir).length > 0 || fs.existsSync(DATA_FILE)) {
    throw new Error(`Refusing to reuse nonempty fixture ${realDataDir}; provide a new empty directory.`);
  }
}

function readDb() {
  assert.ok(DATA_FILE && fs.existsSync(DATA_FILE), "The isolated portal store should have been initialized by the app.");
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
}

function findAvailablePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      if (!address || typeof address === "string") {
        probe.close(() => reject(new Error("Could not allocate an isolated loopback port.")));
        return;
      }
      const port = address.port;
      probe.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

function startIsolatedServer(port) {
  const nextCli = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  if (!fs.existsSync(nextCli)) throw new Error(`Next.js CLI not found at ${nextCli}; install the project dependencies first.`);

  const child = spawn(
    process.execPath,
    [nextCli, "dev", "-p", String(port), "-H", "127.0.0.1"],
    {
      cwd: ROOT,
      env: {
        ...process.env,
        PORTAL_DATA_DIR: DATA_DIR,
        NEXT_PUBLIC_DATA_SOURCE: "mock",
        NEXT_PUBLIC_DEMO: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  let output = "";
  const remember = (chunk) => {
    output = `${output}${chunk.toString()}`.slice(-16_000);
  };
  child.stdout.on("data", remember);
  child.stderr.on("data", remember);
  return { child, getOutput: () => output };
}

function waitForServer(child, port, getOutput) {
  return new Promise((resolve, reject) => {
    let finished = false;
    let retryTimer;
    const timeout = setTimeout(() => finish(new Error(`Timed out waiting for isolated Next.js server on port ${port}.`)), SERVER_START_TIMEOUT_MS);

    const onExit = (code, signal) => {
      finish(new Error(`Isolated Next.js server exited before becoming ready (code=${code}, signal=${signal}).\n${getOutput()}`));
    };
    const finish = (error) => {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      clearTimeout(retryTimer);
      child.removeListener("exit", onExit);
      if (error) reject(error);
      else resolve();
    };
    child.once("exit", onExit);

    const probe = () => {
      if (finished) return;
      if (child.exitCode !== null) {
        onExit(child.exitCode, child.signalCode);
        return;
      }
      const socket = net.createConnection({ host: "127.0.0.1", port });
      socket.setTimeout(500);
      socket.once("connect", () => {
        socket.destroy();
        finish();
      });
      socket.once("error", () => {
        socket.destroy();
        retryTimer = setTimeout(probe, 150);
      });
      socket.once("timeout", () => socket.destroy());
    };
    probe();
  });
}

function stopServer(child) {
  if (!child || child.exitCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    const forceKill = setTimeout(() => {
      if (child.exitCode === null) child.kill("SIGKILL");
      resolve();
    }, 5_000);
    child.once("exit", () => {
      clearTimeout(forceKill);
      resolve();
    });
    child.kill("SIGTERM");
  });
}

async function chooseRenderedSlot(page, dialog) {
  for (let monthIndex = 0; monthIndex < 12; monthIndex += 1) {
    for (let weekIndex = 0; weekIndex < 6; weekIndex += 1) {
      const days = dialog.locator("[data-calendar-day]");
      const dayCount = await days.count();
      for (let index = 0; index < dayCount; index += 1) {
        const dayButton = days.nth(index);
        const date = await dayButton.getAttribute("data-calendar-day");
        if (!date) continue;
        await dayButton.click();
        const slot = dialog.locator(`[data-slot-choice][data-slot-date="${date}"]:not(:disabled)`).first();
        if (!(await slot.count())) continue;
        const choice = await slot.getAttribute("data-slot-choice");
        const mode = await slot.getAttribute("data-slot-mode");
        const renderedDate = await slot.getAttribute("data-slot-date");
        if (!choice || !mode || !renderedDate) continue;
        await slot.click();
        const hidden = dialog.locator('input[name="slotChoice"]');
        await page.waitForFunction((expected) => {
          const input = document.querySelector('input[name="slotChoice"]');
          return input instanceof HTMLInputElement && input.value === expected;
        }, choice, { timeout: 5_000 });
        const save = dialog.getByRole("button", { name: "Enregistrer le nouveau créneau", exact: true });
        assert.ok(await save.isEnabled(), "A currently rendered non-current slot should enable save.");
        assert.equal(await hidden.inputValue(), choice, "The submitted value should match the selected rendered option.");
        return { choice, mode, date: renderedDate };
      }

      const nextWeek = dialog.getByRole("button", { name: "Semaine suivante", exact: true });
      if (!(await nextWeek.count()) || !(await nextWeek.isEnabled())) break;
      await nextWeek.click();
    }

    const nextMonth = dialog.getByRole("button", { name: "Mois suivant", exact: true });
    if (!(await nextMonth.count()) || !(await nextMonth.isEnabled())) break;
    await nextMonth.click();
  }
  throw new Error("No non-current server-rendered slot was available in the disposable fixture.");
}

async function openChangeDialog(page, base) {
  const hydratedSessionResponse = page.waitForResponse(
    (response) => response.request().method() === "GET" && new URL(response.url()).pathname === "/api/session",
    { timeout: 90_000 },
  );
  let navigationResponse;
  try {
    navigationResponse = await page.goto(`${base}/account/orders/${REFERENCE}`, { waitUntil: "commit", timeout: 90_000 });
    await hydratedSessionResponse;
    const trigger = page.getByRole("button", { name: "Changer le retrait ou la livraison", exact: true });
    await trigger.waitFor({ state: "visible", timeout: 60_000 });
    await trigger.click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor({ state: "visible", timeout: 15_000 });
    return dialog;
  } catch (error) {
    let body = "<unavailable>";
    try { body = (await page.locator("body").innerText({ timeout: 2_000 })).slice(-3_000); } catch {}
    const diagnostics = page.__f13Diagnostics ?? {};
    throw new Error(
      `Could not open the F-13 dialog; url=${page.url()} navigationStatus=${navigationResponse?.status() ?? "none"}; ` +
      `bodyTail=${JSON.stringify(body)}; requestFailures=${JSON.stringify(diagnostics.requestFailures ?? [])}; ` +
      `relevantResponses=${JSON.stringify(diagnostics.relevantResponses ?? [])}; cause=${error.stack || error}`,
    );
  }
}

async function submitOrderAction(page, saveButton, base, queryKey, expectedValue) {
  const responsePromise = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" && new URL(response.url()).pathname === `/account/orders/${REFERENCE}`,
    { timeout: 30_000 },
  );
  await saveButton.click();
  const response = await responsePromise;
  assert.ok(response.request().headers()["next-action"], "The submission should execute as a Next.js Server Action.");
  const headers = response.headers();
  const redirectHeader = headers["x-action-redirect"] ?? headers.location ?? "";
  const redirectTarget = redirectHeader.split(";")[0] ?? "";
  assert.equal(response.status(), 303, "The Server Action should redirect after handling the request.");
  assert.ok(redirectTarget, `The Server Action should expose a redirect target; response headers: ${JSON.stringify(headers)}`);
  const redirected = new URL(redirectTarget, base);
  assert.equal(redirected.pathname, `/account/orders/${REFERENCE}`);
  assert.equal(redirected.searchParams.get(queryKey), expectedValue);
  return { status: response.status(), redirect: redirected.toString() };
}

async function createTestPage(context, port, diagnostics) {
  const page = await context.newPage();
  page.__f13Diagnostics = { requestFailures: [], relevantResponses: [] };
  page.setDefaultTimeout(10_000);
  page.setDefaultNavigationTimeout(90_000);
  page.on("requestfailed", (request) => {
    page.__f13Diagnostics.requestFailures.push({ url: request.url(), error: request.failure()?.errorText ?? "unknown" });
  });
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (["/api/session", "/account", "/account/login", `/account/orders/${REFERENCE}`].includes(url.pathname)) {
      page.__f13Diagnostics.relevantResponses.push({ method: response.request().method(), path: url.pathname, status: response.status() });
    }
  });
  page.on("pageerror", (error) => diagnostics.pageErrors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") diagnostics.consoleErrors.push(message.text());
  });
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/account/login")) {
      const headers = request.headers();
      diagnostics.loginRequests.push({
        url: request.url(),
        origin: headers.origin ?? null,
        referer: headers.referer ?? null,
        contentType: headers["content-type"] ?? null,
        hasNextAction: Boolean(headers["next-action"]),
      });
    }
  });
  page.on("response", (response) => {
    if (response.request().method() === "POST" && response.url().includes("/account/login")) {
      diagnostics.loginResponses.push({ url: response.url(), status: response.status() });
    }
  });
  await page.route("**/*", (route) => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.hostname === "127.0.0.1" && requestUrl.port === String(port)) return route.continue();
    return route.abort();
  });
  return page;
}

async function main() {
  requireFreshDisposableStore();
  const port = await findAvailablePort();
  const { child: server, getOutput } = startIsolatedServer(port);
  let browser;
  try {
    await waitForServer(server, port, getOutput);
    const base = `http://127.0.0.1:${port}`;
    console.log(`PASS private mock server ready at ${base} with fixture ${DATA_DIR}`);

    browser = await chromium.launch({ args: ["--no-sandbox"] });
    const context = await browser.newContext({ viewport: { width: 1300, height: 900 } });
    const diagnostics = { pageErrors: [], consoleErrors: [], loginRequests: [], loginResponses: [] };
    let page = await createTestPage(context, port, diagnostics);

    const loginHydration = page.waitForResponse(
      (response) => response.request().method() === "GET" && new URL(response.url()).pathname === "/api/session",
      { timeout: 90_000 },
    );
    await page.goto(`${base}/account/login`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await loginHydration;
    await page.locator("#email").waitFor({ state: "visible", timeout: 60_000 });
    await page.locator("#email").fill(DEMO.email);
    await page.locator("#password").fill(DEMO.password);
    const loginResponsePromise = page.waitForResponse(
      (response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/account/login",
      { timeout: 30_000 },
    );
    await page.getByRole("button", { name: "Se connecter", exact: true }).click();
    const loginResponse = await loginResponsePromise;
    if (loginResponse.status() >= 400) {
      throw new Error(
        `Login Server Action returned HTTP ${loginResponse.status()}; request=${JSON.stringify(diagnostics.loginRequests)}; ` +
          `consoleErrors=${JSON.stringify(diagnostics.consoleErrors)}; pageErrors=${JSON.stringify(diagnostics.pageErrors)}`,
      );
    }
    assert.ok(diagnostics.loginRequests.some((request) => request.hasNextAction), "The demo sign-in should be submitted through a Next.js Server Action.");
    await page.waitForURL(
      (url) => url.pathname === "/account" || (url.pathname === "/account/login" && url.searchParams.has("erreur")),
      { timeout: 20_000 },
    );
    if (new URL(page.url()).pathname === "/account") {
      /* Le Server Action renvoie son redirect avant que la page cible ait fini
       * sa navigation. Attendre DOMContentLoaded évite d'interrompre ce rendu
       * avec le prochain `goto`, ce qui rendait le test dépendant du timing. */
      await page.waitForLoadState("domcontentloaded", { timeout: 120_000 });
      await page.locator("main").waitFor({ state: "visible", timeout: 30_000 });
    }
    if (new URL(page.url()).pathname !== "/account") {
      throw new Error(
        `Synthetic demo sign-in did not succeed (${page.url()}); feedback: ${(await page.locator("body").innerText()).slice(-1200)}; ` +
          `request=${JSON.stringify(diagnostics.loginRequests)}; responses=${JSON.stringify(diagnostics.loginResponses)}`,
      );
    }
    console.log("PASS synthetic demo sign-in on the isolated local server");

    const seeded = readDb();
    assert.equal(seeded.customers.length, 1, "The fresh fixture should contain only its seeded synthetic demo account.");
    assert.equal(seeded.customers[0].emailNormalized, DEMO.email, "The seeded account should be the documented synthetic demo account.");
    assert.equal(seeded.orderOverrides?.[REFERENCE], undefined, "The target demo order should not already have an override.");
    assert.equal(
      seeded.audit.filter((entry) => entry.action === "order.override" && entry.entity === REFERENCE).length,
      0,
      "The fresh target order should have no prior override audit event.",
    );

    let dialog = await openChangeDialog(page, base);
    const valid = await chooseRenderedSlot(page, dialog);
    const validAction = await submitOrderAction(
      page,
      dialog.getByRole("button", { name: "Enregistrer le nouveau créneau", exact: true }),
      base,
      "ok",
      "modification-enregistree",
    );
    console.log(`PASS F-13 save action returned ${validAction.status} to ${validAction.redirect}`);

    const afterValid = readDb();
    const savedOverride = afterValid.orderOverrides?.[REFERENCE];
    assert.ok(savedOverride, "The valid server-rendered choice should create an override.");
    assert.equal(savedOverride.mode, valid.mode);
    assert.equal(savedOverride.slotDate, valid.date);
    assert.equal(savedOverride.slotStartTime, valid.choice.split("|")[2]);
    const successfulOverrideCount = afterValid.audit.filter((entry) => entry.action === "order.override" && entry.entity === REFERENCE).length;
    assert.equal(successfulOverrideCount, 1, "Exactly one successful F-13 override should be audited.");
    console.log(`PASS current server-rendered choice saved and persisted (${valid.mode}, ${valid.date})`);

    const rejectionCases = [
      { value: "pickup|9999-12-31|10:00", label: "well-formed but unavailable" },
      { value: "pickup|demain|midi", label: "malformed" },
    ];
    await page.close();
    page = await createTestPage(context, port, diagnostics);
    for (let index = 0; index < rejectionCases.length; index += 1) {
      const testCase = rejectionCases[index];
      dialog = await openChangeDialog(page, base);
      await chooseRenderedSlot(page, dialog);
      const hidden = dialog.locator('input[name="slotChoice"]');
      await hidden.evaluate((input, value) => { input.value = value; }, testCase.value);
      assert.equal(await hidden.inputValue(), testCase.value, "The tampered form should contain the test value.");
      const save = dialog.getByRole("button", { name: "Enregistrer le nouveau créneau", exact: true });
      assert.ok(await save.isEnabled(), "The UI is enabled only because a real current slot was selected before tampering.");
      const rejectedAction = await submitOrderAction(page, save, base, "erreur", "creneau-indisponible");
      console.log(`PASS rejected F-13 action returned ${rejectedAction.status} to ${rejectedAction.redirect}`);

      const afterRejected = readDb();
      assert.deepEqual(afterRejected.orderOverrides?.[REFERENCE], savedOverride, "A rejected choice must not alter the saved override.");
      assert.equal(
        afterRejected.audit.filter((entry) => entry.action === "order.override" && entry.entity === REFERENCE).length,
        successfulOverrideCount,
        "A rejected choice must not add an override audit event.",
      );
      console.log(`PASS ${testCase.label} choice rejected without mutation`);
      if (index < rejectionCases.length - 1) {
        await page.close();
        page = await createTestPage(context, port, diagnostics);
      }
    }

    assert.deepEqual(diagnostics.pageErrors, [], `Browser page errors: ${diagnostics.pageErrors.join(" | ")}`);
    console.log("PASS no browser page errors");
    console.log("F-13 valid-save, persistence, malformed-input rejection, unavailable-choice rejection, and no-mutation checks passed.");
    console.log(`Disposable evidence store retained at ${DATA_DIR}; only the synthetic demo order was changed.`);
  } catch (error) {
    console.error(`Isolated Next.js server output (tail):\n${getOutput()}`);
    throw error;
  } finally {
    if (browser) await browser.close();
    await stopServer(server);
  }
}

main().catch((error) => {
  console.error("F-13 isolated integration check failed:", error.stack || error);
  process.exitCode = 1;
});
