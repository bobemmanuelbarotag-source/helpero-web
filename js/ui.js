import { userById } from "./store.js";
import { barangaysByMunicipality, municipalities } from "./data/locations.js";
import { firstError, paymentMethods, recalculate } from "./validation.js";
import { InputError } from "./domain.js";

export function createCardLink({ href, icon, title, description }) {
  const link = document.createElement("a");
  link.className = "card role-card";
  link.href = href;

  const iconBox = document.createElement("span");
  iconBox.className = "role-icon";
  iconBox.setAttribute("aria-hidden", "true");
  iconBox.append(icon);

  const name = document.createElement("strong");
  name.className = "role-name";
  name.textContent = title;

  const detail = document.createElement("span");
  detail.className = "supporting-text";
  detail.textContent = description;

  link.append(iconBox, name, detail);
  return link;
}

export function renderMessage(title, description, target = { href: "#/", text: "Back to role selection" }) {
  const section = document.createElement("section");
  section.className = "access-panel";

  const card = document.createElement("div");
  card.className = "card message-card";

  const heading = document.createElement("h1");
  heading.textContent = title;

  const message = document.createElement("p");
  message.className = "supporting-text";
  message.textContent = description;

  const back = document.createElement("a");
  back.className = "action";
  back.href = target.href;
  back.textContent = target.text;

  card.append(heading, message, back);
  section.append(card);
  return section;
}

export function element(tag, className = "", text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function link(text, href, className = "") {
  const node = element("a", className, text);
  node.href = href;
  return node;
}

export function button(text, className = "action", type = "button") {
  const node = element("button", className, text);
  node.type = type;
  return node;
}

export function brand() {
  const image = element("img", "brand");
  image.src = "./assets/logo-transparent.png";
  image.alt = "HELPERO";
  return image;
}

export function errorLine(id) {
  const error = element("p", "field-error");
  if (id) error.id = id;
  error.setAttribute("aria-live", "polite");
  return error;
}

export function field(container, name, label, options = {}) {
  const { choices, multiline, ...attributes } = options;
  const control = element(choices ? "select" : multiline ? "textarea" : "input");
  Object.assign(control, attributes);
  control.name = name;
  control.id = name;

  const title = element("label", "field-label", label);
  title.htmlFor = control.id;
  const error = errorLine(control.id + "-error");
  control.setAttribute("aria-describedby", error.id);

  const group = element("div", "field");
  group.append(title, control, error);
  container.append(group);
  if (choices) setOptions(control, choices, "Select " + label.toLowerCase());
  return control;
}

export function setOptions(select, choices, placeholder) {
  select.replaceChildren(new Option(placeholder, ""), ...choices.map(choice => new Option(choice, choice)));
}

export function openDialog({ title, body, cancelText, confirmText, onConfirm, acknowledgement }) {
  const previousFocus = document.activeElement;
  const dialog = element("dialog", "card modal");
  const heading = element("h2", "", title);
  heading.id = "modal-title";
  dialog.setAttribute("aria-labelledby", heading.id);
  dialog.append(heading, body);
  const error = errorLine();
  const actions = element("div", "actions");
  const cancel = button(cancelText, "secondary-action");
  const confirm = button(confirmText);
  if (acknowledgement) {
    confirm.disabled = !acknowledgement.checked;
    acknowledgement.addEventListener("change", () => { confirm.disabled = !acknowledgement.checked; });
  }
  cancel.addEventListener("click", () => dialog.close());
  confirm.addEventListener("click", () => {
    try {
      const next = onConfirm(acknowledgement?.checked);
      dialog.close();
      next?.();
    } catch (issue) {
      error.textContent = issue instanceof InputError ? issue.message : "Could not save. Try again.";
    }
  });
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (previousFocus?.isConnected) previousFocus.focus();
  }, { once: true });
  actions.append(cancel, confirm);
  dialog.append(error, actions);
  // Keep the dialog inside the view so hash navigation removes stale dialogs.
  document.querySelector("#app > :first-child").append(dialog);
  dialog.showModal();
}

export function renderShell(page, user, state, onLogout) {
  const shell = element("div", "dashboard-shell");
  const header = element("header", "shell-header");
  const homeBrand = link("", "#/home", "home-brand");
  homeBrand.append(brand());
  const role = element("span", "role-badge", user.role === "worker" ? "Worker" : "Client");
  const nav = element("nav", "shell-nav");
  nav.setAttribute("aria-label", "Account navigation");
  const signOut = button("Log out", "secondary-action");
  signOut.addEventListener("click", () => openDialog({
    title: "Log out?",
    body: element("p", "supporting-text", "You can sign in again from the role chooser."),
    cancelText: "Cancel",
    confirmText: "Log out",
    onConfirm: onLogout,
  }));
  const primary = element("div", "nav-primary");
  const tools = element("div", "nav-tools");
  const unread = state.notifications.filter(item => item.recipientId === user.id && !item.read).length;
  const current = window.location.hash.split("?")[0];
  for (const [title, href] of [
    ["Home", "#/home"], ["Bookings", "#/bookings"], ["Messages", "#/messages"],
    ["Notifications" + (unread ? " (" + unread + ")" : ""), "#/notifications"], ["Profile", "#/profile"], ["Help", "#/faq"],
  ]) {
    const item = link(title, href, "home-link");
    if (current === href) item.setAttribute("aria-current", "page");
    const group = ["#/notifications", "#/faq"].includes(href) ? tools : primary;
    group.append(item);
  }
  tools.append(signOut);
  nav.append(primary, tools);
  header.append(homeBrand, role, nav);
  shell.append(header, page);
  return shell;
}


