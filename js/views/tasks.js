import { categories, categoryLabel, categoryMatches } from "../data/categories.js";
import { t } from "../i18n.js";
import { municipalities, province } from "../data/locations.js";
import {
  activeTaskApplications, applyForTask, cancelTask, canViewTask, closeTask, editTask,
  hireApplicant, isVerified, openApplicantConversation, openClientConversation, openTasksForWorker,
  ownsItem, postTask, rejectApplicant, taskApplications, taskStatus, withdrawApplication,
  workerApplications, workerRatingLabel,
} from "../domain.js";
import { imageByRef, previewImage, releasePreviews, withImages } from "../media.js";
import {
  actionsRow, addressWithMapLink, button, detailList, element, errorLine, field, formatDuration,
  formatExperience, formatMoney, formatRate, formatSchedule, link, openDialog, pageHeading,
  readServiceFields, serviceFields, toPHDateAndTime, userName, verificationNotice, wireForm,
} from "../ui.js";
import {
  bookingTimestamp, cancelDeclineReasons, durationOptions, paymentMethods, taskRules,
} from "../validation.js";
import { avatar } from "./profile.js";

const homeLink = { text: "Back to home", href: "#/home" };

function taskPhotosGallery(refs) {
  const gallery = element("div", "photo-grid");
  const fallback = () => element("p", "supporting-text", "Task photo unavailable.");
  refs.forEach((ref, index) => {
    const image = imageByRef(ref, "Task photo " + (index + 1), fallback);
    gallery.append(image ?? fallback());
  });
  return gallery;
}

function taskStatusPill(status) {
  let cls = "status-pill";
  if (status === taskStatus.accepted) cls += " status-success";
  else if ([taskStatus.closed, taskStatus.cancelled].includes(status)) cls += " status-terminal";
  return element("span", cls, status);
}

function applicationStatusPill(status) {
  const labels = {
    pending: "Pending",
    hired: "Hired",
    rejected: "Declined",
    withdrawn: "Withdrawn",
    "not-selected": "Not selected",
  };
  let cls = "status-pill";
  if (status === "hired") cls += " status-success";
  else if (status === "rejected") cls += " status-danger";
  else if (["withdrawn", "not-selected"].includes(status)) cls += " status-terminal";
  return element("span", cls, labels[status] ?? status);
}

export function renderPostTask(_params, context, bindDraft) {
  const { user, query, navigate } = context;
  const page = pageHeading(t("tasks.postTitle"), homeLink);

  if (!isVerified(user)) {
    page.append(verificationNotice(user, "ID verification is required before posting a task for local workers."));
    return page;
  }

  const form = element("form", "card flow-card flow-form access-form");
  form.noValidate = true;
  form.append(element("p", "supporting-text", province + " · Philippine time"));

  const topRow = element("div", "field-row");
  const category = field(topRow, "category", "Service category", { choices: [], required: true });
  category.append(...categories.map(item => new Option(item.label, item.id)));
  const preselectedCategory = query?.get("category");
  if (preselectedCategory && categories.some(item => item.id === preselectedCategory)) {
    category.value = preselectedCategory;
  }

  const workersNeeded = field(topRow, "workersNeeded", "Workers needed", { choices: [], required: true });
  workersNeeded.replaceChildren(
    ...Array.from({ length: 10 }, (_, idx) => {
      const n = idx + 1;
      return new Option(n === 1 ? "1 worker" : `${n} workers`, String(n));
    }),
  );
  workersNeeded.value = "1";
  form.append(topRow);

  const service = serviceFields(form, { savedAddresses: user.savedAddresses ?? [] });
  bindDraft?.(form, category, service.description, context);

  const photos = field(form, "photos", "Task photos (optional, up to 4)", {
    type: "file", multiple: true, accept: "image/*",
  });
  const previews = element("div", "photo-grid");
  const removePhotos = button("Remove selected photos", "secondary-action");
  removePhotos.hidden = true;
  form.append(previews, removePhotos);

  removePhotos.addEventListener("click", () => {
    photos.value = "";
    photos.dispatchEvent(new Event("change", { bubbles: true }));
    photos.focus();
  });
  photos.addEventListener("change", () => {
    removePhotos.hidden = !photos.files.length;
    releasePreviews(previews);
    previews.replaceChildren(
      ...Array.from(photos.files)
        .slice(0, 4)
        .filter(file => file.type.startsWith("image/"))
        .map((file, idx) => previewImage(file, "Selected task photo " + (idx + 1))),
    );
  });

  const fields = { category, workersNeeded, ...service, photos };
  const readValues = () => ({
    category: category.value,
    workersNeeded: workersNeeded.value,
    ...readServiceFields(service),
    photos: Array.from(photos.files),
  });
  const taskId = crypto.randomUUID();

  wireForm(form, fields, readValues, taskRules, button("Review task", "action", "submit"), values => {
    const rate = Number(values.rate);
    const duration = Number(values.duration);
    const headcount = Number(values.workersNeeded);
    const perWorkerTotal = rate * duration;
    openDialog({
      title: "Post this task?",
      body: detailList([
        ["Service", categoryLabel(values.category)],
        ["Workers needed", headcount === 1 ? "1 worker" : `${headcount} workers`],
        ["Date & time", formatSchedule(new Date(bookingTimestamp(values.date, values.time)).toISOString())],
        ["Estimated duration", formatDuration(duration)],
        ["Service address", [values.street.trim(), values.barangay, values.municipality, province].join(", ")],
        ["Hourly rate", formatRate(rate)],
        ["Estimated total", headcount > 1
          ? `${formatMoney(perWorkerTotal)} per worker (${formatMoney(perWorkerTotal * headcount)} total)`
          : formatMoney(perWorkerTotal)],
        ["Payment", values.payment],
        ...(values.photos.length ? [["Photos", `${values.photos.length} attached`]] : []),
      ]),
      cancelText: "Back",
      confirmText: "Post task",
      onConfirm: async () => {
        if (values.photos.length) {
          await withImages(values.photos, refs => postTask(user.id, taskId, values, refs));
        } else {
          postTask(user.id, taskId, values, []);
        }
        return () => navigate("#/task/" + taskId);
      },
    });
  }, { sequential: false });
  page.append(form);
  return page;
}

