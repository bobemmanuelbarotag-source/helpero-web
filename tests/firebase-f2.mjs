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
const nameSuffix = nonce.replace(/[0-9]/g, digit => "abcdefghij"[Number(digit)]);
const initialWorkerName = "Worker " + nameSuffix;
const workerName = "Mateo Plumber " + nameSuffix;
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
  await seed("/accounts/" + uid, { displayName: string(name), roles: strings(roles) });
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
const sdk = "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

async function signIn(page, fixture, role) {
  await route(page, "login/" + role);
  await control(page, "Email").fill(fixture.email);
  await control(page, "Password").fill(password);
  await button(page, "Log in").click();
  await heading(page, (role === "worker" ? "Worker" : "Client") + " dashboard");
}

async function testPhoto(page, color) {
  const encoded = await page.evaluate(color => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 768;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png").split(",")[1];
  }, color);
  return { name: "profile.png", mimeType: "image/png", buffer: Buffer.from(encoded, "base64") };
}

async function waitForPhoto(page, oldUrl = "") {
  const avatar = page.locator(".cloud-avatar img");
  await avatar.waitFor();
  await avatar.evaluate(image => image.decode());
  const values = await avatar.evaluate(image => [image.naturalWidth, image.naturalHeight, image.src]);
  assert.deepEqual(values.slice(0, 2), [256, 192]);
  assert.ok(values[2].startsWith("blob:"));
  assert.notEqual(values[2], oldUrl);
  return values[2];
}

