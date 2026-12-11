import {
  collection, deleteDoc, doc, documentId, getDocsFromServer, limit, onSnapshot, orderBy, query,
  runTransaction, serverTimestamp, setDoc, startAfter, where,
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";
import { categories } from "../data/categories.js";
import { InputError } from "../domain.js";
import { MAX_MESSAGE_LENGTH } from "../validation.js";
import { isListedWorker } from "./profiles.js";

const pageSize = 25;
const uidPattern = /^[A-Za-z0-9_-]{1,128}$/;
const messagePattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const categoryIds = new Set(categories.map(item => item.id));

function threadKey(clientId, workerId, categoryId) {
  if (!uidPattern.test(clientId) || !uidPattern.test(workerId) || clientId === workerId || !categoryIds.has(categoryId)) {
    throw new InputError("This conversation is unavailable.");
  }
  return [clientId, workerId, categoryId].join("~");
}

export function isConversationId(id) {
  const [client, worker, category, extra] = id.split("~");
  return extra === undefined && uidPattern.test(client ?? "") && uidPattern.test(worker ?? "") &&
    client !== worker && categoryIds.has(category);
}

export function otherParticipant(thread, user) {
  return thread[user.role === "client" ? "workerId" : "clientId"];
}

export function unreadInThread(thread, user) {
  return thread[user.role + "Unread"] ?? 0;
}

function requireParticipant(thread, user) {
  if (!thread || thread[user.role + "Id"] !== user.id) throw new InputError("This conversation is unavailable.");
}

function listen(target, onData, onError, signal) {
  if (signal.aborted) return;
  const stop = onSnapshot(target, { includeMetadataChanges: true }, snapshot => {
    if (!signal.aborted && !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) onData(snapshot);
  }, error => { if (!signal.aborted) onError(error); });
  signal.addEventListener("abort", stop, { once: true });
}

export function createMessageRepository(db) {
  const conversations = collection(db, "conversations");
  const threadRef = id => doc(conversations, id);
  const messageRef = (id, mid) => doc(threadRef(id), "messages", mid);
  const blockRef = (owner, other) => doc(db, "chatBlocks", owner, "people", other);

  const drafts = new Map();
  let identity;
  function setIdentity(user) {
    const key = user ? user.id + "/" + user.role : undefined;
    if (key !== identity) drafts.clear();
    identity = key;
  }
  function draftFor(id) {
    if (!drafts.has(id)) drafts.set(id, { text: "", id: null, pending: null, error: "" });
    return drafts.get(id);
  }

  async function change(work, retryCreateConflict = false) {
    if (!navigator.onLine) throw new InputError("Reconnect to send or update messages.");
    try {
      try {
        return await runTransaction(db, work);
      } catch (error) {
        // A concurrent commit can invalidate the create precondition or the rules for a new record.
        if (!retryCreateConflict || !["already-exists", "permission-denied"].includes(error.code)) throw error;
        return await runTransaction(db, work);
      }
    } catch (error) {
      if (error instanceof InputError) throw error;
      if (error.code === "permission-denied") throw new InputError("This action is unavailable. Check whether the conversation is blocked.");
      throw new InputError("Could not reach Firestore. Try again when connected.");
    }
  }

  function pageQuery(id, cursor) {
    const messages = collection(threadRef(id), "messages");
    const sort = [orderBy("sentAt", "desc"), orderBy(documentId(), "desc")];
    return query(messages, ...sort, ...(cursor ? [startAfter(cursor)] : []), limit(pageSize));
  }

  function readPage(snapshot) {
    const newest = snapshot.docs.map(item => ({ ...item.data(), id: item.id }));
    return { messages: newest.reverse(), cursor: snapshot.docs.at(-1), more: snapshot.size === pageSize };
  }

  function watchInbox(user, onData, onError, signal) {
    const scoped = query(conversations, where(user.role + "Id", "==", user.id), orderBy("updatedAt", "desc"), limit(50));
    listen(scoped, snapshot => onData(snapshot.docs.map(item => ({ ...item.data(), id: item.id }))), onError, signal);
  }

  function readBlocks(tx, client, worker) {
    return Promise.all([tx.get(blockRef(client, worker)), tx.get(blockRef(worker, client))]);
  }

  async function open(user, { clientId, workerId, categoryId, bookingId = "", taskId = "" }) {
    const id = threadKey(clientId, workerId, categoryId);
    return change(async tx => {
      const ref = threadRef(id);
      const existing = await tx.get(ref);
      if (existing.exists()) {
        requireParticipant(existing.data(), user);
        return id;
      }
      const blocks = await readBlocks(tx, clientId, workerId);
      if (blocks.some(item => item.exists())) throw new InputError("Messaging is unavailable while either account has blocked the other.");
      if (bookingId) {
        const booking = (await tx.get(doc(db, "bookings", bookingId))).data();
        requireParticipant(booking, user);
        if (booking.clientId !== clientId || booking.workerId !== workerId || booking.categoryId !== categoryId) {
          throw new InputError("This booking does not match the conversation.");
        }
      } else if (taskId) {
        const [task, application] = await Promise.all([
          tx.get(doc(db, "tasks", taskId)), tx.get(doc(db, "taskApplications", taskId + "~" + workerId)),
        ]);
        if (task.data()?.clientId !== clientId || task.data()?.categoryId !== categoryId || !application.exists() ||
            (user.role === "client" ? clientId : workerId) !== user.id) {
          throw new InputError("This task does not match the conversation.");
        }
      } else {
        const worker = (await tx.get(doc(db, "profiles", workerId))).data();
        if (user.role !== "client" || user.id !== clientId || !user.bookingVerified ||
            !isListedWorker(worker) || !worker.skillIds.includes(categoryId)) {
          throw new InputError("A verified client and an available, verified worker are required for this service.");
        }
      }
      tx.set(ref, {
        clientId, workerId, categoryId, bookingId, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        ...(taskId ? { taskId } : {}),
        clientSent: 0, workerSent: 0, clientRead: 0, workerRead: 0, clientUnread: 0, workerUnread: 0,
        last: null, deletedMessageId: "",
      });
      return id;
    }, true);
  }

  function send(id, user, mid, value) {
    const text = value.trim();
    if (!text || text.length > MAX_MESSAGE_LENGTH || !messagePattern.test(mid)) {
      throw new InputError("Enter a message of 1 to " + MAX_MESSAGE_LENGTH + " characters.");
    }
    return change(async tx => {
      const ref = threadRef(id);
      const thread = (await tx.get(ref)).data();
      requireParticipant(thread, user);
      const msgRef = messageRef(id, mid);
      const existing = (await tx.get(msgRef)).data();
      if (existing) {
        if (existing.senderId === user.id && (existing.text === text || existing.deleted)) return;
        throw new InputError("This message ID was already used.");
      }
      const blocks = await readBlocks(tx, thread.clientId, thread.workerId);
      if (blocks.some(item => item.exists())) throw new InputError("Messaging is unavailable while either account has blocked the other.");
      const sent = user.role + "Sent";
      const unread = (user.role === "client" ? "worker" : "client") + "Unread";
      const now = serverTimestamp();
      const message = { senderId: user.id, text, sentAt: now, ordinal: thread[sent] + 1, deleted: false, deletedAt: null };
      tx.set(msgRef, message);
      tx.update(ref, {
        [sent]: message.ordinal, [unread]: thread[unread] + 1, updatedAt: now,
        last: { id: mid, senderId: user.id, text, sentAt: now, deleted: false },
      });
    }, true);
  }

  function acknowledge(id, user, displayedLastId, displayedSent) {
    return change(async tx => {
      const ref = threadRef(id);
      const thread = (await tx.get(ref)).data();
      requireParticipant(thread, user);
      const opposite = user.role === "client" ? "worker" : "client";
      const unread = user.role + "Unread";
      if (!thread[unread] || thread.last?.id !== displayedLastId || thread[opposite + "Sent"] !== displayedSent) return;
      tx.update(ref, { [unread]: 0, [user.role + "Read"]: displayedSent });
    });
  }

  function remove(id, user, mid) {
    return change(async tx => {
      const ref = threadRef(id);
      const thread = (await tx.get(ref)).data();
      requireParticipant(thread, user);
      const message = messageRef(id, mid);
      const record = (await tx.get(message)).data();
      if (record?.senderId !== user.id) throw new InputError("Only the sender can delete this message.");
      if (record.deleted) return;
      const opposite = user.role === "client" ? "worker" : "client";
      const unread = opposite + "Unread";
      const stillUnread = record.ordinal > thread[opposite + "Read"];
      const last = thread.last.id === mid ? { ...thread.last, text: "", deleted: true } : thread.last;
      tx.update(message, { deleted: true, deletedAt: serverTimestamp(), text: "" });
      tx.update(ref, { [unread]: thread[unread] - (stillUnread ? 1 : 0), last, deletedMessageId: mid });
    });
  }

  return {
    setIdentity, draftFor, open, send, acknowledge, remove, watchInbox,
    watchThread(id, onData, onError, signal) {
      listen(threadRef(id), snapshot => onData(snapshot.data()), onError, signal);
    },
    watchMessages(id, onData, onError, signal) {
      listen(pageQuery(id), snapshot => onData(readPage(snapshot)), onError, signal);
    },
    async older(id, cursor) {
      return readPage(await getDocsFromServer(pageQuery(id, cursor)));
    },
    watchBlock(owner, other, onData, onError, signal) {
      listen(blockRef(owner, other), snapshot => onData(snapshot.exists()), onError, signal);
    },
    async setBlock(user, other, blocked) {
      if (!navigator.onLine) throw new InputError("Reconnect before updating this block.");
      const ref = blockRef(user.id, other);
      if (blocked) await setDoc(ref, { createdAt: serverTimestamp() });
      else await deleteDoc(ref);
    },
  };
}
