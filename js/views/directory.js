import { userById } from "../store.js";
import { t } from "../i18n.js";
import { categories, categoryLabel } from "../data/categories.js";
import {
  coordinatesForMunicipality, distanceKm, formatDistance, municipalities,
  municipalityCoordinates, nearestMunicipality, province, workerCoordinates, workerMunicipality,
} from "../data/locations.js";
import {
  deleteReview, deleteReviewReply, directoryWorkers, editReview, isVerified, openWorkerConversation,
  replyToReview, reportReview, reviewsForWorker, workerCategories, workerRatingLabel, workerRatingStats,
} from "../domain.js";
import {
  actionsRow, button, choiceGroup, detailList, element, errorLine, field, formatAvailability,
  formatCompactAvailability, formatCompactRate, formatExperience, formatRate, formatSchedule, link,
  openDialog, pageHeading, userName, verificationNotice,
} from "../ui.js";
import { reportCategories, reviewTags, weekDays } from "../validation.js";
import { avatar, portfolioGallery, reviewPhotos } from "./profile.js";
import { renderAvailabilityCalendar } from "./availability-calendar.js";

function routeFor(path, workerId, categoryId) {
  if (!categoryId || categoryId === "all") {
    return "#/" + path + "/" + encodeURIComponent(workerId);
  }
  return "#/" + path + "/" + encodeURIComponent(workerId) + "?category=" + encodeURIComponent(categoryId);
}

function todayWeekdayPH() {
  const short = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "Asia/Manila" }).format(new Date());
  return weekDays.find(day => short.toLowerCase().startsWith(day.toLowerCase())) ?? "Mon";
}

function clientDefaultMunicipality(user) {
  const def = user?.savedAddresses?.find(item => item.isDefault) ?? user?.savedAddresses?.[0];
  return def?.municipality && municipalities.includes(def.municipality) ? def.municipality : "";
}

function selectControl(id, label, options, value) {
  const wrap = element("div", "filter-field");
  const lbl = element("label", "filter-label", label);
  lbl.htmlFor = id;
  const select = element("select", "filter-select");
  select.id = id;
  select.name = id;
  for (const [optVal, optText] of options) {
    select.append(new Option(optText, optVal));
  }
  select.value = options.some(([optVal]) => optVal === value) ? value : options[0][0];
  wrap.append(lbl, select);
  return { wrap, select };
}

// Camarines Norte bounding box for accurate relative map placement
const MAP_BOUNDS = { minLng: 122.30, maxLng: 123.10, minLat: 14.00, maxLat: 14.38 };

function projectCoords(coords) {
  const x = ((coords.lng - MAP_BOUNDS.minLng) / (MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng)) * 100;
  const y = ((MAP_BOUNDS.maxLat - coords.lat) / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat)) * 100;
  return {
    x: Math.max(4, Math.min(96, x)),
    y: Math.max(8, Math.min(92, y)),
  };
}

function buildMapBasemap() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 800 380");
  svg.setAttribute("class", "cn-map-svg");
  svg.setAttribute("aria-hidden", "true");

  const bg = document.createElementNS(ns, "rect");
  bg.setAttribute("width", "800");
  bg.setAttribute("height", "380");
  bg.setAttribute("fill", "#e8f1fb");
  svg.append(bg);

  for (let x = 100; x < 800; x += 100) {
    const line = document.createElementNS(ns, "line");
    line.setAttribute("x1", String(x));
    line.setAttribute("y1", "0");
    line.setAttribute("x2", String(x));
    line.setAttribute("y2", "380");
    line.setAttribute("stroke", "#d5e4f5");
    line.setAttribute("stroke-width", "1");
    svg.append(line);
  }
  for (let y = 76; y < 380; y += 76) {
    const line = document.createElementNS(ns, "line");
    line.setAttribute("x1", "0");
    line.setAttribute("y1", String(y));
    line.setAttribute("x2", "800");
    line.setAttribute("y2", String(y));
    line.setAttribute("stroke", "#d5e4f5");
    line.setAttribute("stroke-width", "1");
    svg.append(line);
  }

  const land = document.createElementNS(ns, "path");
  land.setAttribute(
    "d",
    "M 35 235 L 70 165 L 155 110 L 185 38 L 265 44 L 345 78 L 445 86 L 520 120 L 595 162 L 660 205 L 735 268 L 758 320 L 680 356 L 545 352 L 425 322 L 285 288 L 155 270 Z",
  );
  land.setAttribute("fill", "#f8fafc");
  land.setAttribute("stroke", "#bfd3ec");
  land.setAttribute("stroke-width", "2.5");
  land.setAttribute("stroke-linejoin", "round");
  svg.append(land);

  const road = document.createElementNS(ns, "path");
  road.setAttribute("d", "M 85 183 Q 260 210 530 225 T 655 268 L 711 271 M 655 268 L 667 313 M 530 225 L 487 100 L 391 90");
  road.setAttribute("fill", "none");
  road.setAttribute("stroke", "#e3d6c1");
  road.setAttribute("stroke-width", "3");
  road.setAttribute("stroke-dasharray", "6 5");
  svg.append(road);

  return svg;
}

