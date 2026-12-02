/* Alpenglow — renders the shared content model into the public page.
   The GitHub-backed editor regenerates content.js after every save, so this
   file also doubles as the no-build static fallback for file:// previews. */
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
  const pad = (number) => String(number).padStart(2, "0");
  const get = (object, path) =>
    String(path).split(".").reduce((value, key) => (value == null ? undefined : value[key]), object);

  /* Editor HTML is deliberately limited to the handful of inline tags the
     design uses. This keeps a compromised editor account from turning the
     public page into a script delivery vehicle. */
  const safeHtml = (value) =>
    String(value == null ? "" : value).replace(
      /<(\/?)(br|em|strong|span|small|i|b)\b[^>]*>/gi,
      "<$1$2>"
    ).replace(/<(?!\/?(?:br|em|strong|span|small|i|b)\b)[^>]*>/gi, "");

  const safeHref = (value) => {
    const href = String(value == null ? "" : value).trim();
    return /^(https?:\/\/|mailto:|#|\/)/i.test(href) ? href : "#";
  };

  const safeSrc = (value) => {
    const src = String(value == null ? "" : value).trim();
    return /^(https?:\/\/|\/|assets\/)/i.test(src) ? src : "";
  };

  let content = window.ALPENGLOW_CONTENT || null;

  const ui = (key, vars = {}) => {
    let text = content && content.ui ? content.ui[key] : "";
    if (text == null) text = "";
    Object.keys(vars).forEach((name) => {
      text = text.replace(new RegExp(`\\{${name}\\}`, "g"), vars[name]);
    });
    return text;
  };

  const findPlace = (id) =>
    (content && content.explore && Array.isArray(content.explore.places)
      ? content.explore.places.find((place) => place.id === id)
      : null) || null;

  const image = (src, alt, extra = "") =>
    `<img src="${esc(safeSrc(src))}" alt="${esc(alt)}" loading="lazy" width="1400" height="1050"${extra ? ` ${extra}` : ""}>`;

  const stars = (value) => {
    const rating = Number(value) || 0;
    const full = Math.floor(rating);
    const half = rating - full >= 0.5;
    const label = ui("starsAria", { stars: rating }) || `${rating} out of 5 stars`;
    return `<span class="stars" aria-label="${esc(label)}">${"★".repeat(full)}${
      half ? '<span class="star-half">★</span>' : ""
    }</span>`;
  };

  /* ------------------------------------------------------------- chrome */

  function buildNav() {
    const links = get(content, "site.nav.links") || [];
    const nav = $("#nav-links");
    if (nav) {
      nav.innerHTML = links
        .map((link) => `<a href="${esc(safeHref(link.href))}">${esc(link.label)}</a>`)
        .join("");
    }
    const mobile = $("#mobile-nav");
    if (mobile) {
      const mobileLinks = get(content, "site.nav.mobileNav") || links;
      mobile.innerHTML = mobileLinks
        .map(
          (link, index) =>
            `<a href="${esc(safeHref(link.href))}"><span>${pad(index + 1)}</span>${esc(link.label)}</a>`
        )
        .join("");
    }
  }

  function buildHero() {
    const hero = get(content, "site.hero") || {};
    const actions = $("#hero-actions");
    if (actions) {
      actions.innerHTML = (hero.actions || [])
        .map((action) => {
          const style = ["primary", "ghost-light", "outline", "ghost"].includes(action.style)
            ? action.style
            : "primary";
          const arrow =
            style === "primary"
              ? ' <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg>'
              : "";
          return `<a class="btn btn--${style}" href="${esc(safeHref(action.href))}">${esc(action.label)}${arrow}</a>`;
        })
        .join("");
    }
    const stats = $("#hero-stats");
    if (stats) {
      stats.innerHTML = (hero.stats || [])
        .map((stat) => `<div><strong>${esc(stat.value)}</strong><span>${esc(stat.label)}</span></div>`)
        .join("");
    }
  }

  function buildMarquee() {
    const track = $("#marquee-track");
    if (!track) return;
    const items = get(content, "site.marquee") || [];
    const group = items
      .map((item) => `<span>${esc(item)}</span><span class="sep">✳</span>`)
      .join("");
    track.innerHTML = `<div class="marquee__group">${group}</div><div class="marquee__group">${group}</div>`;
  }

  /* --------------------------------------------------------- categories */

  function buildCategories() {
    const bento = $("#category-bento");
    if (!bento) return;
    const items = get(content, "categories.items") || [];
    bento.innerHTML = items
      .map((item, index) => {
        const classes = ["cat"];
        if (item.feature) classes.push("cat--restaurants");
        if (item.wide) classes.push("cat--wide");
        classes.push("reveal");
        const description = item.description
          ? `<p>${esc(item.description)}</p>`
          : "";
        const href = safeHref(item.href || "#explore");
        const jump = item.href ? "" : ` data-filter-jump="${esc(item.filter)}"`;
        return `
          <a class="${classes.join(" ")}" href="${esc(href)}"${jump}>
            ${image(item.image, item.alt)}
            <span class="cat__num">${pad(index + 1)}</span>
            <div class="cat__body">
              <h3>${esc(item.name)}</h3>
              ${description}
              <span class="cat__meta">${esc(item.meta)}</span>
            </div>
            <span class="cat__arrow"><svg class="icon" aria-hidden="true"><use href="#i-arrow-up"/></svg></span>
          </a>`;
      })
      .join("");
  }

  /* ------------------------------------------------------------ explore */

  function buildFilters() {
    const filters = $("#filters");
    if (!filters) return;
    const labels = get(content, "explore.categoryLabels") || {};
    const places = (get(content, "explore.places") || []).filter((place) => !place.hidden);
    const keys = Object.keys(labels);
    filters.setAttribute("aria-label", ui("filterGroupLabel") || "Filter places by category");
    filters.innerHTML = [
      `<button class="filter is-active" data-filter="all">${esc(
        ui("allLabel") || "All"
      )} <span data-count="all">${places.length}</span></button>`,
      ...keys
        .filter((key) => places.some((place) => place.category === key))
        .map((key) => {
          const count = places.filter((place) => place.category === key).length;
          return `<button class="filter" data-filter="${esc(key)}">${esc(
            labels[key]
          )} <span data-count="${esc(key)}">${count}</span></button>`;
        })
    ].join("");
  }

  /* --------------------------------------------------------- restaurants */

  const hasText = (value) => String(value == null ? "" : value).trim().length > 0;

  function featureHasContent(feature) {
    if (!feature || typeof feature !== "object") return false;
    return ["placeId", "score", "tag", "titleHtml", "meta", "quote", "image"].some((key) =>
      hasText(feature[key])
    );
  }

  function featureMarkup(feature) {
    const place = findPlace(feature.placeId);
    const title = feature.titleHtml || (place ? place.name : "");
    const image = feature.image || (place ? place.image : "");
    const imageAlt = feature.imageAlt || (place ? place.alt : "");
    const score = String(feature.score == null ? "" : feature.score).trim();
    const tag = hasText(feature.tag)
      ? `<span class="tag tag--red">${esc(feature.tag)}</span>`
      : "";
    const meta = hasText(feature.meta)
      ? `<p class="review-feature__meta">${esc(feature.meta)}</p>`
      : "";
    const quote = hasText(feature.quote)
      ? `<blockquote>“${esc(feature.quote)}”</blockquote>`
      : "";
    const cta = place
      ? `<button class="link-arrow link-arrow--light" data-feature-place data-place="${esc(
          place.id
        )}">${esc(feature.ctaLabel || "Read the review")} <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></button>`
      : "";
    return `
      <article class="review-feature reveal${image ? "" : " review-feature--no-image"}" id="review-feature">
        ${
          image
            ? `<img src="${esc(safeSrc(image))}" alt="${esc(imageAlt)}" loading="lazy" width="1400" height="1050">`
            : ""
        }
        ${
          score
            ? `<div class="review-score" aria-label="Score ${esc(
                score
              )} out of 10"><strong>${esc(score)}</strong><span>/10</span></div>`
            : ""
        }
        <div class="review-feature__content">
          ${tag}
          <h3>${safeHtml(title)}</h3>
          ${meta}
          ${quote}
          ${cta}
        </div>
      </article>`;
  }

  function reviewMarkup(review) {
    const place = findPlace(review.placeId) || {};
    const name = review.name || place.name || review.placeId || "Restaurant review";
    const score = String(review.score == null ? "" : review.score).trim();
    const starsHtml = Number(review.stars) > 0 ? stars(review.stars) : "";
    const cta = place.id
      ? `<button class="link-arrow" data-place="${esc(place.id)}">${esc(
          review.ctaLabel || "Read the review"
        )} <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></button>`
      : "";
    const foot =
      starsHtml || cta
        ? `<div class="review-item__foot">${starsHtml}${cta}</div>`
        : "";
    return `
      <article class="review-item">
        <div class="review-item__score">${
          score ? `<strong>${esc(score)}</strong><span>/10</span>` : ""
        }</div>
        <div class="review-item__body">
          <div class="review-item__head">
            <h3>${esc(name)}</h3>
            <span>${esc(review.location || place.location || "")}</span>
          </div>
          ${hasText(review.meta) ? `<p class="review-item__meta">${esc(review.meta)}</p>` : ""}
          ${hasText(review.quote) ? `<blockquote>“${esc(review.quote)}”</blockquote>` : ""}
          ${foot}
        </div>
      </article>`;
  }

  function buildRestaurants() {
    const layout = $("#review-layout");
    if (!layout) return;
    const feature = get(content, "restaurants.feature");
    const reviews = (get(content, "restaurants.reviews") || []).filter(
      (review) =>
        review &&
        (hasText(review.name) ||
          hasText(review.placeId) ||
          hasText(review.score) ||
          hasText(review.meta) ||
          hasText(review.quote))
    );
    const note = get(content, "restaurants.noteHtml") || "";
    const showFeature = featureHasContent(feature);
    const showList = reviews.length > 0;

    if (!showFeature && !showList) {
      layout.className = "review-layout";
      layout.innerHTML = `
        <div class="empty-state review-empty" id="review-empty">
          <svg class="icon" aria-hidden="true"><use href="#i-fork"/></svg>
          <h3>${esc(
            get(content, "restaurants.emptyTitle") || "Restaurant reviews are coming soon."
          )}</h3>
          <p>${esc(
            get(content, "restaurants.emptyCopy") ||
              "We’re building this section table by table. In the meantime, browse the places we already recommend."
          )}</p>
          <a class="btn btn--outline" href="${esc(
            safeHref(get(content, "restaurants.emptyCtaHref") || "#explore")
          )}">${esc(
            get(content, "restaurants.emptyCtaLabel") || "Browse all places"
          )} <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a>
        </div>`;
      return;
    }

    layout.className = `review-layout${showFeature && showList ? "" : " review-layout--single"}`;
    layout.innerHTML = `${
      showFeature ? featureMarkup(feature) : ""
    }${
      showList
        ? `<div class="review-list reveal" id="review-list">${reviews
            .map(reviewMarkup)
            .join("")}${
            hasText(note) ? `<aside class="review-note">${safeHtml(note)}</aside>` : ""
          }</div>`
        : ""
    }`;
  }

  /* ----------------------------------------------------------- transport */

  function buildTransport() {
    const routes = $("#transport-routes");
    if (routes) {
      routes.innerHTML = (get(content, "transport.routes") || [])
        .map(
          (route, index) => `
          <div class="route">
            <span class="route__num">${pad(index + 1)}</span>
            <div class="route__body">
              <h3>${esc(route.title)}</h3>
              <p>${esc(route.route)} · ${esc(route.description)}</p>
              <div class="route__tags">${(route.tags || [])
                .map((tag) => `<span>${esc(tag)}</span>`)
                .join("")}</div>
            </div>
            <span class="route__time"><svg class="icon" aria-hidden="true"><use href="#i-clock"/></svg> ${esc(
              route.time
            )}</span>
          </div>`
        )
        .join("");
    }

    const passes = $("#pass-strip");
    if (passes) {
      passes.innerHTML = (get(content, "transport.passes") || [])
        .map(
          (pass) => `
          <div class="pass">
            <span class="pass__label">${esc(pass.label)}</span>
            <h3>${esc(pass.title)}</h3>
            <strong>${esc(pass.price)}${
              pass.priceNote ? ` <small>${esc(pass.priceNote)}</small>` : ""
            }</strong>
            <p>${esc(pass.description)}</p>
          </div>`
        )
        .join("");
    }
  }

  /* ------------------------------------------------------------- culture */

  function buildCulture() {
    const grid = $("#culture-grid");
    if (!grid) return;
    grid.innerHTML = (get(content, "culture.cards") || [])
      .map(
        (card) => `
        <article class="culture-card reveal">
          <div class="culture-card__media">
            ${image(card.image, card.alt)}
            <span class="tag tag--cream">${esc(card.tag)}</span>
          </div>
          <div class="culture-card__body">
            <h3>${safeHtml(card.titleHtml)}</h3>
            <p>${esc(card.description)}</p>
            <ul class="link-list">
              ${(card.links || [])
                .map(
                  (link) =>
                    `<li><span>${esc(link.label)}</span><span>${esc(link.value)}</span></li>`
                )
                .join("")}
            </ul>
            <button class="link-arrow" data-filter-jump="${esc(
              card.ctaFilter
            )}">${esc(card.ctaLabel)} <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></button>
          </div>
        </article>`
      )
      .join("");
  }

  /* -------------------------------------------------------------- others */

  function buildOthers() {
    const grid = $("#others-grid");
    if (!grid) return;
    const feature = get(content, "others.feature");
    const cards = get(content, "others.cards") || [];
    const featureMarkup = feature
      ? `
        <a class="other-feature reveal" href="#explore" data-filter-jump="${esc(feature.ctaFilter)}">
          ${image(feature.image, feature.alt)}
          <div class="other-feature__body">
            <span class="tag tag--cream">${esc(feature.tag)}</span>
            <h3>${safeHtml(feature.titleHtml)}</h3>
            <p>${esc(feature.description)}</p>
            <span class="link-arrow link-arrow--light">${esc(
              feature.ctaLabel
            )} <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></span>
          </div>
        </a>`
      : "";
    const cardMarkup = cards
      .map((card) => {
        const body = `<h3>${esc(card.title)}</h3><p>${esc(card.description)}</p>`;
        return `
          <article class="other-card${card.wide ? " other-card--fest" : ""} reveal">
            <span class="other-card__icon"><svg class="icon" aria-hidden="true"><use href="#i-${esc(
              card.icon || "spark"
            )}"/></svg></span>
            ${card.wide ? `<div>${body}</div>` : body}
            <button class="link-arrow" data-filter-jump="${esc(
              card.ctaFilter
            )}">${esc(card.ctaLabel)} <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></button>
          </article>`;
      })
      .join("");
    grid.innerHTML = `${featureMarkup}${cardMarkup}`;
  }

  /* ------------------------------------------------------------- seasons */

  function setSeasonContent(season) {
    if (!season) return;
    const chip = $("#season-chip");
    const title = $("#season-title");
    const copy = $("#season-copy");
    const facts = $("#season-facts");
    const tip = $("#season-tip span");
    const panel = $("#season-panel");
    if (chip) chip.textContent = season.chip;
    if (title) title.textContent = season.title;
    if (copy) copy.textContent = season.copy;
    if (facts) {
      facts.innerHTML = (season.facts || [])
        .map((fact) => `<div><strong>${esc(fact.value)}</strong><span>${esc(fact.label)}</span></div>`)
        .join("");
    }
    if (tip) tip.textContent = season.tip;
    if (panel) panel.setAttribute("aria-labelledby", `tab-${season.key}`);
  }

  function buildSeasons() {
    const items = get(content, "seasons.items") || [];
    const tabs = $("#season-tabs");
    if (tabs) {
      tabs.innerHTML = items
        .map(
          (season, index) => `
          <button class="season-tab" id="tab-${esc(season.key)}" role="tab" aria-selected="${
            index === 0
          }" aria-controls="season-panel" data-season="${esc(season.key)}"${
            index === 0 ? "" : ' tabindex="-1"'
          }>${esc(season.name)} <span>${esc(season.months)}</span></button>`
        )
        .join("");
    }
    const media = $("#season-media");
    if (media) {
      media.innerHTML = items
        .map(
          (season, index) =>
            `<img data-season-img="${esc(season.key)}" class="${
              index === 0 ? "is-active" : ""
            }" src="${esc(safeSrc(season.image))}" alt="" loading="lazy" width="1400" height="934">`
        )
        .join("");
    }
    setSeasonContent(items[0]);
  }

  /* -------------------------------------------------------------- footer */

  function buildFooter() {
    const columns = $("#footer-columns");
    if (columns) {
      columns.innerHTML = (get(content, "footer.columns") || [])
        .map(
          (column) => `
          <div>
            <h4>${esc(column.title)}</h4>
            ${(column.links || [])
              .map((link) => {
                const jump = link.filter ? ` data-filter-jump="${esc(link.filter)}"` : "";
                return `<a href="${esc(safeHref(link.href))}"${jump}>${esc(link.label)}</a>`;
              })
              .join("")}
          </div>`
        )
        .join("");
    }

    const credits = $("#credit-list");
    if (credits) {
      credits.innerHTML = (get(content, "footer.credits") || [])
        .map(
          (credit) =>
            `<li><a href="${esc(safeHref(credit.url))}" target="_blank" rel="noopener">${esc(
              credit.label
            )}</a> — ${esc(credit.artist)} · ${esc(credit.license)}</li>`
        )
        .join("");
    }
  }

  /* ---------------------------------------------------------- static hooks */

  function applyHooks() {
    $$("[data-cms]").forEach((element) => {
      const value = get(content, element.dataset.cms);
      if (value != null && typeof value !== "object") element.textContent = value;
    });
    $$("[data-cms-html]").forEach((element) => {
      const value = get(content, element.dataset.cmsHtml);
      if (value != null) element.innerHTML = safeHtml(value);
    });
    $$("[data-cms-img]").forEach((element) => {
      const value = get(content, element.dataset.cmsImg);
      if (value != null) element.src = safeSrc(value);
    });
    $$("[data-cms-alt]").forEach((element) => {
      const value = get(content, element.dataset.cmsAlt);
      if (value != null) element.alt = value;
    });
    $$("[data-cms-href]").forEach((element) => {
      const value = get(content, element.dataset.cmsHref);
      if (value != null) element.href = safeHref(value);
    });
    $$("[data-cms-placeholder]").forEach((element) => {
      const value = get(content, element.dataset.cmsPlaceholder);
      if (value != null) element.placeholder = value;
    });
  }

  function updateHead() {
    if (!content || !content.site) return;
    if (content.site.title) document.title = content.site.title;
    const description = $('meta[name="description"]');
    if (description && content.site.description) {
      description.setAttribute("content", content.site.description);
    }
  }

  /* ---------------------------------------------------------------- apply */

  function apply(nextContent) {
    if (!nextContent || typeof nextContent !== "object") return;
    content = nextContent;
    window.ALPENGLOW_CONTENT = content;

    buildNav();
    buildHero();
    buildMarquee();
    buildCategories();
    buildFilters();
    buildRestaurants();
    buildTransport();
    buildCulture();
    buildOthers();
    buildSeasons();
    buildFooter();
    applyHooks();
    updateHead();
  }

  window.AlpenglowRender = {
    apply,
    get content() {
      return content;
    }
  };

  if (content) apply(content);

  window.addEventListener("message", (event) => {
    if (event.origin !== window.location.origin) return;
    if (!event.data || event.data.type !== "alpenglow:preview") return;
    try {
      apply(event.data.content);
      document.dispatchEvent(
        new CustomEvent("alpenglow:content", { detail: content })
      );
    } catch (error) {
      console.error("Alpenglow preview could not be rendered", error);
    }
  });
})();
