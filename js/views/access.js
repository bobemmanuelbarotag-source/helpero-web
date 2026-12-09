import {
  brand, button, createCardLink, element, errorLine, field, link, openDialog, setOptions, wireForm,
} from "../ui.js";
import { categories } from "../data/categories.js";
import { barangaysByMunicipality, municipalities, province } from "../data/locations.js";
import { agreeToTerms, finishSetup, login, saveWorkerSetup, signup } from "../domain.js";
import { idRules, idTypes, loginRules, profileRules, signupRules } from "../validation.js";

const roles = [
  {
    id: "client",
    title: "Client",
    label: "Sign in as Client",
    buttonClass: "role-card hero-btn-primary",
  },
  {
    id: "worker",
    title: "Worker",
    label: "Sign in as Worker",
    buttonClass: "role-card hero-btn-secondary",
  },
];

const heroCategories = [
  {
    label: "Carpentry",
    paths: [
      "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.1-3.1a6 6 0 0 1-7.9 7.9l-6.6 6.6a2.1 2.1 0 0 1-3-3l6.6-6.6a6 6 0 0 1 7.9-7.9l-3.1 3.1z",
    ],
  },
  {
    label: "Electrical",
    paths: ["M13 2L4.5 13.5H12L11 22l8.5-11.5H12L13 2z"],
  },
  {
    label: "Plumbing",
    paths: [
      "M12 3.2C12 3.2 6 10.1 6 14.5a6 6 0 0 0 12 0c0-4.4-6-11.3-6-11.3z",
      "M9.5 15.2a2.7 2.7 0 0 0 2.7 2.5",
    ],
  },
  {
    label: "Pet care",
    paths: ["M12 13.4c-2.6 0-4.6 1.8-4.6 3.7 0 1.3.9 2.1 2.3 2.1h4.6c1.4 0 2.3-.8 2.3-2.1 0-1.9-2-3.7-4.6-3.7z"],
    dots: [[7.2, 10.2], [10.3, 7.8], [13.7, 7.8], [16.8, 10.2]],
  },
  {
    label: "House cleaning",
    paths: [
      "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z",
      "M18.5 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z",
    ],
  },
];

