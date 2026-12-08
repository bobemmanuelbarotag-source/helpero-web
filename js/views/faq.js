import { element, field, pageHeading } from "../ui.js";

const questions = [
  {
    category: "Bookings", question: "How do I book a worker?",
    answer: "Browse workers by category, open a profile, and choose Book. Enter your service details and confirm to send the request.",
  },
  {
    category: "Bookings", question: "How do I cancel a booking?",
    answer: "Open Bookings and select the request. Clients can cancel pending requests. Assigned workers can cancel bookings that are in progress.",
  },
  {
    category: "Payments", question: "How does cash payment work?",
    answer: "Choose Cash on the booking form and settle payment directly with the worker after the service. HELPERO records the payment choice for the demo.",
  },
  {
    category: "Tasks", question: "How do I hire someone for a posted task?",
    answer: "Open your posted task, review the applicants, and choose Hire. The selected worker receives a notification and a booking is created.",
  },
  {
    category: "Account", question: "How do I update my profile or verify my ID?",
    answer: "Open Profile and choose Account details to edit your name, contact details, or photo. Choose ID verification to submit a front image, a back image, and a selfie using sample files.",
  },
  {
    category: "Messages", question: "Why is an attachment unavailable after refresh?",
    answer: "Sample images are kept while the page is open. The conversation, message text, and attachment record are kept in this browser tab after refresh.",
  },
];

export function renderFaq(_params, { routeState, saveRouteState }) {
  const page = pageHeading("Frequently asked questions");
  const filters = element("div", "card flow-card flow-form");
  const search = field(filters, "faq-search", "Search questions", { type: "search" });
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
      (item.question + " " + item.answer).toLowerCase().includes(query));
    results.textContent = matches.length ? matches.length + (matches.length === 1 ? " question" : " questions")
      : "No matching questions found.";
    list.replaceChildren();
    for (const item of matches) {
      const details = element("details", "card faq-item");
      details.append(element("summary", "", item.question), element("p", "supporting-text", item.answer));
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
  page.append(filters, list);
  return page;
}
