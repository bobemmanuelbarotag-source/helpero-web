import { categoryLabel } from "../data/categories.js";
import { t } from "../i18n.js";
import {
  clearNotifications, deleteNotification, markAllNotificationsRead, notificationRoute,
  notificationVisibleTo, readNotification,
} from "../domain.js";
import {
  actionsRow, button, element, errorLine, formatSchedule, link, openDialog, pageHeading, userName,
} from "../ui.js";

const titles = {
  "booking-request": "New booking request",
  "booking-accepted": "Booking confirmed",
  "booking-on-the-way": "Worker is on the way",
  "booking-arrived": "Worker has arrived",
  "booking-started": "Job started",
  "booking-worker-finished": "Worker marked job finished — confirm completion",
  "booking-completed": "Booking completed",
  "booking-cancelled": "Booking cancelled",
  "booking-declined": "Booking declined",
  "booking-expired": "Booking expired",
  "booking-rescheduled": "Booking updated / rescheduled",
  "booking-counter-offer": "New counter-offer received",
  "booking-counter-accepted": "Counter-offer accepted",
  "booking-counter-declined": "Counter-offer declined",
  "booking-paid": "Payment recorded",
  "booking-disputed": "Problem reported on booking",
  "booking-dispute-resolved": "Booking dispute resolved",
  "booking-reviewed": "New review",
  "review-replied": "Worker replied to your review",
  "task-open": "New task available",
  "task-updated": "Posted task updated",
  "task-closed": "Task closed",
  "task-cancelled": "Task cancelled",
  "task-application": "New task application",
  "task-application-withdrawn": "Applicant withdrew application",
  "task-application-rejected": "Task application declined",
  "task-hired": "You were hired",
  "task-filled": "Task filled",
  "chat-message": "New message",
  "verification-submitted": "ID verification submitted",
  "verification-approved": "ID verification approved",
  "verification-rejected": "ID verification rejected",
  "support-ticket-created": "Support ticket submitted",
};

function describeTarget(state, notification, user) {
  const { targetType, targetId } = notification;
  if (targetType === "verification") return user.verificationStatus;
  if (targetType === "support") {
    const ticket = (state.supportTickets ?? []).find(item => item.id === targetId);
    return ticket ? `${ticket.ticketNumber} · ${ticket.subject}` : "Support ticket";
  }
  if (targetType === "worker") return userName(state, targetId);
  if (targetType === "task") {
    const task = state.tasks.find(item => item.id === targetId);
    if (!task) return "Task no longer available";
    return user.role === "worker" ? categoryLabel(task.categoryId) + " · " + userName(state, task.clientId) : categoryLabel(task.categoryId);
  }
  const records = targetType === "conversation" ? state.conversations : state.bookings;
  const target = records.find(item => item.id === targetId);
  if (!target) return "Item no longer available";
  const otherId = user.role === "client" ? target.workerId : target.clientId;
  return categoryLabel(target.categoryId) + " · " + userName(state, otherId);
}

const PAGE_SIZE = 8;

const notifTabs = [
  { id: "all", label: "All", match: () => true },
  { id: "unread", label: "Unread", match: item => !item.read },
  { id: "booking", label: "Bookings", match: item => item.targetType === "booking" || item.targetType === "worker" },
  { id: "task", label: "Tasks", match: item => item.targetType === "task" },
  { id: "conversation", label: "Messages", match: item => item.targetType === "conversation" },
  { id: "verification", label: "Verification", match: item => item.targetType === "verification" },
];

