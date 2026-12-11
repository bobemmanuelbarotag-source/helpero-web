import { formatAddress, parseAddress, province } from "./data/locations.js";

const storageKey = "helpero.app.v2";
const legacyKey = "helpero.demo.v1";

function getStorage() {
  try {
    const testKey = "__helpero_test__";
    localStorage.setItem(testKey, "1");
    localStorage.removeItem(testKey);
    return localStorage;
  } catch {
    return sessionStorage;
  }
}

function normalizeUser(user) {
  const roles = Array.isArray(user.roles) && user.roles.length
    ? [...new Set(user.roles)]
    : [user.role];
  const role = roles.includes(user.role) ? user.role : roles[0];
  const address = user.address && typeof user.address === "object"
    ? {
        street: user.address.street ?? "",
        barangay: user.address.barangay ?? "",
        municipality: user.address.municipality ?? "",
        province: user.address.province || province,
      }
    : parseAddress(user.location);
  const formattedLocation = formatAddress(address) || user.location || "";
  const savedAddresses = Array.isArray(user.savedAddresses)
    ? user.savedAddresses.map(item => ({
        id: item.id || crypto.randomUUID(),
        label: item.label || "Home",
        street: item.street ?? "",
        barangay: item.barangay ?? "",
        municipality: item.municipality ?? "",
        province: item.province || province,
        isDefault: Boolean(item.isDefault),
      }))
    : [];
  const defaultSaved = savedAddresses.find(item => item.isDefault) ?? savedAddresses[0];
  const location = role === "client" && !roles.includes("worker") && defaultSaved
    ? formatAddress(defaultSaved)
    : formattedLocation;

  const availability = user.availability && typeof user.availability === "object"
    ? {
        days: Array.isArray(user.availability.days) ? user.availability.days : [],
        startTime: user.availability.startTime || "08:00",
        endTime: user.availability.endTime || "17:00",
        note: user.availability.note ?? "",
      }
    : { days: [], startTime: "08:00", endTime: "17:00", note: "" };

  const serviceAreaMunicipalities = Array.isArray(user.serviceAreaMunicipalities)
    ? [...new Set(user.serviceAreaMunicipalities)]
    : (address.municipality ? [address.municipality] : []);

  return {
    ...user,
    role,
    roles,
    status: user.status || "active",
    deactivatedAt: user.deactivatedAt ?? null,
    about: user.about ?? "",
    address,
    location,
    savedAddresses,
    skillIds: Array.isArray(user.skillIds) ? user.skillIds : [],
    preferredCategoryIds: Array.isArray(user.preferredCategoryIds) ? user.preferredCategoryIds : [],
    hourlyRatePHP: typeof user.hourlyRatePHP === "number" && Number.isFinite(user.hourlyRatePHP) ? user.hourlyRatePHP : null,
    availability,
    serviceAreaMunicipalities,
    yearsExperience: typeof user.yearsExperience === "number" && Number.isFinite(user.yearsExperience) ? user.yearsExperience : null,
    certifications: Array.isArray(user.certifications) ? user.certifications : [],
    portfolio: Array.isArray(user.portfolio) ? user.portfolio : [],
    workerSetupDone: user.workerSetupDone ?? (roles.includes("worker") && user.setupStep === "done"),
    avatarRef: user.avatarRef ?? null,
    verificationStatus: user.verificationStatus || "Unverified",
    verificationSubmission: user.verificationSubmission ?? null,
    termsAccepted: Boolean(user.termsAccepted),
    blockedUserIds: Array.isArray(user.blockedUserIds) ? [...new Set(user.blockedUserIds)] : [],
  };
}

