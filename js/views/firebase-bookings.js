import { resolveAnswer, resolveBookingChoice } from "../assistant/answers.js";
import { fit, predict } from "../assistant/model.js";
import { examples } from "../assistant/examples.js";
import { categories, categoryLabel } from "../data/categories.js";
import { availableTransitions, bookingStatus, InputError } from "../domain.js";
import { bookingIdPattern, expirationAction } from "../firebase/bookings.js";
import { isListedWorker } from "../firebase/profiles.js";
import {
  actionsRow, button, detailList, element, field, formatMoney, formatSchedule, link, locationFields,
  openDialog, pageHeading, renderMessage, wireForm,
} from "../ui.js";
import {
  bookingRules, cancelDeclineReasons, counterOfferRules, disputeCategories, disputeRules, firstError,
  paymentMethods, rescheduleRules,
} from "../validation.js";

const labels = {
  [bookingStatus.confirmed]: "Accept booking",
  [bookingStatus.onTheWay]: "Mark on the way",
  [bookingStatus.arrived]: "Mark arrived",
  [bookingStatus.active]: "Start work",
  [bookingStatus.awaitingConfirmation]: "Mark work finished",
  [bookingStatus.completed]: "Confirm completion",
  [bookingStatus.declined]: "Decline booking",
  [bookingStatus.cancelled]: "Cancel booking",
};
const bookLink = id => "#/booking/" + encodeURIComponent(id);
const home = { text: "Back to dashboard", href: "#/home" };
const list = { text: "Back to bookings", href: "#/bookings" };
const unavailable = () => element("p", "supporting-text", "This booking is unavailable.");
const mayNegotiate = item => [bookingStatus.pending, bookingStatus.confirmed].includes(item.status);
const hours = item => (item.end - item.start) / 3600000;
const dateText = item => formatSchedule(new Date(item.start).toISOString());

function panel(page, text) {
  const card = element("section", "card flow-card cloud-bookings");
  if (text) card.append(element("p", "supporting-text", text));
  page.append(card);
  return card;
}

function readForm(fields) {
  return () => Object.fromEntries(Object.entries(fields).map(([key, input]) => [key, input.value]));
}

function scheduleFields(form, current) {
  const localTime = current ? new Date(current.start + 28800000).toISOString() : "";
  return {
    date: field(form, "date", "Preferred date", { type: "date", value: localTime.slice(0, 10), required: true }),
    time: field(form, "time", "Preferred time", { type: "time", value: localTime.slice(11, 16), required: true }),
    duration: field(form, "duration", "Estimated duration (hours)", { type: "number", min: 1, max: 12, step: 0.5, value: current ? hours(current) : 2, required: true }),
    rate: field(form, "rate", "Hourly rate (₱)", { type: "number", min: 50, max: 100000, step: 0.01, value: current ? current.rateCents / 100 : "", required: true }),
  };
}

function watchLifecycle(items, user, bookings, signal) {
  for (const item of items) {
    const action = expirationAction(item);
    if (action && !signal.aborted) bookings.change(item.id, user, action).catch(() => {});
  }
}

export function renderCloudBook(bookings, profiles, { workerId }, { user, signal, query, navigate }) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(workerId) || workerId === user.id) {
    return renderMessage("Worker unavailable", "Choose another worker from the directory.", home);
  }
  const page = pageHeading("Request a booking", { text: "Back to worker profile", href: "#/worker/" + workerId });
  const card = panel(page, "Loading worker…");
  if (!user.bookingVerified) {
    card.replaceChildren(element("p", "supporting-text", "A verified client account is required to book a worker."));
    return page;
  }
  const id = crypto.randomUUID();
  let initialized = false;
  profiles.watchProfile(workerId, worker => {
    if (!isListedWorker(worker)) {
      card.replaceChildren(element("p", "supporting-text", "This worker is currently unavailable."));
      initialized = false;
      return;
    }
    if (initialized) return;
    initialized = true;
    const form = element("form", "access-form");
    const service = field(form, "service", "Service", { choices: [] });
    service.replaceChildren(...categories.filter(item => worker.skillIds.includes(item.id))
      .map(item => new Option(item.label, item.id)));
    if (worker.skillIds.includes(query.get("category"))) service.value = query.get("category");
    const description = field(form, "description", "Task description", { multiline: true, rows: 3, maxLength: 1000, required: true });
    const location = locationFields(form, {}, { includeProvince: false });
    const fields = {
      description, municipality: location.municipality, barangay: location.barangay, street: location.street,
      ...scheduleFields(form), payment: field(form, "payment", "Payment method", { choices: paymentMethods, required: true }),
    };
    fields.street.maxLength = 150;
    fields.payment.value = "Cash";
    card.replaceChildren(element("h2", "", worker.displayName),
      element("p", "supporting-text", "Camarines Norte · Philippine time"), form);
    wireForm(form, fields, readForm(fields), bookingRules, button("Review booking", "action", "submit"), values => {
      const category = service.value;
      openDialog({
        title: "Confirm booking",
        body: detailList([
          ["Service", categoryLabel(category)], ["Appointment", values.date + " · " + values.time + " PH"],
          ["Duration", values.duration + " hours"], ["Estimated total", formatMoney(Number(values.rate) * Number(values.duration))],
          ["Payment method", values.payment],
        ]),
        cancelText: "Back", confirmText: "Send booking request",
        onConfirm: async () => {
          if (signal.aborted) return;
          await bookings.create(id, user, workerId, category, values);
          return () => { if (!signal.aborted) navigate(bookLink(id)); };
        },
      });
    }, { sequential: false });
  }, () => card.replaceChildren(element("p", "", "Could not load the worker. Reopen this page to retry.")), signal);
  return page;
}

