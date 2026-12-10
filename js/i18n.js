const LANG_KEY = "helpero.lang";
export const supportedLanguages = Object.freeze([
  { id: "en", short: "EN", label: "English" },
  { id: "fil", short: "FIL", label: "Filipino" },
  { id: "mix", short: "Taglish", label: "Taglish" },
]);

const dict = {
  en: {
    // Nav & Shell
    "nav.home": "Home",
    "nav.tasks": "Tasks",
    "nav.bookings": "Bookings",
    "nav.messages": "Messages",
    "nav.notifications": "Notifications",
    "nav.profile": "Profile",
    "nav.help": "Help",
    "nav.logout": "Log out",
    "nav.reviewerQueue": "Verification queue",
    "role.client": "Client",
    "role.worker": "Worker",
    "role.reviewer": "Reviewer",
    "role.switchTo": "Switch to",
    "role.joinAs": "Join as",
    "footer.about": "About",
    "footer.safety": "Safety",
    "footer.contact": "Contact",
    "footer.terms": "Terms",
    "footer.privacy": "Privacy",
    "footer.help": "Help & FAQ",

    // Landing Page
    "landing.pill": "Home services, made easy",
    "landing.heroPre": "Find ",
    "landing.heroAccent": "trusted help",
    "landing.heroPost": " for every job at home.",
    "landing.tagline": "Verified local helpers across Camarines Norte — ready when you need them.",
    "landing.navServices": "Services",
    "landing.navHow": "How it works",
    "landing.navAbout": "About",
    "landing.navSafety": "Safety",
    "landing.navContact": "Contact",
    "landing.clientTitle": "For Households",
    "landing.clientDesc": "Browse verified workers, compare rates, or post a task.",
    "landing.clientSignup": "Sign up as Client",
    "landing.workerTitle": "For Skilled Workers",
    "landing.workerDesc": "Set your hourly rate, schedule, and receive local job requests.",
    "landing.workerSignup": "Sign up as Worker",
    "landing.alreadyHave": "Already have an account?",
    "landing.signIn": "Sign in",
    "landing.browseServices": "Browse services",
    "landing.servicesEyebrow": "Our services",
    "landing.servicesTitle": "What do you need help with?",
    "landing.servicesSub": "Pick a category and get matched with verified local helpers.",
    "landing.howEyebrow": "How it works",
    "landing.howTitle": "How it works",
    "landing.faqEyebrow": "Help & FAQ",
    "landing.faqTitle": "Help & FAQ",
    "landing.closingEyebrow": "Get started",
    "landing.closingTitle": "Ready to get things done at home?",
    "landing.closingSub": "Connecting households and verified workers across Camarines Norte.",
    "landing.closingSignInNote": "Already registered?",
    "landing.clientSignIn": "Client sign-in",
    "landing.workerSignIn": "Worker sign-in",

    // Dashboard & Views
    "dash.hi": "Hi",
    "dash.postTask": "Post a task",
    "dash.workersNearMe": "Workers near me",
    "dash.askHelpero": "Ask HELPERO",
    "dash.browseTaskBoard": "Browse task board",
    "dash.serviceCategories": "Service categories",
    "dash.browseAllWorkers": "Browse all workers",
    "dash.postedTasks": "My posted tasks",
    "dash.bookingRequests": "Booking requests",
    "dash.matchingLeads": "Matching leads",
    "dir.searchPlaceholder": "Search by name, skill, certification, or town",
    "dir.filters": "Filters",
    "dir.nearMe": "Near me",
    "dir.map": "Map",
    "dir.hideMap": "Hide map",
    "bookings.title": "Bookings",
    "messages.title": "Messages",
    "notifications.title": "Notifications",
    "faq.title": "Help & FAQ",
    "faq.needSupport": "Need human support?",
    "faq.submitTicket": "Submit a support ticket",
    "assistant.title": "Ask HELPERO",
    "assistant.send": "Send",
    "assistant.clear": "Clear history",
    "assistant.contactHuman": "Contact human support",
    "tasks.boardTitle": "Task board",
    "tasks.postTitle": "Post a task",
    "profile.title": "My profile",

    // Public Pages
    "page.about": "About HELPERO",
    "page.safety": "Trust & Safety",
    "page.contact": "Contact HELPERO",
    "page.terms": "Terms of Service",
    "page.privacy": "Privacy Policy",
    "common.backHome": "Back to home",
    "common.backDash": "Back to dashboard",

    // Offline & Error Recovery
    "offline.banner": "You're offline. Local bookings, messages, and saved photos still work in this browser.",
    "offline.retry": "Retry connection",
    "offline.backOnline": "You're back online.",
    "error.loadTitle": "HELPERO could not load this page",
    "error.loadDesc": "Something went wrong while rendering this view. Try again or return home.",
    "error.retry": "Try again",
    "error.resetData": "Reset app data",
  },
  fil: {
    "nav.home": "Tahanan",
    "nav.tasks": "Mga Gawain",
    "nav.bookings": "Mga Booking",
    "nav.messages": "Mensahe",
    "nav.notifications": "Abiso",
    "nav.profile": "Profile",
    "nav.help": "Tulong",
    "nav.logout": "Mag-log out",
    "nav.reviewerQueue": "Pagsusuri ng ID",
    "role.client": "Kliyente",
    "role.worker": "Manggagawa",
    "role.reviewer": "Tagasuri",
    "role.switchTo": "Lumipat sa",
    "role.joinAs": "Sumali bilang",
    "footer.about": "Tungkol sa Amin",
    "footer.safety": "Kaligtasan",
    "footer.contact": "Makipag-ugnayan",
    "footer.terms": "Mga Tuntunin",
    "footer.privacy": "Pagkapribado",
    "footer.help": "Tulong at FAQ",

    "landing.pill": "Serbisyong pambahay, pinadali",
    "landing.heroPre": "Maghanap ng ",
    "landing.heroAccent": "mapagkakatiwalaang tulong",
    "landing.heroPost": " para sa bawat gawain sa bahay.",
    "landing.tagline": "Mga beripikadong manggagawa sa buong Camarines Norte — handang tumulong anumang oras.",
    "landing.navServices": "Serbisyo",
    "landing.navHow": "Paano ito gumagana",
    "landing.navAbout": "Tungkol",
    "landing.navSafety": "Kaligtasan",
    "landing.navContact": "Kontak",
    "landing.clientTitle": "Para sa mga Sambahayan",
    "landing.clientDesc": "Maghanap ng beripikadong manggagawa, magkumpara ng presyo, o magpaskil ng gawain.",
    "landing.clientSignup": "Magrehistro bilang Kliyente",
    "landing.workerTitle": "Para sa mga Manggagawa",
    "landing.workerDesc": "Itakda ang iyong bayad bawat oras, iskedyul, at tumanggap ng mga lokal na trabaho.",
    "landing.workerSignup": "Sumali bilang Manggagawa",
    "landing.alreadyHave": "May account ka na?",
    "landing.signIn": "Mag-sign in",
    "landing.browseServices": "Tingnan ang serbisyo",
    "landing.servicesEyebrow": "Mga serbisyo",
    "landing.servicesTitle": "Anong tulong ang kailangan mo?",
    "landing.servicesSub": "Pumili ng kategorya at makipag-ugnayan sa mga beripikadong manggagawa.",
    "landing.howEyebrow": "Paano ito gumagana",
    "landing.howTitle": "Paano ito gumagana",
    "landing.faqEyebrow": "Tulong at FAQ",
    "landing.faqTitle": "Mga Madalas Itanong",
    "landing.closingEyebrow": "Magsimula na",
    "landing.closingTitle": "Handa nang ayusin ang mga gawain sa bahay?",
    "landing.closingSub": "Nag-uugnay sa mga sambahayan at beripikadong manggagawa sa Camarines Norte.",
    "landing.closingSignInNote": "Nakarehistro na?",
    "landing.clientSignIn": "Sign-in ng Kliyente",
    "landing.workerSignIn": "Sign-in ng Manggagawa",

    "dash.hi": "Kumusta",
    "dash.postTask": "Magpaskil ng gawain",
    "dash.workersNearMe": "Malapit na manggagawa",
    "dash.askHelpero": "Itanong sa HELPERO",
    "dash.browseTaskBoard": "Tingnan ang mga gawain",
    "dash.serviceCategories": "Mga kategorya ng serbisyo",
    "dash.browseAllWorkers": "Lahat ng manggagawa",
    "dash.postedTasks": "Mga ipinaskil kong gawain",
    "dash.bookingRequests": "Mga hiling na booking",
    "dash.matchingLeads": "Mga tugmang gawain",
    "dir.searchPlaceholder": "Maghanap ng pangalan, kasanayan, o bayan",
    "dir.filters": "Salain",
    "dir.nearMe": "Malapit sa akin",
    "dir.map": "Mapa",
    "dir.hideMap": "Itago ang mapa",
    "bookings.title": "Mga Booking",
    "messages.title": "Mga Mensahe",
    "notifications.title": "Mga Abiso",
    "faq.title": "Tulong at FAQ",
    "faq.needSupport": "Kailangan ng tulong mula sa suporta?",
    "faq.submitTicket": "Magpadala ng support ticket",
    "assistant.title": "Itanong sa HELPERO",
    "assistant.send": "Ipadala",
    "assistant.clear": "Burahin ang kasaysayan",
    "assistant.contactHuman": "Makipag-ugnayan sa suporta",
    "tasks.boardTitle": "Listahan ng mga gawain",
    "tasks.postTitle": "Magpaskil ng gawain",
    "profile.title": "Aking profile",

    "page.about": "Tungkol sa HELPERO",
    "page.safety": "Tiwala at Kaligtasan",
    "page.contact": "Makipag-ugnayan sa HELPERO",
    "page.terms": "Mga Tuntunin ng Serbisyo",
    "page.privacy": "Patakaran sa Pagkapribado",
    "common.backHome": "Bumalik sa simula",
    "common.backDash": "Bumalik sa tahanan",

    "offline.banner": "Ikaw ay offline. Gumagana pa rin ang iyong lokal na booking, mensahe, at larawan sa browser na ito.",
    "offline.retry": "Subukan muli",
    "offline.backOnline": "Nakakonekta ka na muli.",
    "error.loadTitle": "Hindi ma-load ang pahinang ito",
    "error.loadDesc": "May naganap na error habang binubuksan ang pahina. Subukan muli o bumalik sa simula.",
    "error.retry": "Subukan muli",
    "error.resetData": "I-reset ang data ng app",
  },
  mix: {
    "nav.home": "Home",
    "nav.tasks": "Tasks",
    "nav.bookings": "Bookings",
    "nav.messages": "Messages",
    "nav.notifications": "Abiso",
    "nav.profile": "Profile",
    "nav.help": "Help",
    "nav.logout": "Log out",
    "nav.reviewerQueue": "ID Review",
    "role.client": "Client",
    "role.worker": "Worker",
    "role.reviewer": "Reviewer",
    "role.switchTo": "Switch sa",
    "role.joinAs": "Join as",
    "footer.about": "About",
    "footer.safety": "Safety",
    "footer.contact": "Contact",
    "footer.terms": "Terms",
    "footer.privacy": "Privacy",
    "footer.help": "Help & FAQ",

    "landing.pill": "Home services, mas pinadali",
    "landing.heroPre": "Hanapin ang ",
    "landing.heroAccent": "trusted na helper",
    "landing.heroPost": " para sa bawat job sa bahay.",
    "landing.tagline": "Verified local helpers sa buong Camarines Norte — ready kapag kailangan mo.",
    "landing.navServices": "Services",
    "landing.navHow": "Paano gumagana",
    "landing.navAbout": "About",
    "landing.navSafety": "Safety",
    "landing.navContact": "Contact",
    "landing.clientTitle": "Para sa Households",
    "landing.clientDesc": "Mag-browse ng verified workers, mag-compare ng rates, o mag-post ng task.",
    "landing.clientSignup": "Sign up as Client",
    "landing.workerTitle": "Para sa Workers",
    "landing.workerDesc": "I-set ang hourly rate at schedule mo para makatanggap ng local job requests.",
    "landing.workerSignup": "Sign up as Worker",
    "landing.alreadyHave": "May account na?",
    "landing.signIn": "Sign in",
    "landing.browseServices": "Browse services",
    "landing.servicesEyebrow": "Our services",
    "landing.servicesTitle": "Anong tulong ang kailangan mo?",
    "landing.servicesSub": "Pumili ng category at ma-match sa verified local helpers.",
    "landing.howEyebrow": "How it works",
    "landing.howTitle": "Paano ito gumagana",
    "landing.faqEyebrow": "Help & FAQ",
    "landing.faqTitle": "Help & FAQ",
    "landing.closingEyebrow": "Get started",
    "landing.closingTitle": "Ready na ba i-level up ang chores sa bahay?",
    "landing.closingSub": "Connecting households at verified workers sa buong Camarines Norte.",
    "landing.closingSignInNote": "May account ka na?",
    "landing.clientSignIn": "Client sign-in",
    "landing.workerSignIn": "Worker sign-in",

    "dash.hi": "Hi",
    "dash.postTask": "Mag-post ng task",
    "dash.workersNearMe": "Workers malapit sa'yo",
    "dash.askHelpero": "Ask HELPERO",
    "dash.browseTaskBoard": "Browse task board",
    "dash.serviceCategories": "Service categories",
    "dash.browseAllWorkers": "Lahat ng workers",
    "dash.postedTasks": "My posted tasks",
    "dash.bookingRequests": "Booking requests",
    "dash.matchingLeads": "Matching leads",
    "dir.searchPlaceholder": "Mag-search ng name, skill, certification, o town",
    "dir.filters": "Filters",
    "dir.nearMe": "Malapit sa'yo",
    "dir.map": "Map",
    "dir.hideMap": "Itago ang map",
    "bookings.title": "Bookings",
    "messages.title": "Messages",
    "notifications.title": "Notifications",
    "faq.title": "Help & FAQ",
    "faq.needSupport": "Need ng human support?",
    "faq.submitTicket": "Mag-submit ng support ticket",
    "assistant.title": "Ask HELPERO",
    "assistant.send": "Send",
    "assistant.clear": "Clear history",
    "assistant.contactHuman": "Contact human support",
    "tasks.boardTitle": "Task board",
    "tasks.postTitle": "Mag-post ng task",
    "profile.title": "My profile",

    "page.about": "About HELPERO",
    "page.safety": "Trust & Safety",
    "page.contact": "Contact HELPERO",
    "page.terms": "Terms of Service",
    "page.privacy": "Privacy Policy",
    "common.backHome": "Balik sa home",
    "common.backDash": "Balik sa dashboard",

    "offline.banner": "Offline ka ngayon. Gumagana pa rin ang local bookings, messages, at saved photos sa browser na ito.",
    "offline.retry": "Retry connection",
    "offline.backOnline": "Online ka na ulit.",
    "error.loadTitle": "Hindi ma-load ang page na ito",
    "error.loadDesc": "Nagka-error habang binubuksan ang page. Subukan ulit o bumalik sa home.",
    "error.retry": "Try again",
    "error.resetData": "Reset app data",
  },
};

