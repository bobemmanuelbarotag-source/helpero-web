import { activeUser, readState } from "./store.js";
import { isRole } from "./validation.js";
import { renderMessage, renderShell } from "./ui.js";
import { releasePreviews } from "./media.js";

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

function guard(route, user) {
  const ready = user?.setupStep === "done" && user.termsAccepted;
  if (route.access === "guest") return user ? (ready ? "#/home" : "#/setup") : null;
  if (!user) return "#/";
  if (route.access === "setup") return ready ? "#/home" : null;
  return ready ? null : "#/setup";
}

export function startRouter(outlet, routes, logout) {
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

  let currentView;

  function renderRoute(moveFocus = true) {
    currentView?.abort();
    currentView = new AbortController();
    const { signal } = currentView;
    const [path, search = ""] = window.location.hash.split(/\?(.*)/s);
    const segments = readSegments(path);
    let view;
    try {
      const state = readState();
      const user = activeUser(state);
      for (const route of routes) {
        const params = matchRoute(route.path, segments);
        if (!params || ("role" in params && !isRole(params.role))) continue;

        const redirect = guard(route, user);
        if (redirect) {
          navigate(redirect, true);
          return;
        }
        if (!route.role || user?.role === route.role) {
          const entry = history.state;
          view = route.render(params, {
            state, user, navigate, onLogout, signal, query: new URLSearchParams(search),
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
      const home = user?.setupStep === "done" && user.termsAccepted;
      view ??= renderMessage("Page unavailable", "Return to HELPERO to continue.", user
        ? { href: home ? "#/home" : "#/setup", text: home ? "Back to dashboard" : "Resume setup" }
        : undefined);
      if (home) view = renderShell(view, user, state, () => onLogout(user.id));
    } catch {
      view = renderMessage("HELPERO could not load this page", "Reload to try again.");
    }

    releasePreviews(outlet);
    outlet.replaceChildren(view);
    const heading = view.querySelector("h1");
    document.title = `HELPERO · ${heading.textContent}`;
    if (moveFocus) {
      heading.tabIndex = -1;
      heading.focus();
    }
  }

  window.addEventListener("hashchange", () => renderRoute());
  renderRoute(false);
}


