import { matchingOpenTasks, taskApplications, workerRating } from "../domain.js";
import { categories, categoryLabel } from "../data/categories.js";
import { actionsRow, element, formatSchedule, link, userName } from "../ui.js";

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

function renderClient(page, state, user) {
  const catalog = makeSection("Service categories");
  const photos = element("ul", "category-grid");
  const more = element("ul", "more-services");
  for (const category of categories) {
    const item = element("li", category.image ? "card category-card" : "");
    if (category.image) {
      const browse = link("", "#/workers/" + category.id);
      const media = element("span", "category-media");
      const image = element("img");
      image.src = "./assets/" + category.image;
      image.alt = "";
      media.append(image);
      browse.append(media, element("span", "category-label", category.label));
      item.append(browse);
      photos.append(item);
    } else {
      item.append(link(category.label, "#/workers/" + category.id));
      more.append(item);
    }
  }
  const details = element("details", "card category-details");
  details.append(element("summary", "", "More services"), more);
  catalog.append(photos, details);
  const posted = records("My posted tasks",
    state.tasks.filter(task => task.clientId === user.id),
    "No posted tasks yet.",
    "#/task/",
    task => {
      const count = taskApplications(state, task.id).length;
      return task.status + " · " + count + (count === 1 ? " applicant" : " applicants");
    },
  );
  page.append(catalog, posted);
}

function renderWorker(page, state, user) {
  const myBookings = state.bookings.filter(booking => booking.workerId === user.id);
  const requests = myBookings.filter(booking => booking.status === "Pending Confirmation");
  const completed = myBookings.filter(booking => booking.status === "Completed");
  const stats = element("dl", "stats-grid");
  for (const [label, value] of [
    ["Pending bookings", requests.length], ["Completed jobs", completed.length], ["Rating", workerRating(state, user.id)],
  ]) {
    const stat = element("div", "card stat");
    stat.append(element("dt", "", label), element("dd", "", String(value)));
    stats.append(stat);
  }
  const leads = matchingOpenTasks(state, user);
  const queues = element("div", "dashboard-columns");
  queues.append(
    records("Booking requests", requests, "No new requests right now.", "#/booking/"),
    records("Matching leads", leads, "No leads match your skills yet.", "#/task/",
      task => "Posted by " + userName(state, task.clientId)),
  );
  page.append(stats, queues);
}

export function renderDashboard(_params, { state, user }) {
  const page = element("div", "dashboard");
  const banner = element("div", "dashboard-banner");
  const greeting = element("div", "dashboard-greeting");
  greeting.append(
    element("h1", "", "Hi, " + user.name.split(/\s+/)[0]),
    element("p", "supporting-text", user.verificationStatus),
  );
  const bannerActions = actionsRow(link("Ask HELPERO", "#/assistant", "secondary-action assistant-entry"));
  if (user.role === "client") bannerActions.prepend(link("Post a task", "#/post", "action"));
  banner.append(greeting, bannerActions);
  page.append(banner);
  if (user.role === "client") renderClient(page, state, user);
  else renderWorker(page, state, user);
  return page;
}


