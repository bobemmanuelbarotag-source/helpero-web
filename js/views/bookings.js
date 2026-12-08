import { userById } from "../store.js";
import { avatar } from "./profile.js";
import { categoryLabel } from "../data/categories.js";
import { province } from "../data/locations.js";
import {
  availableTransitions, bookingStatus, canReview, createBooking, directoryWorkers, findConversation,
  ownsItem, submitReview, transitionBooking, workerCategories,
} from "../domain.js";
import { previewImage, releasePreviews, withImages } from "../media.js";
import {
  actionsRow, button, choiceGroup, detailList, element, field, formatRate, formatSchedule,
  link, openDialog, pageHeading, readServiceFields, serviceFields, userName, wireForm,
} from "../ui.js";
import { bookingRules, bookingTimestamp, reviewRules, reviewTags } from "../validation.js";

const bookingsBack = { text: "Back to bookings", href: "#/bookings" };
const bookingPath = id => "#/booking/" + id;
const readChoice = group => group.querySelector("input:checked")?.value ?? "";

function flowForm(page) {
  const form = element("form", "card flow-card flow-form access-form");
  form.noValidate = true;
  page.append(form);
  return form;
}

export function renderBook({ workerId }, { state, user, query, navigate }) {
  const worker = directoryWorkers(state).find(item => item.id === workerId);
  if (!worker) return null;
  const services = workerCategories(worker);
  const categoryId = query.get("category") ?? services[0]?.id;
  if (!services.some(category => category.id === categoryId)) return null;

  const page = pageHeading("Book " + worker.name, {
    text: "Back to worker profile",
    href: "#/worker/" + workerId + "?category=" + encodeURIComponent(categoryId),
  });
  const form = flowForm(page);
  form.append(element("h2", "", categoryLabel(categoryId)), element("p", "supporting-text", province + " · Philippine time"));
  const fields = serviceFields(form);
  const readValues = () => readServiceFields(fields);

  // Keep one ID for this form so replaying its confirmation cannot create another booking.
  const requestId = crypto.randomUUID();
  wireForm(form, fields, readValues, bookingRules, button("Review booking", "action", "submit"), values => {
    openDialog({
      title: "Confirm booking",
      body: detailList([
        ["Worker", worker.name], ["Service", categoryLabel(categoryId)],
        ["Date & time", formatSchedule(new Date(bookingTimestamp(values.date, values.time)).toISOString())],
        ["Service address", [values.street.trim(), values.barangay, values.municipality, province].join(", ")],
        ["Rate", formatRate(Number(values.rate))], ["Payment", values.payment],
      ]),
      cancelText: "Back",
      confirmText: "Confirm booking",
      onConfirm: () => {
        const id = createBooking(user.id, workerId, categoryId, requestId, values);
        return () => navigate(bookingPath(id));
      },
    });
  });
  return page;
}

function otherParty(state, booking, user) {
  return userName(state, user.role === "client" ? booking.workerId : booking.clientId);
}

function statusPill(status) {
  return element("span", [bookingStatus.declined, bookingStatus.cancelled].includes(status)
    ? "status-pill status-terminal" : "status-pill", status);
}

export function renderBookings(_params, { state, user }) {
  const page = pageHeading("Bookings");
  const mine = state.bookings.filter(booking => ownsItem(booking, user));
  const current = new Set([bookingStatus.pending, bookingStatus.active]);
  for (const [title, items, empty] of [
    ["Booking status", mine.filter(item => current.has(item.status)), "No active bookings yet."],
    ["Booking history", mine.filter(item => !current.has(item.status)), "No past bookings yet."],
  ]) {
    const section = element("section", "dashboard-section");
    section.append(element("h2", "", title));
    const list = element("ul", "records");
    if (!items.length) list.append(element("li", "card empty-state supporting-text", empty));
    for (const booking of items) {
      const row = element("li", "card flow-card");
      const identity = element("div", "person-row");
      const other = userById(state, user.role === "client" ? booking.workerId : booking.clientId);
      identity.append(avatar(other),
        link(categoryLabel(booking.categoryId) + " · " + otherParty(state, booking, user), bookingPath(booking.id)));
      row.append(identity,
        element("p", "supporting-text", formatSchedule(booking.scheduledAt)), statusPill(booking.status),
        link("View details", bookingPath(booking.id), "secondary-action"));
      list.append(row);
    }
    section.append(list);
    page.append(section);
  }
  return page;
}

const resultText = {
  [bookingStatus.active]: "Booking accepted",
  [bookingStatus.completed]: "Booking completed",
  [bookingStatus.cancelled]: "Booking cancelled",
  [bookingStatus.declined]: "Booking declined",
};
const transitionLabels = {
  [bookingStatus.active]: "Accept booking",
  [bookingStatus.completed]: "Mark as completed",
  [bookingStatus.cancelled]: "Cancel booking",
  [bookingStatus.declined]: "Decline request",
};