const sortLabels = {
  nearest: "Nearest first",
  rating: "Highest rated",
  "price-asc": "Lowest price",
  "price-desc": "Highest price",
  experience: "Most experienced",
  name: "Name (A–Z)",
};

export function renderDirectory({ categoryId }, { state, user, query, routeState, saveRouteState }) {
  const isAll = !categoryId || categoryId === "all";
  const category = isAll ? null : categories.find(item => item.id === categoryId);
  if (!isAll && !category) return null;

  const pageTitle = isAll ? "All workers" : category.label;
  const page = pageHeading(pageTitle, { text: "Back to service categories", href: "#/home" });

  const notice = verificationNotice(user, "You can explore workers and distances now, and verify your ID before sending a booking request.");
  if (notice) page.append(notice);

  const defaultTown = clientDefaultMunicipality(user);
  const initialMapOpen = routeState?.showMap ?? (query?.get("map") === "1");
  const filters = {
    workerSearch: routeState?.workerSearch ?? "",
    municipality: routeState?.municipality ?? "",
    rating: routeState?.rating ?? "any",
    verification: routeState?.verification ?? "verified",
    maxPrice: routeState?.maxPrice ?? "",
    availabilityDay: routeState?.availabilityDay ?? "",
    maxDistance: routeState?.maxDistance ?? "",
    sort: routeState?.sort ?? (defaultTown ? "nearest" : "rating"),
    nearMunicipality: routeState?.nearMunicipality ?? defaultTown,
    showMap: initialMapOpen,
    filtersOpen: routeState?.filtersOpen ?? false,
    selectedMapTown: routeState?.selectedMapTown ?? "",
  };
  let liveCoords = null;
  let liveLocationNote = "";

  // Compact single-row directory toolbar
  const toolbar = element("section", "directory-toolbar");
  const searchRow = element("div", "directory-search-row");
  const search = element("input", "directory-search");
  search.type = "search";
  search.value = filters.workerSearch;
  search.placeholder = t("dir.searchPlaceholder");
  search.setAttribute("aria-label", t("dir.searchPlaceholder"));

  const filterToggleBtn = button(t("dir.filters"), "secondary-action filter-toggle-btn");
  filterToggleBtn.setAttribute("aria-expanded", String(filters.filtersOpen));
  filterToggleBtn.setAttribute("aria-controls", "directory-filter-drawer");

  const nearBtn = button(t("dir.nearMe"), "secondary-action");
  const mapToggleBtn = button(filters.showMap ? t("dir.hideMap") : t("dir.map"), "secondary-action");
  searchRow.append(search, filterToggleBtn, nearBtn, mapToggleBtn);

  // Meta bar: result count + distance context + active filter chips
  const metaRow = element("div", "directory-meta-row");
  const count = element("p", "supporting-text directory-count");
  count.setAttribute("aria-live", "polite");
  const nearStatus = element("p", "supporting-text near-status");
  nearStatus.setAttribute("role", "status");
  metaRow.append(count, nearStatus);

  const activeChipsBar = element("div", "active-filter-chips");
  activeChipsBar.hidden = true;

  // Collapsible filter drawer (hidden by default so it doesn't eat screen space!)
  const filterDrawer = element("div", "card flow-card directory-filter-drawer");
  filterDrawer.id = "directory-filter-drawer";
  filterDrawer.hidden = !filters.filtersOpen;

  const drawerHeader = element("div", "filter-drawer-header");
  drawerHeader.append(element("h2", "", "Filter & sort workers"));
  const closeDrawerBtn = button("Done", "action");
  drawerHeader.append(closeDrawerBtn);

  const filterGrid = element("div", "directory-filter-grid");

  const nearMunControl = selectControl(
    "filter-near",
    "Near me (reference town)",
    [["", "None"], ...municipalities.map(m => [m, m])],
    filters.nearMunicipality,
  );
  const munControl = selectControl(
    "filter-municipality",
    "Location / service area",
    [["", "All municipalities"], ...municipalities.map(m => [m, m])],
    filters.municipality,
  );
  const distControl = selectControl(
    "filter-distance",
    "Distance",
    [["", "Any distance"], ["5", "Within 5 km"], ["15", "Within 15 km"], ["30", "Within 30 km"], ["50", "Within 50 km"]],
    filters.maxDistance,
  );
  const ratingControl = selectControl(
    "filter-rating",
    "Rating",
    [
      ["any", "Any rating"],
      ["4.5", "4.5+ stars"],
      ["4.0", "4.0+ stars"],
      ["3.0", "3.0+ stars"],
      ["reviewed", "Reviewed only"],
      ["new", "New (no reviews yet)"],
    ],
    filters.rating,
  );
  const verifyControl = selectControl(
    "filter-verified",
    "Verification",
    [["verified", "Verified only"], ["all", "All workers (incl. pending)"]],
    filters.verification,
  );
  const priceControl = selectControl(
    "filter-price",
    "Max hourly rate",
    [
      ["", "Any price"],
      ["200", "Up to ₱200 / hr"],
      ["300", "Up to ₱300 / hr"],
      ["400", "Up to ₱400 / hr"],
      ["500", "Up to ₱500 / hr"],
      ["1000", "Up to ₱1,000 / hr"],
    ],
    filters.maxPrice,
  );
  const availControl = selectControl(
    "filter-availability",
    "Availability",
    [["", "Any day"], ["today", `Available today (${todayWeekdayPH()})`], ...weekDays.map(d => [d, d])],
    filters.availabilityDay,
  );
  const sortControl = selectControl(
    "filter-sort",
    "Sort by",
    Object.entries(sortLabels),
    filters.sort,
  );

  filterGrid.append(
    sortControl.wrap,
    munControl.wrap,
    ratingControl.wrap,
    priceControl.wrap,
    availControl.wrap,
    verifyControl.wrap,
    nearMunControl.wrap,
    distControl.wrap,
  );

  const drawerFooter = element("div", "directory-toolbar-footer");
  const resetBtn = button("Reset filters", "secondary-action");
  drawerFooter.append(resetBtn);

  filterDrawer.append(drawerHeader, filterGrid, drawerFooter);
  toolbar.append(searchRow, metaRow, activeChipsBar, filterDrawer);

  // Interactive Map Panel
  const mapPanel = element("section", "card flow-card directory-map-panel");
  mapPanel.hidden = !filters.showMap;
  const mapHeader = element("div", "map-header");
  mapHeader.append(
    element("h2", "", `${province} worker map`),
    element("p", "supporting-text", "Select a highlighted town pin to preview local workers and distances."),
  );
  const mapStage = element("div", "map-stage");
  const mapSelection = element("div", "map-selection");
  mapPanel.append(mapHeader, mapStage, mapSelection);

  const cards = element("ul", "records directory-grid");
  page.append(toolbar, mapPanel, cards);

  function referenceCoords() {
    if (liveCoords) return liveCoords;
    if (filters.nearMunicipality) return coordinatesForMunicipality(filters.nearMunicipality);
    return null;
  }

  function updateNearStatus() {
    if (liveCoords) {
      nearStatus.textContent = liveLocationNote || "Distances from live GPS";
    } else if (filters.nearMunicipality) {
      const fromSaved = defaultTown && filters.nearMunicipality === defaultTown;
      nearStatus.textContent = `Distances from ${filters.nearMunicipality}${fromSaved ? " (saved address)" : ""} · Sorted by ${sortLabels[filters.sort]}`;
    } else {
      nearStatus.textContent = `Sorted by ${sortLabels[filters.sort]}`;
    }
  }

  function activeFilterChips() {
    const chips = [];
    if (filters.municipality) {
      chips.push({ label: `Area: ${filters.municipality}`, clear: () => { filters.municipality = ""; munControl.select.value = ""; } });
    }
    if (filters.maxDistance) {
      chips.push({ label: `Within ${filters.maxDistance} km`, clear: () => { filters.maxDistance = ""; distControl.select.value = ""; } });
    }
    if (filters.rating !== "any") {
      const text = ratingControl.select.selectedOptions[0]?.textContent ?? filters.rating;
      chips.push({ label: `Rating: ${text}`, clear: () => { filters.rating = "any"; ratingControl.select.value = "any"; } });
    }
    if (filters.verification !== "verified") {
      chips.push({ label: "Including unverified", clear: () => { filters.verification = "verified"; verifyControl.select.value = "verified"; } });
    }
    if (filters.maxPrice) {
      chips.push({ label: `Up to ₱${filters.maxPrice}/hr`, clear: () => { filters.maxPrice = ""; priceControl.select.value = ""; } });
    }
    if (filters.availabilityDay) {
      const text = filters.availabilityDay === "today" ? `Today (${todayWeekdayPH()})` : filters.availabilityDay;
      chips.push({ label: `Available: ${text}`, clear: () => { filters.availabilityDay = ""; availControl.select.value = ""; } });
    }
    return chips;
  }

  function hasActiveFilters() {
    return Boolean(filters.workerSearch.trim() || activeFilterChips().length > 0);
  }

  function persistFilters() {
    saveRouteState({ ...filters });
  }

  function syncDrawerState() {
    filterDrawer.hidden = !filters.filtersOpen;
    filterToggleBtn.setAttribute("aria-expanded", String(filters.filtersOpen));
    filterToggleBtn.classList.toggle("is-open", filters.filtersOpen);
    const activeCount = activeFilterChips().length;
    filterToggleBtn.textContent = activeCount > 0 ? `${t("dir.filters")} (${activeCount})` : t("dir.filters");
  }

  function renderActiveChips() {
    const chips = activeFilterChips();
    activeChipsBar.replaceChildren();
    activeChipsBar.hidden = chips.length === 0;
    if (!chips.length) return;
    for (const chip of chips) {
      const pill = button(`${chip.label} ×`, "active-chip-btn");
      pill.setAttribute("aria-label", `Remove ${chip.label} filter`);
      pill.addEventListener("click", () => {
        chip.clear();
        persistFilters();
        renderList();
      });
      activeChipsBar.append(pill);
    }
    const clearAll = button("Clear all", "active-chip-clear");
    clearAll.addEventListener("click", resetAllFilters);
    activeChipsBar.append(clearAll);
  }

  function renderMap(enrichedWorkers, refCoords) {
    mapPanel.hidden = !filters.showMap;
    mapToggleBtn.textContent = filters.showMap ? t("dir.hideMap") : t("dir.map");
    mapToggleBtn.classList.toggle("is-open", filters.showMap);
    if (!filters.showMap) return;

    mapStage.replaceChildren(buildMapBasemap());
    const pinsLayer = element("div", "map-pins-layer");

    const byTown = new Map();
    for (const item of enrichedWorkers) {
      const town = item.town;
      if (!town || !municipalityCoordinates[town]) continue;
      if (!byTown.has(town)) byTown.set(town, []);
      byTown.get(town).push(item);
    }

    if (refCoords) {
      const pos = projectCoords(refCoords);
      const youPin = element("div", "map-you-pin");
      youPin.style.left = `${pos.x}%`;
      youPin.style.top = `${pos.y}%`;
      youPin.title = liveCoords ? "Your live location" : `Reference: ${filters.nearMunicipality}`;
      youPin.append(element("span", "map-you-dot"), element("span", "map-you-label", "You"));
      pinsLayer.append(youPin);
    }

    for (const town of municipalities) {
      const coords = municipalityCoordinates[town];
      const pos = projectCoords(coords);
      const list = byTown.get(town) ?? [];
      const active = filters.selectedMapTown === town;

      if (list.length > 0) {
        const pin = button("", "map-pin has-workers" + (active ? " is-selected" : ""));
        pin.style.left = `${pos.x}%`;
        pin.style.top = `${pos.y}%`;
        pin.setAttribute("aria-pressed", String(active));
        pin.setAttribute("aria-label", `${town}: ${list.length} ${list.length === 1 ? "worker" : "workers"}`);
        pin.append(
          element("span", "map-pin-count", String(list.length)),
          element("span", "map-pin-label", town),
        );
        pin.addEventListener("click", () => {
          filters.selectedMapTown = filters.selectedMapTown === town ? "" : town;
          persistFilters();
          renderMap(enrichedWorkers, refCoords);
        });
        pinsLayer.append(pin);
      } else {
        const dot = element("div", "map-town-dot");
        dot.style.left = `${pos.x}%`;
        dot.style.top = `${pos.y}%`;
        dot.append(element("span", "map-dot-circle"), element("span", "map-dot-label", town));
        pinsLayer.append(dot);
      }
    }

    mapStage.append(pinsLayer);

    mapSelection.replaceChildren();
    if (filters.selectedMapTown) {
      const list = byTown.get(filters.selectedMapTown) ?? [];
      const header = element("div", "map-selection-header");
      header.append(element("strong", "", `${filters.selectedMapTown} (${list.length} ${list.length === 1 ? "worker" : "workers"})`));
      const filterTownBtn = button(
        filters.municipality === filters.selectedMapTown ? "Show all towns" : `Filter to ${filters.selectedMapTown}`,
        "secondary-action",
      );
      filterTownBtn.addEventListener("click", () => {
        filters.municipality = filters.municipality === filters.selectedMapTown ? "" : filters.selectedMapTown;
        munControl.select.value = filters.municipality;
        persistFilters();
        renderList();
      });
      header.append(filterTownBtn);
      mapSelection.append(header);

      if (!list.length) {
        mapSelection.append(element("p", "supporting-text", "No matching workers in this town."));
      } else {
        const miniList = element("ul", "map-worker-list");
        for (const item of list) {
          const { worker, ratingStats, distKm } = item;
          const targetCat = isAll ? workerCategories(worker)[0]?.id : categoryId;
          const li = element("li", "map-worker-row");
          const info = element("div");
          const parts = [ratingStats.label];
          if (worker.hourlyRatePHP != null) parts.push(formatRate(worker.hourlyRatePHP));
          if (distKm !== null) parts.push(formatDistance(distKm));
          info.append(
            link(worker.name, routeFor("worker", worker.id, targetCat)),
            element("p", "supporting-text", parts.join(" · ")),
          );
          const rowActions = actionsRow(
            link("Profile", routeFor("worker", worker.id, targetCat), "secondary-action"),
            isVerified(worker)
              ? (isVerified(user)
                ? link("Book", routeFor("book", worker.id, targetCat), "action")
                : link("Verify to book", "#/verify", "action"))
              : element("span", "status-pill", worker.verificationStatus),
          );
          li.append(info, rowActions);
          miniList.append(li);
        }
        mapSelection.append(miniList);
      }
    } else if (enrichedWorkers.length) {
      mapSelection.append(element("p", "supporting-text", "Click any numbered pin on the map to inspect workers in that municipality."));
    }
  }

  function renderEmptyState(totalCategoryWorkers) {
    const emptyCard = element("li", "card flow-card empty-state empty-directory-cta");
    const postHref = isAll ? "#/post" : "#/post?category=" + encodeURIComponent(categoryId);
    const title = totalCategoryWorkers === 0
      ? (isAll ? "No workers available yet" : `No workers listed in ${category.label} yet`)
      : "No matching workers for these filters";
    const desc = totalCategoryWorkers === 0
      ? "Post a task instead so matching local helpers can review your request and apply."
      : "Try broadening your filters or post a task instead so available workers can apply.";

    const ctaRow = actionsRow();
    if (isVerified(user)) {
      ctaRow.append(link("Post a task instead", postHref, "action"));
    } else {
      ctaRow.append(link("Verify ID to post a task", "#/verify", "action"));
    }
    if (hasActiveFilters()) {
      const clearBtn = button("Reset filters", "secondary-action");
      clearBtn.addEventListener("click", resetAllFilters);
      ctaRow.append(clearBtn);
    }
    if (!isAll) {
      ctaRow.append(link("Browse all workers", "#/workers/all", "secondary-action"));
    }

    emptyCard.append(element("h2", "", title), element("p", "supporting-text", desc), ctaRow);
    cards.append(emptyCard);
  }

  function renderList() {
    updateNearStatus();
    syncDrawerState();
    renderActiveChips();

    const includeUnverified = filters.verification === "all";
    const allInScope = directoryWorkers(state, isAll ? null : categoryId, { includeUnverified })
      .filter(worker => worker.id !== user.id);

    const refCoords = referenceCoords();
    const today = todayWeekdayPH();
    const q = filters.workerSearch.trim().toLowerCase();
    const maxPriceNum = filters.maxPrice ? Number(filters.maxPrice) : null;
    const maxDistNum = filters.maxDistance ? Number(filters.maxDistance) : null;

    const enriched = allInScope.map(worker => {
      const ratingStats = workerRatingStats(state, worker.id);
      const town = workerMunicipality(worker);
      const coords = workerCoordinates(worker);
      const distKm = refCoords && coords ? distanceKm(refCoords, coords) : null;
      return { worker, ratingStats, town, coords, distKm };
    });

    const found = enriched.filter(({ worker, ratingStats, town, distKm }) => {
      if (q) {
        const haystack = [
          worker.name,
          worker.about,
          worker.location,
          town,
          ...(worker.serviceAreaMunicipalities ?? []),
          ...(worker.certifications ?? []),
          ...worker.skillIds.map(categoryLabel),
        ].join(" ").toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      if (filters.municipality) {
        const covers = town === filters.municipality ||
          (worker.serviceAreaMunicipalities ?? []).includes(filters.municipality);
        if (!covers) return false;
      }

      if (filters.rating === "new") {
        if (ratingStats.count > 0) return false;
      } else if (filters.rating === "reviewed") {
        if (ratingStats.count === 0) return false;
      } else if (filters.rating !== "any") {
        const minStars = Number(filters.rating);
        if (ratingStats.average === null || ratingStats.average < minStars) return false;
      }

      if (maxPriceNum !== null) {
        if (worker.hourlyRatePHP == null || worker.hourlyRatePHP > maxPriceNum) return false;
      }

      if (filters.availabilityDay) {
        const wantedDay = filters.availabilityDay === "today" ? today : filters.availabilityDay;
        if (!(worker.availability?.days ?? []).includes(wantedDay)) return false;
      }

      if (maxDistNum !== null && refCoords) {
        if (distKm === null || distKm > maxDistNum) return false;
      }

      return true;
    });

    found.sort((a, b) => {
      if (filters.sort === "nearest") {
        const da = a.distKm ?? Number.POSITIVE_INFINITY;
        const db = b.distKm ?? Number.POSITIVE_INFINITY;
        if (da !== db) return da - db;
        return (b.ratingStats.average ?? -1) - (a.ratingStats.average ?? -1);
      }
      if (filters.sort === "rating") {
        const ra = a.ratingStats.average ?? -1;
        const rb = b.ratingStats.average ?? -1;
        if (rb !== ra) return rb - ra;
        if (b.ratingStats.count !== a.ratingStats.count) return b.ratingStats.count - a.ratingStats.count;
        return a.worker.name.localeCompare(b.worker.name);
      }
      if (filters.sort === "price-asc") {
        const pa = a.worker.hourlyRatePHP ?? Number.POSITIVE_INFINITY;
        const pb = b.worker.hourlyRatePHP ?? Number.POSITIVE_INFINITY;
        return pa - pb;
      }
      if (filters.sort === "price-desc") {
        const pa = a.worker.hourlyRatePHP ?? -1;
        const pb = b.worker.hourlyRatePHP ?? -1;
        return pb - pa;
      }
      if (filters.sort === "experience") {
        return (b.worker.yearsExperience ?? -1) - (a.worker.yearsExperience ?? -1);
      }
      return a.worker.name.localeCompare(b.worker.name);
    });

    const verifiedLabel = filters.verification === "verified" ? "verified " : "";
    count.textContent = found.length === 1
      ? `1 ${verifiedLabel}worker available`
      : `${found.length} ${verifiedLabel}workers available`;
    resetBtn.hidden = !hasActiveFilters();
    distControl.select.disabled = !refCoords;

    if (filters.selectedMapTown && !found.some(item => item.town === filters.selectedMapTown)) {
      filters.selectedMapTown = "";
    }
    renderMap(found, refCoords);

    cards.replaceChildren();
    if (!found.length) {
      const totalVerifiedInCategory = directoryWorkers(state, isAll ? null : categoryId, { includeUnverified: true })
        .filter(w => w.id !== user.id).length;
      renderEmptyState(totalVerifiedInCategory);
      return;
    }

    for (const { worker, ratingStats, town, distKm } of found) {
      const targetCat = isAll ? workerCategories(worker)[0]?.id : categoryId;
      const card = element("li", "card flow-card worker-card");

      const topRow = element("div", "worker-card-top");
      const identity = element("div", "person-row");
      const words = element("div", "worker-card-heading");
      const heading = element("h2");
      heading.append(link(worker.name, routeFor("worker", worker.id, targetCat)));
      const subMeta = [ratingStats.label, worker.verificationStatus].join(" · ");
      words.append(heading, element("p", "supporting-text worker-card-sub", subMeta));
      identity.append(avatar(worker), words);
      topRow.append(identity);

      if (worker.hourlyRatePHP != null) {
        topRow.append(element("span", "worker-card-price", formatCompactRate(worker.hourlyRatePHP)));
      }

      const detailsWrap = element("div", "worker-card-meta");
      const locParts = [town || worker.location || "Location unavailable"];
      if (distKm !== null) locParts.push(formatDistance(distKm));
      else if (filters.nearMunicipality && (worker.serviceAreaMunicipalities ?? []).includes(filters.nearMunicipality)) {
        locParts.push(`Covers ${filters.nearMunicipality}`);
      }
      detailsWrap.append(element("p", "supporting-text worker-meta-line", locParts.join(" · ")));

      const infoParts = [];
      if (worker.yearsExperience != null) {
        infoParts.push(worker.yearsExperience === 0 ? "< 1 yr exp" : `${worker.yearsExperience} yrs exp`);
      }
      const compactAvail = formatCompactAvailability(worker.availability);
      if (compactAvail) infoParts.push(compactAvail);
      if (infoParts.length) {
        detailsWrap.append(element("p", "supporting-text worker-meta-line", infoParts.join(" · ")));
      }
      if (isAll && worker.skillIds.length) {
        detailsWrap.append(element("p", "supporting-text worker-meta-skills", worker.skillIds.map(categoryLabel).join(" · ")));
      }

      let bookControl;
      if (!isVerified(worker)) {
        bookControl = element("span", "status-pill", "Unverified");
      } else if (isVerified(user)) {
        bookControl = link("Book", routeFor("book", worker.id, targetCat), "action");
      } else {
        bookControl = link("Verify to book", "#/verify", "action");
      }

      const actions = actionsRow(
        link("View profile", routeFor("worker", worker.id, targetCat), "secondary-action"),
        bookControl,
      );

      card.append(topRow, detailsWrap, actions);
      cards.append(card);
    }
  }

  function resetAllFilters() {
    filters.workerSearch = "";
    filters.municipality = "";
    filters.rating = "any";
    filters.verification = "verified";
    filters.maxPrice = "";
    filters.availabilityDay = "";
    filters.maxDistance = "";
    filters.selectedMapTown = "";
    search.value = "";
    munControl.select.value = "";
    ratingControl.select.value = "any";
    verifyControl.select.value = "verified";
    priceControl.select.value = "";
    availControl.select.value = "";
    distControl.select.value = "";
    persistFilters();
    renderList();
  }

  filterToggleBtn.addEventListener("click", () => {
    filters.filtersOpen = !filters.filtersOpen;
    persistFilters();
    syncDrawerState();
  });

  closeDrawerBtn.addEventListener("click", () => {
    filters.filtersOpen = false;
    persistFilters();
    syncDrawerState();
    filterToggleBtn.focus();
  });

  search.addEventListener("input", () => {
    filters.workerSearch = search.value;
    persistFilters();
    renderList();
  });

  nearMunControl.select.addEventListener("change", () => {
    liveCoords = null;
    liveLocationNote = "";
    filters.nearMunicipality = nearMunControl.select.value;
    if (!filters.nearMunicipality) {
      filters.maxDistance = "";
      distControl.select.value = "";
    }
    persistFilters();
    renderList();
  });

  nearBtn.addEventListener("click", () => {
    if (!("geolocation" in navigator)) {
      filters.filtersOpen = true;
      syncDrawerState();
      nearStatus.textContent = "Geolocation unavailable — choose a town under Near me.";
      nearMunControl.select.focus();
      return;
    }
    nearBtn.disabled = true;
    nearStatus.textContent = "Detecting your location…";
    navigator.geolocation.getCurrentPosition(
      pos => {
        nearBtn.disabled = false;
        liveCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const nearest = nearestMunicipality(liveCoords);
        if (nearest) {
          filters.nearMunicipality = nearest.municipality;
          nearMunControl.select.value = nearest.municipality;
          liveLocationNote = `Live GPS (nearest town: ${nearest.municipality}, ${formatDistance(nearest.distanceKm)})`;
        } else {
          liveLocationNote = "Distances from your live GPS location";
        }
        filters.sort = "nearest";
        sortControl.select.value = "nearest";
        persistFilters();
        renderList();
      },
      () => {
        nearBtn.disabled = false;
        filters.filtersOpen = true;
        syncDrawerState();
        nearStatus.textContent = "Location access denied — pick your reference town in Filters.";
        nearMunControl.select.focus();
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 },
    );
  });

  mapToggleBtn.addEventListener("click", () => {
    filters.showMap = !filters.showMap;
    persistFilters();
    renderList();
  });

  for (const [control, key] of [
    [munControl.select, "municipality"],
    [distControl.select, "maxDistance"],
    [ratingControl.select, "rating"],
    [verifyControl.select, "verification"],
    [priceControl.select, "maxPrice"],
    [availControl.select, "availabilityDay"],
    [sortControl.select, "sort"],
  ]) {
    control.addEventListener("change", () => {
      filters[key] = control.value;
      persistFilters();
      renderList();
    });
  }

  resetBtn.addEventListener("click", resetAllFilters);

  renderList();
  return page;
}

export function renderReviewCard(review, { state, user, navigate, returnHref }) {
  const card = element("li", "card flow-card review-card");
  const isAuthor = review.clientId === user.id;
  const isWorkerSubject = review.workerId === user.id && user.role === "worker";
  const alreadyReported = Boolean(review.reportedByUserIds?.includes(user.id));

  const reviewer = element("div", "person-row");
  reviewer.append(
    avatar(userById(state, review.clientId)),
    element("strong", "", userName(state, review.clientId) + " · " + review.stars + " / 5"),
  );
  const stamp = formatSchedule(review.createdAt) + (review.editedAt ? " · Edited" : "");
  card.append(reviewer, element("p", "supporting-text", stamp));

  if (review.comment) card.append(element("p", "record-text", review.comment));
  if (review.tags?.length) card.append(element("p", "supporting-text", review.tags.join(" · ")));
  if (review.photoRefs?.length) card.append(reviewPhotos(review.photoRefs));

  if (review.workerReply) {
    const replyBox = element("div", "review-reply-box");
    const replyStamp = formatSchedule(review.workerReply.repliedAt) + (review.workerReply.editedAt ? " · Edited" : "");
    replyBox.append(
      element("strong", "", `Response from ${userName(state, review.workerId)}`),
      element("p", "record-text", review.workerReply.text),
      element("p", "supporting-text", replyStamp),
    );
    card.append(replyBox);
  }

  const controls = actionsRow();
  if (isAuthor) {
    const editBtn = button("Edit", "chat-subtle-btn");
    editBtn.addEventListener("click", () => {
      const body = element("div", "access-form");
      const starsGroup = choiceGroup(body, "edit-review-stars", "Your rating", [1, 2, 3, 4, 5], {
        radio: true, selected: review.stars, id: "edit-review-stars",
      });
      const tagsGroup = choiceGroup(body, "edit-review-tags", "What went well?", reviewTags, {
        selected: review.tags ?? [], id: "edit-review-tags",
      });
      const commentInput = field(body, "edit-review-comment", "Review comment (optional)", {
        id: "edit-review-comment", multiline: true, rows: 3, value: review.comment ?? "",
      });
      openDialog({
        title: "Edit your review",
        body,
        cancelText: "Cancel",
        confirmText: "Save review",
        onConfirm: () => {
          editReview(user.id, review.id, {
            stars: Number(starsGroup.querySelector("input:checked")?.value),
            tags: Array.from(tagsGroup.querySelectorAll("input:checked"), input => input.value),
            comment: commentInput.value,
          });
          return () => navigate(returnHref, true);
        },
      });
    });

    const deleteBtn = button("Delete", "chat-subtle-btn danger-text");
    deleteBtn.addEventListener("click", () => openDialog({
      title: "Delete this review?",
      body: element("p", "supporting-text", "Your review and any review photos will be permanently removed."),
      cancelText: "Keep",
      confirmText: "Delete review",
      danger: true,
      onConfirm: async () => {
        await deleteReview(user.id, review.id);
        return () => navigate(returnHref, true);
      },
    }));
    controls.append(editBtn, deleteBtn);
  }

  if (isWorkerSubject) {
    const replyBtn = button(review.workerReply ? "Edit reply" : "Reply", "chat-subtle-btn");
    replyBtn.addEventListener("click", () => {
      const body = element("div", "access-form");
      const replyInput = field(body, "worker-reply-text", "Your public response", {
        id: "worker-reply-text",
        multiline: true,
        rows: 3,
        value: review.workerReply?.text ?? "",
        placeholder: "Thank the client or share helpful context...",
        required: true,
      });
      openDialog({
        title: review.workerReply ? "Edit your response" : "Reply to review",
        body,
        cancelText: "Cancel",
        confirmText: "Post reply",
        onConfirm: () => {
          replyToReview(user.id, review.id, { reply: replyInput.value });
          return () => navigate(returnHref, true);
        },
      });
    });
    controls.append(replyBtn);

    if (review.workerReply) {
      const removeReplyBtn = button("Remove reply", "chat-subtle-btn danger-text");
      removeReplyBtn.addEventListener("click", () => openDialog({
        title: "Remove your reply?",
        body: element("p", "supporting-text", "Your public response will be removed from this review."),
        cancelText: "Keep",
        confirmText: "Remove reply",
        danger: true,
        onConfirm: () => {
          deleteReviewReply(user.id, review.id);
          return () => navigate(returnHref, true);
        },
      }));
      controls.append(removeReplyBtn);
    }
  }

  if (!isAuthor) {
    if (alreadyReported) {
      controls.append(element("span", "supporting-text review-reported-label", "Reported"));
    } else {
      const reportBtn = button("Report", "chat-subtle-btn");
      reportBtn.addEventListener("click", () => {
        const body = element("div", "access-form");
        body.append(element("p", "supporting-text", "Flag this review if it is abusive, spam, or violates community guidelines."));
        const cat = field(body, "review-report-cat", "Reason", { id: "review-report-cat", choices: reportCategories, required: true });
        const details = field(body, "review-report-details", "Details", {
          id: "review-report-details", multiline: true, rows: 3, placeholder: "Explain why this review should be reviewed...", required: true,
        });
        openDialog({
          title: "Report abusive review",
          body,
          cancelText: "Cancel",
          confirmText: "Submit report",
          danger: true,
          onConfirm: () => {
            reportReview(user.id, review.id, { category: cat.value, details: details.value });
            return () => navigate(returnHref, true);
          },
        });
      });
      controls.append(reportBtn);
    }
  }

  if (controls.childElementCount) card.append(controls);
  return card;
}

export function renderWorkerProfile({ workerId }, { state, user, query, navigate }) {
  const self = user.id === workerId;
  const worker = directoryWorkers(state, null, { includeUnverified: true }).find(item => item.id === workerId);
  if (!worker || (user.role === "worker" && !self)) return null;
  const services = workerCategories(worker);
  const categoryId = query.get("category") ?? services[0]?.id;
  if (!services.some(category => category.id === categoryId)) return null;

  const page = pageHeading(worker.name, self ? { text: "Back to profile", href: "#/profile" }
    : { text: "Back to workers", href: "#/workers/" + categoryId });

  if (self && !isVerified(worker)) {
    const notice = verificationNotice(worker, "Your public profile is hidden from clients until an administrator approves your ID verification.");
    if (notice) page.append(notice);
  }

  const summary = element("section", "card flow-card");
  const identity = element("div", "person-row");
  const details = element("div");
  const subParts = [workerRatingLabel(state, worker.id), worker.verificationStatus];
  if (worker.hourlyRatePHP != null) subParts.push(formatRate(worker.hourlyRatePHP));
  details.append(element("h2", "", categoryLabel(categoryId)),
    element("p", "supporting-text", subParts.join(" · ")));
  identity.append(avatar(worker), details);

  const clientTown = clientDefaultMunicipality(user);
  const distKm = !self && clientTown
    ? distanceKm(coordinatesForMunicipality(clientTown), workerCoordinates(worker))
    : null;

  const skills = worker.skillIds.map(categoryLabel);
  const detailRows = [
    ["Skills & services", skills.join(", ")],
    ["Base location", worker.location || "Location unavailable"],
  ];
  if (distKm !== null) {
    detailRows.push([`Distance from ${clientTown}`, formatDistance(distKm)]);
  }
  if (worker.serviceAreaMunicipalities?.length) {
    detailRows.push(["Service area", worker.serviceAreaMunicipalities.join(", ")]);
  }
  if (worker.hourlyRatePHP != null) {
    detailRows.push(["Hourly rate", formatRate(worker.hourlyRatePHP)]);
  }
  if (worker.yearsExperience != null) {
    detailRows.push(["Experience", formatExperience(worker.yearsExperience)]);
  }
  detailRows.push(["Availability", formatAvailability(worker.availability)]);
  if (worker.certifications?.length) {
    detailRows.push(["Certifications", worker.certifications.join(" · ")]);
  }

  summary.append(
    identity,
    element("p", "", worker.about || "No profile description yet."),
    detailList(detailRows),
  );

  if (worker.portfolio?.length) {
    summary.append(element("h3", "", "Portfolio"), portfolioGallery(worker.portfolio));
  }

  summary.append(renderAvailabilityCalendar(state, worker));

  if (!self) {
    if (!isVerified(worker)) {
      const gate = element("div", "inline-gate");
      gate.append(
        element("p", "supporting-text", `${worker.name}'s ID verification is currently ${worker.verificationStatus}. Booking and messaging will unlock once an administrator approves their ID.`),
        link("Post a task instead", "#/post?category=" + encodeURIComponent(categoryId), "secondary-action"),
      );
      summary.append(gate);
    } else if (!isVerified(user)) {
      const gate = element("div", "inline-gate");
      gate.append(
        element("p", "supporting-text", "Verify your ID to book or message " + worker.name + "."),
        link("Verify my ID", "#/verify", "action"),
      );
      summary.append(gate);
    } else {
      const message = button("Message", "secondary-action");
      const error = errorLine();
      message.addEventListener("click", () => {
        try {
          const id = openWorkerConversation(user.id, workerId, categoryId);
          navigate("#/chat/" + id);
        } catch (issue) {
          error.textContent = issue.message;
        }
      });
      summary.append(actionsRow(link("Book", routeFor("book", workerId, categoryId), "action"), message), error);
    }
  }

  const reviews = reviewsForWorker(state, workerId);
  const reviewSection = element("section", "dashboard-section");
  reviewSection.append(element("h2", "", "Reviews (" + reviews.length + ")"));
  const list = element("ul", "records");
  const returnHref = routeFor("worker", workerId, categoryId);
  for (const review of reviews) {
    list.append(renderReviewCard(review, { state, user, navigate, returnHref }));
  }
  if (!reviews.length) list.append(element("li", "card empty-state supporting-text", "No reviews yet."));
  reviewSection.append(list);
  page.append(summary, reviewSection);
  return page;
}
