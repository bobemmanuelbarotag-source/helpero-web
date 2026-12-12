import { actionsRow, brand, button, element, errorLine, field, link, renderMessage, wireForm } from "../ui.js";
import { changePasswordRules, forgotPasswordRules } from "../validation.js";
import { mountSharedIdentity, renderProfileEditor, renderSharedDirectory, renderSharedProfile } from "./firebase-profile.js";
import { renderCloudBook, renderCloudBookings, renderCloudBooking } from "./firebase-bookings.js";
import { messageButton, messagesLink, renderSharedChat, renderSharedInbox } from "./firebase-messages.js";
import { mountTaskBoard, renderSharedPost, renderSharedTask, renderSharedTaskBoard } from "./firebase-tasks.js";
import { renderSharedReview } from "./firebase-reviews.js";
import { notificationsLink, renderSharedNotifications } from "./firebase-notifications.js";
import { categories, categoryLabel } from "../data/categories.js";
import { bookingStatus } from "../domain.js";
import { renderCategoryCard } from "./dashboard.js";
import { renderAuth, renderRoleSelection } from "./access.js";

const labels = { client: "Client", worker: "Worker" };

function page(title, description) {
  const view = element("section", "access-panel form-panel");
  const card = element("div", "card form-card");
  card.append(element("h1", "", title), element("p", "supporting-text", description));
  view.append(brand(), card);
  return { view, card };
}

function addForm(card, definitions, rules, caption, execute) {
  const form = element("form", "access-form");
  form.noValidate = true;
  const fields = Object.fromEntries(definitions.map(([name, label, options]) => [
    name, field(form, name, label, { ...options, required: true }),
  ]));
  card.append(form);
  wireForm(form, fields, () => Object.fromEntries(
    Object.entries(fields).map(([name, control]) => [name, control.value]),
  ), rules, button(caption, "action", "submit"), values => execute(values, form));
}

function statusLine() {
  const status = element("p", "supporting-text");
  status.setAttribute("role", "status");
  return status;
}

function signOutButton(session, error) {
  const control = button("Log out", "secondary-action");
  control.addEventListener("click", async () => {
    control.disabled = true;
    try {
      await session.logout();
    } catch {
      error.textContent = "Could not log out. Try again.";
      control.disabled = false;
    }
  });
  return control;
}

const emailField = ["email", "Email", { type: "email", autocomplete: "username" }];
const passwordOptions = { type: "password", autocomplete: "current-password" };
const newPasswordOptions = { type: "password", autocomplete: "new-password" };

function demoHref(hash) {
  const url = new URL(location.href);
  url.searchParams.set("firebase", "demo");
  url.hash = hash;
  return url.href;
}