function createStripIcon(category) {
  const namespace = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(namespace, "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("width", "22");
  icon.setAttribute("height", "22");
  icon.setAttribute("fill", "none");
  icon.setAttribute("stroke", "currentColor");
  icon.setAttribute("stroke-width", "1.9");
  icon.setAttribute("stroke-linecap", "round");
  icon.setAttribute("stroke-linejoin", "round");
  icon.setAttribute("aria-hidden", "true");

  for (const data of category.paths) {
    const path = document.createElementNS(namespace, "path");
    path.setAttribute("d", data);
    icon.append(path);
  }
  for (const [cx, cy] of category.dots ?? []) {
    const dot = document.createElementNS(namespace, "circle");
    dot.setAttribute("cx", String(cx));
    dot.setAttribute("cy", String(cy));
    dot.setAttribute("r", "1.35");
    dot.setAttribute("fill", "currentColor");
    dot.setAttribute("stroke", "none");
    icon.append(dot);
  }
  return icon;
}

export function renderRoleSelection() {
  const section = document.createElement("section");
  section.className = "access-panel role-selection";

  const container = document.createElement("div");
  container.className = "hero-container";

  const header = document.createElement("header");
  header.className = "hero-header";
  const brandLink = document.createElement("a");
  brandLink.className = "hero-brand";
  brandLink.href = "#/";
  const logo = document.createElement("img");
  logo.className = "brand";
  logo.src = "./assets/logo-transparent.png";
  logo.alt = "HELPERO";
  brandLink.append(logo);
  header.append(brandLink);

  const main = document.createElement("div");
  main.className = "hero-main";

  const copy = document.createElement("div");
  copy.className = "hero-copy";

  const pill = document.createElement("p");
  pill.className = "hero-pill";
  pill.textContent = "Home services, made easy";

  const heading = document.createElement("h1");
  heading.className = "hero-title";
  const accent = document.createElement("span");
  accent.textContent = "trusted help";
  const lineBreak = document.createElement("br");
  lineBreak.className = "hero-break";
  heading.append("Find ", accent, lineBreak, " for every job at home.");

  const tagline = document.createElement("p");
  tagline.className = "supporting-text hero-tagline";
  tagline.textContent = "Trusted help, right at your door.";

  const choices = document.createElement("nav");
  choices.className = "role-grid hero-actions";
  choices.setAttribute("aria-label", "Choose a role");

  for (const role of roles) {
    const item = document.createElement("a");
    item.className = role.buttonClass;
    item.href = `#/login/${role.id}`;
    item.textContent = role.label;
    choices.append(item);
  }

  copy.append(pill, heading, tagline, choices);

  const media = document.createElement("div");
  media.className = "hero-media";
  const photo = document.createElement("img");
  photo.className = "hero-photo";
  photo.src = "./assets/hero-helper-cutout.png";
  photo.alt = "HELPERO support specialist wearing a headset";
  media.append(photo);

  main.append(copy, media);
  container.append(header, main);

  const strip = document.createElement("ul");
  strip.className = "hero-strip";
  strip.setAttribute("aria-label", "Service categories");
  for (const category of heroCategories) {
    const item = document.createElement("li");
    item.append(createStripIcon(category), document.createTextNode(category.label));
    strip.append(item);
  }

  section.append(container, strip);
  return section;
}


function accessPage(title, back, cardClass = "") {
  const view = element("section", "access-panel form-panel");
  const card = element("div", "card form-card " + cardClass);
  card.append(element("h1", "", title));
  view.append(brand(), card);
  if (back) view.append(link(back.text, back.href));
  return { view, card };
}

function buildForm(card) {
  const form = element("form", "access-form");
  form.noValidate = true;
  card.append(form);
  return form;
}

function readFields(fields) {
  return Object.fromEntries(Object.entries(fields).map(([key, control]) => [key, control.value]));
}

export function renderAuth({ role }, { state, navigate, signal }, mode) {
  const signUp = mode === "signup";
  const label = roles.find(item => item.id === role).title;
  const { view, card } = accessPage(signUp ? "Create " + label.toLowerCase() + " account" : label + " sign-in", {
    text: "Back to role selection", href: "#/",
  });
  const form = buildForm(card);
  const fields = {};
  if (signUp) fields.name = field(form, "name", "Full name", {
    autocomplete: "name", placeholder: "Juan Dela Cruz", required: true,
  });
  fields.email = field(form, "email", "Email", {
    type: "email", autocomplete: "email", placeholder: "you@example.com", required: true,
  });
  if (signUp) fields.phone = field(form, "phone", "Phone number", {
    type: "tel", autocomplete: "tel", placeholder: "0912 345 6789", required: true,
  });
  fields.password = field(form, "password", "Password", {
    type: "password", autocomplete: signUp ? "new-password" : "current-password", required: true,
  });
  if (signUp) fields.confirmation = field(form, "confirmation", "Confirm password", {
    type: "password", autocomplete: "new-password", required: true,
  });
  const rules = signUp ? signupRules(state.users) : loginRules;

  wireForm(form, fields, () => readFields(fields), rules,
    button(signUp ? "Create account" : "Log in", "action", "submit"),
    async values => {
      const next = await (signUp ? signup(role, values, signal) : login(role, values, signal));
      if (!signal.aborted) navigate(next);
    });

  card.append(signUp
    ? link("Already have an account? Log in", "#/login/" + role)
    : link("Create an account", "#/signup/" + role));
  return view;
}

function renderWorkerProfile(user, navigate) {
  const { view, card } = accessPage("Set up worker profile", null, "setup-card");
  const form = buildForm(card);
  const skills = element("fieldset", "skills");
  skills.id = "skills";
  skills.setAttribute("aria-describedby", "skills-error");
  skills.append(element("legend", "field-label", "Select your skills"));
  const choices = element("div", "skill-choices");
  for (const category of categories) {
    const label = element("label", "skill-option");
    const input = element("input");
    input.type = "checkbox";
    input.name = "skill";
    input.value = category.id;
    label.append(input, document.createTextNode(category.label));
    choices.append(label);
  }
  skills.append(choices, errorLine("skills-error"));
  form.append(skills);
  const fixedProvince = field(form, "province", "Province", { value: province, readOnly: true });
  fixedProvince.tabIndex = -1;
  const municipality = field(form, "municipality", "Municipality / City", { choices: municipalities, required: true });
  const barangay = field(form, "barangay", "Barangay", { choices: [], required: true });
  const street = field(form, "street", "House no. / street", { autocomplete: "address-line1", required: true });
  municipality.addEventListener("change", () => {
    setOptions(barangay, barangaysByMunicipality[municipality.value] ?? [], "Select barangay");
    street.value = "";
  });
  barangay.addEventListener("change", () => { street.value = ""; });

  const fields = { skills, municipality, barangay, street };
  const readValues = () => ({
    ...readFields({ municipality, barangay, street }),
    skills: Array.from(skills.querySelectorAll("input:checked"), input => input.value),
  });
  wireForm(form, fields, readValues, profileRules, button("Next", "action", "submit"), values => {
    saveWorkerSetup(user.id, values);
    navigate("#/setup");
  });
  return view;
}

function showTerms(user, selection, navigate) {
  const body = element("div", "terms");
  body.append(
    element("p", "supporting-text", "Review the community rules and privacy policy before continuing."),
    element("ul", "terms-list"),
  );
  const rules = [
    "Provide accurate booking details and respect agreed schedules and locations.",
    "Respect others’ privacy. Use sample contact details for the coursework demo.",
    "Use sample images for ID verification. HELPERO records the demo submission status in this browser tab.",
    "Cancel promptly when plans change so the other party can adjust.",
    "Treat people with respect. Fraud, harassment, discrimination and unsafe practices are prohibited.",
  ];
  body.querySelector("ul").append(...rules.map(rule => element("li", "", rule)));
  const consent = element("label", "consent");
  const acknowledgement = element("input");
  acknowledgement.type = "checkbox";
  acknowledgement.id = "accept-terms";
  consent.append(acknowledgement, document.createTextNode("I agree to HELPERO’s Terms of Service and Privacy Policy."));
  body.append(consent);

  openDialog({
    title: "Terms & Privacy Agreement",
    body,
    cancelText: "Decline",
    confirmText: "Agree & Continue",
    acknowledgement,
    onConfirm: accepted => {
      agreeToTerms(user.id, { ...selection, accepted });
      return () => navigate("#/setup");
    },
  });
}

function renderIdSetup(user, navigate) {
  const { view, card } = accessPage("ID verification");
  card.append(element("p", "supporting-text", "For this demo, select three sample images or skip this step."));
  const form = buildForm(card);
  const fields = {
    idType: field(form, "idType", "ID type", { choices: idTypes, required: true }),
    front: field(form, "front", "Front of ID", { type: "file", accept: "image/*", required: true }),
    back: field(form, "back", "Back of ID", { type: "file", accept: "image/*", required: true }),
    selfie: field(form, "selfie", "Selfie verification", { type: "file", accept: "image/*", required: true }),
  };
  const readValues = () => ({
    idType: fields.idType.value,
    front: fields.front.files[0],
    back: fields.back.files[0],
    selfie: fields.selfie.files[0],
  });
  fields.idType.addEventListener("change", () => {
    for (const input of [fields.front, fields.back, fields.selfie]) input.value = "";
  });
  wireForm(form, fields, readValues, idRules, button("Submit for review", "action", "submit"), id => {
    showTerms(user, { skipped: false, id }, navigate);
  });

  const skip = button("Skip for now", "secondary-action");
  skip.addEventListener("click", () => showTerms(user, { skipped: true }, navigate));
  card.append(skip);
  return view;
}

export function renderSetup(_params, { user, navigate, onLogout }) {
  let view;
  if (user.setupStep === "profile") view = renderWorkerProfile(user, navigate);
  if (user.setupStep === "id") view = renderIdSetup(user, navigate);
  if (user.setupStep === "complete") {
    const complete = accessPage("You're all set!");
    const pending = user.verificationStatus === "Pending verification";
    complete.card.append(element("p", "supporting-text", pending
      ? "Your account is ready. ID verification is pending."
      : "Your " + user.role + " account is ready. You can go to your dashboard."));
    const dashboard = button("Go to my dashboard");
    const error = errorLine();
    dashboard.addEventListener("click", () => {
      try {
        finishSetup(user.id);
        navigate("#/home");
      } catch {
        error.textContent = "Could not save setup. Try again.";
      }
    });
    complete.card.append(dashboard, error);
    view = complete.view;
  }
  if (!view) return null;

  const signOut = button("Log out", "secondary-action");
  signOut.addEventListener("click", () => openDialog({
    title: "Log out?",
    body: element("p", "supporting-text", "Sign in again to resume from your last saved step."),
    cancelText: "Cancel",
    confirmText: "Log out",
    onConfirm: () => onLogout(user.id),
  }));
  view.append(signOut);
  return view;
}