function normalizeBooking(booking) {
  const durationHours = typeof booking.durationHours === "number" && Number.isFinite(booking.durationHours) && booking.durationHours > 0
    ? booking.durationHours : 2;
  const ratePHP = typeof booking.ratePHP === "number" && Number.isFinite(booking.ratePHP) ? booking.ratePHP : 0;
  const estimatedTotalPHP = typeof booking.estimatedTotalPHP === "number" && Number.isFinite(booking.estimatedTotalPHP)
    ? booking.estimatedTotalPHP : Math.round(ratePHP * durationHours * 100) / 100;
  const createdMs = Date.parse(booking.createdAt) || Date.now();
  const scheduledMs = Date.parse(booking.scheduledAt) || createdMs + 24 * 3600_000;
  const defaultExpiry = new Date(Math.min(createdMs + 48 * 3600_000, scheduledMs)).toISOString();
  const defaultPaymentStatus = booking.status === "Completed"
    ? "Pending payment"
    : (["Cancelled", "Declined", "Expired"].includes(booking.status) ? "Void" : "Unpaid");

  return {
    ...booking,
    durationHours,
    estimatedTotalPHP,
    expiresAt: booking.expiresAt ?? defaultExpiry,
    paymentStatus: booking.paymentStatus || defaultPaymentStatus,
    paidAt: booking.paidAt ?? null,
    paymentReference: booking.paymentReference ?? "",
    markedPaidBy: booking.markedPaidBy ?? null,
    invoiceNumber: booking.invoiceNumber || ("INV-" + String(booking.id || "").slice(0, 8).toUpperCase()),
    counterOffer: booking.counterOffer ?? null,
    cancellationReason: booking.cancellationReason ?? null,
    declineReason: booking.declineReason ?? null,
    expirationReason: booking.expirationReason ?? null,
    workerCompletedAt: booking.workerCompletedAt ?? null,
    clientConfirmedAt: booking.clientConfirmedAt ?? null,
    dispute: booking.dispute ?? null,
    history: Array.isArray(booking.history) ? booking.history : [],
  };
}

function normalizeTask(task) {
  const durationHours = typeof task.durationHours === "number" && Number.isFinite(task.durationHours) && task.durationHours > 0
    ? task.durationHours : 2;
  const ratePHP = typeof task.ratePHP === "number" && Number.isFinite(task.ratePHP) ? task.ratePHP : 0;
  const estimatedTotalPHP = typeof task.estimatedTotalPHP === "number" && Number.isFinite(task.estimatedTotalPHP)
    ? task.estimatedTotalPHP : Math.round(ratePHP * durationHours * 100) / 100;
  const acceptedWorkerIds = Array.isArray(task.acceptedWorkerIds)
    ? [...new Set(task.acceptedWorkerIds.filter(Boolean))]
    : (task.acceptedWorkerId ? [task.acceptedWorkerId] : []);
  const workersNeeded = typeof task.workersNeeded === "number" && Number.isFinite(task.workersNeeded) && task.workersNeeded >= 1
    ? Math.max(task.workersNeeded, acceptedWorkerIds.length || 1) : 1;
  return {
    ...task,
    durationHours,
    estimatedTotalPHP,
    workersNeeded,
    acceptedWorkerIds,
    acceptedWorkerId: acceptedWorkerIds[0] ?? null,
    photoRefs: Array.isArray(task.photoRefs) ? task.photoRefs : [],
    cancellationReason: task.cancellationReason ?? null,
    closedAt: task.closedAt ?? null,
    updatedAt: task.updatedAt ?? null,
  };
}

function normalizeApplication(app) {
  return {
    id: app.id || `${app.taskId}:${app.workerId}`,
    ...app,
    proposedRatePHP: typeof app.proposedRatePHP === "number" && Number.isFinite(app.proposedRatePHP)
      ? app.proposedRatePHP : null,
    note: app.note ?? "",
    status: app.status || "pending",
    rejectionReason: app.rejectionReason ?? null,
    rejectedAt: app.rejectedAt ?? null,
    withdrawnAt: app.withdrawnAt ?? null,
  };
}

function normalizeConversation(conv) {
  return {
    ...conv,
    lastReadAtByUser: conv.lastReadAtByUser && typeof conv.lastReadAtByUser === "object"
      ? { ...conv.lastReadAtByUser } : {},
  };
}

function normalizeMessage(msg) {
  return {
    ...msg,
    imageRef: msg.imageRef ?? null,
    attachmentRef: msg.attachmentRef ?? msg.imageRef ?? null,
    attachmentName: msg.attachmentName ?? "",
    attachmentType: msg.attachmentType ?? "",
    attachmentSize: msg.attachmentSize ?? 0,
    deleted: Boolean(msg.deleted),
    deletedAt: msg.deletedAt ?? null,
  };
}

