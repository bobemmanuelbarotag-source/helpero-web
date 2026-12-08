import { forgetImage, imageMetadata } from "./media.js";
import { categories, categoryMatches } from "./data/categories.js";
import { activeUser, readState, updateState } from "./store.js";
import { province } from "./data/locations.js";
import {
  accountRules, bookingRules, bookingTimestamp, messageRules, reviewRules, taskRules, firstError, idRules, isRole, loginRules, normalizeEmail, normalizeMobile, profileRules, signupRules,
} from "./validation.js";

export class InputError extends Error {
  constructor(message, field = null) {
    super(message);
    this.field = field;
  }
}

function validate(values, rules) {
  const issue = firstError(values, rules);
  if (issue) throw new InputError(issue.message, issue.field);
}

const toHex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
const fromHex = hex => Uint8Array.from(hex.match(/../g), byte => Number.parseInt(byte, 16));

async function deriveVerifier(password, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const result = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600_000, salt: fromHex(salt) }, key, 256,
  );
  return toHex(new Uint8Array(result));
}

export async function createCredential(password) {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  return { salt, credentialVerifier: await deriveVerifier(password, salt) };
}

function requireSignedOut(state) {
  if (activeUser(state)) throw new InputError("Log out before switching accounts.");
}

function requireStep(state, userId, step) {
  const user = activeUser(state);
  if (user?.id !== userId || user.setupStep !== step) {
    throw new InputError("This setup step is no longer available for the active account.");
  }
  return user;
}

export async function signup(role, values, signal) {
  if (!isRole(role)) throw new InputError("Choose a valid role.");
  const current = readState();
  requireSignedOut(current);
  validate(values, signupRules(current.users));
  const credential = await createCredential(values.password);
  signal?.throwIfAborted();

  updateState(state => {
    requireSignedOut(state);
    validate(values, signupRules(state.users));
    const user = {
      id: crypto.randomUUID(), role, name: values.name.trim(),
      email: normalizeEmail(values.email), phone: normalizeMobile(values.phone),
      ...credential, about: "", location: "", skillIds: [], preferredCategoryIds: [],
      avatarRef: null, verificationStatus: "Unverified", termsAccepted: false,
      setupStep: role === "worker" ? "profile" : "id",
    };
    state.users.push(user);
    state.activeUserId = user.id;
  });
  return "#/setup";
}

export async function login(role, values, signal) {
  if (!isRole(role)) throw new InputError("Choose a valid role.");
  validate(values, loginRules);
  const current = readState();
  requireSignedOut(current);
  const user = current.users.find(account => account.role === role &&
    account.credentialVerifier && account.email === normalizeEmail(values.email));

  const verifier = user && await deriveVerifier(values.password, user.salt);
  signal?.throwIfAborted();
  if (!user || verifier !== user.credentialVerifier) {
    throw new InputError("Incorrect email or password for this role.", "password");
  }
  return updateState(state => {
    requireSignedOut(state);
    const latest = state.users.find(account => account.id === user.id);
    if (latest?.credentialVerifier !== user.credentialVerifier) {
      throw new InputError("Account details changed. Try signing in again.");
    }
    state.activeUserId = latest.id;
    return latest.setupStep === "done" ? "#/home" : "#/setup";
  });
}

export function saveWorkerSetup(userId, values) {
  validate(values, profileRules);
  updateState(state => {
    const user = requireStep(state, userId, "profile");
    if (user.role !== "worker") throw new InputError("Worker setup requires a worker account.");
    user.skillIds = [...new Set(values.skills)];
    user.location = [values.street.trim(), values.barangay, values.municipality, province].join(", ");
    user.setupStep = "id";
  });
}

