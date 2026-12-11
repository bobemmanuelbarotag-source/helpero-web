import { bookingStatus } from "../domain.js";
import { bookingIdPattern } from "../firebase/bookings.js";
import {
  actionsRow, button, choiceGroup, element, field, link, openDialog, pageHeading, renderMessage, wireForm,
} from "../ui.js";
import { reviewEditRules, reviewTags } from "../validation.js";

const text = value => element("p", "supporting-text", value);
const selected = control => [...control.querySelectorAll("input:checked")].map(item => item.value);

export function mountWorkerRating(target, reviews, workerId, signal) {
  reviews.watchWorker(workerId, items => {
    const mean = items.reduce((total, item) => total + item.stars, 0) / items.length;
    target.textContent = items.length ? mean.toFixed(1) + " / 5 · " + (items.length === 50 ? "latest 50 reviews" :
      items.length + (items.length === 1 ? " review" : " reviews")) : "No reviews yet.";
  }, () => { target.textContent = "Rating unavailable."; }, signal);
}

function reviewForm(container, previous, save) {
  const form = element("form", "access-form");
  const fields = {
    stars: choiceGroup(form, "stars", "Your rating", [1, 2, 3, 4, 5], { radio: true, selected: previous?.stars }),
    tags: choiceGroup(form, "tags", "Compliments (optional)", reviewTags, { selected: previous?.tags }),
    comment: field(form, "comment", "Comment (optional)", { multiline: true, maxLength: 1000, value: previous?.comment ?? "" }),
  };
  form.append(text("Review photos are available in the browser demo."));
  wireForm(form, fields, () => ({ stars: Number(selected(fields.stars)[0]), tags: selected(fields.tags), comment: fields.comment.value }),
    reviewEditRules, button(previous ? "Save changes" : "Submit review", "action", "submit"), save, { sequential: false });
  container.append(form);
}

export function mountWorkerReviews(container, reviews, profiles, workerId, { user, signal }) {
  const section = element("section", "card flow-card shared-reviews");
  const rating = text("Loading rating…");
  const entries = element("div", "records");
  section.append(element("h2", "", "Reviews"), rating, entries);
  container.append(section);
  mountWorkerRating(rating, reviews, workerId, signal);
  let observers;
  signal.addEventListener("abort", () => observers?.abort(), { once: true });
  reviews.watchWorker(workerId, items => {
    observers?.abort();
    observers = new AbortController();
    entries.replaceChildren(...items.map(item => {
      const card = element("article", "card flow-card");
      const author = element("h3", "", "Client");
      profiles.watchProfile(item.clientId, record => { author.textContent = record?.displayName || "Client"; },
        () => {}, observers.signal);
      card.append(author, element("p", "status-pill", item.stars + " / 5"));
      if (item.comment) card.append(element("p", "", item.comment));
      if (item.tags.length) card.append(text(item.tags.join(" · ")));
      if (item.reply) card.append(element("h4", "", "Worker reply"), element("p", "", item.reply));
      if (user.role === "worker" && user.id === workerId) {
        const control = button(item.reply ? "Edit reply" : "Reply to review", "secondary-action");
        control.addEventListener("click", () => {
          const body = element("div");
          const reply = field(body, "review-reply", "Reply", { multiline: true, maxLength: 400, value: item.reply });
          openDialog({ title: "Reply to review", body, cancelText: "Back", confirmText: "Save reply",
            onConfirm: () => signal.aborted ? undefined : reviews.reply(item.id, user, reply.value) });
        });
        card.append(control);
        if (item.reply) {
          const remove = button("Remove reply", "secondary-action");
          remove.addEventListener("click", () => openDialog({
            title: "Remove reply", body: text("Remove your reply from this review?"), cancelText: "Back", confirmText: "Remove reply",
            onConfirm: () => signal.aborted ? undefined : reviews.reply(item.id, user, ""),
          }));
          card.append(remove);
        }
      }
      return card;
    }));
  }, () => entries.replaceChildren(text("Could not load reviews.")), signal);
}

export function renderSharedReview(reviews, bookings, { bookingId: id }, { user, signal }) {
  const back = { text: "Back to bookings", href: "#/bookings" };
  if (!bookingIdPattern.test(id)) return renderMessage("Review unavailable", "Open a completed booking to leave a review.", back);
  const page = pageHeading("Review booking", { text: "Back to booking", href: "#/booking/" + id });
  const card = element("section", "card flow-card shared-reviews");
  card.append(text("Loading booking…"));
  page.append(card);
  let previous;
  let canReview = false;
  let loaded = false;
  let watching = false;
  let editing = false;
  let displayed;
  function show() {
    if (!canReview || !loaded) return;
    if (!previous || editing) {
      if (displayed === "form") return;
      displayed = "form";
      card.replaceChildren();
      reviewForm(card, previous, async values => {
        if (signal.aborted) return;
        await reviews.save(id, user, values, editing);
        editing = false;
        displayed = undefined;
        if (previous) show();
      });
      return;
    }
    displayed = undefined;
    card.replaceChildren(element("h2", "", "Your review"), element("p", "status-pill", previous.stars + " / 5"));
    if (previous.comment) card.append(element("p", "", previous.comment));
    if (previous.tags.length) card.append(text(previous.tags.join(" · ")));
    if (previous.reply) card.append(element("h3", "", "Worker reply"), element("p", "", previous.reply));
    const edit = button("Edit review", "secondary-action");
    edit.addEventListener("click", () => { editing = true; show(); });
    card.append(actionsRow(edit, link("Back to booking", "#/booking/" + id, "secondary-action")));
  }
  const unavailable = () => {
    canReview = false;
    displayed = undefined;
    card.replaceChildren(text("Only your completed bookings can be reviewed."));
  };
  bookings.watchBooking(id, booking => {
    if (!booking || booking.clientId !== user.id || booking.status !== bookingStatus.completed) { unavailable(); return; }
    canReview = true;
    if (!watching) {
      watching = true;
      reviews.watchReview(id, receipt => { previous = receipt; loaded = true; show(); },
        () => card.replaceChildren(text("Could not load this review.")), signal);
    }
    show();
  }, unavailable, signal);
  return page;
}
