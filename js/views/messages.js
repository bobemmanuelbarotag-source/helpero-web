import { categoryLabel } from "../data/categories.js";
import { ownsItem, sendBookingMessage } from "../domain.js";
import { imageByRef, previewImage, releasePreviews, withImages } from "../media.js";
import { userById } from "../store.js";
import { actionsRow, button, detailList, element, field, formatSchedule, link, pageHeading, wireForm } from "../ui.js";
import { messageRules } from "../validation.js";
import { avatar } from "./profile.js";

function otherParty(state, thread, user) {
  return userById(state, user.role === "client" ? thread.workerId : thread.clientId);
}

export function renderMessages(_params, { state, user }) {
  const page = pageHeading("Messages");
  const assistant = element("section", "card flow-card assistant-inbox");
  assistant.append(
    link("Ask HELPERO", "#/assistant"),
    element("p", "supporting-text", "Preview the automated help assistant."),
  );
  page.append(assistant);
  const list = element("ul", "records");
  const conversations = state.conversations.filter(thread => ownsItem(thread, user)).reverse()
    .map(thread => ({ thread, last: state.messages.findLast(message => message.conversationId === thread.id) }))
    .sort((a, b) => (b.last?.sentAt ?? "").localeCompare(a.last?.sentAt ?? ""));
  for (const { thread, last } of conversations) {
    const row = element("li", "card flow-card");
    const person = otherParty(state, thread, user);
    const identity = element("div", "person-row");
    const content = element("div");
    content.append(
      link((person?.name ?? "Unknown account") + " · " + categoryLabel(thread.categoryId), "#/chat/" + thread.id),
      element("p", "record-text supporting-text", last?.text || (last?.imageRef ? "Photo" : "Start the conversation.")),
    );
    identity.append(avatar(person), content);
    row.append(identity);
    list.append(row);
  }
  if (!conversations.length) list.append(element("li", "card empty-state supporting-text", "No conversations yet."));
  page.append(list);
  return page;
}

export function renderChat({ conversationId }, { state, user, navigate }) {
  const thread = state.conversations.find(item => item.id === conversationId && ownsItem(item, user));
  if (!thread) return null;
  const person = otherParty(state, thread, user);
  const page = pageHeading(person?.name ?? "Unknown account", { text: "Back to messages", href: "#/messages" });
  const panel = element("section", "card flow-card chat");
  const identity = element("div", "person-row");
  identity.append(avatar(person), element("h2", "", categoryLabel(thread.categoryId)));
  panel.append(identity);
  if (person?.phone && state.bookings.some(booking => booking.clientId === thread.clientId && booking.workerId === thread.workerId)) {
    panel.append(detailList([["Contact number", person.phone]]));
  }
  const messages = element("ol", "records chat-list");
  for (const message of state.messages.filter(item => item.conversationId === conversationId)) {
    const mine = message.senderId === user.id;
    const sender = userById(state, message.senderId);
    const row = element("li", "chat-message" + (mine ? " chat-mine" : ""));
    row.append(element("strong", "", mine ? "You" : sender?.name ?? "Unknown account"));
    if (message.text) row.append(element("p", "record-text", message.text));
    if (message.imageRef) {
      const fallback = () => element("p", "supporting-text", "Attachment unavailable after refresh.");
      const image = imageByRef(message.imageRef, "Photo attachment", fallback);
      row.append(image ?? fallback());
    }
    row.append(element("p", "supporting-text", formatSchedule(message.sentAt)));
    messages.append(row);
  }
  if (!messages.childElementCount) messages.append(element("li", "supporting-text", "No messages yet."));

  const form = element("form", "access-form");
  form.noValidate = true;
  const fields = {
    message: field(form, "message", "Message", { multiline: true, rows: 2 }),
    photo: field(form, "photo", "Attach a sample photo (optional)", { type: "file", accept: "image/*" }),
  };
  const preview = element("div", "photo-grid chat-preview");
  const remove = button("Remove photo", "secondary-action");
  const controls = actionsRow(preview, remove);
  controls.hidden = true;
  form.append(controls);

  function showPreview() {
    releasePreviews(preview);
    preview.replaceChildren();
    const file = fields.photo.files[0];
    controls.hidden = !file;
    if (file?.type.startsWith("image/")) preview.append(previewImage(file, "Selected chat photo"));
  }
  fields.photo.addEventListener("change", showPreview);
  remove.addEventListener("click", () => {
    fields.photo.value = "";
    fields.photo.dispatchEvent(new Event("change", { bubbles: true }));
    fields.photo.focus();
  });

  const readValues = () => ({ message: fields.message.value, photo: fields.photo.files[0] });
  wireForm(form, fields, readValues, messageRules, button("Send message", "action", "submit"), values => {
    if (values.photo) withImages([values.photo], ([ref]) => sendBookingMessage(user.id, conversationId, values, ref));
    else sendBookingMessage(user.id, conversationId, values);
    navigate("#/chat/" + conversationId, true);
    document.getElementById("message")?.focus();
  }, { sequential: false });

  panel.append(messages, form);
  page.append(panel);
  return page;
}

