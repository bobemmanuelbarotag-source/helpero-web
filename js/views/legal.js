import { aboutSections, legalUpdatedAt, privacySections, safetySections, termsSections } from "../data/legal.js";
import { supportContact } from "../data/faqs.js";
import { municipalities, province } from "../data/locations.js";
import { categories } from "../data/categories.js";
import { submitSupportTicket } from "../domain.js";
import { createLanguageSwitcher, t } from "../i18n.js";
import {
  actionsRow, brand, button, detailList, element, field, link, pageHeading, wireForm,
} from "../ui.js";
import { guestContactRules, supportTicketCategories, supportTicketRules } from "../validation.js";

function publicWrapper(title, user, connected = false) {
  const setupDone = connected || user?.setupStep === "done";
  const backTarget = user
    ? {
        text: user.role === "admin" ? "Back to review queue" : (setupDone ? t("common.backDash") : "Back to setup"),
        href: user.role === "admin" ? "#/admin/verifications" : (setupDone ? "#/home" : "#/setup"),
      }
    : { text: t("common.backHome"), href: "#/" };

  const readyMember = Boolean(user && (connected || user.role === "admin" || (setupDone && user.termsAccepted)));
  const page = readyMember
    ? pageHeading(title, backTarget)
    : element("section", "access-panel legal-public-panel");

  if (!readyMember) {
    const header = element("div", "legal-public-header");
    const homeBrand = link("", "#/", "home-brand");
    homeBrand.append(brand());
    const right = actionsRow(createLanguageSwitcher(), link(backTarget.text, backTarget.href, "secondary-action"));
    header.append(homeBrand, right);
    page.append(header);
  }

  return { page, readyMember, backTarget };
}

function renderDocumentPage({ title, subtitle, sections, footerLinks = [], user, extraTop = null }) {
  const { page, readyMember, backTarget } = publicWrapper(title, user);
  const card = element("article", "card flow-card legal-card");
  if (!readyMember) card.append(element("h1", "", title));
  card.append(element("p", "supporting-text", subtitle));
  if (extraTop) card.append(extraTop);

  for (const section of sections) {
    const block = element("section", "legal-section");
    block.append(element("h2", "", section.heading));
    for (const paragraph of section.paragraphs) {
      block.append(element("p", "", paragraph));
    }
    card.append(block);
  }

  card.append(actionsRow(
    ...footerLinks.map(item => link(item.text, item.href, item.className ?? "secondary-action")),
    link(backTarget.text, backTarget.href, "action"),
  ));
  page.append(card);
  return page;
}

export function renderTerms(_params, { user }) {
  return renderDocumentPage({
    title: t("page.terms"),
    subtitle: `Rules and expectations for using HELPERO · Last updated ${legalUpdatedAt}`,
    sections: termsSections,
    footerLinks: [
      { text: t("page.privacy"), href: "#/privacy" },
      { text: t("page.safety"), href: "#/safety" },
    ],
    user,
  });
}

export function renderPrivacy(_params, { user }) {
  return renderDocumentPage({
    title: t("page.privacy"),
    subtitle: `How HELPERO handles your profile, photos, and data controls · Last updated ${legalUpdatedAt}`,
    sections: privacySections,
    footerLinks: [
      { text: t("page.terms"), href: "#/terms" },
      { text: t("page.contact"), href: "#/contact" },
    ],
    user,
  });
}

export function renderAbout(_params, { user }) {
  const highlights = detailList([
    ["Service area", `${province}, Philippines (${municipalities.length} municipalities)`],
    ["Service categories", `${categories.length} home & local services`],
    ["Payment options", "Cash, GCash, and Bank transfer — zero hidden client booking fees"],
    ["Languages", "English, Filipino, and Taglish UI + Ask HELPERO assistant"],
  ]);

  const footerLinks = user
    ? [{ text: t("page.safety"), href: "#/safety" }, { text: t("page.contact"), href: "#/contact" }]
    : [
        { text: t("landing.clientSignup"), href: "#/signup/client" },
        { text: t("landing.workerSignup"), href: "#/signup/worker" },
        { text: t("page.safety"), href: "#/safety" },
      ];

  return renderDocumentPage({
    title: t("page.about"),
    subtitle: `Connecting households and verified local workers across ${province}.`,
    sections: aboutSections,
    extraTop: highlights,
    footerLinks,
    user,
  });
}

