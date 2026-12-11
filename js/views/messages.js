import { categoryLabel } from "../data/categories.js";
import { t } from "../i18n.js";
import {
  blockUser, conversationRelatedBooking, conversationRelatedTask, deleteMessage, hasBlocked,
  isBlockedBetween, markConversationRead, ownsItem, reportConversation, sendBookingMessage,
  unblockUser, unreadMessageCount,
} from "../domain.js";
import {
  downloadAttachmentByRef, fileBlobByRef, formatFileSize, imageByRef, previewImage,
  releasePreviews, withImages,
} from "../media.js";
import { userById } from "../store.js";
import {
  actionsRow, button, contactLinks, detailList, element, errorLine, field, formatSchedule,
  link, openDialog, pageHeading, wireForm,
} from "../ui.js";
import {
  allowedAttachmentAccept, MAX_MESSAGE_LENGTH, messageRules, reportCategories,
} from "../validation.js";
import { avatar } from "./profile.js";

function otherParty(state, thread, user) {
  return userById(state, user.role === "client" ? thread.workerId : thread.clientId);
}

function lastMessagePreview(last) {
  if (!last) return "Start the conversation.";
  if (last.deleted) return "Message deleted";
  if (last.text) return last.text;
  if (last.attachmentRef || last.imageRef) {
    return last.attachmentName && !last.imageRef ? `File: ${last.attachmentName}` : "Photo";
  }
  return "Start the conversation.";
}

export function renderMessages(_params, { state, user }) {
  const page = pageHeading(t("messages.title"));
  const assistant = element("section", "card flow-card assistant-inbox");
  assistant.append(
    link(t("dash.askHelpero"), "#/assistant"),
    element("p", "supporting-text", "Preview the automated help assistant."),
  );
  page.append(assistant);
  const list = element("ul", "records");
  const conversations = state.conversations.filter(thread => ownsItem(thread, user)).reverse()
    .map(thread => ({
      thread,
      last: state.messages.findLast(message => message.conversationId === thread.id),
      unread: unreadMessageCount(state, thread, user),
    }))
    .sort((a, b) => (b.last?.sentAt ?? "").localeCompare(a.last?.sentAt ?? ""));

  for (const { thread, last, unread } of conversations) {
    const row = element("li", "card flow-card" + (unread > 0 ? " thread-unread" : ""));
    const person = otherParty(state, thread, user);
    const otherId = user.role === "client" ? thread.workerId : thread.clientId;
    const blocked = isBlockedBetween(state, user.id, otherId);

    const identity = element("div", "person-row");
    const content = element("div", "thread-content");
    const titleRow = element("div", "thread-title-row");
    if (unread > 0) {
      const dot = element("span", "unread-dot");
      dot.setAttribute("aria-hidden", "true");
      titleRow.append(dot);
    }
    titleRow.append(link((person?.name ?? "Deleted account") + " · " + categoryLabel(thread.categoryId), "#/chat/" + thread.id));
    if (unread > 0) {
      titleRow.append(element("span", "unread-count-pill", `${unread} new`));
    }
    if (blocked) {
      titleRow.append(element("span", "status-pill status-terminal", "Blocked"));
    }

    content.append(
      titleRow,
      element("p", "record-text supporting-text", lastMessagePreview(last)),
    );
    identity.append(avatar(person), content);
    row.append(identity);
    list.append(row);
  }
  if (!conversations.length) list.append(element("li", "card empty-state supporting-text", "No conversations yet."));
  page.append(list);
  return page;
}

function renderMessageAttachment(message) {
  const ref = message.attachmentRef || message.imageRef;
  if (!ref) return null;

  const stored = fileBlobByRef(ref);
  const isImage = Boolean(message.imageRef || stored?.type?.startsWith("image/") || message.attachmentType?.startsWith("image/"));
  if (isImage) {
    const fallback = () => element("p", "supporting-text", "Photo attachment unavailable.");
    return imageByRef(ref, message.attachmentName || "Photo attachment", fallback) ?? fallback();
  }

  const name = stored?.name || message.attachmentName || "Document attachment";
  const sizeText = formatFileSize(stored?.size || message.attachmentSize);
  const fileCard = element("div", "chat-file-card");
  const meta = element("div", "chat-file-meta");
  meta.append(
    element("strong", "", name),
    ...(sizeText ? [element("span", "supporting-text", sizeText)] : []),
  );
  const dlBtn = button("Download", "inline-action-pill");
  dlBtn.disabled = !stored;
  dlBtn.addEventListener("click", () => downloadAttachmentByRef(ref, name));
  fileCard.append(meta, dlBtn);
  return fileCard;
}

