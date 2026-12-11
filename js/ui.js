import { userById } from "./store.js";
import { barangaysByMunicipality, formatAddress, municipalities, province } from "./data/locations.js";
import { durationOptions, firstError, paymentMethods, recalculate } from "./validation.js";
import { InputError, isVerified, notificationVisibleTo, totalUnreadMessages } from "./domain.js";
import { createLanguageSwitcher, t } from "./i18n.js";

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
  const { choices, multiline, id = name, ...attributes } = options;
  const control = element(choices ? "select" : multiline ? "textarea" : "input");
  Object.assign(control, attributes);
  control.name = name;
  control.id = id;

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

export function openDialog({ title, body, cancelText, confirmText, onConfirm, acknowledgement, danger = false }) {
  const previousFocus = document.activeElement;
  const dialog = element("dialog", "card modal");
  const heading = element("h2", "", title);
  heading.id = "modal-title";
  dialog.setAttribute("aria-labelledby", heading.id);
  dialog.append(heading, body);
  const error = errorLine();
  const actions = element("div", "actions");
  const cancel = button(cancelText, "secondary-action");
  const confirm = button(confirmText, danger ? "action danger-action" : "action");
  if (acknowledgement) {
    confirm.disabled = !acknowledgement.checked;
    acknowledgement.addEventListener("change", () => { confirm.disabled = !acknowledgement.checked; });
  }
  cancel.addEventListener("click", () => dialog.close());
  let busy = false;
  confirm.addEventListener("click", async () => {
    if (busy) return;
    busy = true;
    confirm.disabled = true;
    error.textContent = "";
    try {
      const next = await onConfirm(acknowledgement?.checked);
      dialog.close();
      next?.();
    } catch (issue) {
      error.textContent = issue instanceof InputError ? issue.message : "Could not save. Try again.";
      confirm.disabled = acknowledgement ? !acknowledgement.checked : false;
    } finally {
      busy = false;
    }
  });
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (previousFocus?.isConnected) previousFocus.focus();
  }, { once: true });
  actions.append(cancel, confirm);
  dialog.append(error, actions);
  // Keep the dialog inside the view so hash navigation removes stale dialogs.
  (document.querySelector("#app > :first-child") ?? document.body).append(dialog);
  dialog.showModal();
}