export function agreeToTerms(userId, { skipped, id, accepted }) {
  if (accepted !== true) throw new InputError("Accept the terms to finish setup.");
  if (!skipped) validate(id, idRules);
  updateState(state => {
    const user = requireStep(state, userId, "id");
    if (!skipped) {
      user.verificationStatus = "Pending verification";
      user.verificationSubmission = { idType: id.idType, submittedAt: new Date().toISOString() };
    }
    user.termsAccepted = true;
    user.setupStep = "complete";
  });
}

export function finishSetup(userId) {
  updateState(state => {
    const user = requireStep(state, userId, "complete");
    if (!user.termsAccepted) throw new InputError("Accept the terms to finish setup.");
    user.setupStep = "done";
  });
}

export function logout(userId) {
  updateState(state => {
    if (state.activeUserId !== userId) throw new InputError("The active account changed.");
    state.activeUserId = null;
  });
}

export const bookingStatus = Object.freeze({
  pending: "Pending Confirmation",
  active: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
  declined: "Declined",
});

const clientTransitions = { [bookingStatus.pending]: [bookingStatus.cancelled] };
const workerTransitions = {
  [bookingStatus.pending]: [bookingStatus.active, bookingStatus.declined],
  [bookingStatus.active]: [bookingStatus.completed, bookingStatus.cancelled],
};

function requireMember(state, userId, role) {
  const user = activeUser(state);
  if (!user || user.id !== userId || user.setupStep !== "done" || !user.termsAccepted ||
    (role && user.role !== role)) {
    throw new InputError("This action is unavailable for the active account.");
  }
  return user;
}

export function directoryWorkers(state, categoryId) {
  return state.users.filter(user => user.role === "worker" && user.setupStep === "done" &&
    user.termsAccepted && user.skillIds.length > 0 && (!categoryId || categoryMatches(user, categoryId)));
}

export function workerCategories(worker) {
  return categories.filter(category => categoryMatches(worker, category.id));
}

export function reviewsForWorker(state, workerId) {
  return state.reviews.filter(review => review.workerId === workerId);
}

export function workerRating(state, workerId) {
  const reviews = reviewsForWorker(state, workerId);
  if (!reviews.length) return "0.0";
  return (reviews.reduce((sum, review) => sum + review.stars, 0) / reviews.length).toFixed(1);
}

export function ownsItem(record, user) {
  return user.role === "client" ? record.clientId === user.id : record.workerId === user.id;
}

export function availableTransitions(booking, user) {
  if (!ownsItem(booking, user)) return [];
  const options = user.role === "worker" ? workerTransitions : clientTransitions;
  return options[booking.status] ?? [];
}

export function canReview(state, booking, user) {
  return user.role === "client" && ownsItem(booking, user) && booking.status === bookingStatus.completed &&
    !state.reviews.some(review => review.bookingId === booking.id);
}

export function findConversation(state, clientId, workerId, categoryId) {
  return state.conversations.find(item =>
    item.clientId === clientId && item.workerId === workerId && item.categoryId === categoryId);
}

function getOrCreateConversation(state, clientId, workerId, categoryId) {
  const existing = findConversation(state, clientId, workerId, categoryId);
  if (existing) return existing;
  const conversation = { id: crypto.randomUUID(), clientId, workerId, categoryId };
  state.conversations.push(conversation);
  return conversation;
}

function requireWorkerService(state, workerId, categoryId) {
  const worker = directoryWorkers(state, categoryId).find(item => item.id === workerId);
  if (!worker || !categories.some(category => category.id === categoryId)) {
    throw new InputError("This worker is unavailable for the selected service.");
  }
}

export function openWorkerConversation(clientId, workerId, categoryId) {
  return updateState(state => {
    requireMember(state, clientId, "client");
    requireWorkerService(state, workerId, categoryId);
    return getOrCreateConversation(state, clientId, workerId, categoryId).id;
  });
}

function addMessage(state, conversationId, senderId, text, sentAt, imageRef) {
  state.messages.push({ id: crypto.randomUUID(), conversationId, senderId, text, sentAt, imageRef });
}

