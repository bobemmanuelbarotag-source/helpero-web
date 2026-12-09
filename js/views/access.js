import {
  brand, button, createCardLink, element, errorLine, field, link, openDialog, setOptions, wireForm,
} from "../ui.js";
import { categories } from "../data/categories.js";
import { barangaysByMunicipality, municipalities, province } from "../data/locations.js";
import { agreeToTerms, finishSetup, login, saveWorkerSetup, signup } from "../domain.js";
import { idRules, idTypes, loginRules, profileRules, signupRules } from "../validation.js";

const roles = [
  {
    id: "client",
    title: "Client",
    label: "Sign in as Client",
    buttonClass: "role-card hero-btn-primary",
  },
  {
    id: "worker",
    title: "Worker",
    label: "Sign in as Worker",
    buttonClass: "role-card hero-btn-secondary",
  },
];

const featuredServiceCopy = {
  "house-cleaning": {
    tag: "Home care",
    description: "Thorough everyday and deep cleaning for every room.",
  },
  "electrical-repair": {
    tag: "Repairs",
    description: "Safe wiring checks, outlets, lights, and fixture fixes.",
  },
  plumbing: {
    tag: "Repairs",
    description: "Fast fixes for leaks, drains, pipes, and faucets.",
  },
  "baby-sitting": {
    tag: "Family care",
    description: "Caring, dependable childminders you can count on.",
  },
  "pet-sitting": {
    tag: "Pet care",
    description: "Feeding, walks, and gentle care while you're away.",
  },
  carpentry: {
    tag: "Woodwork",
    description: "Furniture assembly, shelves, doors, and wood repairs.",
  },
};

const moreServiceIcons = {
  handyman: {
    paths: [
      "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.1-3.1a6 6 0 0 1-7.9 7.9l-6.6 6.6a2.1 2.1 0 0 1-3-3l6.6-6.6a6 6 0 0 1 7.9-7.9l-3.1 3.1z",
    ],
  },
  "appliance-repair": {
    paths: [
      "M12 22v-5",
      "M9 8V2",
      "M15 8V2",
      "M18 8v5a6 6 0 0 1-12 0V8z",
    ],
  },
  "vehicle-repair": {
    paths: [
      "M5 17h14v-5l-2-5H7l-2 5v5z",
      "M3 17h18",
      "M7 17v2",
      "M17 17v2",
      "M7.5 13h.01",
      "M16.5 13h.01",
    ],
  },
  "gadget-repair": {
    paths: [
      "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",
      "M12 17h.01",
    ],
  },
  housekeeping: {
    paths: [
      "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z",
      "M18.5 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z",
    ],
  },
  delivery: {
    paths: [
      "M6 7h12l1 13H5L6 7z",
      "M9 7V6a3 3 0 0 1 6 0v1",
    ],
  },
  gardening: {
    paths: [
      "M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z",
      "M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12",
    ],
  },
  welding: {
    paths: [
      "M12 3c.5 4-2 6.5-2 9.5a4 4 0 0 0 8 0c0-3.5-2.2-6.5-6-9.5z",
      "M12 21a7 7 0 0 1-7-7c0-2.7 1.4-5.2 3.5-7",
    ],
  },
  "pest-control": {
    paths: [
      "M8 9a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0V9z",
      "M10 5l-1-2",
      "M14 5l1-2",
      "M4 11h4",
      "M16 11h4",
      "M4 15h4",
      "M16 15h4",
      "M5 7l3 2",
      "M19 7l-3 2",
    ],
  },
};

const fallbackServiceIcon = {
  paths: [
    "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z",
    "M9 12l2 2 4-4",
  ],
};

const heroSteps = [
  {
    number: "1",
    title: "Choose your role",
    body: "Pick Client or Worker and sign in.",
    paths: [
      "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2",
      "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
      "M19 8v6",
      "M16 11h6",
    ],
  },
  {
    number: "2",
    title: "Find or offer a service",
    body: "Clients browse trusted workers. Workers get job requests.",
    paths: [
      "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z",
      "M21 21l-4.35-4.35",
    ],
  },
  {
    number: "3",
    title: "Book and get it done",
    body: "Confirm the schedule and track the job.",
    paths: [
      "M8 2v4",
      "M16 2v4",
      "M3 10h18",
      "M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
      "M9 15l2 2 4-4",
    ],
  },
];

