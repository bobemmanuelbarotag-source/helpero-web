import { municipalities } from "../data/locations.js";
import { weekDays } from "../validation.js";
import { actionsRow, button, choiceGroup, element, errorLine, field, locationFields } from "../ui.js";

export function certificationsEditor(container, initial = []) {
  const items = [...initial];
  const group = element("fieldset", "skills cert-editor");
  group.id = "certifications";
  group.setAttribute("aria-describedby", "certifications-error");
  group.append(element("legend", "field-label", "Certifications & training (optional)"));

  const addRow = element("div", "inline-add-row");
  const input = element("input");
  input.type = "text";
  input.id = "cert-input";
  input.placeholder = "e.g., TESDA NC II — Plumbing";
  input.setAttribute("aria-label", "Add certification");
  const addBtn = button("Add", "secondary-action");
  const inlineError = errorLine("certifications-error");
  const list = element("ul", "chip-list");

  function renderChips() {
    list.replaceChildren();
    if (!items.length) {
      list.append(element("li", "supporting-text", "No certifications added yet."));
      return;
    }
    items.forEach((cert, index) => {
      const li = element("li", "cert-chip");
      li.append(element("span", "", cert));
      const remove = button("Remove", "chip-remove");
      remove.setAttribute("aria-label", "Remove " + cert);
      remove.addEventListener("click", () => {
        items.splice(index, 1);
        renderChips();
        group.dispatchEvent(new Event("change", { bubbles: true }));
      });
      li.append(remove);
      list.append(li);
    });
  }

  function addItem() {
    const value = input.value.trim();
    if (!value) return;
    if (value.length < 2 || value.length > 100) {
      inlineError.textContent = "Certification must be between 2 and 100 characters.";
      return;
    }
    if (items.length >= 10) {
      inlineError.textContent = "You can add up to 10 certifications.";
      return;
    }
    if (items.some(existing => existing.toLowerCase() === value.toLowerCase())) {
      inlineError.textContent = "That certification is already listed.";
      return;
    }
    inlineError.textContent = "";
    items.push(value);
    input.value = "";
    renderChips();
    group.dispatchEvent(new Event("change", { bubbles: true }));
    input.focus();
  }

  addBtn.addEventListener("click", addItem);
  input.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      addItem();
    }
  });

  addRow.append(input, addBtn);
  group.append(addRow, list, inlineError);
  container.append(group);
  renderChips();

  return {
    control: group,
    getValues: () => [...items],
  };
}

export function buildWorkerDetailFields(form, user = {}) {
  const loc = locationFields(form, user.address ?? {}, { required: true, includeProvince: true });

  const serviceArea = choiceGroup(
    form,
    "serviceArea",
    "Service area (municipalities you cover)",
    municipalities,
    { selected: user.serviceAreaMunicipalities?.length ? user.serviceAreaMunicipalities : (user.address?.municipality ? [user.address.municipality] : []) },
  );

  // Auto-select base municipality in service area if none chosen yet.
  loc.municipality.addEventListener("change", () => {
    const mun = loc.municipality.value;
    if (!mun) return;
    const checked = serviceArea.querySelectorAll("input:checked");
    if (!checked.length) {
      const box = Array.from(serviceArea.querySelectorAll("input")).find(input => input.value === mun);
      if (box) box.checked = true;
    }
  });

  const rateExpRow = element("div", "field-row");
  const hourlyRate = field(rateExpRow, "hourlyRate", "Hourly rate (PHP)", {
    inputMode: "decimal",
    placeholder: "250",
    value: user.hourlyRatePHP != null ? String(user.hourlyRatePHP) : "",
    required: true,
  });
  const yearsExperience = field(rateExpRow, "yearsExperience", "Years of experience", {
    type: "number",
    min: "0",
    max: "60",
    step: "1",
    placeholder: "2",
    value: user.yearsExperience != null ? String(user.yearsExperience) : "",
    required: true,
  });
  form.append(rateExpRow);

  const availabilityDays = choiceGroup(
    form,
    "availabilityDays",
    "Available days",
    weekDays,
    { selected: user.availability?.days?.length ? user.availability.days : ["Mon", "Tue", "Wed", "Thu", "Fri"] },
  );

  const hoursRow = element("div", "field-row");
  const availabilityStart = field(hoursRow, "availabilityStart", "Available from", {
    type: "time",
    value: user.availability?.startTime || "08:00",
    required: true,
  });
  const availabilityEnd = field(hoursRow, "availabilityEnd", "Available until", {
    type: "time",
    value: user.availability?.endTime || "17:00",
    required: true,
  });
  form.append(hoursRow);

  const availabilityNote = field(form, "availabilityNote", "Availability note (optional)", {
    placeholder: "e.g., Flexible on weekends or rush jobs",
    value: user.availability?.note ?? "",
  });

  const certs = certificationsEditor(form, user.certifications ?? []);

  return {
    municipality: loc.municipality,
    barangay: loc.barangay,
    street: loc.street,
    serviceArea,
    hourlyRate,
    yearsExperience,
    availabilityDays,
    availabilityStart,
    availabilityEnd,
    availabilityNote,
    certifications: certs.control,
    _readCertifications: certs.getValues,
  };
}

