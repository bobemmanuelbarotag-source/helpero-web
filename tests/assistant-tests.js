import { categories } from "../js/data/categories.js";
import { examples } from "../js/assistant/examples.js";
import { fit, normalize, predict, thresholds } from "../js/assistant/model.js";
import { developmentCases } from "./assistant-cases.js";
import { resolveAnswer, resolveBookingChoice } from "../js/assistant/answers.js";
import { faqs } from "../js/data/faqs.js";
import { bookingStatus } from "../js/domain.js";

const client = { id: "client", role: "client", roles: ["client"], verificationStatus: "Verified", setupStep: "done", termsAccepted: true };
const worker = { id: "worker", role: "worker", roles: ["worker"], workerSetupDone: true, verificationStatus: "Verified", setupStep: "done", termsAccepted: true,
  skillIds: ["house-cleaning", "plumbing", "baby-sitting"] };
const other = { ...worker, id: "other-worker" };
const base = { users: [client, worker, other], activeUserId: client.id, bookings: [], reviews: [] };
const fixture = (id, changes = {}) => ({
  id, clientId: client.id, workerId: worker.id, categoryId: "plumbing",
  scheduledAt: "2030-07-02T02:00:00Z", status: bookingStatus.pending,
  address: "PRIVATE ADDRESS", description: "PRIVATE INSTRUCTIONS", ...changes,
});
const ask = (label, state = base, user = client) => resolveAnswer({ label }, state, user);
const hrefs = response => response.links.map(link => link.href);
const own = fixture("booking 1");
const results = [];
function check(condition, message) {
  if (!condition) throw new Error(message);
}
function same(actual, expected) {
  check(JSON.stringify(actual) === JSON.stringify(expected),
    "Expected " + JSON.stringify(expected) + ", got " + JSON.stringify(actual));
}
function test(name, run) {
  try {
    run();
    results.push("PASS " + name);
  } catch (error) {
    results.push("FAIL " + name + " — " + error.message);
  }
}

