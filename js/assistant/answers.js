import { categories, categoryLabel } from "../data/categories.js";
import { faqs, supportContact } from "../data/faqs.js";
import { availableTransitions, bookingStatus, canReview, directoryWorkers, isVerified, ownsItem } from "../domain.js";
import { activeUser } from "../store.js";
import { formatCompactRate, formatSchedule } from "../ui.js";

const bookings = { text: "View bookings", href: "#/bookings" };
const home = { text: "Back to dashboard", href: "#/home" };
const faq = { text: "Read the FAQ", href: "#/faq" };
const services = { text: "Browse services", href: "#/home" };
const verify = { text: "Verify my ID", href: "#/verify" };

const serviceTopics = new Map(categories.map(cat => ["service." + cat.id, cat.id]));

const statusNotes = {
  [bookingStatus.pending]: "Waiting for the worker to respond.",
  [bookingStatus.confirmed]: "The booking is confirmed and scheduled.",
  [bookingStatus.onTheWay]: "The worker is on the way to the service address.",
  [bookingStatus.arrived]: "The worker has arrived at the service address.",
  [bookingStatus.active]: "The job is currently in progress.",
  [bookingStatus.awaitingConfirmation]: "The worker marked the job finished and is waiting for client confirmation.",
  [bookingStatus.completed]: "Both parties confirmed the booking is complete.",
  [bookingStatus.disputed]: "A problem was reported on this booking and is awaiting resolution.",
  [bookingStatus.declined]: "The worker declined the request.",
  [bookingStatus.cancelled]: "The booking was cancelled.",
  [bookingStatus.expired]: "The request expired before it started.",
};

const actionNames = {
  [bookingStatus.confirmed]: "confirm",
  [bookingStatus.onTheWay]: "mark on the way",
  [bookingStatus.arrived]: "mark arrived",
  [bookingStatus.active]: "start",
  [bookingStatus.awaitingConfirmation]: "mark finished",
  [bookingStatus.completed]: "confirm completion",
  [bookingStatus.declined]: "decline",
  [bookingStatus.cancelled]: "cancel",
};

function answer(text, links = [], choices = [], actions = []) {
  return { text, choices, links, actions };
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
  const transitions = availableTransitions(booking, user);
  const options = transitions.map(status => actionNames[status]).filter(Boolean);
  const links = [{ text: "View booking", href: "#/booking/" + encodeURIComponent(booking.id) }];
  const actions = [];
  if (transitions.includes(bookingStatus.cancelled)) {
    actions.push({ type: "cancel-booking", bookingId: booking.id, label: "Cancel this booking" });
  }
  if (canReview(state, booking, user)) {
    links.push({ text: "Rate and review", href: "#/review/" + encodeURIComponent(booking.id) });
  }
  const guidance = options.length
    ? " You can " + options.join(" or ") + " it."
    : "";
  const detail = statusNotes[booking.status] ?? "";
  const prefix = state.connectedBookings ? "Your saved booking · " : "Your booking in this tab · ";
  return answer(prefix + bookingLabel(booking) + ". " + detail + guidance, links, [], actions);
}

function bookingResults(state, user, pendingOnly) {
  if (pendingOnly && user.role !== "worker") {
    return answer("Incoming requests are for workers. Open Bookings to see the requests you have sent.",
      [{ ...bookings, text: "My bookings" }]);
  }
  const eligible = state.bookings.filter(booking => ownsItem(booking, user) &&
    (!pendingOnly || booking.status === bookingStatus.pending));
  if (!eligible.length) {
    const subject = pendingOnly ? "pending booking requests" : "bookings";
    const source = state.connectedBookings ? "" : " in this tab";
    return answer("You have no " + subject + source + ".",
      user.role === "client" ? [bookings, services] : [bookings]);
  }
  if (eligible.length === 1) return bookingAnswer(eligible[0], state, user);

  const choices = eligible
    .sort((a, b) => Date.parse(b.scheduledAt) - Date.parse(a.scheduledAt))
    .slice(0, 3)
    .map(booking => ({ bookingId: booking.id, pendingOnly, label: bookingLabel(booking) }));
  return answer("Which booking would you like to check?", [{ ...bookings, text: "All bookings" }], choices);
}

function cancelActionAnswer(state, user) {
  const cancellable = state.bookings
    .filter(b => ownsItem(b, user) && availableTransitions(b, user).includes(bookingStatus.cancelled))
    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
  if (!cancellable.length) {
    return answer("You don't have any active or pending bookings that can be cancelled right now.", [bookings]);
  }
  const actions = cancellable.slice(0, 3).map(b => ({
    type: "cancel-booking",
    bookingId: b.id,
    label: `Cancel ${categoryLabel(b.categoryId)} (${formatSchedule(b.scheduledAt)})`,
  }));
  return answer(
    cancellable.length === 1
      ? `You can cancel your ${categoryLabel(cancellable[0].categoryId)} booking right here:`
      : "Choose which booking you'd like to cancel right here:",
    [bookings],
    [],
    actions,
  );
}

