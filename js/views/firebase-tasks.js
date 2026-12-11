import { categories, categoryLabel } from "../data/categories.js";
import { taskStatus } from "../domain.js";
import { bookingIdPattern } from "../firebase/bookings.js";
import { applicationStatus } from "../firebase/tasks.js";
import {
  actionsRow, button, detailList, element, field, formatMoney, formatSchedule, link, locationFields,
  openDialog, pageHeading, renderMessage, wireForm,
} from "../ui.js";
import { cancelDeclineReasons, firstError, paymentMethods, taskEditRules, taskRules } from "../validation.js";

const home = { text: "Back to dashboard", href: "#/home" };
const board = { text: "Back to tasks", href: "#/tasks" };
const taskLink = id => "#/task/" + id;
const bookingLink = id => "#/booking/" + id;
const dateText = task => formatSchedule(new Date(task.start).toISOString());
const rateText = cents => formatMoney(cents / 100) + " / hour";
const statusText = (text, className = "supporting-text") => {
  const node = element("p", className, text);
  node.setAttribute("role", "status");
  return node;
};
const labels = { pending: "Pending", hired: "Hired", withdrawn: "Withdrawn", rejected: "Declined", "not-selected": "Not selected" };

function taskFields(form, task) {
  const local = task ? new Date(task.start + 28800000).toISOString() : "";
  const category = field(form, "task-draft-category", "Service category", { choices: [], required: true });
  category.append(...categories.map(item => new Option(item.label, item.id)));
  category.value = task?.categoryId ?? "";
  const description = field(form, "task-draft-description", "Task description",
    { multiline: true, rows: 5, maxLength: 1000, value: task?.description ?? "", required: true });
  const location = task ? null : locationFields(form, {}, { includeProvince: false });
  const where = location ? { municipality: location.municipality, barangay: location.barangay, street: location.street } : {};
  if (where.street) where.street.maxLength = 150;
  const scheduling = {
    date: field(form, "date", "Preferred date", { type: "date", value: local.slice(0, 10), required: true }),
    time: field(form, "time", "Preferred time", { type: "time", value: local.slice(11, 16), required: true }),
    duration: field(form, "duration", "Estimated duration (hours)", { type: "number", min: 1, max: 12, step: 0.5,
      value: task ? (task.end - task.start) / 3600000 : 2, required: true }),
    rate: field(form, "rate", "Hourly rate (₱)", { type: "number", min: 50, max: 100000, step: 0.01, value: task ? task.rateCents / 100 : "", required: true }),
    payment: field(form, "payment", "Payment method", { choices: paymentMethods, required: true }),
    workersNeeded: field(form, "workersNeeded", "Workers needed", { type: "number", min: 1, max: 10, step: 1,
      value: task?.workersNeeded ?? 1, required: true }),
  };
  scheduling.payment.value = task?.paymentMethod ?? "Cash";
  return { category, description, ...where, ...scheduling };
}

const read = fields => Object.fromEntries(Object.entries(fields).map(([key, node]) => [key, node.value]));

