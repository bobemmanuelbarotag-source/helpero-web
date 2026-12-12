import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const project = "demo-helpero-f1";
const auth = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1";
const firestore = "http://127.0.0.1:8080/v1/projects/" + project + "/databases/(default)/documents";
const password = "F5-Example-password-21";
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
  const email = "f5-" + name.toLowerCase().replaceAll(" ", "-") + "-" + nonce + "@example.test";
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
    skillIds: strings(["plumbing", "electrical-repair"]), available: bool(true), directoryApproved: bool(true),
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

async function bookingForm(page, worker, day, time) {
  await route(page, "book/" + worker.uid + "?category=plumbing");
  await control(page, "Task description").fill("Repair a dripping kitchen faucet.");
  await control(page, "Municipality / City").selectOption("Daet");
  await control(page, "Barangay").selectOption("Bagasbas");
  await control(page, "House no. / street").fill("123 Demo Street");
  await control(page, "Preferred date").fill(day);
  await control(page, "Preferred time").fill(time);
  await control(page, "Estimated duration (hours)").fill("1.5");
  await control(page, "Hourly rate (₱)").fill("500");
  await button(page, "Review booking").click();
  await page.getByRole("dialog", { name: "Confirm booking" }).waitFor();
}

async function send(page) {
  await page.getByRole("dialog").getByRole("button", { name: "Send booking request" }).click();
}