export function renderChat({ conversationId }, { state, user, navigate }) {
  const thread = state.conversations.find(item => item.id === conversationId && ownsItem(item, user));
  if (!thread) return null;

  // Mark messages and chat notifications for this conversation as read immediately.
  markConversationRead(user.id, conversationId);

  const otherId = user.role === "client" ? thread.workerId : thread.clientId;
  const person = otherParty(state, thread, user);
  const iBlocked = hasBlocked(user, otherId);
  const blocked = isBlockedBetween(state, user.id, otherId);

  const page = pageHeading(person?.name ?? "Deleted account", { text: "Back to messages", href: "#/messages" });
  const panel = element("section", "card flow-card chat");

  const topBar = element("div", "chat-header-bar");
  const identity = element("div", "person-row");
  const titleWrap = element("div");
  titleWrap.append(element("h2", "", categoryLabel(thread.categoryId)));
  identity.append(avatar(person), titleWrap);

  const headerActions = element("div", "chat-header-actions");
  const exactBooking = conversationRelatedBooking(state, thread, { exactCategoryOnly: true });
  const relatedTask = !exactBooking ? conversationRelatedTask(state, thread) : null;
  const fallbackBooking = !exactBooking && !relatedTask ? conversationRelatedBooking(state, thread) : null;
  const relatedBooking = exactBooking ?? fallbackBooking;
  if (relatedBooking) {
    headerActions.append(link(`View booking · ${relatedBooking.status}`, "#/booking/" + relatedBooking.id, "inline-action-pill"));
  } else if (relatedTask) {
    headerActions.append(link(`View task · ${relatedTask.status}`, "#/task/" + relatedTask.id, "inline-action-pill"));
  }

  const safetyBtn = button(iBlocked ? "Unblock" : "Block", "chat-subtle-btn");
  safetyBtn.addEventListener("click", () => {
    if (iBlocked) {
      unblockUser(user.id, otherId);
      navigate("#/chat/" + conversationId, true);
      return;
    }
    openDialog({
      title: `Block ${person?.name ?? "this user"}?`,
      body: element("p", "supporting-text", "Blocked users cannot send you messages, book your services, or apply to your tasks. You can unblock them anytime."),
      cancelText: "Cancel",
      confirmText: "Block user",
      danger: true,
      onConfirm: () => {
        blockUser(user.id, otherId);
        return () => navigate("#/chat/" + conversationId, true);
      },
    });
  });

  const reportBtn = button("Report", "chat-subtle-btn");
  const reportNotice = element("p", "status-notice");
  reportNotice.setAttribute("role", "status");
  reportNotice.hidden = true;
  reportBtn.addEventListener("click", () => {
    const body = element("div", "access-form");
    body.append(element("p", "supporting-text", `Report inappropriate messages or behavior from ${person?.name ?? "this user"}.`));
    const cat = field(body, "chat-report-cat", "Reason", { id: "chat-report-cat", choices: reportCategories, required: true });
    const details = field(body, "chat-report-details", "Details", {
      id: "chat-report-details", multiline: true, rows: 3, placeholder: "Describe what happened...", required: true,
    });
    openDialog({
      title: "Report conversation",
      body,
      cancelText: "Cancel",
      confirmText: "Submit report",
      danger: true,
      onConfirm: () => {
        reportConversation(user.id, conversationId, { category: cat.value, details: details.value });
        return () => {
          reportNotice.textContent = "Report submitted. Thank you for helping keep HELPERO safe.";
          reportNotice.hidden = false;
        };
      },
    });
  });

  headerActions.append(safetyBtn, reportBtn);
  topBar.append(identity, headerActions);
  panel.append(topBar, reportNotice);

  if (person?.phone && state.bookings.some(booking => booking.clientId === thread.clientId && booking.workerId === thread.workerId)) {
    panel.append(detailList([["Contact", contactLinks(person.phone)]]));
  }

  const messages = element("ol", "records chat-list");
  for (const message of state.messages.filter(item => item.conversationId === conversationId)) {
    const mine = message.senderId === user.id;
    const sender = userById(state, message.senderId);
    const row = element("li", "chat-message" + (mine ? " chat-mine" : "") + (message.deleted ? " chat-deleted" : ""));
    row.append(element("strong", "", mine ? "You" : sender?.name ?? "Deleted account"));

    if (message.deleted) {
      row.append(element("p", "supporting-text chat-deleted-text", "Message deleted"));
    } else {
      if (message.text) row.append(element("p", "record-text", message.text));
      const attachmentNode = renderMessageAttachment(message);
      if (attachmentNode) row.append(attachmentNode);
    }

    const foot = element("div", "chat-msg-foot");
    foot.append(element("span", "supporting-text", formatSchedule(message.sentAt)));
    if (mine && !message.deleted) {
      const delBtn = button("Delete", "chat-msg-delete");
      delBtn.addEventListener("click", () => openDialog({
        title: "Delete this message?",
        body: element("p", "supporting-text", "The message text and any attachment will be removed from this conversation."),
        cancelText: "Keep",
        confirmText: "Delete",
        danger: true,
        onConfirm: async () => {
          await deleteMessage(user.id, message.id);
          return () => navigate("#/chat/" + conversationId, true);
        },
      }));
      foot.append(delBtn);
    }
    row.append(foot);
    messages.append(row);
  }
  if (!messages.childElementCount) messages.append(element("li", "supporting-text", "No messages yet."));

  panel.append(messages);

  if (blocked) {
    const blockedBox = element("div", "booking-reason-box");
    blockedBox.append(element("p", "", iBlocked
      ? `You blocked ${person?.name ?? "this user"}. Unblock them to resume messaging.`
      : "You cannot send messages in this conversation because the other user blocked you."));
    if (iBlocked) {
      const unblockBtn = button("Unblock user", "secondary-action");
      unblockBtn.addEventListener("click", () => {
        unblockUser(user.id, otherId);
        navigate("#/chat/" + conversationId, true);
      });
      blockedBox.append(unblockBtn);
    }
    panel.append(blockedBox);
  } else {
    const form = element("form", "access-form");
    form.noValidate = true;
    const msgControl = field(form, "message", "Message", {
      multiline: true,
      rows: 2,
      maxLength: MAX_MESSAGE_LENGTH,
      placeholder: "Write a message...",
    });
    const charCount = element("p", "supporting-text char-counter", `0 / ${MAX_MESSAGE_LENGTH}`);
    msgControl.addEventListener("input", () => {
      charCount.textContent = `${msgControl.value.length} / ${MAX_MESSAGE_LENGTH}`;
    });
    msgControl.closest(".field").append(charCount);

    const fileControl = field(form, "photo", "Attach image or file (optional · PDF, TXT, CSV, DOC, DOCX, up to 10 MB)", {
      type: "file",
      accept: allowedAttachmentAccept,
    });
    const fields = { message: msgControl, photo: fileControl };

    const preview = element("div", "photo-grid chat-preview");
    const remove = button("Remove attachment", "secondary-action");
    const controls = actionsRow(preview, remove);
    controls.hidden = true;
    form.append(controls);

    function showPreview() {
      releasePreviews(preview);
      preview.replaceChildren();
      const file = fields.photo.files[0];
      controls.hidden = !file;
      if (!file) return;
      if (file.type.startsWith("image/")) {
        preview.append(previewImage(file, "Selected chat photo"));
      } else {
        const chip = element("div", "chat-file-card");
        chip.append(element("strong", "", file.name), element("span", "supporting-text", formatFileSize(file.size)));
        preview.append(chip);
      }
    }
    fields.photo.addEventListener("change", showPreview);
    remove.addEventListener("click", () => {
      fields.photo.value = "";
      fields.photo.dispatchEvent(new Event("change", { bubbles: true }));
      fields.photo.focus();
    });

    const readValues = () => ({ message: fields.message.value, photo: fields.photo.files[0] });
    wireForm(form, fields, readValues, messageRules, button("Send message", "action", "submit"), async values => {
      if (values.photo) {
        await withImages([values.photo], ([ref]) => sendBookingMessage(user.id, conversationId, values, ref));
      } else {
        sendBookingMessage(user.id, conversationId, values);
      }
      navigate("#/chat/" + conversationId, true);
      document.getElementById("message")?.focus();
    }, { sequential: false });

    panel.append(form);
  }

  page.append(panel);
  return page;
}