function openEditTaskDialog(task, onSave) {
  const { date, time } = toPHDateAndTime(task.scheduledAt);
  const body = element("div", "access-form");

  const topRow = element("div", "field-row");
  const catInput = field(topRow, "edit-task-cat", "Service category", { id: "edit-task-cat", choices: [], required: true });
  catInput.replaceChildren(...categories.map(c => new Option(c.label, c.id)));
  catInput.value = task.categoryId;

  const minWorkers = Math.max(1, task.acceptedWorkerIds?.length ?? 0);
  const countInput = field(topRow, "edit-task-workers", "Workers needed", { id: "edit-task-workers", choices: [], required: true });
  countInput.replaceChildren(
    ...Array.from({ length: 10 - minWorkers + 1 }, (_, idx) => {
      const n = minWorkers + idx;
      return new Option(n === 1 ? "1 worker" : `${n} workers`, String(n));
    }),
  );
  countInput.value = String(task.workersNeeded ?? 1);
  body.append(topRow);

  const descInput = field(body, "edit-task-desc", "Task description", {
    id: "edit-task-desc", multiline: true, rows: 3, value: task.description, required: true,
  });

  const dtRow = element("div", "field-row");
  const dateInput = field(dtRow, "edit-task-date", "Date", { id: "edit-task-date", type: "date", value: date, required: true });
  const timeInput = field(dtRow, "edit-task-time", "Time (PH)", { id: "edit-task-time", type: "time", value: time, required: true });
  body.append(dtRow);

  const prRow = element("div", "field-row");
  const durInput = field(prRow, "edit-task-dur", "Duration", { id: "edit-task-dur", choices: [], required: true });
  durInput.replaceChildren(...durationOptions.map(h => new Option(formatDuration(h), String(h))));
  durInput.value = String(task.durationHours ?? 2);
  const rateInput = field(prRow, "edit-task-rate", "Hourly rate (PHP)", {
    id: "edit-task-rate", inputMode: "decimal", value: String(task.ratePHP), required: true,
  });
  body.append(prRow);

  const payInput = field(body, "edit-task-pay", "Payment method", { id: "edit-task-pay", choices: [], required: true });
  payInput.replaceChildren(...paymentMethods.map(m => new Option(m, m)));
  payInput.value = task.paymentMethod;

  const photosInput = field(body, "edit-task-photos", "Replace task photos (optional, up to 4)", {
    id: "edit-task-photos", type: "file", multiple: true, accept: "image/*",
  });
  let clearPhotos = false;
  if (task.photoRefs?.length) {
    const clearLabel = element("label", "consent");
    const clearCheck = element("input");
    clearCheck.type = "checkbox";
    clearCheck.addEventListener("change", () => { clearPhotos = clearCheck.checked; });
    clearLabel.append(clearCheck, document.createTextNode(`Remove existing ${task.photoRefs.length} ${task.photoRefs.length === 1 ? "photo" : "photos"}`));
    body.append(clearLabel);
  }

  openDialog({
    title: "Edit posted task",
    body,
    cancelText: "Cancel",
    confirmText: "Save changes",
    onConfirm: async () => {
      const files = Array.from(photosInput.files);
      const values = {
        category: catInput.value,
        workersNeeded: countInput.value,
        description: descInput.value,
        date: dateInput.value,
        time: timeInput.value,
        duration: durInput.value,
        rate: rateInput.value,
        payment: payInput.value,
        photos: files,
      };
      if (files.length) {
        return await withImages(files, refs => onSave(values, refs));
      }
      return await onSave(values, clearPhotos ? [] : undefined);
    },
  });
}

