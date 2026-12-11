import { categories, categoryLabel } from "../data/categories.js";
import { isConversationId, otherParticipant, unreadInThread } from "../firebase/messages.js";
import { actionsRow, button, element, field, link, openDialog, pageHeading, renderMessage } from "../ui.js";
import { MAX_MESSAGE_LENGTH } from "../validation.js";
import { avatarView } from "./firebase-profile.js";

const inbox = { text: "Back to messages", href: "#/messages" };
const home = { text: "Back to dashboard", href: "#/home" };
const chatHref = id => "#/chat/" + encodeURIComponent(id);
const shortTime = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", dateStyle: "short", timeStyle: "short" });

function watchPerson(profiles, uid, name, role, signal, onName = () => {}) {
  const avatar = avatarView(profiles, uid, signal);
  avatar.setName(role);
  profiles.watchProfile(uid, profile => {
    const text = profile?.displayName || role;
    name.textContent = text;
    avatar.setName(text);
    onName();
  }, () => {}, signal);
  return avatar.box;
}

function failure(card, text) {
  const retry = button("Reload page", "secondary-action");
  retry.addEventListener("click", () => location.reload());
  card.replaceChildren(element("p", "supporting-text", text), retry);
}

export function messageButton(messages, context, thread, skillIds) {
  const trigger = button(context.user.role === "client" ? "Message worker" : "Message client", "secondary-action");
  trigger.addEventListener("click", () => {
    const body = element("div");
    let service;
    if (skillIds?.length > 1) {
      service = field(body, "chat-service", "Service category", { choices: [] });
      service.replaceChildren(...categories.filter(item => skillIds.includes(item.id)).map(item => new Option(item.label, item.id)));
      if (skillIds.includes(thread.categoryId)) service.value = thread.categoryId;
    } else {
      body.append(element("p", "supporting-text", "Open the conversation for " + categoryLabel(thread.categoryId) + "."));
    }
    openDialog({
      title: "Open conversation", body, cancelText: "Back", confirmText: "Open chat",
      onConfirm: async () => {
        if (context.signal.aborted) return;
        const id = await messages.open(context.user, { ...thread, categoryId: service?.value ?? thread.categoryId });
        return () => { if (!context.signal.aborted) context.navigate(chatHref(id)); };
      },
    });
  });
  return trigger;
}

function totalUnread(threads, user) {
  return threads.reduce((total, thread) => total + unreadInThread(thread, user), 0);
}

export function messagesLink(messages, { user, signal }) {
  const control = link("Messages", "#/messages", "secondary-action");
  messages.watchInbox(user, threads => {
    const unread = totalUnread(threads, user);
    control.textContent = unread ? "Messages (" + unread + " unread)" : "Messages";
  }, () => {}, signal);
  return control;
}

export function renderSharedInbox(messages, profiles, _params, { user, signal }) {
  const page = pageHeading("Messages", home);
  const card = element("section", "card flow-card shared-inbox");
  const count = element("p", "supporting-text", "Loading messages…");
  count.setAttribute("role", "status");
  const rows = element("div", "records");
  card.append(count, rows);
  page.append(card);
  const role = user.role === "client" ? "Worker" : "Client";
  const people = new Map();

  signal.addEventListener("abort", () => {
    for (const person of people.values()) person.subscriptions.abort();
  }, { once: true });

  messages.watchInbox(user, threads => {
    const activeIds = new Set(threads.map(thread => thread.id));
    for (const [id, node] of people) {
      if (!activeIds.has(id)) {
        node.subscriptions.abort();
        people.delete(id);
      }
    }
    for (const thread of threads) {
      if (!people.has(thread.id)) {
        const subscriptions = new AbortController();
        const name = element("h2", "", role);
        const avatar = watchPerson(profiles, otherParticipant(thread, user), name, role, subscriptions.signal);
        const summary = element("p", "shared-message-preview");
        const badge = element("span", "status-pill");
        const row = element("article", "card shared-inbox-row");
        row.append(avatar, name, element("p", "supporting-text", categoryLabel(thread.categoryId)), summary,
          badge, link("Open chat", chatHref(thread.id), "secondary-action"));
        people.set(thread.id, { subscriptions, row, summary, badge });
      }
      const { summary, badge } = people.get(thread.id);
      summary.textContent = !thread.last ? "No messages yet." : thread.last.deleted ? "Message deleted." : thread.last.text;
      const unread = unreadInThread(thread, user);
      badge.textContent = unread + " unread";
      badge.hidden = !unread;
    }
    const total = totalUnread(threads, user);
    count.textContent = threads.length ? total + " unread messages" : "No conversations yet.";
    rows.replaceChildren(...threads.map(thread => people.get(thread.id).row));
  }, () => {
    for (const node of people.values()) node.subscriptions.abort();
    people.clear();
    failure(card, "Could not load your inbox.");
  }, signal);
  return page;
}

