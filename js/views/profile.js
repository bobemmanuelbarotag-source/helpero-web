import { categories, categoryLabel } from "../data/categories.js";
import { saveAccount, submitIdVerification, workerCategories } from "../domain.js";
import { imageByRef, previewImage, releasePreviews, withImages } from "../media.js";
import {
  actionsRow, button, detailList, element, errorLine, field, formatSchedule,
  link, openDialog, pageHeading, wireForm,
} from "../ui.js";
import { accountRules, idRules, idTypes } from "../validation.js";

const profileBack = { text: "Back to profile", href: "#/profile" };

export function avatar(user) {
  function fallback() {
    const initials = user?.name?.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
    const icon = element("span", "avatar", initials || "?");
    icon.setAttribute("aria-hidden", "true");
    return icon;
  }

  const image = user?.avatarRef && imageByRef(user.avatarRef, "", fallback);
  if (!image) return fallback();
  image.className = "avatar";
  return image;
}

export function reviewPhotos(refs) {
  const gallery = element("div", "photo-grid");
  const fallback = () => element("p", "supporting-text", "Review photo unavailable after refresh.");
  refs.forEach((ref, index) => {
    const image = imageByRef(ref, "Review photo " + (index + 1), fallback);
    gallery.append(image ?? fallback());
  });
  return gallery;
}

export function renderProfile(_params, { user }) {
  const page = pageHeading("My profile");
  const card = element("section", "card flow-card");
  const identity = element("div", "person-row");
  identity.append(avatar(user), element("h2", "", user.name));
  const entries = [
    ["Role", user.role === "worker" ? "Worker" : "Client"],
    ["Verification", user.verificationStatus],
    ["Email", user.email],
    ["Phone", user.phone],
  ];
  if (user.location) entries.push(["Location", user.location]);
  const services = user.role === "worker" ? user.skillIds : user.preferredCategoryIds;
  if (services?.length) entries.push([user.role === "worker" ? "Skills" : "Preferred services", services.map(categoryLabel).join(", ")]);
  const actions = actionsRow(link("Account details", "#/account", "action"),
    link("ID verification", "#/verify", "secondary-action"));
  const publicService = user.role === "worker" ? workerCategories(user)[0] : null;
  if (publicService) actions.append(link("Public profile & reviews", "#/worker/" + user.id, "secondary-action"));
  card.append(identity, detailList(entries));
  if (user.about) card.append(element("p", "supporting-text record-text", user.about));
  card.append(actions);
  page.append(card);
  return page;
}

function profileForm(page) {
  const form = element("form", "card flow-card flow-form access-form");
  form.noValidate = true;
  page.append(form);
  return form;
}

function servicesField(form, user) {
  const worker = user.role === "worker";
  const selected = worker ? user.skillIds : user.preferredCategoryIds ?? [];
  const group = element("fieldset", "skills");
  group.id = "services";
  group.setAttribute("aria-describedby", "services-error");
  group.append(element("legend", "field-label", worker ? "Skills" : "Preferred services"));
  const choices = element("div", "skill-choices");
  for (const category of categories) {
    const label = element("label", "skill-option");
    const check = element("input");
    check.type = "checkbox";
    check.name = "services";
    check.value = category.id;
    check.checked = selected.includes(category.id);
    label.append(check, document.createTextNode(category.label));
    choices.append(label);
  }
  group.append(choices, errorLine("services-error"));
  form.append(group);
  return group;
}