function openApplyDialog(task, worker, onSubmit) {
  const body = element("div", "access-form");
  const hint = worker.hourlyRatePHP != null
    ? `Task posted at ${formatRate(task.ratePHP)} · Your profile rate is ${formatRate(worker.hourlyRatePHP)}.`
    : `Task posted at ${formatRate(task.ratePHP)}.`;
  body.append(element("p", "supporting-text", hint));

  const rateInput = field(body, "apply-rate", "Proposed hourly rate (PHP)", {
    id: "apply-rate", inputMode: "decimal", value: String(task.ratePHP), required: true,
  });
  const est = element("p", "supporting-text");
  const refreshEst = () => {
    const r = Number(rateInput.value);
    est.textContent = r > 0 ? `Estimated total (${formatDuration(task.durationHours)}): ${formatMoney(r * task.durationHours)}` : "";
  };
  rateInput.addEventListener("input", refreshEst);
  refreshEst();
  body.append(est);

  const noteInput = field(body, "apply-note", "Note to client (optional)", {
    id: "apply-note",
    multiline: true,
    rows: 3,
    placeholder: "Mention your relevant experience, tools you bring, or schedule notes...",
  });

  openDialog({
    title: "Apply for this task",
    body,
    cancelText: "Back",
    confirmText: "Submit application",
    onConfirm: () => onSubmit({ proposedRate: rateInput.value, note: noteInput.value }),
  });
}

function renderApplicants(task, context, applications) {
  const { state, user, navigate } = context;
  const visibleApps = [...applications].sort((a, b) => {
    const order = { hired: 0, pending: 1, rejected: 2, "not-selected": 3, withdrawn: 4 };
    const diff = (order[a.status] ?? 5) - (order[b.status] ?? 5);
    return diff !== 0 ? diff : Date.parse(b.appliedAt) - Date.parse(a.appliedAt);
  });

  const activeCount = activeTaskApplications(state, task.id).length;
  const section = element("section", "dashboard-section");
  section.append(element("h2", "", `Applicants (${activeCount})`));
  const list = element("ul", "records");
  if (!visibleApps.length) {
    list.append(element("li", "card empty-state supporting-text", "No workers have applied yet."));
  }

  const remainingSpots = Math.max(0, task.workersNeeded - (task.acceptedWorkerIds?.length ?? 0));

  for (const application of visibleApps) {
    const worker = state.users.find(item => item.id === application.workerId);
    if (!worker) continue;
    const card = element("li", "card flow-card");
    const profileHref = "#/worker/" + encodeURIComponent(worker.id) + "?category=" + encodeURIComponent(task.categoryId);

    const identity = element("div", "person-row");
    const text = element("div");
    const nameHeading = element("h3", "");
    nameHeading.append(link(worker.name, profileHref));

    const meta = [workerRatingLabel(state, worker.id), worker.verificationStatus];
    if (worker.yearsExperience != null) meta.push(formatExperience(worker.yearsExperience));
    text.append(nameHeading, element("p", "supporting-text", meta.join(" · ")));
    identity.append(avatar(worker), text);

    const badges = element("div", "worker-badges");
    badges.append(applicationStatusPill(application.status));
    const proposedRate = application.proposedRatePHP ?? task.ratePHP;
    const rateDiffers = proposedRate !== task.ratePHP;
    badges.append(element(
      "span",
      rateDiffers ? "new-pill" : "distance-pill",
      `${rateDiffers ? "Proposed " : ""}${formatRate(proposedRate)} · Est. ${formatMoney(proposedRate * task.durationHours)}`,
    ));

    card.append(identity, badges);
    if (application.note) {
      card.append(element("p", "record-text", `“${application.note}”`));
    }
    if (application.status === "rejected" && application.rejectionReason) {
      card.append(element("p", "supporting-text", "Decline note: " + application.rejectionReason));
    }
    card.append(element("p", "supporting-text", "Applied " + formatSchedule(application.appliedAt)));

    const error = errorLine();
    const rowActions = actionsRow(link("View profile", profileHref, "secondary-action"));

    if (isVerified(user)) {
      const msgBtn = button("Message", "secondary-action");
      msgBtn.addEventListener("click", () => {
        try {
          const convId = openApplicantConversation(user.id, task.id, worker.id);
          navigate("#/chat/" + convId);
        } catch (issue) {
          error.textContent = issue.message;
        }
      });
      rowActions.append(msgBtn);
    }

    if (application.status === "hired") {
      const booking = state.bookings.find(b => b.taskId === task.id && b.workerId === worker.id && ownsItem(b, user));
      if (booking) rowActions.append(link("View booking", "#/booking/" + booking.id, "action"));
    } else if (application.status === "pending" && task.status === taskStatus.open && remainingSpots > 0) {
      if (!isVerified(user)) {
        rowActions.append(link("Verify ID to hire", "#/verify", "action"));
      } else {
        const hire = button("Hire", "action");
        hire.setAttribute("aria-label", "Hire " + worker.name);
        hire.addEventListener("click", () => openDialog({
          title: "Hire " + worker.name + "?",
          body: detailList([
            ["Worker", worker.name],
            ["Agreed rate", `${formatRate(proposedRate)} × ${formatDuration(task.durationHours)} = ${formatMoney(proposedRate * task.durationHours)}`],
            ["Spots", `${(task.acceptedWorkerIds?.length ?? 0) + 1} of ${task.workersNeeded} after hiring`],
          ]),
          cancelText: "Back",
          confirmText: "Confirm hire",
          onConfirm: () => {
            hireApplicant(user.id, task.id, worker.id);
            return () => navigate("#/task/" + task.id);
          },
        }));

        const reject = button("Reject", "secondary-action danger-outline");
        reject.setAttribute("aria-label", "Reject " + worker.name);
        reject.addEventListener("click", () => {
          const body = element("div", "access-form");
          body.append(element("p", "supporting-text", `Decline ${worker.name}'s application. You can include a brief polite note.`));
          const reasonInput = field(body, "reject-reason", "Reason (optional)", {
            id: "reject-reason", placeholder: "e.g., Rate is above budget, or went with another helper.",
          });
          openDialog({
            title: "Reject " + worker.name + "?",
            body,
            cancelText: "Back",
            confirmText: "Reject applicant",
            danger: true,
            onConfirm: () => {
              rejectApplicant(user.id, task.id, worker.id, reasonInput.value);
              return () => navigate("#/task/" + task.id);
            },
          });
        });
        rowActions.append(hire, reject);
      }
    }

    card.append(rowActions, error);
    list.append(card);
  }
  section.append(list);
  return section;
}