export function renderNotifications(_params, { state, user, navigate, routeState, saveRouteState }) {
  const page = pageHeading(t("notifications.title"));
  const allMine = state.notifications.filter(item => notificationVisibleTo(item, user));

  const viewState = {
    tab: routeState?.tab ?? "all",
    page: routeState?.page ?? 1,
  };

  const tabBar = element("div", "catalog-tabs");
  tabBar.setAttribute("role", "tablist");
  tabBar.setAttribute("aria-label", "Filter notifications");
  const tabButtons = new Map();

  const topControls = element("div", "notif-toolbar");
  const countLine = element("p", "supporting-text directory-count");
  countLine.setAttribute("aria-live", "polite");
  const bulkActions = actionsRow();
  const topError = errorLine();

  if (allMine.some(item => !item.read)) {
    const mark = button("Mark all read", "secondary-action");
    mark.addEventListener("click", () => {
      try {
        markAllNotificationsRead(user.id);
        navigate("#/notifications", true);
      } catch {
        topError.textContent = "Could not mark notifications as read. Try again.";
      }
    });
    bulkActions.append(mark);
  }
  if (allMine.some(item => item.read)) {
    const clearRead = button("Clear read", "secondary-action");
    clearRead.addEventListener("click", () => {
      try {
        clearNotifications(user.id, { readOnly: true });
        navigate("#/notifications", true);
      } catch {
        topError.textContent = "Could not clear read notifications. Try again.";
      }
    });
    bulkActions.append(clearRead);
  }
  if (allMine.length) {
    const clearAll = button("Clear all", "secondary-action danger-outline");
    clearAll.addEventListener("click", () => openDialog({
      title: "Clear all notifications?",
      body: element("p", "supporting-text", "All notifications for your active role will be permanently removed."),
      cancelText: "Cancel",
      confirmText: "Clear all",
      danger: true,
      onConfirm: () => {
        clearNotifications(user.id, { readOnly: false });
        return () => navigate("#/notifications", true);
      },
    }));
    bulkActions.append(clearAll);
  }

  topControls.append(countLine, bulkActions);

  const list = element("ul", "records");
  const pagination = element("nav", "pagination-bar");
  pagination.setAttribute("aria-label", "Notifications pagination");

  page.append(tabBar, topControls, topError, list, pagination);

  function persist() {
    saveRouteState({ ...viewState });
  }

  function render() {
    for (const spec of notifTabs) {
      const btn = tabButtons.get(spec.id);
      const c = allMine.filter(spec.match).length;
      btn.textContent = spec.id === "unread" && c > 0 ? `${spec.label} (${c})` : spec.label;
      const selected = viewState.tab === spec.id;
      btn.classList.toggle("is-active", selected);
      btn.setAttribute("aria-selected", String(selected));
    }

    const activeSpec = notifTabs.find(t => t.id === viewState.tab) ?? notifTabs[0];
    const filtered = allMine.filter(activeSpec.match);
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (viewState.page > totalPages) viewState.page = totalPages;
    if (viewState.page < 1) viewState.page = 1;

    const startIdx = (viewState.page - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    countLine.textContent = filtered.length
      ? `Showing ${startIdx + 1}–${startIdx + pageItems.length} of ${filtered.length} ${filtered.length === 1 ? "notification" : "notifications"}`
      : "No notifications";

    list.replaceChildren();
    if (!pageItems.length) {
      list.append(element("li", "card empty-state supporting-text",
        allMine.length ? "No notifications in this category." : "No notifications yet."));
    }

    for (const notification of pageItems) {
      const href = notificationRoute(state, notification, user);
      const row = element("li", "card flow-card" + (notification.read ? "" : " notification-unread"));
      let label = titles[notification.kind] ?? "Notification";
      if (notification.kind === "chat-message" && (notification.messageCount || 1) > 1) {
        label = `New messages (${notification.messageCount})`;
      }
      const title = href ? link(label, href) : element("strong", "", label);
      const error = errorLine();

      function markRead(openTarget) {
        try {
          const target = readNotification(user.id, notification.id);
          navigate((openTarget && target) || "#/notifications", !openTarget);
        } catch {
          error.textContent = "Could not mark this notification as read. Try again.";
        }
      }

      if (href) {
        title.addEventListener("click", event => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          markRead(true);
        });
      }

      row.append(
        title,
        element("p", "supporting-text", href ? describeTarget(state, notification, user) : "The linked item is no longer available."),
        element("p", "supporting-text", (notification.read ? "Read · " : "Unread · ") + formatSchedule(notification.createdAt)),
      );

      const rowActions = actionsRow();
      if (!notification.read) {
        const mark = button("Mark as read", "secondary-action");
        mark.addEventListener("click", () => markRead(false));
        rowActions.append(mark);
      }
      const del = button("Delete", "chat-subtle-btn");
      del.addEventListener("click", () => {
        try {
          deleteNotification(user.id, notification.id);
          navigate("#/notifications", true);
        } catch {
          error.textContent = "Could not delete this notification.";
        }
      });
      rowActions.append(del);
      row.append(rowActions, error);
      list.append(row);
    }

    pagination.replaceChildren();
    pagination.hidden = totalPages <= 1;
    if (totalPages > 1) {
      const prev = button("‹ Previous", "secondary-action");
      prev.disabled = viewState.page <= 1;
      prev.addEventListener("click", () => {
        viewState.page -= 1;
        persist();
        render();
      });
      const info = element("span", "supporting-text pagination-info", `Page ${viewState.page} of ${totalPages}`);
      const next = button("Next ›", "secondary-action");
      next.disabled = viewState.page >= totalPages;
      next.addEventListener("click", () => {
        viewState.page += 1;
        persist();
        render();
      });
      pagination.append(prev, info, next);
    }
  }

  for (const spec of notifTabs) {
    const btn = button(spec.label, "catalog-tab");
    btn.setAttribute("role", "tab");
    btn.addEventListener("click", () => {
      viewState.tab = spec.id;
      viewState.page = 1;
      persist();
      render();
    });
    tabButtons.set(spec.id, btn);
    tabBar.append(btn);
  }

  render();
  return page;
}