export function renderBookingDetail({ bookingId }, { state, user, navigate }) {
  const booking = state.bookings.find(item => item.id === bookingId && ownsItem(item, user));
  if (!booking) return null;
  const waiting = user.role === "client" ? "Booking request sent" : "Booking request received";
  const page = pageHeading(resultText[booking.status] ?? waiting, bookingsBack);
  const details = element("section", "card flow-card");
  details.append(element("h2", "", categoryLabel(booking.categoryId)), statusPill(booking.status));

  const stage = [bookingStatus.pending, bookingStatus.active, bookingStatus.completed].indexOf(booking.status);
  if (stage >= 0) {
    const progress = element("progress", "booking-progress");
    progress.max = 3;
    progress.value = stage + 1;
    progress.setAttribute("aria-label", "Booking progress");
    details.append(progress);
  }

  const other = otherParty(state, booking, user);
  const otherUser = userById(state, user.role === "client" ? booking.workerId : booking.clientId);
  const identity = element("div", "person-row");
  identity.append(avatar(otherUser), element("strong", "", other));
  details.append(identity);
  details.append(detailList([
    ...(otherUser?.phone ? [["Contact number", otherUser.phone]] : []),
    ["Task instructions", booking.description], ["Date & time (PH)", formatSchedule(booking.scheduledAt)],
    ["Address", booking.address], ["Rate", formatRate(booking.ratePHP)], ["Payment method", booking.paymentMethod],
  ]));

  const controls = actionsRow();
  const conversation = findConversation(state, booking.clientId, booking.workerId, booking.categoryId);
  if (conversation) controls.append(link("Message", "#/chat/" + conversation.id, "secondary-action"));
  for (const status of availableTransitions(booking, user)) {
    const title = transitionLabels[status];
    const control = button(title, [bookingStatus.cancelled, bookingStatus.declined].includes(status) ? "secondary-action" : "action");
    control.addEventListener("click", () => openDialog({
      title: title + "?",
      body: element("p", "supporting-text", "The other party will receive a booking update."),
      cancelText: "Back",
      confirmText: title,
      onConfirm: () => {
        transitionBooking(user.id, booking.id, status);
        return () => navigate(bookingPath(booking.id));
      },
    }));
    controls.append(control);
  }
  if (canReview(state, booking, user)) controls.append(link("Rate and review", "#/review/" + booking.id, "action"));
  const review = state.reviews.find(item => item.bookingId === booking.id);
  if (review) details.append(element("p", "supporting-text", "Review submitted · " + review.stars + " / 5"));
  if (controls.childElementCount) details.append(controls);
  page.append(details);
  return page;
}

export function renderReview({ bookingId }, { state, user, navigate }) {
  const booking = state.bookings.find(item => item.id === bookingId);
  if (!booking || !canReview(state, booking, user)) return null;
  const page = pageHeading("Rate and review", { text: "Back to booking", href: bookingPath(booking.id) });
  const form = flowForm(page);
  const identity = element("div", "person-row");
  identity.append(avatar(userById(state, booking.workerId)), element("h2", "", otherParty(state, booking, user)));
  form.append(identity, element("p", "supporting-text", categoryLabel(booking.categoryId)));
  const fields = {
    stars: choiceGroup(form, "stars", "Your rating", [1, 2, 3, 4, 5], { radio: true }),
    tags: choiceGroup(form, "tags", "What went well?", reviewTags),
    comment: field(form, "comment", "Review comment (optional)", { multiline: true, rows: 3 }),
    photos: field(form, "photos", "Sample photos (optional, up to four)", { type: "file", multiple: true, accept: "image/*" }),
  };
  const previews = element("div", "photo-grid");
  const removePhotos = button("Remove selected photos", "secondary-action");
  removePhotos.hidden = true;
  form.append(previews, removePhotos);
  removePhotos.addEventListener("click", () => {
    fields.photos.value = "";
    fields.photos.dispatchEvent(new Event("change", { bubbles: true }));
    fields.photos.focus();
  });
  fields.photos.addEventListener("change", () => {
    removePhotos.hidden = !fields.photos.files.length;
    releasePreviews(previews);
    previews.replaceChildren(...Array.from(fields.photos.files).slice(0, 4)
      .filter(file => file.type.startsWith("image/")).map((file, index) => previewImage(file, "Selected photo " + (index + 1))));
  });

  const readValues = () => ({
    stars: Number(readChoice(fields.stars)),
    tags: Array.from(fields.tags.querySelectorAll("input:checked"), input => input.value),
    comment: fields.comment.value, photos: Array.from(fields.photos.files),
  });
  // Review fields are optional except for stars. They remain independently editable.
  const submit = button("Submit review", "action", "submit");
  wireForm(form, fields, readValues, reviewRules, submit, values => {
    openDialog({
      title: "Submit review?",
      body: element("p", "supporting-text", "Send your " + values.stars + "-star review for this completed booking."),
      cancelText: "Back",
      confirmText: "Submit review",
      onConfirm: () => {
        withImages(values.photos, refs => submitReview(user.id, booking.id, values, refs));
        return () => navigate(bookingPath(booking.id), true);
      },
    });
  }, { sequential: false });
  page.append(link("Skip for now", bookingPath(booking.id), "back-link"));
  return page;
}