function workerAction(task, { state, user, navigate }, myApplication) {
  function makeMessageClientButton(errorNode) {
    if (!isVerified(user)) return null;
    const msgClient = button("Message client", "secondary-action");
    msgClient.addEventListener("click", () => {
      try {
        const convId = openClientConversation(user.id, task.id);
        navigate("#/chat/" + convId);
      } catch (issue) {
        errorNode.textContent = issue.message;
      }
    });
    return msgClient;
  }

  const actionError = errorLine();
  if (task.acceptedWorkerIds?.includes(user.id)) {
    const box = element("div", "status-notice");
    box.append(element("strong", "", "You were hired for this task."));
    const booking = state.bookings.find(b => b.taskId === task.id && b.workerId === user.id);
    const row = actionsRow();
    if (booking) row.append(link("View booking", "#/booking/" + booking.id, "action"));
    const msgBtn = makeMessageClientButton(actionError);
    if (msgBtn) row.append(msgBtn);
    box.append(row, actionError);
    return box;
  }

  if (myApplication?.status === "pending") {
    const box = element("div", "counter-offer-card");
    const rate = myApplication.proposedRatePHP ?? task.ratePHP;
    box.append(
      element("strong", "", "Application submitted (Pending review)"),
      element("p", "supporting-text", `Proposed: ${formatRate(rate)} × ${formatDuration(task.durationHours)} = ${formatMoney(rate * task.durationHours)}`),
      ...(myApplication.note ? [element("p", "record-text", `Your note: “${myApplication.note}”`)] : []),
    );
    const withdrawBtn = button("Withdraw application", "secondary-action danger-outline");
    withdrawBtn.addEventListener("click", () => openDialog({
      title: "Withdraw your application?",
      body: element("p", "supporting-text", "The client will be notified. You can apply again later if the task is still open."),
      cancelText: "Keep application",
      confirmText: "Withdraw",
      danger: true,
      onConfirm: () => {
        withdrawApplication(user.id, task.id);
        return () => navigate("#/task/" + task.id);
      },
    }));
    const row = actionsRow(withdrawBtn);
    const msgBtn = makeMessageClientButton(actionError);
    if (msgBtn) row.prepend(msgBtn);
    box.append(row, actionError);
    return box;
  }

  if (myApplication?.status === "rejected") {
    return element("div", "booking-reason-box",
      `Your application was declined by the client.${myApplication.rejectionReason ? " Note: " + myApplication.rejectionReason : ""}`);
  }

  if (task.status !== taskStatus.open) {
    return element("p", "supporting-text", `This task is ${task.status.toLowerCase()} and no longer accepting applications.`);
  }

  if (!isVerified(user)) {
    const gate = element("div", "inline-gate");
    gate.append(
      element("p", "supporting-text", "Verify your ID before applying or messaging the client."),
      link("Verify my ID", "#/verify", "action"),
    );
    return gate;
  }

  const wrap = element("div", "worker-task-cta-wrap");
  if (myApplication?.status === "withdrawn") {
    wrap.append(element("p", "supporting-text", "You previously withdrew your application."));
  }
  const apply = button(myApplication?.status === "withdrawn" ? "Apply again" : "Apply for this task", "action");
  apply.addEventListener("click", () => openApplyDialog(task, user, values => {
    applyForTask(user.id, task.id, values);
    return () => navigate("#/task/" + task.id);
  }));
  const row = actionsRow(apply);
  const msgBtn = makeMessageClientButton(actionError);
  if (msgBtn) row.append(msgBtn);
  wrap.append(row, actionError);
  return wrap;
}

