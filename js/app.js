import { startRouter } from "./router.js";
import { initializeStore } from "./store.js";
import { createCredential, logout } from "./domain.js";
import { makeSeed } from "./data/seed.js";
import { actionsRow, element, link, pageHeading, renderMessage } from "./ui.js";
import { renderAuth, renderRoleSelection, renderSetup } from "./views/access.js";
import { renderDashboard } from "./views/dashboard.js";

import { renderDirectory, renderWorkerProfile } from "./views/directory.js";
import { renderBook, renderBookingDetail, renderBookings, renderReview } from "./views/bookings.js";
import { renderMessages, renderChat } from "./views/messages.js";
import { renderNotifications } from "./views/notifications.js";
import { renderAccount, renderProfile, renderVerify } from "./views/profile.js";

import { renderPostTask, renderTask } from "./views/tasks.js";

import { renderFaq } from "./views/faq.js";

function renderAssistant(_params, { user, signal }) {
  const page = pageHeading("Ask HELPERO", { text: "Back to dashboard", href: "#/home" });
  page.classList.add("assistant-page");

  const status = element("p", "supporting-text", "Loading the assistant preview…");
  status.setAttribute("role", "status");
  const shortcuts = actionsRow(
    link("View bookings", "#/bookings", "secondary-action"),
    link("Read the FAQ", "#/faq", "secondary-action"),
  );
  page.append(status, shortcuts);

  import("./views/assistant.js").then(({ assistantPreview }) => {
    if (!signal.aborted) status.replaceWith(assistantPreview(user, signal));
  }).catch(() => {
    if (!signal.aborted) status.textContent = "The assistant preview could not load. Try Bookings or the FAQ below.";
  });
  return page;
}

const routes = [
  { path: [], access: "guest", render: renderRoleSelection },
  { path: ["login", ":role"], access: "guest", render: (params, context) => renderAuth(params, context, "login") },
  { path: ["signup", ":role"], access: "guest", render: (params, context) => renderAuth(params, context, "signup") },
  { path: ["setup"], access: "setup", render: renderSetup },
  { path: ["home"], access: "member", render: renderDashboard },
  { path: ["post"], access: "member", role: "client", render: renderPostTask },
  { path: ["task", ":taskId"], access: "member", render: renderTask },
  { path: ["workers", ":categoryId"], access: "member", role: "client", render: renderDirectory },
  { path: ["worker", ":workerId"], access: "member", render: renderWorkerProfile },
  { path: ["book", ":workerId"], access: "member", role: "client", render: renderBook },
  { path: ["bookings"], access: "member", render: renderBookings },
  { path: ["booking", ":bookingId"], access: "member", render: renderBookingDetail },
  { path: ["review", ":bookingId"], access: "member", role: "client", render: renderReview },
  { path: ["assistant"], access: "member", render: renderAssistant },
  { path: ["messages"], access: "member", render: renderMessages },
  { path: ["chat", ":conversationId"], access: "member", render: renderChat },
  { path: ["notifications"], access: "member", render: renderNotifications },
  { path: ["profile"], access: "member", render: renderProfile },
  { path: ["account"], access: "member", render: renderAccount },
  { path: ["verify"], access: "member", render: renderVerify },
  { path: ["faq"], access: "member", render: renderFaq },
];

const outlet = document.querySelector("#app");

try {
  await initializeStore(() => makeSeed(createCredential));
  startRouter(outlet, routes, logout);
} catch {
  outlet.replaceChildren(renderMessage(
    "HELPERO could not start",
    "Open the site over localhost with browser storage enabled, then reload.",
  ));
}