export function readWorkerDetailFields(fields) {
  return {
    municipality: fields.municipality.value,
    barangay: fields.barangay.value,
    street: fields.street.value,
    serviceArea: Array.from(fields.serviceArea.querySelectorAll("input:checked"), input => input.value),
    hourlyRate: fields.hourlyRate.value,
    yearsExperience: fields.yearsExperience.value,
    availabilityDays: Array.from(fields.availabilityDays.querySelectorAll("input:checked"), input => input.value),
    availabilityStart: fields.availabilityStart.value,
    availabilityEnd: fields.availabilityEnd.value,
    availabilityNote: fields.availabilityNote.value,
    certifications: fields._readCertifications(),
  };
}

export function stagedPortfolioEditor(container) {
  const staged = [];
  const box = element("fieldset", "skills portfolio-editor");
  box.id = "portfolio-setup";
  box.append(element("legend", "field-label", "Portfolio photos (optional, up to 6)"));
  box.append(element("p", "supporting-text", "Add photos of past work so clients can see your quality. You can also manage these later in Account details."));

  const titleInput = field(box, "portfolio-title", "Photo caption / project title", {
    id: "portfolio-title", placeholder: "e.g., Kitchen deep clean in Daet",
  });
  const fileInput = field(box, "portfolio-photo", "Work photo", {
    id: "portfolio-photo", type: "file", accept: "image/*",
  });
  const addErr = errorLine();
  const addBtn = button("Add to portfolio", "secondary-action");
  const list = element("ul", "records portfolio-stage-list");

  function renderList() {
    list.replaceChildren();
    if (!staged.length) {
      list.append(element("li", "supporting-text", "No portfolio photos added yet."));
      return;
    }
    staged.forEach((item, index) => {
      const li = element("li", "portfolio-stage-item");
      li.append(element("span", "", `${item.title} (${item.file.name})`));
      const remove = button("Remove", "chip-remove");
      remove.addEventListener("click", () => {
        staged.splice(index, 1);
        renderList();
      });
      li.append(remove);
      list.append(li);
    });
  }

  addBtn.addEventListener("click", () => {
    const title = titleInput.value.trim();
    const file = fileInput.files[0];
    if (staged.length >= 6) {
      addErr.textContent = "You can add up to 6 portfolio photos.";
      return;
    }
    if (title.length < 2) {
      addErr.textContent = "Enter a short title (at least 2 characters).";
      titleInput.focus();
      return;
    }
    if (!file || !file.type.startsWith("image/")) {
      addErr.textContent = "Choose a valid image file.";
      fileInput.focus();
      return;
    }
    addErr.textContent = "";
    staged.push({ title, file });
    titleInput.value = "";
    fileInput.value = "";
    renderList();
  });

  box.append(actionsRow(addBtn), addErr, list);
  container.append(box);
  renderList();

  return { getItems: () => [...staged] };
}