export function wireForm(form, fields, readValues, rules, submit, execute, { sequential = true } = {}) {
  const summary = errorLine();
  form.append(summary, submit);

  function showError(field, message) {
    if (!form.isConnected) return;
    if (field && fields[field]) {
      const control = fields[field];
      control.setAttribute("aria-invalid", "true");
      document.getElementById(control.id + "-error").textContent = message;
      (control.querySelector("input") ?? control).focus();
    } else {
      summary.textContent = message;
    }
  }

  function update(event) {
    if (event) {
      const control = Object.values(fields).find(field => field === event.target || field.contains(event.target));
      if (control) {
        control.removeAttribute("aria-invalid");
        document.getElementById(control.id + "-error").textContent = "";
      }
      summary.textContent = "";
    }
    if (rules && sequential) recalculate(fields, readValues(), rules);
  }

  let submitting = false;
  update();
  form.addEventListener("input", update);
  form.addEventListener("change", update);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submitting) return;
    submitting = true;
    try {
      const values = readValues();
      const issue = rules && firstError(values, rules);
      if (issue) {
        showError(issue.field, issue.message);
        return;
      }
      submit.disabled = true;
      await execute(values);
    } catch (error) {
      showError(error.field, error instanceof InputError ? error.message : "Could not save. Try again.");
    } finally {
      submitting = false;
      submit.disabled = false;
    }
  });
}



const serviceTime = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila",
});
const php = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });

export const formatSchedule = iso => serviceTime.format(new Date(iso));
export const formatRate = rate => php.format(rate) + " / hr";
export const userName = (state, id) => userById(state, id)?.name ?? "Unknown account";

export function pageHeading(title, back) {
  const page = element("div", "dashboard flow-page");
  const header = element("div", "dashboard-greeting");
  if (back) header.append(link(back.text, back.href, "back-link"));
  header.append(element("h1", "", title));
  page.append(header);
  return page;
}

export function actionsRow(...items) {
  const row = element("div", "flow-actions");
  row.append(...items);
  return row;
}

export function detailList(entries) {
  const list = element("dl", "flow-details");
  for (const [label, content] of entries) {
    const item = element("div");
    item.append(element("dt", "", label), element("dd", "", content));
    list.append(item);
  }
  return list;
}

export function choiceGroup(form, name, title, items, { radio = false, selected } = {}) {
  const group = element("fieldset", "skills");
  group.id = name;
  group.setAttribute("aria-describedby", name + "-error");
  group.append(element("legend", "field-label", title));
  const choices = element("div", "skill-choices");
  for (const value of items) {
    const label = element("label", "skill-option");
    const input = element("input");
    input.type = radio ? "radio" : "checkbox";
    input.name = name;
    input.value = value;
    input.checked = value === selected;
    label.append(input, document.createTextNode(title === "Your rating" ? value + (value === 1 ? " star" : " stars") : value));
    choices.append(label);
  }
  group.append(choices, errorLine(name + "-error"));
  form.append(group);
  return group;
}


export function serviceFields(form) {
  const fields = {
    description: field(form, "description", "Task description", { multiline: true, rows: 3, required: true }),
    municipality: field(form, "municipality", "Municipality / City", { choices: municipalities, required: true }),
    barangay: field(form, "barangay", "Barangay", { choices: [], required: true }),
    street: field(form, "street", "House no. / street", { autocomplete: "address-line1", required: true }),
    date: field(form, "date", "Preferred date", { type: "date", required: true }),
    time: field(form, "time", "Preferred time", { type: "time", required: true }),
    rate: field(form, "rate", "Rate per hour (PHP)", { inputMode: "decimal", required: true }),
    payment: choiceGroup(form, "payment", "Payment method", paymentMethods, { radio: true, selected: "Cash" }),
  };

  fields.municipality.addEventListener("change", () => {
    setOptions(fields.barangay, barangaysByMunicipality[fields.municipality.value] ?? [], "Select barangay");
    fields.street.value = "";
  });
  fields.barangay.addEventListener("change", () => { fields.street.value = ""; });
  return fields;
}

export function readServiceFields(fields) {
  return {
    description: fields.description.value, municipality: fields.municipality.value, barangay: fields.barangay.value,
    street: fields.street.value, date: fields.date.value, time: fields.time.value,
    rate: fields.rate.value, payment: fields.payment.querySelector("input:checked")?.value ?? "",
  };
}



