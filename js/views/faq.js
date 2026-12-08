import { element, field, pageHeading } from "../ui.js";
import { faqs as questions } from "../data/faqs.js";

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
