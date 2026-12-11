import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const project = "demo-helpero-f1";
const auth = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1";
const firestore = "http://127.0.0.1:8080/v1/projects/" + project + "/databases/(default)/documents";
const password = "F2-Example-password-21";
const nonce = randomUUID().slice(0, 8);
const driver = process.env.HELPERO_PLAYWRIGHT_PATH;
const { chromium } = await import(driver ? pathToFileURL(driver).href : "playwright-core");
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg" };

async function request(path, token, { method = "GET", body } = {}) {
  return fetch(firestore + path, {
    method,
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

const string = stringValue => ({ stringValue });
const bool = booleanValue => ({ booleanValue });
const strings = values => ({ arrayValue: { values: values.map(string) } });
const seed = async (path, fields) => {
  const result = await request(path, "owner", { method: "PATCH", body: { fields } });
  assert.equal(result.status, 200, await result.text());
};

async function account(name, roles, approved = false) {
  const email = "f2-" + name.toLowerCase().replaceAll(" ", "-") + "-" + nonce + "@example.test";
  const response = await fetch(auth + "/accounts:signUp?key=demo-helpero-local", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  assert.equal(response.status, 200, await response.clone().text());
  const { localId: uid, idToken: token } = await response.json();
  await seed("/accounts/" + uid, { displayName: string(name), roles: strings(roles), bookingVerified: bool(true) });
  if (approved) await seed("/profiles/" + uid, {
    displayName: string(name), about: string("Classroom profile fixture."), municipality: string("Daet"),
    skillIds: strings(["plumbing"]), available: bool(true), directoryApproved: bool(true),
  });
  return { uid, token, email };
}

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
await new Promise((done, fail) => {
  server.once("error", fail);
  server.listen(0, "127.0.0.1", done);
});
const base = "http://127.0.0.1:" + server.address().port + "/?firebase=emulator";
const route = (page, hash) => page.goto(base + "#/" + hash);
const heading = (page, name) => page.getByRole("heading", { name, exact: true }).waitFor();
const status = (page, text) => page.getByText(text, { exact: true }).waitFor();
const button = (page, name) => page.getByRole("button", { name, exact: true });
const control = (page, name) => page.getByLabel(name, { exact: true });

async function signIn(page, fixture, role) {
  await route(page, "login/" + role);
  await control(page, "Email").fill(fixture.email);
  await control(page, "Password").fill(password);
  await button(page, "Log in").click();
  await heading(page, (role === "worker" ? "Worker" : "Client") + " dashboard");
}

async function mockGemini(page) {
  await page.route("**/js/app.js", async route => {
    const original = await route.fetch();
    const script = (await original.text()).replace('generateDraft: mode === "connected"', 'generateDraft: mode === "emulator"');
    await route.fulfill({ response: original, body: script });
  });
  await page.route("**/js/firebase/config.js", async route => {
    const original = await route.fetch();
    const script = (await original.text()).replace('appCheckSiteKey = ""', 'appCheckSiteKey = "test-site-key"');
    await route.fulfill({ response: original, body: script });
  });
  await page.route("https://www.gstatic.com/firebasejs/12.11.0/firebase-app-check.js", route => route.fulfill({
    contentType: "text/javascript",
    body: "export const initializeAppCheck=()=>({}); export const getToken=async()=>({token:'fixture'}); export class ReCaptchaEnterpriseProvider {}; export class CustomProvider {};",
  }));
  await page.route("https://www.gstatic.com/firebasejs/12.11.0/firebase-ai.js", route => route.fulfill({
    contentType: "text/javascript",
    body: `
      export const getAI = () => ({});
      export class GoogleAIBackend {}
      export const Schema = {object: o => o, enumString: o => o, string: () => ({})};
      export function getGenerativeModel(_, config) {
        if (config.model !== "gemini-3.5-flash-lite" || config.generationConfig.responseMimeType !== "application/json") throw Error("Wrong AI configuration");
        return { async generateContent(text) {
          window.f4Calls = (window.f4Calls || 0) + 1;
          await new Promise(resolve => setTimeout(resolve, 240));
          if (text.includes("quota")) throw Error("429 RESOURCE_EXHAUSTED");
          if (text.includes("unexpected category")) return {response:{text:()=>JSON.stringify({categoryId:"painting",description:"A task with an invalid category."})}};
          const generated = text.includes("gripo")
            ? "Pakiayos ang tumutulong gripo sa kusina. Suriin kung saan nanggagaling ang tagas at ayusin ito."
            : "Repair the leaking kitchen faucet and check that it no longer drips.";
          return {response:{text:()=>JSON.stringify({categoryId:"plumbing",description:generated})}};
        } };
      }
    `,
  }));
}

const launcher = page => button(page, "Ask HELPERO");
const drawer = page => page.getByRole("dialog", { name: "Ask HELPERO", exact: true });
const draftMode = page => drawer(page).getByRole("button", { name: "Help me write a task", exact: true });
const prompt = page => control(page, "Describe the job");
async function send(page, wording) {
  await prompt(page).fill(wording);
  await button(page, "Generate draft").click();
}

let browser;
try {
  const client = await account("DemoClient", ["client"]);
  const worker = await account("DemoWorker", ["worker"]);
  browser = await chromium.launch({
    ...(process.env.HELPERO_CHROME ? { executablePath: process.env.HELPERO_CHROME } : {}),
    args: ["--no-first-run"],
  });
  const a = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const b = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await Promise.all([mockGemini(a), mockGemini(b)]);
  await Promise.all([signIn(a, client, "client"), signIn(b, worker, "worker")]);

  await launcher(a).click();
  await drawer(a).waitFor();
  await button(a, "Change a booking").click();
  await a.getByText(/cancel with a reason/i).waitFor();
  await a.keyboard.press("Escape");
  await drawer(a).waitFor({ state:"hidden" });
  assert.equal(await launcher(a).evaluate(button => button === document.activeElement), true);

  await route(a, "post");
  await heading(a, "Post a task");
  const taskDescription = control(a, "Task description");
  await taskDescription.fill("An unfinished manual description");
  const trigger = a.getByRole("form", { name: "Task draft" }).getByRole("button", { name: "Help me write a task", exact: true });
  await trigger.click();
  await prompt(a).fill("May tumutulong gripo sa kusina, kailangan ko ng tubero.");
  await button(a, "Close assistant").click();
  assert.equal(await taskDescription.inputValue(), "An unfinished manual description");
  assert.equal(await trigger.evaluate(button => button === document.activeElement), true);
  await trigger.click();
  assert.match(await prompt(a).inputValue(), /gripo/);
  await button(a, "Generate draft").click();
  await status(a, "Gemini is drafting…");
  assert.equal(await button(a, "Generate draft").isEnabled(), false);
  await status(a, "Gemini suggestion");
  assert.equal(await a.evaluate(() => window.f4Calls), 1);
  await button(a, "Use draft").click();
  await drawer(a).waitFor({ state: "hidden" });
  assert.equal(await control(a, "Service category").inputValue(), "plumbing");
  assert.match(await taskDescription.inputValue(), /gripo/);
  await taskDescription.fill("Pakisuri at ayusin ang tumutulong gripo sa kusina.");
  await button(a, "Review draft").click();
  await a.getByText(/Draft is ready for review/).waitFor();
  await launcher(a).click();
  await draftMode(a).click();
  await send(a, "Repair the leaking kitchen faucet.");
  await a.getByText("Repair the leaking kitchen faucet and check that it no longer drips.", {exact:true}).waitFor();
  await send(a, "Return an unexpected category.");
  await a.getByText(/suggestion was incomplete/).waitFor();
  assert.equal(await button(a, "Use draft").count(), 0);
  await send(a, "Simulate the quota limit.");
  await a.getByText(/request limit was reached/).waitFor();
  await a.context().setOffline(true);
  await send(a, "Repair the tap while offline.");
  await drawer(a).locator(".ask-status").getByText(/You're offline/).waitFor();
  await a.context().setOffline(false);
  await button(a, "Write task manually").click();
  assert.equal(await taskDescription.inputValue(), "Pakisuri at ayusin ang tumutulong gripo sa kusina.");
  await control(a, "Municipality / City").selectOption("Daet");
  await control(a, "Barangay").selectOption("Bagasbas");
  await control(a, "House no. / street").fill("12 Gemini Demo Street");
  const nextDay = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  await control(a, "Preferred date").fill(nextDay);
  await control(a, "Preferred time").fill("14:00");
  await control(a, "Hourly rate (₱)").fill("500");
  await button(a, "Review task").click();
  await a.getByRole("dialog", { name: "Confirm task post" }).getByRole("button", { name: "Post task" }).click();
  await heading(a, "Task details");
  await status(a, "Pakisuri at ayusin ang tumutulong gripo sa kusina.");
  await a.reload();
  await status(a, "Pakisuri at ayusin ang tumutulong gripo sa kusina.");

  await launcher(b).click();
  assert.equal(await draftMode(b).count(), 0);
  await button(b, "Incoming requests").click();
  await b.getByText(/no pending booking requests/i).waitFor();
  await b.keyboard.press("Escape");
  await route(b, "post");
  await heading(b, "Page unavailable");
  await route(a, "assistant");
  await heading(a, "Ask HELPERO");
  await button(a, "Ask about HELPERO").click();
  await button(a, "Booking status").click();
  await a.getByText(/You have no bookings/).waitFor();
  assert.equal(await launcher(a).count(), 0);

  await route(a, "home");
  for (const width of [320,375,768,1280]) {
    await a.setViewportSize({ width, height: 812 });
    await launcher(a).click();
    await draftMode(a).click();
    const measured = await drawer(a).evaluate(dialog => ({
      viewport: innerWidth, right: dialog.getBoundingClientRect().right,
      fit: document.documentElement.scrollWidth <= innerWidth &&
        dialog.querySelector(".ask-body").scrollWidth <= dialog.querySelector(".ask-body").clientWidth,
    }));
    assert.ok(measured.fit, "Horizontal overflow at " + width + " px");
    assert.equal(Math.round(measured.right), measured.viewport);
    await a.keyboard.press("Escape");
  }
  console.log("PASS F4 with mocked Gemini: edited Taglish draft persisted through shared posting, English draft, failure fallbacks, role guard, focus, and 320/375/768/1280 px widths.");
} finally {
  await browser?.close();
  server.close();
}