const heroFaqs = [
  {
    question: "How do I book a service?",
    answer: "Sign in as a Client, pick a service category or post a task, choose an available worker, and confirm your schedule and rate.",
  },
  {
    question: "How do I join as a worker?",
    answer: "Sign in as a Worker to create your account, select your skills and location, and start receiving booking requests and matching leads.",
  },
  {
    question: "Who do I contact for support?",
    answer: "Once you sign in, open Help or Ask HELPERO from your dashboard for quick answers about bookings, accounts, and safety.",
  },
];

function createLineIcon(paths, dots = [], size = 22) {
  const namespace = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(namespace, "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("width", String(size));
  icon.setAttribute("height", String(size));
  icon.setAttribute("fill", "none");
  icon.setAttribute("stroke", "currentColor");
  icon.setAttribute("stroke-width", "1.8");
  icon.setAttribute("stroke-linecap", "round");
  icon.setAttribute("stroke-linejoin", "round");
  icon.setAttribute("aria-hidden", "true");

  for (const data of paths) {
    const path = document.createElementNS(namespace, "path");
    path.setAttribute("d", data);
    icon.append(path);
  }
  for (const [cx, cy] of dots) {
    const dot = document.createElementNS(namespace, "circle");
    dot.setAttribute("cx", String(cx));
    dot.setAttribute("cy", String(cy));
    dot.setAttribute("r", "1.35");
    dot.setAttribute("fill", "currentColor");
    dot.setAttribute("stroke", "none");
    icon.append(dot);
  }
  return icon;
}

export function renderRoleSelection(_params, context = {}) {
  const { signal } = context;
  const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const scrollToNode = target => {
    target?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
  };

  const section = document.createElement("section");
  section.className = "access-panel role-selection";

  // Floating frosted ice-glass header pill (sticky)
  const headerWrap = document.createElement("div");
  headerWrap.className = "hero-header-wrap";

  const header = document.createElement("header");
  header.className = "hero-header";

  const brandLink = document.createElement("a");
  brandLink.className = "hero-brand";
  brandLink.href = "#/";
  brandLink.addEventListener("click", event => {
    if (window.scrollY > 10) {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
    }
  });
  const logo = document.createElement("img");
  logo.className = "brand";
  logo.src = "./assets/logo-transparent.png";
  logo.alt = "HELPERO";
  logo.width = 696;
  logo.height = 285;
  brandLink.append(logo);

  const navLinks = [
    { id: "hero-services", label: "Services" },
    { id: "hero-how-it-works", label: "How it works" },
    { id: "hero-help", label: "Help" },
  ];

  const desktopNav = document.createElement("nav");
  desktopNav.className = "hero-nav";
  desktopNav.setAttribute("aria-label", "Page sections");
  const navButtonsById = new Map();

  const mobileMenu = document.createElement("nav");
  mobileMenu.id = "hero-mobile-menu";
  mobileMenu.className = "hero-mobile-menu";
  mobileMenu.setAttribute("aria-label", "Mobile navigation");
  mobileMenu.hidden = true;

  const menuBtn = document.createElement("button");
  menuBtn.type = "button";
  menuBtn.className = "hero-menu-btn";
  menuBtn.setAttribute("aria-expanded", "false");
  menuBtn.setAttribute("aria-controls", mobileMenu.id);
  menuBtn.setAttribute("aria-label", "Open navigation menu");
  menuBtn.append(createLineIcon(["M4 7h16", "M4 12h16", "M4 17h16"], [], 22));

  function setMenuOpen(open) {
    mobileMenu.hidden = !open;
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
    header.classList.toggle("menu-open", open);
  }

  menuBtn.addEventListener("click", () => setMenuOpen(mobileMenu.hidden));

  function jumpTo(targetId) {
    setMenuOpen(false);
    if (navButtonsById.has(targetId)) setActiveNav(targetId);
    scrollToNode(section.querySelector("#" + targetId));
  }

  for (const item of navLinks) {
    const deskBtn = document.createElement("button");
    deskBtn.type = "button";
    deskBtn.className = "hero-nav-item";
    deskBtn.textContent = item.label;
    deskBtn.addEventListener("click", () => jumpTo(item.id));
    desktopNav.append(deskBtn);

    const mobBtn = document.createElement("button");
    mobBtn.type = "button";
    mobBtn.className = "hero-mobile-item";
    mobBtn.textContent = item.label;
    mobBtn.addEventListener("click", () => jumpTo(item.id));
    mobileMenu.append(mobBtn);

    navButtonsById.set(item.id, [deskBtn, mobBtn]);
  }

  header.append(brandLink, desktopNav, menuBtn);
  headerWrap.append(header, mobileMenu);

  // Hero stage (clean white canvas fading softly into Services)
  const heroStage = document.createElement("div");
  heroStage.className = "hero-stage";

  const container = document.createElement("div");
  container.className = "hero-container";

  const main = document.createElement("div");
  main.className = "hero-main";

  const copy = document.createElement("div");
  copy.className = "hero-copy";

  const pill = document.createElement("p");
  pill.className = "hero-pill";
  pill.textContent = "Home services, made easy";

  const heading = document.createElement("h1");
  heading.className = "hero-title";
  const accent = document.createElement("span");
  accent.textContent = "trusted help";
  const lineBreak = document.createElement("br");
  lineBreak.className = "hero-break";
  heading.append("Find ", accent, lineBreak, " for every job at home.");

  const tagline = document.createElement("p");
  tagline.className = "supporting-text hero-tagline";
  tagline.textContent = "Trusted help, right at your door.";

  const choices = document.createElement("nav");
  choices.id = "hero-role-actions";
  choices.className = "role-grid hero-actions";
  choices.setAttribute("aria-label", "Choose a role");

  for (const role of roles) {
    const item = document.createElement("a");
    item.className = role.buttonClass;
    item.href = `#/login/${role.id}`;
    item.textContent = role.label;
    choices.append(item);
  }

  copy.append(pill, heading, tagline, choices);

  const media = document.createElement("div");
  media.className = "hero-media";
  const photo = document.createElement("img");
  photo.className = "hero-photo";
  photo.src = "./assets/hero-helper-cutout.png";
  photo.alt = "HELPERO support specialist wearing a headset";
  photo.width = 744;
  photo.height = 1040;
  media.append(photo);

  main.append(copy, media);
  container.append(main);

  // Floating icy-glass bottom bar anchoring the hero before Services
  const heroDock = document.createElement("div");
  heroDock.className = "hero-dock-wrap";

  const dockBar = document.createElement("div");
  dockBar.className = "hero-dock";

  const dockList = document.createElement("ul");
  dockList.className = "hero-dock-items";
  for (const [label, detail] of [
    ["Service area", province],
    ["Categories", `${categories.length} home services`],
    ["Payment", "Cash, GCash & Bank"],
  ]) {
    const li = document.createElement("li");
    const k = document.createElement("span");
    k.className = "hero-dock-label";
    k.textContent = label;
    const v = document.createElement("strong");
    v.className = "hero-dock-value";
    v.textContent = detail;
    li.append(k, v);
    dockList.append(li);
  }

  const browseBtn = document.createElement("button");
  browseBtn.type = "button";
  browseBtn.className = "hero-dock-btn";
  browseBtn.append(
    document.createTextNode("Browse services"),
    createLineIcon(["M12 5v14", "M6 13l6 6 6-6"], [], 16),
  );
  browseBtn.addEventListener("click", () => jumpTo("hero-services"));

  dockBar.append(dockList, browseBtn);
  heroDock.append(dockBar);

  heroStage.append(container, heroDock);

  // Section: Services (reads exact names and order from js/data/categories.js)
  const servicesAnchor = document.createElement("section");
  servicesAnchor.id = "hero-services";
  servicesAnchor.className = "landing-section landing-services";
  servicesAnchor.setAttribute("aria-labelledby", "hero-services-heading");

  const servicesInner = document.createElement("div");
  servicesInner.className = "landing-inner";

  const servicesHeader = document.createElement("div");
  servicesHeader.className = "landing-header hero-reveal";
  const servicesEyebrow = document.createElement("p");
  servicesEyebrow.className = "landing-eyebrow";
  servicesEyebrow.textContent = "Our services";
  const servicesTitle = document.createElement("h2");
  servicesTitle.id = "hero-services-heading";
  servicesTitle.textContent = "What do you need help with?";
  const servicesSubtitle = document.createElement("p");
  servicesSubtitle.className = "landing-subtitle";
  servicesSubtitle.textContent = "Pick a category and get matched with trusted helpers.";
  servicesHeader.append(servicesEyebrow, servicesTitle, servicesSubtitle);

  const featuredCategories = categories.filter(item => item.image);
  const moreCategories = categories.filter(item => !item.image);

  const featuredGrid = document.createElement("ul");
  featuredGrid.className = "service-photo-grid";
  featuredGrid.setAttribute("aria-label", "Featured service categories");
  featuredCategories.forEach((category, index) => {
    const card = document.createElement("li");
    card.className = "service-photo-card hero-reveal";
    card.style.setProperty("--reveal-delay", `${index * 65}ms`);

    const mediaBox = document.createElement("div");
    mediaBox.className = "service-card-media";
    const img = document.createElement("img");
    img.src = "./assets/" + category.image;
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    mediaBox.append(img);

    const meta = featuredServiceCopy[category.id] ?? {
      tag: "Home service",
      description: "Reliable local help matched to your schedule.",
    };

    const body = document.createElement("div");
    body.className = "service-card-body";
    const tag = document.createElement("span");
    tag.className = "service-card-tag";
    tag.textContent = meta.tag;
    const label = document.createElement("h3");
    label.className = "service-photo-label";
    label.textContent = category.label;
    const desc = document.createElement("p");
    desc.className = "service-card-desc";
    desc.textContent = meta.description;
    body.append(tag, label, desc);

    card.append(mediaBox, body);
    featuredGrid.append(card);
  });

  const moreBlock = document.createElement("div");
  moreBlock.className = "service-more-block";

  const moreEyebrow = document.createElement("p");
  moreEyebrow.className = "landing-eyebrow hero-reveal";
  moreEyebrow.textContent = "More services";

  const chipsList = document.createElement("ul");
  chipsList.className = "service-chips";
  chipsList.setAttribute("aria-label", "More service categories");
  moreCategories.forEach((category, index) => {
    const chip = document.createElement("li");
    chip.className = "service-chip hero-reveal";
    chip.style.setProperty("--reveal-delay", `${Math.min(index, 8) * 40}ms`);

    const iconSpec = moreServiceIcons[category.id] ?? fallbackServiceIcon;
    const iconWrap = document.createElement("span");
    iconWrap.className = "service-chip-icon";
    iconWrap.append(createLineIcon(iconSpec.paths, iconSpec.dots ?? [], 18));

    const label = document.createElement("span");
    label.className = "service-chip-label";
    label.textContent = category.label;

    chip.append(iconWrap, label);
    chipsList.append(chip);
  });

  moreBlock.append(moreEyebrow, chipsList);
  servicesInner.append(servicesHeader, featuredGrid, moreBlock);
  servicesAnchor.append(servicesInner);

  // Section: How it works
  const howSection = document.createElement("section");
  howSection.id = "hero-how-it-works";
  howSection.className = "landing-section landing-how";
  howSection.setAttribute("aria-labelledby", "hero-how-heading");

  const howInner = document.createElement("div");
  howInner.className = "landing-inner";

  const howHeader = document.createElement("div");
  howHeader.className = "landing-header hero-reveal";
  const howEyebrow = document.createElement("p");
  howEyebrow.className = "landing-eyebrow";
  howEyebrow.textContent = "How it works";
  const howTitle = document.createElement("h2");
  howTitle.id = "hero-how-heading";
  howTitle.textContent = "How it works";
  howHeader.append(howEyebrow, howTitle);

  const stepsList = document.createElement("ol");
  stepsList.className = "steps-grid";
  heroSteps.forEach((step, index) => {
    const card = document.createElement("li");
    card.className = "step-card hero-reveal";
    card.style.setProperty("--reveal-delay", `${index * 90}ms`);

    const topRow = document.createElement("div");
    topRow.className = "step-top";
    const num = document.createElement("span");
    num.className = "step-number";
    num.textContent = step.number;
    const iconWrap = document.createElement("span");
    iconWrap.className = "step-icon";
    iconWrap.append(createLineIcon(step.paths, [], 22));
    topRow.append(num, iconWrap);

    const title = document.createElement("h3");
    title.textContent = step.title;
    const body = document.createElement("p");
    body.textContent = step.body;

    card.append(topRow, title, body);
    stepsList.append(card);
  });

  howInner.append(howHeader, stepsList);
  howSection.append(howInner);

  // Section: Help & FAQ
  const faqSection = document.createElement("section");
  faqSection.id = "hero-help";
  faqSection.className = "landing-section landing-faq";
  faqSection.setAttribute("aria-labelledby", "hero-help-heading");

  const faqInner = document.createElement("div");
  faqInner.className = "landing-inner";

  const faqHeader = document.createElement("div");
  faqHeader.className = "landing-header hero-reveal";
  const faqEyebrow = document.createElement("p");
  faqEyebrow.className = "landing-eyebrow";
  faqEyebrow.textContent = "Help & FAQ";
  const faqTitle = document.createElement("h2");
  faqTitle.id = "hero-help-heading";
  faqTitle.textContent = "Help & FAQ";
  faqHeader.append(faqEyebrow, faqTitle);

  const faqList = document.createElement("div");
  faqList.className = "hero-faq-list";
  heroFaqs.forEach((item, index) => {
    const card = document.createElement("div");
    card.className = "hero-faq-card hero-reveal";
    card.style.setProperty("--reveal-delay", `${index * 80}ms`);

    const panelId = `hero-faq-panel-${index + 1}`;
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "hero-faq-trigger";
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-controls", panelId);

    const qText = document.createElement("span");
    qText.textContent = item.question;
    const toggleIcon = document.createElement("span");
    toggleIcon.className = "hero-faq-icon";
    toggleIcon.setAttribute("aria-hidden", "true");
    toggleIcon.append(createLineIcon(["M12 5v14", "M5 12h14"], [], 20));
    trigger.append(qText, toggleIcon);

    const panel = document.createElement("div");
    panel.id = panelId;
    panel.className = "hero-faq-panel";
    const panelInner = document.createElement("div");
    panelInner.className = "hero-faq-body";
    const answer = document.createElement("p");
    answer.textContent = item.answer;
    panelInner.append(answer);
    panel.append(panelInner);

    trigger.addEventListener("click", () => {
      const open = trigger.getAttribute("aria-expanded") === "true";
      trigger.setAttribute("aria-expanded", String(!open));
      card.classList.toggle("is-open", !open);
    });

    card.append(trigger, panel);
    faqList.append(card);
  });

  faqInner.append(faqHeader, faqList);
  faqSection.append(faqInner);

  // Closing CTA + clean HELPERO footer (authentic routes & local scope)
  const closingBand = document.createElement("section");
  closingBand.className = "landing-closing";
  closingBand.setAttribute("aria-labelledby", "hero-closing-heading");

  const closingInner = document.createElement("div");
  closingInner.className = "landing-inner";

  const ctaBanner = document.createElement("div");
  ctaBanner.className = "closing-cta-card hero-reveal";

  const ctaCopy = document.createElement("div");
  ctaCopy.className = "closing-cta-copy";
  const ctaTag = document.createElement("p");
  ctaTag.className = "closing-cta-eyebrow";
  ctaTag.textContent = "Get started";
  const ctaHeading = document.createElement("h2");
  ctaHeading.id = "hero-closing-heading";
  ctaHeading.textContent = "Ready to get things done at home?";
  const ctaSub = document.createElement("p");
  ctaSub.textContent = `Connecting households and local workers across ${province}.`;
  ctaCopy.append(ctaTag, ctaHeading, ctaSub);

  const ctaActions = document.createElement("div");
  ctaActions.className = "closing-cta-actions";
  const ctaClient = document.createElement("a");
  ctaClient.className = "closing-btn-warm";
  ctaClient.href = "#/login/client";
  ctaClient.textContent = "Sign in as Client";
  const ctaWorker = document.createElement("a");
  ctaWorker.className = "closing-btn-outline";
  ctaWorker.href = "#/login/worker";
  ctaWorker.textContent = "Sign in as Worker";
  ctaActions.append(ctaClient, ctaWorker);

  ctaBanner.append(ctaCopy, ctaActions);
  closingInner.append(ctaBanner);
  closingBand.append(closingInner);

  const footer = document.createElement("footer");
  footer.className = "landing-footer";

  const footerInner = document.createElement("div");
  footerInner.className = "landing-footer-inner";

  const footerGrid = document.createElement("div");
  footerGrid.className = "landing-footer-grid";

  const footerBrandCol = document.createElement("div");
  footerBrandCol.className = "landing-footer-brand";
  const footerLogo = document.createElement("img");
  footerLogo.className = "brand";
  footerLogo.src = "./assets/logo-transparent.png";
  footerLogo.alt = "HELPERO";
  footerLogo.width = 696;
  footerLogo.height = 285;
  const footerSummary = document.createElement("p");
  footerSummary.textContent = `Trusted local home services across ${province}.`;
  const footerMeta = document.createElement("p");
  footerMeta.className = "landing-footer-meta";
  footerMeta.textContent = `${municipalities.length} municipalities \u00b7 ${categories.length} service categories`;
  footerBrandCol.append(footerLogo, footerSummary, footerMeta);

  const exploreCol = document.createElement("div");
  exploreCol.className = "landing-footer-col";
  const exploreHeading = document.createElement("h3");
  exploreHeading.textContent = "Explore";
  const exploreList = document.createElement("ul");
  for (const [label, action] of [
    ["Services", () => jumpTo("hero-services")],
    ["How it works", () => jumpTo("hero-how-it-works")],
    ["Help & FAQ", () => jumpTo("hero-help")],
    ["Back to top", () => window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" })],
  ]) {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "landing-footer-link";
    btn.textContent = label;
    btn.addEventListener("click", action);
    li.append(btn);
    exploreList.append(li);
  }
  exploreCol.append(exploreHeading, exploreList);

  const accountCol = document.createElement("div");
  accountCol.className = "landing-footer-col";
  const accountHeading = document.createElement("h3");
  accountHeading.textContent = "Accounts";
  const accountList = document.createElement("ul");
  for (const [label, href] of [
    ["Client sign-in", "#/login/client"],
    ["Worker sign-in", "#/login/worker"],
    ["Create client account", "#/signup/client"],
    ["Create worker account", "#/signup/worker"],
  ]) {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.className = "landing-footer-link";
    a.href = href;
    a.textContent = label;
    li.append(a);
    accountList.append(li);
  }
  accountCol.append(accountHeading, accountList);

  footerGrid.append(footerBrandCol, exploreCol, accountCol);

  const footerBar = document.createElement("div");
  footerBar.className = "landing-footer-bar";
  const copyNote = document.createElement("p");
  copyNote.textContent = "HELPERO \u00b7 Home Services Platform";
  const locNote = document.createElement("p");
  locNote.textContent = `${province}, Philippines`;
  footerBar.append(copyNote, locNote);

  footerInner.append(footerGrid, footerBar);
  footer.append(footerInner);

  section.append(headerWrap, heroStage, servicesAnchor, howSection, faqSection, closingBand, footer);

  // Scrolled header polish, mobile menu dismiss, active section highlight, and subtle scroll-reveal
  const listenerOpts = signal ? { signal } : undefined;
  const updateScrolled = () => header.classList.toggle("is-scrolled", window.scrollY > 24);
  window.addEventListener("scroll", updateScrolled, { passive: true, ...(listenerOpts ?? {}) });
  updateScrolled();

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !mobileMenu.hidden) {
      setMenuOpen(false);
      menuBtn.focus();
    }
  }, listenerOpts);

  document.addEventListener("click", event => {
    if (!mobileMenu.hidden && !headerWrap.contains(event.target)) setMenuOpen(false);
  }, listenerOpts);

  const reveals = Array.from(section.querySelectorAll(".hero-reveal"));
  if (!("IntersectionObserver" in window) || reducedMotion()) {
    reveals.forEach(node => node.classList.add("is-visible"));
  } else {
    const revealObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        }
      }
    }, { threshold: 0.12, rootMargin: "0px 0px -32px 0px" });
    reveals.forEach(node => revealObserver.observe(node));
    signal?.addEventListener("abort", () => revealObserver.disconnect(), { once: true });
  }

  function setActiveNav(activeId) {
    for (const [id, buttons] of navButtonsById) {
      const match = id === activeId;
      for (const btn of buttons) {
        btn.classList.toggle("is-active", match);
        if (match) btn.setAttribute("aria-current", "location");
        else btn.removeAttribute("aria-current");
      }
    }
  }

  const tracked = [servicesAnchor, howSection, faqSection];
  const updateActiveSection = () => {
    const marker = Math.min(window.innerHeight * 0.35, 220);
    let current = "";
    for (const sec of tracked) {
      const rect = sec.getBoundingClientRect();
      if (rect.top <= marker && rect.bottom > 100) current = sec.id;
    }
    setActiveNav(current);
  };
  window.addEventListener("scroll", updateActiveSection, { passive: true, ...(listenerOpts ?? {}) });
  window.addEventListener("resize", updateActiveSection, { passive: true, ...(listenerOpts ?? {}) });
  updateActiveSection();

  return section;
}


