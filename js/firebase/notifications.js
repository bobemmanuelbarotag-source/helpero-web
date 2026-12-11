import {
  collection, doc, limit, orderBy, query, serverTimestamp, setDoc,
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";
import { InputError, taskStatus } from "../domain.js";
import { categoryLabel } from "../data/categories.js";
import { rows, watch } from "./shared-records.js";

const millis = value => typeof value === "number" ? value : value?.toMillis() ?? 0;

export function createNotificationRepository(db, { tasks, bookings, profiles, reviews }) {
  const receipts = uid => collection(db, "notificationReads", uid, "events");

  return {
    async markRead(user, id) {
      if (!navigator.onLine) throw new InputError("Reconnect to mark this notification as read.");
      await setDoc(doc(receipts(user.id), id), { readAt: serverTimestamp() });
    },
    watch(user, onData, fail, signal) {
      if (signal.aborted) return;
      let readIds;
      let applications = [];
      let leads = [];
      let jobs = [];
      let reviewRows = [];
      let leadSignal;
      let failure = false;
      const linkedTasks = new Map();
      const problem = () => { failure = true; fail(new InputError("Some notifications could not be loaded.")); };
      function show() {
        if (!readIds || failure || signal.aborted) return;
        const events = new Map();
        function add(key, at, title, href) {
          const id = user.role + "~" + key;
          events.set(id, { id, at: millis(at), title, href, read: readIds.has(id) });
        }
        for (const item of jobs) {
          item.history.forEach((event, index) => {
            if (event.by === user.id || event.action === "hire") return;
            const title = event.action === "request" ? "New booking request" :
              event.action === "status" ? "Booking updated · " + event.status : "Booking activity · " + event.action.replaceAll("-", " ");
            add("booking~" + item.id + "~" + index, event.at, title, "#/booking/" + item.id);
          });
        }
        for (const task of leads) {
          add("lead~" + task.id, task.createdAt, "New matching task · " + categoryLabel(task.categoryId), "#/task/" + task.id);
        }
        for (const app of applications) {
          app.events.forEach((event, index) => {
            const title = user.role === "client"
              ? { applied: "New task application", withdrawn: "An applicant withdrew" }[event.kind]
              : { hired: "You were hired for a task", rejected: "Your application was declined" }[event.kind];
            if (title) add("application~" + app.id + "~" + index, event.at, title,
              event.kind === "hired" ? "#/booking/" + app.bookingId : "#/task/" + app.taskId);
          });
          const task = linkedTasks.get(app.taskId)?.task;
          if (app.status === "pending" && task?.status === taskStatus.open
              && millis(task.termsUpdatedAt) > millis(app.updatedAt)) {
            add("task-update~" + app.taskId + "~" + millis(task.termsUpdatedAt), task.termsUpdatedAt,
              "Task terms were updated", "#/task/" + app.taskId);
          }
          if (app.status === "pending" && task && task.status !== taskStatus.open) {
            const label = task.status === taskStatus.accepted ? "Task filled · You were not selected" : "Task " + task.status.toLowerCase();
            add("task-end~" + app.taskId, task.updatedAt, label, "#/task/" + app.taskId);
          }
        }
        for (const review of reviewRows) {
          if (user.role === "worker") add("review~" + review.id, review.createdAt, "You received a review", "#/profile");
          else if (review.reply) add("reply~" + review.id + "~" + millis(review.repliedAt), review.repliedAt,
            "Worker replied to your review", "#/review/" + review.id);
        }
        onData([...events.values()].sort((a, b) => b.at - a.at || a.id.localeCompare(b.id)).slice(0, 100));
      }

      watch(query(receipts(user.id), orderBy("readAt", "desc"), limit(200)), rows, data => {
        readIds = new Set(data.map(item => item.id));
        show();
      }, problem, signal);
      bookings.watchList(user, data => { jobs = data; show(); }, problem, signal);
      reviews.watchMember(user, data => { reviewRows = data; show(); }, problem, signal);
      tasks.watchApplications(user, null, data => {
        applications = data;
        if (user.role === "worker") {
          const activeIds = new Set(data.map(app => app.taskId));
          for (const [id, item] of linkedTasks) {
            if (!activeIds.has(id)) { item.controller.abort(); linkedTasks.delete(id); }
          }
          for (const id of activeIds) {
            if (linkedTasks.has(id)) continue;
            const item = { controller: new AbortController(), task: null };
            linkedTasks.set(id, item);
            tasks.watchTask(id, value => { item.task = value; show(); }, problem, item.controller.signal);
          }
        }
        show();
      }, problem, signal);
      if (user.role === "worker") profiles.watchProfile(user.id, profile => {
        leadSignal?.abort();
        leadSignal = new AbortController();
        tasks.watchLeads(user, profile, data => { leads = data; show(); }, problem, leadSignal.signal);
      }, problem, signal);
      signal.addEventListener("abort", () => {
        leadSignal?.abort();
        for (const item of linkedTasks.values()) item.controller.abort();
      }, { once: true });
    },
  };
}