export function renderTask({ taskId }, context) {
  const { state, user, navigate } = context;
  const task = state.tasks.find(item => item.id === taskId);
  if (!task || !canViewTask(state, task, user)) return null;
  const owner = user.role === "client";
  const applications = taskApplications(state, task.id);
  const myApplication = !owner ? applications.find(item => item.workerId === user.id) : null;

  const page = pageHeading(
    categoryLabel(task.categoryId) + " task",
    owner ? homeLink : { text: "Back to task board", href: "#/tasks" },
  );

  const details = element("section", "card flow-card");
  const headRow = element("div", "booking-detail-head");
  const hiredCount = task.acceptedWorkerIds?.length ?? 0;
  headRow.append(
    taskStatusPill(task.status),
    element("span", "distance-pill", `${hiredCount} / ${task.workersNeeded} hired`),
  );
  details.append(headRow);

  if (task.cancellationReason) {
    const r = task.cancellationReason;
    details.append(element("div", "booking-reason-box",
      `Cancelled by ${r.byName} · ${r.category}${r.note ? " — " + r.note : ""}`));
  }

  const rows = [
    ["Posted by", userName(state, task.clientId)],
    ["Task description", task.description],
    ["Date & time (PH)", formatSchedule(task.scheduledAt)],
    ["Estimated duration", formatDuration(task.durationHours)],
    ["Service address", addressWithMapLink(task.address)],
    ["Rate & estimated total", `${formatRate(task.ratePHP)} × ${formatDuration(task.durationHours)} = ${formatMoney(task.estimatedTotalPHP)}`],
    ["Workers needed", `${task.workersNeeded} (${hiredCount} hired)`],
    ["Payment method", task.paymentMethod],
  ];
  if (owner && hiredCount > 0) {
    const hiredWrap = element("div", "inline-contact-links");
    for (const wid of task.acceptedWorkerIds) {
      hiredWrap.append(link(userName(state, wid), "#/worker/" + encodeURIComponent(wid) + "?category=" + encodeURIComponent(task.categoryId), "inline-action-pill"));
    }
    rows.push(["Hired " + (hiredCount === 1 ? "worker" : "workers"), hiredWrap]);
  }
  details.append(detailList(rows));

  if (task.photoRefs?.length) {
    details.append(element("h3", "", "Task photos"), taskPhotosGallery(task.photoRefs));
  }

  if (owner && task.status === taskStatus.open) {
    const editBtn = button("Edit task", "secondary-action");
    editBtn.addEventListener("click", () => openEditTaskDialog(task, async (values, nextPhotoRefs) => {
      await editTask(user.id, task.id, values, nextPhotoRefs);
      return () => navigate("#/task/" + task.id);
    }));

    const closeBtn = button("Close applications", "secondary-action");
    closeBtn.addEventListener("click", () => openDialog({
      title: "Close this task?",
      body: element("p", "supporting-text", "No new workers will be able to apply. Existing hired bookings stay active."),
      cancelText: "Back",
      confirmText: "Close task",
      onConfirm: () => {
        closeTask(user.id, task.id);
        return () => navigate("#/task/" + task.id);
      },
    }));

    const cancelBtn = button("Cancel task", "secondary-action danger-outline");
    cancelBtn.addEventListener("click", () => {
      const body = element("div", "access-form");
      body.append(element("p", "supporting-text", "Cancelling notifies pending applicants that this task is no longer available."));
      const reasonCat = field(body, "task-cancel-cat", "Reason", { id: "task-cancel-cat", choices: cancelDeclineReasons, required: true });
      const reasonNote = field(body, "task-cancel-note", "Additional details (required if Other)", {
        id: "task-cancel-note", multiline: true, rows: 3, placeholder: "Brief explanation...",
      });
      openDialog({
        title: "Cancel this task?",
        body,
        cancelText: "Back",
        confirmText: "Cancel task",
        danger: true,
        onConfirm: () => {
          cancelTask(user.id, task.id, { reasonCategory: reasonCat.value, reasonNote: reasonNote.value });
          return () => navigate("#/task/" + task.id);
        },
      });
    });

    details.append(actionsRow(editBtn, closeBtn, cancelBtn));
  }

  if (!owner) {
    details.append(workerAction(task, context, myApplication));
  }

  page.append(details);
  if (owner) page.append(renderApplicants(task, context, applications));
  return page;
}