function accessPage(title, back, cardClass = "") {
  const view = element("section", "access-panel form-panel");
  const card = element("div", "card form-card " + cardClass);
  card.append(element("h1", "", title));
  view.append(brand(), card);
  if (back) view.append(link(back.text, back.href));
  return { view, card };
}

function buildForm(card) {
  const form = element("form", "access-form");
  form.noValidate = true;
  card.append(form);
  return form;
}

function readFields(fields) {
  return Object.fromEntries(Object.entries(fields).map(([key, control]) => [key, control.value]));
}

export function renderAuth({ role }, { state, navigate, signal }, mode) {
  const signUp = mode === "signup";
  const label = roles.find(item => item.id === role).title;
  const { view, card } = accessPage(signUp ? "Create " + label.toLowerCase() + " account" : label + " sign-in", {
    text: "Back to role selection", href: "#/",
  });
  const form = buildForm(card);
  const fields = {};
  if (signUp) fields.name = field(form, "name", "Full name", {
    autocomplete: "name", placeholder: "Juan Dela Cruz", required: true,
  });
  fields.email = field(form, "email", "Email", {
    type: "email", autocomplete: "email", placeholder: "you@example.com", required: true,
  });
  if (signUp) fields.phone = field(form, "phone", "Phone number", {
    type: "tel", autocomplete: "tel", placeholder: "0912 345 6789", required: true,
  });
  fields.password = field(form, "password", "Password", {
    type: "password", autocomplete: signUp ? "new-password" : "current-password", required: true,
  });
  if (signUp) fields.confirmation = field(form, "confirmation", "Confirm password", {
    type: "password", autocomplete: "new-password", required: true,
  });
  const rules = signUp ? signupRules(state.users) : loginRules;

  wireForm(form, fields, () => readFields(fields), rules,
    button(signUp ? "Create account" : "Log in", "action", "submit"),
    async values => {
      const next = await (signUp ? signup(role, values, signal) : login(role, values, signal));
      if (!signal.aborted) navigate(next);
    });

  card.append(signUp
    ? link("Already have an account? Log in", "#/login/" + role)
    : link("Create an account", "#/signup/" + role));
  return view;
}

