import { assistantMember, resolveAnswer, resolveBookingChoice } from "../assistant/answers.js";
import { readState } from "../store.js";
import { actionsRow, button, element, field, link } from "../ui.js";

const maxExchanges = 12;
const maxQuestionLength = 240;
let classifier;

function loadClassifier() {
  classifier ??= Promise.all([import("../assistant/model.js"), import("../assistant/examples.js")])
    .then(([{ fit, predict }, { examples }]) => {
      const model = fit(examples);
      return text => predict(model, text);
    });
  return classifier;
}

const faqTopics = [
  ["faq.book", "How to book"],
  ["faq.cancel", "Cancellation"],
  ["faq.cash", "Cash payment"],
  ["faq.hire", "Hiring an applicant"],
  ["faq.account", "Profile and ID"],
  ["faq.attachment", "Missing attachments"],
];
const serviceTopics = [
  ["service.plumbing", "Plumbing"],
  ["service.house-cleaning", "House cleaning"],
  ["service.baby-sitting", "Baby sitting"],
];

export function assistantPreview(user, signal) {
  const preview = element("div", "assistant-preview");
  const scope = element("p", "supporting-text",
    "I can suggest plumbing, house cleaning, or baby sitting, check bookings in this tab, or explain how HELPERO works. Please leave out personal details.");

  const transcript = element("div", "assistant-transcript");
  transcript.setAttribute("role", "log");
  transcript.setAttribute("aria-label", "Assistant transcript");
  transcript.setAttribute("aria-live", "polite");

  const empty = element("p", "supporting-text", "Ask a question or choose a topic to get started.");
  transcript.append(empty);

  const form = element("form", "assistant-composer");
  form.noValidate = true;
  const question = field(form, "assistant-question", "Your question", { autocomplete: "off", required: true });
  const error = form.querySelector(".field-error");
  const availability = element("p", "supporting-text", "Automated helper · Ask in English, Filipino, or Taglish.");
  availability.id = "assistant-availability";
  availability.setAttribute("role", "status");
  question.setAttribute("aria-describedby", error.id + " " + availability.id);
  const send = button("Send", "action", "submit");
  const clear = button("Clear", "secondary-action");
  clear.disabled = true;
  form.append(availability, actionsRow(send, clear));
  let sendVersion = 0;

  function freshState() {
    try {
      return readState();
    } catch {
      return null;
    }
  }

  function resetTranscript() {
    transcript.replaceChildren(empty);
    clear.disabled = true;
  }

  function followUp(output, choice) {
    if (signal.aborted) return;
    const state = freshState();
    if (!assistantMember(state, user)) {
      showAnswer("Selected booking", resolveBookingChoice(choice, state, user), true);
      return;
    }
    renderAnswer(output, resolveBookingChoice(choice, state, user));
    output.focus();
  }

  function renderAnswer(output, response) {
    output.replaceChildren(element("p", "", response.text));
    if (response.choices.length) {
      const options = response.choices.map(choice => {
        const select = button(choice.label, "secondary-action");
        select.addEventListener("click", () => followUp(output, choice));
        return select;
      });
      output.append(actionsRow(...options));
    }
    if (response.links.length) {
      output.append(actionsRow(...response.links.map(item => link(item.text, item.href, "secondary-action"))));
    }
  }

  function showAnswer(prompt, response, reset = false, focusAnswer = true) {
    if (reset) resetTranscript();
    const entry = element("article", "assistant-exchange");
    const output = element("div", "assistant-answer");
    output.tabIndex = -1;
    entry.append(element("h3", "", prompt), output);
    renderAnswer(output, response);
    empty.remove();
    transcript.append(entry);
    if (transcript.childElementCount > maxExchanges) transcript.firstElementChild.remove();
    clear.disabled = false;
    if (focusAnswer) {
      output.focus();
      entry.scrollIntoView({ block: "nearest" });
    } else {
      transcript.scrollTop = transcript.scrollHeight;
    }
  }

  function showInputError(message) {
    error.textContent = message;
    if (message) question.setAttribute("aria-invalid", "true");
    else question.removeAttribute("aria-invalid");
  }

  question.addEventListener("input", () => showInputError(""));
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (signal.aborted || send.disabled) return;

    const text = question.value.trim();
    question.focus();
    if (!text) {
      showInputError("Enter a question.");
      return;
    }
    if ([...text].length > maxQuestionLength) {
      showInputError("Keep your question to 240 characters or fewer.");
      return;
    }
    showInputError("");
    question.value = "";
    const version = ++sendVersion;
    send.disabled = true;
    clear.disabled = false;
    let prediction;
    let modelUnavailable = false;
    try {
      prediction = (await loadClassifier())(text);
    } catch {
      modelUnavailable = true;
    }
    if (signal.aborted || version !== sendVersion) return;
    send.disabled = false;

    const state = freshState();
    if (!assistantMember(state, user)) {
      showAnswer("Your question", resolveAnswer(null, state, user), true, false);
      return;
    }

    const response = resolveAnswer(prediction, state, user);
    if (modelUnavailable || !prediction.label) {
      response.text = modelUnavailable
        ? "Typed questions are unavailable right now. You can still use the topic buttons."
        : "I’m not sure which topic matches. Try rephrasing or use a topic button.";
      if (user.role === "client") response.links.push({ text: "Browse services", href: "#/home" });
    } else if (prediction.label === "faq.cancel") {
      response.text = "You can manage cancellations from the booking screen. " + response.text;
    }
    showAnswer(text, response, false, false);
  });

  function topicGroup(title, topics) {
    const section = element("section", "assistant-topic-group");
    const heading = element("h2", "", title);
    heading.id = "assistant-" + title.toLowerCase().replaceAll(" ", "-");
    section.setAttribute("aria-labelledby", heading.id);
    const controls = topics.map(([label, name]) => {
      const choose = button(name, "secondary-action assistant-topic");
      choose.addEventListener("click", () => {
        if (signal.aborted) return;
        const state = freshState();
        showAnswer(name, resolveAnswer({ label }, state, user), !assistantMember(state, user));
      });
      return choose;
    });
    section.append(heading, actionsRow(...controls));
    return section;
  }

  const bookingTopics = [["booking.status", "Booking status"]];
  if (user.role === "worker") bookingTopics.push(["booking.requests", "Incoming requests"]);
  const bookingGroup = topicGroup("Bookings", bookingTopics);
  clear.addEventListener("click", () => {
    resetTranscript();
    sendVersion++;
    send.disabled = false;
    question.value = "";
    showInputError("");
    question.focus();
  });

  const panel = element("section", "card flow-card assistant-panel");
  const heading = element("h2", "", "Conversation");
  heading.id = "assistant-conversation";
  panel.setAttribute("aria-labelledby", heading.id);
  panel.append(heading, transcript, form);

  preview.append(scope, bookingGroup);
  if (user.role === "client") preview.append(topicGroup("Service suggestions", serviceTopics));
  preview.append(topicGroup("Help topics", faqTopics), panel);
  return preview;
}
