import { startRouter } from "./router.js";
import { initializeStore } from "./store.js";
import { initializeMedia } from "./media.js";
import { createCredential, logout } from "./domain.js";
import { makeSeed } from "./data/seed.js";
import { getLanguage, t } from "./i18n.js";
import { button, element, link } from "./ui.js";
import { createAssistantWorkspace } from "./views/assistant-workspace.js";
import { renderAuth, renderForgotPassword, renderRoleSelection, renderSetup } from "./views/access.js";
import { renderDashboard } from "./views/dashboard.js";
import { renderDirectory, renderWorkerProfile } from "./views/directory.js";
import { renderBook, renderBookingDetail, renderBookings, renderReview } from "./views/bookings.js";
import { renderMessages, renderChat } from "./views/messages.js";
import { renderNotifications } from "./views/notifications.js";
import { renderAccount, renderProfile, renderVerify } from "./views/profile.js";
import { renderPostTask, renderTask, renderTaskBoard } from "./views/tasks.js";
import { renderFaq } from "./views/faq.js";
import { renderAbout, renderContact, renderPrivacy, renderSafety, renderTerms } from "./views/legal.js";
import { renderAdminVerifications } from "./views/admin.js";

function renderAssistantSkeleton() {
  const wrap = element("div", "card flow-card assistant-skeleton");
  wrap.setAttribute("role", "status");
  wrap.setAttribute("aria-busy", "true");
  wrap.setAttribute("aria-label", "Loading Ask HELPERO");
  wrap.append(
    element("div", "skeleton-bar skeleton-line-short"),
    element("div", "skeleton-bar skeleton-bubble"),
    element("div", "skeleton-bar skeleton-input"),
  );
  return wrap;
}

function renderLocalHelp({ user, signal, navigate }) {
  const skeleton = renderAssistantSkeleton();
  const host = element("div", "assistant-page");
  host.append(skeleton);

  import("./views/assistant.js").then(({ assistantPreview }) => {
    if (!signal.aborted) skeleton.replaceWith(assistantPreview(user, signal));
  }).catch(() => {
    if (signal.aborted) return;
    const errCard = element("div", "card flow-card");
    const retry = button(t("error.retry"), "action");
    retry.addEventListener("click", () => navigate("#/assistant", true));
    errCard.append(
      element("p", "", "Ask HELPERO could not load right now."),
      element("p", "supporting-text", "Check your connection and try again, or use Bookings, FAQ, or Contact support below."),
      retry, link(t("footer.contact"), "#/contact", "secondary-action"),
    );
    skeleton.replaceWith(errCard);
  });
  return host;
}

const localAssistant = createAssistantWorkspace({ renderHelp: renderLocalHelp });

function mountConnectivityBanner() {
  const banner = document.querySelector("#connectivity-banner");
  if (!banner) return;
  let hideTimer = null;

  function showOffline() {
    clearTimeout(hideTimer);
    banner.replaceChildren();
    banner.className = "connectivity-banner is-offline";
    banner.append(element("span", "", t("offline.banner")));
    const retry = button(t("offline.retry"), "connectivity-retry-btn");
    retry.addEventListener("click", () => {
      if (navigator.onLine) showBackOnline();
      else window.location.reload();
    });
    banner.append(retry);
    banner.hidden = false;
  }

  function showBackOnline() {
    clearTimeout(hideTimer);
    banner.replaceChildren(element("span", "", t("offline.backOnline")));
    banner.className = "connectivity-banner is-online";
    banner.hidden = false;
    hideTimer = setTimeout(() => { banner.hidden = true; }, 3000);
  }

  window.addEventListener("offline", showOffline);
  window.addEventListener("online", showBackOnline);
  window.addEventListener("helpero:langchange", () => {
    if (!navigator.onLine) showOffline();
  });
  if (!navigator.onLine) showOffline();
}

const routes = [
  { path: [], access: "guest", render: renderRoleSelection },
  { path: ["login", ":role"], access: "guest", allowAdminRole: true, render: (params, context) => renderAuth(params, context, "login") },
  { path: ["signup", ":role"], access: "guest", render: (params, context) => renderAuth(params, context, "signup") },
  { path: ["forgot-password"], access: "guest", render: (_params, context) => renderForgotPassword({ role: "client" }, context) },
  { path: ["forgot-password", ":role"], access: "guest", allowAdminRole: true, render: renderForgotPassword },
  { path: ["about"], access: "public", render: renderAbout },
  { path: ["safety"], access: "public", render: renderSafety },
  { path: ["contact"], access: "public", render: renderContact },
  { path: ["terms"], access: "public", render: renderTerms },
  { path: ["privacy"], access: "public", render: renderPrivacy },
  { path: ["setup"], access: "setup", render: renderSetup },
  { path: ["admin", "verifications"], access: "admin", render: renderAdminVerifications },
  { path: ["home"], access: "member", render: renderDashboard },
  { path: ["post"], access: "member", role: "client", render: (params, context) => renderPostTask(params, context, localAssistant.bindPost) },
  { path: ["tasks"], access: "member", role: "worker", render: renderTaskBoard },
  { path: ["task", ":taskId"], access: "member", render: renderTask },
  { path: ["workers"], access: "member", role: "client", render: (_params, context) => renderDirectory({ categoryId: "all" }, context) },
  { path: ["workers", ":categoryId"], access: "member", role: "client", render: renderDirectory },
  { path: ["worker", ":workerId"], access: "member", render: renderWorkerProfile },
  { path: ["book", ":workerId"], access: "member", role: "client", render: renderBook },
  { path: ["bookings"], access: "member", render: renderBookings },
  { path: ["booking", ":bookingId"], access: "member", render: renderBookingDetail },
  { path: ["review", ":bookingId"], access: "member", role: "client", render: renderReview },
  { path: ["assistant"], access: "member", render: localAssistant.page },
  { path: ["messages"], access: "member", render: renderMessages },
  { path: ["chat", ":conversationId"], access: "member", render: renderChat },
  { path: ["notifications"], access: "member", render: renderNotifications },
  { path: ["profile"], access: "member", render: renderProfile },
  { path: ["account"], access: "member", render: renderAccount },
  { path: ["verify"], access: "member", render: renderVerify },
  { path: ["faq"], access: "member", render: renderFaq },
];

