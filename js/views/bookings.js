import { userById } from "../store.js";
import { t } from "../i18n.js";
import { avatar } from "./profile.js";
import { renderAvailabilityCalendar } from "./availability-calendar.js";
import { renderReviewCard } from "./directory.js";
import { categories, categoryLabel } from "../data/categories.js";
import { province } from "../data/locations.js";
import {
  availableTransitions, bookingStatus, canReview, createBooking, directoryWorkers, findConversation,
  isBookingOverdue, isVerified, markBookingPaid, ownsItem, paymentStatus, proposeCounterOffer,
  reportBookingProblem, rescheduleBooking, resolveBookingDispute, respondToCounterOffer,
  submitReview, transitionBooking, workerCategories,
} from "../domain.js";
import { previewImage, releasePreviews, withImages } from "../media.js";
import {
  actionsRow, addressWithMapLink, button, choiceGroup, contactLinks, detailList, element, field,
  formatDuration, formatMoney, formatRate, formatSchedule, link, openDialog, pageHeading,
  readServiceFields, serviceFields, toPHDateAndTime, userName, verificationNotice, wireForm,
} from "../ui.js";
import {
  bookingRules, bookingTimestamp, cancelDeclineReasons, disputeCategories, durationOptions,
  reviewRules, reviewTags,
} from "../validation.js";

const bookingsBack = { text: "Back to bookings", href: "#/bookings" };
const bookingPath = id => "#/booking/" + id;
const readChoice = group => group.querySelector("input:checked")?.value ?? "";

function flowForm(page) {
  const form = element("form", "card flow-card flow-form access-form");
  form.noValidate = true;
  page.append(form);
  return form;
}

export function renderBook({ workerId }, { state, user, query, navigate }) {
  const worker = directoryWorkers(state).find(item => item.id === workerId);
  if (!worker || worker.id === user.id) return null;
  const services = workerCategories(worker);
  const categoryId = query.get("category") ?? services[0]?.id;
  if (!services.some(category => category.id === categoryId)) return null;

  const page = pageHeading("Book " + worker.name, {
    text: "Back to worker profile",
    href: "#/worker/" + workerId + "?category=" + encodeURIComponent(categoryId),
  });

  if (!isVerified(user)) {
    page.append(verificationNotice(user, "ID verification is required before sending a booking request to " + worker.name + "."));
    return page;
  }

  const form = flowForm(page);
  form.append(element("h2", "", categoryLabel(categoryId)), element("p", "supporting-text", province + " · Philippine time"));
  const fields = serviceFields(form, {
    savedAddresses: user.savedAddresses ?? [],
    defaultRate: worker.hourlyRatePHP ?? "",
  });

  // Insert interactive availability calendar right above the form
  const calendarCard = element("section", "card flow-card");
  calendarCard.append(renderAvailabilityCalendar(state, worker, {
    onSelectSlot: (isoDate, timeStr) => {
      fields.date.value = isoDate;
      fields.time.value = timeStr;
      fields.date.dispatchEvent(new Event("input", { bubbles: true }));
      fields.time.dispatchEvent(new Event("input", { bubbles: true }));
      fields.date.scrollIntoView({ behavior: "smooth", block: "center" });
    },
  }));
  page.insertBefore(calendarCard, form);

  const readValues = () => readServiceFields(fields);

  // Keep one ID for this form so replaying its confirmation cannot create another booking.
  const requestId = crypto.randomUUID();
  wireForm(form, fields, readValues, bookingRules, button("Review booking", "action", "submit"), values => {
    const rate = Number(values.rate);
    const duration = Number(values.duration);
    openDialog({
      title: "Confirm booking",
      body: detailList([
        ["Worker", worker.name],
        ["Service", categoryLabel(categoryId)],
        ["Date & time", formatSchedule(new Date(bookingTimestamp(values.date, values.time)).toISOString())],
        ["Estimated duration", formatDuration(duration)],
        ["Service address", [values.street.trim(), values.barangay, values.municipality, province].join(", ")],
        ["Hourly rate", formatRate(rate)],
        ["Estimated total", formatMoney(rate * duration)],
        ["Payment", values.payment],
      ]),
      cancelText: "Back",
      confirmText: "Confirm booking",
      onConfirm: () => {
        const id = createBooking(user.id, workerId, categoryId, requestId, values);
        return () => navigate(bookingPath(id));
      },
    });
  }, { sequential: false });
  return page;
}

function otherParty(state, booking, user) {
  return userName(state, user.role === "client" ? booking.workerId : booking.clientId);
}

const terminalStatuses = new Set([bookingStatus.declined, bookingStatus.cancelled, bookingStatus.expired]);
const activeGroupStatuses = new Set([
  bookingStatus.confirmed,
  bookingStatus.onTheWay,
  bookingStatus.arrived,
  bookingStatus.active,
  bookingStatus.awaitingConfirmation,
]);
const closedGroupStatuses = new Set([
  bookingStatus.cancelled,
  bookingStatus.declined,
  bookingStatus.expired,
  bookingStatus.disputed,
]);

function statusPill(status) {
  let cls = "status-pill";
  if (terminalStatuses.has(status)) cls += " status-terminal";
  else if (status === bookingStatus.disputed) cls += " status-danger";
  else if (status === bookingStatus.completed) cls += " status-success";
  return element("span", cls, status);
}