function notify(state, recipientId, kind, targetId, createdAt = new Date().toISOString(), targetType = "booking") {
  state.notifications.unshift({
    id: crypto.randomUUID(), recipientId, kind, targetType,
    targetId, read: false, createdAt,
  });
}

function serviceTerms(values) {
  return {
    description: values.description.trim(),
    address: [values.street.trim(), values.barangay, values.municipality, province].join(", "),
    scheduledAt: new Date(bookingTimestamp(values.date, values.time)).toISOString(),
    ratePHP: Number(values.rate),
    paymentMethod: values.payment,
  };
}

export function createBooking(clientId, workerId, categoryId, bookingId, values) {
  return updateState(state => {
    const client = requireMember(state, clientId, "client");
    requireWorkerService(state, workerId, categoryId);
    const existing = state.bookings.find(item => item.id === bookingId);
    if (existing) {
      if (existing.clientId === clientId && existing.workerId === workerId && existing.categoryId === categoryId) return existing.id;
      throw new InputError("This booking confirmation is no longer available.");
    }
    validate(values, bookingRules);
    const category = categories.find(item => item.id === categoryId);
    const booking = {
      id: bookingId, clientId: client.id, workerId, categoryId,
      ...serviceTerms(values),
      status: bookingStatus.pending,
      createdAt: new Date().toISOString(),
    };
    const duplicate = state.bookings.some(item => item.clientId === clientId && item.workerId === workerId &&
      item.categoryId === categoryId && item.scheduledAt === booking.scheduledAt && item.address === booking.address &&
      item.description === booking.description && item.ratePHP === booking.ratePHP && item.paymentMethod === booking.paymentMethod &&
      [bookingStatus.pending, bookingStatus.active].includes(item.status));
    if (duplicate) throw new InputError("This request already exists. Open Bookings to view it.");

    const conversation = getOrCreateConversation(state, clientId, workerId, categoryId);
    state.bookings.unshift(booking);
    addMessage(state, conversation.id, clientId, "I sent you a booking request for " + category.label + ".", booking.createdAt);
    notify(state, workerId, "booking-request", bookingId, booking.createdAt);
    return bookingId;
  });
}

const transitionKinds = {
  [bookingStatus.active]: "booking-accepted",
  [bookingStatus.completed]: "booking-completed",
  [bookingStatus.cancelled]: "booking-cancelled",
  [bookingStatus.declined]: "booking-declined",
};

export function transitionBooking(userId, bookingId, nextStatus) {
  updateState(state => {
    const user = requireMember(state, userId);
    const booking = state.bookings.find(item => item.id === bookingId);
    if (!booking || !availableTransitions(booking, user).includes(nextStatus)) {
      throw new InputError("This action is unavailable for the booking’s current status.");
    }
    booking.status = nextStatus;
    const recipientId = user.role === "client" ? booking.workerId : booking.clientId;
    notify(state, recipientId, transitionKinds[nextStatus], booking.id);
  });
}

export function submitReview(clientId, bookingId, values, photoRefs) {
  validate(values, reviewRules);
  if (photoRefs.length !== values.photos.length) throw new InputError("Select the review photos again.", "photos");
  updateState(state => {
    const user = requireMember(state, clientId, "client");
    const booking = state.bookings.find(item => item.id === bookingId);
    if (!booking || !canReview(state, booking, user)) throw new InputError("This booking cannot be reviewed.");
    saveImageMetadata(state, photoRefs);
    state.reviews.unshift({
      id: crypto.randomUUID(), bookingId, clientId, workerId: booking.workerId,
      stars: values.stars, tags: [...new Set(values.tags)], comment: values.comment.trim(),
      photoRefs, createdAt: new Date().toISOString(),
    });
    notify(state, booking.workerId, "booking-reviewed", bookingId);
  });
}

