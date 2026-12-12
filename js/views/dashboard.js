import { activeTaskApplications, directoryWorkers, matchingOpenTasks, workerRating } from "../domain.js";
import { categories, categoryLabel } from "../data/categories.js";
import { t } from "../i18n.js";
import { actionsRow, button, element, formatRate, formatSchedule, link, userName, verificationNotice } from "../ui.js";

const categoryTabs = [
  { id: "all", label: "All", ids: null },
  { id: "home", label: "Home", ids: ["house-cleaning", "housekeeping", "baby-sitting", "pet-sitting"] },
  { id: "repairs", label: "Repairs", ids: ["plumbing", "electrical-repair", "carpentry", "handyman", "appliance-repair", "vehicle-repair", "gadget-repair", "welding"] },
  { id: "outdoors", label: "Outdoors & Errands", ids: ["gardening", "pest-control", "delivery"] },
];

function makeSection(title) {
  const section = element("section", "dashboard-section");
  section.append(element("h2", "", title));
  return section;
}

function records(title, items, emptyText, route, statusText = record => record.status) {
  const section = makeSection(title);
  if (!items.length) {
    section.append(element("p", "card empty-state supporting-text", emptyText));
    return section;
  }
  const list = element("ul", "records");
  for (const record of items) {
    const item = element("li", "card record");
    const text = element("div");
    text.append(link(categoryLabel(record.categoryId), route + record.id));
    if (record.scheduledAt) text.append(element("p", "supporting-text", formatSchedule(record.scheduledAt)));
    item.append(text, element("span", "supporting-text", statusText(record)));
    list.append(item);
  }
  section.append(list);
  return section;
}

export function renderCategoryCard(category, count) {
  const item = element("li", "card category-card");
  const browse = link("", "#/workers/" + category.id);

  const media = element("span", "category-media");
  const image = element("img");
  image.src = "./assets/" + category.image;
  image.alt = "";
  image.loading = "lazy";
  image.decoding = "async";
  media.append(image);

  const info = element("span", "category-info");
  info.append(element("span", "category-label", category.label));
  if (count !== undefined) {
    info.append(element(
      "span",
      "category-meta" + (count > 0 ? " has-workers" : " is-empty"),
      count > 0 ? `${count} ${count === 1 ? "worker" : "workers"}` : "Post a task",
    ));
  }

  browse.append(media, info);
  item.append(browse);
  return item;
}

function renderClient(page, state, user) {
  const catalog = element("section", "dashboard-section catalog-section");

  const catalogHeader = element("div", "catalog-header");
  catalogHeader.append(
    element("h2", "", t("dash.serviceCategories")),
    link(t("dash.browseAllWorkers"), "#/workers/all?map=1", "secondary-action"),
  );

  let activeTab = "all";
  const tabBar = element("div", "catalog-tabs");
  tabBar.setAttribute("role", "tablist");
  tabBar.setAttribute("aria-label", "Category groups");

  const grid = element("ul", "category-grid catalog-grid");
  const countByCategory = new Map(
    categories.map(cat => [cat.id, directoryWorkers(state, cat.id).filter(w => w.id !== user.id).length]),
  );
  const tabButtons = new Map();

  function renderGrid() {
    for (const [id, btn] of tabButtons) {
      const selected = id === activeTab;
      btn.classList.toggle("is-active", selected);
      btn.setAttribute("aria-selected", String(selected));
    }
    const spec = categoryTabs.find(t => t.id === activeTab);
    const items = spec?.ids
      ? categories.filter(cat => spec.ids.includes(cat.id))
      : categories;

    grid.replaceChildren(...items.map(cat => renderCategoryCard(cat, countByCategory.get(cat.id) ?? 0)));
  }

  for (const tab of categoryTabs) {
    const btn = button(tab.label, "catalog-tab");
    btn.setAttribute("role", "tab");
    btn.addEventListener("click", () => {
      activeTab = tab.id;
      renderGrid();
    });
    tabButtons.set(tab.id, btn);
    tabBar.append(btn);
  }

  renderGrid();
  catalog.append(catalogHeader, tabBar, grid);

  const posted = records(t("dash.postedTasks"),
    state.tasks.filter(task => task.clientId === user.id),
    "No posted tasks yet.",
    "#/task/",
    task => {
      const count = activeTaskApplications(state, task.id).length;
      const hired = task.acceptedWorkerIds?.length ?? 0;
      const spots = task.workersNeeded > 1 ? ` · ${hired}/${task.workersNeeded} hired` : "";
      return task.status + spots + " · " + count + (count === 1 ? " applicant" : " applicants");
    },
  );
  page.append(catalog, posted);
}

function renderWorker(page, state, user) {
  const myBookings = state.bookings.filter(booking => booking.workerId === user.id);
  const requests = myBookings.filter(booking => booking.status === "Pending Confirmation");
  const completed = myBookings.filter(booking => booking.status === "Completed");
  const stats = element("dl", "stats-grid");
  const statEntries = [
    ["Pending bookings", requests.length],
    ["Completed jobs", completed.length],
    ["Rating", workerRating(state, user.id)],
  ];
  if (user.hourlyRatePHP != null) {
    statEntries.push(["Hourly rate", formatRate(user.hourlyRatePHP)]);
  }
  for (const [label, value] of statEntries) {
    const stat = element("div", "card stat");
    stat.append(element("dt", "", label), element("dd", "", String(value)));
    stats.append(stat);
  }
  const leads = matchingOpenTasks(state, user);
  const leadsSection = records(t("dash.matchingLeads"), leads, "No leads match your skills yet.", "#/task/",
    task => "Posted by " + userName(state, task.clientId));
  leadsSection.append(actionsRow(link("Open task board & applications", "#/tasks", "secondary-action")));
  const queues = element("div", "dashboard-columns");
  queues.append(
    records(t("dash.bookingRequests"), requests, "No new requests right now.", "#/booking/"),
    leadsSection,
  );
  page.append(stats, queues);
}

export function renderDashboard(_params, { state, user }) {
  const page = element("div", "dashboard");
  const banner = element("div", "dashboard-banner");
  const greeting = element("div", "dashboard-greeting");
  greeting.append(
    element("h1", "", t("dash.hi") + ", " + user.name.split(/\s+/)[0]),
    element("p", "supporting-text", user.verificationStatus),
  );
  const bannerActions = actionsRow(link(t("dash.askHelpero"), "#/assistant", "secondary-action assistant-entry"));
  if (user.role === "client") {
    bannerActions.prepend(
      link(t("dash.postTask"), "#/post", "action"),
      link(t("dash.workersNearMe"), "#/workers/all?map=1", "secondary-action"),
    );
  } else {
    bannerActions.prepend(link(t("dash.browseTaskBoard"), "#/tasks", "secondary-action"));
  }
  banner.append(greeting, bannerActions);
  page.append(banner);

  const notice = verificationNotice(
    user,
    user.role === "worker"
      ? "Your worker profile is hidden from clients until an administrator verifies your ID. Verification is also required to apply for leads and accept bookings."
      : "Complete ID verification before booking workers, posting tasks, hiring applicants, or messaging helpers.",
  );
  if (notice) page.append(notice);

  if (user.role === "client") renderClient(page, state, user);
  else renderWorker(page, state, user);
  return page;
}
