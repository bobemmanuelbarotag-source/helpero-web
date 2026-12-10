import { categories } from "./data/categories.js";
import { barangaysByMunicipality, municipalities } from "./data/locations.js";

export const isRole = role => role === "client" || role === "worker";
export const isAuthRole = role => role === "client" || role === "worker" || role === "admin";
export const normalizeEmail = input => input.trim().toLowerCase();

export const weekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function normalizeMobile(input) {
  const compact = input.trim().replace(/[\s-]/g, "");
  const match = compact.match(/^(?:0|\+63)?(9\d{9})$/);
  return match ? "+63" + match[1] : "";
}

const requiredName = name => {
  const trimmed = name.trim();
  if (trimmed.length < 2) return "Enter a full name of at least two characters.";
  if (/\p{Nd}/u.test(trimmed)) return "Full name cannot contain digits.";
  return "";
};

const requiredEmail = email => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  ? "" : "Enter a valid email address.";

const requiredPassword = password => password.length >= 6 && /\S/.test(password)
  ? "" : "Enter at least six characters, including a non-space character.";

const hourlyRateRule = value => {
  const text = String(value ?? "").trim();
  return /^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(text) && Number(text) >= 50 && Number(text) <= 100000
    ? "" : "Enter an hourly rate from ₱50 to ₱100,000.";
};

const timeStringRule = value => /^\d{2}:\d{2}$/.test(String(value ?? ""));

export const loginRules = {
  email: values => requiredEmail(values.email),
  password: values => requiredPassword(values.password),
};

export const forgotPasswordRules = {
  email: values => requiredEmail(values.email),
};

export const resetPasswordRules = {
  code: values => /^\d{6}$/.test(String(values.code ?? "").trim()) ? "" : "Enter the 6-digit reset code.",
  password: values => requiredPassword(values.password),
  confirmation: values => values.confirmation && values.confirmation === values.password
    ? "" : "Enter the same password again.",
};

export const changePasswordRules = {
  currentPassword: values => values.currentPassword ? "" : "Enter your current password.",
  newPassword: values => requiredPassword(values.newPassword) ||
    (values.newPassword === values.currentPassword ? "Choose a new password different from your current password." : ""),
  confirmation: values => values.confirmation && values.confirmation === values.newPassword
    ? "" : "Enter the same new password again.",
};

export function signupRules(users, { currentUserId = null, targetRole = null } = {}) {
  const others = users.filter(user => user.id !== currentUserId);
  return {
    name: values => requiredName(values.name),
    email: values => {
      const format = requiredEmail(values.email);
      if (format) return format;
      const email = normalizeEmail(values.email);
      const match = others.find(user => user.email && normalizeEmail(user.email) === email);
      if (!match) return "";
      if (currentUserId || !targetRole) return "Email address is already registered.";
      if (match.roles?.includes("admin") || match.role === "admin") {
        return "This email address is reserved for an administrator account.";
      }
      if (match.status === "deactivated") {
        return "This account is deactivated. Log in to reactivate it first.";
      }
      if (match.roles?.includes(targetRole) || match.role === targetRole) {
        return "This email already has a " + targetRole + " account. Log in instead.";
      }
      return "";
    },
    phone: values => {
      const mobile = normalizeMobile(values.phone);
      if (!mobile) return "Enter a valid PH mobile number, such as 09171234567.";
      const email = normalizeEmail(values.email || "");
      const takenByOther = others.some(user => {
        if (normalizeMobile(user.phone || "") !== mobile) return false;
        // Allow reusing the same phone number when adding a second role to the same email account.
        if (!currentUserId && targetRole && email && user.email && normalizeEmail(user.email) === email) {
          return false;
        }
        return true;
      });
      if (takenByOther) return "Contact number is already taken.";
      return "";
    },
    password: loginRules.password,
    confirmation: values => values.confirmation && values.confirmation === values.password
      ? "" : "Enter the same password again.",
  };
}

export const locationRules = {
  municipality: values => municipalities.includes(values.municipality) ? "" : "Choose a municipality.",
  barangay: values => barangaysByMunicipality[values.municipality]?.includes(values.barangay)
    ? "" : "Choose a barangay in your municipality.",
  street: values => values.street.trim().length >= 3 ? "" : "Enter at least three characters for the street address.",
};

export const savedAddressRules = {
  label: values => {
    const label = values.label.trim();
    if (label.length < 2) return "Enter an address label (e.g., Home, Work).";
    if (label.length > 40) return "Keep the label under 40 characters.";
    return "";
  },
  ...locationRules,
};