export function renderAccount(_params, { user, state, navigate }) {
  const page = pageHeading("Account details");
  const form = profileForm(page);
  const fields = {
    name: field(form, "name", "Full name", { value: user.name, autocomplete: "name", required: true }),
    email: field(form, "email", "Email", { value: user.email, type: "email", autocomplete: "email", required: true }),
    phone: field(form, "phone", "Phone number", { value: user.phone, type: "tel", autocomplete: "tel", required: true }),
    about: field(form, "about", "About me (optional)", { multiline: true, rows: 3, value: user.about ?? "" }),
    location: field(form, "location", "Location", { value: user.location ?? "", required: user.role === "worker" }),
    services: servicesField(form, user),
    avatar: field(form, "avatar", "Profile photo (optional)", { type: "file", accept: "image/*" }),
  };
  const preview = element("div", "person-row");
  const photoTools = actionsRow(preview);
  const removePhoto = button("Remove photo", "secondary-action");
  form.append(photoTools);
  let clearAvatar = false;
  let dirty = false;

  function showPhoto() {
    releasePreviews(preview);
    preview.replaceChildren();
    const file = fields.avatar.files[0];
    if (file && file.type.startsWith("image/")) {
      const image = previewImage(file, "Selected profile photo", () => avatar({ ...user, avatarRef: null }));
      image.className = "avatar";
      preview.append(image);
    } else {
      preview.append(avatar(clearAvatar ? { ...user, avatarRef: null } : user));
    }
    if (file || (user.avatarRef && !clearAvatar)) photoTools.append(removePhoto);
    else removePhoto.remove();
  }

  fields.avatar.addEventListener("change", () => {
    if (fields.avatar.files[0]) clearAvatar = false;
    dirty = true;
    showPhoto();
  });
  removePhoto.addEventListener("click", () => {
    fields.avatar.value = "";
    clearAvatar = true;
    dirty = true;
    showPhoto();
    fields.avatar.focus();
  });
  form.addEventListener("input", () => { dirty = true; });
  form.addEventListener("change", () => { dirty = true; });
  showPhoto();

  const readValues = () => ({
    name: fields.name.value, email: fields.email.value, phone: fields.phone.value,
    about: fields.about.value, location: fields.location.value,
    services: Array.from(fields.services.querySelectorAll("input:checked"), input => input.value),
    avatar: fields.avatar.files[0],
  });

  wireForm(form, fields, readValues, accountRules(state.users, user), button("Save changes", "action", "submit"), values => {
    openDialog({
      title: "Save account changes?",
      body: element("p", "supporting-text", "Your profile and existing conversations will show your updated details."),
      cancelText: "Keep editing",
      confirmText: "Save changes",
      onConfirm: () => {
        if (values.avatar) withImages([values.avatar], ([ref]) => saveAccount(user.id, values, ref));
        else saveAccount(user.id, values, clearAvatar ? null : undefined);
        return () => navigate("#/profile", true);
      },
    });
  }, { sequential: false });

  const cancel = button("Cancel", "secondary-action");
  cancel.addEventListener("click", () => {
    if (!dirty) {
      navigate("#/profile", true);
      return;
    }
    openDialog({
      title: "Discard account changes?",
      body: element("p", "supporting-text", "Your saved account details will stay as they were."),
      cancelText: "Keep editing",
      confirmText: "Discard changes",
      onConfirm: () => () => navigate("#/profile", true),
    });
  });
  page.append(cancel);
  return page;
}

export function renderVerify(_params, { user, navigate }) {
  const page = pageHeading("ID verification", profileBack);
  const status = element("section", "card flow-card");
  status.append(element("span", "status-pill", user.verificationStatus));
  if (user.verificationSubmission) {
    const submission = user.verificationSubmission;
    status.append(detailList([["ID type", submission.idType], ["Submitted", formatSchedule(submission.submittedAt)]]));
    if (submission.imageRefs?.length) {
      const samples = element("div", "photo-grid");
      const labels = ["Front of ID", "Back of ID", "Selfie"];
      submission.imageRefs.forEach((ref, index) => {
        const missing = () => element("p", "supporting-text", labels[index] + " preview unavailable.");
        samples.append(imageByRef(ref, labels[index] + " sample", missing) ?? missing());
      });
      status.append(samples);
    }
  }
  page.append(status);
  const form = profileForm(page);
  form.append(element("p", "supporting-text", "Use three sample images for this classroom demo."));
  const fields = {
    idType: field(form, "idType", "ID type", { choices: idTypes, required: true }),
    front: field(form, "front", "Front of ID", { type: "file", accept: "image/*", required: true }),
    back: field(form, "back", "Back of ID", { type: "file", accept: "image/*", required: true }),
    selfie: field(form, "selfie", "Selfie verification", { type: "file", accept: "image/*", required: true }),
  };
  fields.idType.addEventListener("change", () => {
    for (const field of [fields.front, fields.back, fields.selfie]) field.value = "";
  });
  const readValues = () => ({
    idType: fields.idType.value, front: fields.front.files[0], back: fields.back.files[0], selfie: fields.selfie.files[0],
  });
  wireForm(form, fields, readValues, idRules, button("Submit for verification", "action", "submit"), values => {
    openDialog({
      title: "Submit verification?",
      body: element("p", "supporting-text", "The submission will be marked Pending verification."),
      cancelText: "Back",
      confirmText: "Submit verification",
      onConfirm: () => {
        withImages([values.front, values.back, values.selfie], refs => submitIdVerification(user.id, values, refs));
        return () => navigate("#/verify");
      },
    });
  });
  return page;
}
