import { assistantMember, resolveAnswer, resolveBookingChoice } from "../assistant/answers.js";
import { categories, categoryLabel } from "../data/categories.js";
import { supportContact } from "../data/faqs.js";
import { t } from "../i18n.js";
import {
  appendAssistantExchange, assistantHistoryForUser, bookingStatus, clearAssistantHistory,
  createBooking, InputError, postTask, submitSupportTicket, transitionBooking,
} from "../domain.js";
import { readState, userById } from "../store.js";
import {
  actionsRow, button, element, field, link, openDialog, readServiceFields, serviceFields,
} from "../ui.js";
import {
  bookingRules, cancelDeclineReasons, supportTicketCategories, taskRules, firstError,
} from "../validation.js";

const maxQuestionLength = 240;
let classifier;

function loadClassifier() {
  classifier ??= Promise.all([import("../assistant/model.js"), import("../assistant/examples.js")])
    .then(([{ fit, predict }, { examples }]) => {
      const model = fit(examples);
      return text => predict(model, text);
    });
  return classifier;
}

const faqTopics = [
  ["faq.fees", "Fees & pricing"],
  ["faq.refunds", "Refunds"],
  ["faq.verification", "ID verification"],
  ["faq.safety", "Safety"],
  ["faq.disputes", "Disputes"],
  ["faq.report", "Report a user"],
  ["faq.book", "How to book"],
  ["faq.cancel", "Cancellation"],
];

export function openSupportTicketDialog(user, onCreated, defaultCategory = "") {
  const body = element("div", "access-form");
  const contactRow = element("div", "inline-contact-links");
  contactRow.append(
    link(supportContact.email, "mailto:" + supportContact.email, "inline-action-pill"),
    link(`Call ${supportContact.phone}`, "tel:" + supportContact.phoneHref, "inline-action-pill"),
  );
  body.append(
    element("p", "supporting-text", `Reach our human support team (${supportContact.hours}) or submit a ticket below.`),
    contactRow,
  );

  const cat = field(body, "ticket-category", "Topic", { id: "ticket-category", choices: supportTicketCategories, required: true });
  if (defaultCategory && supportTicketCategories.includes(defaultCategory)) cat.value = defaultCategory;
  const subject = field(body, "ticket-subject", "Subject", {
    id: "ticket-subject", placeholder: "Brief summary of your issue", required: true,
  });
  const ref = field(body, "ticket-ref", "Related booking / invoice # (optional)", {
    id: "ticket-ref", placeholder: "e.g., INV-A1B2C3D4",
  });
  const message = field(body, "ticket-message", "How can we help?", {
    id: "ticket-message", multiline: true, rows: 3, placeholder: "Share details so our support team can assist quickly...", required: true,
  });

  openDialog({
    title: "Contact human support",
    body,
    cancelText: "Cancel",
    confirmText: "Submit ticket",
    onConfirm: () => {
      const ticket = submitSupportTicket(user.id, {
        category: cat.value,
        subject: subject.value,
        relatedReference: ref.value,
        message: message.value,
      });
      return () => onCreated?.(ticket);
    },
  });
}

