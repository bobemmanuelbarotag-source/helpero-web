import { categories, categoryLabel } from "../data/categories.js";
import { barangaysByMunicipality, municipalities, province } from "../data/locations.js";
import { isListedWorker, resizeAvatar } from "../firebase/profiles.js";
import { actionsRow, button, choiceGroup, element, field, link, pageHeading, setOptions, wireForm } from "../ui.js";
import { normalizeMobile } from "../validation.js";
import { mountWorkerRating, mountWorkerReviews } from "./firebase-reviews.js";

function loadError(panel, message) {
  const error = element("p", "supporting-text", message);
  error.setAttribute("role", "status");
  const retry = button("Reload page", "secondary-action");
  retry.addEventListener("click", () => location.reload());
  panel.replaceChildren(error, retry);
}

function statusLine(text = "") {
  const line = element("p", "supporting-text", text);
  line.setAttribute("role", "status");
  return line;
}

function wrapForm(card, heading, description) {
  const form = element("form", "access-form");
  form.noValidate = true;
  card.append(element("h2", "", heading), element("p", "supporting-text", description), form);
  return form;
}

export function avatarView(profiles, uid, signal) {
  const box = element("span", "avatar cloud-avatar");
  let name = "";
  let url;
  let currentRevision;
  function release() {
    if (url) URL.revokeObjectURL(url);
    url = undefined;
  }
  function initials() {
    box.textContent = name.trim().split(/\s+/).filter(Boolean).slice(0, 2)
      .map(word => Array.from(word)[0].toUpperCase()).join("") || "?";
  }
  function setName(text) {
    name = text;
    if (!url) initials();
  }
  function show(record) {
    if (record?.revision && currentRevision?.isEqual(record.revision)) return;
    release();
    currentRevision = record?.revision;
    if (!record?.image || record.mime !== "image/jpeg") {
      initials();
      return;
    }
    url = URL.createObjectURL(new Blob([record.image.toUint8Array()], { type: "image/jpeg" }));
    const photo = element("img");
    photo.src = url;
    photo.alt = "";
    const source = url;
    photo.addEventListener("error", () => {
      if (source !== url) return;
      release();
      initials();
    }, { once: true });
    box.replaceChildren(photo);
  }
  signal.addEventListener("abort", release, { once: true });
  profiles.watchAvatar(uid, show, () => show(undefined), signal);
  initials();
  return { box, setName };
}

export function mountSharedIdentity(card, title, { user, signal }, profiles) {
  const avatar = avatarView(profiles, user.id, signal);
  avatar.setName(user.name);
  card.insertBefore(avatar.box, title);
  profiles.watchProfile(user.id, data => {
    const name = data?.displayName || user.name;
    avatar.setName(name);
    title.textContent = "Signed in as " + name + ".";
  }, () => {}, signal);
}

function profileForm(panel, { user, signal }, profiles, initial) {
  const form = wrapForm(panel, "Shared profile", "Signed-in HELPERO members can see this name, photo, bio and municipality.");
  const avatar = avatarView(profiles, user.id, signal);
  avatar.setName(initial.displayName);
  form.append(avatar.box);
  profiles.watchProfile(user.id, data => avatar.setName(data?.displayName || user.name), () => {}, signal);

  const displayName = field(form, "displayName", "Display name", { value: initial.displayName, maxLength: 80, required: true, autocomplete: "name" });
  const about = field(form, "about", "About me", { multiline: true, value: initial.about, maxLength: 300, rows: 3 });
  const municipality = field(form, "municipality", "Public municipality", { choices: municipalities });
  municipality.value = initial.municipality;
  let skills, available;
  if (user.role === "worker") {
    skills = choiceGroup(form, "workerSkill", "Skills", categories.map(item => item.label), {
      selected: initial.skillIds.map(categoryLabel),
    });
    const label = element("label", "cloud-check");
    available = element("input");
    available.type = "checkbox";
    available.checked = initial.available;
    label.append(available, document.createTextNode(" Available for work"));
    form.append(label);
    if (!initial.directoryApproved) {
      form.append(element("p", "supporting-text", "Worker listings appear once HELPERO approves your verification and setup."));
    }
  }

  const photo = field(form, "photo", "Profile photo", { type: "file", accept: "image/jpeg,image/png,image/webp" });
  const removeLabel = element("label", "cloud-check");
  const remove = element("input");
  remove.type = "checkbox";
  removeLabel.append(remove, document.createTextNode(" Remove profile photo"));
  form.append(removeLabel);
  photo.addEventListener("change", () => { if (photo.files.length) remove.checked = false; });
  remove.addEventListener("change", () => { if (remove.checked) photo.value = ""; });

  const status = statusLine();
  const values = () => {
    const checked = new Set(Array.from(skills?.querySelectorAll("input:checked") ?? [], input => input.value));
    return {
      displayName: displayName.value, about: about.value, municipality: municipality.value,
      skillIds: categories.filter(item => checked.has(item.label)).map(item => item.id),
      available: available?.checked ?? false, photo: photo.files[0], remove: remove.checked,
    };
  };
  wireForm(form, { displayName, about, municipality, photo }, values, null, button("Save shared profile", "action", "submit"), async draft => {
    status.textContent = "";
    const avatarEdit = draft.remove ? null : draft.photo ? await resizeAvatar(draft.photo) : undefined;
    if (signal.aborted) return;
    await profiles.saveProfile(user, draft, avatarEdit);
    if (signal.aborted) return;
    if (draft.photo === photo.files[0]) photo.value = "";
    if (draft.remove) remove.checked = false;
    status.textContent = "Shared profile saved.";
  });
  form.append(status);
}

