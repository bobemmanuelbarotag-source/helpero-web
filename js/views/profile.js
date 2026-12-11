import { categories, categoryLabel } from "../data/categories.js";
import { t } from "../i18n.js";
import { formatAddress } from "../data/locations.js";
import {
  addPortfolioItem, addSavedAddress, changePassword, deactivateAccount, deleteAccount,
  deleteSavedAddress, exportUserData, removePortfolioItem, saveAccount, setDefaultSavedAddress,
  submitIdVerification, workerCategories,
} from "../domain.js";
import { imageByRef, previewImage, releasePreviews, withImages } from "../media.js";
import {
  actionsRow, button, detailList, element, errorLine, field, formatAvailability, formatExperience,
  formatRate, formatSchedule, link, locationFields, openDialog, pageHeading, verificationNotice, wireForm,
} from "../ui.js";
import {
  accountRules, changePasswordRules, idRules, idTypes, portfolioItemRules, savedAddressRules,
} from "../validation.js";
import { buildWorkerDetailFields, readWorkerDetailFields } from "./worker-fields.js";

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
  const fallback = () => element("p", "supporting-text", "Review photo unavailable.");
  refs.forEach((ref, index) => {
    const image = imageByRef(ref, "Review photo " + (index + 1), fallback);
    gallery.append(image ?? fallback());
  });
  return gallery;
}

export function portfolioGallery(items) {
  const gallery = element("div", "photo-grid portfolio-grid");
  for (const item of items) {
    const figure = element("figure", "portfolio-item");
    const fallback = () => element("p", "supporting-text", "Portfolio photo unavailable.");
    const image = imageByRef(item.imageRef, item.title, fallback);
    figure.append(image ?? fallback(), element("figcaption", "supporting-text", item.title));
    gallery.append(figure);
  }
  return gallery;
}