test("Unknown label gives safe choices", () => {
  same(hrefs(ask("unknown")), ["#/bookings", "#/faq"]);
  same(hrefs(resolveAnswer(null, base, client)), ["#/bookings", "#/faq"]);
});
test("Signed-out, swapped account, different role, and incomplete setup", () => {
  for (const state of [
    null,
    { ...base, activeUserId: null },
    { ...base, activeUserId: worker.id },
    { ...base, users: [{ ...client, role: "worker" }] },
    { ...base, users: [{ ...client, termsAccepted: false }] },
    { ...base, users: [{ ...client, setupStep: "terms" }] },
  ]) {
    const response = ask("booking.status", state && { ...state, bookings: [own] });
    // Passing null explicitly must also fail closed.
    check(response.text.includes("unavailable"), "Account should be refused");
    same(response.choices, []);
    same(hrefs(response), ["#/home", "#/faq"]);
  }
});
test("Empty list ignores foreign bookings and provides client service link", () => {
  const response = ask("booking.status", { ...base, bookings: [fixture("foreign", { clientId: "other" })] });
  check(response.text.includes("no bookings"), "Missing empty state");
  same(hrefs(response), ["#/bookings", "#/home"]);
});
test("Single result includes real status and schedule, encodes ID, and omits private fields", () => {
  const state = { ...base, bookings: [own] };
  const snapshot = JSON.stringify(state);
  const response = ask("booking.status", state);
  for (const text of ["Your booking in this tab", "Plumbing", "Pending Confirmation", "10:00", "cancel"]) {
    check(response.text.includes(text), "Missing " + text);
  }
  check(!JSON.stringify(response).includes("PRIVATE"), "Leaked fixture details");
  same(hrefs(response), ["#/booking/booking%201"]);
  same(response.choices, []);
  same(JSON.stringify(state), snapshot);
});
test("Multiple results cap at three, sort by schedule, and require a choice", () => {
  const entries = [fixture("3"), fixture("1", { scheduledAt: "2030-07-04T02:00:00Z" }),
    fixture("4", { scheduledAt: "2030-07-01T02:00:00Z" }),
    fixture("2", { scheduledAt: "2030-07-03T02:00:00Z" }),
    fixture("foreign", { scheduledAt: "2030-08-01T02:00:00Z", clientId: "other" })];
  const state = { ...base, bookings: entries };
  const snapshot = JSON.stringify(state);
  const response = ask("booking.status", state);
  same(response.choices.map(choice => choice.bookingId), ["1", "2", "3"]);
  check(response.choices[0].label.includes("Pending Confirmation"), "Choice lacks status");
  same(hrefs(response), ["#/bookings"]);
  same(JSON.stringify(state), snapshot);
});
test("A choice rereads status and recovers when deleted or ownership changed", () => {
  const choice = { bookingId: own.id, pendingOnly: false };
  for (const entries of [[], [{ ...own, clientId: "other" }]]) {
    const response = resolveBookingChoice(choice, { ...base, bookings: entries }, client);
    check(response.text.includes("no longer available"), "Core recovery missing");
    same(hrefs(response), ["#/bookings"]);
  }
  const active = { ...own, status: bookingStatus.active };
  const response = resolveBookingChoice(choice, { ...base, bookings: [active] }, client);
  check(response.text.includes("In progress") && response.actions.some(action => action.type === "cancel-booking"), "Stale status or permissions");
});
test("Client sees only authorized review links for completed bookings", () => {
  for (const status of [bookingStatus.cancelled, bookingStatus.declined, bookingStatus.completed]) {
    const state = { ...base, bookings: [{ ...own, status }] };
    const response = ask("booking.status", state);
    check(response.text.includes(status), "Missing terminal label");
    same(hrefs(response),
      status === bookingStatus.completed ? ["#/booking/booking%201", "#/review/booking%201"] : ["#/booking/booking%201"]);
    same(hrefs(ask("booking.status", { ...state, reviews: [{ bookingId: own.id }] })), ["#/booking/booking%201"]);
  }
});
test("Worker requests show assigned pending records only, and enforce pending on selection", () => {
  same(hrefs(ask("booking.requests")), ["#/bookings"]);
  const active = fixture("active", { status: bookingStatus.active });
  const workerState = { ...base, activeUserId: worker.id,
    bookings: [own, active, fixture("foreign", { workerId: other.id })] };
  const one = ask("booking.requests", workerState, worker);
  check(one.text.includes("confirm or decline"), "Missing pending transition guidance");
  same(hrefs(one), ["#/booking/booking%201"]);
  const progress = ask("booking.status", { ...workerState, bookings: [active] }, worker);
  check(progress.text.includes("mark finished or cancel"), "Missing in-progress transition guidance");
  const stale = resolveBookingChoice({ bookingId: "active", pendingOnly: true }, workerState, worker);
  check(stale.text.includes("no longer available"), "Non-pending choice must recover");
  check(ask("booking.requests", { ...workerState, bookings: [active] }, worker).text.includes("no pending"),
    "Missing worker empty state");
});
test("All three service topics use the directory and give role-appropriate alternatives", () => {
  for (const label of ["plumbing", "house-cleaning", "baby-sitting"]) {
    same(hrefs(ask("service." + label)), ["#/workers/" + label]);
    same(hrefs(ask("service." + label, { ...base, users: [client] })), ["#/post?category=" + label, "#/home"]);
    same(hrefs(ask("service." + label, { ...base, activeUserId: worker.id }, worker)), ["#/tasks", "#/home"]);
  }
});
test("All twelve FAQs use shared answers and role-appropriate routes", () => {
  same(faqs.map(item => item.id), ["book", "cancel", "cash", "fees", "refunds", "hire", "account", "verification", "safety", "disputes", "report", "attachment"]);
  for (const entry of faqs) {
    const label = "faq." + entry.id;
    same(ask(label).text, entry.answer);
    const workerAnswer = ask(label, { ...base, activeUserId: worker.id }, worker);
    check(workerAnswer.text.endsWith(entry.answer), "Answer should be shared");
    check(!hrefs(workerAnswer).some(href => href === "#/post" || href.startsWith("#/workers")), "Role-ineligible link");
    if (["book", "hire"].includes(entry.id)) check(workerAnswer.text.startsWith("For clients"), "Missing role explanation");
  }
});