function contactForm(panel, { user, signal }, profiles, initial) {
  const form = wrapForm(panel, "Private contact details", "Only you can read these details in HELPERO.");
  const phone = field(form, "phone", "PH mobile number", { type: "tel", value: initial.phone, autocomplete: "tel", maxLength: 25 });
  const municipality = field(form, "contactMunicipality", "Contact municipality", { choices: municipalities });
  const barangay = field(form, "barangay", "Barangay", { choices: [] });
  const street = field(form, "street", "Street address", { value: initial.street, maxLength: 150, autocomplete: "street-address" });
  function updateBarangays(selected = "") {
    setOptions(barangay, barangaysByMunicipality[municipality.value] ?? [], "Select barangay");
    barangay.value = selected;
    barangay.disabled = !municipality.value;
  }
  municipality.value = initial.municipality;
  updateBarangays(initial.barangay);
  municipality.addEventListener("change", () => updateBarangays());
  const status = statusLine();
  const values = () => ({ phone: phone.value, municipality: municipality.value, barangay: barangay.value, street: street.value });
  wireForm(form, { phone, contactMunicipality: municipality, barangay, street }, values, null,
    button("Save private details", "action", "submit"), async draft => {
      status.textContent = "";
      if (signal.aborted) return;
      await profiles.saveContact(user.id, draft);
      if (signal.aborted) return;
      if (phone.value === draft.phone) {
        phone.value = normalizeMobile(draft.phone);
        phone.dispatchEvent(new Event("input", { bubbles: true }));
      }
      status.textContent = "Private details saved.";
    });
  form.append(status);
}

export function renderProfileEditor(card, context, profiles) {
  const panel = element("div", "cloud-profile-editor");
  panel.append(statusLine("Loading profile…"));
  card.append(panel);
  profiles.editorData(context.user).then(({ profile, contact }) => {
    if (context.signal.aborted) return;
    panel.replaceChildren();
    profileForm(panel, context, profiles, profile);
    contactForm(panel, context, profiles, contact);
  }).catch(() => {
    if (!context.signal.aborted) loadError(panel, "Could not load your profile details.");
  });
}

function personDetails(record, showSkills) {
  const details = element("div", "cloud-person-details");
  if (record.municipality) details.append(element("p", "supporting-text", record.municipality + ", " + province));
  if (showSkills && record.skillIds?.length) {
    details.append(element("p", "supporting-text", record.skillIds.map(categoryLabel).join(" · ")));
  }
  return details;
}