export function firebaseRoutes(routes, session, { profiles, bookings, assistant, messages, tasks, reviews, notifications }) {
  function accountIssue(issue) {
    const { view, card } = page("Could not open your HELPERO account", issue);
    const retry = button("Retry");
    retry.addEventListener("click", () => { retry.disabled = true; session.retry(); });
    const error = errorLine();
    card.append(actionsRow(retry, signOutButton(session, error)), error);
    return view;
  }

  function login(params, context) {
    const hash = "#/login/" + params.role;
    if (params.role === "admin") {
      return renderMessage("Reviewer sign-in", "The reviewer is available in the browser demo.", {
        href: demoHref(hash), text: "Continue to reviewer sign-in",
      });
    }
    return renderAuth(params, context, "login", session.signIn);
  }

  function signup({ role }) {
    const { view, card } = page("Sign up as " + labels[role],
      "You can create an account for the browser demo. A team-provided account is required for shared bookings and messages.");
    card.append(actionsRow(
      link("Create a browser demo account", demoHref("#/signup/" + role), "action"),
      link("Back to homepage", "#/", "secondary-action"),
    ));
    return view;
  }

  function reset({ role = "client" }) {
    if (!labels[role]) return login({ role });
    const { view, card } = page("Reset password", "Firebase sends a password reset link to the account's email.");
    const status = statusLine();
    addForm(card, [emailField], forgotPasswordRules, "Send reset link", async ({ email }) => {
      await session.requestReset(email);
      status.textContent = "If the account can receive reset emails, check its inbox for a link.";
    });
    card.append(status, link("Back to sign-in", "#/login/" + role));
    return view;
  }

  function home(_params, context) {
    const { user, signal } = context;
    const client = user.role === "client";
    const view = element("div", "connected-home");
    const header = element("header", "connected-home-header");
    header.append(brand());
    const banner = element("section", "connected-home-banner card");
    const identity = element("div", "connected-home-identity");
    const name = element("p", "supporting-text", "Signed in as " + user.name + ".");
    identity.append(element("h1", "", labels[user.role] + " dashboard"), name);
    mountSharedIdentity(identity, name, context, profiles);
    const actions = actionsRow(
      ...(client ? [link("Find workers", "#/workers", "action"), link("Post a task", "#/post", "secondary-action")]
        : [link("Browse matching tasks", "#/tasks", "action")]),
      link("Ask HELPERO", "#/assistant", "secondary-action"),
    );
    const nav = element("nav", "connected-home-nav");
    nav.setAttribute("aria-label", "Dashboard navigation");
    nav.append(
      link("Bookings", "#/bookings", "secondary-action"),
      link("Tasks", "#/tasks", "secondary-action"),
      messagesLink(messages, context),
      notificationsLink(notifications, context),
      link("My profile", "#/profile", "secondary-action"),
      link("Account settings", "#/account", "secondary-action"),
    );
    for (const role of user.roles.filter(role => role !== user.role)) {
      const switcher = button("Switch to " + labels[role], "secondary-action");
      switcher.addEventListener("click", () => session.switchRole(role));
      nav.append(switcher);
    }
    const error = errorLine();
    nav.append(signOutButton(session, error));
    banner.append(identity, actions);
    view.append(header, banner, nav, error);
    const workspace = element("div", "connected-home-workspace");
    if (client) {
      const services = element("section", "connected-home-section");
      const grid = element("ul", "category-grid connected-home-services");
      grid.append(...categories.map(category => renderCategoryCard(category)));
      services.append(element("h2", "", "Service categories"), grid);
      workspace.append(services);
    } else {
      const requests = element("section", "connected-home-section");
      const records = element("div", "records");
      const showStatus = text => records.replaceChildren(element("p", "card empty-state supporting-text", text));
      requests.append(element("h2", "", "Booking requests"), records);
      workspace.append(requests);
      showStatus("Loading booking requests…");
      bookings.watchList(user, items => {
        const pending = items.filter(item => item.status === bookingStatus.pending).slice(0, 3);
        if (!pending.length) { showStatus("No new booking requests."); return; }
        records.replaceChildren(...pending.map(item => {
          const row = element("article", "card record");
          row.append(link(categoryLabel(item.categoryId), "#/booking/" + item.id),
            element("span", "status-pill", item.status));
          return row;
        }));
      }, () => showStatus("Could not load booking requests."), signal);
    }
    mountTaskBoard(workspace, tasks, profiles, context, true);
    view.append(workspace);
    return view;
  }

  function account(_params, context) {
    const { view, card } = page("Account settings", "Manage your profile, private details and sign-in.");
    renderProfileEditor(card, context, profiles);
    if (context.user.demoAccount) {
      card.append(link("Back to dashboard", "#/home"));
      return view;
    }
    card.append(element("h2", "", "Change password"));
    const status = statusLine();
    addForm(card, [
      ["currentPassword", "Current password", passwordOptions],
      ["newPassword", "New password", newPasswordOptions],
      ["confirmation", "Confirm new password", newPasswordOptions],
    ], changePasswordRules, "Change password", async (values, form) => {
      status.textContent = "";
      await session.changePassword(values);
      form.reset();
      form.dispatchEvent(new Event("input"));
      status.textContent = "Password updated.";
    });
    card.append(status, link("Back to dashboard", "#/home"));
    return view;
  }

  function pending(_params, { user }) {
    return renderMessage("Feature pending", user ?
      "Use the Firebase dashboard or switch to the original browser demo for this feature." :
      "The project owner provisions demo accounts for this Firebase preview.", {
      href: user ? "#/home" : "#/", text: user ? "Back to dashboard" : "Back to role selection",
    });
  }

  const renderBySegment = {
    login, signup, "forgot-password": reset, home, account,
    profile: (_params, context) => renderSharedProfile(profiles, context, context.query.get("user") || context.user.id, false, undefined, reviews),
    workers: (params, context) => renderSharedDirectory(profiles, params, context, reviews),
    worker: ({ workerId }, context) => renderSharedProfile(profiles, context, workerId, true,
      (thread, skills) => messageButton(messages, context, thread, skills), reviews),
    book: (params, context) => renderCloudBook(bookings, profiles, params, context),
    bookings: (params, context) => renderCloudBookings(bookings, profiles, params, context),
    booking: (params, context) => renderCloudBooking(bookings, profiles, params, context,
      thread => messageButton(messages, context, thread)),
    review: (params, context) => renderSharedReview(reviews, bookings, params, context),
    assistant: assistant.page,
    post: (params, context) => renderSharedPost(tasks, assistant, params, context),
    tasks: (params, context) => renderSharedTaskBoard(tasks, profiles, params, context),
    task: (params, context) => renderSharedTask(tasks, profiles, params, context, thread => messageButton(messages, context, thread)),
    notifications: (params, context) => renderSharedNotifications(notifications, params, context),
    messages: (params, context) => renderSharedInbox(messages, profiles, params, context),
    chat: (params, context) => renderSharedChat(messages, profiles, params, context),
  };
  return routes.map(route => {
    if (route.access === "public") {
      return route.path[0] === "contact"
        ? { ...route, render: (params, context) => route.render(params, { ...context, connected: true }) }
        : route;
    }
    const first = route.path[0];
    const render = first ? (renderBySegment[first] ?? pending) : renderRoleSelection;
    return {
      ...route,
      ...(first === "tasks" ? { role: undefined } : {}),
      render: (params, context) => {
        const issue = session.issue();
        return issue ? accountIssue(issue) : render(params, context);
      },
    };
  });
}
