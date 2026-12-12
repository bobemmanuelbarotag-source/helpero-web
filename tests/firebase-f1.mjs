import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const driver = process.env.HELPERO_PLAYWRIGHT_PATH;
const { chromium } = await import(driver ? pathToFileURL(driver).href : "playwright-core");
const root = fileURLToPath(new URL("../", import.meta.url));
const projectId = "demo-helpero-f1";
const authBase = "http://127.0.0.1:9099";
const docs = "http://127.0.0.1:8080/v1/projects/" + projectId + "/databases/(default)/documents";
const password = "Example-password-21";
const attemptId = randomUUID().slice(0, 8);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg" };
const screenshotDir = process.env.HELPERO_SCREENSHOTS;

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://127.0.0.1");
    const filename = resolve(root, "." + decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname));
    const fromRoot = relative(root, filename);
    if (fromRoot === ".." || fromRoot.startsWith(".." + sep) || !types[extname(filename)]) {
      response.writeHead(404).end();
      return;
    }
    const body = await readFile(filename);
    response.writeHead(200, { "Content-Type": types[extname(filename)] }).end(body);
  } catch {
    response.writeHead(404).end();
  }
});

async function provision(name, roles) {
  const email = name.toLowerCase() + "." + attemptId + "@example.test";
  const auth = await fetch(authBase + "/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-helpero-local", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  assert.equal(auth.status, 200, await auth.clone().text());
  const { localId, idToken } = await auth.json();
  const recordUrl = docs + "/accounts/" + localId;
  const record = await fetch(recordUrl, {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ fields: {
      displayName: { stringValue: "Demo " + name },
      roles: { arrayValue: { values: roles.map(role => ({ stringValue: role })) } },
    } }),
  });
  assert.equal(record.status, 200, await record.clone().text());
  return { email, localId, idToken, recordUrl };
}

async function heading(page, name) {
  await page.getByRole("heading", { name, exact: true, level: 1 }).waitFor();
}

async function login(page, member, secret = password) {
  await page.getByLabel("Email", { exact: true }).fill(member.email);
  await page.getByLabel("Password", { exact: true }).fill(secret);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
}

async function field(page, name, value) {
  await page.getByLabel(name, { exact: true }).fill(value);
}

const listen = () => new Promise((done, fail) => {
  server.once("error", fail);
  server.listen(0, "127.0.0.1", done);
});