export function getLanguage() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved && dict[saved]) return saved;
  } catch {
    // Ignore storage errors
  }
  return "en";
}

export function setLanguage(lang) {
  if (!dict[lang]) return;
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // Ignore storage errors
  }
  document.documentElement.lang = lang === "fil" ? "tl" : "en";
  window.dispatchEvent(new CustomEvent("helpero:langchange", { detail: { lang } }));
}

export function t(key) {
  const lang = getLanguage();
  return dict[lang]?.[key] ?? dict.en[key] ?? key;
}

function createSvg(paths, size = 15) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.9");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  for (const d of paths) {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    svg.append(p);
  }
  return svg;
}

export function createLanguageSwitcher({ inline = false } = {}) {
  const current = getLanguage();
  const activeLang = supportedLanguages.find(item => item.id === current) ?? supportedLanguages[0];

  if (inline) {
    const group = document.createElement("div");
    group.className = "lang-inline-group";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", "Language");
    for (const lang of supportedLanguages) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lang-inline-btn" + (lang.id === current ? " is-active" : "");
      btn.textContent = lang.label;
      btn.setAttribute("aria-pressed", String(lang.id === current));
      btn.addEventListener("click", () => {
        if (getLanguage() !== lang.id) setLanguage(lang.id);
      });
      group.append(btn);
    }
    return group;
  }

  const wrap = document.createElement("div");
  wrap.className = "lang-menu";

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "lang-trigger";
  trigger.setAttribute("aria-haspopup", "menu");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-label", `Language: ${activeLang.label}`);

  const globe = createSvg([
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z",
    "M2 12h20",
    "M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z",
  ], 15);
  const code = document.createElement("span");
  code.className = "lang-trigger-code";
  code.textContent = activeLang.short;
  const chevron = createSvg(["M6 9l6 6 6-6"], 13);
  chevron.classList.add("lang-chevron");
  trigger.append(globe, code, chevron);

  const popover = document.createElement("div");
  popover.className = "lang-popover";
  popover.setAttribute("role", "menu");
  popover.setAttribute("aria-label", "Choose language");

  for (const lang of supportedLanguages) {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "lang-option" + (lang.id === current ? " is-active" : "");
    item.setAttribute("role", "menuitemradio");
    item.setAttribute("aria-checked", String(lang.id === current));

    const labelSpan = document.createElement("span");
    labelSpan.className = "lang-option-label";
    labelSpan.textContent = lang.label;

    const right = document.createElement("span");
    right.className = "lang-option-meta";
    if (lang.id === current) {
      right.append(createSvg(["M20 6L9 17l-5-5"], 14));
    } else {
      right.textContent = lang.short;
    }

    item.append(labelSpan, right);
    item.addEventListener("click", () => {
      setOpen(false);
      if (getLanguage() !== lang.id) setLanguage(lang.id);
    });
    popover.append(item);
  }

  let open = false;
  let onOutsideClick = null;
  let onKeyDown = null;

  function setOpen(next) {
    if (open === next) return;
    open = next;
    wrap.classList.toggle("is-open", open);
    trigger.setAttribute("aria-expanded", String(open));

    if (open) {
      onOutsideClick = event => {
        if (!wrap.isConnected || !wrap.contains(event.target)) setOpen(false);
      };
      onKeyDown = event => {
        if (!wrap.isConnected) {
          setOpen(false);
          return;
        }
        if (event.key === "Escape") {
          setOpen(false);
          trigger.focus();
        }
      };
      document.addEventListener("click", onOutsideClick);
      document.addEventListener("keydown", onKeyDown);
    } else {
      if (onOutsideClick) document.removeEventListener("click", onOutsideClick);
      if (onKeyDown) document.removeEventListener("keydown", onKeyDown);
      onOutsideClick = null;
      onKeyDown = null;
    }
  }

  trigger.addEventListener("click", event => {
    event.stopPropagation();
    setOpen(!open);
  });

  wrap.append(trigger, popover);
  return wrap;
}
