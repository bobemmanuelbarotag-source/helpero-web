import { categories, categoryLabel } from "../data/categories.js";
import { province } from "../data/locations.js";
import {
  applyForTask, canViewTask, hireApplicant, ownsItem, postTask, taskApplications, taskStatus, workerRating,
} from "../domain.js";
import {
  actionsRow, button, detailList, element, field, formatRate, formatSchedule,
  link, openDialog, pageHeading, readServiceFields, serviceFields, userName, wireForm,
} from "../ui.js";
import { bookingTimestamp, taskRules } from "../validation.js";
import { avatar } from "./profile.js";

const homeLink = { text: "Back to home", href: "#/home" };

export function renderPostTask(_params, { user, navigate }) {
  const page = pageHeading("Post a task", homeLink);
  const form = element("form", "card flow-card flow-form access-form");
  form.noValidate = true;
  form.append(element("p", "supporting-text", province + " · Philippine time"));

  const category = field(form, "category", "Service category", { choices: [], required: true });
  category.append(...categories.map(item => new Option(item.label, item.id)));
  const fields = { category, ...serviceFields(form) };
  const readValues = () => ({ category: category.value, ...readServiceFields(fields) });
  const taskId = crypto.randomUUID();

  wireForm(form, fields, readValues, taskRules, button("Review task", "action", "submit"), values => {
    openDialog({
      title: "Post this task?",
      body: detailList([
        ["Service", categoryLabel(values.category)],
        ["Date & time", formatSchedule(new Date(bookingTimestamp(values.date, values.time)).toISOString())],
        ["Service address", [values.street.trim(), values.barangay, values.municipality, province].join(", ")],
        ["Rate", formatRate(Number(values.rate))],
        ["Payment", values.payment],
      ]),
      cancelText: "Back",
      confirmText: "Post task",
      onConfirm: () => {
        postTask(user.id, taskId, values);
        return () => navigate("#/home");
      },
    });
  });
  page.append(form);
  return page;
}

function renderApplicants(task, context, applications) {
  const { state, user, navigate } = context;
  const section = element("section", "dashboard-section");
  section.append(element("h2", "", "Applicants (" + applications.length + ")"));
  const list = element("ul", "records");
  if (!applications.length) {
    list.append(element("li", "card empty-state supporting-text", "No workers have applied yet."));
  }

  for (const application of applications) {
    const worker = state.users.find(item => item.id === application.workerId);
    if (!worker) continue;
    const card = element("li", "card flow-card");
    const identity = element("div", "person-row");
    const text = element("div");
    text.append(
      element("h3", "", worker.name),
      element("p", "supporting-text", workerRating(state, worker.id) + " / 5 · " + worker.verificationStatus),
    );
    identity.append(avatar(worker), text);
    card.append(identity, element("p", "supporting-text", "Applied " + formatSchedule(application.appliedAt)));

    if (task.status === taskStatus.open) {
      const hire = button("Hire");
      hire.setAttribute("aria-label", "Hire " + worker.name);
      hire.addEventListener("click", () => openDialog({
        title: "Hire " + worker.name + "?",
        body: element("p", "supporting-text", "Hiring this applicant creates a booking with the posted task’s terms."),
        cancelText: "Back",
        confirmText: "Confirm hire",
        onConfirm: () => {
          hireApplicant(user.id, task.id, worker.id);
          return () => navigate("#/task/" + task.id);
        },
      }));
      card.append(hire);
    } else {
      card.append(element("span", "status-pill", task.acceptedWorkerId === worker.id ? "Hired" : "Not selected"));
    }
    list.append(card);
  }
  section.append(list);
  return section;
}

function workerAction(task, { user, navigate }, applied) {
  if (task.acceptedWorkerId === user.id) return element("p", "supporting-text", "You were hired.");
  if (task.status === taskStatus.accepted) return element("p", "supporting-text", "This task has been filled.");
  if (applied) return element("p", "supporting-text", "Application submitted.");

  const apply = button("Apply for this task");
  apply.addEventListener("click", () => openDialog({
    title: "Apply for this task?",
    body: element("p", "supporting-text", "The client will see your application and can select one worker."),
    cancelText: "Back",
    confirmText: "Confirm application",
    onConfirm: () => {
      applyForTask(user.id, task.id);
      return () => navigate("#/task/" + task.id);
    },
  }));
  return apply;
}

export function renderTask({ taskId }, context) {
  const { state, user } = context;
  const task = state.tasks.find(item => item.id === taskId);
  if (!task || !canViewTask(state, task, user)) return null;
  const owner = user.role === "client";
  const applications = taskApplications(state, task.id);
  const page = pageHeading(categoryLabel(task.categoryId) + " task", homeLink);
  const details = element("section", "card flow-card");
  details.append(element("span", "status-pill", task.status), detailList([
    ["Posted by", userName(state, task.clientId)],
    ["Task description", task.description],
    ["Date & time (PH)", formatSchedule(task.scheduledAt)],
    ["Service address", task.address],
    ["Rate", formatRate(task.ratePHP)],
    ["Payment method", task.paymentMethod],
    ...(owner && task.acceptedWorkerId ? [["Hired worker", userName(state, task.acceptedWorkerId)]] : []),
  ]));

  if (!owner) details.append(workerAction(task, context, applications.some(item => item.workerId === user.id)));
  const booking = state.bookings.find(item => item.taskId === task.id && ownsItem(item, user));
  if (booking) details.append(actionsRow(link("View booking", "#/booking/" + booking.id, "action")));
  page.append(details);
  if (owner) page.append(renderApplicants(task, context, applications));
  return page;
}