export function renderTaskBoard(_params, { state, user, routeState, saveRouteState, navigate }) {
  const page = pageHeading(t("tasks.boardTitle"), homeLink);

  const notice = verificationNotice(user, "You can browse open tasks now, and verify your ID before applying.");
  if (notice) page.append(notice);

  const filters = {
    tab: routeState?.tab ?? "open",
    search: routeState?.search ?? "",
    skillScope: routeState?.skillScope ?? "matching",
    category: routeState?.category ?? "",
    municipality: routeState?.municipality ?? "",
    minRate: routeState?.minRate ?? "",
    appStatus: routeState?.appStatus ?? "",
    sort: routeState?.sort ?? "soonest",
    filtersOpen: routeState?.filtersOpen ?? false,
  };

  const tabBar = element("div", "catalog-tabs");
  tabBar.setAttribute("role", "tablist");
  tabBar.setAttribute("aria-label", "Task board views");
  const openTabBtn = button("Open tasks", "catalog-tab");
  openTabBtn.setAttribute("role", "tab");
  const appsTabBtn = button("My applications", "catalog-tab");
  appsTabBtn.setAttribute("role", "tab");
  tabBar.append(openTabBtn, appsTabBtn);

  // Compact single-row search + collapsible Filters button
  const toolbar = element("section", "directory-toolbar");
  const searchRow = element("div", "directory-search-row");
  const searchInput = element("input", "directory-search");
  searchInput.type = "search";
  searchInput.value = filters.search;
  searchInput.placeholder = "Search tasks by description, service, town, or client";
  searchInput.setAttribute("aria-label", "Search tasks");

  const filterBtn = button(t("dir.filters"), "secondary-action filter-toggle-btn");
  filterBtn.setAttribute("aria-expanded", String(filters.filtersOpen));
  filterBtn.setAttribute("aria-controls", "tasks-filter-drawer");
  searchRow.append(searchInput, filterBtn);

  const metaRow = element("div", "directory-meta-row");
  const countLine = element("p", "supporting-text directory-count");
  countLine.setAttribute("aria-live", "polite");
  metaRow.append(countLine);

  const chipsBar = element("div", "active-filter-chips");
  chipsBar.hidden = true;

  const drawer = element("div", "card flow-card directory-filter-drawer");
  drawer.id = "tasks-filter-drawer";
  drawer.hidden = !filters.filtersOpen;

  const drawerHead = element("div", "filter-drawer-header");
  drawerHead.append(element("h2", "", "Filter & sort tasks"));
  const doneBtn = button("Done", "action");
  drawerHead.append(doneBtn);

  const filterGrid = element("div", "directory-filter-grid");

  function makeSelect(id, label, options, current) {
    const wrap = element("div", "filter-field");
    const lbl = element("label", "filter-label", label);
    lbl.htmlFor = id;
    const sel = element("select", "filter-select");
    sel.id = id;
    for (const [val, txt] of options) sel.append(new Option(txt, val));
    sel.value = current;
    wrap.append(lbl, sel);
    return { wrap, sel };
  }

  const scopeCtrl = makeSelect(
    "tb-scope",
    "Skills filter",
    [["matching", "Matching my skills"], ["all", "All open categories"]],
    filters.skillScope,
  );
  const catCtrl = makeSelect(
    "tb-cat",
    "Category",
    [["", "All categories"], ...categories.map(c => [c.id, c.label])],
    filters.category,
  );
  const munCtrl = makeSelect(
    "tb-mun",
    "Location / municipality",
    [["", "All municipalities"], ...municipalities.map(m => [m, m])],
    filters.municipality,
  );
  const rateCtrl = makeSelect(
    "tb-rate",
    "Min hourly rate",
    [["", "Any rate"], ["200", "₱200+ / hr"], ["300", "₱300+ / hr"], ["400", "₱400+ / hr"], ["500", "₱500+ / hr"]],
    filters.minRate,
  );
  const appStatusCtrl = makeSelect(
    "tb-app-status",
    "Application status",
    [["", "All statuses"], ["pending", "Pending"], ["hired", "Hired"], ["rejected", "Declined"], ["withdrawn", "Withdrawn"]],
    filters.appStatus,
  );
  const sortCtrl = makeSelect(
    "tb-sort",
    "Sort by",
    [
      ["soonest", "Soonest schedule"],
      ["newest", "Newest posted"],
      ["total-desc", "Highest estimated total"],
      ["rate-desc", "Highest hourly rate"],
    ],
    filters.sort,
  );

  filterGrid.append(scopeCtrl.wrap, catCtrl.wrap, munCtrl.wrap, rateCtrl.wrap, appStatusCtrl.wrap, sortCtrl.wrap);

  const resetBtn = button("Reset filters", "secondary-action");
  const drawerFoot = element("div", "directory-toolbar-footer");
  drawerFoot.append(resetBtn);
  drawer.append(drawerHead, filterGrid, drawerFoot);

  toolbar.append(searchRow, metaRow, chipsBar, drawer);

  const list = element("ul", "records");
  page.append(tabBar, toolbar, list);

  function persist() {
    saveRouteState({ ...filters });
  }

  function activeChips() {
    const chips = [];
    if (filters.tab === "open" && filters.skillScope === "all") {
      chips.push({ label: "All categories (incl. outside skills)", clear: () => { filters.skillScope = "matching"; scopeCtrl.sel.value = "matching"; } });
    }
    if (filters.category) {
      chips.push({ label: categoryLabel(filters.category), clear: () => { filters.category = ""; catCtrl.sel.value = ""; } });
    }
    if (filters.municipality) {
      chips.push({ label: filters.municipality, clear: () => { filters.municipality = ""; munCtrl.sel.value = ""; } });
    }
    if (filters.minRate) {
      chips.push({ label: `₱${filters.minRate}+ / hr`, clear: () => { filters.minRate = ""; rateCtrl.sel.value = ""; } });
    }
    if (filters.tab === "applications" && filters.appStatus) {
      chips.push({ label: `Status: ${filters.appStatus}`, clear: () => { filters.appStatus = ""; appStatusCtrl.sel.value = ""; } });
    }
    return chips;
  }

  function resetAll() {
    filters.search = "";
    filters.skillScope = "matching";
    filters.category = "";
    filters.municipality = "";
    filters.minRate = "";
    filters.appStatus = "";
    searchInput.value = "";
    scopeCtrl.sel.value = "matching";
    catCtrl.sel.value = "";
    munCtrl.sel.value = "";
    rateCtrl.sel.value = "";
    appStatusCtrl.sel.value = "";
    persist();
    render();
  }

  function syncDrawer() {
    scopeCtrl.wrap.hidden = filters.tab !== "open";
    appStatusCtrl.wrap.hidden = filters.tab !== "applications";
    drawer.hidden = !filters.filtersOpen;
    filterBtn.setAttribute("aria-expanded", String(filters.filtersOpen));
    filterBtn.classList.toggle("is-open", filters.filtersOpen);
    const chips = activeChips();
    filterBtn.textContent = chips.length ? `${t("dir.filters")} (${chips.length})` : t("dir.filters");
    resetBtn.hidden = !(filters.search.trim() || chips.length);

    chipsBar.replaceChildren();
    chipsBar.hidden = !chips.length;
    if (chips.length) {
      for (const chip of chips) {
        const pill = button(`${chip.label} ×`, "active-chip-btn");
        pill.addEventListener("click", () => {
          chip.clear();
          persist();
          render();
        });
        chipsBar.append(pill);
      }
      const clearAll = button("Clear all", "active-chip-clear");
      clearAll.addEventListener("click", resetAll);
      chipsBar.append(clearAll);
    }
  }

  function render() {
    syncDrawer();

    const allOpen = openTasksForWorker(state, user);
    const myApps = workerApplications(state, user.id);
    const myAppsByTaskId = new Map(myApps.map(a => [a.taskId, a]));

    openTabBtn.textContent = `Open tasks (${allOpen.length})`;
    appsTabBtn.textContent = `My applications (${myApps.length})`;
    openTabBtn.classList.toggle("is-active", filters.tab === "open");
    openTabBtn.setAttribute("aria-selected", String(filters.tab === "open"));
    appsTabBtn.classList.toggle("is-active", filters.tab === "applications");
    appsTabBtn.setAttribute("aria-selected", String(filters.tab === "applications"));

    const q = filters.search.trim().toLowerCase();
    const minRateNum = filters.minRate ? Number(filters.minRate) : null;

    list.replaceChildren();

    if (filters.tab === "open") {
      const matched = allOpen.filter(task => {
        if (filters.skillScope === "matching" && !categoryMatches(user, task.categoryId)) return false;
        if (filters.category && task.categoryId !== filters.category) return false;
        if (filters.municipality && !task.address.toLowerCase().includes(filters.municipality.toLowerCase())) return false;
        if (minRateNum !== null && task.ratePHP < minRateNum) return false;
        if (q) {
          const hay = [
            categoryLabel(task.categoryId),
            task.description,
            task.address,
            userName(state, task.clientId),
          ].join(" ").toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      matched.sort((a, b) => {
        if (filters.sort === "newest") return Date.parse(b.createdAt) - Date.parse(a.createdAt);
        if (filters.sort === "total-desc") return (b.estimatedTotalPHP ?? 0) - (a.estimatedTotalPHP ?? 0);
        if (filters.sort === "rate-desc") return (b.ratePHP ?? 0) - (a.ratePHP ?? 0);
        return Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt);
      });

      countLine.textContent = matched.length === 1 ? "1 open task" : `${matched.length} open tasks`;
      if (!matched.length) {
        const empty = element("li", "card flow-card empty-state");
        empty.append(
          element("p", "supporting-text", filters.skillScope === "matching"
            ? "No open tasks match your skills and current filters."
            : "No open tasks match your current filters."),
        );
        if (filters.skillScope === "matching" && allOpen.length > 0) {
          const showAllBtn = button("Show all open categories", "secondary-action");
          showAllBtn.addEventListener("click", () => {
            filters.skillScope = "all";
            scopeCtrl.sel.value = "all";
            persist();
            render();
          });
          empty.append(showAllBtn);
        }
        list.append(empty);
        return;
      }

      for (const task of matched) {
        const card = element("li", "card flow-card");
        const myApp = myAppsByTaskId.get(task.id);
        const spotsLeft = Math.max(0, task.workersNeeded - (task.acceptedWorkerIds?.length ?? 0));

        const heading = element("h3", "");
        heading.append(link(categoryLabel(task.categoryId), "#/task/" + task.id));

        const badges = element("div", "worker-badges");
        badges.append(element("span", "distance-pill", spotsLeft === 1 ? "1 spot left" : `${spotsLeft} spots left`));
        if (categoryMatches(user, task.categoryId)) {
          badges.append(element("span", "coverage-pill", "Matches your skills"));
        }
        if (task.photoRefs?.length) {
          badges.append(element("span", "payment-pill", `${task.photoRefs.length} ${task.photoRefs.length === 1 ? "photo" : "photos"}`));
        }
        if (myApp) {
          badges.append(applicationStatusPill(myApp.status));
        }

        const meta = [
          formatSchedule(task.scheduledAt),
          formatDuration(task.durationHours),
          `${formatRate(task.ratePHP)} (${formatMoney(task.estimatedTotalPHP)})`,
        ].join(" · ");

        card.append(
          heading,
          badges,
          element("p", "record-text", task.description),
          element("p", "supporting-text", meta),
          element("p", "supporting-text", `${task.address} · Posted by ${userName(state, task.clientId)}`),
          link("View task & apply", "#/task/" + task.id, "secondary-action"),
        );
        list.append(card);
      }
      return;
    }

    // My Applications tab
    const filteredApps = myApps.filter(app => {
      const task = state.tasks.find(t => t.id === app.taskId);
      if (!task) return false;
      if (filters.appStatus && app.status !== filters.appStatus) return false;
      if (filters.category && task.categoryId !== filters.category) return false;
      if (filters.municipality && !task.address.toLowerCase().includes(filters.municipality.toLowerCase())) return false;
      if (minRateNum !== null && (app.proposedRatePHP ?? task.ratePHP) < minRateNum) return false;
      if (q) {
        const hay = [
          categoryLabel(task.categoryId),
          task.description,
          task.address,
          app.note,
          userName(state, task.clientId),
        ].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    countLine.textContent = filteredApps.length === 1 ? "1 application" : `${filteredApps.length} applications`;
    if (!filteredApps.length) {
      list.append(element("li", "card empty-state supporting-text",
        myApps.length ? "No applications match these filters." : "You haven't applied to any tasks yet."));
      return;
    }

    for (const app of filteredApps) {
      const task = state.tasks.find(t => t.id === app.taskId);
      if (!task) continue;
      const card = element("li", "card flow-card");
      const heading = element("h3", "");
      heading.append(link(categoryLabel(task.categoryId) + " · " + userName(state, task.clientId), "#/task/" + task.id));

      const rate = app.proposedRatePHP ?? task.ratePHP;
      const badges = element("div", "worker-badges");
      badges.append(
        applicationStatusPill(app.status),
        taskStatusPill(task.status),
        element("span", "distance-pill", `Proposed ${formatRate(rate)} (${formatMoney(rate * task.durationHours)})`),
      );

      card.append(
        heading,
        badges,
        element("p", "supporting-text", `${formatSchedule(task.scheduledAt)} · ${task.address}`),
        ...(app.note ? [element("p", "record-text", `Your note: “${app.note}”`)] : []),
        ...(app.status === "rejected" && app.rejectionReason ? [element("p", "supporting-text", "Decline note: " + app.rejectionReason)] : []),
      );

      const rowActions = actionsRow(link("View task", "#/task/" + task.id, "secondary-action"));
      if (app.status === "hired") {
        const booking = state.bookings.find(b => b.taskId === task.id && b.workerId === user.id);
        if (booking) rowActions.append(link("View booking", "#/booking/" + booking.id, "action"));
      } else if (app.status === "pending" && task.status === taskStatus.open) {
        const withdraw = button("Withdraw", "secondary-action danger-outline");
        withdraw.addEventListener("click", () => openDialog({
          title: "Withdraw your application?",
          body: element("p", "supporting-text", "You can apply again later if the task remains open."),
          cancelText: "Keep",
          confirmText: "Withdraw",
          danger: true,
          onConfirm: () => {
            withdrawApplication(user.id, task.id);
            return () => navigate("#/tasks", true);
          },
        }));
        rowActions.append(withdraw);
      }
      card.append(rowActions);
      list.append(card);
    }
  }

  openTabBtn.addEventListener("click", () => {
    filters.tab = "open";
    persist();
    render();
  });
  appsTabBtn.addEventListener("click", () => {
    filters.tab = "applications";
    persist();
    render();
  });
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
    persist();
    render();
  });
  for (const [sel, key] of [
    [scopeCtrl.sel, "skillScope"],
    [catCtrl.sel, "category"],
    [munCtrl.sel, "municipality"],
    [rateCtrl.sel, "minRate"],
    [appStatusCtrl.sel, "appStatus"],
    [sortCtrl.sel, "sort"],
  ]) {
    sel.addEventListener("change", () => {
      filters[key] = sel.value;
      persist();
      render();
    });
  }
  resetBtn.addEventListener("click", resetAll);

  render();
  return page;
}