function renderWorkerProfile(user, navigate) {
  const { view, card } = accessPage("Set up worker profile", null, "setup-card");
  const form = buildForm(card);
  const skills = element("fieldset", "skills");
  skills.id = "skills";
  skills.setAttribute("aria-describedby", "skills-error");
  skills.append(element("legend", "field-label", "Select your skills"));
  const choices = element("div", "skill-choices");
  for (const category of categories) {
    const label = element("label", "skill-option");
    const input = element("input");
    input.type = "checkbox";
    input.name = "skill";
    input.value = category.id;
    label.append(input, document.createTextNode(category.label));
    choices.append(label);
  }
  skills.append(choices, errorLine("skills-error"));
  form.append(skills);
  const fixedProvince = field(form, "province", "Province", { value: province, readOnly: true });
  fixedProvince.tabIndex = -1;
  const municipality = field(form, "municipality", "Municipality / City", { choices: municipalities, required: true });
  const barangay = field(form, "barangay", "Barangay", { choices: [], required: true });
  const street = field(form, "street", "House no. / street", { autocomplete: "address-line1", required: true });
  municipality.addEventListener("change", () => {
    setOptions(barangay, barangaysByMunicipality[municipality.value] ?? [], "Select barangay");
    street.value = "";
  });
  barangay.addEventListener("change", () => { street.value = ""; });

  const fields = { skills, municipality, barangay, street };
  const readValues = () => ({
    ...readFields({ municipality, barangay, street }),
    skills: Array.from(skills.querySelectorAll("input:checked"), input => input.value),
  });
  wireForm(form, fields, readValues, profileRules, button("Next", "action", "submit"), values => {
    saveWorkerSetup(user.id, values);
    navigate("#/setup");
  });
  return view;
}