function imageRequired(file) {
  return file?.size && file.type.startsWith("image/") ? "" : "Choose a valid image file.";
}

export const workerDetailRules = {
  about: ({ about }) => !about.trim() || about.trim().length >= 10
    ? "" : "Enter at least 10 characters or leave About me blank.",
  hourlyRate: ({ hourlyRate }) => hourlyRateRule(hourlyRate),
  availabilityDays: ({ availabilityDays }) => Array.isArray(availabilityDays) && availabilityDays.length > 0 &&
    availabilityDays.every(day => weekDays.includes(day))
    ? "" : "Choose at least one available day.",
  availabilityStart: ({ availabilityStart }) => timeStringRule(availabilityStart) ? "" : "Choose a start time.",
  availabilityEnd: ({ availabilityStart, availabilityEnd }) => timeStringRule(availabilityEnd) &&
    availabilityEnd > availabilityStart ? "" : "End time must be later than start time.",
  availabilityNote: ({ availabilityNote }) => (availabilityNote ?? "").trim().length <= 120
    ? "" : "Keep the availability note under 120 characters.",
  serviceArea: ({ serviceArea }) => Array.isArray(serviceArea) && serviceArea.length > 0 &&
    serviceArea.every(item => municipalities.includes(item))
    ? "" : "Choose at least one service area municipality.",
  yearsExperience: ({ yearsExperience }) => {
    const text = String(yearsExperience ?? "").trim();
    if (!/^\d+$/.test(text)) return "Enter years of experience as a whole number (0–60).";
    const num = Number(text);
    return num >= 0 && num <= 60 ? "" : "Enter years of experience between 0 and 60.";
  },
  certifications: ({ certifications }) => Array.isArray(certifications) && certifications.length <= 10 &&
    certifications.every(item => typeof item === "string" && item.trim().length >= 2 && item.trim().length <= 100)
    ? "" : "Add up to 10 certifications (2–100 characters each).",
};

export const profileRules = {
  skills: values => values.skills.length && values.skills.every(id => categories.some(category => category.id === id))
    ? "" : "Choose at least one skill.",
  ...locationRules,
  ...workerDetailRules,
};

export const portfolioItemRules = {
  title: values => {
    const title = values.title.trim();
    if (title.length < 2) return "Enter a short title for this portfolio photo (at least 2 characters).";
    if (title.length > 80) return "Keep the portfolio title under 80 characters.";
    return "";
  },
  photo: values => imageRequired(values.photo),
};

export const idTypes = [
  "UMID (SSS/GSIS)", "Philippine National ID (PhilSys)", "Driver's License (LTO)",
  "Philippine Passport (DFA)", "SSS ID", "PRC ID (Professional Regulation)", "Postal ID",
  "Voter's ID (COMELEC)", "TIN ID (BIR)", "PhilHealth ID", "NBI Clearance",
  "Police Clearance", "Senior Citizen / PWD ID",
];

export const idRules = {
  idType: values => idTypes.includes(values.idType) ? "" : "Choose an ID type.",
  front: values => imageRequired(values.front),
  back: values => imageRequired(values.back),
  selfie: values => imageRequired(values.selfie),
};

export function firstError(values, rules) {
  for (const [field, validate] of Object.entries(rules)) {
    const message = validate(values);
    if (message) return { field, message };
  }
  return null;
}

export function recalculate(fields, values, rules) {
  let blocked = false;
  for (const [key, validate] of Object.entries(rules)) {
    const field = fields[key];
    if (!field) continue;
    field.disabled = blocked;
    if (blocked) {
      field.removeAttribute("aria-invalid");
      const error = field.closest("form")?.querySelector("#" + field.id + "-error");
      if (error) error.textContent = "";
    } else {
      blocked = Boolean(validate(values));
    }
  }
}

export const paymentMethods = ["Cash", "GCash", "Bank transfer"];

export const durationOptions = [1, 1.5, 2, 3, 4, 5, 6, 8];

export const cancelDeclineReasons = [
  "Schedule conflict",
  "Price / rate mismatch",
  "Found another option",
  "Outside service area",
  "Emergency / personal reason",
  "Incorrect booking details",
  "Other",
];

export const disputeCategories = [
  "Work incomplete or not done",
  "Quality did not match agreement",
  "Late arrival or no-show",
  "Billing or payment disagreement",
  "Property damage or safety concern",
  "Other",
];

const durationRule = value => {
  const num = Number(value);
  return Number.isFinite(num) && num >= 1 && num <= 12 && Math.round(num * 2) === num * 2
    ? "" : "Choose an estimated duration between 1 and 12 hours.";
};