export function renderSharedProfile(profiles, context, uid, workerOnly = false, startChat, reviews) {
  const { user, signal, query } = context;
  const own = user.id === uid;
  const back = workerOnly && user.role === "client" ? "#/workers" : "#/home";
  const page = pageHeading(workerOnly ? "Worker profile" : "Profile", { text: "Back", href: back });
  const panel = element("article", "card flow-card cloud-member-profile");
  panel.append(statusLine("Loading profile…"));
  page.append(panel);
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) {
    panel.replaceChildren(statusLine("This profile is unavailable."));
    return page;
  }

  const avatar = avatarView(profiles, uid, signal);
  let reviewPanel;
  signal.addEventListener("abort", () => reviewPanel?.controller.abort(), { once: true });
  profiles.watchProfile(uid, record => {
    if ((workerOnly && !isListedWorker(record)) || (!own && !record)) {
      panel.replaceChildren(statusLine("This profile is unavailable."));
      reviewPanel?.controller.abort();
      reviewPanel?.section.remove();
      reviewPanel = undefined;
      return;
    }
    const name = record?.displayName || user.name;
    avatar.setName(name);
    const title = element("h2", "", name);
    panel.replaceChildren(avatar.box, title, personDetails(record ?? {}, workerOnly || own));
    if (record?.about) panel.append(element("p", "cloud-bio", record.about));
    if (workerOnly && user.role === "client" && user.id !== uid && user.bookingVerified) {
      panel.append(link("Book worker", "#/book/" + encodeURIComponent(uid), "action"));
      if (startChat) {
        const selected = query.get("category");
        const primary = record.skillIds.includes(selected) ? selected : record.skillIds[0];
        panel.append(startChat({ clientId: user.id, workerId: uid, categoryId: primary }, record.skillIds));
      }
    }
    if (!workerOnly && own && !query.has("user")) {
      if (record) {
        const share = new URL(location.href);
        share.hash = "#/profile?user=" + encodeURIComponent(uid);
        const shareUrl = field(panel, "profileLink", "Profile link for signed-in members", { value: share.href, readOnly: true });
        shareUrl.addEventListener("focus", () => shareUrl.select());
      }
      panel.append(link("Edit profile", "#/account", "action"));
    }
    if (!reviewPanel && reviews && (workerOnly || (own && user.roles.includes("worker")))) {
      const section = element("div");
      const controller = new AbortController();
      mountWorkerReviews(section, reviews, profiles, uid, { user, signal: controller.signal });
      page.append(section);
      reviewPanel = { controller, section };
    }
  }, () => loadError(panel, "Could not load this profile."), signal);
  return page;
}

export function renderSharedDirectory(profiles, { categoryId }, { signal }, reviews) {
  const category = categories.find(item => item.id === categoryId);
  const invalid = Boolean(categoryId && categoryId !== "all" && !category);
  const page = pageHeading("Worker directory", { text: "Back to dashboard", href: "#/home" });
  const panel = element("section", "card flow-card");
  const filter = field(panel, "workerCategory", "Category", { choices: [] });
  filter.replaceChildren(new Option("All categories", "all"), ...categories.map(item => new Option(item.label, item.id)));
  filter.value = category?.id ?? "all";
  filter.addEventListener("change", () => { location.hash = "#/workers/" + filter.value; });
  const records = element("div", "records cloud-directory");
  records.append(statusLine(invalid ? "This category is unavailable." : "Loading workers…"));
  panel.append(records);
  page.append(panel);
  if (invalid) return page;

  let currentCards;
  signal.addEventListener("abort", () => currentCards?.abort(), { once: true });
  profiles.watchDirectory(category?.id, workers => {
    currentCards?.abort();
    currentCards = new AbortController();
    const cards = workers.map(worker => {
      const avatar = avatarView(profiles, worker.id, currentCards.signal);
      avatar.setName(worker.displayName);
      const card = element("article", "card cloud-worker-card");
      const heading = element("h2", "", worker.displayName);
      const detail = personDetails(worker, true);
      const profile = link("View profile", "#/worker/" + encodeURIComponent(worker.id), "secondary-action");
      profile.setAttribute("aria-label", "View profile for " + worker.displayName);
      const rating = element("p", "supporting-text");
      if (reviews) mountWorkerRating(rating, reviews, worker.id, currentCards.signal);
      card.append(avatar.box, heading, detail, rating, profile);
      return card;
    });
    records.replaceChildren(...(cards.length ? cards : [statusLine("No available verified workers in this category.")]));
  }, () => {
    currentCards?.abort();
    loadError(records, "Could not load the worker directory.");
  }, signal);
  return page;
}