function showTerms(user, selection, navigate) {
  const body = element("div", "terms");
  body.append(
    element("p", "supporting-text", "Review the community rules and privacy policy before continuing."),
    element("ul", "terms-list"),
  );
  const rules = [
    "Provide accurate booking details and respect agreed schedules and locations.",
    "Respect others’ privacy. Use sample contact details for the coursework demo.",
    "Use sample images for ID verification. HELPERO records the demo submission status in this browser tab.",
    "Cancel promptly when plans change so the other party can adjust.",
    "Treat people with respect. Fraud, harassment, discrimination and unsafe practices are prohibited.",
  ];
  body.querySelector("ul").append(...rules.map(rule => element("li", "", rule)));
  const consent = element("label", "consent");
  const acknowledgement = element("input");
  acknowledgement.type = "checkbox";
  acknowledgement.id = "accept-terms";
  consent.append(acknowledgement, document.createTextNode("I agree to HELPERO’s Terms of Service and Privacy Policy."));
  body.append(consent);

  openDialog({
    title: "Terms & Privacy Agreement",
    body,
    cancelText: "Decline",
    confirmText: "Agree & Continue",
    acknowledgement,
    onConfirm: accepted => {
      agreeToTerms(user.id, { ...selection, accepted });
      return () => navigate("#/setup");
    },
  });
}

