import { activeUser, readState } from "./store.js";
import { isAuthRole, isRole } from "./validation.js";
import { actionsRow, button, element, link, renderMessage, renderShell } from "./ui.js";
import { releasePreviews } from "./media.js";
import { reconcileBookingExpirations, switchOrAddRole } from "./domain.js";
import { t } from "./i18n.js";

function readSegments(hash) {
  const path = hash.slice(1);
  if (!path || path === "/") return [];
  if (!path.startsWith("/")) return null;

  try {
    return path.slice(1).split("/").map(decodeURIComponent);
  } catch {
    return null;
  }
}

function matchRoute(path, segments) {
  if (!segments || path.length !== segments.length) return null;

  const params = {};
  for (const [index, part] of path.entries()) {
    const value = segments[index];
    if (!value || value.includes("/")) return null;

    if (part.startsWith(":")) {
      params[part.slice(1)] = value;
    } else if (part !== value) {
      return null;
    }
  }

  return params;
}

function guard(route, user, memberReady) {
  if (route.access === "public") return null;
  if (!user) return route.access === "guest" ? null : "#/";

  const isAdmin = user.roles?.includes("admin") || user.role === "admin";
  if (isAdmin) {
    return route.access === "admin" ? null : "#/admin/verifications";
  }

  const ready = memberReady(user);
  if (route.access === "guest") return ready ? "#/home" : "#/setup";
  if (route.access === "admin") return ready ? "#/home" : "#/setup";
  if (route.access === "setup") return ready ? "#/home" : null;
  return ready ? null : "#/setup";
}

export function startRouter(outlet, routes, logout, {
  read = readState,
  beforeRender = reconcileBookingExpirations,
  showShell = true,
  memberReady = user => user.setupStep === "done" && user.termsAccepted,
  decorate = () => {},
} = {}) {
  function navigate(hash, replace = false) {
    if (replace) {
      history.replaceState(null, "", hash);
      renderRoute();
    } else if (window.location.hash === hash) {
      renderRoute();
    } else {
      window.location.hash = hash;
    }
  }

  function onLogout(userId) {
    logout(userId);
    return () => navigate("#/", true);
  }

  function onSwitchRole(userId, nextRole) {
    const destination = switchOrAddRole(userId, nextRole);
    return () => navigate(destination, true);
  }

  let currentView;

  function renderRoute(moveFocus = true) {
    currentView?.abort();
    currentView = new AbortController();
    const { signal } = currentView;
    const [path, search = ""] = window.location.hash.split(/\?(.*)/s);
    const segments = readSegments(path);
    let view;
    try {
      beforeRender();
      const state = read();
      const user = activeUser(state);
      for (const route of routes) {
        const params = matchRoute(route.path, segments);
        if (!params) continue;
        if ("role" in params && !(route.allowAdminRole ? isAuthRole(params.role) : isRole(params.role))) continue;

        const redirect = guard(route, user, memberReady);
        if (redirect) {
          navigate(redirect, true);
          return;
        }
        if (!route.role || user?.role === route.role) {
          const entry = history.state;
          view = route.render(params, {
            state, user, navigate, onLogout, onSwitchRole, signal, query: new URLSearchParams(search),
            routeState: entry?.userId === user?.id ? entry?.filters : undefined,
            saveRouteState: filters => {
              if (!signal.aborted) history.replaceState({ userId: user?.id, filters }, "");
            },
          });
        }
        break;
      }
      if (!view && !user && path && path !== "#/") {
        navigate("#/", true);
        return;
      }
      const isAdmin = user?.roles?.includes("admin") || user?.role === "admin";
      const home = Boolean(user && (isAdmin || memberReady(user)));
      view ??= renderMessage(
        "Page unavailable",
        "Return to HELPERO to continue.",
        user
          ? { href: isAdmin ? "#/admin/verifications" : (home ? "#/home" : "#/setup"), text: isAdmin ? "Back to review queue" : (home ? "Back to dashboard" : "Resume setup") }
          : undefined,
      );
      if (home && showShell) {
        const latestState = read() ?? state;
        const latestUser = activeUser(latestState) ?? user;
        view = renderShell(view, latestUser, latestState, () => onLogout(latestUser.id), nextRole => onSwitchRole(latestUser.id, nextRole));
      }
      decorate(view, { user: home && !isAdmin ? user : undefined, signal, path, navigate });
    } catch {
      const recovery = element("section", "access-panel");
      const card = element("div", "card message-card");
      card.append(
        element("h1", "", t("error.loadTitle")),
        element("p", "supporting-text", t("error.loadDesc")),
      );
      const retryBtn = button(t("error.retry"), "action");
      retryBtn.addEventListener("click", () => renderRoute(true));
      const homeLink = link(t("common.backHome"), "#/", "secondary-action");
      card.append(actionsRow(retryBtn, homeLink));
      recovery.append(card);
      view = recovery;
    }

    releasePreviews(outlet);
    outlet.replaceChildren(view);
    const heading = view.querySelector("h1");
    if (heading) {
      document.title = `HELPERO · ${heading.textContent}`;
      if (moveFocus) {
        heading.tabIndex = -1;
        heading.focus();
      }
    }
  }

  window.addEventListener("hashchange", () => renderRoute());
  window.addEventListener("helpero:langchange", () => renderRoute(false));
  renderRoute(false);
  return renderRoute;
}
