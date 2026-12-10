import { faqs as questions, supportContact } from "../data/faqs.js";
import { closeSupportTicket, userSupportTickets } from "../domain.js";
import { t } from "../i18n.js";
import {
  actionsRow, button, element, field, formatSchedule, link, openDialog, pageHeading,
} from "../ui.js";
import { openSupportTicketDialog } from "./assistant.js";

export function renderFaq(_params, { state, user, navigate, routeState, saveRouteState }) {
  const page = pageHeading(t("faq.title"));

  // Compact, calm Contact Support card with email, phone, and ticket submission
  const supportCard = element("section", "card flow-card support-hub-card");
  const supportTop = element("div", "support-hub-top");
  const supportCopy = element("div", "support-hub-copy");
  supportCopy.append(
    element("h2", "", t("faq.needSupport")),
    element("p", "supporting-text", `Reach our support team (${supportContact.hours}) or submit a support ticket.`),
  );
  const submitTicketBtn = button(t("faq.submitTicket"), "action");
  submitTicketBtn.addEventListener("click", () => {
    openSupportTicketDialog(user, () => navigate("#/faq", true));
  });
  supportTop.append(supportCopy, submitTicketBtn);

  const channels = element("div", "inline-contact-links");
  channels.append(
    link(supportContact.email, "mailto:" + supportContact.email, "inline-action-pill"),
    link(`Call ${supportContact.phone}`, "tel:" + supportContact.phoneHref, "inline-action-pill"),
    link(t("dash.askHelpero"), "#/assistant", "inline-action-pill"),
  );
  supportCard.append(supportTop, channels);

  // User's submitted support tickets (shown cleanly when any exist)
  const tickets = userSupportTickets(state, user.id);
  if (tickets.length) {
    const ticketsWrap = element("div", "support-tickets-wrap");
    ticketsWrap.append(element("h3", "", `My support tickets (${tickets.length})`));
    const ticketList = element("ul", "records");
    for (const ticket of tickets) {
      const item = element("li", "card flow-card support-ticket-item");
      const head = element("div", "booking-detail-head");
      head.append(
        element("strong", "", `${ticket.ticketNumber} · ${ticket.subject}`),
        element("span", "status-pill" + (ticket.status === "Closed" ? " status-terminal" : ""), ticket.status),
      );
      item.append(
        head,
        element("p", "supporting-text", `${ticket.category}${ticket.relatedReference ? " · Ref: " + ticket.relatedReference : ""} · ${formatSchedule(ticket.createdAt)}`),
        element("p", "record-text", ticket.message),
      );
      if (ticket.status === "Open") {
        const closeBtn = button("Mark resolved", "chat-subtle-btn");
        closeBtn.addEventListener("click", () => openDialog({
          title: `Close ticket ${ticket.ticketNumber}?`,
          body: element("p", "supporting-text", "Mark this support request as resolved."),
          cancelText: "Keep open",
          confirmText: "Mark resolved",
          onConfirm: () => {
            closeSupportTicket(user.id, ticket.id);
            return () => navigate("#/faq", true);
          },
        }));
        item.append(actionsRow(closeBtn));
      }
      ticketList.append(item);
    }
    ticketsWrap.append(ticketList);
    supportCard.append(ticketsWrap);
  }

  // Searchable, categorized FAQ section
  const filters = element("div", "card flow-card flow-form");
  const search = field(filters, "faq-search", "Search questions", {
    type: "search", placeholder: "Search fees, refunds, verification, safety, disputes...",
  });
  const category = field(filters, "faq-category", "Category", {
    choices: ["All categories", ...new Set(questions.map(item => item.category))],
  });
  category.firstElementChild.remove();
  search.value = routeState?.faqSearch ?? "";
  if (Array.from(category.options).some(option => option.value === routeState?.faqCategory)) {
    category.value = routeState.faqCategory;
  }
  const results = element("p", "supporting-text");
  results.setAttribute("role", "status");
  filters.append(results);
  const list = element("div", "records");

  function filter() {
    const query = search.value.trim().toLowerCase();
    const matches = questions.filter(item => (category.value === "All categories" || category.value === item.category) &&
      (item.question + " " + item.answer + " " + item.category).toLowerCase().includes(query));
    results.textContent = matches.length ? matches.length + (matches.length === 1 ? " question" : " questions")
      : "No matching questions found.";
    list.replaceChildren();
    for (const item of matches) {
      const details = element("details", "card faq-item");
      const summary = element("summary", "");
      summary.append(element("span", "", item.question), element("span", "faq-cat-tag", item.category));
      details.append(summary, element("p", "supporting-text", item.answer));
      list.append(details);
    }
  }
  function updateFilters() {
    saveRouteState({ faqSearch: search.value, faqCategory: category.value });
    filter();
  }
  search.addEventListener("input", updateFilters);
  category.addEventListener("change", updateFilters);
  filter();
  page.append(supportCard, filters, list);
  return page;
}