export function renderSharedPost(tasks, assistant, _params, context) {
  const { user, signal, navigate } = context;
  const page = pageHeading("Post a task", home);
  const form = element("form", "card flow-card access-form ask-post");
  form.setAttribute("aria-label", "Task draft");
  form.noValidate = true;
  const fields = taskFields(form);
  assistant.bindPost(form, fields.category, fields.description, context);
  const review = button("Review draft", "secondary-action");
  const hint = statusText("");
  review.addEventListener("click", () => {
    const issue = firstError(read(fields), { category: taskRules.category, description: taskRules.description });
    hint.textContent = issue?.message ?? "Draft is ready for review. Check your schedule and other details before posting.";
    if (issue) fields[issue.field].focus();
  });
  form.append(review, hint, element("p", "supporting-text", "Use Philippine time. Only hired workers see the exact address. Task photos are available in the browser demo."));
  const id = crypto.randomUUID();
  const submit = button("Review task", "action", "submit");
  if (!user.bookingVerified) {
    form.append(statusText("A verified client account is required to post a shared task."));
    page.append(form);
    return page;
  }
  wireForm(form, fields, () => read(fields), taskRules, submit, values => {
    openDialog({ title: "Confirm task post", body: detailList([
      ["Service", categoryLabel(values.category)], ["Workers needed", values.workersNeeded],
      ["Appointment", values.date + " · " + values.time + " PH"], ["Hourly rate", formatMoney(Number(values.rate))],
    ]), cancelText: "Back", confirmText: "Post task", onConfirm: async () => {
      if (signal.aborted) return;
      await tasks.post(id, user, values);
      assistant.clearPost(user);
      return () => { if (!signal.aborted) navigate(taskLink(id)); };
    } });
  }, { sequential: false });
  page.append(form);
  return page;
}

function taskCard(item) {
  const card = element("article", "card flow-card");
  card.append(element("h3", "", categoryLabel(item.categoryId)), element("p", "", item.description),
    element("p", "status-pill", item.status), element("p", "supporting-text", item.municipality + " · " + rateText(item.rateCents)),
    link("View task", taskLink(item.id), "secondary-action"));
  return card;
}

export function mountTaskBoard(container, tasks, profiles, { user, signal }, preview = false) {
  const listing = element("section", "cloud-tasks records");
  const list = element("div", "records");
  const client = user.role === "client";
  listing.append(element("h2", "", client ? "Posted tasks" : "Matching open tasks"), list);
  container.append(listing);
  list.append(statusText("Loading tasks…"));
  const failed = () => list.replaceChildren(statusText("Could not load tasks. Reopen this page to retry."));
  const receive = items => list.replaceChildren(...(items.length ? items.slice(0, preview ? 3 : 50).map(taskCard) :
    [statusText(client ? "No shared tasks posted yet." : "No matching open tasks yet.")]));
  if (client) tasks.watchMine(user, receive, failed, signal);
  else {
    let current;
    profiles.watchProfile(user.id, profile => {
      current?.abort();
      current = new AbortController();
      tasks.watchLeads(user, profile, receive, failed, current.signal);
    }, failed, signal);
    signal.addEventListener("abort", () => current?.abort(), { once: true });
    if (!preview) {
      const applications = element("section", "records");
      const applicationList = element("div", "records");
      applications.append(element("h2", "", "My applications"), applicationList);
      container.append(applications);
      let currentApplications;
      signal.addEventListener("abort", () => currentApplications?.abort(), { once: true });
      tasks.watchApplications(user, null, data => {
        currentApplications?.abort();
        currentApplications = new AbortController();
        applicationList.replaceChildren(...data.map(app => {
          const caption = link("View application", taskLink(app.taskId), "secondary-action");
          const badge = element("span", "status-pill", labels[app.status]);
          tasks.watchTask(app.taskId, item => {
            badge.textContent = labels[applicationStatus(app, item)];
            if (item) caption.textContent = categoryLabel(item.categoryId);
          }, () => {}, currentApplications.signal);
          return actionsRow(caption, badge);
        }));
        if (!data.length) applicationList.append(statusText("No applications yet."));
      }, () => applicationList.replaceChildren(statusText("Could not load applications.")), signal);
    }
  }
}

export function renderSharedTaskBoard(tasks, profiles, _params, context) {
  const page = pageHeading("Tasks", home);
  if (context.user.role === "client") page.append(link("Post a task", "#/post", "action"));
  mountTaskBoard(page, tasks, profiles, context);
  return page;
}

function taskAction(action, title, prompt, callback) {
  const control = button(action, "secondary-action");
  control.addEventListener("click", () => openDialog({
    title, body: element("p", "", prompt), cancelText: "Back", confirmText: action, onConfirm: callback,
  }));
  return control;
}