document.documentElement.lang = getLanguage() === "fil" ? "tl" : "en";
mountConnectivityBanner();

const outlet = document.querySelector("#app");
const requestedMode = new URLSearchParams(location.search).get("firebase");
const onReleaseSite = location.origin === "https://bobemmanuelbarotag-source.github.io" &&
  location.pathname.startsWith("/helpero-web/");
const firebaseMode = requestedMode ?? (onReleaseSite ? "connected" : "demo");

async function bootFirebase(mode) {
  try {
    const [{ initializeFirebase }, { createAuthSession }, { firebaseRoutes }, { createProfileRepository }, { createBookingRepository },
      { renderCloudBookingHelp }, { createDraftGenerator }, { appCheckSiteKey }, { createMessageRepository },
      { createTaskRepository }, { createReviewRepository }, { createNotificationRepository }] = await Promise.all([
      import("./firebase/client.js"),
      import("./firebase/auth.js"),
      import("./views/firebase-access.js"),
      import("./firebase/profiles.js"),
      import("./firebase/bookings.js"),
      import("./views/firebase-bookings.js"),
      import("./assistant/gemini.js"),
      import("./firebase/config.js"),
      import("./firebase/messages.js"),
      import("./firebase/tasks.js"),
      import("./firebase/reviews.js"),
      import("./firebase/notifications.js"),
    ]);
    const firebase = initializeFirebase(mode);
    const session = createAuthSession(firebase);
    await session.restore();
    const profiles = createProfileRepository(firebase.db);
    const bookings = createBookingRepository(firebase.db);
    const messages = createMessageRepository(firebase.db);
    const tasks = createTaskRepository(firebase.db, bookings);
    const reviews = createReviewRepository(firebase.db);
    const notifications = createNotificationRepository(firebase.db, { tasks, bookings, profiles, reviews });
    messages.setIdentity(session.state().users[0]);
    let generator;
    const assistant = createAssistantWorkspace({
      renderHelp: context => renderCloudBookingHelp(bookings, context, tasks, profiles),
      generateDraft: mode === "connected" ? async (prompt, user) => {
        generator ??= await createDraftGenerator(firebase.app, firebase.auth, appCheckSiteKey);
        return generator(prompt, user);
      } : undefined,
    });
    const refresh = startRouter(outlet, firebaseRoutes(routes, session, mode,
      { profiles, bookings, assistant, messages, tasks, reviews, notifications }), session.logout, {
      read: session.state,
      beforeRender() {},
      showShell: false,
      memberReady: () => true,
      decorate: assistant.decorate,
    });
    session.onChange(() => {
      messages.setIdentity(session.state().users[0]);
      refresh();
    });
  } catch (error) {
    const card = element("div", "card message-card");
    const demo = new URL(location.href);
    demo.searchParams.set("firebase", "demo");
    demo.hash = "#/";
    card.append(
      element("h1", "", "Firebase preview unavailable"),
      element("p", "supporting-text", "Check the Firebase configuration and connection, or open the browser demo."),
      link("Open browser demo", demo.href, "action"),
    );
    console.error("Firebase preview could not start:", error);
    outlet.replaceChildren(card);
  }
}

async function boot() {
  try {
    await Promise.all([
      initializeStore(() => makeSeed(createCredential)),
      initializeMedia(),
    ]);
    startRouter(outlet, routes, logout, { decorate: localAssistant.decorate });
  } catch {
    const section = element("section", "access-panel");
    const card = element("div", "card message-card");
    card.append(
      element("h1", "", "HELPERO could not start"),
      element("p", "supporting-text", "Browser storage may be unavailable or corrupted. Retry or reset stored app data to recover."),
    );
    const retry = button(t("error.retry"), "action");
    retry.addEventListener("click", () => window.location.reload());
    const reset = button(t("error.resetData"), "secondary-action danger-outline");
    reset.addEventListener("click", () => {
      try {
        localStorage.removeItem("helpero.app.v2");
        sessionStorage.removeItem("helpero.demo.v1");
      } catch {
        // Ignore storage errors
      }
      window.location.reload();
    });
    card.append(actionsRow(retry, reset));
    section.append(card);
    outlet.replaceChildren(section);
  }
}

if (firebaseMode === "demo") boot();
else bootFirebase(firebaseMode);
