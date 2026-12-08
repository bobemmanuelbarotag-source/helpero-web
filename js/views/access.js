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
    description: "Find and book a service",
    // Source: Android drawable/ic_user.xml.
    strokeWidth: "1.5",
    iconPaths: [
      "M12,12m-4,0a4,4 0,1 1,8 0a4,4 0,1 1,-8 0",
      "M20,21c0,-2.21 -1.79,-4 -4,-4L8,17c-2.21,0 -4,1.79 -4,4",
    ],
  },
  {
    id: "worker",
    title: "Worker",
    description: "Offer your skills",
    // Source: Android drawable/ic_briefcase.xml.
    strokeWidth: "1",
    iconPaths: [
      "M20,6h-4V4c0,-1.1 -.9,-2 -2,-2h-4c-1.1,0 -2,.9 -2,2v2H4c-1.1,0 -2,.9 -2,2v11c0,1.1 .9,2 2,2h16c1.1,0 2,-.9 2,-2V8c0,-1.1 -.9,-2 -2,-2zM10,4h4v2h-4zM20,19H4V8h16z",
      "M12,12m-1,0a1,1 0,1 1,2 0a1,1 0,1 1,-2 0",
    ],
  },
];

function createIcon(role) {
  const namespace = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(namespace, "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("width", "32");
  icon.setAttribute("height", "32");
  icon.setAttribute("fill", "none");
  icon.setAttribute("stroke", "currentColor");
  icon.setAttribute("stroke-width", role.strokeWidth);

  for (const data of role.iconPaths) {
    const path = document.createElementNS(namespace, "path");
    path.setAttribute("d", data);
    icon.append(path);
  }

  return icon;
}

export function renderRoleSelection() {
  const section = document.createElement("section");
  section.className = "access-panel role-selection";

  const logo = document.createElement("img");
  logo.className = "brand";
  logo.src = "./assets/logo.png";
  logo.alt = "HELPERO";

  const heading = document.createElement("h1");
  heading.textContent = "Continue as";

  const choices = document.createElement("nav");
  choices.className = "role-grid";
  choices.setAttribute("aria-label", "Choose a role");

  for (const role of roles) {
    choices.append(createCardLink({
      href: `#/login/${role.id}`,
      icon: createIcon(role),
      title: role.title,
      description: role.description,
    }));
  }

  section.append(logo, heading, choices);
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