function renderIdSetup(user, navigate) {
  const { view, card } = accessPage("ID verification");
  card.append(element("p", "supporting-text", "For this demo, select three sample images or skip this step."));
  const form = buildForm(card);
  const fields = {
    idType: field(form, "idType", "ID type", { choices: idTypes, required: true }),
    front: field(form, "front", "Front of ID", { type: "file", accept: "image/*", required: true }),
    back: field(form, "back", "Back of ID", { type: "file", accept: "image/*", required: true }),
    selfie: field(form, "selfie", "Selfie verification", { type: "file", accept: "image/*", required: true }),
  };
  const readValues = () => ({
    idType: fields.idType.value,
    front: fields.front.files[0],
    back: fields.back.files[0],
    selfie: fields.selfie.files[0],
  });
  fields.idType.addEventListener("change", () => {
    for (const input of [fields.front, fields.back, fields.selfie]) input.value = "";
  });
  wireForm(form, fields, readValues, idRules, button("Submit for review", "action", "submit"), id => {
    showTerms(user, { skipped: false, id }, navigate);
  });

  const skip = button("Skip for now", "secondary-action");
  skip.addEventListener("click", () => showTerms(user, { skipped: true }, navigate));
  card.append(skip);
  return view;
}

export function renderSetup(_params, { user, navigate, onLogout }) {
  let view;
  if (user.setupStep === "profile") view = renderWorkerProfile(user, navigate);
  if (user.setupStep === "id") view = renderIdSetup(user, navigate);
  if (user.setupStep === "complete") {
    const complete = accessPage("You're all set!");
    const pending = user.verificationStatus === "Pending verification";
    complete.card.append(element("p", "supporting-text", pending
      ? "Your account is ready. ID verification is pending."
      : "Your " + user.role + " account is ready. You can go to your dashboard."));
    const dashboard = button("Go to my dashboard");
    const error = errorLine();
    dashboard.addEventListener("click", () => {
      try {
        finishSetup(user.id);
        navigate("#/home");
      } catch {
        error.textContent = "Could not save setup. Try again.";
      }
    });
    complete.card.append(dashboard, error);
    view = complete.view;
  }
  if (!view) return null;

  const signOut = button("Log out", "secondary-action");
  signOut.addEventListener("click", () => openDialog({
    title: "Log out?",
    body: element("p", "supporting-text", "Sign in again to resume from your last saved step."),
    cancelText: "Cancel",
    confirmText: "Log out",
    onConfirm: () => onLogout(user.id),
  }));
  view.append(signOut);
  return view;
}


