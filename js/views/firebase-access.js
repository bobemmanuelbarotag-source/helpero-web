import { actionsRow, brand, button, element, errorLine, field, link, renderMessage, wireForm } from "../ui.js";
import { changePasswordRules, forgotPasswordRules, loginRules } from "../validation.js";
import { mountSharedIdentity, renderProfileEditor, renderSharedDirectory, renderSharedProfile } from "./firebase-profile.js";
import { renderCloudBook, renderCloudBookings, renderCloudBooking } from "./firebase-bookings.js";
import { messageButton, messagesLink, renderSharedChat, renderSharedInbox } from "./firebase-messages.js";
import { mountTaskBoard, renderSharedPost, renderSharedTask, renderSharedTaskBoard } from "./firebase-tasks.js";
import { renderSharedReview } from "./firebase-reviews.js";
import { notificationsLink, renderSharedNotifications } from "./firebase-notifications.js";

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

export function firebaseRoutes(routes, session, mode, { profiles, bookings, assistant, messages, tasks, reviews, notifications }) {
  function entry() {
    const issue = session.issue();
    const { view, card } = page("HELPERO Firebase sign-in", issue ||
      (mode === "emulator" ? "Local Firebase emulator preview." : "Sign in with a team-provisioned HELPERO account."));
    if (issue) {
      const retry = button("Retry");
      retry.addEventListener("click", () => { retry.disabled = true; session.retry(); });
      const error = errorLine();
      card.append(actionsRow(retry, signOutButton(session, error)), error);
    } else {
      const demo = new URL(location.href);
      demo.searchParams.set("firebase", "demo");
      demo.hash = "#/";
      card.append(actionsRow(
        link("Client sign-in", "#/login/client", "action"),
        link("Worker sign-in", "#/login/worker", "secondary-action"),
        link("Open browser demo", demo.href, "secondary-action"),
      ));
    }
    return view;
  }

  function login({ role }) {
    if (!labels[role]) return entry();
    const { view, card } = page(labels[role] + " sign-in", "Use your HELPERO demo email and password.");
    addForm(card, [emailField, ["password", "Password", passwordOptions]], loginRules, "Log in",
      values => session.signIn(role, values));
    card.append(actionsRow(link("Forgot password?", "#/forgot-password/" + role), link("Back to role selection", "#/")));
    return view;
  }

  function reset({ role = "client" }) {
    if (!labels[role]) return entry();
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
    const { user } = context;
    const { view, card } = page(labels[user.role] + " dashboard", "Signed in as " + user.name + ".");
    mountSharedIdentity(card, card.querySelector(".supporting-text"), context, profiles);
    const error = errorLine();
    const actions = actionsRow(
      link("My profile", "#/profile", "action"),
      link("Account settings", "#/account", "secondary-action"),
    );
    if (user.role === "client") actions.append(link("Find workers", "#/workers", "secondary-action"), link("Post a task", "#/post", "secondary-action"));
    actions.append(link("Tasks", "#/tasks", "secondary-action"));
    actions.append(link("Bookings", "#/bookings", "secondary-action"), link("Ask HELPERO", "#/assistant", "secondary-action"));
    actions.append(messagesLink(messages, context));
    actions.append(notificationsLink(notifications, context));
    actions.append(signOutButton(session, error));
    for (const role of user.roles.filter(role => role !== user.role)) {
      const switcher = button("Switch to " + labels[role], "secondary-action");
      switcher.addEventListener("click", () => session.switchRole(role));
      actions.append(switcher);
    }
    card.append(actions, error);
    mountTaskBoard(card, tasks, profiles, context, true);
    return view;
  }

  function account(_params, context) {
    const { view, card } = page("Account settings", "Manage your profile, private details and sign-in.");
    renderProfileEditor(card, context, profiles);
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
    login, "forgot-password": reset, home, account,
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
    if (route.access === "public" && route.path[0] !== "contact") return route;
    const first = route.path[0];
    const render = first ? (renderBySegment[first] ?? pending) : entry;
    return {
      ...route,
      ...(first === "tasks" ? { role: undefined } : {}),
      render: (params, context) => session.issue() ? entry() : render(params, context),
    };
  });
}