export function sendBookingMessage(userId, conversationId, values, imageRef) {
  validate(values, messageRules);
  if (Boolean(values.photo) !== Boolean(imageRef)) throw new InputError("Select the sample image again.", "photo");
  updateState(state => {
    const user = requireMember(state, userId);
    const conversation = state.conversations.find(item => item.id === conversationId);
    if (!conversation || !ownsItem(conversation, user)) throw new InputError("This conversation is unavailable.");
    if (imageRef) saveImageMetadata(state, [imageRef]);
    const sentAt = new Date().toISOString();
    addMessage(state, conversationId, user.id, values.message.trim(), sentAt, imageRef);
    const recipientId = user.role === "client" ? conversation.workerId : conversation.clientId;
    notify(state, recipientId, "chat-message", conversationId, sentAt, "conversation");
  });
}

export function notificationRoute(state, notification, user) {
  if (notification.recipientId !== user.id) return null;
  if (notification.targetType === "booking") {
    const booking = state.bookings.find(item => item.id === notification.targetId);
    return booking && ownsItem(booking, user) ? "#/booking/" + booking.id : null;
  }
  if (notification.targetType === "task") {
    const task = state.tasks.find(item => item.id === notification.targetId);
    return task && canViewTask(state, task, user) ? "#/task/" + task.id : null;
  }
  if (notification.targetType === "conversation") {
    const conversation = state.conversations.find(item => item.id === notification.targetId);
    return conversation && ownsItem(conversation, user) ? "#/chat/" + conversation.id : null;
  }
  if (notification.targetType === "verification") {
    return notification.targetId === user.id ? "#/verify" : null;
  }
  return null;
}

export function readNotification(userId, notificationId) {
  return updateState(state => {
    const user = requireMember(state, userId);
    const notification = state.notifications.find(item => item.id === notificationId && item.recipientId === userId);
    if (!notification) throw new InputError("This notification is unavailable.");
    const href = notificationRoute(state, notification, user);
    notification.read = true;
    return href;
  });
}



export const taskStatus = Object.freeze({ open: "Open", accepted: "Accepted" });

export function taskApplications(state, taskId) {
  return state.applications.filter(item => item.taskId === taskId);
}

export function canViewTask(state, task, user) {
  if (user.role === "client") return task.clientId === user.id;
  return categoryMatches(user, task.categoryId) ||
    state.applications.some(item => item.taskId === task.id && item.workerId === user.id);
}

export function matchingOpenTasks(state, worker) {
  return state.tasks.filter(task => task.status === taskStatus.open && categoryMatches(worker, task.categoryId));
}

export function postTask(clientId, taskId, values) {
  return updateState(state => {
    requireMember(state, clientId, "client");
    const existing = state.tasks.find(task => task.id === taskId);
    if (existing) {
      if (existing.clientId === clientId) return existing.id;
      throw new InputError("This task confirmation is no longer available.");
    }

    validate(values, taskRules);
    const task = {
      id: taskId,
      clientId,
      categoryId: values.category,
      ...serviceTerms(values),
      status: taskStatus.open,
      acceptedWorkerId: null,
      createdAt: new Date().toISOString(),
    };
    state.tasks.unshift(task);
    for (const worker of directoryWorkers(state, task.categoryId)) {
      notify(state, worker.id, "task-open", task.id, task.createdAt, "task");
    }
    return task.id;
  });
}

export function applyForTask(workerId, taskId) {
  updateState(state => {
    const worker = requireMember(state, workerId, "worker");
    const task = state.tasks.find(item => item.id === taskId);
    if (!task || task.status !== taskStatus.open || !categoryMatches(worker, task.categoryId)) {
      throw new InputError("This task is unavailable for your skills or has already been filled.");
    }
    const applicants = taskApplications(state, task.id);
    if (applicants.some(item => item.workerId === workerId)) {
      throw new InputError("You already applied for this task.");
    }
    const appliedAt = new Date().toISOString();
    state.applications.push({ taskId: task.id, workerId, appliedAt });
    notify(state, task.clientId, "task-application", task.id, appliedAt, "task");
  });
}