function paymentPill(status) {
  let cls = "payment-pill";
  if (status === paymentStatus.paid) cls += " is-paid";
  else if (status === paymentStatus.void) cls += " is-void";
  return element("span", cls, status);
}

const PAGE_SIZE = 6;

export function renderBookings(_params, { state, user, routeState, saveRouteState }) {
  const page = pageHeading(t("bookings.title"));
  const mine = state.bookings.filter(booking => ownsItem(booking, user));

  const filters = {
    tab: routeState?.tab ?? "all",
    search: routeState?.search ?? "",
    category: routeState?.category ?? "",
    payment: routeState?.payment ?? "",
    sort: routeState?.sort ?? "soonest",
    page: routeState?.page ?? 1,
    filtersOpen: routeState?.filtersOpen ?? false,
  };

  const tabSpecs = [
    { id: "all", label: "All", match: () => true },
    { id: "pending", label: "Pending", match: b => b.status === bookingStatus.pending },
    { id: "active", label: "Active", match: b => activeGroupStatuses.has(b.status) },
    { id: "completed", label: "Completed", match: b => b.status === bookingStatus.completed },
    { id: "closed", label: "Closed", match: b => closedGroupStatuses.has(b.status) },
  ];

  // Tabs row
  const tabBar = element("div", "catalog-tabs bookings-tabs");
  tabBar.setAttribute("role", "tablist");
  tabBar.setAttribute("aria-label", "Filter bookings by status");
  const tabButtons = new Map();

  // Compact search + collapsible filter button
  const toolbar = element("section", "directory-toolbar");
  const searchRow = element("div", "directory-search-row");
  const searchInput = element("input", "directory-search");
  searchInput.type = "search";
  searchInput.value = filters.search;
  searchInput.placeholder = "Search by name, service, or address";
  searchInput.setAttribute("aria-label", "Search bookings");

  const filterBtn = button(t("dir.filters"), "secondary-action filter-toggle-btn");
  filterBtn.setAttribute("aria-expanded", String(filters.filtersOpen));
  filterBtn.setAttribute("aria-controls", "bookings-filter-drawer");
  searchRow.append(searchInput, filterBtn);

  const metaRow = element("div", "directory-meta-row");
  const countLine = element("p", "supporting-text directory-count");
  countLine.setAttribute("aria-live", "polite");
  metaRow.append(countLine);

  const drawer = element("div", "card flow-card directory-filter-drawer");
  drawer.id = "bookings-filter-drawer";
  drawer.hidden = !filters.filtersOpen;

  const drawerHead = element("div", "filter-drawer-header");
  drawerHead.append(element("h2", "", "Filter & sort bookings"));
  const doneBtn = button("Done", "action");
  drawerHead.append(doneBtn);

  const filterGrid = element("div", "directory-filter-grid bookings-filter-grid");

  function makeSelect(id, label, options, currentVal) {
    const wrap = element("div", "filter-field");
    const lbl = element("label", "filter-label", label);
    lbl.htmlFor = id;
    const sel = element("select", "filter-select");
    sel.id = id;
    for (const [val, text] of options) sel.append(new Option(text, val));
    sel.value = currentVal;
    wrap.append(lbl, sel);
    return { wrap, sel };
  }

  const catCtrl = makeSelect(
    "bk-filter-cat",
    "Service category",
    [["", "All categories"], ...categories.map(c => [c.id, c.label])],
    filters.category,
  );
  const payCtrl = makeSelect(
    "bk-filter-pay",
    "Payment status",
    [["", "Any payment status"], ...Object.values(paymentStatus).map(v => [v, v])],
    filters.payment,
  );
  const sortCtrl = makeSelect(
    "bk-filter-sort",
    "Sort by",
    [
      ["soonest", "Schedule (soonest first)"],
      ["newest", "Recently created"],
      ["total-desc", "Highest total"],
      ["total-asc", "Lowest total"],
    ],
    filters.sort,
  );

  filterGrid.append(catCtrl.wrap, payCtrl.wrap, sortCtrl.wrap);
  const resetBtn = button("Reset filters", "secondary-action");
  const drawerFoot = element("div", "directory-toolbar-footer");
  drawerFoot.append(resetBtn);
  drawer.append(drawerHead, filterGrid, drawerFoot);
  toolbar.append(searchRow, metaRow, drawer);

  const list = element("ul", "records");
  const pagination = element("nav", "pagination-bar");
  pagination.setAttribute("aria-label", "Bookings pagination");

  page.append(tabBar, toolbar, list, pagination);

  function persist() {
    saveRouteState({ ...filters });
  }

  function syncDrawer() {
    drawer.hidden = !filters.filtersOpen;
    filterBtn.setAttribute("aria-expanded", String(filters.filtersOpen));
    filterBtn.classList.toggle("is-open", filters.filtersOpen);
    const active = [filters.category, filters.payment].filter(Boolean).length;
    filterBtn.textContent = active > 0 ? `Filters (${active})` : "Filters";
    resetBtn.hidden = !(filters.search.trim() || filters.category || filters.payment);
  }

  function render() {
    syncDrawer();

    // Update tab labels & active styles
    for (const spec of tabSpecs) {
      const btn = tabButtons.get(spec.id);
      const c = mine.filter(spec.match).length;
      btn.textContent = c > 0 ? `${spec.label} (${c})` : spec.label;
      const selected = filters.tab === spec.id;
      btn.classList.toggle("is-active", selected);
      btn.setAttribute("aria-selected", String(selected));
    }

    const activeSpec = tabSpecs.find(s => s.id === filters.tab) ?? tabSpecs[0];
    const q = filters.search.trim().toLowerCase();

    const filtered = mine.filter(b => {
      if (!activeSpec.match(b)) return false;
      if (filters.category && b.categoryId !== filters.category) return false;
      if (filters.payment && b.paymentStatus !== filters.payment) return false;
      if (q) {
        const hay = [
          otherParty(state, b, user),
          categoryLabel(b.categoryId),
          b.address,
          b.description,
          b.invoiceNumber,
        ].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (filters.sort === "newest") return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      if (filters.sort === "total-desc") return (b.estimatedTotalPHP ?? 0) - (a.estimatedTotalPHP ?? 0);
      if (filters.sort === "total-asc") return (a.estimatedTotalPHP ?? 0) - (b.estimatedTotalPHP ?? 0);
      return Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt);
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (filters.page > totalPages) filters.page = totalPages;
    if (filters.page < 1) filters.page = 1;

    const startIdx = (filters.page - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    countLine.textContent = filtered.length
      ? `Showing ${startIdx + 1}–${startIdx + pageItems.length} of ${filtered.length} ${filtered.length === 1 ? "booking" : "bookings"}`
      : "No matching bookings";

    list.replaceChildren();
    if (!pageItems.length) {
      const empty = element("li", "card empty-state supporting-text",
        mine.length ? "No bookings match this tab or filter." : "No bookings yet.");
      list.append(empty);
    }

    for (const booking of pageItems) {
      const row = element("li", "card flow-card booking-list-card");
      const identity = element("div", "person-row");
      const other = userById(state, user.role === "client" ? booking.workerId : booking.clientId);
      identity.append(
        avatar(other),
        link(categoryLabel(booking.categoryId) + " · " + otherParty(state, booking, user), bookingPath(booking.id)),
      );

      const pills = element("div", "worker-badges");
      pills.append(statusPill(booking.status), paymentPill(booking.paymentStatus));
      if (booking.counterOffer) {
        pills.append(element("span", "new-pill", "Counter-offer pending"));
      }
      if (booking.status === bookingStatus.awaitingConfirmation && user.role === "client") {
        pills.append(element("span", "new-pill", "Confirm completion"));
      }
      if (isBookingOverdue(booking)) {
        pills.append(element("span", "status-pill status-danger", "Overdue"));
      }

      const summaryLine = [
        formatSchedule(booking.scheduledAt),
        formatDuration(booking.durationHours),
        formatMoney(booking.estimatedTotalPHP),
      ].join(" · ");

      row.append(
        identity,
        pills,
        element("p", "supporting-text", summaryLine),
        link("View details", bookingPath(booking.id), "secondary-action"),
      );
      list.append(row);
    }

    // Pagination bar
    pagination.replaceChildren();
    pagination.hidden = totalPages <= 1;
    if (totalPages > 1) {
      const prev = button("‹ Previous", "secondary-action");
      prev.disabled = filters.page <= 1;
      prev.addEventListener("click", () => {
        filters.page -= 1;
        persist();
        render();
      });
      const info = element("span", "supporting-text pagination-info", `Page ${filters.page} of ${totalPages}`);
      const next = button("Next ›", "secondary-action");
      next.disabled = filters.page >= totalPages;
      next.addEventListener("click", () => {
        filters.page += 1;
        persist();
        render();
      });
      pagination.append(prev, info, next);
    }
  }

  for (const spec of tabSpecs) {
    const btn = button(spec.label, "catalog-tab");
    btn.setAttribute("role", "tab");
    btn.addEventListener("click", () => {
      filters.tab = spec.id;
      filters.page = 1;
      persist();
      render();
    });
    tabButtons.set(spec.id, btn);
    tabBar.append(btn);
  }

  filterBtn.addEventListener("click", () => {
    filters.filtersOpen = !filters.filtersOpen;
    persist();
    syncDrawer();
  });
  doneBtn.addEventListener("click", () => {
    filters.filtersOpen = false;
    persist();
    syncDrawer();
    filterBtn.focus();
  });
  searchInput.addEventListener("input", () => {
    filters.search = searchInput.value;
    filters.page = 1;
    persist();
    render();
  });
  for (const [sel, key] of [[catCtrl.sel, "category"], [payCtrl.sel, "payment"], [sortCtrl.sel, "sort"]]) {
    sel.addEventListener("change", () => {
      filters[key] = sel.value;
      filters.page = 1;
      persist();
      render();
    });
  }
  resetBtn.addEventListener("click", () => {
    filters.search = "";
    filters.category = "";
    filters.payment = "";
    filters.page = 1;
    searchInput.value = "";
    catCtrl.sel.value = "";
    payCtrl.sel.value = "";
    persist();
    render();
  });

  render();
  return page;
}

const resultText = {
  [bookingStatus.confirmed]: "Booking confirmed",
  [bookingStatus.onTheWay]: "Worker is on the way",
  [bookingStatus.arrived]: "Worker has arrived",
  [bookingStatus.active]: "Booking in progress",
  [bookingStatus.awaitingConfirmation]: "Awaiting completion confirmation",
  [bookingStatus.completed]: "Booking completed",
  [bookingStatus.disputed]: "Problem reported",
  [bookingStatus.cancelled]: "Booking cancelled",
  [bookingStatus.declined]: "Booking declined",
  [bookingStatus.expired]: "Booking expired",
};

const transitionLabels = {
  [bookingStatus.confirmed]: "Confirm booking",
  [bookingStatus.onTheWay]: "I'm on the way",
  [bookingStatus.arrived]: "Mark arrived",
  [bookingStatus.active]: "Start job",
  [bookingStatus.awaitingConfirmation]: "Mark work finished",
  [bookingStatus.completed]: "Confirm completion",
  [bookingStatus.cancelled]: "Cancel booking",
  [bookingStatus.declined]: "Decline request",
};

const primaryTransitions = new Set([
  bookingStatus.confirmed,
  bookingStatus.onTheWay,
  bookingStatus.arrived,
  bookingStatus.active,
  bookingStatus.awaitingConfirmation,
  bookingStatus.completed,
]);

const timelineSteps = [
  { key: bookingStatus.pending, label: "Requested" },
  { key: bookingStatus.confirmed, label: "Confirmed" },
  { key: bookingStatus.onTheWay, label: "On the way" },
  { key: bookingStatus.arrived, label: "Arrived" },
  { key: bookingStatus.active, label: "In progress" },
  { key: bookingStatus.completed, label: "Completed" },
];

function renderTimeline(status) {
  const indexMap = {
    [bookingStatus.pending]: 0,
    [bookingStatus.confirmed]: 1,
    [bookingStatus.onTheWay]: 2,
    [bookingStatus.arrived]: 3,
    [bookingStatus.active]: 4,
    [bookingStatus.awaitingConfirmation]: 4.5,
    [bookingStatus.completed]: 5,
  };
  if (!(status in indexMap)) return null;
  const current = indexMap[status];

  const list = element("ol", "booking-stepper");
  list.setAttribute("aria-label", "Booking progress");
  timelineSteps.forEach((step, idx) => {
    const li = element("li", "stepper-step");
    if (idx < current) li.classList.add("is-done");
    else if (idx === current || (current === 4.5 && idx === 5)) li.classList.add("is-current");
    li.append(
      element("span", "stepper-dot"),
      element("span", "stepper-label", current === 4.5 && idx === 5 ? "Confirm" : step.label),
    );
    list.append(li);
  });
  return list;
}

function openReasonDialog(title, confirmText, isDanger, warningText, onSubmit) {
  const body = element("div", "access-form");
  if (warningText) body.append(element("p", "supporting-text", warningText));
  const category = field(body, "reasonCategory", "Reason", { choices: cancelDeclineReasons, required: true });
  const note = field(body, "reasonNote", "Additional details (required if Other)", {
    multiline: true, rows: 3, placeholder: "Share a brief note for the other party...",
  });
  openDialog({
    title,
    body,
    cancelText: "Back",
    confirmText,
    danger: isDanger,
    onConfirm: () => onSubmit({ reasonCategory: category.value, reasonNote: note.value }),
  });
}

function openRescheduleDialog(booking, onSubmit) {
  const { date, time } = toPHDateAndTime(booking.scheduledAt);
  const body = element("div", "access-form");
  if (booking.status === bookingStatus.confirmed) {
    body.append(element("p", "supporting-text", "Changing the date, time, duration, or rate on a confirmed booking will ask the worker to re-confirm."));
  }
  const desc = field(body, "edit-description", "Task instructions", {
    id: "edit-description", multiline: true, rows: 2, value: booking.description, required: true,
  });
  const dtRow = element("div", "field-row");
  const dateInput = field(dtRow, "edit-date", "Date", { id: "edit-date", type: "date", value: date, required: true });
  const timeInput = field(dtRow, "edit-time", "Time (PH)", { id: "edit-time", type: "time", value: time, required: true });
  body.append(dtRow);

  const prRow = element("div", "field-row");
  const durInput = field(prRow, "edit-duration", "Duration", { id: "edit-duration", choices: [], required: true });
  durInput.replaceChildren(...durationOptions.map(h => new Option(formatDuration(h), String(h))));
  durInput.value = String(booking.durationHours ?? 2);
  const rateInput = field(prRow, "edit-rate", "Hourly rate (PHP)", {
    id: "edit-rate", inputMode: "decimal", value: String(booking.ratePHP), required: true,
  });
  body.append(prRow);

  const est = element("p", "supporting-text");
  const refreshEst = () => {
    const r = Number(rateInput.value);
    const d = Number(durInput.value);
    est.textContent = r > 0 && d > 0 ? `Estimated total: ${formatMoney(r * d)}` : "";
  };
  rateInput.addEventListener("input", refreshEst);
  durInput.addEventListener("change", refreshEst);
  refreshEst();
  body.append(est);

  openDialog({
    title: "Edit or reschedule booking",
    body,
    cancelText: "Cancel",
    confirmText: "Save changes",
    onConfirm: () => onSubmit({
      description: desc.value,
      date: dateInput.value,
      time: timeInput.value,
      duration: durInput.value,
      rate: rateInput.value,
    }),
  });
}

function openCounterOfferDialog(booking, onSubmit) {
  const { date, time } = toPHDateAndTime(booking.scheduledAt);
  const body = element("div", "access-form");
  body.append(element("p", "supporting-text", "Propose a different time, duration, or hourly rate. The other party can accept or decline."));
  const dtRow = element("div", "field-row");
  const dateInput = field(dtRow, "co-date", "Proposed date", { id: "co-date", type: "date", value: date, required: true });
  const timeInput = field(dtRow, "co-time", "Proposed time (PH)", { id: "co-time", type: "time", value: time, required: true });
  body.append(dtRow);

  const prRow = element("div", "field-row");
  const durInput = field(prRow, "co-duration", "Proposed duration", { id: "co-duration", choices: [], required: true });
  durInput.replaceChildren(...durationOptions.map(h => new Option(formatDuration(h), String(h))));
  durInput.value = String(booking.durationHours ?? 2);
  const rateInput = field(prRow, "co-rate", "Proposed hourly rate (PHP)", {
    id: "co-rate", inputMode: "decimal", value: String(booking.ratePHP), required: true,
  });
  body.append(prRow);

  const est = element("p", "supporting-text");
  const refreshEst = () => {
    const r = Number(rateInput.value);
    const d = Number(durInput.value);
    est.textContent = r > 0 && d > 0 ? `Proposed estimated total: ${formatMoney(r * d)}` : "";
  };
  rateInput.addEventListener("input", refreshEst);
  durInput.addEventListener("change", refreshEst);
  refreshEst();
  body.append(est);

  const noteInput = field(body, "co-note", "Note (optional)", {
    id: "co-note", multiline: true, rows: 2, placeholder: "e.g., I can arrive 30 minutes later, or this task needs 3 hours.",
  });

  openDialog({
    title: "Send counter-offer",
    body,
    cancelText: "Cancel",
    confirmText: "Send counter-offer",
    onConfirm: () => onSubmit({
      date: dateInput.value,
      time: timeInput.value,
      duration: durInput.value,
      rate: rateInput.value,
      note: noteInput.value,
    }),
  });
}

function openReceiptDialog(state, booking) {
  const clientName = userName(state, booking.clientId);
  const workerName = userName(state, booking.workerId);
  const isPaid = booking.paymentStatus === paymentStatus.paid;
  const docType = isPaid ? "PAYMENT RECEIPT" : "SERVICE INVOICE";

  const body = element("div", "invoice-doc");
  const head = element("div", "invoice-head");
  head.append(
    element("strong", "", `HELPERO · ${docType}`),
    element("span", "supporting-text", `${booking.invoiceNumber} · ${booking.paymentStatus}`),
  );
  body.append(head);

  body.append(detailList([
    ["Client", clientName],
    ["Worker", workerName],
    ["Service", categoryLabel(booking.categoryId)],
    ["Schedule (PH)", formatSchedule(booking.scheduledAt)],
    ["Address", booking.address],
    ["Rate & duration", `${formatRate(booking.ratePHP)} × ${formatDuration(booking.durationHours)}`],
    ["Total amount", formatMoney(booking.estimatedTotalPHP)],
    ["Payment method", booking.paymentMethod],
    ["Payment status", booking.paymentStatus],
    ...(booking.paymentReference ? [["Payment reference", booking.paymentReference]] : []),
    ...(booking.paidAt ? [["Paid on", formatSchedule(booking.paidAt)]] : []),
  ]));

  const textSummary = [
    `HELPERO ${docType}`,
    `Invoice #: ${booking.invoiceNumber}`,
    `Status: ${booking.status} | Payment: ${booking.paymentStatus}`,
    `Client: ${clientName}`,
    `Worker: ${workerName}`,
    `Service: ${categoryLabel(booking.categoryId)}`,
    `Scheduled (PH): ${formatSchedule(booking.scheduledAt)}`,
    `Address: ${booking.address}`,
    `Rate: ${formatRate(booking.ratePHP)} x ${formatDuration(booking.durationHours)}`,
    `Total: ${formatMoney(booking.estimatedTotalPHP)}`,
    `Payment method: ${booking.paymentMethod}${booking.paymentReference ? " (Ref: " + booking.paymentReference + ")" : ""}`,
    ...(booking.paidAt ? [`Paid at: ${formatSchedule(booking.paidAt)}`] : []),
  ].join("\n");

  const downloadBtn = button("Download receipt (.txt)", "secondary-action");
  downloadBtn.addEventListener("click", () => {
    const blob = new Blob([textSummary], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${booking.invoiceNumber.toLowerCase()}.txt`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const printBtn = button("Print / Save PDF", "secondary-action");
  printBtn.addEventListener("click", () => window.print());

  body.append(actionsRow(downloadBtn, printBtn));

  openDialog({
    title: isPaid ? "Service receipt" : "Service invoice",
    body,
    cancelText: "Close",
    confirmText: "Done",
    onConfirm: () => {},
  });
}

export function renderBookingDetail({ bookingId }, { state, user, navigate }) {
  const booking = state.bookings.find(item => item.id === bookingId && ownsItem(item, user));
  if (!booking) return null;
  const waiting = user.role === "client" ? "Booking request sent" : "Booking request received";
  const page = pageHeading(resultText[booking.status] ?? waiting, bookingsBack);

  const details = element("section", "card flow-card");
  const titleRow = element("div", "booking-detail-head");
  titleRow.append(element("h2", "", categoryLabel(booking.categoryId)), statusPill(booking.status), paymentPill(booking.paymentStatus));
  details.append(titleRow);

  const stepper = renderTimeline(booking.status);
  if (stepper) details.append(stepper);

  // Relevant status callouts
  if (booking.status === bookingStatus.pending && booking.expiresAt) {
    details.append(element("p", "supporting-text", `Request expires ${formatSchedule(booking.expiresAt)} if not confirmed.`));
  }
  if (isBookingOverdue(booking)) {
    details.append(element("div", "status-notice booking-alert",
      "This booking is past its scheduled end time. Mark the job finished, cancel with a reason, or report a problem."));
  }
  if (booking.status === bookingStatus.awaitingConfirmation) {
    const note = user.role === "client"
      ? "The worker marked this job as finished. Please confirm completion if everything looks good, or report a problem."
      : "You marked this job as finished. Waiting for the client to confirm completion (auto-confirms after 72 hours).";
    details.append(element("div", "status-notice", note));
  }
  if (booking.cancellationReason) {
    const r = booking.cancellationReason;
    details.append(element("div", "booking-reason-box",
      `Cancelled by ${r.byName} (${r.byRole}) · ${r.category}${r.note ? " — " + r.note : ""}`));
  }
  if (booking.declineReason) {
    const r = booking.declineReason;
    details.append(element("div", "booking-reason-box",
      `Declined by ${r.byName} · ${r.category}${r.note ? " — " + r.note : ""}`));
  }
  if (booking.expirationReason) {
    details.append(element("div", "booking-reason-box", `Expired · ${booking.expirationReason}`));
  }

  // Counter-offer card (if pending)
  if (booking.counterOffer) {
    const offer = booking.counterOffer;
    const isSender = offer.proposedById === user.id;
    const coCard = element("div", "counter-offer-card");
    coCard.append(element("strong", "", `Pending counter-offer from ${offer.proposedByName}`));
    coCard.append(detailList([
      ["Proposed schedule", formatSchedule(offer.scheduledAt)],
      ["Proposed duration", formatDuration(offer.durationHours)],
      ["Proposed rate", `${formatRate(offer.ratePHP)} (Est. total ${formatMoney(offer.estimatedTotalPHP)})`],
      ...(offer.note ? [["Note", offer.note]] : []),
    ]));
    const coActions = actionsRow();
    if (isSender) {
      const withdraw = button("Withdraw counter-offer", "secondary-action");
      withdraw.addEventListener("click", () => openDialog({
        title: "Withdraw counter-offer?",
        body: element("p", "supporting-text", "The booking will return to its original terms."),
        cancelText: "Keep offer",
        confirmText: "Withdraw",
        onConfirm: () => {
          respondToCounterOffer(user.id, booking.id, "withdraw");
          return () => navigate(bookingPath(booking.id));
        },
      }));
      coActions.append(withdraw);
    } else {
      const accept = button("Accept counter-offer", "action");
      accept.addEventListener("click", () => openDialog({
        title: "Accept counter-offer?",
        body: element("p", "supporting-text", "The booking will update to the proposed schedule and rate and be confirmed."),
        cancelText: "Back",
        confirmText: "Accept & confirm",
        onConfirm: () => {
          respondToCounterOffer(user.id, booking.id, "accept");
          return () => navigate(bookingPath(booking.id));
        },
      }));
      const decline = button("Decline offer", "secondary-action");
      decline.addEventListener("click", () => openDialog({
        title: "Decline counter-offer?",
        body: element("p", "supporting-text", "The original booking terms will remain."),
        cancelText: "Back",
        confirmText: "Decline offer",
        onConfirm: () => {
          respondToCounterOffer(user.id, booking.id, "decline");
          return () => navigate(bookingPath(booking.id));
        },
      }));
      coActions.append(accept, decline);
    }
    coCard.append(coActions);
    details.append(coCard);
  }

  // Dispute card (if open or resolved)
  if (booking.dispute) {
    const d = booking.dispute;
    const dCard = element("div", "booking-reason-box dispute-box");
    dCard.append(
      element("strong", "", d.status === "open" ? `Open dispute · ${d.category}` : `Resolved dispute · ${d.category}`),
      element("p", "", d.details),
      element("p", "supporting-text", `Reported by ${d.reportedByName} on ${formatSchedule(d.createdAt)}`),
    );
    if (d.status === "resolved") {
      dCard.append(element("p", "supporting-text", `Resolved by ${d.resolvedBy}: ${d.resolution}`));
    } else {
      const resolveBtn = button("Resolve dispute", "secondary-action");
      resolveBtn.addEventListener("click", () => {
        const body = element("div", "access-form");
        const outcome = field(body, "dispute-outcome", "Resolution outcome", { id: "dispute-outcome", choices: [], required: true });
        outcome.replaceChildren(
          new Option("Mark booking Completed", "completed"),
          new Option("Cancel booking (Void payment)", "cancelled"),
        );
        const note = field(body, "dispute-resolution", "Resolution summary", {
          id: "dispute-resolution", multiline: true, rows: 3, placeholder: "Describe what both parties agreed on...", required: true,
        });
        openDialog({
          title: "Resolve dispute",
          body,
          cancelText: "Back",
          confirmText: "Save resolution",
          onConfirm: () => {
            resolveBookingDispute(user.id, booking.id, { outcome: outcome.value, resolutionNote: note.value });
            return () => navigate(bookingPath(booking.id));
          },
        });
      });
      dCard.append(resolveBtn);
    }
    details.append(dCard);
  }

  // Party identity & actionable contact / map links
  const other = otherParty(state, booking, user);
  const otherUser = userById(state, user.role === "client" ? booking.workerId : booking.clientId);
  const conversation = findConversation(state, booking.clientId, booking.workerId, booking.categoryId);

  const identity = element("div", "person-row");
  identity.append(avatar(otherUser), element("strong", "", other));
  details.append(identity);

  details.append(detailList([
    ...(otherUser?.phone || conversation ? [["Contact", contactLinks(otherUser?.phone, conversation?.id)]] : []),
    ["Task instructions", booking.description],
    ["Date & time (PH)", formatSchedule(booking.scheduledAt)],
    ["Estimated duration", formatDuration(booking.durationHours)],
    ["Service address", addressWithMapLink(booking.address)],
    ["Rate & estimated total", `${formatRate(booking.ratePHP)} × ${formatDuration(booking.durationHours)} = ${formatMoney(booking.estimatedTotalPHP)}`],
    ["Payment", `${booking.paymentMethod} · ${booking.paymentStatus}${booking.paymentReference ? " (Ref: " + booking.paymentReference + ")" : ""}`],
    ["Invoice #", booking.invoiceNumber],
  ]));

  // Action controls
  const controls = actionsRow();
  for (const status of availableTransitions(booking, user)) {
    if ([bookingStatus.confirmed, bookingStatus.active].includes(status) && user.role === "worker" && !isVerified(user)) {
      controls.append(link("Verify ID to accept", "#/verify", "action"));
      continue;
    }
    const title = transitionLabels[status] ?? status;
    const isDanger = [bookingStatus.cancelled, bookingStatus.declined].includes(status);
    const btnClass = primaryTransitions.has(status) ? "action" : (isDanger ? "secondary-action danger-outline" : "secondary-action");
    const control = button(title, btnClass);

    control.addEventListener("click", () => {
      if (isDanger) {
        const warning = status === bookingStatus.cancelled &&
          [bookingStatus.arrived, bookingStatus.active].includes(booking.status)
          ? "Note: the worker has already arrived or started work. Please explain why you are cancelling."
          : "Let the other party know why you are " + (status === bookingStatus.declined ? "declining." : "cancelling.");
        openReasonDialog(title + "?", title, true, warning, reason => {
          transitionBooking(user.id, booking.id, status, reason);
          return () => navigate(bookingPath(booking.id));
        });
      } else {
        openDialog({
          title: title + "?",
          body: element("p", "supporting-text", status === bookingStatus.completed
            ? "Confirm that the job has been completed satisfactorily. You'll be able to leave a review and record payment."
            : "The other party will receive an instant booking status update."),
          cancelText: "Back",
          confirmText: title,
          onConfirm: () => {
            transitionBooking(user.id, booking.id, status);
            return () => navigate(bookingPath(booking.id));
          },
        });
      }
    });
    controls.append(control);
  }

  // Edit/Reschedule & Counter-offer on Pending / Confirmed
  if ([bookingStatus.pending, bookingStatus.confirmed].includes(booking.status)) {
    if (user.role === "client") {
      const editBtn = button("Edit / Reschedule", "secondary-action");
      editBtn.addEventListener("click", () => openRescheduleDialog(booking, values => {
        rescheduleBooking(user.id, booking.id, values);
        return () => navigate(bookingPath(booking.id));
      }));
      controls.append(editBtn);
    }
    const coBtn = button("Counter-offer", "secondary-action");
    coBtn.addEventListener("click", () => openCounterOfferDialog(booking, values => {
      proposeCounterOffer(user.id, booking.id, values);
      return () => navigate(bookingPath(booking.id));
    }));
    controls.append(coBtn);
  }

  // Payment settlement & Receipt / Invoice
  if ([bookingStatus.awaitingConfirmation, bookingStatus.completed].includes(booking.status) &&
    booking.paymentStatus !== paymentStatus.paid) {
    const payBtn = button("Mark as paid", "secondary-action");
    payBtn.addEventListener("click", () => {
      const body = element("div", "access-form");
      body.append(element("p", "supporting-text", `Record ${booking.paymentMethod} payment of ${formatMoney(booking.estimatedTotalPHP)}.`));
      const refInput = field(body, "pay-ref",
        booking.paymentMethod === "Cash" ? "Receipt note (optional)" : `${booking.paymentMethod} reference number`,
        { id: "pay-ref", placeholder: booking.paymentMethod === "Cash" ? "e.g., Paid in full after inspection" : "e.g., 1029384756", required: booking.paymentMethod !== "Cash" },
      );
      openDialog({
        title: "Record payment",
        body,
        cancelText: "Cancel",
        confirmText: "Mark as paid",
        onConfirm: () => {
          markBookingPaid(user.id, booking.id, refInput.value);
          return () => navigate(bookingPath(booking.id));
        },
      });
    });
    controls.append(payBtn);
  }

  if (!terminalStatuses.has(booking.status) && booking.status !== bookingStatus.pending) {
    const receiptBtn = button(booking.paymentStatus === paymentStatus.paid ? "View receipt" : "View invoice", "secondary-action");
    receiptBtn.addEventListener("click", () => openReceiptDialog(state, booking));
    controls.append(receiptBtn);
  }

  // Report a problem / Dispute
  if ([bookingStatus.active, bookingStatus.awaitingConfirmation, bookingStatus.completed].includes(booking.status)) {
    const disputeBtn = button("Report a problem", "secondary-action danger-outline");
    disputeBtn.addEventListener("click", () => {
      const body = element("div", "access-form");
      body.append(element("p", "supporting-text", "Opening a dispute pauses completion and notifies the other party so the issue can be resolved."));
      const cat = field(body, "dispute-cat", "Problem category", { id: "dispute-cat", choices: disputeCategories, required: true });
      const info = field(body, "dispute-details", "Describe what happened", {
        id: "dispute-details", multiline: true, rows: 3, placeholder: "Provide clear details so this can be resolved quickly...", required: true,
      });
      openDialog({
        title: "Report a problem",
        body,
        cancelText: "Cancel",
        confirmText: "Submit report",
        danger: true,
        onConfirm: () => {
          reportBookingProblem(user.id, booking.id, { category: cat.value, details: info.value });
          return () => navigate(bookingPath(booking.id));
        },
      });
    });
    controls.append(disputeBtn);
  }

  if (canReview(state, booking, user)) {
    controls.append(link("Rate and review", "#/review/" + booking.id, "action"));
  }

  const review = state.reviews.find(item => item.bookingId === booking.id);
  if (controls.childElementCount) details.append(controls);

  // Quiet collapsible activity history
  if (booking.history?.length) {
    const histDetails = element("details", "booking-history-details");
    histDetails.append(element("summary", "", `Activity timeline (${booking.history.length})`));
    const histList = element("ol", "booking-history-list");
    for (const entry of [...booking.history].reverse()) {
      const li = element("li", "");
      li.append(
        element("span", "", entry.label),
        element("span", "supporting-text", `${entry.byName} · ${formatSchedule(entry.at)}`),
      );
      histList.append(li);
    }
    histDetails.append(histList);
    details.append(histDetails);
  }

  page.append(details);
  if (review) {
    const reviewSection = element("section", "dashboard-section");
    reviewSection.append(element("h2", "", "Review"));
    const revList = element("ul", "records");
    revList.append(renderReviewCard(review, { state, user, navigate, returnHref: bookingPath(booking.id) }));
    reviewSection.append(revList);
    page.append(reviewSection);
  }
  return page;
}

export function renderReview({ bookingId }, { state, user, navigate }) {
  const booking = state.bookings.find(item => item.id === bookingId);
  if (!booking || !canReview(state, booking, user)) return null;
  const page = pageHeading("Rate and review", { text: "Back to booking", href: bookingPath(booking.id) });
  const form = flowForm(page);
  const identity = element("div", "person-row");
  identity.append(avatar(userById(state, booking.workerId)), element("h2", "", otherParty(state, booking, user)));
  form.append(identity, element("p", "supporting-text", categoryLabel(booking.categoryId)));
  const fields = {
    stars: choiceGroup(form, "stars", "Your rating", [1, 2, 3, 4, 5], { radio: true }),
    tags: choiceGroup(form, "tags", "What went well?", reviewTags),
    comment: field(form, "comment", "Review comment (optional)", { multiline: true, rows: 3 }),
    photos: field(form, "photos", "Photos (optional, up to four)", { type: "file", multiple: true, accept: "image/*" }),
  };
  const previews = element("div", "photo-grid");
  const removePhotos = button("Remove selected photos", "secondary-action");
  removePhotos.hidden = true;
  form.append(previews, removePhotos);
  removePhotos.addEventListener("click", () => {
    fields.photos.value = "";
    fields.photos.dispatchEvent(new Event("change", { bubbles: true }));
    fields.photos.focus();
  });
  fields.photos.addEventListener("change", () => {
    removePhotos.hidden = !fields.photos.files.length;
    releasePreviews(previews);
    previews.replaceChildren(...Array.from(fields.photos.files).slice(0, 4)
      .filter(file => file.type.startsWith("image/")).map((file, index) => previewImage(file, "Selected photo " + (index + 1))));
  });

  const readValues = () => ({
    stars: Number(readChoice(fields.stars)),
    tags: Array.from(fields.tags.querySelectorAll("input:checked"), input => input.value),
    comment: fields.comment.value, photos: Array.from(fields.photos.files),
  });
  const submit = button("Submit review", "action", "submit");
  wireForm(form, fields, readValues, reviewRules, submit, values => {
    openDialog({
      title: "Submit review?",
      body: element("p", "supporting-text", "Send your " + values.stars + "-star review for this completed booking."),
      cancelText: "Back",
      confirmText: "Submit review",
      onConfirm: async () => {
        await withImages(values.photos, refs => submitReview(user.id, booking.id, values, refs));
        return () => navigate(bookingPath(booking.id), true);
      },
    });
  }, { sequential: false });
  page.append(link("Skip for now", bookingPath(booking.id), "back-link"));
  return page;
}