export function renderSharedTask(tasks, profiles, { taskId: id }, context, startChat) {
  const { user, signal, navigate } = context;
  if (!bookingIdPattern.test(id)) return renderMessage("Task unavailable", "Open Tasks to find a record.", board);
  const page = pageHeading("Task details", board);
  const card = element("section", "card flow-card");
  const details = element("div", "records");
  const actions = actionsRow();
  const exactAddress = statusText("");
  const applications = element("div", "records");
  details.append(statusText("Loading task…"));
  card.append(details, exactAddress, actions, applications);
  page.append(card);
  let item;
  let mine;
  let applicantRows = [];
  let applicationLoaded = false;
  let ownerWatches = false;
  let profileListeners;
  const own = () => item?.clientId === user.id && user.role === "client";
  const open = () => item?.status === taskStatus.open;
  signal.addEventListener("abort", () => profileListeners?.abort(), { once: true });
  const unavailable = () => {
    item = null;
    profileListeners?.abort();
    details.replaceChildren(statusText("This task is unavailable."));
    exactAddress.textContent = "";
    actions.replaceChildren();
    applications.replaceChildren();
  };

  const respond = (app, reject) => {
    const body = element("div");
    const reason = reject ? field(body, "reject-reason", "Reason (optional)", { maxLength: 200 }) : null;
    if (!reject) body.append(element("p", "", "You can apply again while the task is open."));
    const label = reject ? "Decline application" : "Withdraw application";
    openDialog({ title: label, body, cancelText: "Back", confirmText: label, onConfirm: () =>
      signal.aborted ? undefined : tasks.respond(id, user, app.workerId, reason?.value ?? "") });
  };

  function renderApplicants() {
    profileListeners?.abort();
    profileListeners = new AbortController();
    if (!own()) return;
    applications.replaceChildren(element("h3", "", "Applicants"));
    if (!applicantRows.length) applications.append(statusText("No applications yet."));
    for (const app of applicantRows) {
      const row = element("article", "card flow-card");
      const name = element("h4", "", "Worker");
      profiles.watchProfile(app.workerId, person => { name.textContent = person?.displayName || "Worker"; },
        () => {}, profileListeners.signal);
      const appStatus = applicationStatus(app, item);
      row.append(name, element("p", "status-pill", labels[appStatus]), element("p", "", rateText(app.rateCents)));
      if (app.note) row.append(element("p", "", app.note));
      if (app.reason) row.append(element("p", "supporting-text", app.reason));
      const rowActions = actionsRow();
      if (appStatus === "pending") {
        const expected = { applicationVersion: app.events.length, taskVersion: item.updatedAt.toMillis() };
        rowActions.append(taskAction("Hire worker", "Confirm hire", "Confirm this worker at " + rateText(app.rateCents) + " for the listed appointment.", async () => {
          if (signal.aborted) return;
          const bookingId = await tasks.hire(id, user, app.workerId, expected);
          return () => { if (!signal.aborted) navigate(bookingLink(bookingId)); };
        }));
        const reject = button("Decline application", "secondary-action");
        reject.addEventListener("click", () => respond(app, true));
        rowActions.append(reject);
      }
      if (app.bookingId) rowActions.append(link("View booking", bookingLink(app.bookingId), "secondary-action"));
      if (startChat) rowActions.append(startChat({ clientId: user.id, workerId: app.workerId, categoryId: item.categoryId, taskId: id }));
      row.append(rowActions);
      applications.append(row);
    }
  }

  function renderWorker() {
    applications.replaceChildren();
    if (!item || !applicationLoaded || item.clientId === user.id) return;
    if (mine) {
      applications.append(element("h3", "", "My application"), element("p", "status-pill", labels[applicationStatus(mine, item)]),
        element("p", "", rateText(mine.rateCents)));
      if (mine.reason) applications.append(element("p", "", mine.reason));
      if (mine.bookingId) applications.append(link("View booking", bookingLink(mine.bookingId), "action"));
      if (open() && mine.status === "pending") {
        const withdraw = button("Withdraw application", "secondary-action");
        withdraw.addEventListener("click", () => respond(mine, false));
        applications.append(withdraw);
      }
    }
    if (open() && item.start > Date.now() && (!mine || mine.status === "withdrawn")) {
      const apply = button(mine ? "Apply again" : "Apply for this task", "action");
      apply.addEventListener("click", () => {
        const body = element("div");
        const rate = field(body, "apply-rate", "Proposed hourly rate (₱)", { type: "number", min: 50, max: 100000,
          step: 0.01, value: item.rateCents / 100 });
        const note = field(body, "apply-note", "Note to client (optional)", { multiline: true, maxLength: 300 });
        openDialog({ title: "Apply for this task", body, cancelText: "Back", confirmText: "Submit application",
          onConfirm: () => signal.aborted ? undefined : tasks.apply(id, user, { proposedRate: rate.value, note: note.value }) });
      });
      applications.append(apply);
    }
    if (mine && startChat) applications.append(startChat({ clientId: item.clientId, workerId: user.id, categoryId: item.categoryId, taskId: id }));
  }

  tasks.watchTask(id, next => {
    if (!next || (user.role === "client" && next.clientId !== user.id)) { unavailable(); return; }
    item = next;
    details.replaceChildren(element("h2", "", categoryLabel(item.categoryId)), element("p", "status-pill", item.status),
      element("p", "", item.description), detailList([
        ["Municipality", item.municipality], ["Scheduled", dateText(item)],
        ["Duration", (item.end - item.start) / 3600000 + " hours"], ["Hourly rate", rateText(item.rateCents)],
        ["Worker spots", item.hiredCount + " / " + item.workersNeeded + " filled"], ["Payment method", item.paymentMethod],
      ]));
    if (item.cancellation) details.append(element("p", "", item.cancellation.category + " " + item.cancellation.details));
    actions.replaceChildren();
    if (own() && !ownerWatches) {
      ownerWatches = true;
      tasks.watchAddress(id, address => { exactAddress.textContent = address ? address.street + ", " + address.barangay : ""; },
        () => { exactAddress.textContent = "Could not load the exact address."; }, signal);
      tasks.watchApplications(user, id, list => { applicantRows = list; renderApplicants(); },
        () => applications.replaceChildren(statusText("Could not load applicants.")), signal);
    }
    if (own() && open()) {
      const edit = button("Edit task", "secondary-action");
      edit.addEventListener("click", () => {
        const body = element("div", "access-form");
        const fields = taskFields(body, item);
        openDialog({ title: "Edit task", body, cancelText: "Back", confirmText: "Save task",
          onConfirm: () => { if (!signal.aborted) return tasks.edit(id, user, read(fields)); } });
      });
      const cancel = button("Cancel task", "secondary-action");
      cancel.addEventListener("click", () => {
        const body = element("div");
        const reason = field(body, "task-cancel-reason", "Reason", { choices: cancelDeclineReasons });
        const note = field(body, "task-cancel-note", "Reason details", { maxLength: 240 });
        openDialog({ title: "Cancel task", body, cancelText: "Back", confirmText: "Cancel task", danger: true,
          onConfirm: () => signal.aborted ? undefined : tasks.end(id, user, true, { reasonCategory: reason.value, reasonNote: note.value }) });
      });
      actions.append(edit, taskAction("Close task", "Close task", "Stop taking applications for this task?", () => {
        if (!signal.aborted) return tasks.end(id, user, false);
      }), cancel);
    }
    if (own()) renderApplicants(); else renderWorker();
  }, unavailable, signal);

  if (user.role === "worker") tasks.watchApplication(id, user, app => {
    mine = app;
    applicationLoaded = true;
    renderWorker();
  }, () => { if (item) applications.replaceChildren(statusText("Could not load your application.")); }, signal);
  return page;
}