export function renderShell(page, user, state, onLogout, onSwitchRole) {
  const shell = element("div", "dashboard-shell");
  const header = element("header", "shell-header");
  const isAdmin = user.roles?.includes("admin") || user.role === "admin";
  const homeBrand = link("", isAdmin ? "#/admin/verifications" : "#/home", "home-brand");
  homeBrand.append(brand());

  const roleWrap = element("div", "role-switcher");
  const roleLabel = isAdmin ? t("role.reviewer") : (user.role === "worker" ? t("role.worker") : t("role.client"));
  const role = element("span", "role-badge", roleLabel);
  roleWrap.append(role);

  if (!isAdmin && onSwitchRole) {
    const otherRole = user.role === "worker" ? "client" : "worker";
    const otherTitle = otherRole === "worker" ? t("role.worker") : t("role.client");
    const hasOther = user.roles?.includes(otherRole);
    const switchBtn = button(hasOther ? `${t("role.switchTo")} ${otherTitle}` : `${t("role.joinAs")} ${otherTitle}`, "role-switch-btn");
    switchBtn.addEventListener("click", () => {
      if (hasOther) {
        const go = onSwitchRole(otherRole);
        go?.();
      } else {
        openDialog({
          title: "Add " + otherTitle + " role?",
          body: element("p", "supporting-text", otherRole === "worker"
            ? "You can use the same email as both a Client and a Worker. Next, you'll complete your worker profile."
            : "You can use the same email as both a Worker and a Client to browse and book services."),
          cancelText: "Cancel",
          confirmText: "Add " + otherTitle + " role",
          onConfirm: () => onSwitchRole(otherRole),
        });
      }
    });
    roleWrap.append(switchBtn);
  }

  const nav = element("nav", "shell-nav");
  nav.setAttribute("aria-label", "Account navigation");
  const signOut = button(t("nav.logout"), "secondary-action");
  signOut.addEventListener("click", () => openDialog({
    title: "Log out?",
    body: element("p", "supporting-text", "You can sign in again from the role chooser."),
    cancelText: "Cancel",
    confirmText: t("nav.logout"),
    onConfirm: onLogout,
  }));

  const primary = element("div", "nav-primary");
  const tools = element("div", "nav-tools");
  const current = window.location.hash.split("?")[0];

  if (isAdmin) {
    const queue = link(t("nav.reviewerQueue"), "#/admin/verifications", "home-link");
    if (current === "#/admin/verifications") queue.setAttribute("aria-current", "page");
    primary.append(queue);
  } else {
    const unreadNotifs = state.notifications.filter(item => notificationVisibleTo(item, user) && !item.read).length;
    const unreadMsgs = totalUnreadMessages(state, user);
    const navEntries = [
      [t("nav.home"), "#/home"],
      ...(user.role === "worker" ? [[t("nav.tasks"), "#/tasks"]] : []),
      [t("nav.bookings"), "#/bookings"],
      [t("nav.messages") + (unreadMsgs ? " (" + unreadMsgs + ")" : ""), "#/messages"],
      [t("nav.notifications") + (unreadNotifs ? " (" + unreadNotifs + ")" : ""), "#/notifications"],
      [t("nav.profile"), "#/profile"],
      [t("nav.help"), "#/faq"],
    ];
    for (const [title, href] of navEntries) {
      const item = link(title, href, "home-link");
      if (current === href) item.setAttribute("aria-current", "page");
      const group = ["#/notifications", "#/faq"].includes(href) ? tools : primary;
      group.append(item);
    }
  }
  tools.append(createLanguageSwitcher(), signOut);
  nav.append(primary, tools);
  header.append(homeBrand, roleWrap, nav);

  const footer = element("footer", "shell-footer");
  const footerMeta = element("span", "supporting-text", "HELPERO · " + province);
  const footerLinks = element("nav", "shell-footer-links");
  footerLinks.setAttribute("aria-label", "Company and legal links");
  footerLinks.append(
    link(t("footer.about"), "#/about", "shell-footer-link"),
    link(t("footer.safety"), "#/safety", "shell-footer-link"),
    link(t("footer.contact"), "#/contact", "shell-footer-link"),
    link(t("footer.terms"), "#/terms", "shell-footer-link"),
    link(t("footer.privacy"), "#/privacy", "shell-footer-link"),
    ...(!isAdmin ? [link(t("footer.help"), "#/faq", "shell-footer-link")] : []),
  );
  footer.append(footerMeta, footerLinks);

  shell.append(header, page, footer);
  return shell;
}

export function verificationNotice(user, actionText) {
  if (isVerified(user)) return null;
  const isRejected = user.verificationStatus === "Rejected";
  const banner = element("section", "card verification-banner" + (isRejected ? " is-rejected" : ""));
  const body = element("div", "verification-banner-body");
  const titleRow = element("div", "verification-banner-title-row");
  const dot = element("span", "verification-dot" + (isRejected ? " is-rejected" : ""));
  dot.setAttribute("aria-hidden", "true");
  const heading = element("h2", "", user.verificationStatus === "Pending verification"
    ? "ID verification pending review"
    : isRejected
      ? "ID verification needs resubmission"
      : "Verify your ID to get started");
  titleRow.append(dot, heading);
  body.append(titleRow, element("p", "supporting-text", actionText));

  const ctaText = user.verificationStatus === "Pending verification"
    ? "View status"
    : isRejected
      ? "Resubmit ID"
      : "Verify ID";
  banner.append(body, link(ctaText, "#/verify", "verification-cta"));
  return banner;
}

