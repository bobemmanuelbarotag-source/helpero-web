import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const project = "demo-helpero-f1";
const auth = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1";
const firestore = "http://127.0.0.1:8080/v1/projects/" + project + "/databases/(default)/documents";
const password = "F7-Example-password-21";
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

async function account(name, roles, skills = null, fixtureEmail) {
  const email = fixtureEmail ?? ("f7-" + name.toLowerCase().replaceAll(" ", "-") + "-" + nonce + "@example.test");
  const sign = method => fetch(auth + "/accounts:" + method + "?key=demo-helpero-local", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: fixtureEmail ? "password123" : password, returnSecureToken: true }),
  });
  let response = await sign("signUp");
  if (fixtureEmail && (await response.clone().json()).error?.message === "EMAIL_EXISTS") {
    response = await sign("signInWithPassword");
  }
  assert.equal(response.status, 200, await response.clone().text());
  const { localId: uid, idToken: token } = await response.json();
  await seed("/accounts/" + uid, { displayName: string(name), roles: strings(roles), bookingVerified: bool(true) });
  if (skills) await seed("/profiles/" + uid, {
    displayName: string(name), about: string("Classroom profile fixture."), municipality: string("Daet"),
    skillIds: strings(skills), available: bool(true), directoryApproved: bool(true),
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
  await route(page, "");
  await page.locator(".hero-signin-strip .hero-signin-link").filter({
    hasText: role === "worker" ? "Worker sign-in" : "Client sign-in",
  }).click();
  await control(page, "Email").fill(fixture.email);
  await control(page, "Password").fill(fixture.password ?? password);
  await button(page, "Log in").click();
  await heading(page, (role === "worker" ? "Worker" : "Client") + " dashboard");
}

let browser;
try {
  const client = await account("Release Client", ["client"]);
  const worker = await account("Release Worker", ["worker"]);
  const demoClient = await account("Gaile Avellana", ["client"], null, "classroom-client@helpero.example");
  const demoWorker = await account("Anna R.", ["worker"], ["house-cleaning"], "classroom-anna@helpero.example");
  browser = await chromium.launch({
    ...(process.env.HELPERO_CHROME ? { executablePath: process.env.HELPERO_CHROME } : {}),
    args: ["--no-first-run"],
  });
  const phone = await browser.newContext({ viewport: { width: 320, height: 812 } });
  const laptop = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const [a, b] = await Promise.all([phone.newPage(), laptop.newPage()]);
  for (const attempt of ["bookings", "tasks", "notifications", "chat/invalid", "profile"]) {
    await route(a, attempt);
    await a.locator(".role-selection .hero-title").waitFor();
  }
  assert.equal(await a.getByRole("heading", { name: "HELPERO Firebase sign-in" }).count(), 0);
  for (const width of [320, 375, 768, 1280]) {
    await a.setViewportSize({ width, height: 812 });
    assert.equal(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true, "Landing page has horizontal overflow at " + width + " px");
  }
  await a.setViewportSize({ width: 320, height: 812 });
  await route(a, "signup/client");
  await a.getByRole("link", { name: "Create a browser demo account" }).click();
  await heading(a, "Create client account");
  assert.equal(new URL(a.url()).searchParams.get("firebase"), "demo");
  await a.goto(base + "#/");
  for (const [page, role, email, name] of [
    [a, "client", "client@helpero.com", "Gaile"],
    [b, "worker", "anna@helpero.com", "Anna"],
  ]) {
    await route(page, "login/" + role);
    assert.equal(await page.getByRole("link", { name: "Use a browser demo account" }).count(), 0);
    await page.goto(new URL("?firebase=demo#/login/" + role, base).href);
    await control(page, "Email").fill(email);
    await control(page, "Password").fill("password123");
    await button(page, "Log in").click();
    await page.locator(".dashboard-shell").waitFor();
    assert.equal(new URL(page.url()).searchParams.get("firebase"), "demo");
    await heading(page, "Hi, " + name);
  }
  // Use a clean context to exercise the public demo landing and language switch.
  const guest = await browser.newPage();
  await guest.goto(new URL("?firebase=demo", base).href);
  const signup = guest.locator(".role-selection .hero-btn-primary");
  await signup.waitFor();
  const english = await signup.textContent();
  await guest.evaluate(async () => (await import("/js/i18n.js")).setLanguage("fil"));
  await guest.waitForFunction(previous => document.querySelector(".hero-btn-primary")?.textContent !== previous, english);
  await route(guest, "login/client");
  await control(guest, "Email").fill("anna@helpero.com");
  await control(guest, "Password").fill("password123");
  await button(guest, "Log in").click();
  await status(guest, "Use the worker sign-in for this demo account.");
  await route(guest, "forgot-password/client");
  await control(guest, "Email").fill("client@helpero.com");
  await button(guest, "Send reset link").click();
  await status(guest, "Use the password provided for the demo account.");
  await guest.close();
  for (const [fixture, role, email] of [
    [demoClient, "client", "client@helpero.com"],
    [demoWorker, "worker", "anna@helpero.com"],
  ]) {
    const page = await browser.newPage();
    await signIn(page, {email, password:"password123"}, role);
    const uid = await page.evaluate(async () => {
      const {getAuth} = await import("https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js");
      return getAuth().currentUser?.uid;
    });
    assert.equal(uid, fixture.uid);
    await route(page, "account");
    await heading(page, "Account settings");
    assert.equal(await page.getByRole("button", {name:"Change password", exact:true}).count(), 0);
    await page.close();
  }
  console.log("PASS both demo emails sign in to their Firebase accounts directly from the normal forms");
  await Promise.all([signIn(a, client, "client"), signIn(b, worker, "worker")]);

  await route(a, "bookings");
  await heading(a, "Bookings");
  await route(a, "notifications");
  await status(a, "No notifications yet.");
  await a.goBack();
  await heading(a, "Bookings");
  await a.goForward();
  await heading(a, "Notifications");
  await a.reload();
  await status(a, "No notifications yet.");
  await route(a, "messages");
  await status(a, "No conversations yet.");
  await route(b, "tasks");
  await status(b, "No matching open tasks yet.");
  await status(b, "No applications yet.");
  console.log("PASS signed-out deep links, local demo link, separate session state, Back/Forward, reload, and empty lists");

  for (const [path, title] of [
    ["task/invalid", "Task unavailable"], ["booking/invalid", "Booking unavailable"],
    ["chat/invalid", "Conversation unavailable"], ["review/invalid", "Review unavailable"],
  ]) {
    await route(a, path);
    await heading(a, title);
  }
  await route(a, "worker/invalid");
  await status(a, "This profile is unavailable.");
  await a.context().setOffline(true);
  await a.locator("#connectivity-banner").waitFor();
  assert.equal(await a.locator("#connectivity-banner").evaluate(node => node.classList.contains("is-offline")), true);
  await a.context().setOffline(false);
  await a.locator("#connectivity-banner.is-online").waitFor();
  await route(a, "home");
  await heading(a, "Client dashboard");
  for (const [page, role] of [[a, "Client"], [b, "Worker"]]) {
    await route(page, "home");
    await heading(page, role + " dashboard");
    const nav = page.locator(".connected-home-banner + .connected-home-nav");
    assert.deepEqual(await nav.locator("a").evaluateAll(links => links.map(link => link.getAttribute("href"))),
      ["#/bookings", "#/tasks", "#/messages", "#/notifications", "#/profile", "#/account"]);
    assert.equal(await nav.locator(":scope > :last-child").textContent(), "Log out");
    for (const width of [320, 375, 680, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 812 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true,
        role + " dashboard has horizontal overflow at " + width + " px");
      assert.equal(await nav.locator(":scope > *").evaluateAll(items => items.every(item => item.offsetHeight >= 44)), true,
        role + " dashboard has a short navigation target at " + width + " px");
    }
  }
  console.log("PASS both dashboards show one ordered navigation grid below the banner with Log out last");
  for (const width of [320, 375, 768, 1280]) {
    await a.setViewportSize({ width, height: 812 });
    for (const routeName of ["home", "post", "notifications", "tasks", "messages"]) {
      await route(a, routeName);
      assert.equal(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true, routeName + " has horizontal overflow at " + width + " px");
    }
  }
  await route(a, "home");
  await button(a, "Log out").click();
  await a.locator(".role-selection .hero-title").waitFor();
  await route(a, "notifications");
  await a.locator(".role-selection .hero-title").waitFor();
  await route(b, "home");
  await heading(b, "Worker dashboard");
  console.log("PASS invalid record recovery, offline/reconnect, 320/375/768/1280 px, and independent logout");
} finally {
  await browser?.close();
  server.close();
}