export function renderProfile(_params, { user, onSwitchRole }) {
  const page = pageHeading(t("profile.title"));
  const notice = verificationNotice(
    user,
    user.role === "worker"
      ? "Verify your ID to appear in the public worker directory, apply for matching leads, and accept bookings."
      : "Verify your ID to book workers, post tasks, hire applicants, and message helpers.",
  );
  if (notice) page.append(notice);

  const card = element("section", "card flow-card");
  const identity = element("div", "person-row");
  identity.append(avatar(user), element("h2", "", user.name));

  const rolesList = (user.roles ?? [user.role]).map(r => r[0].toUpperCase() + r.slice(1)).join(" & ");
  const entries = [
    ["Active role", user.role === "worker" ? "Worker" : "Client"],
    ["Enabled roles", rolesList],
    ["Verification", user.verificationStatus],
    ["Email", user.email],
    ["Phone", user.phone],
  ];

  if (user.role === "worker") {
    if (user.location) entries.push(["Base location", user.location]);
    if (user.serviceAreaMunicipalities?.length) entries.push(["Service area", user.serviceAreaMunicipalities.join(", ")]);
    if (user.hourlyRatePHP != null) entries.push(["Hourly rate", formatRate(user.hourlyRatePHP)]);
    if (user.yearsExperience != null) entries.push(["Experience", formatExperience(user.yearsExperience)]);
    entries.push(["Availability", formatAvailability(user.availability)]);
    if (user.skillIds?.length) entries.push(["Skills", user.skillIds.map(categoryLabel).join(", ")]);
    if (user.certifications?.length) entries.push(["Certifications", user.certifications.join(" · ")]);
  } else {
    const defaultAddr = user.savedAddresses?.find(item => item.isDefault) ?? user.savedAddresses?.[0];
    if (defaultAddr) entries.push(["Default address", `${defaultAddr.label} — ${formatAddress(defaultAddr)}`]);
    if (user.savedAddresses?.length) entries.push(["Saved addresses", String(user.savedAddresses.length)]);
    if (user.preferredCategoryIds?.length) entries.push(["Preferred services", user.preferredCategoryIds.map(categoryLabel).join(", ")]);
  }

  const actions = actionsRow(
    link("Account details", "#/account", "action"),
    link("ID verification", "#/verify", "secondary-action"),
  );
  const publicService = user.role === "worker" ? workerCategories(user)[0] : null;
  if (publicService) actions.append(link("Public profile & reviews", "#/worker/" + user.id, "secondary-action"));

  const otherRole = user.role === "worker" ? "client" : "worker";
  const otherTitle = otherRole === "worker" ? "Worker" : "Client";
  const hasOther = user.roles?.includes(otherRole);
  const roleBtn = button(hasOther ? `Switch to ${otherTitle}` : `Also join as ${otherTitle}`, "secondary-action");
  roleBtn.addEventListener("click", () => {
    if (hasOther) {
      const go = onSwitchRole(otherRole);
      go?.();
    } else {
      openDialog({
        title: `Add ${otherTitle} role?`,
        body: element("p", "supporting-text", otherRole === "worker"
          ? "Enable the Worker role on this account and complete your worker profile next."
          : "Enable the Client role on this account so you can browse and book services."),
        cancelText: "Cancel",
        confirmText: `Add ${otherTitle} role`,
        onConfirm: () => onSwitchRole(otherRole),
      });
    }
  });
  actions.append(roleBtn);

  card.append(identity, detailList(entries));
  if (user.about) card.append(element("p", "supporting-text record-text", user.about));
  if (user.role === "worker" && user.portfolio?.length) {
    card.append(element("h3", "", "Portfolio"), portfolioGallery(user.portfolio));
  }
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

function renderSavedAddressesCard(user, navigate) {
  const section = element("section", "card flow-card flow-form");
  section.append(
    element("h2", "", "Saved addresses"),
    element("p", "supporting-text", "Your default address automatically pre-fills bookings and posted tasks."),
  );

  const list = element("ul", "records");
  if (!user.savedAddresses?.length) {
    list.append(element("li", "empty-state supporting-text", "No saved addresses yet. Add one below so you don't have to retype it when booking."));
  } else {
    for (const addr of user.savedAddresses) {
      const item = element("li", "saved-address-row");
      const text = element("div");
      const titleRow = element("div", "saved-address-title");
      titleRow.append(element("strong", "", addr.label));
      if (addr.isDefault) titleRow.append(element("span", "status-pill", "Default"));
      text.append(titleRow, element("p", "supporting-text", formatAddress(addr)));

      const controls = actionsRow();
      if (!addr.isDefault) {
        const makeDef = button("Set as default", "secondary-action");
        makeDef.addEventListener("click", () => {
          setDefaultSavedAddress(user.id, addr.id);
          navigate("#/account", true);
        });
        controls.append(makeDef);
      }
      const delBtn = button("Delete", "secondary-action danger-outline");
      delBtn.addEventListener("click", () => openDialog({
        title: `Remove "${addr.label}"?`,
        body: element("p", "supporting-text", "This saved address will be removed from your account."),
        cancelText: "Cancel",
        confirmText: "Remove address",
        danger: true,
        onConfirm: () => {
          deleteSavedAddress(user.id, addr.id);
          return () => navigate("#/account", true);
        },
      }));
      controls.append(delBtn);

      item.append(text, controls);
      list.append(item);
    }
  }
  section.append(list);

  const addForm = element("form", "access-form sub-form");
  addForm.noValidate = true;
  addForm.append(element("h3", "", "Add a saved address"));
  const labelInput = field(addForm, "addr-label", "Address label", {
    id: "addr-label", placeholder: "e.g., Home, Office, Parents' house", required: true,
  });
  const loc = locationFields(addForm, {}, { prefix: "saved", required: true, includeProvince: true });
  const defaultWrap = element("label", "consent");
  const defaultCheck = element("input");
  defaultCheck.type = "checkbox";
  defaultCheck.id = "saved-is-default";
  defaultCheck.checked = !user.savedAddresses?.length;
  defaultWrap.append(defaultCheck, document.createTextNode("Set as my default address"));
  addForm.append(defaultWrap);

  const fields = {
    label: labelInput,
    municipality: loc.municipality,
    barangay: loc.barangay,
    street: loc.street,
  };
  const readValues = () => ({
    label: labelInput.value,
    municipality: loc.municipality.value,
    barangay: loc.barangay.value,
    street: loc.street.value,
    isDefault: defaultCheck.checked,
  });
  wireForm(addForm, fields, readValues, savedAddressRules, button("Save address", "action", "submit"), values => {
    addSavedAddress(user.id, values);
    navigate("#/account", true);
  }, { sequential: false });

  section.append(addForm);
  return section;
}

function renderPortfolioCard(user, navigate) {
  const section = element("section", "card flow-card flow-form");
  section.append(
    element("h2", "", `Portfolio photos (${user.portfolio?.length ?? 0} / 6)`),
    element("p", "supporting-text", "Showcase examples of your work on your public worker profile. Photos survive page refreshes."),
  );

  if (user.portfolio?.length) {
    const grid = element("div", "photo-grid portfolio-grid");
    for (const item of user.portfolio) {
      const fig = element("figure", "portfolio-item");
      const fallback = () => element("p", "supporting-text", "Photo unavailable.");
      fig.append(imageByRef(item.imageRef, item.title, fallback) ?? fallback());
      fig.append(element("figcaption", "supporting-text", item.title));
      const removeBtn = button("Remove", "secondary-action danger-outline");
      removeBtn.addEventListener("click", () => openDialog({
        title: `Remove "${item.title}"?`,
        body: element("p", "supporting-text", "This photo will be removed from your portfolio."),
        cancelText: "Cancel",
        confirmText: "Remove",
        danger: true,
        onConfirm: async () => {
          await removePortfolioItem(user.id, item.id);
          return () => navigate("#/account", true);
        },
      }));
      fig.append(removeBtn);
      grid.append(fig);
    }
    section.append(grid);
  } else {
    section.append(element("p", "supporting-text", "No portfolio photos yet."));
  }

  if ((user.portfolio?.length ?? 0) < 6) {
    const form = element("form", "access-form sub-form");
    form.noValidate = true;
    form.append(element("h3", "", "Add a portfolio photo"));
    const fields = {
      title: field(form, "portfolio-item-title", "Photo caption / project title", {
        id: "portfolio-item-title", placeholder: "e.g., Sink pipe replacement", required: true,
      }),
      photo: field(form, "portfolio-item-photo", "Work photo", {
        id: "portfolio-item-photo", type: "file", accept: "image/*", required: true,
      }),
    };
    const readValues = () => ({ title: fields.title.value, photo: fields.photo.files[0] });
    wireForm(form, fields, readValues, portfolioItemRules, button("Add portfolio photo", "action", "submit"), async values => {
      await withImages([values.photo], ([ref]) => addPortfolioItem(user.id, values, ref));
      navigate("#/account", true);
    }, { sequential: false });
    section.append(form);
  }
  return section;
}

function renderChangePasswordCard(user, signal) {
  const section = element("section", "card flow-card flow-form");
  section.append(
    element("h2", "", "Change password"),
    element("p", "supporting-text", "Update your account password. Applies across all roles on this email."),
  );
  const statusLine = element("p", "status-notice");
  statusLine.setAttribute("role", "status");
  statusLine.hidden = true;
  section.append(statusLine);

  const form = element("form", "access-form");
  form.noValidate = true;
  const fields = {
    currentPassword: field(form, "currentPassword", "Current password", {
      type: "password", autocomplete: "current-password", required: true,
    }),
    newPassword: field(form, "newPassword", "New password", {
      type: "password", autocomplete: "new-password", required: true,
    }),
    confirmation: field(form, "confirmNewPassword", "Confirm new password", {
      id: "confirmNewPassword", type: "password", autocomplete: "new-password", required: true,
    }),
  };

  const readValues = () => ({
    currentPassword: fields.currentPassword.value,
    newPassword: fields.newPassword.value,
    confirmation: fields.confirmation.value,
  });

  wireForm(form, fields, readValues, changePasswordRules, button("Update password", "action", "submit"), async values => {
    statusLine.hidden = true;
    await changePassword(user.id, values, signal);
    form.reset();
    statusLine.textContent = "Your password has been updated.";
    statusLine.hidden = false;
  }, { sequential: false });

  section.append(form);
  return section;
}

function renderDataAndLifecycleCard(user, navigate, signal) {
  const section = element("section", "card flow-card flow-form danger-zone");
  section.append(
    element("h2", "", "Privacy, data & account"),
    element("p", "supporting-text", "Download a copy of your personal data, temporarily deactivate your account, or delete it permanently."),
  );

  const statusLine = element("p", "status-notice");
  statusLine.setAttribute("role", "status");
  statusLine.hidden = true;
  section.append(statusLine);

  const exportBtn = button("Export my data (JSON)", "secondary-action");
  exportBtn.addEventListener("click", () => {
    const payload = exportUserData(user.id);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `helpero-data-export-${dateStamp}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    statusLine.textContent = `Downloaded helpero-data-export-${dateStamp}.json.`;
    statusLine.hidden = false;
  });

  const deactivateBtn = button("Deactivate account", "secondary-action");
  deactivateBtn.addEventListener("click", () => {
    const body = element("div", "access-form");
    body.append(element("p", "supporting-text", "Deactivating hides your profile and signs you out. You can reactivate anytime by signing back in with your email and password."));
    const passwordInput = field(body, "deactivate-password", "Enter your current password", {
      id: "deactivate-password", type: "password", autocomplete: "current-password", required: true,
    });
    openDialog({
      title: "Deactivate your account?",
      body,
      cancelText: "Cancel",
      confirmText: "Deactivate account",
      danger: true,
      onConfirm: async () => {
        await deactivateAccount(user.id, passwordInput.value, signal);
        return () => navigate("#/", true);
      },
    });
  });

  const deleteBtn = button("Delete account permanently", "secondary-action danger-outline");
  deleteBtn.addEventListener("click", () => {
    const body = element("div", "access-form");
    body.append(element("p", "supporting-text", "Permanent deletion removes your account, saved addresses, open tasks, and uploaded photos. Pending bookings will be cancelled. This cannot be undone."));
    const confirmInput = field(body, "delete-confirm", "Type DELETE to confirm", {
      id: "delete-confirm", placeholder: "DELETE", required: true,
    });
    const passwordInput = field(body, "delete-password", "Enter your current password", {
      id: "delete-password", type: "password", autocomplete: "current-password", required: true,
    });
    openDialog({
      title: "Delete account permanently?",
      body,
      cancelText: "Cancel",
      confirmText: "Delete permanently",
      danger: true,
      onConfirm: async () => {
        await deleteAccount(user.id, passwordInput.value, confirmInput.value, signal);
        return () => navigate("#/", true);
      },
    });
  });

  section.append(actionsRow(exportBtn, deactivateBtn, deleteBtn));
  return section;
}

export function renderAccount(_params, { user, state, navigate, signal }) {
  const page = pageHeading("Account details", profileBack);
  const form = profileForm(page);
  form.append(element("h2", "", user.role === "worker" ? "Worker profile & contact details" : "Personal details & preferences"));

  const baseFields = {
    name: field(form, "name", "Full name", { value: user.name, autocomplete: "name", required: true }),
    email: field(form, "email", "Email", { value: user.email, type: "email", autocomplete: "email", required: true }),
    phone: field(form, "phone", "Phone number", { value: user.phone, type: "tel", autocomplete: "tel", required: true }),
    about: field(form, "about", "About me (optional)", { multiline: true, rows: 3, value: user.about ?? "" }),
  };

  let workerFields = null;
  let workerControls = {};
  if (user.role === "worker") {
    workerFields = buildWorkerDetailFields(form, user);
    const { _readCertifications, ...rest } = workerFields;
    workerControls = rest;
  }

  const services = servicesField(form, user);
  const avatarField = field(form, "avatar", "Profile photo (optional)", { type: "file", accept: "image/*" });

  const fields = {
    ...baseFields,
    ...workerControls,
    services,
    avatar: avatarField,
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
    name: fields.name.value,
    email: fields.email.value,
    phone: fields.phone.value,
    about: fields.about.value,
    ...(workerFields ? readWorkerDetailFields(workerFields) : {}),
    services: Array.from(fields.services.querySelectorAll("input:checked"), input => input.value),
    avatar: fields.avatar.files[0],
  });

  wireForm(form, fields, readValues, accountRules(state.users, user), button("Save changes", "action", "submit"), values => {
    openDialog({
      title: "Save account changes?",
      body: element("p", "supporting-text", "Your profile and existing conversations will show your updated details."),
      cancelText: "Keep editing",
      confirmText: "Save changes",
      onConfirm: async () => {
        if (values.avatar) {
          await withImages([values.avatar], ([ref]) => saveAccount(user.id, values, ref));
        } else {
          await saveAccount(user.id, values, clearAvatar ? null : undefined);
        }
        return () => navigate("#/profile", true);
      },
    });
  }, { sequential: false });

  const cancel = button("Back to profile", "secondary-action");
  cancel.addEventListener("click", () => {
    if (!dirty) {
      navigate("#/profile", true);
      return;
    }
    openDialog({
      title: "Discard account changes?",
      body: element("p", "supporting-text", "Your unsaved edits will be discarded."),
      cancelText: "Keep editing",
      confirmText: "Discard changes",
      onConfirm: () => () => navigate("#/profile", true),
    });
  });
  form.append(cancel);

  if (user.role === "worker") {
    page.append(renderPortfolioCard(user, navigate));
  } else {
    page.append(renderSavedAddressesCard(user, navigate));
  }
  page.append(
    renderChangePasswordCard(user, signal),
    renderDataAndLifecycleCard(user, navigate, signal),
  );
  return page;
}

export function renderVerify(_params, { user, navigate }) {
  const page = pageHeading("ID verification", profileBack);
  const status = element("section", "card flow-card");
  status.append(element("span", "status-pill" + (user.verificationStatus === "Rejected" ? " status-terminal" : ""), user.verificationStatus));

  if (user.verificationStatus === "Verified") {
    status.append(element("p", "", "Your identity is verified. You have full access to book workers, post tasks, appear in the directory, apply for leads, and accept jobs."));
  } else if (user.verificationStatus === "Pending verification") {
    status.append(
      element("p", "", "Your ID submission is waiting for administrator review. Verified-only features unlock as soon as a reviewer approves it."),
      element("p", "supporting-text", "Demo reviewer tip: sign out and open Reviewer sign-in (admin@helpero.com / password123) from the footer to approve or reject pending submissions."),
    );
  } else if (user.verificationStatus === "Rejected") {
    status.append(
      element("p", "field-error", "Your previous submission was rejected: " + (user.verificationSubmission?.rejectionReason || "Please upload clearer images and resubmit.")),
    );
  } else {
    status.append(element("p", "supporting-text", "Verify your identity to unlock booking workers, posting tasks, messaging helpers, appearing in the worker directory, applying for leads, and accepting jobs."));
  }

  if (user.verificationSubmission) {
    const submission = user.verificationSubmission;
    const rows = [
      ["ID type", submission.idType],
      ["Submitted", formatSchedule(submission.submittedAt)],
    ];
    if (submission.reviewedAt) rows.push(["Reviewed", formatSchedule(submission.reviewedAt)]);
    if (submission.reviewedBy) rows.push(["Reviewed by", submission.reviewedBy]);
    status.append(detailList(rows));

    if (submission.imageRefs?.length) {
      const samples = element("div", "photo-grid");
      const labels = ["Front of ID", "Back of ID", "Selfie"];
      submission.imageRefs.forEach((ref, index) => {
        const missing = () => element("p", "supporting-text", labels[index] + " preview unavailable.");
        samples.append(imageByRef(ref, labels[index] + " photo", missing) ?? missing());
      });
      status.append(samples);
    }
  }
  page.append(status);

  if (user.verificationStatus !== "Verified") {
    const form = profileForm(page);
    form.append(
      element("h2", "", user.verificationStatus === "Pending verification" ? "Replace submitted images" : "Submit ID for verification"),
      element("p", "supporting-text", "Upload clear photos of the front and back of your government ID plus a selfie. Images persist across page refreshes."),
    );
    const fields = {
      idType: field(form, "idType", "ID type", { choices: idTypes, required: true }),
      front: field(form, "front", "Front of ID", { type: "file", accept: "image/*", required: true }),
      back: field(form, "back", "Back of ID", { type: "file", accept: "image/*", required: true }),
      selfie: field(form, "selfie", "Selfie verification", { type: "file", accept: "image/*", required: true }),
    };
    fields.idType.addEventListener("change", () => {
      for (const input of [fields.front, fields.back, fields.selfie]) input.value = "";
    });
    const readValues = () => ({
      idType: fields.idType.value, front: fields.front.files[0], back: fields.back.files[0], selfie: fields.selfie.files[0],
    });
    wireForm(form, fields, readValues, idRules, button("Submit for verification", "action", "submit"), values => {
      openDialog({
        title: "Submit verification?",
        body: element("p", "supporting-text", "Your submission will enter the reviewer queue as Pending verification."),
        cancelText: "Back",
        confirmText: "Submit verification",
        onConfirm: async () => {
          await withImages([values.front, values.back, values.selfie], refs => submitIdVerification(user.id, values, refs));
          return () => navigate("#/verify");
        },
      });
    });
  }
  return page;
}