export function bookingTimestamp(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return NaN;
  const calendar = new Date(date + "T" + time + ":00Z");
  const timestamp = calendar.getTime();
  if (!Number.isFinite(timestamp) || calendar.toISOString().slice(0, 16) !== date + "T" + time) return NaN;
  // All service addresses are in Camarines Norte.
  return timestamp - 8 * 60 * 60 * 1000;
}

export const bookingRules = {
  description: values => values.description.trim().length >= 10 ? "" : "Describe the task in at least 10 characters.",
  ...locationRules,
  date: ({ date }) => date ? "" : "Choose a date.",
  time: ({ date, time }) => bookingTimestamp(date, time) > Date.now() ? "" : "Choose a future date and time in Philippine time.",
  duration: ({ duration }) => durationRule(duration),
  rate: ({ rate }) => hourlyRateRule(rate),
  payment: ({ payment }) => paymentMethods.includes(payment) ? "" : "Choose a payment method.",
};

export const rescheduleRules = {
  description: values => values.description.trim().length >= 10 ? "" : "Describe the task in at least 10 characters.",
  date: ({ date }) => date ? "" : "Choose a date.",
  time: ({ date, time }) => bookingTimestamp(date, time) > Date.now() ? "" : "Choose a future date and time in Philippine time.",
  duration: ({ duration }) => durationRule(duration),
  rate: ({ rate }) => hourlyRateRule(rate),
};

export const counterOfferRules = {
  date: ({ date }) => date ? "" : "Choose a proposed date.",
  time: ({ date, time }) => bookingTimestamp(date, time) > Date.now() ? "" : "Choose a future date and time in Philippine time.",
  duration: ({ duration }) => durationRule(duration),
  rate: ({ rate }) => hourlyRateRule(rate),
  note: ({ note }) => (note ?? "").trim().length <= 200 ? "" : "Keep the note under 200 characters.",
};

export const reasonRules = {
  reasonCategory: ({ reasonCategory }) => cancelDeclineReasons.includes(reasonCategory) ? "" : "Choose a reason.",
  reasonNote: ({ reasonCategory, reasonNote }) => {
    const trimmed = (reasonNote ?? "").trim();
    if (reasonCategory === "Other" && trimmed.length < 5) {
      return "Explain the reason in at least 5 characters.";
    }
    return trimmed.length <= 240 ? "" : "Keep the note under 240 characters.";
  },
};

export const disputeRules = {
  category: ({ category }) => disputeCategories.includes(category) ? "" : "Choose a problem category.",
  details: ({ details }) => (details ?? "").trim().length >= 10
    ? "" : "Describe the issue in at least 10 characters.",
};

export const reviewTags = ["On time", "Friendly", "Good quality work", "Clean and organized", "Reasonable price"];

export const reviewRules = {
  stars: ({ stars }) => Number.isInteger(stars) && stars >= 1 && stars <= 5 ? "" : "Choose a rating from 1 to 5 stars.",
  tags: ({ tags }) => Array.isArray(tags) && tags.every(tag => reviewTags.includes(tag)) ? "" : "Choose the available compliments.",
  comment: ({ comment }) => !comment.trim() || comment.trim().length >= 5 ? "" : "Enter at least five characters or leave the comment blank.",
  photos: ({ photos }) => photos.length <= 4 && photos.every(file => !imageRequired(file))
    ? "" : "Choose up to four valid images.",
};

const workersNeededRule = value => {
  const text = String(value ?? "").trim();
  if (!/^\d+$/.test(text)) return "Choose how many workers you need (1–10).";
  const num = Number(text);
  return num >= 1 && num <= 10 ? "" : "Choose between 1 and 10 workers.";
};

export const taskRules = {
  category: ({ category }) => categories.some(item => item.id === category) ? "" : "Choose a service category.",
  ...bookingRules,
  workersNeeded: ({ workersNeeded }) => workersNeededRule(workersNeeded),
  photos: ({ photos }) => !photos || (photos.length <= 4 && photos.every(file => !imageRequired(file)))
    ? "" : "Choose up to four valid images.",
};

export const taskEditRules = {
  category: ({ category }) => categories.some(item => item.id === category) ? "" : "Choose a service category.",
  description: bookingRules.description,
  date: bookingRules.date,
  time: bookingRules.time,
  duration: bookingRules.duration,
  rate: bookingRules.rate,
  workersNeeded: ({ workersNeeded }) => workersNeededRule(workersNeeded),
  payment: bookingRules.payment,
  photos: ({ photos }) => !photos || (photos.length <= 4 && photos.every(file => !imageRequired(file)))
    ? "" : "Choose up to four valid images.",
};

