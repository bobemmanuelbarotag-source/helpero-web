import { categories } from "./data/categories.js";
import { barangaysByMunicipality, municipalities } from "./data/locations.js";

export const isRole = role => role === "client" || role === "worker";
export const normalizeEmail = input => input.trim().toLowerCase();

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

export const loginRules = {
  email: values => requiredEmail(values.email),
  password: values => requiredPassword(values.password),
};

export function signupRules(users, currentUserId = null) {
  const others = users.filter(user => user.id !== currentUserId);
  return {
    name: values => requiredName(values.name) ||
      (others.some(user => user.name.trim().toLowerCase() === values.name.trim().toLowerCase())
        ? "An account with this full name already exists." : ""),
    email: values => requiredEmail(values.email) ||
      (others.some(user => normalizeEmail(user.email) === normalizeEmail(values.email))
        ? "Email address is already registered." : ""),
    phone: values => {
      const mobile = normalizeMobile(values.phone);
      if (!mobile) return "Enter a valid PH mobile number, such as 09171234567.";
      if (others.some(user => normalizeMobile(user.phone) === mobile)) return "Contact number is already taken.";
      return "";
    },
    password: loginRules.password,
    confirmation: values => values.confirmation && values.confirmation === values.password
      ? "" : "Enter the same password again.",
  };
}

export const profileRules = {
  skills: values => values.skills.length && values.skills.every(id => categories.some(category => category.id === id))
    ? "" : "Choose at least one skill.",
  municipality: values => municipalities.includes(values.municipality) ? "" : "Choose a municipality.",
  barangay: values => barangaysByMunicipality[values.municipality]?.includes(values.barangay)
    ? "" : "Choose a barangay in your municipality.",
  street: values => values.street.trim().length >= 3 ? "" : "Enter at least three characters for the street address.",
};

export const idTypes = [
  "UMID (SSS/GSIS)", "Philippine National ID (PhilSys)", "Driver's License (LTO)",
  "Philippine Passport (DFA)", "SSS ID", "PRC ID (Professional Regulation)", "Postal ID",
  "Voter's ID (COMELEC)", "TIN ID (BIR)", "PhilHealth ID", "NBI Clearance",
  "Police Clearance", "Senior Citizen / PWD ID",
];

function imageRequired(file) {
  return file?.size && file.type.startsWith("image/") ? "" : "Choose a sample image.";
}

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
    field.disabled = blocked;
    if (blocked) {
      field.removeAttribute("aria-invalid");
      const error = field.closest("form").querySelector("#" + field.id + "-error");
      if (error) error.textContent = "";
    } else {
      blocked = Boolean(validate(values));
    }
  }
}



export const paymentMethods = ["Cash", "GCash", "Bank transfer"];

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
  municipality: profileRules.municipality,
  barangay: profileRules.barangay,
  street: profileRules.street,
  date: ({ date }) => date ? "" : "Choose a date.",
  time: ({ date, time }) => bookingTimestamp(date, time) > Date.now() ? "" : "Choose a future date and time in Philippine time.",
  rate: ({ rate }) => /^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(rate.trim()) &&
    Number(rate) >= 50 && Number(rate) <= 100000 ? "" : "Enter an hourly rate from ₱50 to ₱100,000.",
  payment: ({ payment }) => paymentMethods.includes(payment) ? "" : "Choose a payment method.",
};

export const reviewTags = ["On time", "Friendly", "Good quality work", "Clean and organized", "Reasonable price"];

export const reviewRules = {
  stars: ({ stars }) => Number.isInteger(stars) && stars >= 1 && stars <= 5 ? "" : "Choose a rating from 1 to 5 stars.",
  tags: ({ tags }) => Array.isArray(tags) && tags.every(tag => reviewTags.includes(tag)) ? "" : "Choose the available compliments.",
  comment: ({ comment }) => !comment.trim() || comment.trim().length >= 5 ? "" : "Enter at least five characters or leave the comment blank.",
  photos: ({ photos }) => photos.length <= 4 && photos.every(file => !imageRequired(file))
    ? "" : "Choose up to four sample images.",
};

export const taskRules = {
  category: ({ category }) => categories.some(item => item.id === category) ? "" : "Choose a service category.",
  ...bookingRules,
};

export function accountRules(users, user) {
  const { name, email, phone } = signupRules(users, user.id);
  return {
    name, email, phone,
    about: ({ about }) => !about.trim() || about.trim().length >= 10 ? "" : "Enter at least 10 characters or leave About me blank.",
    location: ({ location }) => user.role !== "worker" || location.trim().length >= 3
      ? "" : "Enter your work location.",
    services: ({ services }) => (user.role !== "worker" || services.length > 0) &&
      services.every(id => categories.some(category => category.id === id)) ? "" : "Choose at least one skill from the list.",
    avatar: ({ avatar }) => avatar ? imageRequired(avatar) : "",
  };
}

export const messageRules = {
  message: ({ message, photo }) => message.trim() || photo ? "" : "Enter a message or attach a photo.",
  photo: ({ photo }) => photo ? imageRequired(photo) : "",
};
