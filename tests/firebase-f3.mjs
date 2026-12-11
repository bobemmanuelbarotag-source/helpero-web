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
const hasStatus = (page, value) => page.locator(".status-pill").filter({ hasText: new RegExp("^" + value + "$") }).waitFor();

let browser;
try {
  const client = await account("Client", ["client"], false);
  const worker = await account("Worker", ["worker"], true);
  const other = await account("Other", ["client"], false);
  browser = await chromium.launch({
    ...(process.env.HELPERO_CHROME ? { executablePath: process.env.HELPERO_CHROME } : {}),
    args: ["--no-first-run"],
  });
  const a = await (await browser.newContext({ viewport: { width: 375, height: 812 } })).newPage();
  const b = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const c = await browser.newPage({ viewport: { width: 768, height: 900 } });
  await Promise.all([signIn(a, client, "client"), signIn(b, worker, "worker"), signIn(c, other, "client")]);
  await b.getByRole("link", { name: "Bookings", exact: true }).click();
  await status(b, "You have no bookings yet.");
  await bookingForm(a, worker, dayAt(3), "09:15");
  await send(a);
  await heading(a, "Booking details");
  await hasStatus(a, "Pending Confirmation");
  const id = bookingId(a);
  assert.ok(id);
  await hasStatus(b, "Pending Confirmation");
  await b.getByRole("link", { name: "View booking", exact: true }).click();
  await heading(b, "Booking details");
  assert.equal(bookingId(b), id);
  const outsider = await request("/bookings/" + id, other.token);
  assert.equal(outsider.status, 403);
  await route(c, "booking/" + id);
  await status(c, "This booking is unavailable.");
  assert.equal((await request("/bookings", other.token)).status, 403);
  const forged = await request("/bookings/" + id + "?updateMask.fieldPaths=status", client.token, {
    method: "PATCH", body: { fields: { status: string("Confirmed") } },
  });
  assert.equal(forged.status, 403);

  const workerTab = await b.context().newPage();
  await route(workerTab, "booking/" + id);
  await hasStatus(workerTab, "Pending Confirmation");
  await Promise.all([b, workerTab].map(page => button(page, "Accept booking").click()));
  await Promise.all([b, workerTab].map(page => page.getByRole("dialog").getByRole("button", { name: "Accept booking", exact: true }).click()));
  await hasStatus(a, "Confirmed");
  await hasStatus(b, "Confirmed");
  await hasStatus(workerTab, "Confirmed");
  await Promise.all([b, workerTab].map(page => page.getByRole("dialog", { name: "Accept booking" }).waitFor({ state: "hidden" })));
  const accepted = await (await request("/bookings/" + id, worker.token)).json();
  assert.equal(accepted.fields.history.arrayValue.values.filter(item => item.mapValue.fields.status.stringValue === "Confirmed").length, 1);
  await workerTab.close();

  const assistant = await a.context().newPage();
  await route(assistant, "assistant");
  await button(assistant, "Booking status").click();
  await assistant.getByText(/The booking is confirmed and scheduled/).waitFor();
  await control(assistant, "Ask about your bookings").fill("What is the status of my booking?");
  await button(assistant, "Ask").click();
  await assistant.getByText(/The booking is confirmed and scheduled/).waitFor();
  await changeStatus(b, "Mark on the way");
  await hasStatus(a, "On the way");
  await changeStatus(b, "Mark arrived");
  await hasStatus(a, "Arrived");
  await changeStatus(b, "Start work");
  await hasStatus(a, "In progress");
  await changeStatus(b, "Mark work finished");
  await hasStatus(a, "Awaiting Confirmation");
  await changeStatus(a, "Confirm completion");
  await hasStatus(b, "Completed");
  await assistant.getByText(/Both parties confirmed the booking is complete/).waitFor();
  await button(a, "Record demo payment").click();
  await a.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await status(b, "Cash · Paid");
  await assistant.close();
  console.log("PASS cross-session booking, concurrent duplicate acceptance, status lifecycle, demo payment, Ask HELPERO and third-account isolation");

  await bookingForm(a, worker, dayAt(4), "10:00");
  await send(a);
  await hasStatus(a, "Pending Confirmation");
  await route(b, "booking/" + bookingId(a));
  await changeStatus(b, "Decline booking", "Schedule conflict");
  await hasStatus(a, "Declined");
  await bookingForm(a, worker, dayAt(4), "10:00");
  await send(a);
  await hasStatus(a, "Pending Confirmation");
  await changeStatus(a, "Cancel booking", "Schedule conflict");
  await hasStatus(a, "Cancelled");
  console.log("PASS decline and cancel release the slot for another request");

  await Promise.all([bookingForm(a, worker, dayAt(6), "23:45"), bookingForm(c, worker, dayAt(7), "00:15")]);
  await Promise.all([send(a), send(c)]);
  const outcomes = await Promise.all([a, c].map(async page => {
    const conflict = page.getByText(/already has a booking overlapping/);
    await page.getByRole("heading", { name: "Booking details", exact: true }).or(conflict).first().waitFor();
    return conflict.isVisible();
  }));
  assert.equal(outcomes.filter(Boolean).length, 1);
  const winner = outcomes[0] ? c : a;
  const losing = outcomes[0] ? a : c;
  await hasStatus(winner, "Pending Confirmation");
  await changeStatus(winner, "Cancel booking", "Schedule conflict");
  await hasStatus(winner, "Cancelled");
  await send(losing);
  await hasStatus(losing, "Pending Confirmation");
  console.log("PASS concurrent cross-midnight overlap has one winner and releases for retry");

  await bookingForm(a, worker, dayAt(9), "09:00");
  await send(a);
  await hasStatus(a, "Pending Confirmation");
  await route(b, "booking/" + bookingId(a));
  await changeStatus(b, "Accept booking");
  await hasStatus(a, "Confirmed");
  await button(a, "Reschedule booking").click();
  await a.getByRole("dialog").getByLabel("Preferred time", { exact: true }).fill("11:30");
  await a.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await hasStatus(b, "Pending Confirmation");
  await button(b, "Propose counter-offer").click();
  await b.getByRole("dialog").getByLabel("Hourly rate (₱)", { exact: true }).fill("550");
  await b.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await a.getByText(/Counter-offer ·/).waitFor();
  await changeStatus(a, "Accept offer");
  await hasStatus(b, "Confirmed");
  await changeStatus(b, "Start work");
  await hasStatus(a, "In progress");
  await button(a, "Report a problem").click();
  await a.getByRole("dialog").getByLabel("Problem category", { exact: true }).selectOption("Other");
  await a.getByRole("dialog").getByLabel("Describe the problem", { exact: true }).fill("Synthetic dispute used for F3 testing.");
  await a.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await hasStatus(b, "Disputed");
  console.log("PASS reschedule requires reconfirmation, accepted counter-offer updates terms, and a dispute syncs");

  await bookingForm(a, worker, dayAt(12), "09:00");
  await send(a);
  await hasStatus(a, "Pending Confirmation");
  const expiring = bookingId(a);
  const olderTerms = await request("/bookings/" + expiring + "?updateMask.fieldPaths=termsAt", "owner", {
    method: "PATCH", body: { fields: { termsAt: { timestampValue: new Date(Date.now() - 49 * 3600000).toISOString() } } },
  });
  assert.equal(olderTerms.status, 200);
  await hasStatus(a, "Expired");
  await bookingForm(a, worker, dayAt(12), "09:00");
  await send(a);
  await hasStatus(a, "Pending Confirmation");
  await route(b, "booking/" + bookingId(a));
  await changeStatus(b, "Accept booking");
  await changeStatus(b, "Start work");
  await changeStatus(b, "Mark work finished");
  await hasStatus(a, "Awaiting Confirmation");
  const olderFinish = await request("/bookings/" + bookingId(a) + "?updateMask.fieldPaths=finishedAt", "owner", {
    method: "PATCH", body: { fields: { finishedAt: { timestampValue: new Date(Date.now() - 73 * 3600000).toISOString() } } },
  });
  assert.equal(olderFinish.status, 200);
  await hasStatus(a, "Completed");
  await hasStatus(b, "Completed");
  assert.equal(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.equal(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  console.log("PASS expiry releases reservations and elapsed client-confirmation window auto-completes on active views; 375px and 1280px details fit");
} finally {
  await browser?.close();
  server.close();
}