await listen();
let browser;
try {
  const base = "http://127.0.0.1:" + server.address().port + "/";
  const url = hash => base + "?firebase=emulator" + hash;
  browser = await chromium.launch({
    ...(process.env.HELPERO_CHROME ? { executablePath: process.env.HELPERO_CHROME } : {}),
    args: ["--no-first-run"],
  });
  if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
  for (const [width, height] of [[375, 812], [1280, 900]]) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    await page.goto(base + "#/");
    await page.getByRole("link", { name: /client/i }).first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (screenshotDir) await page.screenshot({ path: resolve(screenshotDir, "baseline-" + width + ".png") });
    await context.close();
  }
  console.log("PASS original browser demo and baseline screenshots at 375 and 1280 px");

  const assistant = await browser.newPage();
  await assistant.goto(base + "tests/assistant.html");
  await assistant.waitForFunction(() => document.querySelector("#results").dataset.failed !== undefined);
  assert.equal(await assistant.locator("#results").getAttribute("data-failed"), "0");
  console.log((await assistant.locator("#results").textContent()).match(/\d+\/\d+ groups passed/)[0] + " (assistant regression)");
  await assistant.close();

  const client = await provision("Client", ["client"]);
  const worker = await provision("Worker", ["worker"]);
  const outsider = await provision("Outsider", ["client", "worker"]);
  assert.equal(new Set([client.localId, worker.localId, outsider.localId]).size, 3);
  const headers = user => ({ Authorization: "Bearer " + user.idToken });
  assert.equal((await fetch(client.recordUrl, { headers: headers(client) })).status, 200);
  assert.equal((await fetch(client.recordUrl, { headers: headers(outsider) })).status, 403);
  assert.equal((await fetch(client.recordUrl)).status, 403);
  assert.equal((await fetch(docs + "/accounts", { headers: headers(client) })).status, 403);
  assert.equal((await fetch(client.recordUrl, { method: "DELETE", headers: headers(client) })).status, 403);
  console.log("PASS private account rules: owner read, third party and guest denied, list and client write denied");

  const a = await browser.newPage({ viewport: { width: 375, height: 812 } });
  const b = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  a.on("pageerror", error => console.error("Client page:", error));
  b.on("pageerror", error => console.error("Worker page:", error));
  await a.goto(url("#/account"));
  await a.locator(".role-selection .hero-title").waitFor();
  await a.locator(".hero-signin-strip").getByRole("link", { name: "Client sign-in" }).click();
  await login(a, client, "Wrong-password-93");
  await a.getByText("Could not sign in with that email and password.").waitFor();
  await login(a, client);
  await heading(a, "Client dashboard");
  await b.goto(url("#/login/worker"));
  await login(b, worker);
  await heading(b, "Worker dashboard");
  for (const [page, role, fixture] of [[a, "Client", client], [b, "Worker", worker]]) {
    await page.reload();
    await heading(page, role + " dashboard");
    const uid = await page.evaluate(async () => {
      const { getAuth } = await import("https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js");
      return getAuth().currentUser?.uid;
    });
    assert.equal(uid, fixture.localId);
    if (screenshotDir) await page.screenshot({ path: resolve(screenshotDir, "firebase-" + role.toLowerCase() + ".png") });
  }
  console.log("PASS two isolated app sessions, distinct UIDs, wrong-password rejection and identity restored on refresh");

  await a.getByRole("link", { name: "Account settings" }).click();
  await heading(a, "Account settings");
  await a.reload();
  await heading(a, "Account settings");
  await field(a, "Current password", password);
  await field(a, "New password", "Example-password-22");
  await field(a, "Confirm new password", "Example-password-22");
  await a.getByRole("button", { name: "Change password" }).click();
  await a.getByText("Password updated.").waitFor();
  await a.getByRole("link", { name: "Back to dashboard" }).click();
  await a.getByRole("button", { name: "Log out" }).click();
  await a.locator(".role-selection .hero-title").waitFor();
  await a.goto(url("#/account"));
  await a.locator(".role-selection .hero-title").waitFor();
  await heading(b, "Worker dashboard");

  await a.goto(url("#/forgot-password/client"));
  await field(a, "Email", client.email);
  await a.getByRole("button", { name: "Send reset link" }).click();
  await a.getByText(/check its inbox for a link/).waitFor();
  const oob = await fetch(authBase + "/emulator/v1/projects/" + projectId + "/oobCodes");
  assert.equal(oob.status, 200);
  assert.ok((await oob.json()).oobCodes.some(entry => entry.email === client.email && entry.requestType === "PASSWORD_RESET"));
  await a.goto(url("#/login/client"));
  await login(a, client, "Example-password-22");
  await heading(a, "Client dashboard");
  console.log("PASS protected links, password change, password reset link generated by emulator and isolated logout");

  const c = await browser.newPage();
  await c.goto(url("#/login/client"));
  await login(c, outsider);
  await heading(c, "Client dashboard");
  await c.getByRole("button", { name: "Switch to Worker" }).click();
  await heading(c, "Worker dashboard");
  await c.reload();
  await heading(c, "Worker dashboard");
  await c.goto(url("#/admin/verifications"));
  await heading(c, "Worker dashboard");
  await c.goto(url("#/verify"));
  await heading(c, "Feature pending");
  console.log("PASS provisioned dual-role switch persisted, admin route guarded, future cloud features show pending");
} finally {
  try {
    await browser?.close();
  } finally {
    server.close();
  }
}
