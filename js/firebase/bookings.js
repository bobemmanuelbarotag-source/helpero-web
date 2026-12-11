import {
  collection, doc, limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp, where,
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";
import { availableTransitions, bookingStatus as status, InputError, paymentStatus } from "../domain.js";
import {
  bookingRules, bookingTimestamp, counterOfferRules, disputeRules, firstError, reasonRules, rescheduleRules,
} from "../validation.js";
import { isListedWorker } from "./profiles.js";

const hour = 3600000;
const day = 24 * hour;
const blocking = [status.pending, status.confirmed, status.onTheWay, status.arrived, status.active];
const negotiable = [status.pending, status.confirmed];
export const bookingIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function check(values, rules) {
  const issue = firstError(values, rules);
  if (issue) throw new InputError(issue.message, issue.field);
}

function schedule(values, rules) {
  check(values, rules);
  const start = bookingTimestamp(values.date, values.time);
  return { start, end: start + Number(values.duration) * hour, rateCents: Math.round(Number(values.rate) * 100) };
}

function interval(id, booking) {
  return booking && blocking.includes(booking.status) ? { id, start: booking.start, end: booking.end } : null;
}

function daysFor(window) {
  if (!window) return [];
  const first = Math.floor((window.start + 8 * hour) / day);
  const last = Math.floor((window.end - 1 + 8 * hour) / day);
  return first === last ? [first] : [first, last];
}

export function expirationAction(booking, now = Date.now()) {
  if (booking.status === status.pending && now >= Math.min(booking.start, booking.termsAt.toMillis() + 48 * hour)) return "expire";
  if (booking.status === status.confirmed && now >= booking.end + 2 * hour) return "expire";
  if (booking.status === status.awaitingConfirmation && now >= booking.finishedAt.toMillis() + 72 * hour) return "auto-complete";
  return null;
}

function participant(booking, user) {
  return booking[user.role + "Id"] === user.id;
}

export function createBookingRepository(db) {
  const bookings = collection(db, "bookings");
  const bookingRef = id => doc(bookings, id);
  const profileRef = uid => doc(db, "profiles", uid);

  async function reservations(tx, id, previous, next) {
    const oldWindow = interval(id, previous);
    const newWindow = interval(id, next);
    if (oldWindow?.start === newWindow?.start && oldWindow?.end === newWindow?.end) return [];
    const oldDays = daysFor(oldWindow);
    const newDays = daysFor(newWindow);
    return Promise.all([...new Set([...oldDays, ...newDays])].map(async dayKey => {
      const ref = doc(db, "workerAvailability", next.workerId, "days", String(dayKey));
      const snapshot = await tx.get(ref);
      const entries = (snapshot.data()?.entries ?? []).filter(entry => entry.id !== id);
      let position = -1;
      if (newDays.includes(dayKey)) {
        if (entries.some(entry => entry.start < newWindow.end && newWindow.start < entry.end)) {
          throw new InputError("The worker already has a booking overlapping this time. Choose another time.", "time");
        }
        position = entries.findIndex(entry => entry.start > newWindow.start);
        if (position === -1) position = entries.length;
        entries.splice(position, 0, newWindow);
      }
      return { ref, data: { entries, bookingId: id, position } };
    }));
  }

  async function commit(id, actor, action, update) {
    if (!navigator.onLine) throw new InputError("Reconnect before saving a booking.");
    if (!bookingIdPattern.test(id)) throw new InputError("This booking is unavailable.");
    const apply = () => runTransaction(db, async tx => {
        const ref = bookingRef(id);
        const previous = (await tx.get(ref)).data();
        const next = await update(previous, tx);
        if (!next) return id;
        const days = await reservations(tx, id, previous, next);
        const at = Date.now();
        tx.set(ref, {
          ...next, updatedAt: serverTimestamp(), action,
          history: [...(previous?.history ?? []), { action, status: next.status, by: actor.id, at }],
        });
        for (const item of days) tx.set(item.ref, item.data);
        return id;
    });
    try {
      try {
        return await apply();
      } catch (error) {
        if (!["request", "status"].includes(action) ||
            !["already-exists", "permission-denied"].includes(error.code)) throw error;
        return await apply();
      }
    } catch (error) {
      if (error instanceof InputError) throw error;
      if (error.code === "permission-denied") throw new InputError("This booking action is unavailable for your account or the booking has changed.");
      throw new InputError("Could not save the booking. Check the connection and try again.");
    }
  }

  function listen(ref, parse, onData, onError, signal) {
    if (signal.aborted) return;
    const stop = onSnapshot(ref, { includeMetadataChanges: true }, snapshot => {
      if (!signal.aborted && !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) onData(parse(snapshot));
    }, error => { if (!signal.aborted) onError(error); });
    signal.addEventListener("abort", stop, { once: true });
  }

  function watchList(user, onData, onError, signal) {
    listen(query(bookings, where(user.role + "Id", "==", user.id), orderBy("createdAt", "desc"), limit(50)),
      results => results.docs.map(item => ({ ...item.data(), id: item.id })), onData, onError, signal);
  }

  return {
    watchList,
    async stageHired(tx, id, actor, taskId, task, address, application) {
      const { clientId, categoryId, description, start, end, paymentMethod } = task;
      const next = {
        clientId, workerId: application.workerId, categoryId, description, start, end, paymentMethod,
        municipality: task.municipality, barangay: address.barangay, street: address.street,
        rateCents: application.rateCents, taskId, status: status.confirmed, paymentStatus: paymentStatus.unpaid,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(), termsAt: serverTimestamp(),
        finishedAt: null, offer: null, issue: null, paymentReference: "", action: "hire",
        history: [{ action: "hire", status: status.confirmed, by: actor.id, at: Date.now() }],
      };
      const days = await reservations(tx, id, undefined, next);
      tx.set(bookingRef(id), next);
      for (const item of days) tx.set(item.ref, item.data);
    },
    watchBooking(id, onData, onError, signal) {
      listen(bookingRef(id), item => item.exists() ? { ...item.data(), id } : null, onData, onError, signal);
    },
    create(id, client, workerId, categoryId, values) {
      return commit(id, client, "request", async (previous, tx) => {
        if (previous) {
          if (previous.clientId === client.id && previous.workerId === workerId && previous.categoryId === categoryId) return null;
          throw new InputError("This booking request ID is already in use.");
        }
        const worker = (await tx.get(profileRef(workerId))).data();
        if (client.role !== "client" || !client.bookingVerified || client.id === workerId ||
          !isListedWorker(worker) || !worker.skillIds.includes(categoryId)) {
          throw new InputError("A verified client and an available, verified worker are required for this service.");
        }
        return {
          clientId: client.id, workerId, categoryId, ...schedule(values, bookingRules),
          description: values.description.trim(), municipality: values.municipality,
          barangay: values.barangay, street: values.street.trim(), paymentMethod: values.payment,
          status: status.pending, paymentStatus: paymentStatus.unpaid, createdAt: serverTimestamp(),
          termsAt: serverTimestamp(), finishedAt: null, offer: null, issue: null, paymentReference: "",
        };
      });
    },
    change(id, user, action, supplied = {}) {
      return commit(id, user, action, async (booking, tx) => {
        if (!booking || !participant(booking, user)) throw new InputError("This booking is unavailable.");
        const { nextStatus, expected, ...values } = supplied;
        if (action === "status" && booking.status === nextStatus) return null;
        if (expected !== undefined && booking.history.length !== expected) {
          throw new InputError("The booking changed while this dialog was open. Review the current details and try again.");
        }
        const expiration = expirationAction(booking);
        if (expiration && action !== expiration) throw new InputError("This booking's response period ended. Refresh and check its status.");
        if (action === "status") {
          if (!availableTransitions(booking, user).includes(nextStatus)) throw new InputError("That status change is no longer available.");
          const stop = [status.cancelled, status.declined].includes(nextStatus);
          if (stop) check(values, reasonRules);
          const finished = nextStatus === status.awaitingConfirmation;
          return {
            ...booking, status: nextStatus,
            offer: stop || nextStatus === status.confirmed ? null : booking.offer,
            issue: stop ? { category: values.reasonCategory, details: (values.reasonNote ?? "").trim() } : booking.issue,
            finishedAt: finished ? serverTimestamp() : booking.finishedAt,
            paymentStatus: stop ? paymentStatus.void : finished ? paymentStatus.pending : booking.paymentStatus,
          };
        }
        if (action === "expire" || action === "auto-complete") {
          if (action !== expiration) return null;
          return action === "expire"
            ? { ...booking, status: status.expired, paymentStatus: paymentStatus.void, offer: null }
            : { ...booking, status: status.completed };
        }
        if (action === "reschedule" && user.role === "client" && negotiable.includes(booking.status)) {
          const terms = schedule(values, rescheduleRules);
          const changed = ["start", "end", "rateCents"].some(field => booking[field] !== terms[field]);
          return { ...booking, ...terms, termsAt: serverTimestamp(), description: values.description.trim(),
            status: changed ? status.pending : booking.status, offer: null };
        }
        if (action === "offer" && negotiable.includes(booking.status)) {
          const terms = schedule(values, counterOfferRules);
          await reservations(tx, id, booking, { ...booking, ...terms });
          return { ...booking, offer: { ...terms, by: user.id, note: values.note.trim() } };
        }
        const offer = booking.offer;
        if (offer && negotiable.includes(booking.status)) {
          if (action === "accept-offer" && offer.by !== user.id) {
            const { start, end, rateCents } = offer;
            if (start <= Date.now()) throw new InputError("The proposed time has already passed.");
            return { ...booking, start, end, rateCents, offer: null, termsAt: serverTimestamp(), status: status.confirmed };
          }
          if ((action === "decline-offer" && offer.by !== user.id) || (action === "withdraw-offer" && offer.by === user.id)) {
            return { ...booking, offer: null };
          }
        }
        if (action === "dispute" && [status.active, status.awaitingConfirmation, status.completed].includes(booking.status)) {
          check(values, disputeRules);
          return { ...booking, offer: null, status: status.disputed, issue: { category: values.category, details: values.details.trim() } };
        }
        if (action === "payment" && [status.awaitingConfirmation, status.completed].includes(booking.status)) {
          if (booking.paymentStatus === paymentStatus.paid) return null;
          const reference = values.reference.trim();
          if (booking.paymentMethod !== "Cash" && reference.length < 3) throw new InputError("Enter the payment reference number.", "reference");
          return { ...booking, paymentStatus: paymentStatus.paid, paymentReference: reference };
        }
        throw new InputError("This action is unavailable for the booking's current status.");
      });
    },
  };
}
