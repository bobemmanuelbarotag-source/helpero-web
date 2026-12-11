import { categoryLabel } from "../data/categories.js";
import { actionsRow, button, element, field, pageHeading } from "../ui.js";
import { maxDraftPrompt, validateDraft } from "../assistant/gemini.js";

const mascot = () => {
  const image = element("img", "ask-robot");
  image.src = "./assets/ask-helpero-robot.png";
  image.alt = "";
  return image;
};

const liveLine = () => {
  const line = element("p", "ask-status");
  line.setAttribute("role", "status");
  return line;
};

export function createAssistantWorkspace({ renderHelp, generateDraft }) {
  let owner;
  let state;
  let openPanel;
  let postFields;

  function session(user) {
    const key = user && user.id + "/" + user.role;
    if (key !== owner) {
      owner = key;
      state = key ? { prompt: "", reply: null, error: "", busy: false, mode: "help", form: null } : null;
      postFields = null;
      openPanel = null;
    }
    return state;
  }

  function makeBody(context, current, close) {
    const { user, signal, navigate } = context;
    const body = element("div", "ask-body");
    const helpButton = button("Ask about HELPERO", "ask-mode");
    const draftButton = user.role === "client" ? button("Help me write a task", "ask-mode") : null;
    const modes = actionsRow(helpButton, ...(draftButton ? [draftButton] : []));
    modes.classList.add("ask-modes");
    const help = element("div", "ask-pane ask-help");
    const draft = element("div", "ask-pane ask-draft");
    body.append(modes, help, draft);
    let helpLoaded = false;

    const form = element("form", "ask-draft-form");
    const prompt = field(form, "ask-draft-input", "Describe the job", {
      multiline: true, rows: 3, maxLength: maxDraftPrompt,
      placeholder: "May tumutulong gripo sa kusina, kailangan ko ng tubero.",
      value: current.prompt,
    });
    const generate = button("Generate draft", "action", "submit");
    const fallback = button("Write task manually", "secondary-action");
    const status = liveLine();
    const reply = element("div", "ask-reply");
    form.append(actionsRow(generate, fallback), status);
    draft.append(
      element("p", "supporting-text", "Describe the work in English, Filipino or Taglish. Leave out names, addresses and contact details."),
      form, reply,
    );

    function renderDraft() {
      generate.disabled = current.busy || !generateDraft;
      prompt.disabled = current.busy;
      status.textContent = current.busy ? "Gemini is drafting…" :
        (current.error || (generateDraft ? "" : "You can enter the task manually in this preview."));
      reply.replaceChildren();
      if (!current.reply) return;
      reply.append(element("strong", "", "Gemini suggestion"),
        element("p", "", categoryLabel(current.reply.categoryId)),
        element("p", "ask-draft-text", current.reply.description));
      const use = button("Use draft", "action");
      use.addEventListener("click", () => {
        current.form = { ...current.reply };
        if (postFields) {
          postFields(current.form);
          close();
        } else {
          close();
          navigate("#/post");
        }
      });
      reply.append(use);
    }

    function select(mode) {
      current.mode = draftButton && mode === "draft" ? "draft" : "help";
      const drafting = current.mode === "draft";
      helpButton.setAttribute("aria-pressed", String(!drafting));
      draftButton?.setAttribute("aria-pressed", String(drafting));
      help.hidden = drafting;
      draft.hidden = !drafting;
      if (!drafting && !helpLoaded) {
        helpLoaded = true;
        help.append(element("p", "ask-local-label", "HELPERO help · Saved activity and FAQs"));
        help.append(renderHelp(context));
      }
      if (drafting) renderDraft();
    }

    prompt.addEventListener("input", () => { current.prompt = prompt.value; });
    helpButton.addEventListener("click", () => select("help"));
    draftButton?.addEventListener("click", () => select("draft"));
    fallback.addEventListener("click", () => {
      close();
      if (!postFields) navigate("#/post");
    });

    const event = "helpero:gemini-draft";
    const refresh = () => renderDraft();
    document.addEventListener(event, refresh, { signal });
    form.addEventListener("submit", async eventObject => {
      eventObject.preventDefault();
      if (signal.aborted || current !== state || user.role !== "client" || current.busy || !generateDraft) return;
      if (prompt.value.trim().length < 10) {
        current.error = "Describe the job in at least 10 characters.";
        renderDraft();
        return;
      }
      if (!navigator.onLine) {
        current.error = "You're offline. Write the task manually or try again when connected.";
        renderDraft();
        return;
      }
      current.busy = true;
      current.reply = null;
      current.error = "";
      renderDraft();
      try {
        current.reply = validateDraft(await generateDraft(prompt.value, user));
      } catch (error) {
        current.error = error.message || "Gemini is unavailable. Write the task manually or try again.";
      } finally {
        current.busy = false;
        if (current === state) document.dispatchEvent(new Event(event));
      }
    });

    return { body, select };
  }

  function decorate(view, context) {
    const { user, signal, path } = context;
    const current = session(user);
    if (!current || !["client", "worker"].includes(user.role) || path === "#/assistant") return;
    const launch = button("Ask HELPERO", "ask-launch");
    launch.prepend(mascot());
    launch.setAttribute("aria-haspopup", "dialog");
    launch.setAttribute("aria-expanded", "false");
    const dialog = element("dialog", "ask-drawer");
    const title = element("h2", "", "Ask HELPERO");
    title.id = "ask-drawer-title";
    dialog.setAttribute("aria-labelledby", title.id);
    const close = button("Close assistant", "ask-close");
    const header = element("div", "ask-header");
    header.append(mascot(), title, close);
    dialog.append(header);
    let content;
    let returnFocus;
    function dismiss() { if (dialog.open) dialog.close(); }
    close.addEventListener("click", dismiss);
    dialog.addEventListener("close", () => {
      document.documentElement.classList.remove("ask-modal-open");
      launch.setAttribute("aria-expanded", "false");
      if (!signal.aborted) returnFocus?.focus({ preventScroll: true });
    });
    openPanel = (mode, opener = launch) => {
      if (signal.aborted || !dialog.isConnected) return;
      if (!content) {
        content = makeBody(context, current, dismiss);
        dialog.append(content.body);
      }
      content.select(mode ?? current.mode);
      if (dialog.open) return;
      returnFocus = opener;
      dialog.showModal();
      document.documentElement.classList.add("ask-modal-open");
      launch.setAttribute("aria-expanded", "true");
      close.focus({ preventScroll: true });
    };
    launch.addEventListener("click", () => openPanel?.(current.mode, launch));
    signal.addEventListener("abort", () => {
      if (dialog.open) {
        dialog.close();
        document.documentElement.classList.remove("ask-modal-open");
      }
    }, { once: true });
    view.append(launch, dialog);
  }

  function page(_params, context) {
    const current = session(context.user);
    const page = pageHeading("Ask HELPERO", { href: "#/home", text: "Back to dashboard" });
    const card = element("section", "card flow-card ask-page");
    const content = makeBody(context, current, () => {});
    content.select(current.mode);
    card.append(content.body);
    page.append(card);
    return page;
  }

  function bindPost(form, category, description, context) {
    const current = session(context.user);
    const trigger = button("Help me write a task", "secondary-action");
    trigger.addEventListener("click", () => openPanel?.("draft", trigger));
    function apply(data) {
      category.value = data.categoryId;
      description.value = data.description;
      category.dispatchEvent(new Event("change", { bubbles: true }));
      description.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (current.form) apply(current.form);
    function remember() {
      current.form = { categoryId: category.value, description: description.value };
    }
    category.addEventListener("change", remember, { signal: context.signal });
    description.addEventListener("input", remember, { signal: context.signal });
    postFields = apply;
    context.signal.addEventListener("abort", () => { if (postFields === apply) postFields = null; }, { once: true });
    form.prepend(trigger);
  }

  function clearPost(user) {
    if (user.id + "/" + user.role === owner && state) state.form = null;
  }

  return { decorate, page, bindPost, clearPost };
}