async function changeStatus(page, label, reason) {
  await button(page, label).click();
  const dialog = page.getByRole("dialog", { name: label });
  if (reason) await dialog.getByLabel("Reason", { exact: true }).selectOption(reason);
  await dialog.getByRole("button", { name: label, exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
}

function dayAt(offset) {
  return new Date(Date.now() + 28800000 + offset * 86400000).toISOString().slice(0, 10);
}

const bookingId = page => page.url().split("#/booking/")[1];
async function openChat(page, role) {
  await button(page, role === "worker" ? "Message client" : "Message worker").click();
  await page.getByRole("dialog", { name: "Open conversation" }).getByRole("button", { name: "Open chat", exact: true }).click();
  try {
    await page.getByRole("heading", { name: "Chat", exact: true }).waitFor({ timeout: 10000 });
  } catch (error) {
    console.error(role, page.url(), await page.locator("#app").innerText());
    throw error;
  }
}

async function sendText(page, message) {
  await control(page, "Message").fill(message);
  await button(page, "Send message").click();
  await status(page, "Message sent.");
}

async function inbox(page) {
  await route(page, "messages");
  await heading(page, "Messages");
}

const messages = page => page.locator(".shared-message-text");
const chatId = page => decodeURIComponent(page.url().split("#/chat/")[1]);
const unread = (page, n) => status(page, n + " unread messages");
const msgSDK = "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

async function replay(page, id, uid, role, mid, text) {
  return page.evaluate(async ({ sdk, id, uid, role, mid, text }) => {
    const { getFirestore } = await import(sdk);
    const { createMessageRepository } = await import("/js/firebase/messages.js");
    const repository = createMessageRepository(getFirestore());
    return Promise.allSettled([
      repository.send(id, { id: uid, role }, mid, text),
      repository.send(id, { id: uid, role }, mid, text),
    ]).then(attempts => attempts.map(result => result.status));
  }, { sdk: msgSDK, id, uid, role, mid, text });
}

let browser;
try {
  const client = await account("Client", ["client"], false);
  const worker = await account("Worker", ["worker"], true);
  const observer = await account("Observer", ["client"], false);
  browser = await chromium.launch({
    ...(process.env.HELPERO_CHROME ? { executablePath: process.env.HELPERO_CHROME } : {}),
    args: ["--no-first-run"],
  });
  const clientSession = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const workerSession = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const a = await clientSession.newPage();
  const b = await workerSession.newPage();
  const c = await browser.newPage();
  for (const [label, page] of [["client", a], ["worker", b], ["observer", c]]) {
    page.on("pageerror", error => console.error(label, error));
  }
  await Promise.all([signIn(a, client, "client"), signIn(b, worker, "worker"), signIn(c, observer, "client")]);

  await bookingForm(a, worker, dayAt(4), "10:00");
  await send(a);
  await heading(a, "Booking details");
  await route(b, "booking/" + bookingId(a));
  await heading(b, "Booking details");
  await Promise.all([openChat(a, "client"), openChat(b, "worker")]);
  const id = chatId(a);
  assert.equal(id, chatId(b));
  assert.equal(id, [client.uid, worker.uid, "plumbing"].join("~"));
  await route(a, "worker/" + worker.uid + "?category=plumbing");
  await openChat(a, "client");
  assert.equal(chatId(a), id);

  await inbox(b);
  await sendText(a, "Hi, available ka pa ba sa Thursday?");
  await unread(b, 1);
  await b.getByRole("link", { name: "Open chat" }).click();
  await b.getByText("Hi, available ka pa ba sa Thursday?", { exact: true }).waitFor();
  await inbox(a);
  await sendText(b, "Yes, available ako. Kita tayo sa appointment.");
  await unread(a, 1);
  await a.getByRole("link", { name: "Open chat" }).click();
  await a.getByText("Yes, available ako. Kita tayo sa appointment.", { exact: true }).waitFor();
  await Promise.all([a.reload(), b.reload()]);
  for (const page of [a, b]) {
    await status(page, "Yes, available ako. Kita tayo sa appointment.");
    assert.deepEqual(await messages(page).allTextContents(), [
      "Hi, available ka pa ba sa Thursday?", "Yes, available ako. Kita tayo sa appointment.",
    ]);
  }
  await inbox(b);
  await unread(b, 0);
  await inbox(a);
  await unread(a, 0);
  console.log("PASS one participant/category thread on concurrent open, two-way live text, ordered reload and unread clearing");

  await route(c, "chat/" + encodeURIComponent(id));
  await status(c, "This conversation is unavailable.");
  const threadPath = "/conversations/" + encodeURIComponent(id);
  const forbidden = await request(threadPath, observer.token);
  assert.equal(forbidden.status, 403);
  assert.equal((await request(threadPath + "/messages?pageSize=25", observer.token)).status, 403);
  assert.equal((await request("/conversations", observer.token)).status, 403);
  await inbox(c);
  await status(c, "No conversations yet.");
  const outsider = await replay(c, id, observer.uid, "client", randomUUID(), "Unauthorized message.");
  assert.deepEqual(outsider, ["rejected", "rejected"]);
  const unauthorized = await c.evaluate(async ({ sdk, id, mid, uid }) => {
    const { getFirestore, doc, setDoc, serverTimestamp } = await import(sdk);
    try {
      await setDoc(doc(getFirestore(), "conversations", id, "messages", mid),
        { senderId: uid, text: "Unauthorized message.", sentAt: serverTimestamp(), ordinal: 1, deleted: false, deletedAt: null });
      return "accepted";
    } catch (error) {
      return error.code;
    }
  }, { sdk: msgSDK, id, mid: randomUUID(), uid: observer.uid });
  assert.equal(unauthorized, "permission-denied");
  console.log("PASS third account inbox, direct thread, message listing, and writes are isolated");

  await route(a, "chat/" + encodeURIComponent(id));
  await control(a, "Message").fill("Unsent attempt text");
  await route(a, "home");
  await route(a, "chat/" + encodeURIComponent(id));
  assert.equal(await control(a, "Message").inputValue(), "Unsent attempt text");
  await control(a, "Message").fill("Offline draft stays here.");
  await a.context().setOffline(true);
  await button(a, "Send message").click();
  await status(a, "Reconnect to send or update messages.");
  assert.equal(await control(a, "Message").inputValue(), "Offline draft stays here.");
  await a.context().setOffline(false);
  await a.evaluate(async ({ sdk, id }) => {
    const { getFirestore, doc, getDocFromServer } = await import(sdk);
    await getDocFromServer(doc(getFirestore(), "conversations", id));
  }, { sdk: msgSDK, id });
  const retryId = randomUUID();
  assert.deepEqual(await replay(a, id, client.uid, "client", retryId, "The same retry should save once."), ["fulfilled", "fulfilled"]);
  await status(a, "The same retry should save once.");
  assert.equal(await a.getByText("The same retry should save once.", { exact: true }).count(), 1);
  await unread(b, 1);
  const saved = await request(threadPath + "/messages/" + retryId, client.token);
  assert.equal(saved.status, 200);
  const own = a.getByRole("listitem").filter({ hasText: "The same retry should save once." });
  await own.getByRole("button", { name: "Delete message" }).click();
  await a.getByRole("dialog").getByRole("button", { name: "Delete message", exact: true }).click();
  await status(a, "Message deleted.");
  await unread(b, 0);
  await b.getByRole("link", { name: "Open chat" }).click();
  await status(b, "Message deleted.");

  await button(b, "Block messages").click();
  await b.getByRole("dialog").getByRole("button", { name: "Block messages", exact: true }).click();
  await status(a, "Messaging is blocked for this conversation.");
  assert.equal(await button(a, "Send message").isEnabled(), false);
  assert.deepEqual(await replay(a, id, client.uid, "client", randomUUID(), "Blocked message."), ["rejected", "rejected"]);
  await button(b, "Unblock messages").click();
  await b.getByRole("dialog").getByRole("button", { name: "Unblock messages", exact: true }).click();
  await sendText(a, "Salamat, confirmed na.");
  await status(b, "Salamat, confirmed na.");
  console.log("PASS local offline draft, idempotent send, deletion and unread adjustment, plus live block and unblock");

  const profile = await clientSession.newPage();
  await route(profile, "account");
  await control(profile, "Display name").fill("Ana Client");
  const photo = await profile.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 80;
    const paint = canvas.getContext("2d");
    paint.fillStyle = "#0a1172";
    paint.fillRect(0, 0, 80, 80);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await control(profile, "Profile photo").setInputFiles({ name: "ana.png", mimeType: "image/png", buffer: Buffer.from(photo, "base64") });
  await button(profile, "Save shared profile").click();
  await status(profile, "Shared profile saved.");
  await heading(b, "Ana Client");
  await b.locator(".shared-chat .avatar img").waitFor();
  await profile.close();
  const emitted = await a.evaluate(async ({ sdk, id, uid }) => {
    const { getFirestore } = await import(sdk);
    const { createMessageRepository } = await import("/js/firebase/messages.js");
    const repository = createMessageRepository(getFirestore());
    for (let index = 1; index <= 27; index++) {
      await repository.send(id, { id: uid, role: "client" }, crypto.randomUUID(), "Pagination message " + index);
    }
    return true;
  }, { sdk: msgSDK, id, uid: client.uid });
  assert.equal(emitted, true);
  await b.reload();
  await status(b, "Pagination message 27");
  assert.equal(await messages(b).count(), 25);
  await button(b, "Load older messages").click();
  await status(b, "Hi, available ka pa ba sa Thursday?");
  const all = await messages(b).allTextContents();
  assert.equal(all.length, 31);
  assert.equal(all[0], "Hi, available ka pa ba sa Thursday?");
  assert.equal(all.at(-1), "Pagination message 27");

  await route(a, "worker/" + worker.uid + "?category=electrical-repair");
  await openChat(a, "client");
  assert.equal(chatId(a), [client.uid, worker.uid, "electrical-repair"].join("~"));
  await status(a, "No messages yet.");
  console.log("PASS verified directory chat opens a separate thread for a different service");

  await route(a, "home");
  await button(a, "Log out").click();
  await a.locator(".role-selection .hero-title").waitFor();
  await signIn(a, observer, "client");
  await inbox(a);
  await status(a, "No conversations yet.");
  await route(a, "chat/" + encodeURIComponent(id));
  await status(a, "This conversation is unavailable.");
  assert.equal(await control(a, "Message").count(), 0);
  assert.equal(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await b.setViewportSize({ width: 320, height: 800 });
  assert.equal(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  console.log("PASS shared name/avatar update, 25-message pagination, account-switch isolation and 320/1280 px layout");
} finally {
  await browser?.close();
  server.close();
}