export const applicationRules = {
  proposedRate: ({ proposedRate }) => hourlyRateRule(proposedRate),
  note: ({ note }) => (note ?? "").trim().length <= 300 ? "" : "Keep your note under 300 characters.",
};

export function accountRules(users, user) {
  const { name, email, phone } = signupRules(users, { currentUserId: user.id });
  const isWorkerMode = user.role === "worker";
  const base = {
    name,
    email,
    phone,
    about: workerDetailRules.about,
    services: ({ services }) => (user.role !== "worker" || services.length > 0) &&
      services.every(id => categories.some(category => category.id === id)) ? "" : "Choose at least one skill from the list.",
    avatar: ({ avatar }) => avatar ? imageRequired(avatar) : "",
  };
  if (isWorkerMode) {
    return {
      ...base,
      ...locationRules,
      hourlyRate: workerDetailRules.hourlyRate,
      availabilityDays: workerDetailRules.availabilityDays,
      availabilityStart: workerDetailRules.availabilityStart,
      availabilityEnd: workerDetailRules.availabilityEnd,
      availabilityNote: workerDetailRules.availabilityNote,
      serviceArea: workerDetailRules.serviceArea,
      yearsExperience: workerDetailRules.yearsExperience,
      certifications: workerDetailRules.certifications,
    };
  }
  return base;
}

export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export const allowedAttachmentAccept = "image/*,.pdf,.txt,.csv,.doc,.docx,application/pdf,text/plain,text/csv,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const allowedDocMimes = new Set([
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const allowedDocExts = /\.(pdf|txt|csv|doc|docx)$/i;

export function chatAttachmentRule(file) {
  if (!file) return "";
  if (!file.size) return "Selected file is empty.";
  if (file.size > MAX_ATTACHMENT_BYTES) return "File must be 10 MB or smaller.";
  const isImage = file.type.startsWith("image/");
  const isDoc = allowedDocMimes.has(file.type) || allowedDocExts.test(file.name || "");
  if (!isImage && !isDoc) {
    return "Attach an image, PDF, TXT, CSV, or Word document.";
  }
  return "";
}

export const messageRules = {
  message: ({ message, photo }) => {
    const trimmed = message.trim();
    if (!trimmed && !photo) return "Enter a message or attach a file.";
    if (trimmed.length > MAX_MESSAGE_LENGTH) return `Keep messages under ${MAX_MESSAGE_LENGTH} characters.`;
    return "";
  },
  photo: ({ photo }) => chatAttachmentRule(photo),
};

export const reviewEditRules = {
  stars: reviewRules.stars,
  tags: reviewRules.tags,
  comment: reviewRules.comment,
};

export const reviewReplyRules = {
  reply: ({ reply }) => {
    const trimmed = (reply ?? "").trim();
    if (trimmed.length < 5) return "Enter a reply of at least 5 characters.";
    if (trimmed.length > 400) return "Keep your reply under 400 characters.";
    return "";
  },
};

export const reportCategories = [
  "Harassment or abusive language",
  "Spam or scam attempt",
  "Fake or misleading content",
  "Inappropriate or unsafe behavior",
  "Sharing private information",
  "Other",
];

export const reportRules = {
  category: ({ category }) => reportCategories.includes(category) ? "" : "Choose a reason for your report.",
  details: ({ details }) => {
    const trimmed = (details ?? "").trim();
    if (trimmed.length < 10) return "Describe the issue in at least 10 characters.";
    if (trimmed.length > 500) return "Keep report details under 500 characters.";
    return "";
  },
};

export const supportTicketCategories = [
  "Booking or schedule issue",
  "Payment or refund help",
  "ID verification question",
  "Report a safety concern",
  "Account or login issue",
  "Other",
];

export const supportTicketRules = {
  category: ({ category }) => supportTicketCategories.includes(category) ? "" : "Choose a support topic.",
  subject: ({ subject }) => {
    const trimmed = (subject ?? "").trim();
    if (trimmed.length < 4) return "Enter a short subject (at least 4 characters).";
    if (trimmed.length > 100) return "Keep the subject under 100 characters.";
    return "";
  },
  message: ({ message }) => {
    const trimmed = (message ?? "").trim();
    if (trimmed.length < 10) return "Describe how we can help in at least 10 characters.";
    if (trimmed.length > 1000) return "Keep your message under 1000 characters.";
    return "";
  },
};

export const guestContactRules = {
  name: values => requiredName(values.name),
  email: values => requiredEmail(values.email),
  ...supportTicketRules,
};