export function renderCloudBookings(bookings, profiles, _params, { user, signal }) {
  const page = pageHeading("Bookings", home);
  const contents = panel(page, "Loading bookings…");
  let rows;
  let latest = [];
  const names = new Map();
  const observed = new Set();
  function render(items) {
    for (const item of items) {
      const other = user.role === "client" ? item.workerId : item.clientId;
      if (!observed.has(other)) {
        observed.add(other);
        profiles.watchProfile(other, data => {
          if (data?.displayName) names.set(other, data.displayName);
          else names.delete(other);
          if (rows) refreshRows(latest);
        }, () => {}, signal);
      }
    }
    refreshRows(items);
    watchLifecycle(items, user, bookings, signal);
  }
  function refreshRows(items) {
    if (!rows) {
      rows = element("div", "records");
      contents.replaceChildren(rows);
    }
    rows.replaceChildren(...(items.length ? items.map(item => {
      const card = element("article", "card cloud-worker-card");
      const other = user.role === "client" ? item.workerId : item.clientId;
      card.append(element("h2", "", categoryLabel(item.categoryId)),
        element("p", "supporting-text", (names.get(other) ?? (user.role === "client" ? "Worker" : "Client")) + " · " + dateText(item)),
        element("p", "status-pill", item.status), link("View booking", bookLink(item.id), "secondary-action"));
      return card;
    }) : [element("p", "supporting-text", "You have no bookings yet.")]));
  }
  bookings.watchList(user, items => { latest = items; render(items); }, () => {
    rows = null;
    latest = [];
    const retry = button("Reload bookings", "secondary-action");
    retry.addEventListener("click", () => location.reload());
    contents.replaceChildren(element("p", "supporting-text", "Could not load bookings."), retry);
  }, signal);
  const timer = setInterval(() => watchLifecycle(latest, user, bookings, signal), 30000);
  signal.addEventListener("abort", () => clearInterval(timer), { once: true });
  return page;
}

function editDialog(action, item, execute) {
  const form = element("form", "access-form");
  const fields = {};
  let rules;
  let title;
  if (action === "reschedule" || action === "offer") {
    title = action === "reschedule" ? "Reschedule booking" : "Propose counter-offer";
    if (action === "reschedule") fields.description = field(form, "description", "Task description", { multiline: true, value: item.description, maxLength: 1000 });
    Object.assign(fields, scheduleFields(form, item));
    if (action === "offer") fields.note = field(form, "note", "Note", { maxLength: 200 });
    rules = action === "reschedule" ? rescheduleRules : counterOfferRules;
  } else if (action === "dispute") {
    title = "Report a problem";
    fields.category = field(form, "category", "Problem category", { choices: disputeCategories });
    fields.details = field(form, "details", "Describe the problem", { multiline: true, maxLength: 1000 });
    rules = disputeRules;
  } else {
    title = "Record demo payment";
    fields.reference = field(form, "reference", "Payment reference", { maxLength: 120 });
  }
  form.addEventListener("submit", event => event.preventDefault());
  openDialog({
    title, body: form, cancelText: "Back", confirmText: "Save",
    onConfirm: async () => {
      const values = readForm(fields)();
      if (rules) {
        const issue = firstError(values, rules);
        if (issue) throw new InputError(issue.message);
      }
      await execute(action, values);
    },
  });
}

