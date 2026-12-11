import { reviewVerification } from "../domain.js";
import { imageByRef } from "../media.js";
import { actionsRow, button, detailList, element, field, formatSchedule, openDialog, pageHeading } from "../ui.js";
import { avatar } from "./profile.js";

function renderIdImages(refs) {
  if (!refs?.length) {
    return element("p", "supporting-text", "No sample images attached for this seeded submission.");
  }
  const grid = element("div", "photo-grid");
  const labels = ["Front of ID", "Back of ID", "Selfie"];
  refs.forEach((ref, index) => {
    const wrap = element("figure", "id-figure");
    const missing = () => element("p", "supporting-text", (labels[index] ?? "ID image") + " unavailable.");
    wrap.append(imageByRef(ref, labels[index] ?? "Verification photo", missing) ?? missing());
    wrap.append(element("figcaption", "supporting-text", labels[index] ?? `Image ${index + 1}`));
    grid.append(wrap);
  });
  return grid;
}

export function renderAdminVerifications(_params, { state, user, navigate }) {
  const page = pageHeading("ID verification review");
  page.append(element("p", "supporting-text", "Review member identity submissions. Approving unlocks booking, task posting, directory visibility, and job applications."));

  const pending = state.users.filter(item => !item.roles.includes("admin") && item.verificationStatus === "Pending verification");
  const reviewed = state.users.filter(item =>
    !item.roles.includes("admin") &&
    ["Verified", "Rejected"].includes(item.verificationStatus) &&
    item.verificationSubmission?.reviewedAt);

  const pendingSection = element("section", "dashboard-section");
  pendingSection.append(element("h2", "", `Pending review (${pending.length})`));
  const pendingList = element("ul", "records");
  if (!pending.length) {
    pendingList.append(element("li", "card empty-state supporting-text", "No pending ID verification submissions right now."));
  }

  for (const member of pending) {
    const card = element("li", "card flow-card");
    const identity = element("div", "person-row");
    const heading = element("div");
    heading.append(
      element("h3", "", member.name),
      element("p", "supporting-text", `${member.roles.map(r => r[0].toUpperCase() + r.slice(1)).join(" & ")} · ${member.email || member.phone}`),
    );
    identity.append(avatar(member), heading);

    const sub = member.verificationSubmission;
    const details = detailList([
      ["Status", member.verificationStatus],
      ["ID type", sub?.idType ?? "Not specified"],
      ["Submitted", sub?.submittedAt ? formatSchedule(sub.submittedAt) : "—"],
      ...(member.location ? [["Location", member.location]] : []),
    ]);

    const approveBtn = button("Approve verification", "action");
    approveBtn.addEventListener("click", () => openDialog({
      title: `Approve ${member.name}?`,
      body: element("p", "supporting-text", "Their account will be marked Verified immediately and all verified-only features will unlock."),
      cancelText: "Cancel",
      confirmText: "Approve verification",
      onConfirm: () => {
        reviewVerification(user.id, member.id, { decision: "approve" });
        return () => navigate("#/admin/verifications");
      },
    }));

    const rejectBtn = button("Reject verification", "secondary-action danger-outline");
    rejectBtn.addEventListener("click", () => {
      const body = element("div", "access-form");
      body.append(element("p", "supporting-text", `Provide a clear reason so ${member.name} knows what to fix when resubmitting.`));
      const reasonInput = field(body, "reason", "Rejection reason", {
        multiline: true, rows: 3, placeholder: "e.g., ID photo is blurry or selfie does not match.", required: true,
      });
      openDialog({
        title: `Reject ${member.name}?`,
        body,
        cancelText: "Cancel",
        confirmText: "Reject submission",
        danger: true,
        onConfirm: () => {
          reviewVerification(user.id, member.id, { decision: "reject", reason: reasonInput.value });
          return () => navigate("#/admin/verifications");
        },
      });
    });

    card.append(identity, details, renderIdImages(sub?.imageRefs), actionsRow(approveBtn, rejectBtn));
    pendingList.append(card);
  }
  pendingSection.append(pendingList);

  const historySection = element("section", "dashboard-section");
  historySection.append(element("h2", "", `Reviewed accounts (${reviewed.length})`));
  const historyList = element("ul", "records");
  if (!reviewed.length) {
    historyList.append(element("li", "card empty-state supporting-text", "No reviewed submissions yet."));
  }
  for (const member of reviewed) {
    const sub = member.verificationSubmission;
    const card = element("li", "card flow-card");
    const identity = element("div", "person-row");
    identity.append(avatar(member), element("strong", "", member.name));
    const pill = element("span", "status-pill" + (member.verificationStatus === "Rejected" ? " status-terminal" : ""), member.verificationStatus);
    const rows = [
      ["Roles", member.roles.map(r => r[0].toUpperCase() + r.slice(1)).join(" & ")],
      ["ID type", sub.idType ?? "—"],
      ["Reviewed", formatSchedule(sub.reviewedAt)],
      ...(sub.rejectionReason ? [["Rejection reason", sub.rejectionReason]] : []),
    ];
    card.append(identity, pill, detailList(rows));
    historyList.append(card);
  }
  historySection.append(historyList);

  page.append(pendingSection, historySection);
  return page;
}
