import {
  collection, doc, limit, orderBy, query, serverTimestamp, where,
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";
import { categories, categoryMatches } from "../data/categories.js";
import { InputError, taskStatus } from "../domain.js";
import { applicationRules, bookingTimestamp, reasonRules, taskRules, taskEditRules } from "../validation.js";
import { bookingIdPattern } from "./bookings.js";
import { changeShared, record, rows, validateShared, watch } from "./shared-records.js";

export function applicationStatus(application, task) {
  return application.status === "pending" && task && task.status !== taskStatus.open ? "not-selected" : application.status;
}

function taskTerms(values) {
  const start = bookingTimestamp(values.date, values.time);
  return {
    categoryId: values.category, description: values.description.trim(), start,
    end: start + Number(values.duration) * 3600000, rateCents: Math.round(Number(values.rate) * 100),
    workersNeeded: Number(values.workersNeeded), paymentMethod: values.payment,
  };
}

export function createTaskRepository(db, bookings) {
  const tasks = collection(db, "tasks");
  const applications = collection(db, "taskApplications");
  const taskRef = id => doc(tasks, id);
  const addressRef = id => doc(taskRef(id), "private", "address");
  const hireRef = id => doc(taskRef(id), "private", "hire");
  const appRef = (id, uid) => doc(applications, id + "~" + uid);
  const profileRef = uid => doc(db, "profiles", uid);
  const blockRef = (owner, other) => doc(db, "chatBlocks", owner, "people", other);
  const validId = id => { if (!bookingIdPattern.test(id)) throw new InputError("This task is unavailable."); };
  const watchQuery = (source, filters, order, onData, fail, signal) =>
    watch(query(source, ...filters, orderBy(order, "desc"), limit(50)), rows, onData, fail, signal);
  const get = async (tx, ref) => (await tx.get(ref)).data();
  const ownTask = (task, user) => {
    if (!task || user.role !== "client" || task.clientId !== user.id) throw new InputError("This task is unavailable.");
  };
  async function assertPair(tx, task, workerId) {
    const blocks = await Promise.all([tx.get(blockRef(task.clientId, workerId)), tx.get(blockRef(workerId, task.clientId))]);
    if (blocks.some(item => item.exists())) throw new InputError("This action is unavailable while either account has blocked the other.");
  }
  function appendEvent(previous, kind) {
    return [...(previous?.events ?? []), { kind, at: Date.now() }];
  }

  return {
    watchMine(user, onData, fail, signal) {
      watchQuery(tasks, [where("clientId", "==", user.id)], "updatedAt", onData, fail, signal);
    },
    watchLeads(user, profile, onData, fail, signal) {
      const eligible = profile?.directoryApproved ? categories.filter(category => categoryMatches(profile, category.id)) : [];
      if (!eligible.length) { onData([]); return; }
      watchQuery(tasks, [where("status", "==", taskStatus.open), where("categoryId", "in", eligible.map(item => item.id))],
        "createdAt", items => onData(items.filter(item => item.clientId !== user.id)), fail, signal);
    },
    watchTask(id, onData, fail, signal) { watch(taskRef(id), record, onData, fail, signal); },
    watchAddress(id, onData, fail, signal) { watch(addressRef(id), record, onData, fail, signal); },
    watchApplication(id, user, onData, fail, signal) { watch(appRef(id, user.id), record, onData, fail, signal); },
    watchApplications(user, taskId, onData, fail, signal) {
      const side = where(user.role + "Id", "==", user.id);
      const filters = taskId ? [side, where("taskId", "==", taskId)] : [side];
      watchQuery(applications, filters, "updatedAt", onData, fail, signal);
    },
    post(id, user, values) {
      validId(id);
      if (user.role !== "client" || !user.bookingVerified) throw new InputError("A verified client account is required to post.");
      validateShared(values, taskRules);
      return changeShared(db, async tx => {
        const ref = taskRef(id);
        const previous = await get(tx, ref);
        if (previous) { ownTask(previous, user); return id; }
        validateShared(values, taskRules);
        tx.set(ref, { ...taskTerms(values), clientId: user.id, municipality: values.municipality,
          status: taskStatus.open, hiredCount: 0, cancellation: null,
          createdAt: serverTimestamp(), updatedAt: serverTimestamp(), termsUpdatedAt: serverTimestamp() });
        tx.set(addressRef(id), { barangay: values.barangay, street: values.street.trim() });
        return id;
      }, true);
    },
    edit(id, user, values) {
      validId(id);
      return changeShared(db, async tx => {
        const ref = taskRef(id);
        const previous = await get(tx, ref);
        ownTask(previous, user);
        if (previous.status !== taskStatus.open) throw new InputError("Only open tasks can be edited.");
        validateShared(values, taskEditRules);
        const terms = taskTerms(values);
        if (terms.workersNeeded < previous.hiredCount) throw new InputError("Keep enough spots for workers already hired.");
        tx.update(ref, { ...terms, updatedAt: serverTimestamp(), termsUpdatedAt: serverTimestamp(),
          status: terms.workersNeeded === previous.hiredCount ? taskStatus.accepted : taskStatus.open });
      });
    },
    end(id, user, cancel, values = {}) {
      validId(id);
      if (cancel) validateShared(values, reasonRules);
      return changeShared(db, async tx => {
        const ref = taskRef(id);
        const previous = await get(tx, ref);
        ownTask(previous, user);
        if (previous.status !== taskStatus.open) throw new InputError("This task is no longer open.");
        tx.update(ref, { status: cancel ? taskStatus.cancelled : taskStatus.closed, updatedAt: serverTimestamp(),
          cancellation: cancel ? { category: values.reasonCategory, details: (values.reasonNote ?? "").trim() } : null });
      });
    },
    apply(id, user, values) {
      validId(id);
      if (user.role !== "worker") throw new InputError("Only workers can apply.");
      return changeShared(db, async tx => {
        const ref = appRef(id, user.id);
        const [task, previous, profile] = await Promise.all([get(tx, taskRef(id)), get(tx, ref), get(tx, profileRef(user.id))]);
        if (!task || task.clientId === user.id || task.status !== taskStatus.open || task.start <= Date.now() ||
            !profile?.directoryApproved || !categoryMatches(profile, task.categoryId)) {
          throw new InputError("This task is no longer open to your account.");
        }
        if (previous?.status === "pending") return;
        if (previous && previous.status !== "withdrawn") throw new InputError("This application cannot be submitted again.");
        await assertPair(tx, task, user.id);
        const proposedRate = values.proposedRate.trim() || String(task.rateCents / 100);
        validateShared({ ...values, proposedRate }, applicationRules);
        tx.set(ref, { taskId: id, clientId: task.clientId, workerId: user.id,
          status: "pending", rateCents: Math.round(Number(proposedRate) * 100), note: values.note.trim(),
          reason: "", bookingId: "", events: appendEvent(previous, "applied"), updatedAt: serverTimestamp() });
      }, true);
    },
    respond(id, user, workerId, reason) {
      validId(id);
      const withdraw = user.role === "worker" && user.id === workerId;
      if (!withdraw && user.role !== "client") throw new InputError("This application is unavailable.");
      if (reason.length > 200) throw new InputError("Keep the reason under 200 characters.");
      return changeShared(db, async tx => {
        const ref = appRef(id, workerId);
        const [task, previous] = await Promise.all([get(tx, taskRef(id)), get(tx, ref)]);
        if (!withdraw) ownTask(task, user);
        if (!task || task.status !== taskStatus.open || previous?.status !== "pending") throw new InputError("Only pending applications can be changed.");
        const status = withdraw ? "withdrawn" : "rejected";
        tx.update(ref, { status, reason: withdraw ? "" : reason.trim() || "Client chose another applicant.",
          updatedAt: serverTimestamp(), events: appendEvent(previous, status) });
      });
    },
    hire(id, user, workerId, expected) {
      validId(id);
      const bookingId = crypto.randomUUID();
      return changeShared(db, async tx => {
        const ref = taskRef(id);
        const applicationRef = appRef(id, workerId);
        const [task, app, address, profile] = await Promise.all([
          get(tx, ref), get(tx, applicationRef), get(tx, addressRef(id)), get(tx, profileRef(workerId)),
        ]);
        ownTask(task, user);
        if (app?.status === "hired") return app.bookingId;
        if (!user.bookingVerified || task.status !== taskStatus.open || task.hiredCount >= task.workersNeeded) {
          throw new InputError("No worker spots remain for this task.");
        }
        if (!address || app?.status !== "pending" || task.start <= Date.now() || !profile?.directoryApproved ||
            !categoryMatches(profile, task.categoryId)) throw new InputError("Choose an eligible pending applicant and a future schedule.");
        if (expected && (app.events.length !== expected.applicationVersion || task.updatedAt.toMillis() !== expected.taskVersion)) {
          throw new InputError("The terms or application changed. Review the current details and try again.");
        }
        await assertPair(tx, task, workerId);
        await bookings.stageHired(tx, bookingId, user, id, task, address, app);
        const hiredCount = task.hiredCount + 1;
        tx.set(hireRef(id), { workerId, bookingId });
        tx.update(ref, { hiredCount, updatedAt: serverTimestamp(),
          status: hiredCount === task.workersNeeded ? taskStatus.accepted : taskStatus.open });
        tx.update(applicationRef, { status: "hired", bookingId,
          events: appendEvent(app, "hired"), updatedAt: serverTimestamp() });
        return bookingId;
      }, true);
    },
  };
}
