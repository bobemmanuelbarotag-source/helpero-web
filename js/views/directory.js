import { userById } from "../store.js";
import { categories, categoryLabel } from "../data/categories.js";
import { directoryWorkers, openWorkerConversation, reviewsForWorker, workerCategories, workerRating } from "../domain.js";
import { actionsRow, button, detailList, element, errorLine, formatSchedule, link, pageHeading, userName } from "../ui.js";
import { avatar, reviewPhotos } from "./profile.js";

function routeFor(path, workerId, categoryId) {
  return "#/" + path + "/" + encodeURIComponent(workerId) + "?category=" + encodeURIComponent(categoryId);
}

export function renderDirectory({ categoryId }, { state, routeState, saveRouteState }) {
  const category = categories.find(item => item.id === categoryId);
  if (!category) return null;
  const page = pageHeading(category.label, { text: "Back to service categories", href: "#/home" });
  const search = element("input", "directory-search");
  search.type = "search";
  search.value = routeState?.workerSearch ?? "";
  search.placeholder = "Search by worker name";
  search.setAttribute("aria-label", "Search by worker name");

  const workers = directoryWorkers(state, categoryId);
  const count = element("p", "supporting-text");
  count.setAttribute("aria-live", "polite");
  const cards = element("ul", "records directory-grid");
  page.append(search, count, cards);

  function renderList() {
    const found = workers.filter(worker => worker.name.toLowerCase().includes(search.value.trim().toLowerCase()));
    count.textContent = found.length === 1 ? "1 worker available" : found.length + " workers available";
    cards.replaceChildren();
    for (const worker of found) {
      const card = element("li", "card flow-card worker-card");
      const heading = element("h2");
      heading.append(link(worker.name, routeFor("worker", worker.id, categoryId)));
      const identity = element("div", "person-row");
      const words = element("div");
      words.append(heading, element("p", "supporting-text",
        workerRating(state, worker.id) + " / 5 · " + worker.verificationStatus));
      identity.append(avatar(worker), words);
      card.append(identity, element("p", "supporting-text", worker.location),
        actionsRow(link("View profile", routeFor("worker", worker.id, categoryId), "secondary-action"),
          link("Book", routeFor("book", worker.id, categoryId), "action")));
      cards.append(card);
    }
    if (!found.length) cards.append(element("li", "card empty-state supporting-text", "No matching workers."));
  }

  search.addEventListener("input", () => {
    saveRouteState({ workerSearch: search.value });
    renderList();
  });
  renderList();
  return page;
}

export function renderWorkerProfile({ workerId }, { state, user, query, navigate }) {
  const worker = directoryWorkers(state).find(item => item.id === workerId);
  if (!worker || (user.role === "worker" && user.id !== workerId)) return null;
  const services = workerCategories(worker);
  const categoryId = query.get("category") ?? services[0]?.id;
  if (!services.some(category => category.id === categoryId)) return null;

  const self = user.id === workerId;
  const page = pageHeading(worker.name, self ? { text: "Back to profile", href: "#/profile" }
    : { text: "Back to workers", href: "#/workers/" + categoryId });
  const summary = element("section", "card flow-card");
  const identity = element("div", "person-row");
  const details = element("div");
  details.append(element("h2", "", categoryLabel(categoryId)),
    element("p", "supporting-text", workerRating(state, worker.id) + " / 5 · " + worker.verificationStatus));
  identity.append(avatar(worker), details);
  const skills = worker.skillIds.map(categoryLabel);
  summary.append(identity, element("p", "", worker.about || "No profile description yet."),
    detailList([["Skills & services", skills.join(", ")], ["Location", worker.location || "Location unavailable"]]));

  const message = button("Message", "secondary-action");
  const error = errorLine();
  message.addEventListener("click", () => {
    try {
      const id = openWorkerConversation(user.id, workerId, categoryId);
      navigate("#/chat/" + id);
    } catch (issue) {
      error.textContent = issue.message;
    }
  });
  if (!self) summary.append(actionsRow(link("Book", routeFor("book", workerId, categoryId), "action"), message), error);

  const reviews = reviewsForWorker(state, workerId);
  const reviewSection = element("section", "dashboard-section");
  reviewSection.append(element("h2", "", "Reviews (" + reviews.length + ")"));
  const list = element("ul", "records");
  for (const review of reviews) {
    const card = element("li", "card flow-card");
    const reviewer = element("div", "person-row");
    reviewer.append(avatar(userById(state, review.clientId)),
      element("strong", "", userName(state, review.clientId) + " · " + review.stars + " / 5"));
    card.append(
      reviewer,
      element("p", "supporting-text", formatSchedule(review.createdAt)),
    );
    if (review.comment) card.append(element("p", "record-text", review.comment));
    if (review.tags.length) card.append(element("p", "supporting-text", review.tags.join(" · ")));
    if (review.photoRefs.length) card.append(reviewPhotos(review.photoRefs));
    list.append(card);
  }
  if (!reviews.length) list.append(element("li", "card empty-state supporting-text", "No reviews yet."));
  reviewSection.append(list);
  page.append(summary, reviewSection);
  return page;
}