export function renderSharedChat(messages, profiles, { conversationId: id }, context) {
  const { user, signal } = context;
  if (!isConversationId(id)) return renderMessage("Conversation unavailable", "Open Messages to find your conversations.", inbox);
  const page = pageHeading("Chat", inbox);
  const card = element("section", "card flow-card shared-chat");
  card.append(element("p", "supporting-text", "Loading conversation…"));
  page.append(card);
  let thread;
  let opened = false;
  let update = () => {};
  messages.watchThread(id, next => {
    if (!next || next[user.role + "Id"] !== user.id) {
      card.replaceChildren(element("p", "supporting-text", "This conversation is unavailable."));
      return;
    }
    thread = next;
    if (!opened) {
      opened = true;
      mount();
    }
    update();
  }, () => card.replaceChildren(element("p", "supporting-text", "This conversation is unavailable.")), signal);
  return page;

  function mount() {
    const other = otherParticipant(thread, user);
    const opposite = user.role === "client" ? "worker" : "client";
    const fallback = opposite === "worker" ? "Worker" : "Client";
    const header = element("header", "person-row");
    const name = element("h2", "", fallback);
    const avatar = watchPerson(profiles, other, name, fallback, signal, () => { if (receivedPage) renderHistory(); });
    const info = element("div");
    info.append(name, element("p", "supporting-text", categoryLabel(thread.categoryId)));
    const blockButton = button("Block messages", "secondary-action");
    header.append(avatar, info, blockButton);

    const older = button("Load older messages", "secondary-action");
    older.hidden = true;
    const history = element("ol", "shared-message-list");
    history.setAttribute("aria-label", "Conversation messages");
    const logStatus = element("p", "supporting-text", "Loading messages…");
    logStatus.setAttribute("role", "status");
    const note = element("p", "supporting-text", "Shared chats support text. Photos and file attachments are available in the browser demo.");
    const compose = element("form", "access-form shared-message-form");
    const input = field(compose, "shared-message", "Message", { multiline: true, maxLength: MAX_MESSAGE_LENGTH, rows: 3 });
    const sendButton = button("Send message", "action", "submit");
    const sendStatus = element("p", "supporting-text");
    sendStatus.setAttribute("role", "status");
    compose.append(actionsRow(sendButton), sendStatus);
    card.replaceChildren(header, older, logStatus, history, note, compose);

    const draft = messages.draftFor(id);
    input.value = draft.text;
    let cursor;
    let latest = [];
    const earlier = new Map();
    let canLoadOlder = false;
    let fetchingOlder = false;
    let receivedPage = false;
    let ownBlock;
    let remoteBlock;
    let blockError = "";
    let acknowledging = false;

    function refreshComposer() {
      const blocked = ownBlock !== false || remoteBlock !== false;
      input.disabled = blocked || Boolean(draft.pending);
      sendButton.disabled = input.disabled || !draft.text.trim();
      blockButton.disabled = ownBlock === undefined || remoteBlock === undefined;
      blockButton.textContent = ownBlock ? "Unblock messages" : "Block messages";
      sendStatus.textContent = blockError || (ownBlock || remoteBlock
        ? "Messaging is blocked for this conversation."
        : blocked ? "Checking messaging permissions…" : draft.pending ? "Sending…" : draft.error);
    }

    function markSeen() {
      if (signal.aborted || acknowledging || document.visibilityState !== "visible" || !thread[user.role + "Unread"] ||
          !latest.some(message => message.id === thread.last?.id)) return;
      const current = thread;
      acknowledging = true;
      messages.acknowledge(id, user, current.last.id, current[opposite + "Sent"]).catch(() => {}).finally(() => {
        acknowledging = false;
        if (!signal.aborted && thread !== current) markSeen();
      });
    }

    function renderHistory() {
      const deleted = thread.deletedMessageId;
      if (earlier.has(deleted)) earlier.set(deleted, { ...earlier.get(deleted), text: "", deleted: true });
      const displayed = new Map([...earlier, ...latest.map(message => [message.id, message])]);
      const ordered = [...displayed.values()].sort((a, b) =>
        a.sentAt.seconds - b.sentAt.seconds || a.sentAt.nanoseconds - b.sentAt.nanoseconds ||
          (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      const rows = ordered.map(message => {
        const row = element("li", "shared-message" + (message.senderId === user.id ? " shared-message-own" : ""));
        const title = element("p", "supporting-text", (message.senderId === user.id ? "You" : name.textContent) +
          " · " + shortTime.format(message.sentAt.toDate()));
        row.append(title, element("p", "shared-message-text", message.deleted ? "Message deleted." : message.text));
        if (message.senderId === user.id && !message.deleted) {
          const remove = button("Delete message", "chat-subtle-btn");
          remove.addEventListener("click", () => openDialog({
            title: "Delete message", body: element("p", "", "Both participants will see that the message was deleted."),
            cancelText: "Keep message", confirmText: "Delete message", danger: true,
            onConfirm: () => signal.aborted ? undefined : messages.remove(id, user, message.id),
          }));
          row.append(remove);
        }
        return row;
      });
      history.replaceChildren(...rows);
      if (!ordered.length) logStatus.textContent = "No messages yet.";
      else logStatus.textContent = "";
      older.hidden = !canLoadOlder;
      markSeen();
    }

    update = () => { if (receivedPage) renderHistory(); };
    messages.watchBlock(user.id, other, blocked => { ownBlock = blocked; refreshComposer(); }, () => {
      ownBlock = undefined;
      blockError = "Could not check messaging permissions.";
      refreshComposer();
    }, signal);
    messages.watchBlock(other, user.id, blocked => { remoteBlock = blocked; refreshComposer(); }, () => {
      remoteBlock = undefined;
      blockError = "Could not check messaging permissions.";
      refreshComposer();
    }, signal);

    blockButton.addEventListener("click", () => {
      const next = !ownBlock;
      openDialog({
        title: next ? "Block messages" : "Unblock messages",
        body: element("p", "", next ? "Neither account can send a message to the other while this block is active." : "Allow messaging again unless the other account has blocked you."),
        cancelText: "Back", confirmText: next ? "Block messages" : "Unblock messages",
        onConfirm: async () => {
          if (!signal.aborted) await messages.setBlock(user, other, next);
        },
      });
    });

    messages.watchMessages(id, chunk => {
      const currentIds = new Set(chunk.messages.map(message => message.id));
      for (const message of latest) if (!currentIds.has(message.id)) earlier.set(message.id, message);
      latest = chunk.messages;
      if (!receivedPage) {
        receivedPage = true;
        cursor = chunk.cursor;
        canLoadOlder = chunk.more;
      }
      renderHistory();
    }, () => { logStatus.textContent = "Could not load messages. Reload to retry."; }, signal);

    older.addEventListener("click", async () => {
      if (fetchingOlder || !cursor) return;
      older.disabled = true;
      fetchingOlder = true;
      try {
        const chunk = await messages.older(id, cursor);
        if (signal.aborted) return;
        for (const message of chunk.messages) earlier.set(message.id, message);
        cursor = chunk.cursor;
        canLoadOlder = chunk.more;
        renderHistory();
      } catch {
        if (!signal.aborted) logStatus.textContent = "Could not load older messages. Try again.";
      } finally {
        older.disabled = false;
        fetchingOlder = false;
      }
    });

    input.addEventListener("input", () => {
      if (input.value !== draft.text) draft.id = null;
      draft.text = input.value;
      draft.error = "";
      refreshComposer();
    });
    function onSendSettled() {
      if (signal.aborted) return;
      input.value = draft.text;
      refreshComposer();
    }
    compose.addEventListener("submit", event => {
      event.preventDefault();
      if (signal.aborted || sendButton.disabled || draft.pending) return;
      draft.id ??= crypto.randomUUID();
      draft.error = "";
      draft.pending = Promise.resolve().then(() => messages.send(id, user, draft.id, draft.text)).then(() => {
        draft.text = "";
        draft.id = null;
        draft.error = "Message sent.";
      }).catch(error => {
        draft.error = error.message;
      }).finally(() => { draft.pending = null; });
      refreshComposer();
      draft.pending.then(onSendSettled);
    });
    draft.pending?.then(onSendSettled);
    document.addEventListener("visibilitychange", markSeen, { signal });
    refreshComposer();
  }
}