export function assistantPreview(user, signal) {
  const preview = element("div", "assistant-preview");
  const scope = element("p", "supporting-text",
    `Ask about any of our ${categories.length} services, check or cancel bookings, quick-book, post a task, or reach human support. Chat history is saved automatically.`);

  const transcript = element("div", "assistant-transcript");
  transcript.setAttribute("role", "log");
  transcript.setAttribute("aria-label", "Assistant transcript");
  transcript.setAttribute("aria-live", "polite");

  const empty = element("p", "supporting-text", "Ask a question or choose a topic to get started.");

  const form = element("form", "assistant-composer");
  form.noValidate = true;
  const question = field(form, "assistant-question", "Your question", { autocomplete: "off", required: true });
  const error = form.querySelector(".field-error");
  const availability = element("p", "supporting-text", "Ask in English, Filipino, or Taglish · Direct actions & human handoff enabled.");
  availability.id = "assistant-availability";
  availability.setAttribute("role", "status");
  question.setAttribute("aria-describedby", error.id + " " + availability.id);
  const send = button(t("assistant.send"), "action", "submit");
  const clear = button(t("assistant.clear"), "secondary-action");
  form.append(availability, actionsRow(send, clear));
  let sendVersion = 0;

  function freshState() {
    try {
      return readState();
    } catch {
      return null;
    }
  }

  function resetTranscriptView() {
    transcript.replaceChildren(empty);
    clear.disabled = true;
  }

  function runAssistantAction(act) {
    const state = freshState();
    if (!assistantMember(state, user)) {
      recordAndShow("Action", resolveAnswer(null, state, user), true);
      return;
    }

    if (act.type === "cancel-booking") {
      const booking = state.bookings.find(b => b.id === act.bookingId);
      if (!booking) {
        recordAndShow(act.label, { text: "That booking is no longer available.", choices: [], links: [{ text: "View bookings", href: "#/bookings" }], actions: [] });
        return;
      }
      const body = element("div", "access-form");
      body.append(element("p", "supporting-text", `Cancel ${categoryLabel(booking.categoryId)} booking? Select a reason below.`));
      const reasonCat = field(body, "asst-cancel-cat", "Reason", { id: "asst-cancel-cat", choices: cancelDeclineReasons, required: true });
      const reasonNote = field(body, "asst-cancel-note", "Details (required if Other)", {
        id: "asst-cancel-note", multiline: true, rows: 2, placeholder: "Brief note...",
      });
      openDialog({
        title: "Cancel booking?",
        body,
        cancelText: "Back",
        confirmText: "Cancel booking",
        danger: true,
        onConfirm: () => {
          transitionBooking(user.id, booking.id, bookingStatus.cancelled, {
            reasonCategory: reasonCat.value,
            reasonNote: reasonNote.value,
          });
          return () => recordAndShow(
            `Cancelled ${categoryLabel(booking.categoryId)} booking`,
            {
              text: `Done — your ${categoryLabel(booking.categoryId)} booking has been cancelled (${reasonCat.value}).`,
              choices: [],
              links: [{ text: "View booking", href: "#/booking/" + booking.id }, { text: "All bookings", href: "#/bookings" }],
              actions: [],
            },
          );
        },
      });
      return;
    }

    if (act.type === "quick-book") {
      const worker = userById(state, act.workerId);
      const latestUser = userById(state, user.id) ?? user;
      if (!worker) return;
      const body = element("div", "access-form");
      body.append(element("p", "supporting-text", `Quick book ${worker.name} for ${categoryLabel(act.categoryId)}.`));
      const fields = serviceFields(body, {
        savedAddresses: latestUser.savedAddresses ?? [],
        defaultRate: worker.hourlyRatePHP ?? "",
      });
      const requestId = crypto.randomUUID();
      openDialog({
        title: `Quick book ${worker.name}`,
        body,
        cancelText: "Cancel",
        confirmText: "Send booking request",
        onConfirm: () => {
          const values = readServiceFields(fields);
          const issue = firstError(values, bookingRules);
          if (issue) throw new InputError(issue.message, issue.field);
          const id = createBooking(user.id, worker.id, act.categoryId, requestId, values);
          return () => recordAndShow(
            `Quick booked ${worker.name}`,
            {
              text: `Booking request sent to ${worker.name} for ${categoryLabel(act.categoryId)}.`,
              choices: [],
              links: [{ text: "View booking", href: "#/booking/" + id }],
              actions: [],
            },
          );
        },
      });
      return;
    }

    if (act.type === "quick-post") {
      const latestUser = userById(state, user.id) ?? user;
      const body = element("div", "access-form");
      const topRow = element("div", "field-row");
      const cat = field(topRow, "qp-category", "Service category", { id: "qp-category", choices: [], required: true });
      cat.append(...categories.map(c => new Option(c.label, c.id)));
      if (act.categoryId && categories.some(c => c.id === act.categoryId)) cat.value = act.categoryId;

      const workersNeeded = field(topRow, "qp-workers", "Workers needed", { id: "qp-workers", choices: [], required: true });
      workersNeeded.replaceChildren(...Array.from({ length: 10 }, (_, i) => new Option(i === 0 ? "1 worker" : `${i + 1} workers`, String(i + 1))));
      workersNeeded.value = "1";
      body.append(topRow);

      const service = serviceFields(body, { savedAddresses: latestUser.savedAddresses ?? [] });
      const taskId = crypto.randomUUID();

      openDialog({
        title: "Post a task now",
        body,
        cancelText: "Cancel",
        confirmText: "Post task",
        onConfirm: () => {
          const values = {
            category: cat.value,
            workersNeeded: workersNeeded.value,
            ...readServiceFields(service),
            photos: [],
          };
          const issue = firstError(values, taskRules);
          if (issue) throw new InputError(issue.message, issue.field);
          const id = postTask(user.id, taskId, values, []);
          return () => recordAndShow(
            `Posted ${categoryLabel(values.category)} task`,
            {
              text: `Your ${categoryLabel(values.category)} task is now live and matching workers have been notified.`,
              choices: [],
              links: [{ text: "View posted task", href: "#/task/" + id }],
              actions: [],
            },
          );
        },
      });
      return;
    }

    if (act.type === "contact-support") {
      openSupportTicketDialog(user, ticket => {
        recordAndShow(
          `Support ticket: ${ticket.subject}`,
          {
            text: `Support ticket ${ticket.ticketNumber} submitted (${ticket.category}). Our human support team can also be reached at ${supportContact.email} or ${supportContact.phone}.`,
            choices: [],
            links: [{ text: "View my tickets in Help", href: "#/faq" }],
            actions: [],
          },
        );
      });
    }
  }

  function followUp(output, choice) {
    if (signal.aborted) return;
    const state = freshState();
    if (!assistantMember(state, user)) {
      recordAndShow("Selected booking", resolveBookingChoice(choice, state, user), true);
      return;
    }
    const nextResponse = resolveBookingChoice(choice, state, user);
    renderAnswer(output, nextResponse);
    output.focus();
  }

  function renderAnswer(output, response) {
    output.replaceChildren(element("p", "", response.text));
    if (response.choices?.length) {
      const options = response.choices.map(choice => {
        const select = button(choice.label, "secondary-action");
        select.addEventListener("click", () => followUp(output, choice));
        return select;
      });
      output.append(actionsRow(...options));
    }
    if (response.actions?.length) {
      const actionBtns = response.actions.map(act => {
        const btn = button(act.label, "action assistant-inline-action");
        btn.addEventListener("click", () => runAssistantAction(act));
        return btn;
      });
      output.append(actionsRow(...actionBtns));
    }
    if (response.links?.length) {
      output.append(actionsRow(...response.links.map(item => link(item.text, item.href, "secondary-action"))));
    }
  }

  function appendEntryToDom(prompt, response, focusAnswer = true) {
    const entry = element("article", "assistant-exchange");
    const output = element("div", "assistant-answer");
    output.tabIndex = -1;
    entry.append(element("h3", "", prompt), output);
    renderAnswer(output, response);
    empty.remove();
    transcript.append(entry);
    clear.disabled = false;
    if (focusAnswer) {
      output.focus();
      entry.scrollIntoView({ block: "nearest" });
    } else {
      transcript.scrollTop = transcript.scrollHeight;
    }
  }

  function recordAndShow(prompt, response, reset = false, focusAnswer = true) {
    if (reset) resetTranscriptView();
    const state = freshState();
    if (!reset && assistantMember(state, user)) {
      try {
        appendAssistantExchange(user.id, { prompt, response });
      } catch {
        // Keep rendering smoothly if storage fails.
      }
    }
    appendEntryToDom(prompt, response, focusAnswer);
  }

  // Hydrate full persisted chat history (uncapped!) on mount
  const savedHistory = assistantHistoryForUser(freshState(), user.id);
  if (savedHistory.length) {
    for (const item of savedHistory) {
      appendEntryToDom(item.prompt, item.response, false);
    }
  } else {
    resetTranscriptView();
  }

  function showInputError(message) {
    error.textContent = message;
    if (message) question.setAttribute("aria-invalid", "true");
    else question.removeAttribute("aria-invalid");
  }

  question.addEventListener("input", () => showInputError(""));
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (signal.aborted || send.disabled) return;

    const text = question.value.trim();
    question.focus();
    if (!text) {
      showInputError("Enter a question.");
      return;
    }
    if ([...text].length > maxQuestionLength) {
      showInputError("Keep your question to 240 characters or fewer.");
      return;
    }
    showInputError("");
    question.value = "";
    const version = ++sendVersion;
    send.disabled = true;
    clear.disabled = false;
    let prediction;
    let modelUnavailable = false;
    try {
      prediction = (await loadClassifier())(text);
    } catch {
      modelUnavailable = true;
    }
    if (signal.aborted || version !== sendVersion) return;
    send.disabled = false;

    const state = freshState();
    if (!assistantMember(state, user)) {
      recordAndShow("Your question", resolveAnswer(null, state, user), true, false);
      return;
    }

    const response = resolveAnswer(prediction, state, user);
    if (modelUnavailable || !prediction.label) {
      response.text = modelUnavailable
        ? "Typed questions are unavailable right now. You can use the topic buttons or contact human support below."
        : "I’m not sure which topic matches. Try rephrasing, pick a topic below, or reach our human support team.";
      response.actions = [{ type: "contact-support", label: "Contact human support" }];
      if (user.role === "client") response.links.push({ text: "Browse services", href: "#/home" });
    } else if (prediction.label === "faq.cancel") {
      response.text = "You can cancel directly here or from the booking screen. " + response.text;
    }
    recordAndShow(text, response, false, false);
  });

  function topicGroup(title, topics) {
    const section = element("section", "assistant-topic-group");
    const heading = element("h2", "", title);
    heading.id = "assistant-" + title.toLowerCase().replaceAll(" ", "-");
    section.setAttribute("aria-labelledby", heading.id);
    const controls = topics.map(([label, name]) => {
      const choose = button(name, "secondary-action assistant-topic");
      choose.addEventListener("click", () => {
        if (signal.aborted) return;
        const state = freshState();
        recordAndShow(name, resolveAnswer({ label }, state, user), !assistantMember(state, user));
      });
      return choose;
    });
    section.append(heading, actionsRow(...controls));
    return section;
  }

  function serviceTopicGroup() {
    const section = element("section", "assistant-topic-group");
    const heading = element("h2", "", `All ${categories.length} services`);
    heading.id = "assistant-service-suggestions";
    section.setAttribute("aria-labelledby", heading.id);

    const visibleCount = 6;
    let expanded = false;
    const row = actionsRow();

    function renderChips() {
      row.replaceChildren();
      const slice = expanded ? categories : categories.slice(0, visibleCount);
      for (const cat of slice) {
        const choose = button(cat.label, "secondary-action assistant-topic");
        choose.addEventListener("click", () => {
          if (signal.aborted) return;
          const state = freshState();
          recordAndShow(cat.label, resolveAnswer({ label: "service." + cat.id }, state, user), !assistantMember(state, user));
        });
        row.append(choose);
      }
      const toggle = button(expanded ? "Show fewer" : `+${categories.length - visibleCount} more services`, "secondary-action assistant-topic");
      toggle.addEventListener("click", () => {
        expanded = !expanded;
        renderChips();
      });
      row.append(toggle);
    }

    renderChips();
    section.append(heading, row);
    return section;
  }

  const quickActions = [
    ["booking.status", "Booking status"],
    ["action.cancel", "Cancel a booking"],
    ...(user.role === "client"
      ? [["action.book", "Quick book"], ["action.post", "Post a task"]]
      : [["booking.requests", "Incoming requests"]]),
    ["action.support", "Contact support"],
  ];

  clear.addEventListener("click", () => {
    try {
      clearAssistantHistory(user.id);
    } catch {
      // Ignore if state unavailable
    }
    resetTranscriptView();
    sendVersion++;
    send.disabled = false;
    question.value = "";
    showInputError("");
    question.focus();
  });

  const panel = element("section", "card flow-card assistant-panel");
  const panelHead = element("div", "assistant-panel-head");
  const heading = element("h2", "", "Conversation");
  heading.id = "assistant-conversation";
  const humanBtn = button(t("assistant.contactHuman"), "chat-subtle-btn");
  humanBtn.addEventListener("click", () => runAssistantAction({ type: "contact-support" }));
  panelHead.append(heading, humanBtn);
  panel.setAttribute("aria-labelledby", heading.id);
  panel.append(panelHead, transcript, form);

  preview.append(scope, topicGroup("Quick actions", quickActions));
  if (user.role === "client") preview.append(serviceTopicGroup());
  preview.append(topicGroup("Help topics", faqTopics), panel);
  return preview;
}