function quickBookActionAnswer(state, user, categoryId = null) {
  if (user.role !== "client") {
    return answer("Booking workers is available in Client mode. Switch to Client from the header to book a helper.", [home]);
  }
  if (!isVerified(user)) {
    return answer("Verify your ID first before booking a worker. Once approved, you can book right here or from the directory.", [verify]);
  }
  const workers = directoryWorkers(state, categoryId).filter(w => w.id !== user.id);
  if (!workers.length) {
    const label = categoryId ? categoryLabel(categoryId) : "that service";
    return answer(
      `No verified workers are currently listed for ${label}. You can post a task right here so local helpers can apply.`,
      [services],
      [],
      [{ type: "quick-post", categoryId: categoryId || "", label: "Post a task now" }],
    );
  }
  const top = workers.slice(0, 2);
  const actions = top.map(w => ({
    type: "quick-book",
    workerId: w.id,
    categoryId: categoryId || w.skillIds[0],
    label: `Book ${w.name}${w.hourlyRatePHP != null ? " (" + formatCompactRate(w.hourlyRatePHP) + ")" : ""}`,
  }));
  return answer(
    categoryId
      ? `I found ${workers.length} verified ${workers.length === 1 ? "worker" : "workers"} for ${categoryLabel(categoryId)}. Book right here or browse the full list:`
      : `Choose a verified worker to book right here, or browse all ${categories.length} services:`,
    [{ text: categoryId ? "View all " + categoryLabel(categoryId) : "Browse all workers", href: categoryId ? "#/workers/" + categoryId : "#/workers/all" }],
    [],
    actions,
  );
}

function quickPostActionAnswer(user, categoryId = "") {
  if (user.role !== "client") {
    return answer("Posting a task is available in Client mode. As a worker, you can browse open tasks on the Task board.", [{ text: "Open task board", href: "#/tasks" }]);
  }
  if (!isVerified(user)) {
    return answer("Verify your ID first before posting a task.", [verify]);
  }
  return answer(
    "You can post a task directly from here and notify local workers right away.",
    [{ text: "Open full Post a task form", href: categoryId ? "#/post?category=" + encodeURIComponent(categoryId) : "#/post" }],
    [],
    [{ type: "quick-post", categoryId, label: "Post a task now" }],
  );
}

function supportHandoffAnswer() {
  return answer(
    `Need a human? Reach HELPERO Support at ${supportContact.email} or call ${supportContact.phone} (${supportContact.hours}), or submit a support ticket right here.`,
    [
      { text: "Email support", href: "mailto:" + supportContact.email },
      { text: "Call support", href: "tel:" + supportContact.phoneHref },
      { text: "Help & Tickets", href: "#/faq" },
    ],
    [],
    [{ type: "contact-support", label: "Submit a support ticket" }],
  );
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
    return answer(
      `Clients can browse workers for ${categoryLabel(categoryId)}. As a worker, check the Task board for matching leads.`,
      [{ text: "Open task board", href: "#/tasks" }, home],
    );
  }
  const category = categoryLabel(categoryId);
  const workers = directoryWorkers(state, categoryId).filter(w => w.id !== user.id);
  if (!workers.length) {
    const actions = isVerified(user)
      ? [{ type: "quick-post", categoryId, label: `Post a ${category} task now` }]
      : [];
    return answer(
      `No verified workers list ${category} right now. You can post a task so local helpers can apply, or browse other services.`,
      [{ text: "Post a task", href: "#/post?category=" + encodeURIComponent(categoryId) }, services],
      [],
      actions,
    );
  }
  const actions = isVerified(user)
    ? workers.slice(0, 2).map(w => ({
        type: "quick-book",
        workerId: w.id,
        categoryId,
        label: `Quick book ${w.name}${w.hourlyRatePHP != null ? " (" + formatCompactRate(w.hourlyRatePHP) + ")" : ""}`,
      }))
    : [];
  return answer(
    `Suggested service · ${category} (${workers.length} verified ${workers.length === 1 ? "worker" : "workers"} available). Browse workers or quick-book below.`,
    [{ text: "View workers", href: "#/workers/" + categoryId }],
    [],
    actions,
  );
}

function faqAnswer(entry, user) {
  const links = {
    book: [services],
    cancel: [bookings],
    cash: [bookings],
    fees: [services, bookings],
    refunds: [bookings],
    hire: [{ text: "View posted tasks", href: "#/home" }],
    account: [{ text: "Open profile", href: "#/profile" }],
    verification: [verify],
    safety: [verify],
    disputes: [bookings],
    report: [{ text: "Open messages", href: "#/messages" }],
    attachment: [{ text: "Open messages", href: "#/messages" }],
  };
  const actions = [];
  if (entry.id === "refunds" || entry.id === "disputes" || entry.id === "report") {
    actions.push({ type: "contact-support", label: "Contact support" });
  }
  const clientOnly = ["book", "hire"].includes(entry.id);
  if (user.role === "worker" && clientOnly) {
    return answer("For clients · " + entry.answer, [home, faq], [], actions);
  }
  return answer(entry.answer, [...(links[entry.id] ?? []), faq], [], actions);
}

export function resolveAnswer(prediction, state, mountedUser) {
  const user = assistantMember(state, mountedUser);
  if (!user) return unavailable();

  const label = prediction?.label;
  if (label === "booking.status") return bookingResults(state, user, false);
  if (label === "booking.requests") return bookingResults(state, user, true);
  if (label === "action.cancel") return cancelActionAnswer(state, user);
  if (label === "action.book") return quickBookActionAnswer(state, user);
  if (label === "action.post") return quickPostActionAnswer(user);
  if (label === "action.support") return supportHandoffAnswer();

  const categoryId = serviceTopics.get(label);
  if (categoryId) return serviceAnswer(categoryId, state, user);

  const entry = faqs.find(item => label === "faq." + item.id);
  if (entry) return faqAnswer(entry, user);

  return answer(
    "Choose a topic to check bookings, find any of our 15 services, take quick actions, or reach human support.",
    [bookings, faq],
    [],
    [{ type: "contact-support", label: "Contact support" }],
  );
}
