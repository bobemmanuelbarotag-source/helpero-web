import {
  collection, doc, limit, orderBy, query, serverTimestamp, where,
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";
import { bookingStatus, InputError } from "../domain.js";
import { reviewEditRules, reviewReplyRules } from "../validation.js";
import { bookingIdPattern } from "./bookings.js";
import { changeShared, record, rows, validateShared, watch } from "./shared-records.js";

export function createReviewRepository(db) {
  const reviews = collection(db, "reviews");
  const ref = id => doc(reviews, id);
  const watchBy = (field, uid, onData, fail, signal) =>
    watch(query(reviews, where(field, "==", uid), orderBy("createdAt", "desc"), limit(50)), rows, onData, fail, signal);
  return {
    watchReview(id, onData, fail, signal) { watch(ref(id), record, onData, fail, signal); },
    watchWorker(uid, onData, fail, signal) { watchBy("workerId", uid, onData, fail, signal); },
    watchMember(user, onData, fail, signal) { watchBy(user.role + "Id", user.id, onData, fail, signal); },
    save(id, user, values, edit = false) {
      if (!bookingIdPattern.test(id) || user.role !== "client") throw new InputError("This review is unavailable.");
      validateShared(values, reviewEditRules);
      if (values.comment.trim().length > 1000) throw new InputError("Keep the comment under 1000 characters.", "comment");
      const details = { stars: values.stars, tags: [...new Set(values.tags)], comment: values.comment.trim(), updatedAt: serverTimestamp() };
      return changeShared(db, async tx => {
        const previous = (await tx.get(ref(id))).data();
        if (previous) {
          if (previous.clientId !== user.id) throw new InputError("This review is unavailable.");
          if (edit) tx.update(ref(id), details);
          return;
        }
        if (edit) throw new InputError("This review is unavailable.");
        const booking = (await tx.get(doc(db, "bookings", id))).data();
        if (booking?.clientId !== user.id || booking.status !== bookingStatus.completed) {
          throw new InputError("Only completed bookings can be reviewed.");
        }
        tx.set(ref(id), { ...details, clientId: user.id, workerId: booking.workerId,
          createdAt: serverTimestamp(), reply: "", repliedAt: null });
      }, true);
    },
    reply(id, user, value) {
      if (!bookingIdPattern.test(id) || user.role !== "worker") throw new InputError("This review is unavailable.");
      const reply = value.trim();
      if (reply) validateShared({ reply }, reviewReplyRules);
      return changeShared(db, async tx => {
        const previous = (await tx.get(ref(id))).data();
        if (previous?.workerId !== user.id) throw new InputError("Only the assigned worker can reply.");
        tx.update(ref(id), { reply, repliedAt: reply ? serverTimestamp() : null, updatedAt: serverTimestamp() });
      });
    },
  };
}