export function hireApplicant(clientId, taskId, workerId) {
  return updateState(state => {
    requireMember(state, clientId, "client");
    const task = state.tasks.find(item => item.id === taskId && item.clientId === clientId);
    if (!task) throw new InputError("This task is unavailable for the active account.");

    const existing = state.bookings.find(item => item.taskId === task.id);
    if (task.status === taskStatus.accepted && task.acceptedWorkerId === workerId &&
      existing?.workerId === workerId && existing.clientId === clientId) return existing.id;
    if (task.status !== taskStatus.open || existing) throw new InputError("This task has already been filled.");

    const applicants = taskApplications(state, task.id);
    if (!applicants.some(item => item.workerId === workerId)) {
      throw new InputError("Choose a worker who applied for this task.");
    }

    const { categoryId, description, address, scheduledAt, ratePHP, paymentMethod } = task;
    const createdAt = new Date().toISOString();
    const booking = {
      id: crypto.randomUUID(), taskId: task.id, clientId, workerId, categoryId,
      description, address, scheduledAt, ratePHP, paymentMethod,
      status: bookingStatus.active, createdAt,
    };
    task.status = taskStatus.accepted;
    task.acceptedWorkerId = workerId;
    state.bookings.unshift(booking);
    getOrCreateConversation(state, clientId, workerId, categoryId);
    for (const applicant of applicants) {
      if (applicant.workerId === workerId) {
        notify(state, workerId, "task-hired", booking.id, createdAt);
      } else {
        notify(state, applicant.workerId, "task-filled", task.id, createdAt, "task");
      }
    }
    return booking.id;
  });
}


function saveImageMetadata(state, refs) {
  if (!refs.length) return;
  state.imageMetadata ??= {};
  for (const ref of refs) {
    const metadata = imageMetadata(ref);
    if (!metadata) throw new InputError("Select the sample image again.");
    state.imageMetadata[ref] = metadata;
  }
}

function deleteImageMetadata(state, refs) {
  if (!state.imageMetadata) return;
  for (const ref of refs) delete state.imageMetadata[ref];
}

export function saveAccount(userId, values, nextAvatarRef) {
  const replaced = updateState(state => {
    const user = requireMember(state, userId);
    validate(values, accountRules(state.users, user));
    user.name = values.name.trim();
    user.email = normalizeEmail(values.email);
    user.phone = normalizeMobile(values.phone);
    user.about = values.about.trim();
    user.location = values.location.trim();
    const categoryField = user.role === "worker" ? "skillIds" : "preferredCategoryIds";
    user[categoryField] = [...new Set(values.services)];

    if (nextAvatarRef === undefined) return null;
    if (nextAvatarRef) saveImageMetadata(state, [nextAvatarRef]);
    const old = user.avatarRef;
    user.avatarRef = nextAvatarRef;
    if (old && old !== nextAvatarRef) {
      deleteImageMetadata(state, [old]);
      return old;
    }
    return null;
  });
  if (replaced) forgetImage(replaced);
}

export function submitIdVerification(userId, values, refs) {
  validate(values, idRules);
  if (refs.length !== 3) throw new InputError("Select all three sample images again.");

  const replaced = updateState(state => {
    const user = requireMember(state, userId);
    saveImageMetadata(state, refs);
    const old = user.verificationSubmission?.imageRefs ?? [];
    deleteImageMetadata(state, old);
    const submittedAt = new Date().toISOString();
    user.verificationStatus = "Pending verification";
    user.verificationSubmission = { idType: values.idType, submittedAt, imageRefs: refs };
    notify(state, user.id, "verification-submitted", user.id, submittedAt, "verification");
    return old;
  });
  for (const ref of replaced) forgetImage(ref);
}

export function markAllNotificationsRead(userId) {
  updateState(state => {
    const user = requireMember(state, userId);
    for (const notification of state.notifications) {
      if (notification.recipientId === user.id) notification.read = true;
    }
  });
}