let browser;
try {
  const client = await account("Client", ["client"]);
  const worker = await account(initialWorkerName, ["worker", "client"], true);
  const observer = await account("Observer", ["client"]);
  const pending = await account("Pending", ["worker"]);
  const phoneTail = String(parseInt(nonce, 16)).slice(-9).padStart(9, "0");
  const phone = "+639" + phoneTail;

  browser = await chromium.launch({
    ...(process.env.HELPERO_CHROME ? { executablePath: process.env.HELPERO_CHROME } : {}),
    args: ["--no-first-run"],
  });
  const a = await browser.newPage({ viewport: { width: 375, height: 812 } });
  const b = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const c = await browser.newPage({ viewport: { width: 768, height: 900 } });
  a.on("pageerror", error => console.error("Client browser:", error.message));
  b.on("pageerror", error => console.error("Worker browser:", error.message));
  await Promise.all([signIn(a, client, "client"), signIn(b, worker, "worker"), signIn(c, observer, "client")]);

  await a.getByRole("link", { name: "Find workers" }).click();
  await heading(a, "Worker directory");
  await heading(a, initialWorkerName);
  await route(b, "account");
  await control(b, "Display name").fill(workerName);
  await control(b, "About me").fill("Fixes leaky faucets around Camarines Norte.");
  await control(b, "Public municipality").selectOption("Labo");
  await control(b, "Profile photo").setInputFiles(await testPhoto(b, "#1055aa"));
  await button(b, "Save shared profile").click();
  await status(b, "Shared profile saved.");
  await heading(a, workerName);
  const editedCard = a.getByRole("article").filter({ has: a.getByRole("heading", { name: workerName, exact: true }) });
  await editedCard.getByText("Labo, Camarines Norte", { exact: true }).waitFor();
  await editedCard.locator(".cloud-avatar img").waitFor();

  await control(a, "Category").selectOption("gardening");
  await status(a, "No available verified workers in this category.");
  await control(a, "Category").selectOption("plumbing");
  await heading(a, workerName);
  await a.getByRole("link", { name: "View profile for " + workerName, exact: true }).click();
  await heading(a, "Worker profile");
  await status(a, "Fixes leaky faucets around Camarines Norte.");
  const firstUrl = await waitForPhoto(a);

  await control(b, "Profile photo").setInputFiles(await testPhoto(b, "#d99b25"));
  await button(b, "Save shared profile").click();
  await status(b, "Shared profile saved.");
  await a.waitForFunction(oldUrl => document.querySelector(".cloud-avatar img")?.src !== oldUrl, firstUrl);
  await waitForPhoto(a, firstUrl);
  await a.reload();
  await heading(a, workerName);
  await waitForPhoto(a);
  await control(b, "Remove profile photo").check();
  await button(b, "Save shared profile").click();
  await status(b, "Shared profile saved.");
  await status(a, "MP");
  await a.reload();
  await status(a, "MP");
  console.log("PASS worker name, municipality and 256px JPEG propagated to directory and details. Replace and remove survived reload.");

  await control(b, "Available for work").uncheck();
  await button(b, "Save shared profile").click();
  await status(b, "Shared profile saved.");
  await status(a, "This profile is unavailable.");
  await control(b, "Available for work").check();
  await button(b, "Save shared profile").click();
  await status(b, "Shared profile saved.");
  await heading(a, workerName);

  await route(a, "account");
  await control(a, "Display name").fill("Ana Client");
  await control(a, "Profile photo").setInputFiles(await testPhoto(a, "#007774"));
  await button(a, "Save shared profile").click();
  await status(a, "Shared profile saved.");
  await route(a, "profile");
  const share = await control(a, "Profile link for signed-in members").inputValue();
  await b.goto(share);
  await heading(b, "Ana Client");
  const clientPhoto = await waitForPhoto(b);
  await route(a, "account");
  await control(a, "Display name").fill("Ana Updated");
  await control(a, "Profile photo").setInputFiles(await testPhoto(a, "#651090"));
  await button(a, "Save shared profile").click();
  await status(a, "Shared profile saved.");
  await heading(b, "Ana Updated");
  await b.waitForFunction(oldUrl => document.querySelector(".cloud-avatar img")?.src !== oldUrl, clientPhoto);
  await waitForPhoto(b, clientPhoto);
  console.log("PASS client name and replacement photo update in the worker session while it remains open");

  await control(a, "PH mobile number").fill("09" + phoneTail);
  await control(a, "Contact municipality").selectOption("Daet");
  await control(a, "Barangay").selectOption("Bagasbas");
  await control(a, "Street address").fill("123 Demo Street");
  await button(a, "Save private details").click();
  await status(a, "Private details saved.");
  await a.reload();
  assert.equal(await control(a, "PH mobile number").inputValue(), phone);
  assert.equal(await control(a, "Street address").inputValue(), "123 Demo Street");
  assert.equal(await b.getByText("123 Demo Street", { exact: true }).count(), 0);

  const privatePath = "/accounts/" + client.uid + "/private/contact";
  const profilePath = "/profiles/" + client.uid;
  const avatarPath = "/avatars/" + client.uid;
  const response = await request(privatePath, client.token);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).fields.phone.stringValue, phone);
  assert.equal((await request(privatePath, observer.token)).status, 403);
  assert.equal((await request("/phoneClaims/" + encodeURIComponent(phone), observer.token)).status, 403);
  assert.equal((await request("/phoneClaims", observer.token)).status, 403);
  assert.equal((await request(profilePath)).status, 403);
  assert.equal((await request(avatarPath)).status, 403);
  assert.equal((await request("/profiles", client.token)).status, 403);
  const publicProfile = await (await request(profilePath, observer.token)).json();
  for (const name of ["street", "barangay", "phone", "email"]) assert.equal(name in publicProfile.fields, false);

  const update = (path, member, field, value) => request(path + "?updateMask.fieldPaths=" + field,
    member.token, { method: "PATCH", body: { fields: { [field]: value } } });
  assert.equal((await update(profilePath, observer, "displayName", string("Changed By Observer"))).status, 403);
  assert.equal((await update(profilePath, client, "phone", string(phone))).status, 403);
  assert.equal((await update(profilePath, client, "directoryApproved", bool(true))).status, 403);
  assert.equal((await request(avatarPath, observer.token, {method:"DELETE"})).status, 403);
  assert.equal((await update("/accounts/" + worker.uid, worker, "roles", strings(["admin"]))).status, 403);
  assert.equal((await request("/profiles/" + pending.uid, pending.token, { method: "PATCH", body: { fields: {
    displayName: string("Pending"), about: string(""), municipality: string("Daet"),
    skillIds: strings(["plumbing"]), available: bool(true), directoryApproved: bool(true),
  } } })).status, 403);

  const largeAvatarWrite = await a.evaluate(async ({ sdkUrl, uid }) => {
    const { getFirestore, doc, setDoc, Bytes, serverTimestamp } = await import(sdkUrl);
    const bytes = new Uint8Array(163841);
    bytes.set([255, 216, 255]);
    try {
      await setDoc(doc(getFirestore(), "avatars", uid), {
        image: Bytes.fromUint8Array(bytes), mime: "image/jpeg", revision: serverTimestamp(),
      });
      return "accepted";
    } catch (error) {
      return error.code;
    }
  }, { sdkUrl: sdk, uid: client.uid });
  assert.equal(largeAvatarWrite, "permission-denied");
  await control(a, "Profile photo").setInputFiles({ name: "too-large.png", mimeType: "image/png", buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
  await button(a, "Save shared profile").click();
  await status(a, "Choose a photo no larger than 10 MB.");
  await waitForPhoto(b);

  await route(c, "account");
  await control(c, "PH mobile number").fill(phone);
  await button(c, "Save private details").click();
  await status(c, "Could not save this number. It may already belong to another account.");
  await control(a, "PH mobile number").fill("");
  await button(a, "Save private details").click();
  await status(a, "Private details saved.");
  await button(c, "Save private details").click();
  await status(c, "Private details saved.");
  console.log("PASS profile/privilege ownership, separate private details, normalized unique phone and avatar size limits");

  await route(b, "home");
  await button(b, "Switch to Client").click();
  await heading(b, "Client dashboard");
  await status(b, "Signed in as " + workerName + ".");
  await b.reload();
  await heading(b, "Client dashboard");
  await b.getByRole("link", { name: "Find workers" }).click();
  await heading(b, workerName);
  await route(b, "home");
  await button(b, "Log out").click();
  await b.locator(".role-selection .hero-title").waitFor();
  await b.goto(share);
  await b.locator(".role-selection .hero-title").waitFor();
  await heading(a, "Account settings");
  for (const page of [a, c]) assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await a.setViewportSize({ width: 320, height: 812 });
  assert.equal(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  console.log("PASS dual-role identity and sign-out isolation. Account settings fit 320, 375 and 768 px.");
} finally {
  await browser?.close();
  server.close();
}
