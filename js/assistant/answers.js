import { categoryLabel } from "../data/categories.js";
import { faqs } from "../data/faqs.js";
import { availableTransitions, bookingStatus, canReview, directoryWorkers, ownsItem } from "../domain.js";
import { activeUser } from "../store.js";
import { formatSchedule } from "../ui.js";

const bookings = { text: "View bookings", href: "#/bookings" };
const home = { text: "Back to dashboard", href: "#/home" };
const faq = { text: "Read the FAQ", href: "#/faq" };
const services = { text: "Browse services", href: "#/home" };
const serviceTopics = new Map([
  ["service.plumbing", "plumbing"],
  ["service.house-cleaning", "house-cleaning"],
  ["service.baby-sitting", "baby-sitting"],
]);
const statusNotes = {
  [bookingStatus.pending]: "Waiting for the worker to respond.",
  [bookingStatus.active]: "The booking has been accepted.",
  [bookingStatus.completed]: "The worker marked the booking complete.",
  [bookingStatus.declined]: "The worker declined the request.",
  [bookingStatus.cancelled]: "The booking was cancelled.",
};
const actions = {
  [bookingStatus.active]: "accept",
  [bookingStatus.declined]: "decline",
  [bookingStatus.completed]: "mark complete",
  [bookingStatus.cancelled]: "cancel",
};

function answer(text, links = [], choices = []) {
  return { text, choices, links };
}

export function assistantMember(state, mountedUser) {
  const user = activeUser(state);
  if (user && user.id === mountedUser?.id && user.role === mountedUser.role &&
    ["client", "worker"].includes(user.role) && user.setupStep === "done" && user.termsAccepted === true) {
    return user;
  }
  return null;
}

const unavailable = () => answer("The assistant is unavailable for this account.", [home, faq]);
const missingBooking = () => answer("That booking is no longer available here.", [bookings]);

function bookingLabel(booking) {
  return [categoryLabel(booking.categoryId), formatSchedule(booking.scheduledAt), booking.status].join(" · ");
}

function bookingAnswer(booking, state, user) {
  const options = availableTransitions(booking, user).map(status => actions[status]);
  const links = [{ text: "View booking", href: "#/booking/" + encodeURIComponent(booking.id) }];
  if (canReview(state, booking, user)) {
    links.push({ text: "Rate and review", href: "#/review/" + encodeURIComponent(booking.id) });
  }
  const guidance = options.length
    ? " Open the booking to " + options.join(" or ") + " it."
    : "";
  const detail = statusNotes[booking.status];
  return answer("Your booking in this tab · " + bookingLabel(booking) + ". " + detail + guidance, links);
}

function bookingResults(state, user, pendingOnly) {
  if (pendingOnly && user.role !== "worker") {
    return answer("Incoming requests are for workers. Open Bookings to see the requests you have sent.",
      [{ ...bookings, text: "My bookings" }]);
  }
  const eligible = state.bookings.filter(booking => ownsItem(booking, user) &&
    (!pendingOnly || booking.status === bookingStatus.pending));
  if (!eligible.length) {
    return answer(pendingOnly ? "You have no pending booking requests in this tab." : "You have no bookings in this tab.",
      user.role === "client" ? [bookings, services] : [bookings]);
  }
  if (eligible.length === 1) return bookingAnswer(eligible[0], state, user);

  const choices = eligible
    .sort((a, b) => Date.parse(b.scheduledAt) - Date.parse(a.scheduledAt))
    .slice(0, 3)
    .map(booking => ({ bookingId: booking.id, pendingOnly, label: bookingLabel(booking) }));
  return answer("Which booking would you like to check?", [{ ...bookings, text: "All bookings" }], choices);
}

export function resolveBookingChoice(choice, state, mountedUser) {
  const user = assistantMember(state, mountedUser);
  if (!user) return unavailable();
  if (!choice?.bookingId || (choice.pendingOnly && user.role !== "worker")) return missingBooking();
  const booking = state.bookings.find(item => item.id === choice.bookingId && ownsItem(item, user));
  if (!booking || (choice.pendingOnly && booking.status !== bookingStatus.pending)) return missingBooking();
  return bookingAnswer(booking, state, user);
}

function serviceAnswer(categoryId, state, user) {
  if (user.role !== "client") {
    return answer("Clients can browse workers by service. Your dashboard shows matching leads and booking requests.", [home]);
  }
  const category = categoryLabel(categoryId);
  if (!directoryWorkers(state, categoryId).length) {
    return answer("No workers list " + category + " in this demo. You can post a task or browse other services.",
      [{ text: "Post a task", href: "#/post" }, services]);
  }
  return answer("Suggested service · " + category + ". Browse workers who list this skill.",
    [{ text: "View workers", href: "#/workers/" + categoryId }]);
}

function faqAnswer(entry, user) {
  const links = {
    book: [services],
    cancel: [bookings],
    cash: [bookings],
    hire: [{ text: "View posted tasks", href: "#/home" }],
    account: [{ text: "Open profile", href: "#/profile" }],
    attachment: [{ text: "Open messages", href: "#/messages" }],
  };
  const clientOnly = ["book", "hire"].includes(entry.id);
  if (user.role === "worker" && clientOnly) {
    return answer("For clients · " + entry.answer, [home, faq]);
  }
  return answer(entry.answer, [...links[entry.id], faq]);
}

export function resolveAnswer(prediction, state, mountedUser) {
  const user = assistantMember(state, mountedUser);
  if (!user) return unavailable();

  const label = prediction?.label;
  if (label === "booking.status") return bookingResults(state, user, false);
  if (label === "booking.requests") return bookingResults(state, user, true);
  const categoryId = serviceTopics.get(label);
  if (categoryId) return serviceAnswer(categoryId, state, user);
  const entry = faqs.find(item => label === "faq." + item.id);
  if (entry) return faqAnswer(entry, user);
  return answer("Choose a topic to check bookings, find a service, or get help using HELPERO.", [bookings, faq]);
}