export function wireForm(form, fields, readValues, rules, submit, execute, { sequential = true } = {}) {
  const summary = errorLine();
  form.append(summary, submit);

  function showError(fieldName, message) {
    if (!form.isConnected) return;
    if (fieldName && fields[fieldName]) {
      const control = fields[fieldName];
      control.setAttribute("aria-invalid", "true");
      const errNode = document.getElementById(control.id + "-error");
      if (errNode) errNode.textContent = message;
      (control.querySelector("input, select, textarea") ?? control).focus();
    } else {
      summary.textContent = message;
    }
  }

  function update(event) {
    if (event) {
      const control = Object.values(fields).find(f => f instanceof Node && (f === event.target || f.contains(event.target)));
      if (control) {
        control.removeAttribute("aria-invalid");
        const errNode = document.getElementById(control.id + "-error");
        if (errNode) errNode.textContent = "";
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
export const formatMoney = amount => php.format(amount);
export const formatRate = rate => php.format(rate) + " / hr";
export const formatDuration = hours => {
  const num = Number(hours) || 0;
  return num === 1 ? "1 hr" : `${num} hrs`;
};
export const userName = (state, id) => userById(state, id)?.name ?? "Deleted account";

export function toPHDateAndTime(iso) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return { date: "", time: "" };
  const ph = new Date(ms + 8 * 3600_000);
  return {
    date: ph.toISOString().slice(0, 10),
    time: ph.toISOString().slice(11, 16),
  };
}

export function contactLinks(phone, conversationId = null) {
  const wrap = element("div", "inline-contact-links");
  if (phone) {
    const clean = phone.replace(/[^\d+]/g, "");
    const call = link(`Call ${phone}`, `tel:${clean}`, "inline-action-pill");
    const sms = link("SMS", `sms:${clean}`, "inline-action-pill");
    wrap.append(call, sms);
  }
  if (conversationId) {
    wrap.append(link("In-app chat", `#/chat/${conversationId}`, "inline-action-pill"));
  }
  return wrap;
}

export function addressWithMapLink(address) {
  const wrap = element("div", "inline-address-wrap");
  wrap.append(element("span", "", address));
  if (address) {
    const mapLink = link("Open in Maps ↗", `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`, "inline-action-pill");
    mapLink.target = "_blank";
    mapLink.rel = "noopener noreferrer";
    wrap.append(mapLink);
  }
  return wrap;
}

export function formatTime12h(hhmm) {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || "";
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 || 12;
  return `${hour12}:${mStr} ${suffix}`;
}

export function formatCompactRate(rate) {
  if (rate === null || rate === undefined || !Number.isFinite(Number(rate))) return "";
  const num = Number(rate);
  const formatted = Number.isInteger(num)
    ? "₱" + num.toLocaleString("en-PH")
    : php.format(num);
  return `${formatted}/hr`;
}

function formatCompactTime(hhmm) {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || "";
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 || 12;
  return mStr === "00" ? `${hour12} ${suffix}` : `${hour12}:${mStr} ${suffix}`;
}

export function formatCompactAvailability(availability) {
  const days = availability?.days ?? [];
  if (!days.length) return "";
  const order = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const idx = days.map(d => order.indexOf(d)).filter(i => i >= 0).sort((a, b) => a - b);
  let dayText = days.join(", ");
  if (idx.length === 7) {
    dayText = "Daily";
  } else if (idx.length >= 3 && idx.every((v, i) => i === 0 || v === idx[i - 1] + 1)) {
    dayText = `${order[idx[0]]}–${order[idx[idx.length - 1]]}`;
  }
  const hours = availability.startTime && availability.endTime
    ? `${formatCompactTime(availability.startTime)}–${formatCompactTime(availability.endTime)}`
    : "";
  return [dayText, hours].filter(Boolean).join(" · ");
}

export function formatAvailability(availability) {
  if (!availability?.days?.length) return "Not set";
  const days = availability.days.join(", ");
  const hours = availability.startTime && availability.endTime
    ? `${formatTime12h(availability.startTime)} – ${formatTime12h(availability.endTime)}`
    : "";
  const parts = [days, hours].filter(Boolean).join(" · ");
  return availability.note ? `${parts} (${availability.note})` : parts;
}

export function formatExperience(years) {
  if (years === null || years === undefined || !Number.isFinite(years)) return "Not specified";
  if (years === 0) return "Less than 1 year";
  return years === 1 ? "1 year" : `${years} years`;
}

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
    const dd = element("dd");
    if (content instanceof Node) dd.append(content);
    else dd.textContent = String(content ?? "");
    item.append(element("dt", "", label), dd);
    list.append(item);
  }
  return list;
}

export function choiceGroup(form, name, title, items, { radio = false, selected, id = name } = {}) {
  const selectedSet = new Set(Array.isArray(selected) ? selected : (selected !== undefined ? [selected] : []));
  const group = element("fieldset", "skills");
  group.id = id;
  group.setAttribute("aria-describedby", id + "-error");
  group.append(element("legend", "field-label", title));
  const choices = element("div", "skill-choices");
  for (const value of items) {
    const label = element("label", "skill-option");
    const input = element("input");
    input.type = radio ? "radio" : "checkbox";
    input.name = name;
    input.value = value;
    input.checked = selectedSet.has(value);
    label.append(input, document.createTextNode(title === "Your rating" ? value + (value === 1 ? " star" : " stars") : value));
    choices.append(label);
  }
  group.append(choices, errorLine(id + "-error"));
  form.append(group);
  return group;
}

export function locationFields(container, initial = {}, { prefix = "", required = true, includeProvince = true } = {}) {
  const idOf = name => (prefix ? `${prefix}-${name}` : name);
  if (includeProvince) {
    const fixedProvince = field(container, idOf("province"), "Province", {
      id: idOf("province"), value: province, readOnly: true,
    });
    fixedProvince.tabIndex = -1;
  }
  const municipality = field(container, idOf("municipality"), "Municipality / City", {
    id: idOf("municipality"), choices: municipalities, required,
  });
  const barangay = field(container, idOf("barangay"), "Barangay", {
    id: idOf("barangay"), choices: [], required,
  });
  const street = field(container, idOf("street"), "House no. / street", {
    id: idOf("street"), autocomplete: "address-line1", required,
  });

  function applyAddress(addr) {
    const mun = addr?.municipality && municipalities.includes(addr.municipality) ? addr.municipality : "";
    municipality.value = mun;
    const brgys = barangaysByMunicipality[mun] ?? [];
    setOptions(barangay, brgys, "Select barangay");
    barangay.value = addr?.barangay && brgys.includes(addr.barangay) ? addr.barangay : "";
    street.value = addr?.street ?? "";
  }

  municipality.addEventListener("change", () => {
    setOptions(barangay, barangaysByMunicipality[municipality.value] ?? [], "Select barangay");
    street.value = "";
  });
  barangay.addEventListener("change", () => { street.value = ""; });

  applyAddress(initial);
  return { municipality, barangay, street, applyAddress };
}

export function serviceFields(form, { savedAddresses = [], defaultRate = "" } = {}) {
  const description = field(form, "description", "Task description", { multiline: true, rows: 3, required: true });

  const defaultAddr = savedAddresses.find(item => item.isDefault) ?? savedAddresses[0] ?? null;
  let savedSelect = null;
  if (savedAddresses.length) {
    savedSelect = element("select");
    savedSelect.id = "savedAddress";
    savedSelect.name = "savedAddress";
    for (const addr of savedAddresses) {
      const label = `${addr.label}${addr.isDefault ? " (Default)" : ""} — ${formatAddress(addr)}`;
      savedSelect.append(new Option(label, addr.id));
    }
    savedSelect.append(new Option("Enter a different address", "__custom__"));
    savedSelect.value = defaultAddr ? defaultAddr.id : "__custom__";

    const group = element("div", "field");
    const lbl = element("label", "field-label", "Saved address");
    lbl.htmlFor = savedSelect.id;
    group.append(lbl, savedSelect);
    form.append(group);
  }

  const loc = locationFields(form, defaultAddr ?? {}, { includeProvince: false, required: true });

  const saveAddrWrap = element("div", "save-address-option");
  const saveAddrCheckLabel = element("label", "consent");
  const saveAddrCheck = element("input");
  saveAddrCheck.type = "checkbox";
  saveAddrCheck.id = "saveAddress";
  saveAddrCheck.name = "saveAddress";
  saveAddrCheckLabel.append(saveAddrCheck, document.createTextNode("Save this address to my account for future bookings"));
  const saveAddrLabel = field(saveAddrWrap, "saveAddressLabel", "Address label (e.g., Home, Office)", {
    placeholder: "Home",
  });
  saveAddrLabel.closest(".field").hidden = true;
  saveAddrWrap.prepend(saveAddrCheckLabel);
  form.append(saveAddrWrap);

  function syncSaveAddressVisibility() {
    const isCustom = !savedSelect || savedSelect.value === "__custom__";
    saveAddrWrap.hidden = !isCustom;
    if (!isCustom) {
      saveAddrCheck.checked = false;
      saveAddrLabel.closest(".field").hidden = true;
    }
  }

  saveAddrCheck.addEventListener("change", () => {
    saveAddrLabel.closest(".field").hidden = !saveAddrCheck.checked;
  });

  if (savedSelect) {
    savedSelect.addEventListener("change", () => {
      const chosen = savedAddresses.find(item => item.id === savedSelect.value);
      if (chosen) {
        loc.applyAddress(chosen);
      } else {
        loc.applyAddress({});
      }
      syncSaveAddressVisibility();
      form.dispatchEvent(new Event("input", { bubbles: true }));
    });
    for (const ctrl of [loc.municipality, loc.barangay, loc.street]) {
      ctrl.addEventListener("input", () => {
        if (savedSelect.value !== "__custom__") {
          const chosen = savedAddresses.find(item => item.id === savedSelect.value);
          if (!chosen || chosen.municipality !== loc.municipality.value || chosen.barangay !== loc.barangay.value || chosen.street !== loc.street.value) {
            savedSelect.value = "__custom__";
            syncSaveAddressVisibility();
          }
        }
      });
    }
  }
  syncSaveAddressVisibility();

  const dateTimeRow = element("div", "field-row");
  const date = field(dateTimeRow, "date", "Preferred date", { type: "date", required: true });
  const time = field(dateTimeRow, "time", "Preferred time", { type: "time", required: true });
  form.append(dateTimeRow);

  const pricingRow = element("div", "field-row");
  const duration = field(pricingRow, "duration", "Estimated duration", { choices: [], required: true });
  duration.replaceChildren(
    ...durationOptions.map(hrs => new Option(formatDuration(hrs), String(hrs))),
  );
  duration.value = "2";
  const rate = field(pricingRow, "rate", "Rate per hour (PHP)", {
    inputMode: "decimal", value: defaultRate ? String(defaultRate) : "", required: true,
  });
  form.append(pricingRow);

  const estimateBanner = element("div", "estimate-banner");
  const estimateLabel = element("span", "supporting-text", "Estimated total");
  const estimateAmount = element("strong", "estimate-amount", "—");
  estimateBanner.append(estimateLabel, estimateAmount);
  form.append(estimateBanner);

  function updateEstimate() {
    const r = Number(rate.value);
    const d = Number(duration.value);
    if (Number.isFinite(r) && r > 0 && Number.isFinite(d) && d > 0) {
      estimateAmount.textContent = `${formatMoney(r * d)} (${formatDuration(d)} × ${formatRate(r)})`;
    } else {
      estimateAmount.textContent = "Enter hourly rate to see total";
    }
  }
  rate.addEventListener("input", updateEstimate);
  duration.addEventListener("change", updateEstimate);
  updateEstimate();

  const payment = choiceGroup(form, "payment", "Payment method", paymentMethods, { radio: true, selected: "Cash" });

  return {
    description,
    municipality: loc.municipality,
    barangay: loc.barangay,
    street: loc.street,
    date,
    time,
    duration,
    rate,
    payment,
    _saveAddrCheck: saveAddrCheck,
    _saveAddrLabel: saveAddrLabel,
  };
}

export function readServiceFields(fields) {
  return {
    description: fields.description.value,
    municipality: fields.municipality.value,
    barangay: fields.barangay.value,
    street: fields.street.value,
    date: fields.date.value,
    time: fields.time.value,
    duration: fields.duration.value,
    rate: fields.rate.value,
    payment: fields.payment.querySelector("input:checked")?.value ?? "",
    saveAddress: Boolean(fields._saveAddrCheck?.checked),
    saveAddressLabel: fields._saveAddrLabel?.value ?? "",
  };
}
