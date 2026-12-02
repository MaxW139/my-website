/* Alpenglow — interactions. Content comes from assets/js/content.js (generated
   from data/content.json by the GitHub editor) and is rendered by render.js. */
(() => {
  "use strict";

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const esc = (value) =>
    String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));
  const safeSrc = (value) => {
    const src = String(value == null ? "" : value).trim();
    return /^(https?:\/\/|\/|assets\/)/i.test(src) ? src : "";
  };
  const formatNumber = (value) => {
    const number = Number(value);
    return Number.isFinite(number) ? number.toLocaleString("en-US") : "0";
  };
  const ratingNumber = (value) => {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
  };

  const STORAGE_KEY = "alpenglow-list-v1";

  let content = null;
  let places = [];
  let byId = new Map();
  let visiblePlaces = [];
  let categoryLabels = {};
  let seasons = new Map();
  let ui = {};

  const state = { filter: "all", query: "", sort: "curated", limit: 9, season: "spring" };

  const grid = $("#place-grid");
  const resultsLine = $("#results-line");
  const showMore = $("#show-more");
  const searchInput = $("#place-search");
  const sortSelect = $("#place-sort");
  const savedCount = $("#saved-count");
  const openTripBtn = $("#open-trip");

  const nav = $("#nav");
  const menu = $("#mobile-menu");
  const menuToggle = $("#menu-toggle");
  const menuClose = $("#menu-close");

  const editOverlay = $("#editor-overlay");
  const editFrame = $("#editor-frame");
  let editFocus = null;
  let editTimer;
  let editorContentVersion = 0;

  const drawer = $("#trip-drawer");
  const drawerOverlay = $("#drawer-overlay");
  const drawerClose = $("#drawer-close");
  const tripList = $("#trip-list");
  const tripEmpty = $("#trip-empty");
  const drawerFoot = $(".drawer__foot");
  const copyListBtn = $("#copy-list");
  const clearListBtn = $("#clear-list");
  const emptyExplore = $("#empty-explore");

  const modal = $("#place-modal");
  const modalImg = $("#modal-img");
  const modalCategory = $("#modal-category");
  const modalLocation = $("#modal-location");
  const modalTitle = $("#modal-title");
  const modalRating = $("#modal-rating");
  const modalDesc = $("#modal-desc");
  const modalFacts = $("#modal-facts");
  const modalTags = $("#modal-tags");
  const modalReview = $("#modal-review");
  const modalSave = $("#modal-save");

  const seasonTabsContainer = $("#season-tabs");
  const seasonPanel = $("#season-panel");
  const seasonChip = $("#season-chip");
  const seasonTitle = $("#season-title");
  const seasonCopy = $("#season-copy");
  const seasonFacts = $("#season-facts");
  const seasonTip = $("#season-tip span");

  const newsletterForm = $("#newsletter-form");
  const emailInput = $("#email");
  const formSuccess = $("#form-success");

  const toast = $("#toast");
  let toastTimer;
  let searchTimer;
  let lastFocused = null;
  let lastDrawerFocus = null;
  let modalPlaceId = null;
  let saved = new Set();

  /* -------------------------------------------------------------- content */

  function hydrate() {
    content = window.ALPENGLOW_CONTENT || {};
    places = Array.isArray(content.explore && content.explore.places) ? content.explore.places : [];
    byId = new Map(places.map((place) => [place.id, place]));
    visiblePlaces = places.filter((place) => !place.hidden);
    categoryLabels = (content.explore && content.explore.categoryLabels) || {};
    seasons = new Map(
      ((content.seasons && content.seasons.items) || []).map((season) => [season.key, season])
    );
    ui = content.ui || {};
  }

  function t(key, vars = {}) {
    let text = ui[key] == null ? "" : String(ui[key]);
    Object.keys(vars).forEach((name) => {
      text = text.replace(new RegExp(`\\{${name}\\}`, "g"), vars[name]);
    });
    return text;
  }

  function categoryLabel(key) {
    return categoryLabels[key] || key || "";
  }

  function countLabel(count, singular, plural = `${singular}s`) {
    return `${count} ${count === 1 ? singular : plural}`;
  }

  /* ---------------------------------------------------------------- storage */

  function loadSaved() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return new Set(Array.isArray(stored) ? stored.filter((id) => byId.has(id)) : []);
    } catch {
      return new Set();
    }
  }

  function persistSaved() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...saved]));
    } catch {
      /* Storage can be unavailable in private mode — the list still works for this visit. */
    }
  }

  /* ------------------------------------------------------------------ toast */

  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  /* ------------------------------------------------------------- edit overlay */

  function setBackgroundInert(inert) {
    if (!editOverlay) return;
    [...document.body.children].forEach((element) => {
      if (element === editOverlay) return;
      if (["SCRIPT", "STYLE", "LINK"].includes(element.tagName)) return;
      element.inert = inert;
    });
  }

  function openEditor(trigger) {
    if (!editOverlay || !editFrame) return;
    closeMenu(false);
    editFocus = trigger || document.activeElement;
    if (editFrame.getAttribute("src") === "about:blank") {
      editFrame.src = "admin.html?embed=1";
    }
    clearTimeout(editTimer);
    editOverlay.hidden = false;
    editOverlay.setAttribute("aria-hidden", "false");
    setBackgroundInert(true);
    requestAnimationFrame(() => editOverlay.classList.add("is-open"));
    updateScrollLock();
    setTimeout(() => editFrame.focus(), 120);
  }

  function closeEditor() {
    if (!editOverlay || editOverlay.hidden) return;
    editOverlay.classList.remove("is-open");
    clearTimeout(editTimer);
    editTimer = setTimeout(() => {
      if (editOverlay.classList.contains("is-open")) return;
      editOverlay.hidden = true;
      editOverlay.setAttribute("aria-hidden", "true");
      setBackgroundInert(false);
      updateScrollLock();
      const candidates = [editFocus, $(".nav__edit"), menuToggle];
      for (const element of candidates) {
        if (
          !element ||
          !element.isConnected ||
          typeof element.focus !== "function" ||
          !element.getClientRects().length
        ) {
          continue;
        }
        element.focus();
        if (document.activeElement === element) break;
      }
    }, 240);
  }

  function applyEditorContent(nextContent) {
    if (!nextContent || !window.AlpenglowRender) return;
    editorContentVersion = Number(nextContent.version) || 0;
    window.AlpenglowRender.apply(nextContent);
    document.dispatchEvent(new CustomEvent("alpenglow:content", { detail: nextContent }));
  }

  window.addEventListener("message", (event) => {
    if (event.origin !== window.location.origin || !event.data) return;
    if (event.data.type === "alpenglow:close-editor") closeEditor();
    if (event.data.type === "alpenglow:editor-saved") applyEditorContent(event.data.content);
  });

  /* ---------------------------------------------------------------- helpers */

  function updateScrollLock() {
    const locked =
      document.body.classList.contains("menu-open") ||
      drawer.classList.contains("open") ||
      modal.open ||
      Boolean(editOverlay && !editOverlay.hidden);
    document.body.style.overflow = locked ? "hidden" : "";
  }

  function filterButtons() {
    return $$(".filter");
  }

  function seasonTabs() {
    return $$(".season-tab", seasonTabsContainer || document);
  }

  function syncFilterUI() {
    filterButtons().forEach((button) =>
      button.classList.toggle("is-active", button.dataset.filter === state.filter)
    );
  }

  function updateCounts() {
    const counts = { all: visiblePlaces.length };
    Object.keys(categoryLabels).forEach((key) => {
      counts[key] = visiblePlaces.filter((place) => place.category === key).length;
    });
    $$("[data-count]").forEach((element) => {
      const key = element.dataset.count;
      element.textContent = counts[key] ?? 0;
    });
  }

  function updateMenuLabels() {
    if (!menuToggle) return;
    const isOpen = menu && menu.classList.contains("open");
    menuToggle.setAttribute(
      "aria-label",
      (isOpen ? t("menuCloseLabel") : t("menuOpenLabel")) || "Menu"
    );
  }

  /* ----------------------------------------------------------- place cards */

  function cardTemplate(place, index) {
    const isSaved = saved.has(place.id);
    const reviews = formatNumber(place.reviews);
    return `
      <article class="place-card" data-id="${esc(place.id)}" style="animation-delay:${Math.min(index * 45, 270)}ms">
        <div class="place-card__media">
          <img src="${esc(safeSrc(place.image))}" alt="${esc(place.alt)}" loading="lazy" decoding="async" width="1400" height="1050">
          <span class="place-card__chip">${esc(categoryLabel(place.category))}</span>
          <button class="heart-btn${isSaved ? " is-saved" : ""}" type="button" data-save="${esc(place.id)}"
            aria-pressed="${isSaved}" aria-label="${esc(
              isSaved
                ? t("removeAria", { name: place.name })
                : t("saveAria", { name: place.name })
            )}">
            <svg class="icon" aria-hidden="true"><use href="#i-heart"/></svg>
          </button>
        </div>
        <div class="place-card__body">
          <p class="place-card__loc">
            <svg class="icon" aria-hidden="true"><use href="#i-pin"/></svg>
            ${esc(place.location)}
          </p>
          <button class="place-card__title" type="button" data-open="${esc(place.id)}">${esc(place.name)}</button>
          <p class="place-card__blurb">${esc(place.blurb)}</p>
          <div class="place-card__foot">
            <span class="rating">
              <svg class="icon" aria-hidden="true"><use href="#i-star"/></svg>
              ${ratingNumber(place.rating).toFixed(1)} <span>(${reviews})</span>
            </span>
            <span class="price">${esc(place.price)}</span>
          </div>
        </div>
      </article>`;
  }

  function filteredPlaces() {
    let list = visiblePlaces.filter(
      (place) => state.filter === "all" || place.category === state.filter
    );
    const query = state.query.trim().toLowerCase();
    if (query) {
      list = list.filter((place) =>
        [place.name, place.location, categoryLabel(place.category), ...(place.tags || [])]
          .join(" ")
          .toLowerCase()
          .includes(query)
      );
    }
    if (state.sort === "rating") {
      list = [...list].sort(
        (a, b) => ratingNumber(b.rating) - ratingNumber(a.rating) || a.name.localeCompare(b.name)
      );
    } else if (state.sort === "name") {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }

  function renderPlaces() {
    if (!grid) return;
    const filtered = filteredPlaces();
    const shown = filtered.slice(0, state.limit);

    if (!shown.length) {
      grid.innerHTML = `
        <div class="empty-state">
          <svg class="icon" aria-hidden="true"><use href="#i-search"/></svg>
          <h3>${esc(t("emptyTitle"))}</h3>
          <p>${esc(t("emptyCopy"))}</p>
          <button class="btn btn--outline" type="button" data-reset-filters>${esc(
            t("emptyCta")
          )}</button>
        </div>`;
      if (resultsLine) resultsLine.textContent = t("resultsNone");
    } else {
      grid.innerHTML = shown.map(cardTemplate).join("");
      if (resultsLine) {
        resultsLine.textContent =
          shown.length < filtered.length
            ? t("resultsShowing", { shown: shown.length, total: filtered.length })
            : t("resultsAll", { count: filtered.length });
      }
    }

    if (showMore) {
      showMore.hidden = shown.length >= filtered.length || filtered.length === 0;
      if (!showMore.hidden) {
        showMore.innerHTML = `${esc(
          t("showMore", { count: filtered.length })
        )} <svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg>`;
      }
    }
    syncSavedUI();
  }

  function setFilter(filter) {
    if (
      filter !== "all" &&
      (!categoryLabels[filter] || !visiblePlaces.some((place) => place.category === filter))
    ) {
      return;
    }
    state.filter = filter;
    state.limit = 9;
    syncFilterUI();
    renderPlaces();
  }

  function resetFilters() {
    state.filter = "all";
    state.query = "";
    state.sort = "curated";
    state.limit = 9;
    if (searchInput) searchInput.value = "";
    if (sortSelect) sortSelect.value = "curated";
    syncFilterUI();
    renderPlaces();
  }

  function jumpToFilter(filter) {
    setFilter(filter);
    const section = $("#explore");
    if (section) section.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ------------------------------------------------------------- save list */

  function toggleSave(id) {
    const place = byId.get(id);
    if (!place) return;
    if (saved.has(id)) {
      saved.delete(id);
      showToast(t("removedToast", { name: place.name }));
    } else {
      saved.add(id);
      showToast(t("savedToast", { name: place.name }));
    }
    persistSaved();
    syncSavedUI();
    renderTrip();
  }

  function syncSavedUI() {
    if (savedCount) savedCount.textContent = saved.size;
    if (openTripBtn) {
      openTripBtn.setAttribute(
        "aria-label",
        t("openListAria", { count: saved.size }) || `My list, ${saved.size} saved`
      );
    }
    $$("[data-save]").forEach((button) => {
      const id = button.dataset.save;
      const place = byId.get(id);
      const isSaved = saved.has(id);
      button.classList.toggle("is-saved", isSaved);
      button.setAttribute("aria-pressed", String(isSaved));
      button.setAttribute(
        "aria-label",
        isSaved
          ? t("removeAria", { name: place ? place.name : "place" })
          : t("saveAria", { name: place ? place.name : "place" })
      );
    });
    updateModalSave();
  }

  function renderTrip() {
    if (!tripList) return;
    const items = [...saved].map((id) => byId.get(id)).filter(Boolean);
    tripList.innerHTML = items
      .map(
        (place) => `
        <div class="trip-item">
          <img src="${esc(safeSrc(place.image))}" alt="" loading="lazy" width="64" height="64">
          <div>
            <h4><button type="button" data-trip-open="${esc(place.id)}">${esc(place.name)}</button></h4>
            <p>${esc(categoryLabel(place.category))} · ${esc(place.location)}</p>
          </div>
          <button type="button" data-remove="${esc(place.id)}" aria-label="${esc(
            t("tripRemoveAria", { name: place.name })
          )}">
            <svg class="icon" aria-hidden="true"><use href="#i-trash"/></svg>
          </button>
        </div>`
      )
      .join("");
    tripList.hidden = items.length === 0;
    if (tripEmpty) tripEmpty.hidden = items.length > 0;
    if (drawerFoot) drawerFoot.hidden = items.length === 0;
    if (savedCount) savedCount.textContent = saved.size;
  }

  /* ----------------------------------------------------------- trip drawer */

  function openTrip() {
    lastDrawerFocus = document.activeElement;
    renderTrip();
    if (drawerOverlay) {
      drawerOverlay.hidden = false;
      requestAnimationFrame(() => drawerOverlay.classList.add("open"));
    }
    drawer.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    drawer.inert = false;
    updateScrollLock();
    setTimeout(() => drawerClose.focus(), 60);
  }

  function closeTrip(restoreFocus = true) {
    if (!drawer.classList.contains("open")) return;
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
    drawer.inert = true;
    if (drawerOverlay) {
      drawerOverlay.classList.remove("open");
      setTimeout(() => {
        if (!drawer.classList.contains("open")) drawerOverlay.hidden = true;
      }, 420);
    }
    updateScrollLock();
    if (restoreFocus && lastDrawerFocus) lastDrawerFocus.focus();
  }

  /* ---------------------------------------------------------------- modal */

  function updateModalSave() {
    if (!modalPlaceId || !modalSave) return;
    const isSaved = saved.has(modalPlaceId);
    modalSave.classList.toggle("is-saved", isSaved);
    modalSave.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-heart"/></svg> ${esc(
      isSaved ? t("modalSaved") : t("modalSave")
    )}`;
  }

  function openPlace(id) {
    const place = byId.get(id);
    if (!place) return;
    modalPlaceId = id;
    lastFocused = document.activeElement;

    modalImg.src = safeSrc(place.image);
    modalImg.alt = place.alt || "";
    modalCategory.textContent = categoryLabel(place.category);
    modalLocation.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-pin"/></svg> ${esc(
      place.location
    )}`;
    modalTitle.textContent = place.name;
    modalRating.innerHTML = `
      <span class="rating"><svg class="icon" aria-hidden="true"><use href="#i-star"/></svg> ${ratingNumber(
        place.rating
      ).toFixed(1)}</span>
      <span>·</span>
      <span>${esc(t("modalReviews", { count: formatNumber(place.reviews) }))}</span>`;
    modalDesc.textContent = place.desc;
    modalFacts.innerHTML = [
      [t("modalBestTime"), place.best],
      [t("modalGettingThere"), place.getting],
      [t("modalBudget"), place.budget]
    ]
      .map(([label, value]) => `<div><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`)
      .join("");
    modalTags.innerHTML = (place.tags || []).map((tag) => `<span>${esc(tag)}</span>`).join("");

    if (place.review) {
      modalReview.hidden = false;
      modalReview.innerHTML = `
        <p class="eyebrow">${esc(t("reviewLabel"))} <span class="num">${esc(
          place.review.score
        )}/10</span></p>
        <blockquote>“${esc(place.review.quote)}”</blockquote>
        <p>${esc(place.review.text)}</p>`;
    } else {
      modalReview.hidden = true;
      modalReview.innerHTML = "";
    }

    updateModalSave();
    if (typeof modal.showModal === "function") {
      if (!modal.open) modal.showModal();
    } else {
      modal.setAttribute("open", "");
    }
    updateScrollLock();
  }

  function closeModal() {
    if (typeof modal.close === "function" && modal.open) modal.close();
    else modal.removeAttribute("open");
  }

  /* --------------------------------------------------------------- seasons */

  function selectSeason(key, focusTab = false) {
    const season = seasons.get(key) || seasons.values().next().value;
    if (!season) return;
    state.season = season.key;
    const tabs = seasonTabs();
    tabs.forEach((tab) => {
      const active = tab.dataset.season === season.key;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      tab.classList.toggle("is-active", active);
      if (active && focusTab) tab.focus();
    });
    if (seasonPanel) seasonPanel.setAttribute("aria-labelledby", `tab-${season.key}`);
    if (seasonChip) seasonChip.textContent = season.chip;
    if (seasonTitle) seasonTitle.textContent = season.title;
    if (seasonCopy) seasonCopy.textContent = season.copy;
    if (seasonFacts) {
      seasonFacts.innerHTML = (season.facts || [])
        .map((fact) => `<div><strong>${esc(fact.value)}</strong><span>${esc(fact.label)}</span></div>`)
        .join("");
    }
    if (seasonTip) seasonTip.textContent = season.tip;
    $$("[data-season-img]").forEach((image) =>
      image.classList.toggle("is-active", image.dataset.seasonImg === season.key)
    );
  }

  /* ----------------------------------------------------------- newsletter */

  function submitNewsletter(event) {
    event.preventDefault();
    const value = emailInput.value.trim();
    const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    if (!valid) {
      newsletterForm.classList.add("is-error");
      emailInput.setAttribute("aria-invalid", "true");
      emailInput.focus();
      showToast(t("newsletterErrorToast"));
      return;
    }
    newsletterForm.classList.remove("is-error");
    emailInput.removeAttribute("aria-invalid");
    formSuccess.hidden = false;
    emailInput.value = "";
    const submit = $('button[type="submit"]', newsletterForm);
    if (submit) submit.disabled = true;
    showToast(t("newsletterSuccessToast"));
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      area.remove();
      return ok;
    }
  }

  /* ---------------------------------------------------------------- events */

  document.addEventListener("click", (event) => {
    const editTrigger = event.target.closest("[data-open-editor]");
    if (editTrigger) {
      event.preventDefault();
      openEditor(editTrigger);
      return;
    }
    const filterButton = event.target.closest("[data-filter]");
    if (filterButton) {
      setFilter(filterButton.dataset.filter);
      return;
    }
    const jump = event.target.closest("[data-filter-jump]");
    if (jump) {
      event.preventDefault();
      closeMenu(false);
      jumpToFilter(jump.dataset.filterJump);
      return;
    }
    const reset = event.target.closest("[data-reset-filters]");
    if (reset) {
      resetFilters();
      return;
    }
    const tripButton = event.target.closest("[data-open-trip]");
    if (tripButton) {
      event.preventDefault();
      closeMenu(false);
      setTimeout(openTrip, 120);
      return;
    }
    const placeButton = event.target.closest("[data-place]");
    if (placeButton) openPlace(placeButton.dataset.place);
  });

  grid.addEventListener("click", (event) => {
    const saveButton = event.target.closest("[data-save]");
    if (saveButton) {
      event.preventDefault();
      toggleSave(saveButton.dataset.save);
      return;
    }
    const openButton = event.target.closest("[data-open]");
    if (openButton) {
      openPlace(openButton.dataset.open);
      return;
    }
    const media = event.target.closest(".place-card__media");
    if (media) {
      const card = media.closest(".place-card");
      if (card) openPlace(card.dataset.id);
    }
  });

  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.query = searchInput.value;
      state.limit = 9;
      renderPlaces();
    }, 160);
  });

  sortSelect.addEventListener("change", () => {
    state.sort = sortSelect.value;
    state.limit = 9;
    renderPlaces();
  });

  showMore.addEventListener("click", () => {
    state.limit = 999;
    renderPlaces();
  });

  openTripBtn.addEventListener("click", openTrip);
  drawerClose.addEventListener("click", () => closeTrip());
  drawerOverlay.addEventListener("click", () => closeTrip());

  tripList.addEventListener("click", (event) => {
    const remove = event.target.closest("[data-remove]");
    if (remove) {
      saved.delete(remove.dataset.remove);
      persistSaved();
      syncSavedUI();
      renderTrip();
      showToast(t("removedShortToast"));
      return;
    }
    const open = event.target.closest("[data-trip-open]");
    if (open) {
      closeTrip(false);
      setTimeout(() => openPlace(open.dataset.tripOpen), 220);
    }
  });

  copyListBtn.addEventListener("click", async () => {
    if (!saved.size) {
      showToast(t("copyEmptyToast"));
      return;
    }
    const items = [...saved].map((id) => byId.get(id)).filter(Boolean);
    const text = [
      t("copyListTitle") || "My Swiss list — Alpenglow",
      "",
      ...items.map(
        (place, index) =>
          `${index + 1}. ${place.name} — ${place.location} (${categoryLabel(place.category)})`
      )
    ].join("\n");
    const copied = await copyText(text);
    showToast(copied ? t("copiedToast") : t("copyFailedToast"));
  });

  clearListBtn.addEventListener("click", () => {
    if (!saved.size) return;
    if (!window.confirm(t("clearConfirm"))) return;
    saved.clear();
    persistSaved();
    syncSavedUI();
    renderTrip();
    showToast(t("clearedToast"));
  });

  emptyExplore.addEventListener("click", () => {
    closeTrip(false);
    const section = $("#explore");
    if (section) section.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  drawer.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || !drawer.classList.contains("open")) return;
    const focusable = $$("button, a[href], input, select, textarea", drawer).filter(
      (element) => !element.disabled && element.offsetParent !== null
    );
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  modal.addEventListener("click", (event) => {
    if (event.target === modal || event.target.closest("[data-close]")) closeModal();
  });

  modalSave.addEventListener("click", () => {
    if (modalPlaceId) toggleSave(modalPlaceId);
  });

  modal.addEventListener("close", () => {
    modalPlaceId = null;
    updateScrollLock();
    if (lastFocused) lastFocused.focus();
  });

  seasonTabsContainer.addEventListener("click", (event) => {
    const tab = event.target.closest(".season-tab");
    if (tab) selectSeason(tab.dataset.season);
  });

  seasonTabsContainer.addEventListener("keydown", (event) => {
    const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) return;
    const tabs = seasonTabs();
    const index = tabs.indexOf(event.target.closest(".season-tab"));
    if (index < 0) return;
    event.preventDefault();
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % tabs.length;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = tabs.length - 1;
    selectSeason(tabs[next].dataset.season, true);
  });

  newsletterForm.addEventListener("submit", submitNewsletter);
  emailInput.addEventListener("input", () => {
    newsletterForm.classList.remove("is-error");
    emailInput.removeAttribute("aria-invalid");
  });

  function openMenu() {
    menu.classList.add("open");
    menu.setAttribute("aria-hidden", "false");
    menuToggle.setAttribute("aria-expanded", "true");
    document.body.classList.add("menu-open");
    updateScrollLock();
    updateMenuLabels();
    setTimeout(() => menuClose.focus(), 80);
  }

  function closeMenu(restoreFocus = true) {
    if (!menu.classList.contains("open")) return;
    menu.classList.remove("open");
    menu.setAttribute("aria-hidden", "true");
    menuToggle.setAttribute("aria-expanded", "false");
    document.body.classList.remove("menu-open");
    updateScrollLock();
    updateMenuLabels();
    if (restoreFocus) menuToggle.focus();
  }

  menuToggle.addEventListener("click", () => {
    if (menu.classList.contains("open")) closeMenu();
    else openMenu();
  });
  menuClose.addEventListener("click", () => closeMenu());
  menu.addEventListener("click", (event) => {
    if (event.target.closest(".mobile-menu__nav a, .brand")) closeMenu(false);
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 1120) closeMenu(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (editOverlay && !editOverlay.hidden) {
      closeEditor();
      return;
    }
    if (menu.classList.contains("open")) {
      closeMenu();
      return;
    }
    if (drawer.classList.contains("open") && !modal.open) closeTrip();
  });

  function onScroll() {
    if (nav) nav.classList.toggle("scrolled", window.scrollY > 40);
  }
  window.addEventListener("scroll", onScroll, { passive: true });

  /* ----------------------------------------------------------- reveal anim */

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let revealObserver = null;

  function setupReveals() {
    const elements = $$(".reveal:not(.is-visible)");
    if ("IntersectionObserver" in window && !reducedMotion) {
      if (!revealObserver) {
        revealObserver = new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (!entry.isIntersecting) return;
              entry.target.classList.add("is-visible");
              revealObserver.unobserve(entry.target);
            });
          },
          { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
        );
      }
      elements.forEach((element) => revealObserver.observe(element));
    } else {
      elements.forEach((element) => element.classList.add("is-visible"));
    }
  }

  /* -------------------------------------------------------------- refresh */

  function refresh() {
    hydrate();
    if (
      state.filter !== "all" &&
      (!categoryLabels[state.filter] ||
        !visiblePlaces.some((place) => place.category === state.filter))
    ) {
      state.filter = "all";
    }
    if (!seasons.has(state.season)) {
      state.season = seasons.keys().next().value || "spring";
    }
    saved = new Set([...saved].filter((id) => byId.has(id)));
    updateCounts();
    syncFilterUI();
    renderPlaces();
    renderTrip();
    syncSavedUI();
    selectSeason(state.season);
    setupReveals();
    updateMenuLabels();
  }

  document.addEventListener("alpenglow:content", refresh);

  /* GitHub Pages can cache the generated content.js for a few minutes.
     Ask for the source JSON once and render it if it is newer. */
  function refreshPublishedContent() {
    if (new URLSearchParams(window.location.search).get("preview") === "1") return;
    fetch("data/content.json?ts=" + Date.now(), { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!data || !window.AlpenglowRender) return;
        if (editOverlay && !editOverlay.hidden) return;
        const currentVersion = Number(
          (window.ALPENGLOW_CONTENT && window.ALPENGLOW_CONTENT.version) || 0
        );
        const nextVersion = Number(data.version) || 0;
        if (nextVersion <= currentVersion) return;
        if (editorContentVersion && nextVersion <= editorContentVersion) return;
        window.AlpenglowRender.apply(data);
        document.dispatchEvent(new CustomEvent("alpenglow:content", { detail: data }));
      })
      .catch(() => {
        /* The generated content.js is still a perfectly good fallback. */
      });
  }

  /* -------------------------------------------------------------- start up */

  hydrate();
  saved = loadSaved();
  drawer.inert = true;
  refresh();
  onScroll();
  refreshPublishedContent();
})();
