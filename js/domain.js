import { forgetImage, forgetImages, imageMetadata } from "./media.js";
import { categories, categoryMatches } from "./data/categories.js";
import { activeUser, readState, updateState } from "./store.js";
import { formatAddress, province } from "./data/locations.js";
import {
  accountRules, applicationRules, bookingRules, bookingTimestamp, changePasswordRules, counterOfferRules,
  disputeRules, firstError, forgotPasswordRules, guestContactRules, idRules, isAuthRole, isRole, loginRules, messageRules,
  normalizeEmail, normalizeMobile, portfolioItemRules, profileRules, reasonRules, reportRules,
  rescheduleRules, resetPasswordRules, reviewEditRules, reviewReplyRules, reviewRules, savedAddressRules,
  signupRules, supportTicketRules, taskEditRules, taskRules, weekDays,
} from "./validation.js";

export class InputError extends Error {
  constructor(message, field = null, code = null) {
    super(message);
    this.field = field;
    this.code = code;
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

export function isVerified(user) {
  return user?.verificationStatus === "Verified";
}

function requireVerified(user, action) {
  if (!isVerified(user)) {
    throw new InputError(
      "Your ID must be verified before you can " + action + ". Open ID verification from your profile.",
      null,
      "UNVERIFIED",
    );
  }
}

function requireAdmin(state, userId) {
  const user = activeUser(state);
  if (!user || user.id !== userId || !user.roles.includes("admin")) {
    throw new InputError("Administrator access is required for this action.");
  }
  return user;
}

export async function signup(role, values, signal) {
  if (!isRole(role)) throw new InputError("Choose a valid role.");
  const current = readState();
  requireSignedOut(current);
  validate(values, signupRules(current.users, { targetRole: role }));

  const email = normalizeEmail(values.email);
  const existing = current.users.find(account => account.email && normalizeEmail(account.email) === email);

  if (existing) {
    // Allow the same person to add the second role under their existing email after verifying password.
    const verifier = existing.credentialVerifier && await deriveVerifier(values.password, existing.salt);
    signal?.throwIfAborted();
    if (!verifier || verifier !== existing.credentialVerifier) {
      throw new InputError(
        "This email already has a " + existing.roles[0] + " account. Enter your existing password to add the " + role + " role, or log in and switch roles from your profile.",
        "password",
      );
    }
    return updateState(state => {
      requireSignedOut(state);
      const latest = state.users.find(account => account.id === existing.id);
      if (!latest || latest.status === "deactivated") {
        throw new InputError("Account details changed. Try again.");
      }
      if (!latest.roles.includes(role)) latest.roles.push(role);
      latest.role = role;
      state.activeUserId = latest.id;
      if (role === "worker" && !latest.workerSetupDone) {
        latest.setupStep = "profile";
        return "#/setup";
      }
      return latest.setupStep === "done" && latest.termsAccepted ? "#/home" : "#/setup";
    });
  }

  const credential = await createCredential(values.password);
  signal?.throwIfAborted();

  updateState(state => {
    requireSignedOut(state);
    validate(values, signupRules(state.users, { targetRole: role }));
    const user = {
      id: crypto.randomUUID(),
      role,
      roles: [role],
      status: "active",
      deactivatedAt: null,
      name: values.name.trim(),
      email,
      phone: normalizeMobile(values.phone),
      ...credential,
      about: "",
      address: { street: "", barangay: "", municipality: "", province },
      location: "",
      savedAddresses: [],
      skillIds: [],
      preferredCategoryIds: [],
      hourlyRatePHP: null,
      availability: { days: [], startTime: "08:00", endTime: "17:00", note: "" },
      serviceAreaMunicipalities: [],
      yearsExperience: null,
      certifications: [],
      portfolio: [],
      workerSetupDone: false,
      avatarRef: null,
      verificationStatus: "Unverified",
      verificationSubmission: null,
      termsAccepted: false,
      setupStep: role === "worker" ? "profile" : "id",
    };
    state.users.push(user);
    state.activeUserId = user.id;
  });
  return "#/setup";
}

export async function login(role, values, signal, { addRoleIfMissing = false, reactivate = false } = {}) {
  if (!isAuthRole(role)) throw new InputError("Choose a valid role.");
  validate(values, loginRules);
  const current = readState();
  requireSignedOut(current);

  const email = normalizeEmail(values.email);
  const user = current.users.find(account =>
    account.credentialVerifier && account.email && normalizeEmail(account.email) === email);

  const verifier = user && await deriveVerifier(values.password, user.salt);
  signal?.throwIfAborted();
  if (!user || verifier !== user.credentialVerifier) {
    throw new InputError("Incorrect email or password.", "password");
  }

  if (user.status === "deactivated" && !reactivate) {
    throw new InputError(
      "This account is currently deactivated. Reactivate it to sign back in.",
      null,
      "ACCOUNT_DEACTIVATED",
    );
  }

  const hasRole = user.roles.includes(role);
  if (!hasRole) {
    if (role === "admin" || user.roles.includes("admin")) {
      throw new InputError("Incorrect email or password for this role.", "password");
    }
    if (!addRoleIfMissing) {
      throw new InputError(
        "This email is registered as a " + user.roles.join(" / ") + ". You can add the " + role + " role to this account or sign in as " + user.roles[0] + ".",
        null,
        "ROLE_NOT_ENABLED",
      );
    }
  }

  return updateState(state => {
    requireSignedOut(state);
    const latest = state.users.find(account => account.id === user.id);
    if (latest?.credentialVerifier !== user.credentialVerifier) {
      throw new InputError("Account details changed. Try signing in again.");
    }
    if (latest.status === "deactivated") {
      latest.status = "active";
      latest.deactivatedAt = null;
    }
    if (!latest.roles.includes(role)) {
      latest.roles.push(role);
    }
    latest.role = role;
    state.activeUserId = latest.id;

    if (role === "admin") return "#/admin/verifications";
    if (role === "worker" && !latest.workerSetupDone) {
      latest.setupStep = "profile";
      return "#/setup";
    }
    return latest.setupStep === "done" && latest.termsAccepted ? "#/home" : "#/setup";
  });
}

export function requestPasswordReset(values) {
  validate(values, forgotPasswordRules);
  const email = normalizeEmail(values.email);
  return updateState(state => {
    const user = state.users.find(account =>
      account.credentialVerifier && account.email && normalizeEmail(account.email) === email);
    if (!user) {
      throw new InputError("No account found with that email address.", "email");
    }
    // Invalidate previous unused reset tokens for this account.
    for (const token of state.passwordResets) {
      if (token.userId === user.id && !token.used) token.used = true;
    }
    const randomNum = crypto.getRandomValues(new Uint32Array(1))[0] % 900000;
    const code = String(100000 + randomNum);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    state.passwordResets.unshift({
      id: crypto.randomUUID(),
      userId: user.id,
      email,
      code,
      expiresAt,
      used: false,
      createdAt: new Date().toISOString(),
    });
    return { email, code, expiresAt };
  });
}

export async function resetPassword(emailInput, values, signal) {
  const email = normalizeEmail(emailInput);
  if (!email) throw new InputError("Start a password reset with your email address first.");
  validate(values, resetPasswordRules);

  const current = readState();
  const code = values.code.trim();
  const token = current.passwordResets.find(item =>
    item.email === email && !item.used && item.code === code);
  if (!token) {
    throw new InputError("Invalid reset code. Check the 6-digit code and try again.", "code");
  }
  if (Date.parse(token.expiresAt) < Date.now()) {
    throw new InputError("This reset code has expired. Request a new code.", "code");
  }

  const credential = await createCredential(values.password);
  signal?.throwIfAborted();

  updateState(state => {
    const latestToken = state.passwordResets.find(item => item.id === token.id && !item.used);
    if (!latestToken || Date.parse(latestToken.expiresAt) < Date.now()) {
      throw new InputError("This reset code is no longer valid. Request a new code.", "code");
    }
    const user = state.users.find(account => account.id === latestToken.userId);
    if (!user) throw new InputError("This account is no longer available.");
    user.salt = credential.salt;
    user.credentialVerifier = credential.credentialVerifier;
    latestToken.used = true;
  });
}

export async function changePassword(userId, values, signal) {
  validate(values, changePasswordRules);
  const current = readState();
  const user = requireMemberOrAdmin(current, userId);
  const verifier = await deriveVerifier(values.currentPassword, user.salt);
  signal?.throwIfAborted();
  if (verifier !== user.credentialVerifier) {
    throw new InputError("Current password is incorrect.", "currentPassword");
  }
  const nextCredential = await createCredential(values.newPassword);
  signal?.throwIfAborted();

  updateState(state => {
    const latest = requireMemberOrAdmin(state, userId);
    if (latest.credentialVerifier !== user.credentialVerifier) {
      throw new InputError("Your password was already updated. Try again.");
    }
    latest.salt = nextCredential.salt;
    latest.credentialVerifier = nextCredential.credentialVerifier;
  });
}

function applyWorkerFields(user, values) {
  const address = {
    street: values.street.trim(),
    barangay: values.barangay,
    municipality: values.municipality,
    province,
  };
  user.skillIds = [...new Set(values.skills ?? values.services)];
  user.address = address;
  user.location = formatAddress(address);
  user.about = (values.about ?? "").trim();
  user.hourlyRatePHP = Number(values.hourlyRate);
  user.availability = {
    days: [...new Set(values.availabilityDays)],
    startTime: values.availabilityStart,
    endTime: values.availabilityEnd,
    note: (values.availabilityNote ?? "").trim(),
  };
  user.serviceAreaMunicipalities = [...new Set(values.serviceArea)];
  user.yearsExperience = Number(values.yearsExperience);
  user.certifications = (values.certifications ?? []).map(item => item.trim()).filter(Boolean);
}

export function saveWorkerSetup(userId, values, portfolioEntries = []) {
  validate(values, profileRules);
  updateState(state => {
    const user = requireStep(state, userId, "profile");
    if (!user.roles.includes("worker")) throw new InputError("Worker setup requires a worker role.");
    applyWorkerFields(user, values);
    if (portfolioEntries.length) {
      saveImageMetadata(state, portfolioEntries.map(item => item.imageRef));
      user.portfolio = [
        ...user.portfolio,
        ...portfolioEntries.map(item => ({
          id: crypto.randomUUID(),
          title: item.title.trim(),
          imageRef: item.imageRef,
          createdAt: new Date().toISOString(),
        })),
      ].slice(0, 6);
    }
    user.workerSetupDone = true;
    // If the user already accepted terms as a client before adding worker role, finish immediately!
    user.setupStep = user.termsAccepted ? "done" : "id";
  });
}

export function agreeToTerms(userId, { skipped, id, accepted, imageRefs = [] }) {
  if (accepted !== true) throw new InputError("Accept the terms to finish setup.");
  if (!skipped) {
    validate(id, idRules);
    if (imageRefs.length !== 3) throw new InputError("Select all three verification images again.");
  }
  updateState(state => {
    const user = requireStep(state, userId, "id");
    if (!skipped) {
      saveImageMetadata(state, imageRefs);
      const submittedAt = new Date().toISOString();
      user.verificationStatus = "Pending verification";
      user.verificationSubmission = {
        idType: id.idType,
        submittedAt,
        imageRefs,
        decision: null,
        reviewedAt: null,
        reviewedBy: null,
        rejectionReason: null,
      };
      notify(state, user.id, "verification-submitted", user.id, submittedAt, "verification", user.role);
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

export function switchOrAddRole(userId, nextRole) {
  if (!isRole(nextRole)) throw new InputError("Choose a valid role.");
  return updateState(state => {
    const user = requireMember(state, userId);
    if (!user.roles.includes(nextRole)) {
      user.roles.push(nextRole);
    }
    user.role = nextRole;
    if (nextRole === "worker" && !user.workerSetupDone) {
      user.setupStep = "profile";
      return "#/setup";
    }
    return "#/home";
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
  confirmed: "Confirmed",
  onTheWay: "On the way",
  arrived: "Arrived",
  active: "In progress",
  awaitingConfirmation: "Awaiting Confirmation",
  completed: "Completed",
  disputed: "Disputed",
  cancelled: "Cancelled",
  declined: "Declined",
  expired: "Expired",
});

export const paymentStatus = Object.freeze({
  unpaid: "Unpaid",
  pending: "Pending payment",
  paid: "Paid",
  void: "Void",
});

const clientTransitions = {
  [bookingStatus.pending]: [bookingStatus.cancelled],
  [bookingStatus.confirmed]: [bookingStatus.cancelled],
  [bookingStatus.onTheWay]: [bookingStatus.cancelled],
  [bookingStatus.arrived]: [bookingStatus.cancelled],
  [bookingStatus.active]: [bookingStatus.cancelled],
  [bookingStatus.awaitingConfirmation]: [bookingStatus.completed],
};

const workerTransitions = {
  [bookingStatus.pending]: [bookingStatus.confirmed, bookingStatus.declined],
  [bookingStatus.confirmed]: [bookingStatus.onTheWay, bookingStatus.active, bookingStatus.cancelled],
  [bookingStatus.onTheWay]: [bookingStatus.arrived, bookingStatus.cancelled],
  [bookingStatus.arrived]: [bookingStatus.active, bookingStatus.cancelled],
  [bookingStatus.active]: [bookingStatus.awaitingConfirmation, bookingStatus.cancelled],
};

const blockingStatuses = new Set([
  bookingStatus.pending,
  bookingStatus.confirmed,
  bookingStatus.onTheWay,
  bookingStatus.arrived,
  bookingStatus.active,
]);

export function bookingWindow(booking) {
  const startMs = Date.parse(booking.scheduledAt);
  const durationHours = Number(booking.durationHours) || 2;
  return { startMs, endMs: startMs + durationHours * 3600_000, durationHours };
}

export function isBookingOverdue(booking, now = Date.now()) {
  if (![bookingStatus.onTheWay, bookingStatus.arrived, bookingStatus.active].includes(booking.status)) return false;
  const { endMs } = bookingWindow(booking);
  return Number.isFinite(endMs) && now > endMs + 4 * 3600_000;
}

export function workerBlockingBookings(state, workerId, excludeBookingId = null) {
  return state.bookings.filter(item =>
    item.workerId === workerId &&
    item.id !== excludeBookingId &&
    blockingStatuses.has(item.status));
}

export function findBookingConflict(state, workerId, startMs, durationHours, excludeBookingId = null) {
  const endMs = startMs + durationHours * 3600_000;
  return workerBlockingBookings(state, workerId, excludeBookingId).find(item => {
    const win = bookingWindow(item);
    return startMs < win.endMs && win.startMs < endMs;
  }) ?? null;
}

function phDayAndMinutes(timestampMs) {
  // Asia/Manila is UTC+8 year-round (no DST).
  const ph = new Date(timestampMs + 8 * 3600_000);
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const day = dayNames[ph.getUTCDay()];
  const minutes = ph.getUTCHours() * 60 + ph.getUTCMinutes();
  return { day, minutes };
}

function parseMinutes(hhmm) {
  const [h, m] = String(hhmm || "").split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
}

function validateWorkerSchedule(state, worker, startMs, durationHours, excludeBookingId = null) {
  if (worker?.availability?.days?.length) {
    const { day, minutes: startMin } = phDayAndMinutes(startMs);
    const endMin = startMin + Math.round(durationHours * 60);
    if (!worker.availability.days.includes(day)) {
      throw new InputError(
        `${worker.name} is not available on ${day}. Available days: ${worker.availability.days.join(", ")}.`,
        "date",
      );
    }
    const availStart = parseMinutes(worker.availability.startTime);
    const availEnd = parseMinutes(worker.availability.endTime);
    if (availStart !== null && availEnd !== null && (startMin < availStart || endMin > availEnd)) {
      throw new InputError(
        `${worker.name}'s working hours are ${worker.availability.startTime}–${worker.availability.endTime} (PH time). Choose a time and duration within their schedule.`,
        "time",
      );
    }
  }
  const conflict = findBookingConflict(state, worker.id, startMs, durationHours, excludeBookingId);
  if (conflict) {
    throw new InputError(
      `${worker.name} already has a booking overlapping this time slot. Check their availability calendar and choose another time.`,
      "time",
    );
  }
}

function computeExpiry(createdMs, scheduledMs) {
  return new Date(Math.min(createdMs + 48 * 3600_000, scheduledMs)).toISOString();
}

function appendHistory(booking, label, byName = "System", at = new Date().toISOString()) {
  booking.history ??= [];
  booking.history.push({ at, label, byName });
}

export function reconcileBookingExpirations() {
  const current = readState();
  if (!current?.bookings?.length) return false;
  const now = Date.now();

  const needsUpdate = current.bookings.some(booking => {
    if (booking.status === bookingStatus.pending && Date.parse(booking.expiresAt) < now) return true;
    if (booking.status === bookingStatus.confirmed) {
      const { endMs } = bookingWindow(booking);
      if (Number.isFinite(endMs) && now > endMs + 2 * 3600_000) return true;
    }
    if (booking.status === bookingStatus.awaitingConfirmation && booking.workerCompletedAt) {
      if (now > Date.parse(booking.workerCompletedAt) + 72 * 3600_000) return true;
    }
    return false;
  });

  if (!needsUpdate) return false;

  updateState(state => {
    const nowIso = new Date(now).toISOString();
    for (const booking of state.bookings) {
      if (booking.status === bookingStatus.pending && Date.parse(booking.expiresAt) < now) {
        booking.status = bookingStatus.expired;
        booking.paymentStatus = paymentStatus.void;
        booking.counterOffer = null;
        booking.expirationReason = "Request expired because no confirmation was received in time.";
        appendHistory(booking, "Booking request expired", "System", nowIso);
        notify(state, booking.clientId, "booking-expired", booking.id, nowIso, "booking", "client");
        notify(state, booking.workerId, "booking-expired", booking.id, nowIso, "booking", "worker");
      } else if (booking.status === bookingStatus.confirmed) {
        const { endMs } = bookingWindow(booking);
        if (Number.isFinite(endMs) && now > endMs + 2 * 3600_000) {
          booking.status = bookingStatus.expired;
          booking.paymentStatus = paymentStatus.void;
          booking.counterOffer = null;
          booking.expirationReason = "Scheduled service window passed without starting.";
          appendHistory(booking, "Booking expired past scheduled window", "System", nowIso);
          notify(state, booking.clientId, "booking-expired", booking.id, nowIso, "booking", "client");
          notify(state, booking.workerId, "booking-expired", booking.id, nowIso, "booking", "worker");
        }
      } else if (booking.status === bookingStatus.awaitingConfirmation && booking.workerCompletedAt &&
        now > Date.parse(booking.workerCompletedAt) + 72 * 3600_000) {
        booking.status = bookingStatus.completed;
        booking.clientConfirmedAt = nowIso;
        if (booking.paymentStatus === paymentStatus.unpaid) booking.paymentStatus = paymentStatus.pending;
        appendHistory(booking, "Auto-confirmed complete after 72 hours", "System", nowIso);
        notify(state, booking.clientId, "booking-completed", booking.id, nowIso, "booking", "client");
        notify(state, booking.workerId, "booking-completed", booking.id, nowIso, "booking", "worker");
      }
    }
  });
  return true;
}

function requireMember(state, userId, role) {
  const user = activeUser(state);
  if (!user || user.id !== userId || user.roles.includes("admin") || user.setupStep !== "done" || !user.termsAccepted ||
    (role && user.role !== role)) {
    throw new InputError("This action is unavailable for the active account.");
  }
  return user;
}

function requireMemberOrAdmin(state, userId) {
  const user = activeUser(state);
  if (!user || user.id !== userId || user.setupStep !== "done" || !user.termsAccepted) {
    throw new InputError("This action is unavailable for the active account.");
  }
  return user;
}

export function directoryWorkers(state, categoryId, { includeUnverified = false } = {}) {
  return state.users.filter(user =>
    user.status !== "deactivated" &&
    user.roles.includes("worker") &&
    user.workerSetupDone &&
    user.termsAccepted &&
    user.skillIds.length > 0 &&
    (includeUnverified || isVerified(user)) &&
    (!categoryId || categoryMatches(user, categoryId)));
}

export function workerCategories(worker) {
  return categories.filter(category => categoryMatches(worker, category.id));
}

export function reviewsForWorker(state, workerId) {
  return state.reviews.filter(review => review.workerId === workerId);
}

export function workerRatingStats(state, workerId) {
  const reviews = reviewsForWorker(state, workerId);
  if (!reviews.length) return { average: null, count: 0, label: "New" };
  const average = reviews.reduce((sum, review) => sum + review.stars, 0) / reviews.length;
  return { average, count: reviews.length, label: `${average.toFixed(1)} / 5 (${reviews.length})` };
}

export function workerRating(state, workerId) {
  const stats = workerRatingStats(state, workerId);
  return stats.average === null ? "New" : stats.average.toFixed(1);
}

export function workerRatingLabel(state, workerId) {
  return workerRatingStats(state, workerId).label;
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

export function hasBlocked(user, targetId) {
  return Boolean(user?.blockedUserIds?.includes(targetId));
}

export function isBlockedBetween(state, userIdA, userIdB) {
  const a = state.users.find(u => u.id === userIdA);
  const b = state.users.find(u => u.id === userIdB);
  return hasBlocked(a, userIdB) || hasBlocked(b, userIdA);
}

export function blockUser(userId, targetUserId) {
  if (userId === targetUserId) throw new InputError("You cannot block yourself.");
  updateState(state => {
    const user = requireMember(state, userId);
    const target = state.users.find(u => u.id === targetUserId);
    if (!target) throw new InputError("This account is no longer available.");
    user.blockedUserIds ??= [];
    if (!user.blockedUserIds.includes(targetUserId)) {
      user.blockedUserIds.push(targetUserId);
    }
  });
}

export function unblockUser(userId, targetUserId) {
  updateState(state => {
    const user = requireMember(state, userId);
    user.blockedUserIds = (user.blockedUserIds ?? []).filter(id => id !== targetUserId);
  });
}

export function findConversation(state, clientId, workerId, categoryId) {
  return state.conversations.find(item =>
    item.clientId === clientId && item.workerId === workerId && item.categoryId === categoryId);
}

function getOrCreateConversation(state, clientId, workerId, categoryId) {
  const existing = findConversation(state, clientId, workerId, categoryId);
  if (existing) return existing;
  const conversation = { id: crypto.randomUUID(), clientId, workerId, categoryId, lastReadAtByUser: {} };
  state.conversations.push(conversation);
  return conversation;
}

export function unreadMessageCount(state, conversation, user) {
  const lastRead = conversation.lastReadAtByUser?.[user.id] ?? "";
  return state.messages.filter(msg =>
    msg.conversationId === conversation.id &&
    msg.senderId !== user.id &&
    !msg.deleted &&
    msg.sentAt > lastRead).length;
}

export function totalUnreadMessages(state, user) {
  if (!user || user.role === "admin") return 0;
  return state.conversations
    .filter(thread => ownsItem(thread, user))
    .reduce((sum, thread) => sum + unreadMessageCount(state, thread, user), 0);
}

export function markConversationRead(userId, conversationId) {
  const current = readState();
  const user = current?.users.find(u => u.id === userId);
  const thread = current?.conversations.find(item => item.id === conversationId && user && ownsItem(item, user));
  if (!thread) return;
  const hasUnreadMsgs = unreadMessageCount(current, thread, user) > 0;
  const hasUnreadNotifs = current.notifications.some(n =>
    n.recipientId === userId && n.targetType === "conversation" && n.targetId === conversationId && !n.read);
  if (!hasUnreadMsgs && !hasUnreadNotifs) return;

  updateState(state => {
    const active = requireMember(state, userId);
    const latest = state.conversations.find(item => item.id === conversationId && ownsItem(item, active));
    if (!latest) return;
    latest.lastReadAtByUser ??= {};
    latest.lastReadAtByUser[active.id] = new Date().toISOString();
    for (const notif of state.notifications) {
      if (notif.recipientId === active.id && notif.targetType === "conversation" && notif.targetId === conversationId) {
        notif.read = true;
      }
    }
  });
}

export function conversationRelatedBooking(state, conversation, { exactCategoryOnly = false } = {}) {
  const exact = state.bookings
    .filter(b => b.clientId === conversation.clientId && b.workerId === conversation.workerId && b.categoryId === conversation.categoryId)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  if (exact || exactCategoryOnly) return exact ?? null;
  return state.bookings
    .filter(b => b.clientId === conversation.clientId && b.workerId === conversation.workerId)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0] ?? null;
}

export function conversationRelatedTask(state, conversation) {
  return state.tasks
    .filter(t => t.clientId === conversation.clientId && t.categoryId === conversation.categoryId &&
      (t.status === taskStatus.open || state.applications.some(a => a.taskId === t.id && a.workerId === conversation.workerId)))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0] ?? null;
}

function requireWorkerService(state, workerId, categoryId, clientId = null) {
  if (clientId && clientId === workerId) {
    throw new InputError("You cannot book or message your own worker profile.");
  }
  if (clientId && isBlockedBetween(state, clientId, workerId)) {
    throw new InputError("This action is unavailable because one of you has blocked the other.");
  }
  const worker = directoryWorkers(state, categoryId).find(item => item.id === workerId);
  if (!worker || !categories.some(category => category.id === categoryId)) {
    throw new InputError("This worker is unavailable or not yet verified for the selected service.");
  }
}

export function openWorkerConversation(clientId, workerId, categoryId) {
  return updateState(state => {
    const client = requireMember(state, clientId, "client");
    requireVerified(client, "message a worker");
    requireWorkerService(state, workerId, categoryId, clientId);
    return getOrCreateConversation(state, clientId, workerId, categoryId).id;
  });
}

export function openClientConversation(workerId, taskId) {
  return updateState(state => {
    const worker = requireMember(state, workerId, "worker");
    requireVerified(worker, "message a client");
    const task = state.tasks.find(item => item.id === taskId);
    if (!task || !canViewTask(state, task, worker)) {
      throw new InputError("This task is unavailable.");
    }
    if (isBlockedBetween(state, worker.id, task.clientId)) {
      throw new InputError("Messaging is unavailable because one of you has blocked the other.");
    }
    return getOrCreateConversation(state, task.clientId, worker.id, task.categoryId).id;
  });
}

function addMessage(state, conversationId, senderId, text, sentAt, attachmentRef = null, attachmentMeta = null) {
  const isImage = Boolean(attachmentMeta?.type?.startsWith("image/"));
  state.messages.push({
    id: crypto.randomUUID(),
    conversationId,
    senderId,
    text,
    sentAt,
    imageRef: isImage ? attachmentRef : null,
    attachmentRef: attachmentRef ?? null,
    attachmentName: attachmentMeta?.name ?? "",
    attachmentType: attachmentMeta?.type ?? "",
    attachmentSize: attachmentMeta?.size ?? 0,
    deleted: false,
    deletedAt: null,
  });
}

function notify(state, recipientId, kind, targetId, createdAt = new Date().toISOString(), targetType = "booking", recipientRole = null) {
  state.notifications.unshift({
    id: crypto.randomUUID(),
    recipientId,
    recipientRole,
    kind,
    targetType,
    targetId,
    read: false,
    createdAt,
  });
}

function serviceTerms(values) {
  const durationHours = Number(values.duration ?? 2);
  const ratePHP = Number(values.rate);
  const scheduledMs = bookingTimestamp(values.date, values.time);
  return {
    description: values.description.trim(),
    address: formatAddress({
      street: values.street.trim(),
      barangay: values.barangay,
      municipality: values.municipality,
      province,
    }),
    scheduledAt: new Date(scheduledMs).toISOString(),
    durationHours,
    ratePHP,
    estimatedTotalPHP: Math.round(ratePHP * durationHours * 100) / 100,
    paymentMethod: values.payment,
  };
}

function maybeSaveClientAddress(client, values) {
  if (!values.saveAddress) return;
  const label = (values.saveAddressLabel || "").trim() || "Saved address";
  const nextAddress = {
    id: crypto.randomUUID(),
    label: label.slice(0, 40),
    street: values.street.trim(),
    barangay: values.barangay,
    municipality: values.municipality,
    province,
    isDefault: client.savedAddresses.length === 0,
  };
  const exists = client.savedAddresses.some(item =>
    item.municipality === nextAddress.municipality &&
    item.barangay === nextAddress.barangay &&
    item.street.trim().toLowerCase() === nextAddress.street.toLowerCase());
  if (!exists) {
    client.savedAddresses.push(nextAddress);
    syncClientDefaultLocation(client);
  }
}

export function createBooking(clientId, workerId, categoryId, bookingId, values) {
  return updateState(state => {
    const client = requireMember(state, clientId, "client");
    requireVerified(client, "book a worker");
    requireWorkerService(state, workerId, categoryId, clientId);
    const existing = state.bookings.find(item => item.id === bookingId);
    if (existing) {
      if (existing.clientId === clientId && existing.workerId === workerId && existing.categoryId === categoryId) return existing.id;
      throw new InputError("This booking confirmation is no longer available.");
    }
    validate(values, bookingRules);
    const worker = state.users.find(u => u.id === workerId);
    const terms = serviceTerms(values);
    validateWorkerSchedule(state, worker, Date.parse(terms.scheduledAt), terms.durationHours);

    maybeSaveClientAddress(client, values);
    const category = categories.find(item => item.id === categoryId);
    const createdMs = Date.now();
    const createdAt = new Date(createdMs).toISOString();
    const booking = {
      id: bookingId,
      invoiceNumber: "INV-" + bookingId.slice(0, 8).toUpperCase(),
      clientId: client.id,
      workerId,
      categoryId,
      ...terms,
      status: bookingStatus.pending,
      expiresAt: computeExpiry(createdMs, Date.parse(terms.scheduledAt)),
      paymentStatus: paymentStatus.unpaid,
      paidAt: null,
      paymentReference: "",
      markedPaidBy: null,
      counterOffer: null,
      cancellationReason: null,
      declineReason: null,
      expirationReason: null,
      workerCompletedAt: null,
      clientConfirmedAt: null,
      dispute: null,
      history: [{ at: createdAt, label: "Booking requested", byName: client.name }],
      createdAt,
    };
    const duplicate = state.bookings.some(item => item.clientId === clientId && item.workerId === workerId &&
      item.categoryId === categoryId && item.scheduledAt === booking.scheduledAt && item.address === booking.address &&
      item.description === booking.description && item.ratePHP === booking.ratePHP && item.paymentMethod === booking.paymentMethod &&
      blockingStatuses.has(item.status));
    if (duplicate) throw new InputError("This request already exists. Open Bookings to view it.");

    const conversation = getOrCreateConversation(state, clientId, workerId, categoryId);
    state.bookings.unshift(booking);
    addMessage(state, conversation.id, clientId, "I sent you a booking request for " + category.label + ".", booking.createdAt);
    notify(state, workerId, "booking-request", bookingId, booking.createdAt, "booking", "worker");
    return bookingId;
  });
}

const transitionKinds = {
  [bookingStatus.confirmed]: "booking-accepted",
  [bookingStatus.onTheWay]: "booking-on-the-way",
  [bookingStatus.arrived]: "booking-arrived",
  [bookingStatus.active]: "booking-started",
  [bookingStatus.awaitingConfirmation]: "booking-worker-finished",
  [bookingStatus.completed]: "booking-completed",
  [bookingStatus.cancelled]: "booking-cancelled",
  [bookingStatus.declined]: "booking-declined",
};

const transitionHistoryLabels = {
  [bookingStatus.confirmed]: "Booking confirmed",
  [bookingStatus.onTheWay]: "Worker is on the way",
  [bookingStatus.arrived]: "Worker arrived at service address",
  [bookingStatus.active]: "Job started (In progress)",
  [bookingStatus.awaitingConfirmation]: "Worker marked job finished (awaiting client confirmation)",
  [bookingStatus.completed]: "Client confirmed job completion",
  [bookingStatus.cancelled]: "Booking cancelled",
  [bookingStatus.declined]: "Booking request declined",
};

export function transitionBooking(userId, bookingId, nextStatus, details = {}) {
  updateState(state => {
    const user = requireMember(state, userId);
    if ([bookingStatus.confirmed, bookingStatus.active].includes(nextStatus)) {
      requireVerified(user, "accept a booking");
    }
    const booking = state.bookings.find(item => item.id === bookingId);
    if (!booking || !availableTransitions(booking, user).includes(nextStatus)) {
      throw new InputError("This action is unavailable for the booking’s current status.");
    }

    const now = new Date().toISOString();
    if ([bookingStatus.cancelled, bookingStatus.declined].includes(nextStatus)) {
      validate(details, reasonRules);
      const reasonObj = {
        category: details.reasonCategory,
        note: (details.reasonNote ?? "").trim(),
        byUserId: user.id,
        byRole: user.role,
        byName: user.name,
        at: now,
      };
      if (nextStatus === bookingStatus.cancelled) booking.cancellationReason = reasonObj;
      else booking.declineReason = reasonObj;
      booking.counterOffer = null;
      booking.paymentStatus = paymentStatus.void;
    }

    if (nextStatus === bookingStatus.confirmed) {
      const conflict = findBookingConflict(state, booking.workerId, Date.parse(booking.scheduledAt), booking.durationHours, booking.id);
      if (conflict) {
        throw new InputError("You already have another confirmed booking overlapping this time slot.");
      }
      booking.counterOffer = null;
    }

    if (nextStatus === bookingStatus.awaitingConfirmation) {
      booking.workerCompletedAt = now;
      if (booking.paymentStatus === paymentStatus.unpaid) {
        booking.paymentStatus = paymentStatus.pending;
      }
    }

    if (nextStatus === bookingStatus.completed) {
      booking.clientConfirmedAt = now;
      if (booking.paymentStatus === paymentStatus.unpaid) {
        booking.paymentStatus = paymentStatus.pending;
      }
    }

    booking.status = nextStatus;
    const reasonSuffix = [bookingStatus.cancelled, bookingStatus.declined].includes(nextStatus)
      ? ` (${details.reasonCategory}${details.reasonNote?.trim() ? ": " + details.reasonNote.trim() : ""})`
      : "";
    appendHistory(booking, (transitionHistoryLabels[nextStatus] ?? nextStatus) + reasonSuffix, user.name, now);

    const recipientId = user.role === "client" ? booking.workerId : booking.clientId;
    const recipientRole = user.role === "client" ? "worker" : "client";
    notify(state, recipientId, transitionKinds[nextStatus], booking.id, now, "booking", recipientRole);
  });
}

export function rescheduleBooking(clientId, bookingId, values) {
  validate(values, rescheduleRules);
  updateState(state => {
    const client = requireMember(state, clientId, "client");
    const booking = state.bookings.find(item => item.id === bookingId && item.clientId === client.id);
    if (!booking || ![bookingStatus.pending, bookingStatus.confirmed].includes(booking.status)) {
      throw new InputError("Only pending or confirmed bookings can be edited or rescheduled.");
    }
    const worker = state.users.find(u => u.id === booking.workerId);
    const startMs = bookingTimestamp(values.date, values.time);
    const durationHours = Number(values.duration);
    const ratePHP = Number(values.rate);
    validateWorkerSchedule(state, worker, startMs, durationHours, booking.id);

    const termsChanged = booking.scheduledAt !== new Date(startMs).toISOString() ||
      booking.durationHours !== durationHours ||
      booking.ratePHP !== ratePHP;
    const now = new Date().toISOString();

    booking.description = values.description.trim();
    booking.scheduledAt = new Date(startMs).toISOString();
    booking.durationHours = durationHours;
    booking.ratePHP = ratePHP;
    booking.estimatedTotalPHP = Math.round(ratePHP * durationHours * 100) / 100;
    booking.counterOffer = null;
    booking.expiresAt = computeExpiry(Date.now(), startMs);
    if (booking.status === bookingStatus.confirmed && termsChanged) {
      booking.status = bookingStatus.pending;
      appendHistory(booking, "Rescheduled by client (requires worker re-confirmation)", client.name, now);
    } else {
      appendHistory(booking, "Booking details updated by client", client.name, now);
    }
    notify(state, booking.workerId, "booking-rescheduled", booking.id, now, "booking", "worker");
  });
}

export function proposeCounterOffer(userId, bookingId, values) {
  validate(values, counterOfferRules);
  updateState(state => {
    const user = requireMember(state, userId);
    const booking = state.bookings.find(item => item.id === bookingId && ownsItem(item, user));
    if (!booking || ![bookingStatus.pending, bookingStatus.confirmed].includes(booking.status)) {
      throw new InputError("Counter-offers can only be sent on pending or confirmed bookings.");
    }
    const worker = state.users.find(u => u.id === booking.workerId);
    const startMs = bookingTimestamp(values.date, values.time);
    const durationHours = Number(values.duration);
    const ratePHP = Number(values.rate);
    validateWorkerSchedule(state, worker, startMs, durationHours, booking.id);

    const now = new Date().toISOString();
    booking.counterOffer = {
      id: crypto.randomUUID(),
      proposedById: user.id,
      proposedByRole: user.role,
      proposedByName: user.name,
      scheduledAt: new Date(startMs).toISOString(),
      durationHours,
      ratePHP,
      estimatedTotalPHP: Math.round(ratePHP * durationHours * 100) / 100,
      note: (values.note ?? "").trim(),
      createdAt: now,
    };
    appendHistory(booking, `Counter-offer proposed (${durationHours}h @ ₱${ratePHP}/hr)`, user.name, now);

    const recipientId = user.role === "client" ? booking.workerId : booking.clientId;
    const recipientRole = user.role === "client" ? "worker" : "client";
    notify(state, recipientId, "booking-counter-offer", booking.id, now, "booking", recipientRole);
  });
}

export function respondToCounterOffer(userId, bookingId, decision) {
  if (!["accept", "decline", "withdraw"].includes(decision)) {
    throw new InputError("Choose a valid response.");
  }
  updateState(state => {
    const user = requireMember(state, userId);
    const booking = state.bookings.find(item => item.id === bookingId && ownsItem(item, user));
    if (!booking?.counterOffer) {
      throw new InputError("There is no active counter-offer on this booking.");
    }
    const offer = booking.counterOffer;
    const now = new Date().toISOString();

    if (decision === "withdraw") {
      if (offer.proposedById !== user.id) throw new InputError("Only the sender can withdraw this counter-offer.");
      booking.counterOffer = null;
      appendHistory(booking, "Counter-offer withdrawn", user.name, now);
      return;
    }

    if (offer.proposedById === user.id) {
      throw new InputError("Waiting for the other party to respond to your counter-offer.");
    }

    const recipientId = offer.proposedById;
    const recipientRole = offer.proposedByRole;

    if (decision === "decline") {
      booking.counterOffer = null;
      appendHistory(booking, "Counter-offer declined (original terms kept)", user.name, now);
      notify(state, recipientId, "booking-counter-declined", booking.id, now, "booking", recipientRole);
      return;
    }

    // Accept counter-offer
    if (user.role === "worker") requireVerified(user, "accept a counter-offer");
    const worker = state.users.find(u => u.id === booking.workerId);
    const startMs = Date.parse(offer.scheduledAt);
    validateWorkerSchedule(state, worker, startMs, offer.durationHours, booking.id);

    booking.scheduledAt = offer.scheduledAt;
    booking.durationHours = offer.durationHours;
    booking.ratePHP = offer.ratePHP;
    booking.estimatedTotalPHP = offer.estimatedTotalPHP;
    booking.expiresAt = computeExpiry(Date.now(), startMs);
    booking.counterOffer = null;
    if (booking.status === bookingStatus.pending) {
      booking.status = bookingStatus.confirmed;
    }
    appendHistory(booking, "Counter-offer accepted & booking confirmed", user.name, now);
    notify(state, recipientId, "booking-counter-accepted", booking.id, now, "booking", recipientRole);
  });
}

export function markBookingPaid(userId, bookingId, reference = "") {
  updateState(state => {
    const user = requireMember(state, userId);
    const booking = state.bookings.find(item => item.id === bookingId && ownsItem(item, user));
    if (!booking || ![bookingStatus.awaitingConfirmation, bookingStatus.completed].includes(booking.status)) {
      throw new InputError("Payment can only be recorded once work is finished or completed.");
    }
    if (booking.paymentStatus === paymentStatus.paid) {
      throw new InputError("This booking is already marked as paid.");
    }
    const trimmedRef = reference.trim();
    if (booking.paymentMethod !== "Cash" && trimmedRef.length < 3) {
      throw new InputError(`Enter the ${booking.paymentMethod} reference number (at least 3 characters).`);
    }
    const now = new Date().toISOString();
    booking.paymentStatus = paymentStatus.paid;
    booking.paidAt = now;
    booking.paymentReference = trimmedRef;
    booking.markedPaidBy = user.name;
    appendHistory(booking, `Payment recorded (${booking.paymentMethod}${trimmedRef ? " · Ref " + trimmedRef : ""})`, user.name, now);

    const recipientId = user.role === "client" ? booking.workerId : booking.clientId;
    const recipientRole = user.role === "client" ? "worker" : "client";
    notify(state, recipientId, "booking-paid", booking.id, now, "booking", recipientRole);
  });
}

export function reportBookingProblem(userId, bookingId, values) {
  validate(values, disputeRules);
  updateState(state => {
    const user = requireMember(state, userId);
    const booking = state.bookings.find(item => item.id === bookingId && ownsItem(item, user));
    if (!booking || ![bookingStatus.active, bookingStatus.awaitingConfirmation, bookingStatus.completed].includes(booking.status)) {
      throw new InputError("A problem can be reported on in-progress, awaiting-confirmation, or completed bookings.");
    }
    const now = new Date().toISOString();
    booking.status = bookingStatus.disputed;
    booking.dispute = {
      id: crypto.randomUUID(),
      reportedById: user.id,
      reportedByRole: user.role,
      reportedByName: user.name,
      category: values.category,
      details: values.details.trim(),
      createdAt: now,
      status: "open",
      resolution: null,
      resolvedAt: null,
      resolvedBy: null,
    };
    appendHistory(booking, `Problem reported: ${values.category}`, user.name, now);

    const recipientId = user.role === "client" ? booking.workerId : booking.clientId;
    const recipientRole = user.role === "client" ? "worker" : "client";
    notify(state, recipientId, "booking-disputed", booking.id, now, "booking", recipientRole);
  });
}

export function resolveBookingDispute(userId, bookingId, { outcome, resolutionNote }) {
  if (!["completed", "cancelled"].includes(outcome)) {
    throw new InputError("Choose how to resolve this dispute.");
  }
  const trimmed = (resolutionNote ?? "").trim();
  if (trimmed.length < 5) {
    throw new InputError("Enter a short resolution note (at least 5 characters).");
  }
  updateState(state => {
    const user = requireMember(state, userId);
    const booking = state.bookings.find(item => item.id === bookingId && ownsItem(item, user));
    if (!booking || booking.status !== bookingStatus.disputed || !booking.dispute) {
      throw new InputError("This booking does not have an open dispute.");
    }
    const now = new Date().toISOString();
    booking.status = outcome === "completed" ? bookingStatus.completed : bookingStatus.cancelled;
    if (outcome === "completed") {
      booking.clientConfirmedAt = now;
      if (booking.paymentStatus === paymentStatus.unpaid) booking.paymentStatus = paymentStatus.pending;
    } else {
      booking.paymentStatus = paymentStatus.void;
    }
    booking.dispute = {
      ...booking.dispute,
      status: "resolved",
      resolution: trimmed,
      outcome,
      resolvedAt: now,
      resolvedBy: user.name,
    };
    appendHistory(booking, `Dispute resolved (${booking.status}): ${trimmed}`, user.name, now);

    const recipientId = user.role === "client" ? booking.workerId : booking.clientId;
    const recipientRole = user.role === "client" ? "worker" : "client";
    notify(state, recipientId, "booking-dispute-resolved", booking.id, now, "booking", recipientRole);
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
      id: crypto.randomUUID(),
      bookingId,
      clientId,
      workerId: booking.workerId,
      stars: values.stars,
      tags: [...new Set(values.tags)],
      comment: values.comment.trim(),
      photoRefs,
      editedAt: null,
      workerReply: null,
      reportedByUserIds: [],
      createdAt: new Date().toISOString(),
    });
    notify(state, booking.workerId, "booking-reviewed", bookingId, new Date().toISOString(), "booking", "worker");
  });
}

export function editReview(clientId, reviewId, values) {
  validate(values, reviewEditRules);
  updateState(state => {
    const user = requireMember(state, clientId, "client");
    const review = state.reviews.find(item => item.id === reviewId && item.clientId === user.id);
    if (!review) throw new InputError("This review cannot be edited.");
    review.stars = values.stars;
    review.tags = [...new Set(values.tags)];
    review.comment = values.comment.trim();
    review.editedAt = new Date().toISOString();
  });
}

export async function deleteReview(clientId, reviewId) {
  const removedPhotos = updateState(state => {
    const user = requireMember(state, clientId, "client");
    const idx = state.reviews.findIndex(item => item.id === reviewId && item.clientId === user.id);
    if (idx === -1) throw new InputError("This review cannot be deleted.");
    const [removed] = state.reviews.splice(idx, 1);
    const refs = removed.photoRefs ?? [];
    deleteImageMetadata(state, refs);
    return refs;
  });
  await forgetImages(removedPhotos);
}

export function replyToReview(workerId, reviewId, values) {
  validate(values, reviewReplyRules);
  updateState(state => {
    const worker = requireMember(state, workerId, "worker");
    const review = state.reviews.find(item => item.id === reviewId && item.workerId === worker.id);
    if (!review) throw new InputError("You can only reply to reviews on your own profile.");
    const now = new Date().toISOString();
    review.workerReply = {
      text: values.reply.trim(),
      repliedAt: review.workerReply?.repliedAt ?? now,
      editedAt: review.workerReply ? now : null,
    };
    notify(state, review.clientId, "review-replied", review.workerId, now, "worker", "client");
  });
}

export function deleteReviewReply(workerId, reviewId) {
  updateState(state => {
    const worker = requireMember(state, workerId, "worker");
    const review = state.reviews.find(item => item.id === reviewId && item.workerId === worker.id);
    if (!review?.workerReply) throw new InputError("No reply to remove.");
    review.workerReply = null;
  });
}

export function reportReview(userId, reviewId, values) {
  validate(values, reportRules);
  updateState(state => {
    const user = requireMember(state, userId);
    const review = state.reviews.find(item => item.id === reviewId);
    if (!review) throw new InputError("This review is no longer available.");
    if (review.clientId === user.id) throw new InputError("You cannot report your own review.");
    review.reportedByUserIds ??= [];
    if (review.reportedByUserIds.includes(user.id)) {
      throw new InputError("You already reported this review.");
    }
    review.reportedByUserIds.push(user.id);
    state.reports ??= [];
    state.reports.unshift({
      id: crypto.randomUUID(),
      targetType: "review",
      targetId: review.id,
      reportedUserId: review.clientId,
      reporterId: user.id,
      category: values.category,
      details: values.details.trim(),
      createdAt: new Date().toISOString(),
    });
  });
}

export function sendBookingMessage(userId, conversationId, values, attachmentRef = null) {
  validate(values, messageRules);
  if (Boolean(values.photo) !== Boolean(attachmentRef)) throw new InputError("Select the attachment again.", "photo");
  updateState(state => {
    const user = requireMember(state, userId);
    const conversation = state.conversations.find(item => item.id === conversationId);
    if (!conversation || !ownsItem(conversation, user)) throw new InputError("This conversation is unavailable.");
    const recipientId = user.role === "client" ? conversation.workerId : conversation.clientId;
    if (isBlockedBetween(state, user.id, recipientId)) {
      throw new InputError("Messaging is unavailable because one of you has blocked the other.");
    }
    let meta = null;
    if (attachmentRef) {
      saveImageMetadata(state, [attachmentRef]);
      meta = imageMetadata(attachmentRef);
    }
    const sentAt = new Date().toISOString();
    addMessage(state, conversationId, user.id, values.message.trim(), sentAt, attachmentRef, meta);
    conversation.lastReadAtByUser ??= {};
    conversation.lastReadAtByUser[user.id] = sentAt;

    // Coalesce unread chat notifications per conversation to prevent notification flooding.
    const recipientRole = user.role === "client" ? "worker" : "client";
    const existingIdx = state.notifications.findIndex(item =>
      item.recipientId === recipientId &&
      item.kind === "chat-message" &&
      item.targetType === "conversation" &&
      item.targetId === conversationId &&
      !item.read);
    if (existingIdx !== -1) {
      const [existing] = state.notifications.splice(existingIdx, 1);
      existing.createdAt = sentAt;
      existing.messageCount = (existing.messageCount || 1) + 1;
      existing.recipientRole = recipientRole;
      state.notifications.unshift(existing);
    } else {
      notify(state, recipientId, "chat-message", conversationId, sentAt, "conversation", recipientRole);
      state.notifications[0].messageCount = 1;
    }
  });
}

export async function deleteMessage(userId, messageId) {
  const removedRef = updateState(state => {
    const user = requireMember(state, userId);
    const msg = state.messages.find(item => item.id === messageId && item.senderId === user.id);
    if (!msg || msg.deleted) throw new InputError("This message cannot be deleted.");
    const ref = msg.attachmentRef || msg.imageRef;
    msg.deleted = true;
    msg.deletedAt = new Date().toISOString();
    msg.text = "";
    msg.imageRef = null;
    msg.attachmentRef = null;
    msg.attachmentName = "";
    msg.attachmentType = "";
    msg.attachmentSize = 0;
    if (ref) deleteImageMetadata(state, [ref]);
    return ref;
  });
  if (removedRef) await forgetImage(removedRef);
}

export function reportConversation(userId, conversationId, values) {
  validate(values, reportRules);
  updateState(state => {
    const user = requireMember(state, userId);
    const conversation = state.conversations.find(item => item.id === conversationId && ownsItem(item, user));
    if (!conversation) throw new InputError("This conversation is unavailable.");
    const reportedUserId = user.role === "client" ? conversation.workerId : conversation.clientId;
    state.reports ??= [];
    state.reports.unshift({
      id: crypto.randomUUID(),
      targetType: "conversation",
      targetId: conversation.id,
      reportedUserId,
      reporterId: user.id,
      category: values.category,
      details: values.details.trim(),
      createdAt: new Date().toISOString(),
    });
  });
}

export function notificationVisibleTo(notification, user) {
  return notification.recipientId === user.id &&
    (!notification.recipientRole || notification.recipientRole === user.role);
}

export function notificationRoute(state, notification, user) {
  if (!notificationVisibleTo(notification, user)) return null;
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
  if (notification.targetType === "worker") {
    const worker = state.users.find(item => item.id === notification.targetId);
    return worker ? "#/worker/" + worker.id : null;
  }
  if (notification.targetType === "support") {
    return "#/faq";
  }
  return null;
}

export function readNotification(userId, notificationId) {
  return updateState(state => {
    const user = requireMember(state, userId);
    const notification = state.notifications.find(item => item.id === notificationId && notificationVisibleTo(item, user));
    if (!notification) throw new InputError("This notification is unavailable.");
    const href = notificationRoute(state, notification, user);
    notification.read = true;
    return href;
  });
}

export function deleteNotification(userId, notificationId) {
  updateState(state => {
    const user = requireMember(state, userId);
    const idx = state.notifications.findIndex(item => item.id === notificationId && notificationVisibleTo(item, user));
    if (idx === -1) throw new InputError("This notification is no longer available.");
    state.notifications.splice(idx, 1);
  });
}

export function clearNotifications(userId, { readOnly = false } = {}) {
  updateState(state => {
    const user = requireMember(state, userId);
    state.notifications = state.notifications.filter(item => {
      if (!notificationVisibleTo(item, user)) return true;
      if (readOnly && !item.read) return true;
      return false;
    });
  });
}

export const taskStatus = Object.freeze({
  open: "Open",
  accepted: "Filled",
  closed: "Closed",
  cancelled: "Cancelled",
});

export function taskApplications(state, taskId) {
  return state.applications.filter(item => item.taskId === taskId);
}

export function activeTaskApplications(state, taskId) {
  return taskApplications(state, taskId).filter(item => item.status !== "withdrawn");
}

export function workerApplications(state, workerId) {
  return state.applications
    .filter(item => item.workerId === workerId)
    .sort((a, b) => Date.parse(b.appliedAt) - Date.parse(a.appliedAt));
}

export function canViewTask(state, task, user) {
  if (user.role === "client") return task.clientId === user.id;
  if (task.clientId === user.id) return false;
  if (task.status === taskStatus.open) return true;
  return state.applications.some(item => item.taskId === task.id && item.workerId === user.id);
}

export function matchingOpenTasks(state, worker) {
  return state.tasks.filter(task =>
    task.status === taskStatus.open &&
    task.clientId !== worker.id &&
    categoryMatches(worker, task.categoryId));
}

export function openTasksForWorker(state, worker) {
  return state.tasks.filter(task =>
    task.status === taskStatus.open &&
    task.clientId !== worker.id);
}

export function postTask(clientId, taskId, values, photoRefs = []) {
  return updateState(state => {
    const client = requireMember(state, clientId, "client");
    requireVerified(client, "post a task");
    const existing = state.tasks.find(task => task.id === taskId);
    if (existing) {
      if (existing.clientId === clientId) return existing.id;
      throw new InputError("This task confirmation is no longer available.");
    }

    validate(values, taskRules);
    if (photoRefs.length !== (values.photos?.length ?? 0)) {
      throw new InputError("Select the task photos again.", "photos");
    }
    if (photoRefs.length) saveImageMetadata(state, photoRefs);
    maybeSaveClientAddress(client, values);
    const workersNeeded = Number(values.workersNeeded ?? 1);
    const task = {
      id: taskId,
      clientId,
      categoryId: values.category,
      ...serviceTerms(values),
      workersNeeded,
      acceptedWorkerIds: [],
      acceptedWorkerId: null,
      photoRefs,
      status: taskStatus.open,
      cancellationReason: null,
      closedAt: null,
      updatedAt: null,
      createdAt: new Date().toISOString(),
    };
    state.tasks.unshift(task);
    for (const worker of directoryWorkers(state, task.categoryId)) {
      if (worker.id === clientId) continue;
      notify(state, worker.id, "task-open", task.id, task.createdAt, "task", "worker");
    }
    return task.id;
  });
}

export async function editTask(clientId, taskId, values, nextPhotoRefs = undefined) {
  validate(values, taskEditRules);
  const replacedRefs = updateState(state => {
    const client = requireMember(state, clientId, "client");
    const task = state.tasks.find(item => item.id === taskId && item.clientId === client.id);
    if (!task || task.status !== taskStatus.open) {
      throw new InputError("Only open tasks can be edited.");
    }
    const workersNeeded = Number(values.workersNeeded);
    const hiredCount = task.acceptedWorkerIds.length;
    if (workersNeeded < hiredCount) {
      throw new InputError(`You have already hired ${hiredCount} ${hiredCount === 1 ? "worker" : "workers"} for this task. Workers needed cannot be less than ${hiredCount}.`);
    }

    const durationHours = Number(values.duration);
    const ratePHP = Number(values.rate);
    const scheduledAt = new Date(bookingTimestamp(values.date, values.time)).toISOString();
    const now = new Date().toISOString();

    task.categoryId = values.category;
    task.description = values.description.trim();
    task.scheduledAt = scheduledAt;
    task.durationHours = durationHours;
    task.ratePHP = ratePHP;
    task.estimatedTotalPHP = Math.round(ratePHP * durationHours * 100) / 100;
    task.workersNeeded = workersNeeded;
    task.paymentMethod = values.payment;
    task.updatedAt = now;

    let removed = [];
    if (nextPhotoRefs !== undefined) {
      if (nextPhotoRefs.length) saveImageMetadata(state, nextPhotoRefs);
      removed = task.photoRefs ?? [];
      deleteImageMetadata(state, removed);
      task.photoRefs = nextPhotoRefs;
    }

    // If reducing workersNeeded now equals hiredCount, mark filled
    if (hiredCount >= workersNeeded) {
      task.status = taskStatus.accepted;
      for (const app of taskApplications(state, task.id)) {
        if (app.status === "pending") {
          app.status = "not-selected";
          notify(state, app.workerId, "task-filled", task.id, now, "task", "worker");
        }
      }
    } else {
      for (const app of taskApplications(state, task.id)) {
        if (app.status === "pending") {
          notify(state, app.workerId, "task-updated", task.id, now, "task", "worker");
        }
      }
    }
    return removed;
  });
  await forgetImages(replacedRefs);
}

export function closeTask(clientId, taskId) {
  updateState(state => {
    const client = requireMember(state, clientId, "client");
    const task = state.tasks.find(item => item.id === taskId && item.clientId === client.id);
    if (!task || task.status !== taskStatus.open) {
      throw new InputError("Only open tasks can be closed.");
    }
    const now = new Date().toISOString();
    task.status = taskStatus.closed;
    task.closedAt = now;
    for (const app of taskApplications(state, task.id)) {
      if (app.status === "pending") {
        app.status = "not-selected";
        notify(state, app.workerId, "task-closed", task.id, now, "task", "worker");
      }
    }
  });
}

export function cancelTask(clientId, taskId, reasonDetails = {}) {
  validate(reasonDetails, reasonRules);
  updateState(state => {
    const client = requireMember(state, clientId, "client");
    const task = state.tasks.find(item => item.id === taskId && item.clientId === client.id);
    if (!task || task.status !== taskStatus.open) {
      throw new InputError("Only open tasks can be cancelled.");
    }
    const now = new Date().toISOString();
    task.status = taskStatus.cancelled;
    task.cancellationReason = {
      category: reasonDetails.reasonCategory,
      note: (reasonDetails.reasonNote ?? "").trim(),
      byName: client.name,
      at: now,
    };
    for (const app of taskApplications(state, task.id)) {
      if (app.status === "pending") {
        app.status = "not-selected";
        notify(state, app.workerId, "task-cancelled", task.id, now, "task", "worker");
      }
    }
  });
}

export function applyForTask(workerId, taskId, values = {}) {
  updateState(state => {
    const worker = requireMember(state, workerId, "worker");
    requireVerified(worker, "apply for a task");
    const task = state.tasks.find(item => item.id === taskId);
    if (!task || task.status !== taskStatus.open || task.clientId === workerId) {
      throw new InputError("This task is no longer open for applications.");
    }
    if (isBlockedBetween(state, worker.id, task.clientId)) {
      throw new InputError("You cannot apply to this task because one of you has blocked the other.");
    }
    if (task.acceptedWorkerIds.includes(workerId)) {
      throw new InputError("You have already been hired for this task.");
    }
    const proposedRate = values.proposedRate !== undefined && String(values.proposedRate).trim() !== ""
      ? String(values.proposedRate)
      : String(task.ratePHP);
    const note = values.note ?? "";
    validate({ proposedRate, note }, applicationRules);

    const existing = state.applications.find(item => item.taskId === task.id && item.workerId === workerId);
    if (existing && existing.status === "pending") {
      throw new InputError("You already have a pending application for this task.");
    }
    if (existing && existing.status === "rejected") {
      throw new InputError("The client already declined your application for this task.");
    }
    const appliedAt = new Date().toISOString();
    if (existing) {
      // Re-applying after withdrawing
      existing.status = "pending";
      existing.proposedRatePHP = Number(proposedRate);
      existing.note = note.trim();
      existing.appliedAt = appliedAt;
      existing.withdrawnAt = null;
    } else {
      state.applications.push({
        id: crypto.randomUUID(),
        taskId: task.id,
        workerId,
        appliedAt,
        proposedRatePHP: Number(proposedRate),
        note: note.trim(),
        status: "pending",
        rejectionReason: null,
        rejectedAt: null,
        withdrawnAt: null,
      });
    }
    notify(state, task.clientId, "task-application", task.id, appliedAt, "task", "client");
  });
}

export function withdrawApplication(workerId, taskId) {
  updateState(state => {
    const worker = requireMember(state, workerId, "worker");
    const task = state.tasks.find(item => item.id === taskId);
    const app = state.applications.find(item => item.taskId === taskId && item.workerId === worker.id);
    if (!app || app.status !== "pending") {
      throw new InputError("Only pending applications can be withdrawn.");
    }
    const now = new Date().toISOString();
    app.status = "withdrawn";
    app.withdrawnAt = now;
    if (task) {
      notify(state, task.clientId, "task-application-withdrawn", task.id, now, "task", "client");
    }
  });
}

export function rejectApplicant(clientId, taskId, workerId, reason = "") {
  const trimmed = reason.trim();
  if (trimmed.length > 200) throw new InputError("Keep the reason under 200 characters.");
  updateState(state => {
    const client = requireMember(state, clientId, "client");
    const task = state.tasks.find(item => item.id === taskId && item.clientId === client.id);
    if (!task) throw new InputError("This task is unavailable for the active account.");
    const app = state.applications.find(item => item.taskId === task.id && item.workerId === workerId);
    if (!app || app.status !== "pending") {
      throw new InputError("Only pending applicants can be rejected.");
    }
    const now = new Date().toISOString();
    app.status = "rejected";
    app.rejectionReason = trimmed || "Client chose another applicant.";
    app.rejectedAt = now;
    notify(state, workerId, "task-application-rejected", task.id, now, "task", "worker");
  });
}

export function openApplicantConversation(clientId, taskId, workerId) {
  return updateState(state => {
    const client = requireMember(state, clientId, "client");
    requireVerified(client, "message an applicant");
    const task = state.tasks.find(item => item.id === taskId && item.clientId === client.id);
    if (!task) throw new InputError("This task is unavailable for the active account.");
    const app = state.applications.find(item => item.taskId === task.id && item.workerId === workerId);
    if (!app) throw new InputError("You can only message workers who applied to this task.");
    if (isBlockedBetween(state, client.id, workerId)) {
      throw new InputError("Messaging is unavailable because one of you has blocked the other.");
    }
    return getOrCreateConversation(state, clientId, workerId, task.categoryId).id;
  });
}

export function hireApplicant(clientId, taskId, workerId) {
  return updateState(state => {
    const client = requireMember(state, clientId, "client");
    requireVerified(client, "hire an applicant");
    const task = state.tasks.find(item => item.id === taskId && item.clientId === clientId);
    if (!task) throw new InputError("This task is unavailable for the active account.");

    const existingForWorker = state.bookings.find(item => item.taskId === task.id && item.workerId === workerId);
    if (task.acceptedWorkerIds.includes(workerId) && existingForWorker) return existingForWorker.id;
    if (task.status !== taskStatus.open || task.acceptedWorkerIds.length >= task.workersNeeded) {
      throw new InputError("All worker spots for this task have already been filled.");
    }

    const app = state.applications.find(item => item.taskId === task.id && item.workerId === workerId);
    if (!app || app.status !== "pending") {
      throw new InputError("Choose a pending applicant for this task.");
    }

    const { categoryId, description, address, scheduledAt, durationHours = 2, paymentMethod } = task;
    const agreedRatePHP = app.proposedRatePHP ?? task.ratePHP;
    const worker = state.users.find(u => u.id === workerId);
    const conflict = findBookingConflict(state, workerId, Date.parse(scheduledAt), durationHours);
    if (conflict) {
      throw new InputError(`${worker?.name ?? "This worker"} already has a booking overlapping this task's scheduled time.`);
    }

    const createdAt = new Date().toISOString();
    const id = crypto.randomUUID();
    const booking = {
      id,
      invoiceNumber: "INV-" + id.slice(0, 8).toUpperCase(),
      taskId: task.id,
      clientId,
      workerId,
      categoryId,
      description,
      address,
      scheduledAt,
      durationHours,
      ratePHP: agreedRatePHP,
      estimatedTotalPHP: Math.round(agreedRatePHP * durationHours * 100) / 100,
      paymentMethod,
      status: bookingStatus.confirmed,
      expiresAt: computeExpiry(Date.now(), Date.parse(scheduledAt)),
      paymentStatus: paymentStatus.unpaid,
      paidAt: null,
      paymentReference: "",
      markedPaidBy: null,
      counterOffer: null,
      cancellationReason: null,
      declineReason: null,
      expirationReason: null,
      workerCompletedAt: null,
      clientConfirmedAt: null,
      dispute: null,
      history: [{ at: createdAt, label: "Worker hired from posted task (Confirmed)", byName: client.name }],
      createdAt,
    };

    app.status = "hired";
    task.acceptedWorkerIds.push(workerId);
    task.acceptedWorkerId = task.acceptedWorkerIds[0] ?? null;
    state.bookings.unshift(booking);
    getOrCreateConversation(state, clientId, workerId, categoryId);
    notify(state, workerId, "task-hired", booking.id, createdAt, "booking", "worker");

    if (task.acceptedWorkerIds.length >= task.workersNeeded) {
      task.status = taskStatus.accepted;
      for (const otherApp of taskApplications(state, task.id)) {
        if (otherApp.status === "pending") {
          otherApp.status = "not-selected";
          notify(state, otherApp.workerId, "task-filled", task.id, createdAt, "task", "worker");
        }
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
    if (!metadata) throw new InputError("Select the image again.");
    state.imageMetadata[ref] = metadata;
  }
}

function deleteImageMetadata(state, refs) {
  if (!state.imageMetadata) return;
  for (const ref of refs) delete state.imageMetadata[ref];
}

function syncClientDefaultLocation(user) {
  if (user.roles.includes("worker") && user.address?.municipality) return;
  const preferred = user.savedAddresses.find(item => item.isDefault) ?? user.savedAddresses[0];
  user.location = preferred ? formatAddress(preferred) : "";
}

export function addSavedAddress(userId, values) {
  validate(values, savedAddressRules);
  return updateState(state => {
    const user = requireMember(state, userId);
    const makeDefault = Boolean(values.isDefault) || user.savedAddresses.length === 0;
    if (makeDefault) {
      for (const item of user.savedAddresses) item.isDefault = false;
    }
    const entry = {
      id: crypto.randomUUID(),
      label: values.label.trim(),
      street: values.street.trim(),
      barangay: values.barangay,
      municipality: values.municipality,
      province,
      isDefault: makeDefault,
    };
    user.savedAddresses.push(entry);
    syncClientDefaultLocation(user);
    return entry.id;
  });
}

export function setDefaultSavedAddress(userId, addressId) {
  updateState(state => {
    const user = requireMember(state, userId);
    const target = user.savedAddresses.find(item => item.id === addressId);
    if (!target) throw new InputError("That saved address could not be found.");
    for (const item of user.savedAddresses) item.isDefault = item.id === addressId;
    syncClientDefaultLocation(user);
  });
}

export function deleteSavedAddress(userId, addressId) {
  updateState(state => {
    const user = requireMember(state, userId);
    const index = user.savedAddresses.findIndex(item => item.id === addressId);
    if (index === -1) throw new InputError("That saved address could not be found.");
    const [removed] = user.savedAddresses.splice(index, 1);
    if (removed.isDefault && user.savedAddresses.length) {
      user.savedAddresses[0].isDefault = true;
    }
    syncClientDefaultLocation(user);
  });
}

export function addPortfolioItem(userId, values, imageRef) {
  validate(values, portfolioItemRules);
  if (!imageRef) throw new InputError("Select a portfolio image.", "photo");
  updateState(state => {
    const user = requireMember(state, userId, "worker");
    if (user.portfolio.length >= 6) {
      throw new InputError("You can add up to 6 portfolio photos. Remove one first.");
    }
    saveImageMetadata(state, [imageRef]);
    user.portfolio.push({
      id: crypto.randomUUID(),
      title: values.title.trim(),
      imageRef,
      createdAt: new Date().toISOString(),
    });
  });
}

export async function removePortfolioItem(userId, itemId) {
  const removedRef = updateState(state => {
    const user = requireMember(state, userId, "worker");
    const index = user.portfolio.findIndex(item => item.id === itemId);
    if (index === -1) throw new InputError("Portfolio item not found.");
    const [removed] = user.portfolio.splice(index, 1);
    if (removed.imageRef) deleteImageMetadata(state, [removed.imageRef]);
    return removed.imageRef;
  });
  if (removedRef) await forgetImage(removedRef);
}

export async function saveAccount(userId, values, nextAvatarRef) {
  const replaced = updateState(state => {
    const user = requireMember(state, userId);
    validate(values, accountRules(state.users, user));
    user.name = values.name.trim();
    user.email = normalizeEmail(values.email);
    user.phone = normalizeMobile(values.phone);
    user.about = values.about.trim();

    if (user.role === "worker") {
      applyWorkerFields(user, values);
    } else {
      user.preferredCategoryIds = [...new Set(values.services)];
    }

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
  if (replaced) await forgetImage(replaced);
}

export async function submitIdVerification(userId, values, refs) {
  validate(values, idRules);
  if (refs.length !== 3) throw new InputError("Select all three verification images again.");

  const replaced = updateState(state => {
    const user = requireMember(state, userId);
    if (user.verificationStatus === "Verified") {
      throw new InputError("Your account is already verified.");
    }
    saveImageMetadata(state, refs);
    const old = user.verificationSubmission?.imageRefs ?? [];
    deleteImageMetadata(state, old);
    const submittedAt = new Date().toISOString();
    user.verificationStatus = "Pending verification";
    user.verificationSubmission = {
      idType: values.idType,
      submittedAt,
      imageRefs: refs,
      decision: null,
      reviewedAt: null,
      reviewedBy: null,
      rejectionReason: null,
    };
    notify(state, user.id, "verification-submitted", user.id, submittedAt, "verification", null);
    return old;
  });
  await forgetImages(replaced);
}

export function reviewVerification(adminId, targetUserId, { decision, reason = "" }) {
  if (!["approve", "reject"].includes(decision)) {
    throw new InputError("Choose Approve or Reject.");
  }
  const trimmedReason = reason.trim();
  if (decision === "reject" && trimmedReason.length < 5) {
    throw new InputError("Enter a rejection reason of at least 5 characters.", "reason");
  }
  updateState(state => {
    const admin = requireAdmin(state, adminId);
    const target = state.users.find(user => user.id === targetUserId && !user.roles.includes("admin"));
    if (!target || target.verificationStatus !== "Pending verification") {
      throw new InputError("This verification submission is no longer pending review.");
    }
    const reviewedAt = new Date().toISOString();
    target.verificationStatus = decision === "approve" ? "Verified" : "Rejected";
    target.verificationSubmission = {
      ...(target.verificationSubmission ?? { idType: "Government ID", submittedAt: reviewedAt, imageRefs: [] }),
      reviewedAt,
      reviewedBy: admin.name,
      decision: decision === "approve" ? "approved" : "rejected",
      rejectionReason: decision === "reject" ? trimmedReason : null,
    };
    notify(
      state,
      target.id,
      decision === "approve" ? "verification-approved" : "verification-rejected",
      target.id,
      reviewedAt,
      "verification",
      null,
    );
  });
}

export function exportUserData(userId) {
  const state = readState();
  const user = requireMember(state, userId);
  const { salt, credentialVerifier, ...safeAccount } = user;
  const conversationIds = new Set(
    state.conversations
      .filter(item => item.clientId === user.id || item.workerId === user.id)
      .map(item => item.id),
  );
  return {
    exportedAt: new Date().toISOString(),
    platform: "HELPERO",
    account: safeAccount,
    bookings: state.bookings.filter(item => item.clientId === user.id || item.workerId === user.id),
    tasks: state.tasks.filter(item => item.clientId === user.id),
    applications: state.applications.filter(item => item.workerId === user.id),
    reviews: state.reviews.filter(item => item.clientId === user.id || item.workerId === user.id),
    conversations: state.conversations.filter(item => conversationIds.has(item.id)),
    messages: state.messages.filter(item => conversationIds.has(item.conversationId)),
    notifications: state.notifications.filter(item => item.recipientId === user.id),
    supportTickets: userSupportTickets(state, user.id),
  };
}

function hasInProgressBookings(state, userId) {
  const activeStatuses = new Set([
    bookingStatus.confirmed,
    bookingStatus.onTheWay,
    bookingStatus.arrived,
    bookingStatus.active,
    bookingStatus.awaitingConfirmation,
    bookingStatus.disputed,
  ]);
  return state.bookings.some(item =>
    (item.clientId === userId || item.workerId === userId) && activeStatuses.has(item.status));
}

export async function deactivateAccount(userId, password, signal) {
  if (!password) throw new InputError("Enter your current password to deactivate your account.");
  const current = readState();
  const user = requireMember(current, userId);
  if (hasInProgressBookings(current, userId)) {
    throw new InputError("Complete or cancel your in-progress bookings before deactivating your account.");
  }
  const verifier = await deriveVerifier(password, user.salt);
  signal?.throwIfAborted();
  if (verifier !== user.credentialVerifier) {
    throw new InputError("Incorrect password.");
  }

  updateState(state => {
    const latest = requireMember(state, userId);
    if (hasInProgressBookings(state, userId)) {
      throw new InputError("Complete or cancel your in-progress bookings before deactivating your account.");
    }
    latest.status = "deactivated";
    latest.deactivatedAt = new Date().toISOString();
    state.activeUserId = null;
  });
}

export async function deleteAccount(userId, password, confirmationText, signal) {
  if (confirmationText.trim() !== "DELETE") {
    throw new InputError("Type DELETE to confirm permanent account deletion.");
  }
  if (!password) throw new InputError("Enter your current password to confirm deletion.");

  const current = readState();
  const user = requireMember(current, userId);
  if (hasInProgressBookings(current, userId)) {
    throw new InputError("Complete or cancel your in-progress bookings before deleting your account.");
  }
  const verifier = await deriveVerifier(password, user.salt);
  signal?.throwIfAborted();
  if (verifier !== user.credentialVerifier) {
    throw new InputError("Incorrect password.");
  }

  const imageRefsToRemove = updateState(state => {
    const latest = requireMember(state, userId);
    if (hasInProgressBookings(state, userId)) {
      throw new InputError("Complete or cancel your in-progress bookings before deleting your account.");
    }
    const openTasks = state.tasks.filter(task => task.clientId === userId && task.status === taskStatus.open);
    const openTaskIds = new Set(openTasks.map(task => task.id));
    const refs = [
      latest.avatarRef,
      ...(latest.verificationSubmission?.imageRefs ?? []),
      ...(latest.portfolio ?? []).map(item => item.imageRef),
      ...openTasks.flatMap(task => task.photoRefs ?? []),
    ].filter(Boolean);
    deleteImageMetadata(state, refs);

    const now = new Date().toISOString();
    for (const booking of state.bookings) {
      if (booking.status === bookingStatus.pending && (booking.clientId === userId || booking.workerId === userId)) {
        booking.status = bookingStatus.cancelled;
        const otherId = booking.clientId === userId ? booking.workerId : booking.clientId;
        const otherRole = booking.clientId === userId ? "worker" : "client";
        notify(state, otherId, "booking-cancelled", booking.id, now, "booking", otherRole);
      }
    }
    state.tasks = state.tasks.filter(task => !openTaskIds.has(task.id));
    state.applications = state.applications.filter(app => app.workerId !== userId && !openTaskIds.has(app.taskId));
    state.notifications = state.notifications.filter(item => item.recipientId !== userId);
    state.passwordResets = state.passwordResets.filter(item => item.userId !== userId);
    state.users = state.users.filter(account => account.id !== userId);
    state.activeUserId = null;
    return refs;
  });

  await forgetImages(imageRefsToRemove);
}

export function submitGuestInquiry(values) {
  validate(values, guestContactRules);
  return updateState(state => {
    const id = crypto.randomUUID();
    const inquiry = {
      id,
      referenceNumber: "INQ-" + id.slice(0, 8).toUpperCase(),
      name: values.name.trim(),
      email: normalizeEmail(values.email),
      category: values.category,
      subject: values.subject.trim(),
      message: values.message.trim(),
      createdAt: new Date().toISOString(),
    };
    state.contactInquiries ??= [];
    state.contactInquiries.unshift(inquiry);
    return inquiry;
  });
}

export function userSupportTickets(state, userId) {
  return (state.supportTickets ?? [])
    .filter(item => item.userId === userId)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export function submitSupportTicket(userId, values) {
  validate(values, supportTicketRules);
  return updateState(state => {
    const user = requireMember(state, userId);
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const ticket = {
      id,
      ticketNumber: "TKT-" + id.slice(0, 8).toUpperCase(),
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      userRole: user.role,
      category: values.category,
      subject: values.subject.trim(),
      message: values.message.trim(),
      relatedReference: (values.relatedReference ?? "").trim(),
      status: "Open",
      createdAt,
      closedAt: null,
    };
    state.supportTickets ??= [];
    state.supportTickets.unshift(ticket);
    notify(state, user.id, "support-ticket-created", ticket.id, createdAt, "support", null);
    return ticket;
  });
}

export function closeSupportTicket(userId, ticketId) {
  updateState(state => {
    const user = requireMember(state, userId);
    const ticket = (state.supportTickets ?? []).find(item => item.id === ticketId && item.userId === user.id);
    if (!ticket || ticket.status === "Closed") throw new InputError("This support ticket is already closed.");
    ticket.status = "Closed";
    ticket.closedAt = new Date().toISOString();
  });
}

export function assistantHistoryForUser(state, userId) {
  return Array.isArray(state?.assistantHistoryByUser?.[userId])
    ? state.assistantHistoryByUser[userId] : [];
}

export function appendAssistantExchange(userId, entry) {
  updateState(state => {
    const user = requireMember(state, userId);
    state.assistantHistoryByUser ??= {};
    state.assistantHistoryByUser[user.id] ??= [];
    state.assistantHistoryByUser[user.id].push({
      id: entry.id || crypto.randomUUID(),
      prompt: entry.prompt,
      response: entry.response,
      createdAt: entry.createdAt || new Date().toISOString(),
    });
  });
}

export function clearAssistantHistory(userId) {
  updateState(state => {
    const user = requireMember(state, userId);
    state.assistantHistoryByUser ??= {};
    state.assistantHistoryByUser[user.id] = [];
  });
}

export function markAllNotificationsRead(userId) {
  updateState(state => {
    const user = requireMember(state, userId);
    for (const notification of state.notifications) {
      if (notificationVisibleTo(notification, user)) notification.read = true;
    }
  });
}
