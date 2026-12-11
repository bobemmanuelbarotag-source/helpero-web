import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const project = "demo-helpero-f1";
const auth = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1";
const firestore = "http://127.0.0.1:8080/v1/projects/" + project + "/databases/(default)/documents";
const password = "F6-Example-password-21";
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

async function account(name, roles, skills = null) {
  const email = "f6-" + name.toLowerCase().replaceAll(" ", "-") + "-" + nonce + "@example.test";
  const response = await fetch(auth + "/accounts:signUp?key=demo-helpero-local", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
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

const sdk = "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";
const description = "Repair the leaking kitchen pipe for our F6 demo " + nonce;
const current = page => page.url().split("#/").at(-1).split("/").at(-1);
async function dialogAction(page, open, action, title = open) {
  await button(page, open).click();
  const dialog = page.getByRole("dialog", { name: title, exact: true });
  await dialog.getByRole("button", { name: action, exact: true }).click();
  try {
    await dialog.waitFor({ state: "hidden", timeout: 12000 });
  } catch (error) {
    console.error(title, await dialog.innerText());
    throw error;
  }
}

async function sharedTask(page) {
  await route(page, "post");
  await heading(page, "Post a task");
  await control(page, "Service category").selectOption("plumbing");
  await control(page, "Task description").fill(description);
  await control(page, "Municipality / City").selectOption("Daet");
  await control(page, "Barangay").selectOption("Bagasbas");
  await control(page, "House no. / street").fill("123 F6 classroom address");
  await control(page, "Preferred date").fill(dayAt(4));
  await control(page, "Preferred time").fill("23:30");
  await control(page, "Estimated duration (hours)").fill("1.5");
  await control(page, "Hourly rate (₱)").fill("550");
  await control(page, "Payment method").selectOption("GCash");
  await control(page, "Workers needed").fill("2");
  await dialogAction(page, "Review task", "Post task", "Confirm task post");
  await heading(page, "Task details");
  await status(page, "0 / 2 filled");
  return current(page);
}

async function sendApplication(page, rate, label = "Apply for this task") {
  await button(page, label).click();
  await control(page, "Proposed hourly rate (₱)").fill(String(rate));
  await control(page, "Note to client (optional)").fill("I can bring tools.");
  const dialog = page.getByRole("dialog", { name: "Apply for this task", exact: true });
  await dialog.getByRole("button", { name: "Submit application", exact: true }).click();
  try {
    await dialog.waitFor({ state: "hidden", timeout: 12000 });
  } catch (error) {
    console.error(await dialog.innerText());
    throw error;
  }
  await status(page, "Pending");
}

async function hire(page, id, client, workerId) {
  return page.evaluate(async ({ id, uid, workerId, sdk }) => {
    const { getFirestore } = await import(sdk);
    const { createTaskRepository } = await import("/js/firebase/tasks.js");
    const { createBookingRepository } = await import("/js/firebase/bookings.js");
    const db = getFirestore();
    try {
      const bookingId = await createTaskRepository(db, createBookingRepository(db))
        .hire(id, { id: uid, role: "client", bookingVerified: true }, workerId);
      return { bookingId };
    } catch (error) {
      return { error: error.message };
    }
  }, { id, uid: client.uid, workerId, sdk });
}

let browser;
const pages = [];
try {
  const client = await account("Task Client " + nonce, ["client"]);
  const workers = await Promise.all(["First", "Second", "Third"].map(name => account(name + " " + nonce, ["worker"], ["plumbing"])));
  const observer = await account("Observer " + nonce, ["client"]);
  browser = await chromium.launch({
    ...(process.env.HELPERO_CHROME ? { executablePath: process.env.HELPERO_CHROME } : {}),
    args: ["--no-first-run"],
  });
  for (const width of [375, 1280, 768, 320, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    page.on("pageerror", error => console.error(error));
    pages.push(page);
  }
  const [a, b, c, d, outsider] = pages;
  await Promise.all([signIn(a, client, "client"), signIn(outsider, observer, "client"),
    ...workers.map((fixture, index) => signIn(pages[index + 1], fixture, "worker"))]);
  await route(b, "tasks");
  await heading(b, "Tasks");
  const id = await sharedTask(a);
  const taskPath = "/tasks/" + id;
  await b.getByText(description, { exact: true }).waitFor();
  await route(b, "notifications");
  const lead = b.getByRole("article").filter({ hasText: "New matching task",
    has: b.locator('a[href="#/task/' + id + '"]') });
  await lead.getByRole("button", { name: "Mark as read" }).click();
  await lead.getByRole("button", { name: "Mark as read" }).waitFor({ state: "hidden" });
  await b.reload();
  await lead.first().getByRole("link", { name: "Open notification" }).waitFor();
  assert.equal(await lead.first().getByRole("button", { name: "Mark as read" }).count(), 0);
  await lead.first().getByRole("link", { name: "Open notification" }).click();
  await heading(b, "Task details");
  assert.equal(current(b), id);
  assert.equal(await b.getByText(/123 F6 classroom address/).count(), 0);
  assert.equal((await request(taskPath + "/private/address", workers[0].token)).status, 403);
  assert.equal((await request(taskPath, observer.token)).status, 403);
  assert.equal((await request("/notificationReads/" + workers[0].uid + "/events", observer.token)).status, 403);
  await route(outsider, "task/" + id);
  await status(outsider, "This task is unavailable.");
  console.log("PASS live matching lead and notification link, private exact address, persisted read state, unrelated account isolation");

  await sendApplication(b, 700);
  assert.equal((await request("/taskApplications/" + id + "~" + workers[0].uid, workers[1].token)).status, 403);
  await dialogAction(b, "Withdraw application", "Withdraw application");
  await status(b, "Withdrawn");
  await sendApplication(b, 725, "Apply again");
  await route(a, "notifications");
  const applicationNotice = a.getByRole("article").filter({ hasText: "New task application" }).first();
  await applicationNotice.getByRole("link", { name: "Open notification" }).click();
  await heading(a, "Task details");
  assert.equal(current(a), id);
  await b.getByRole("button", { name: "Message client", exact: true }).click();
  await b.getByRole("dialog").getByRole("button", { name: "Open chat", exact: true }).click();
  await heading(b, "Chat");
  const conversation = current(b);
  await route(b, "task/" + id);
  for (const [other, rate] of [[c, 610], [d, 680]]) {
    await route(other, "task/" + id);
    await sendApplication(other, rate);
  }
  await a.getByRole("heading", { name: "Applicants", exact: true }).waitFor();
  const applicant = a.getByRole("article").filter({ has: a.getByRole("heading", { name: "First " + nonce, exact: true }) });
  await applicant.getByRole("button", { name: "Hire worker", exact: true }).click();
  await a.getByRole("dialog", { name: "Confirm hire" }).getByRole("button", { name: "Hire worker", exact: true }).click();
  try {
    await a.getByRole("heading", { name: "Booking details", exact: true }).waitFor({ timeout: 12000 });
  } catch (error) {
    console.error(await a.locator("#app").innerText());
    throw error;
  }
  const firstBooking = current(a);
  await status(a, "Confirmed");
  await status(a, "₱725.00");
  await status(a, "GCash · Unpaid");
  await status(a, "123 F6 classroom address, Bagasbas, Daet");
  assert.equal((await hire(a, id, client, workers[0].uid)).bookingId, firstBooking);
  assert.equal((await request(taskPath + "/private/hire", workers[1].token)).status, 403);
  await route(b, "notifications");
  const hiredNotice = b.getByRole("article").filter({ hasText: "You were hired for a task" });
  await hiredNotice.getByRole("link", { name: "Open notification" }).click();
  await heading(b, "Booking details");
  assert.equal(current(b), firstBooking);
  await dialogAction(b, "Message client", "Open chat", "Open conversation");
  await heading(b, "Chat");
  assert.equal(current(b), conversation);
  await route(b, "booking/" + firstBooking);
  await route(a, "task/" + id);
  await status(a, "1 / 2 filled");
  console.log("PASS apply, withdraw and reapply, negotiated terms, stable hire retry, existing conversation and first of two spots");

  const retryTab = await a.context().newPage();
  await route(retryTab, "task/" + id);
  await heading(retryTab, "Task details");
  const race = await Promise.all([hire(a, id, client, workers[1].uid), hire(retryTab, id, client, workers[2].uid)]);
  assert.equal(race.filter(item => item.bookingId).length, 1, JSON.stringify(race));
  const winner = race.findIndex(item => item.bookingId);
  const second = race[winner].bookingId;
  const winnerPage = winner === 0 ? c : d;
  const loserPage = winner === 0 ? d : c;
  await status(a, "2 / 2 filled");
  await status(loserPage, "Not selected");
  await route(loserPage, "notifications");
  await loserPage.getByText("Task filled · You were not selected", { exact: true }).waitFor();
  await route(loserPage, "booking/" + second);
  await status(loserPage, "This booking is unavailable.");
  await route(winnerPage, "booking/" + second);
  await status(winnerPage, "Confirmed");
  await route(a, "bookings");
  await a.getByRole("link", { name: "View booking", exact: true }).last().waitFor();
  assert.equal(await a.getByRole("link", { name: "View booking", exact: true }).count(), 2);
  console.log("PASS two-worker capacity and simultaneous last-slot race, exactly two bookings, loser notification and access guard");

  await route(a, "assistant");
  await button(a, "My posted tasks").click();
  await a.getByRole("link", { name: "Plumbing · Filled" }).waitFor();
  await route(a, "booking/" + second);
  await changeStatus(a, "Cancel booking", "Schedule conflict");
  await route(a, "review/" + second);
  await status(a, "Only your completed bookings can be reviewed.");
  await bookingForm(a, workers[0], dayAt(6), "10:00");
  await send(a);
  await heading(a, "Booking details");
  const declined = current(a);
  await route(c, "review/" + declined);
  await heading(c, "Page unavailable");
  const testWorker = await b.context().newPage();
  await route(testWorker, "booking/" + declined);
  await changeStatus(testWorker, "Decline booking", "Schedule conflict");
  await route(a, "review/" + declined);
  await status(a, "Only your completed bookings can be reviewed.");

  await changeStatus(b, "Start work");
  await changeStatus(b, "Mark work finished");
  await route(a, "booking/" + firstBooking);
  await changeStatus(a, "Confirm completion");
  const workerProfile = await b.context().newPage();
  await route(workerProfile, "profile");
  await status(workerProfile, "No reviews yet.");
  await a.getByRole("link", { name: "Rate or view review" }).click();
  await control(a, "5 stars").check();
  await control(a, "On time").check();
  await control(a, "Comment (optional)").fill("Great repair and clear updates.");
  await button(a, "Submit review").dblclick();
  await heading(a, "Your review");
  await status(workerProfile, "5.0 / 5 · 1 review");
  await route(outsider, "review/" + firstBooking);
  await status(outsider, "Only your completed bookings can be reviewed.");
  await route(b, "notifications");
  await b.getByRole("article").filter({ hasText: "You received a review" }).getByRole("link", { name: "Open notification" }).click();
  await button(b, "Reply to review").click();
  await control(b, "Reply").fill("Salamat, glad we got it fixed.");
  await b.getByRole("dialog").getByRole("button", { name: "Save reply", exact: true }).click();
  await status(a, "Salamat, glad we got it fixed.");
  await route(a, "notifications");
  await a.getByRole("article").filter({ hasText: "Worker replied to your review" }).getByRole("link", { name: "Open notification" }).click();
  await heading(a, "Your review");
  await a.reload();
  await status(a, "Salamat, glad we got it fixed.");
  assert.equal(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.equal(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  console.log("PASS completed-only review, duplicate submit count, live worker rating and reply, saved reply deep link and responsive layout");
} catch (error) {
  for (const page of pages) {
    console.error(page.url(), (await page.locator("#app").innerText().catch(() => "")).slice(0, 1100));
  }
  throw error;
} finally {
  await browser?.close();
  server.close();
}