export function renderCloudBooking(bookings, profiles, { bookingId }, { user, signal }, startChat) {
  if (!bookingIdPattern.test(bookingId)) return renderMessage("Booking unavailable", "Open Bookings to find your requests.", list);
  const page = pageHeading("Booking details", list);
  const card = panel(page, "Loading booking…");
  const party = element("p", "supporting-text");
  let current;
  let profileStarted = false;
  const run = (action, values) => signal.aborted ? Promise.resolve() : bookings.change(bookingId, user, action, values);
  bookings.watchBooking(bookingId, item => {
    current = item;
    if (!item || item[user.role + "Id"] !== user.id) {
      card.replaceChildren(unavailable());
      return;
    }
    if (!profileStarted) {
      profileStarted = true;
      const person = user.role === "client" ? item.workerId : item.clientId;
      profiles.watchProfile(person, data => { party.textContent = data?.displayName ?? ""; }, () => {}, signal);
    }
    const actions = actionsRow();
    if (startChat) {
      const { clientId, workerId, categoryId } = item;
      actions.append(startChat({ clientId, workerId, categoryId, bookingId }));
    }
    const apply = (action, values) => run(action, { ...values, expected: item.history.length });
    for (const nextStatus of availableTransitions(item, user)) {
      const label = labels[nextStatus];
      const control = button(label, "secondary-action");
      control.addEventListener("click", () => {
        const body = element("div");
        const reason = [bookingStatus.cancelled, bookingStatus.declined].includes(nextStatus);
        const fields = reason ? {
          reasonCategory: field(body, "reasonCategory", "Reason", { choices: cancelDeclineReasons }),
          reasonNote: field(body, "reasonNote", "Reason details", { maxLength: 240 }),
        } : {};
        if (!reason) body.append(element("p", "", "New status: " + nextStatus));
        openDialog({ title: label, body, cancelText: "Back", confirmText: label,
          onConfirm: () => apply("status", { nextStatus, ...readForm(fields)() }) });
      });
      actions.append(control);
    }
    if (mayNegotiate(item)) {
      if (user.role === "client") actions.append(actionButton("Reschedule booking", "reschedule"));
      actions.append(actionButton("Propose counter-offer", "offer"));
    }
    if ([bookingStatus.active, bookingStatus.awaitingConfirmation, bookingStatus.completed].includes(item.status)) {
      actions.append(actionButton("Report a problem", "dispute"));
    }
    if ([bookingStatus.awaitingConfirmation, bookingStatus.completed].includes(item.status) && item.paymentStatus !== "Paid") {
      actions.append(actionButton("Record demo payment", "payment"));
    }
    function actionButton(label, action) {
      const control = button(label, "secondary-action");
      control.addEventListener("click", () => editDialog(action, item, apply));
      return control;
    }
    const metadata = detailList([
      ["Scheduled", dateText(item)], ["Duration", hours(item) + " hours"],
      ["Service address", [item.street, item.barangay, item.municipality].join(", ")],
      ["Hourly rate", formatMoney(item.rateCents / 100)], ["Estimated total", formatMoney(item.rateCents / 100 * hours(item))],
      ["Demo payment", item.paymentMethod + " · " + item.paymentStatus],
    ]);
    card.replaceChildren(element("h2", "", categoryLabel(item.categoryId)), party,
      element("p", "status-pill", item.status), element("p", "", item.description), metadata);
    if (item.taskId) card.append(link("View posted task", "#/task/" + item.taskId, "secondary-action"));
    if (user.role === "client" && item.status === bookingStatus.completed) {
      actions.append(link("Rate or view review", "#/review/" + bookingId, "secondary-action"));
    }
    if (item.issue) card.append(element("p", "", [item.issue.category, item.issue.details].filter(Boolean).join(" · ")));
    if (item.offer && mayNegotiate(item)) {
      const offer = item.offer;
      card.append(element("p", "", "Counter-offer · " + dateText(offer) + " · " + formatMoney(offer.rateCents / 100) + "/hr · " + hours(offer) + " hr"));
      if (offer.note) card.append(element("p", "", offer.note));
      const decisions = offer.by === user.id ? [["Withdraw offer", "withdraw-offer"]]
        : [["Accept offer", "accept-offer"], ["Decline offer", "decline-offer"]];
      for (const [label, action] of decisions) {
        const control = button(label, "secondary-action");
        control.addEventListener("click", () => openDialog({
          title: label, body: element("p", "", "Apply this response to the current offer?"),
          cancelText: "Back", confirmText: label, onConfirm: () => apply(action),
        }));
        actions.append(control);
      }
    }
    if (actions.childElementCount) card.append(actions);
    const history = element("ol", "booking-history");
    for (const event of item.history) {
      history.append(element("li", "", (event.action === "status" ? event.status
        : event.action.replaceAll("-", " ")) + " · " + formatSchedule(new Date(event.at).toISOString())));
    }
    card.append(element("h3", "", "Activity"), history);
    watchLifecycle([item], user, bookings, signal);
  }, () => {
    current = undefined;
    card.replaceChildren(unavailable());
  }, signal);
  const timer = setInterval(() => { if (current) watchLifecycle([current], user, bookings, signal); }, 30000);
  signal.addEventListener("abort", () => clearInterval(timer), { once: true });
  return page;
}

