import { categoryLabel } from "../data/categories.js";
import { markAllNotificationsRead, notificationRoute, readNotification } from "../domain.js";
import { actionsRow, button, element, errorLine, formatSchedule, link, pageHeading, userName } from "../ui.js";

const titles = {
  "booking-request": "New booking request",
  "booking-accepted": "Booking approved",
  "booking-completed": "Booking completed",
  "booking-cancelled": "Booking cancelled",
  "booking-declined": "Booking declined",
  "booking-reviewed": "New review",
  "task-open": "New task available",
  "task-application": "New task application",
  "task-hired": "You were hired",
  "task-filled": "Task filled",
  "chat-message": "New message",
  "verification-submitted": "ID verification submitted",
};

function describeTarget(state, notification, user) {
  const { targetType, targetId } = notification;
  if (targetType === "verification") return user.verificationStatus;
  if (targetType === "task") {
    const task = state.tasks.find(item => item.id === targetId);
    return user.role === "worker" ? categoryLabel(task.categoryId) + " · " + userName(state, task.clientId) : categoryLabel(task.categoryId);
  }
  const records = targetType === "conversation" ? state.conversations : state.bookings;
  const target = records.find(item => item.id === targetId);
  const otherId = user.role === "client" ? target.workerId : target.clientId;
  return categoryLabel(target.categoryId) + " · " + userName(state, otherId);
}

export function renderNotifications(_params, { state, user, navigate }) {
  const page = pageHeading("Notifications");
  const notifications = state.notifications.filter(item => item.recipientId === user.id);

  if (notifications.some(item => !item.read)) {
    const mark = button("Mark all read", "secondary-action");
    const error = errorLine();
    mark.addEventListener("click", () => {
      try {
        markAllNotificationsRead(user.id);
        navigate("#/notifications");
      } catch {
        error.textContent = "Could not mark notifications as read. Try again.";
      }
    });
    page.append(actionsRow(mark), error);
  }

  const list = element("ul", "records");
  for (const notification of notifications) {
    const href = notificationRoute(state, notification, user);
    const row = element("li", "card flow-card" + (notification.read ? "" : " notification-unread"));
    const label = titles[notification.kind] ?? "Notification";
    const title = href ? link(label, href) : element("strong", "", label);
    const error = errorLine();

    function markRead(openTarget) {
      try {
        const target = readNotification(user.id, notification.id);
        navigate((openTarget && target) || "#/notifications");
      } catch {
        error.textContent = "Could not mark this notification as read. Try again.";
      }
    }

    if (href) title.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      markRead(true);
    });

    row.append(title, element("p", "supporting-text", href ? describeTarget(state, notification, user) : "The linked item is no longer available."),
      element("p", "supporting-text", (notification.read ? "Read · " : "Unread · ") + formatSchedule(notification.createdAt)));
    if (!notification.read) {
      const mark = button("Mark as read", "secondary-action");
      mark.addEventListener("click", () => markRead(false));
      row.append(mark);
    }
    row.append(error);
    list.append(row);
  }
  if (!list.childElementCount) list.append(element("li", "card empty-state supporting-text", "No notifications yet."));
  page.append(list);
  return page;
}