export function renderSafety(_params, { user }) {
  return renderDocumentPage({
    title: t("page.safety"),
    subtitle: "How HELPERO protects both households and workers from sign-up to job completion.",
    sections: safetySections,
    footerLinks: [
      { text: t("page.contact"), href: "#/contact" },
      { text: t("page.terms"), href: "#/terms" },
      { text: t("page.privacy"), href: "#/privacy" },
    ],
    user,
  });
}

export function renderContact(_params, { user, connected = false }) {
  const { page, readyMember, backTarget } = publicWrapper(t("page.contact"), user, connected);
  const ticketMode = !connected && readyMember && user.role !== "admin";
  const emailHref = "mailto:" + supportContact.email;

  const infoCard = element("section", "card flow-card legal-card");
  if (!readyMember) infoCard.append(element("h1", "", t("page.contact")));
  infoCard.append(
    element("p", "supporting-text", "Have a question, safety concern, or feedback? Email the HELPERO project group."),
    detailList([
      ["Email", link(supportContact.email, emailHref, "inline-action-pill")],
      ["Service area", `${province}, Philippines`],
    ]),
  );

  const formCard = element("section", "card flow-card flow-form");
  formCard.append(
    element("h2", "", ticketMode ? "Submit a support ticket" : "Send us a message"),
    element("p", "supporting-text", ticketMode
      ? "Tickets appear under Help & FAQ so you can track their status anytime."
      : "Fill in the form to open a draft in your email app. Review and send it from there."),
  );

  const statusNotice = element("p", "status-notice");
  statusNotice.setAttribute("role", "status");
  statusNotice.hidden = true;
  formCard.append(statusNotice);

  const form = element("form", "access-form");
  form.noValidate = true;

  const fields = {};
  if (!ticketMode) {
    fields.name = field(form, "contact-name", "Full name", { id: "contact-name", autocomplete: "name", required: true });
    fields.email = field(form, "contact-email", "Email address", { id: "contact-email", type: "email", autocomplete: "email", required: true });
  }
  fields.category = field(form, "contact-category", "Topic", { id: "contact-category", choices: supportTicketCategories, required: true });
  fields.subject = field(form, "contact-subject", "Subject", { id: "contact-subject", placeholder: "Brief summary", required: true });
  fields.message = field(form, "contact-message", "Message", {
    id: "contact-message", multiline: true, rows: 4, placeholder: "Tell us how we can help...", required: true,
  });

  const readValues = () => Object.fromEntries(Object.entries(fields).map(([k, ctrl]) => [k, ctrl.value]));
  const rules = ticketMode ? supportTicketRules : guestContactRules;

  wireForm(form, fields, readValues, rules, button(ticketMode ? "Submit ticket" : "Open email draft", "action", "submit"), values => {
    if (ticketMode) {
      const ticket = submitSupportTicket(user.id, values);
      form.reset();
      statusNotice.textContent = `Support ticket ${ticket.ticketNumber} submitted. Track it anytime under Help & FAQ.`;
    } else {
      const subject = encodeURIComponent(`[HELPERO] ${values.subject.trim()}`);
      const body = encodeURIComponent([
        `Name: ${values.name.trim()}`,
        `Email: ${values.email.trim()}`,
        `Topic: ${values.category}`,
        "",
        values.message.trim(),
      ].join("\r\n"));
      const draft = link("Open the draft again", `${emailHref}?subject=${subject}&body=${body}`, "inline-action-pill");
      statusNotice.replaceChildren("Send the draft from your email app. ", draft);
      draft.click();
    }
    statusNotice.hidden = false;
  }, { sequential: false });

  formCard.append(form);
  if (ticketMode) {
    formCard.append(actionsRow(link("View my tickets in Help & FAQ", "#/faq", "secondary-action")));
  }

  page.append(infoCard, formCard, actionsRow(
    link(t("page.about"), "#/about", "secondary-action"),
    link(t("page.safety"), "#/safety", "secondary-action"),
    link(backTarget.text, backTarget.href, "secondary-action"),
  ));
  return page;
}