let model;
export function renderCloudBookingHelp(bookings, { user, signal }, tasks, profiles) {
  const card = element("section", "cloud-bookings ask-booking-help");
  const form = element("form", "access-form");
  const question = field(form, "question", "Ask about your bookings", { maxLength: 240 });
  const send = button("Ask", "action", "submit");
  const helpTopics = [
    ["Booking status", "booking.status"], ["Incoming requests", "booking.requests"],
    ["Change a booking", "faq.cancel"], ["Payment methods", "faq.fees"],
    [user.role === "client" ? "My posted tasks" : "Matching tasks", "task.list"],
  ];
  const topics = actionsRow(...helpTopics.map(([title]) => button(title, "secondary-action")));
  const response = element("div", "cloud-booking-answer");
  response.setAttribute("aria-live", "polite");
  form.append(send);
  card.append(topics, form, response);
  const member = { ...user, setupStep: "done", termsAccepted: true };
  let data = null;
  let taskRows = null;
  let intent;
  let selection;
  function show() {
    if (!intent) return;
    if (intent === "task.list") {
      const message = taskRows === null ? "Task data is currently unavailable." : !taskRows.length
        ? user.role === "client" ? "You have no shared posted tasks." : "You have no matching open tasks."
        : user.role === "client" ? "Your latest posted tasks." : "Your latest matching tasks.";
      response.replaceChildren(element("p", "", message));
      for (const task of taskRows?.slice(0, 5) ?? []) {
        response.append(link(categoryLabel(task.categoryId) + " · " + task.status, "#/task/" + task.id, "secondary-action"));
      }
      if (tasks) response.append(link("Open tasks", "#/tasks", "secondary-action"));
      return;
    }
    if (!data && /^(booking\.|action\.cancel)/.test(intent)) {
      response.replaceChildren(element("p", "", "Booking data is currently unavailable."));
      return;
    }
    const state = { users: [member], activeUserId: member.id, bookings: data ?? [], reviews: [], connectedBookings: true };
    const resolved = selection ? resolveBookingChoice(selection, state, member)
      : resolveAnswer({ label: intent }, state, member);
    response.replaceChildren(element("p", "", resolved.text));
    for (const choice of resolved.choices) {
      const choose = button(choice.label, "secondary-action");
      choose.addEventListener("click", () => { selection = choice; show(); });
      response.append(choose);
    }
    for (const item of resolved.links) {
      if (item.href.startsWith("#/book") || item.href === "#/post") response.append(link(item.text, item.href, "secondary-action"));
    }
  }
  const select = label => { intent = label; selection = undefined; show(); };
  helpTopics.forEach(([, label], position) => topics.children[position].addEventListener("click", () => select(label)));
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (!question.value.trim()) return;
    model ??= fit(examples);
    const { label } = predict(model, question.value);
    if (label?.startsWith("faq.") || ["booking.status", "booking.requests", "action.cancel", "action.post"].includes(label)) select(label);
    else {
      intent = undefined;
      response.replaceChildren(element("p", "", "Try asking about booking status, changes or payments."));
    }
  });
  bookings.watchList(user, rows => { data = rows.map(item => ({ ...item, scheduledAt: new Date(item.start).toISOString() })); show(); },
    () => { data = null; show(); }, signal);
  if (tasks) {
    const update = value => { taskRows = value; show(); };
    const fail = () => update(null);
    if (user.role === "client") tasks.watchMine(user, update, fail, signal);
    else {
      let leadWatch;
      profiles.watchProfile(user.id, profile => {
        leadWatch?.abort();
        leadWatch = new AbortController();
        tasks.watchLeads(user, profile, update, fail, leadWatch.signal);
      }, fail, signal);
      signal.addEventListener("abort", () => leadWatch?.abort(), { once: true });
    }
  }
  return card;
}