test("New action topics respect roles and verification", () => {
  const unverified = { ...client, verificationStatus: "Unverified" };
  same(hrefs(ask("action.book", { ...base, users: [unverified, worker] }, unverified)), ["#/verify"]);
  check(ask("action.book").actions.some(action => action.type === "quick-book"), "Missing booking shortcut");
  check(ask("action.support").actions.length > 0, "Missing support actions");
  const inProgress = { ...own, status: bookingStatus.active };
  const unrelated = { ...inProgress, id: "foreign", clientId: "other" };
  const cancellation = ask("action.cancel", { ...base, bookings: [inProgress, unrelated] });
  same(cancellation.actions.map(action => action.bookingId), [own.id]);
});

test("Model normalization and abstention", () => {
  same(normalize("  ＣＡＳＨ?  HINDI  "), "cash hindi");
  const sample = fit([
    { label: "first", text: "dry apple" },
    { label: "second", text: "dry apricot" },
  ]);
  same(predict(sample, "vwxyz").label, null);
  same(predict(sample, "dry", { score: 0, margin: 0, agreeing: 1, wordCoverage: 0 }).label, null);
});

test("Shared vocabulary and tricky off-topic requests", () => {
  const trained = fit(examples);
  same(predict(trained, "Can I call off a service I've already ordered?").label, "faq.cancel");
  same(predict(trained, "Hindi nagfa-flush yung toilet, sino pwedeng mag-ayos?").label, "service.plumbing");
  same(predict(trained, "Saan may aircon cleaning na affordable?").label, null);
});

test("Training coverage and normalized development split", () => {
  const labels = new Set(examples.map(item => item.label).filter(label => label !== null));
  const normalized = [...examples, ...developmentCases].map(item => normalize(item.text));
  same(new Set(normalized).size, normalized.length);
  const expected = [
    "booking.status", "booking.requests", "action.book", "action.cancel", "action.post", "action.support",
    ...faqs.map(item => "faq." + item.id), ...categories.map(item => "service." + item.id),
  ];
  same([...labels].sort(), expected.sort());
  for (const label of labels) {
    for (const language of ["en", "fil", "mix"]) {
      check(examples.filter(item => item.label === label && item.language === language).length >= 2,
        "Training coverage missing for " + label + " / " + language);
    }
  }
  check(developmentCases.filter(item => item.label === null).length >= 20, "Not enough unknown cases");
});

const model = fit(examples);
const evaluated = developmentCases.map(question => ({
  ...question, predicted: predict(model, question.text).label,
}));
const supported = evaluated.filter(item => item.label !== null);
const unsupported = evaluated.filter(item => item.label === null);
const correct = cases => cases.filter(item => item.label === item.predicted).length;
const fraction = cases => correct(cases) + "/" + cases.length;
test("Development thresholds meet both accuracy targets", () => {
  check(correct(supported) / supported.length >= 0.80, "Supported questions: " + fraction(supported));
  check(correct(unsupported) / unsupported.length >= 0.85, "Unsupported questions: " + fraction(unsupported));
});

const languageResults = [["English", "en"], ["Filipino", "fil"], ["Taglish", "mix"]].map(([name, language]) =>
  name + ": " + fraction(supported.filter(item => item.language === language)) + " supported, " +
  fraction(unsupported.filter(item => item.language === language)) + " unsupported rejected");
const misses = evaluated.filter(item => item.predicted !== item.label).map(item =>
  (item.label ?? "unknown") + " → " + (item.predicted ?? "unknown") + " · " + item.text);
const report = [
  "DEVELOPMENT ONLY",
  examples.length + " training examples",
  "Thresholds: " + JSON.stringify(thresholds),
  "Supported correct: " + fraction(supported),
  "Unsupported rejected: " + fraction(unsupported),
  ...languageResults,
  "",
  "Errors and abstentions",
  ...misses,
  "",
  "This page evaluates development questions only. Held-out scores are reported separately.",
];

const output = document.querySelector("#results");
const failed = results.filter(result => result.startsWith("FAIL")).length;
output.textContent = results.join("\n") + "\n\n" + (results.length - failed) + "/" + results.length + " groups passed.\n\n" + report.join("\n");
output.dataset.failed = String(failed);