function normalizeReview(rev) {
  return {
    ...rev,
    tags: Array.isArray(rev.tags) ? rev.tags : [],
    photoRefs: Array.isArray(rev.photoRefs) ? rev.photoRefs : [],
    editedAt: rev.editedAt ?? null,
    workerReply: rev.workerReply ?? null,
    reportedByUserIds: Array.isArray(rev.reportedByUserIds) ? [...new Set(rev.reportedByUserIds)] : [],
  };
}

function normalizeState(state) {
  if (!state || !Array.isArray(state.users)) {
    throw new Error("HELPERO data could not be loaded.");
  }
  return {
    schemaVersion: 2,
    activeUserId: state.activeUserId ?? null,
    users: state.users.map(normalizeUser),
    bookings: Array.isArray(state.bookings) ? state.bookings.map(normalizeBooking) : [],
    tasks: Array.isArray(state.tasks) ? state.tasks.map(normalizeTask) : [],
    applications: Array.isArray(state.applications) ? state.applications.map(normalizeApplication) : [],
    conversations: Array.isArray(state.conversations) ? state.conversations.map(normalizeConversation) : [],
    messages: Array.isArray(state.messages) ? state.messages.map(normalizeMessage) : [],
    notifications: Array.isArray(state.notifications) ? state.notifications : [],
    reviews: Array.isArray(state.reviews) ? state.reviews.map(normalizeReview) : [],
    reports: Array.isArray(state.reports) ? state.reports : [],
    supportTickets: Array.isArray(state.supportTickets) ? state.supportTickets : [],
    contactInquiries: Array.isArray(state.contactInquiries) ? state.contactInquiries : [],
    assistantHistoryByUser: state.assistantHistoryByUser && typeof state.assistantHistoryByUser === "object"
      ? state.assistantHistoryByUser : {},
    passwordResets: Array.isArray(state.passwordResets) ? state.passwordResets : [],
    imageMetadata: state.imageMetadata && typeof state.imageMetadata === "object" ? state.imageMetadata : {},
  };
}

export async function initializeStore(createSeed) {
  const existing = readState();
  if (existing) {
    const needsAdmin = !existing.users.some(user => user.roles.includes("admin"));
    const needsSeedWorkers = !existing.users.some(user => user.id === "w04") || !existing.users.some(user => user.id === "w05");
    if (needsAdmin || needsSeedWorkers) {
      const seed = await createSeed();
      updateState(state => {
        for (const seedUser of seed.users) {
          if (["a01", "w04", "w05"].includes(seedUser.id) && !state.users.some(u => u.id === seedUser.id)) {
            state.users.push(normalizeUser(seedUser));
          }
        }
        for (const rev of seed.reviews ?? []) {
          if (!state.reviews.some(r => r.id === rev.id)) {
            state.reviews.push(rev);
          }
        }
      });
    }
    return;
  }
  const seed = normalizeState(await createSeed());
  if (!readState()) saveState(seed);
}

export function readState() {
  const storage = getStorage();
  let raw = storage.getItem(storageKey);
  if (raw === null) {
    // Migrate from legacy sessionStorage key if present.
    try {
      raw = sessionStorage.getItem(legacyKey);
      if (raw !== null) {
        const migrated = normalizeState(JSON.parse(raw));
        saveState(migrated);
        return migrated;
      }
    } catch {
      return null;
    }
    return null;
  }
  const state = JSON.parse(raw);
  if (![1, 2].includes(state.schemaVersion) || !Array.isArray(state.users)) {
    throw new Error("HELPERO data could not be loaded.");
  }
  return normalizeState(state);
}

function saveState(state) {
  getStorage().setItem(storageKey, JSON.stringify(state));
}

export function updateState(apply) {
  const next = readState();
  if (!next) throw new Error("HELPERO data is unavailable.");
  const result = apply(next);
  saveState(next);
  return result;
}

export function activeUser(state) {
  const user = state?.users.find(item => item.id === state.activeUserId);
  return user && user.status !== "deactivated" ? user : undefined;
}

export function userById(state, id) {
  return state?.users.find(user => user.id === id);
}
