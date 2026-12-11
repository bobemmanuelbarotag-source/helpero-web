import { actionsRow, button, element, formatSchedule, link, pageHeading } from "../ui.js";

export function notificationsLink(repository, { user, signal }) {
  const control = link("Notifications", "#/notifications", "secondary-action");
  repository.watch(user, items => {
    const unread = items.filter(item => !item.read).length;
    control.textContent = unread ? "Notifications (" + unread + " unread)" : "Notifications";
  }, () => {}, signal);
  return control;
}

export function renderSharedNotifications(repository, _params, { user, signal, navigate }) {
  const page = pageHeading("Notifications", { href: "#/home", text: "Back to dashboard" });
  const panel = element("section", "card flow-card");
  const status = element("p", "supporting-text", "Loading notifications…");
  status.setAttribute("role", "status");
  const records = element("div", "records");
  panel.append(status, records);
  page.append(panel);
  repository.watch(user, items => {
    status.textContent = items.length ? items.filter(item => !item.read).length + " unread notifications" : "No notifications yet.";
    records.replaceChildren(...items.map(item => {
      const card = element("article", "card flow-card");
      const show = link("Open notification", item.href, "secondary-action");
      const controls = actionsRow(show);
      const mark = button("Mark as read", "secondary-action");
      async function markRead() {
        try {
          await repository.markRead(user, item.id);
          return true;
        } catch {
          status.textContent = "Could not mark this notification as read. Try again when connected.";
          return false;
        }
      }
      if (!item.read) {
        mark.addEventListener("click", async () => {
          mark.disabled = true;
          if (!(await markRead()) && !signal.aborted) mark.disabled = false;
        });
        show.addEventListener("click", async event => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          await markRead();
          if (!signal.aborted) navigate(item.href);
        });
        controls.append(mark);
      }
      card.append(element("h2", "", item.title), element("p", "supporting-text", formatSchedule(new Date(item.at).toISOString())), controls);
      return card;
    }));
  }, () => { status.textContent = "Could not load notifications. Reopen this page to retry."; }, signal);
  return page;
}
