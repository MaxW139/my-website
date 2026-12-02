/* Alpenglow Studio — the structured editing screens. */
(function () {
  "use strict";

  const A = window.Alpenglow;
  const E = A.Editor;
  const V = (A.Views = {});
  const { esc, clone } = A;

  let selectedPlaceId = null;
  let teamUsers = null;
  let historyEntries = null;

  V.sections = [
    {
      id: "site",
      group: "The page",
      label: "Site & hero",
      eyebrow: "The front door",
      title: "Site & hero",
      description: "The first thing a visitor sees: brand, navigation, opening image and headline."
    },
    {
      id: "categories",
      group: "The page",
      label: "Seven ways in",
      eyebrow: "The page",
      title: "Seven ways in",
      description: "The bento grid of categories that starts the guide."
    },
    {
      id: "places",
      group: "The page",
      label: "Places",
      eyebrow: "The guide",
      title: "Places",
      description: "Every hotel-free recommendation, view, restaurant, park and museum in the place finder."
    },
    {
      id: "restaurants",
      group: "The guide",
      label: "Eat & drink",
      eyebrow: "The guide",
      title: "Eat & drink",
      description: "Three ready-to-edit tables, their scores, the how-we-review note and a reset to the example template."
    },
    {
      id: "transport",
      group: "The guide",
      label: "Getting around",
      eyebrow: "The guide",
      title: "Getting around",
      description: "Scenic routes, rail passes and the practical notes beneath them."
    },
    {
      id: "culture",
      group: "The guide",
      label: "Parks & museums",
      eyebrow: "The guide",
      title: "Parks & museums",
      description: "Two large cards for wild places and indoor collections."
    },
    {
      id: "others",
      group: "The guide",
      label: "Beyond the postcard",
      eyebrow: "The guide",
      title: "Beyond the postcard",
      description: "The wine feature and the smaller cards for chocolate, watches and festivals."
    },
    {
      id: "seasons",
      group: "The guide",
      label: "When to go",
      eyebrow: "The guide",
      title: "When to go",
      description: "Four seasons, their weather notes, facts and the photographs behind the tabs."
    },
    {
      id: "footer",
      group: "The finish",
      label: "Newsletter & footer",
      eyebrow: "The finish",
      title: "Newsletter & footer",
      description: "The quote, the newsletter invitation, footer columns and photo credits."
    },
    {
      id: "ui",
      group: "The finish",
      label: "Interface text",
      eyebrow: "The finish",
      title: "Interface text",
      description: "Small but important words: buttons, empty states, screen-reader labels and toasts."
    },
    {
      id: "team",
      group: "Studio",
      label: "People",
      eyebrow: "Studio",
      title: "People",
      description: "Three seats for three editors. The owner can add, remove or reset accounts."
    },
    {
      id: "history",
      group: "Studio",
      label: "History",
      eyebrow: "Studio",
      title: "History",
      description: "Every save is a numbered version. Preview or restore an earlier one here."
    }
  ];

  V.count = function count(sectionId) {
    if (!E.state.content) return null;
    if (sectionId === "places") return E.state.content.explore.places.length;
    return null;
  };

  /* ------------------------------------------------------------------ helpers */

  function panel(title, description, body, action) {
    return (
      '<section class="panel"><div class="panel__head"><div><h2>' +
      esc(title) +
      "</h2>" +
      (description ? "<p>" + esc(description) + "</p>" : "") +
      "</div>" +
      (action || "") +
      "</div>" +
      body +
      "</section>"
    );
  }

  function fieldsPanel(title, description, data, fields, path) {
    return panel(title, description, E.renderFields(data, fields, path));
  }

  function categoryOptions() {
    const labels = (E.state.content && E.state.content.explore.categoryLabels) || {};
    return Object.keys(labels).map((key) => ({ value: key, label: labels[key] + " (" + key + ")" }));
  }

  function placeOptions() {
    const places = (E.state.content && E.state.content.explore.places) || [];
    return places.map((place) => ({
      value: place.id,
      label: place.name + (place.hidden ? " — hidden" : "")
    }));
  }

  function filterOptions() {
    return categoryOptions();
  }

  const linkFields = [
    { key: "label", label: "Label", type: "text" },
    { key: "href", label: "Link", type: "text", hint: "A section like #explore, a full URL, or mailto:hello@example.com" }
  ];

  function headingFields() {
    return [
      { key: "eyebrow", label: "Small label", type: "text" },
      { key: "num", label: "Section number", type: "text" },
      { key: "titleHtml", label: "Headline", type: "html", full: true, hint: "You can use <br> and <em> for line breaks and italics." },
      { key: "lede", label: "Introduction", type: "textarea", full: true }
    ];
  }

  function headingPanel(sectionKey, title, data) {
    return fieldsPanel(
      title || "Section heading",
      "The small label, number, headline and introduction above this section.",
      data,
      headingFields(),
      [sectionKey]
    );
  }

  /* --------------------------------------------------------------------- site */

  function renderSite(root) {
    const content = E.state.content;
    const site = content.site;

    root.innerHTML =
      fieldsPanel(
        "The search result",
        "The browser tab title and the description search engines and link previews show.",
        site,
        [
          { key: "title", label: "Page title", type: "text", full: true },
          { key: "description", label: "Meta description", type: "textarea", full: true }
        ],
        ["site"]
      ) +
      fieldsPanel(
        "Brand",
        "The name and promise that appear in the header, footer and editor.",
        site.brand,
        [
          { key: "name", label: "Brand name", type: "text" },
          { key: "tagline", label: "Tagline", type: "text" }
        ],
        ["site", "brand"]
      ) +
      fieldsPanel(
        "Main navigation",
        "The links in the desktop header and the mobile menu.",
        site.nav,
        [
          {
            key: "links",
            label: "Desktop links",
            type: "list",
            singular: "link",
            itemTitle: (item) => item.label || "Link",
            fields: linkFields
          },
          {
            key: "mobileNav",
            label: "Mobile menu links",
            type: "list",
            singular: "link",
            itemTitle: (item) => item.label || "Link",
            fields: linkFields
          },
          { key: "savedLabel", label: "Saved-list label", type: "text" }
        ],
        ["site", "nav"]
      ) +
      fieldsPanel(
        "Header button",
        "The small red call to action on the right of the navigation.",
        site.nav.cta,
        [
          { key: "label", label: "Button label", type: "text" },
          { key: "href", label: "Button link", type: "text" }
        ],
        ["site", "nav", "cta"]
      ) +
      fieldsPanel(
        "Hero",
        "The opening spread. The image should be landscape and at least 1600 pixels wide.",
        site.hero,
        [
          { key: "eyebrow", label: "Eyebrow", type: "text" },
          { key: "season", label: "Edition", type: "text" },
          { key: "titleHtml", label: "Headline", type: "html", full: true, hint: "Use <br> for a line break and <em> for the italic word." },
          { key: "lede", label: "Introduction", type: "textarea", full: true },
          { key: "image", label: "Hero photo", type: "image" },
          { key: "imageAlt", label: "Photo description", type: "text", full: true, hint: "Describe the image for screen readers." },
          { key: "coordsHtml", label: "Coordinates", type: "html", full: true, hint: "Two short lines. A <br> separates them." },
          {
            key: "actions",
            label: "Hero buttons",
            type: "list",
            singular: "button",
            itemTitle: (item) => item.label || "Button",
            fields: [
              { key: "label", label: "Label", type: "text" },
              { key: "href", label: "Link", type: "text" },
              {
                key: "style",
                label: "Style",
                type: "select",
                options: [
                  { value: "primary", label: "Red — primary" },
                  { value: "ghost-light", label: "Light outline — on the photo" },
                  { value: "outline", label: "Dark outline" },
                  { value: "ghost", label: "Quiet text" }
                ]
              }
            ]
          },
          {
            key: "stats",
            label: "Hero facts",
            type: "list",
            singular: "fact",
            itemTitle: (item) => (item.value || "") + " " + (item.label || ""),
            fields: [
              { key: "value", label: "Big number", type: "text" },
              { key: "label", label: "Caption", type: "text" }
            ]
          }
        ],
        ["site", "hero"]
      ) +
      fieldsPanel(
        "Moving place names",
        "The strip of Swiss places that scrolls beneath the hero.",
        site,
        [
          {
            key: "marquee",
            label: "Places in the strip",
            type: "list",
            itemType: "string",
            singular: "place",
            addLabel: "Add a place",
            placeholder: "e.g. Appenzell",
            empty: "Add a few place names for the moving strip."
          }
        ],
        ["site"]
      );
  }

  /* --------------------------------------------------------------- categories */

  function renderCategories(root) {
    const categories = E.state.content.categories;
    root.innerHTML =
      headingPanel("categories", "Section heading", categories) +
      panel(
        "The seven cards",
        "Each card links to a section or filters the place finder. The first card is the large feature; “wide” makes a card span two columns.",
        E.renderFields(
          categories,
          [
            {
              key: "items",
              label: "Cards",
              type: "list",
              singular: "card",
              itemTitle: (item) => item.name || "Card",
              fields: [
                { key: "name", label: "Name", type: "text" },
                { key: "meta", label: "Small caption", type: "text" },
                { key: "description", label: "Description", type: "textarea", full: true, hint: "Optional. The feature card has room for a sentence." },
                { key: "href", label: "Link (optional)", type: "text", hint: "A section like #restaurants. Leave empty to filter the place finder instead." },
                { key: "filter", label: "Filters places by", type: "select", options: categoryOptions },
                { key: "feature", label: "Feature card", type: "checkbox", checkLabel: "Make this the large first card" },
                { key: "wide", label: "Wide card", type: "checkbox", checkLabel: "Span two columns" },
                { key: "image", label: "Photo", type: "image" },
                { key: "alt", label: "Photo description", type: "text", full: true }
              ]
            }
          ],
          ["categories"]
        )
      );
  }

  /* ------------------------------------------------------------------- places */

  const placeFields = [
    { key: "name", label: "Name", type: "text" },
    { key: "id", label: "Place ID", type: "text", hint: "Lowercase letters, numbers and dashes. Used by review buttons." },
    { key: "category", label: "Category", type: "select", options: categoryOptions },
    { key: "location", label: "Location", type: "text" },
    { key: "rating", label: "Rating", type: "number", min: 0, max: 5, step: 0.1 },
    { key: "reviews", label: "Review count", type: "number", min: 0, step: 1 },
    { key: "price", label: "Price guide", type: "text", placeholder: "CHF 40–70" },
    { key: "badge", label: "Badge", type: "text", placeholder: "Editor’s pick" },
    { key: "hidden", label: "Visibility", type: "checkbox", checkLabel: "Hide from the public place grid" },
    { key: "image", label: "Photo", type: "image" },
    { key: "alt", label: "Photo description", type: "text", full: true },
    { key: "blurb", label: "Card blurb", type: "textarea", full: true, hint: "One or two sentences for the place card." },
    { key: "desc", label: "Full description", type: "textarea", full: true, hint: "The main paragraph in the place window." },
    { key: "best", label: "Best time", type: "textarea", full: true },
    { key: "getting", label: "Getting there", type: "textarea", full: true },
    { key: "budget", label: "Budget", type: "textarea", full: true },
    {
      key: "tags",
      label: "Tags",
      type: "list",
      itemType: "string",
      singular: "tag",
      addLabel: "Add a tag",
      placeholder: "e.g. Car-free",
      empty: "No tags yet."
    }
  ];

  function placeIndex() {
    return E.state.content.explore.places.findIndex((place) => place.id === selectedPlaceId);
  }

  function categoryLabel(key) {
    return (E.state.content.explore.categoryLabels || {})[key] || key || "";
  }

  function placeListHtml() {
    const places = E.state.content.explore.places;
    return places
      .map(
        (place) =>
          '<button type="button" data-action="place-select" data-place-id="' +
          esc(place.id) +
          '" class="' +
          (place.id === selectedPlaceId ? "is-active" : "") +
          '"><strong data-place-name>' +
          esc(place.name || "Untitled place") +
          '</strong><span data-place-meta>' +
          esc(categoryLabel(place.category) + " · " + (place.location || "Switzerland")) +
          (place.hidden ? " · hidden" : "") +
          "</span></button>"
      )
      .join("");
  }

  function selectedPlaceEditorHtml() {
    const places = E.state.content.explore.places;
    const index = placeIndex();
    if (index < 0) {
      return '<div class="place-editor"><p class="empty-note">Choose a place on the left, or add a new one.</p></div>';
    }
    const place = places[index];
    return (
      '<div class="place-editor">' +
      '<div class="place-editor__head"><div><h2 data-place-heading>' +
      esc(place.name || "Untitled place") +
      "</h2><p>" +
      esc(categoryLabel(place.category) + " · " + (place.location || "Switzerland")) +
      (place.hidden ? " · hidden from the public grid" : "") +
      '</p></div><div class="place-editor__actions">' +
      '<button type="button" data-action="place-up" data-place-id="' +
      esc(place.id) +
      '" title="Move up" aria-label="Move up"><svg class="icon" aria-hidden="true"><use href="#i-up"/></svg></button>' +
      '<button type="button" data-action="place-down" data-place-id="' +
      esc(place.id) +
      '" title="Move down" aria-label="Move down"><svg class="icon" aria-hidden="true"><use href="#i-down"/></svg></button>' +
      '<button type="button" data-action="place-duplicate" data-place-id="' +
      esc(place.id) +
      '" title="Duplicate" aria-label="Duplicate"><svg class="icon" aria-hidden="true"><use href="#i-copy"/></svg></button>' +
      '<button type="button" data-action="place-remove" data-place-id="' +
      esc(place.id) +
      '" title="Delete" aria-label="Delete" data-remove><svg class="icon" aria-hidden="true"><use href="#i-trash"/></svg></button>' +
      "</div></div>" +
      E.renderFields(place, placeFields, ["explore", "places", index]) +
      "</div>"
    );
  }

  function placeManagerHtml() {
    const places = E.state.content.explore.places;
    if (!selectedPlaceId || !places.some((place) => place.id === selectedPlaceId)) {
      selectedPlaceId = places.length ? places[0].id : null;
    }
    return (
      '<div class="place-manager">' +
      '<div class="place-list"><div class="place-list__head"><h2>Places</h2>' +
      '<button class="btn btn--soft btn--small" type="button" data-action="place-add"><svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg> Add</button>' +
      '</div><div class="place-list__search"><input type="search" id="place-search-admin" placeholder="Filter places…" autocomplete="off"></div>' +
      '<div class="place-list__items" id="place-list-items">' +
      placeListHtml() +
      "</div></div>" +
      selectedPlaceEditorHtml() +
      "</div>"
    );
  }

  function bindPlaceSearch() {
    const search = A.$("#place-search-admin");
    const list = A.$("#place-list-items");
    if (!search || !list) return;
    search.addEventListener("input", () => {
      const query = search.value.trim().toLowerCase();
      A.$$("button[data-place-id]", list).forEach((button) => {
        button.hidden = Boolean(query) && !button.textContent.toLowerCase().includes(query);
      });
    });
  }

  function renderPlaces(root) {
    const content = E.state.content;
    const explore = content.explore;
    const labels = explore.categoryLabels || {};
    const labelFields = Object.keys(labels).map((key) => ({
      key,
      label: labels[key] + " (" + key + ")",
      type: "text"
    }));

    root.innerHTML =
      fieldsPanel(
        "Section heading",
        "The words above the place finder.",
        explore,
        headingFields(),
        ["explore"]
      ) +
      fieldsPanel(
        "Category names",
        "These labels appear on the filter buttons, place cards and review buttons. The short key in brackets stays fixed.",
        labels,
        labelFields,
        ["explore", "categoryLabels"]
      ) +
      panel(
        "Place finder",
        "Add, reorder, hide or rewrite any place. Changes appear in the public grid and place windows after you save.",
        placeManagerHtml()
      );
    bindPlaceSearch();
  }

  function syncPlaceList() {
    const places = E.state.content.explore.places;
    A.$$("#place-list-items button[data-place-id]").forEach((button) => {
      const place = places.find((item) => item.id === button.dataset.placeId);
      if (!place) return;
      const name = A.$("[data-place-name]", button);
      const meta = A.$("[data-place-meta]", button);
      if (name) name.textContent = place.name || "Untitled place";
      if (meta) {
        meta.textContent =
          categoryLabel(place.category) +
          " · " +
          (place.location || "Switzerland") +
          (place.hidden ? " · hidden" : "");
      }
    });
    const index = placeIndex();
    const heading = A.$("[data-place-heading]");
    if (heading && index >= 0) heading.textContent = places[index].name || "Untitled place";
  }

  /* -------------------------------------------------------------- restaurants */

  function blankFeature() {
    return {
      placeId: "",
      score: "",
      tag: "",
      titleHtml: "",
      meta: "",
      quote: "",
      image: "",
      imageAlt: "",
      ctaLabel: "Read the review"
    };
  }

  /* The three example tables are intentionally ordinary content: every name,
     score and line can be rewritten in the editor, and the reset action can
     bring this version back at any time. */
  const RESTAURANT_TEMPLATE = {
    feature: {
      placeId: "eigernordwand",
      score: "9.1",
      tag: "Editor’s review",
      titleHtml: "Bergrestaurant<br>Eigernordwand",
      meta: "Grindelwald · Modern alpine · CHF 40–70",
      quote: "The view is the main course. Fortunately, the rösti holds its own.",
      image: "assets/img/terrace.jpg",
      imageAlt: "Lunch tables on the Eigernordwand restaurant terrace with the Eiger north face behind.",
      ctaLabel: "Read the review"
    },
    reviews: [
      {
        placeId: "kronenhalle",
        name: "Kronenhalle",
        score: "8.9",
        location: "Zürich",
        meta: "Grand old Zürich · CHF 60–120",
        quote: "Picasso on the walls, schnitzel on the plate, waiters who remember your name.",
        stars: 5,
        ctaLabel: "Read the review"
      },
      {
        placeId: "chesa",
        name: "Chesa",
        score: "8.7",
        location: "St. Moritz",
        meta: "Engadine classics · CHF 50–80",
        quote: "Fondue as theatre, in a wood-panelled room that feels like a hug.",
        stars: 4.5,
        ctaLabel: "Read the review"
      }
    ],
    noteHtml:
      "<strong>How we review.</strong> Every table is visited anonymously and paid for by us. Scores weigh food, service, setting and value — with a little extra for a view worth the climb.",
    emptyTitle: "Restaurant reviews are coming soon.",
    emptyCopy:
      "We’re building this section table by table. In the meantime, browse the places we already recommend.",
    emptyCtaLabel: "Browse all places",
    emptyCtaHref: "#explore",
    places: [
      {
        id: "eigernordwand",
        name: "Bergrestaurant Eigernordwand",
        category: "restaurants",
        location: "Grindelwald",
        rating: 4.8,
        reviews: 642,
        price: "CHF 40–70",
        image: "assets/img/terrace.jpg",
        alt: "Lunch tables on a mountain restaurant terrace facing the snow-covered north face of the Eiger.",
        blurb: "Rösti and a glass of white, with the north face of the Eiger filling the window.",
        desc: "A mountain restaurant at 2,320 metres with the north face of the Eiger filling the window. The menu is short, alpine and better than it needs to be: rösti, barley soup, apple strudel. Book the 2pm sitting and walk down.",
        best: "Lunch on clear days",
        getting: "Eiger Express, then gondola",
        budget: "CHF 40–70",
        tags: ["Mountain lunch", "View", "Book ahead"],
        badge: "",
        hidden: false,
        review: {
          score: "9.1",
          quote: "The view is the main course. Fortunately, the rösti holds its own.",
          text: "We took the first cable car up and the last one down. In between: a bowl of barley soup, a plate of rösti with a fried egg, and a bottle of Chasselas that lasted exactly as long as the cloud took to lift off the Eiger. Service is friendly and unhurried; the room is pine and glass. Book the 2pm sitting if you want a window seat, and save room for the strudel."
        }
      },
      {
        id: "chesa",
        name: "Chesa",
        category: "restaurants",
        location: "St. Moritz",
        rating: 4.6,
        reviews: 510,
        price: "CHF 50–80",
        image: "assets/img/fondue.jpg",
        alt: "A traditional cheese fondue with bread and pickles on a restaurant table.",
        blurb: "A wood-panelled room, a copper pot, and a fondue ritual worth the calories.",
        desc: "A wood-panelled room, a copper pot and a fondue ritual worth the calories. The menu is Engadine classics done properly; the waiters are theatrical in the best way. Book ahead in ski season, and don’t share your bread.",
        best: "Winter",
        getting: "Central St. Moritz",
        budget: "CHF 50–80",
        tags: ["Fondue", "Classic", "Book ahead"],
        badge: "",
        hidden: false,
        review: {
          score: "8.7",
          quote: "Fondue as theatre, in a wood-panelled room that feels like a hug.",
          text: "Chesa makes a performance of dinner: a copper cauldron, a stern instruction not to lose your bread, and a waiter who takes genuine offence if you stop eating. The classic moitié-moitié is the one to order. It is not cheap and it is not trying to be modern. Go hungry, go early, and book ahead in winter."
        }
      },
      {
        id: "kronenhalle",
        name: "Kronenhalle",
        category: "restaurants",
        location: "Zürich",
        rating: 4.8,
        reviews: 960,
        price: "CHF 60–120",
        image: "assets/img/zurich.jpg",
        alt: "Zürich’s waterfront near the Kronenhalle restaurant.",
        blurb: "Picasso on the walls, schnitzel on the plate, waiters who remember your name.",
        desc: "The Kronenhalle has been feeding Zürich’s artists and bankers since 1924, and the walls are hung with Picasso, Matisse and Chagall. Order the schnitzel, accept the ceremony, and don’t rush.",
        best: "Lunch or late dinner",
        getting: "Tram to Bellevue",
        budget: "CHF 60–120",
        tags: ["Classic", "Art", "Zürich"],
        badge: "",
        hidden: false,
        review: {
          score: "8.9",
          quote: "Picasso on the walls, schnitzel on the plate, waiters who remember your name.",
          text: "The Kronenhalle is expensive, unapologetically old-fashioned, and one of the last rooms of its kind. The art is museum-grade; the schnitzel is the real draw. Service is formal without being chilly. Book a corner table, order a glass of something white, and let the afternoon go."
        }
      }
    ]
  };

  function renderRestaurants(root) {
    const restaurants = E.state.content.restaurants;
    if (!restaurants.feature || typeof restaurants.feature !== "object") {
      restaurants.feature = blankFeature();
    }
    if (!Array.isArray(restaurants.reviews)) restaurants.reviews = [];

    root.innerHTML =
      headingPanel("restaurants", "Section heading", restaurants) +
      fieldsPanel(
        "The big review",
        "The lead restaurant card. Every word and photograph can be edited here. Pick a linked place only if you want its review button to open the full place window.",
        restaurants.feature,
        [
          { key: "placeId", label: "Linked place", type: "select", options: placeOptions, allowBlank: true, blankLabel: "No place selected" },
          { key: "score", label: "Score", type: "text", hint: "Out of 10, e.g. 9.1" },
          { key: "tag", label: "Tag", type: "text" },
          { key: "titleHtml", label: "Restaurant name", type: "html", full: true, hint: "The card headline. Use <br> for a line break and <em> for italics." },
          { key: "meta", label: "Details line", type: "text", full: true, placeholder: "Grindelwald · Modern alpine · CHF 40–70" },
          { key: "quote", label: "Pull quote", type: "textarea", full: true },
          { key: "image", label: "Photo", type: "image" },
          { key: "imageAlt", label: "Photo description", type: "text", full: true },
          { key: "ctaLabel", label: "Button label", type: "text" }
        ],
        ["restaurants", "feature"]
      ) +
      panel(
        "The short list",
        "Two or three more tables. The name field changes the card; the linked place controls which window opens when a reader taps the review button.",
        E.renderFields(
          restaurants,
          [
            {
              key: "reviews",
              label: "Reviews",
              type: "list",
              singular: "review",
              itemTitle: (item) => {
                const place = E.state.content.explore.places.find((entry) => entry.id === item.placeId);
                return (item.name || (place ? place.name : item.placeId) || "New review") + (item.score ? " · " + item.score : "");
              },
              fields: [
                { key: "name", label: "Restaurant name", type: "text", full: true, hint: "Shown on the review card. Leave blank to use the linked place’s name." },
                { key: "placeId", label: "Linked place", type: "select", options: placeOptions, allowBlank: true, blankLabel: "No place selected" },
                { key: "score", label: "Score", type: "text" },
                { key: "location", label: "Location", type: "text" },
                { key: "meta", label: "Details line", type: "text" },
                { key: "stars", label: "Stars", type: "number", min: 0, max: 5, step: 0.5 },
                { key: "ctaLabel", label: "Button label", type: "text" },
                { key: "quote", label: "Quote", type: "textarea", full: true }
              ]
            }
          ],
          ["restaurants"]
        ),
        '<button class="btn btn--primary btn--small" type="button" data-action="restaurants-add">Add a restaurant</button>'
      ) +
      fieldsPanel(
        "How you review",
        "The small note at the end of the review list. It only appears when there is at least one review.",
        restaurants,
        [{ key: "noteHtml", label: "Review note", type: "html", full: true, hint: "Use <strong> for the opening words." }],
        ["restaurants"]
      ) +
      fieldsPanel(
        "Empty state",
        "What readers see only if you remove every review. The template starts with three tables, so this normally stays hidden.",
        restaurants,
        [
          { key: "emptyTitle", label: "Headline", type: "text", full: true },
          { key: "emptyCopy", label: "Description", type: "textarea", full: true },
          { key: "emptyCtaLabel", label: "Button label", type: "text" },
          { key: "emptyCtaHref", label: "Button link", type: "text", hint: "A section like #explore, or a full URL." }
        ],
        ["restaurants"]
      ) +
      panel(
        "Restaurant template",
        "Bring back the three editable example tables. This replaces every place in the Restaurants category, plus the big review and short list above. The previous version stays in History after you save.",
        '<p class="modal-copy">Use this when the section has drifted too far, or when you want a fresh set of tables to rewrite.</p>' +
          '<button class="btn btn--danger btn--small" type="button" data-action="restaurants-reset">Reset to restaurant template</button>'
      );
  }

  /* ---------------------------------------------------------------- transport */

  function renderTransport(root) {
    const transport = E.state.content.transport;
    root.innerHTML =
      headingPanel("transport", "Section heading", transport) +
      fieldsPanel(
        "Section photo",
        "The large photograph beside the rail routes.",
        transport,
        [
          { key: "image", label: "Photo", type: "image" },
          { key: "imageAlt", label: "Photo description", type: "text", full: true }
        ],
        ["transport"]
      ) +
      fieldsPanel(
        "The pass card",
        "The small floating card over the photograph.",
        transport.passCard,
        [
          { key: "label", label: "Label", type: "text" },
          { key: "price", label: "Price", type: "text" },
          { key: "meta", label: "Details", type: "text", full: true }
        ],
        ["transport", "passCard"]
      ) +
      panel(
        "Scenic routes",
        "Each route is one row in the rail guide.",
        E.renderFields(
          transport,
          [
            {
              key: "routes",
              label: "Routes",
              type: "list",
              singular: "route",
              itemTitle: (item) => item.title || "Route",
              fields: [
                { key: "title", label: "Route name", type: "text" },
                { key: "time", label: "Journey time", type: "text", placeholder: "4h" },
                { key: "route", label: "From → to", type: "text", full: true },
                { key: "description", label: "Description", type: "textarea", full: true },
                {
                  key: "tags",
                  label: "Route tags",
                  type: "list",
                  itemType: "string",
                  singular: "tag",
                  addLabel: "Add a tag",
                  placeholder: "e.g. Panorama car"
                }
              ]
            }
          ],
          ["transport"]
        )
      ) +
      panel(
        "Passes",
        "The three ticket options below the routes.",
        E.renderFields(
          transport,
          [
            {
              key: "passes",
              label: "Passes",
              type: "list",
              singular: "pass",
              itemTitle: (item) => item.title || "Pass",
              fields: [
                { key: "label", label: "Small label", type: "text" },
                { key: "title", label: "Pass name", type: "text" },
                { key: "price", label: "Price", type: "text" },
                { key: "priceNote", label: "Price note", type: "text", placeholder: "/ 3 days" },
                { key: "description", label: "Description", type: "textarea", full: true }
              ]
            }
          ],
          ["transport"]
        )
      ) +
      fieldsPanel(
        "Practical note",
        "The small print beneath the passes.",
        transport,
        [{ key: "note", label: "Note", type: "textarea", full: true }],
        ["transport"]
      );
  }

  /* ------------------------------------------------------------------ culture */

  function renderCulture(root) {
    const culture = E.state.content.culture;
    root.innerHTML =
      headingPanel("culture", "Section heading", culture) +
      panel(
        "The two big cards",
        "One for parks and wild places, one for museums and collections.",
        E.renderFields(
          culture,
          [
            {
              key: "cards",
              label: "Cards",
              type: "list",
              singular: "card",
              itemTitle: (item) => item.tag || item.titleHtml || "Card",
              fields: [
                { key: "tag", label: "Tag", type: "text" },
                { key: "titleHtml", label: "Headline", type: "html", full: true },
                { key: "description", label: "Description", type: "textarea", full: true },
                { key: "image", label: "Photo", type: "image" },
                { key: "alt", label: "Photo description", type: "text", full: true },
                {
                  key: "links",
                  label: "Little list",
                  type: "list",
                  variant: "nested",
                  singular: "line",
                  itemTitle: (item) => item.label || "Line",
                  fields: [
                    { key: "label", label: "Name", type: "text" },
                    { key: "value", label: "Detail", type: "text" }
                  ]
                },
                { key: "ctaLabel", label: "Button label", type: "text" },
                { key: "ctaFilter", label: "Button filters places by", type: "select", options: filterOptions }
              ]
            }
          ],
          ["culture"]
        )
      );
  }

  /* ------------------------------------------------------------------- others */

  function renderOthers(root) {
    const others = E.state.content.others;
    root.innerHTML =
      headingPanel("others", "Section heading", others) +
      fieldsPanel(
        "The wine feature",
        "The large photograph-led card for the other Switzerland.",
        others.feature,
        [
          { key: "tag", label: "Tag", type: "text" },
          { key: "titleHtml", label: "Headline", type: "html", full: true },
          { key: "description", label: "Description", type: "textarea", full: true },
          { key: "image", label: "Photo", type: "image" },
          { key: "alt", label: "Photo description", type: "text", full: true },
          { key: "ctaLabel", label: "Button label", type: "text" },
          { key: "ctaFilter", label: "Button filters places by", type: "select", options: filterOptions }
        ],
        ["others", "feature"]
      ) +
      panel(
        "The smaller cards",
        "Chocolate, watchmakers, festivals — the rituals that make a trip memorable.",
        E.renderFields(
          others,
          [
            {
              key: "cards",
              label: "Cards",
              type: "list",
              singular: "card",
              itemTitle: (item) => item.title || "Card",
              fields: [
                { key: "title", label: "Title", type: "text" },
                {
                  key: "icon",
                  label: "Icon",
                  type: "select",
                  options: [
                    { value: "chocolate", label: "Chocolate" },
                    { value: "watch", label: "Watch" },
                    { value: "spark", label: "Spark" },
                    { value: "wine", label: "Wine" },
                    { value: "mountain", label: "Mountain" },
                    { value: "leaf", label: "Leaf" },
                    { value: "train", label: "Train" },
                    { value: "museum", label: "Museum" },
                    { value: "fork", label: "Fork" },
                    { value: "calendar", label: "Calendar" },
                    { value: "snow", label: "Snow" },
                    { value: "sun", label: "Sun" },
                    { value: "ticket", label: "Ticket" },
                    { value: "clock", label: "Clock" },
                    { value: "star", label: "Star" }
                  ]
                },
                { key: "wide", label: "Wide card", type: "checkbox", checkLabel: "Span two columns" },
                { key: "description", label: "Description", type: "textarea", full: true },
                { key: "ctaLabel", label: "Button label", type: "text" },
                { key: "ctaFilter", label: "Button filters places by", type: "select", options: filterOptions }
              ]
            }
          ],
          ["others"]
        )
      );
  }

  /* ------------------------------------------------------------------ seasons */

  function renderSeasons(root) {
    const seasons = E.state.content.seasons;
    root.innerHTML =
      headingPanel("seasons", "Section heading", seasons) +
      panel(
        "The four seasons",
        "Each season becomes a tab. Keep the short key lowercase; the public page uses it to switch panels.",
        E.renderFields(
          seasons,
          [
            {
              key: "items",
              label: "Seasons",
              type: "list",
              singular: "season",
              itemTitle: (item) => (item.name || "Season") + (item.months ? " · " + item.months : ""),
              fields: [
                { key: "key", label: "Key", type: "text", hint: "Lowercase, no spaces: spring, summer…" },
                { key: "name", label: "Tab name", type: "text" },
                { key: "months", label: "Months", type: "text", placeholder: "Mar–May" },
                { key: "chip", label: "Small chip", type: "text", full: true, placeholder: "Spring · March–May" },
                { key: "title", label: "Headline", type: "text", full: true },
                { key: "copy", label: "Description", type: "textarea", full: true },
                {
                  key: "facts",
                  label: "Facts",
                  type: "list",
                  singular: "fact",
                  itemTitle: (item) => (item.value || "") + " " + (item.label || ""),
                  fields: [
                    { key: "value", label: "Value", type: "text" },
                    { key: "label", label: "Caption", type: "text" }
                  ]
                },
                { key: "tip", label: "Don’t miss", type: "textarea", full: true },
                { key: "image", label: "Photo", type: "image" }
              ]
            }
          ],
          ["seasons"]
        )
      );
  }

  /* ------------------------------------------------------------- newsletter */

  function renderFooter(root) {
    const content = E.state.content;
    const footer = content.footer;
    const newsletter = content.newsletter;
    const quote = content.quote;

    root.innerHTML =
      fieldsPanel(
        "The quote",
        "The large italic line between the seasons and the newsletter.",
        quote,
        [
          { key: "text", label: "Quote", type: "textarea", full: true },
          { key: "cite", label: "Attribution", type: "text", full: true }
        ],
        ["quote"]
      ) +
      fieldsPanel(
        "The newsletter",
        "The Sunday Postcard sign-up. No email service is connected in this demo.",
        newsletter,
        [
          { key: "eyebrow", label: "Eyebrow", type: "text" },
          { key: "button", label: "Button label", type: "text" },
          { key: "titleHtml", label: "Headline", type: "html", full: true },
          { key: "copy", label: "Description", type: "textarea", full: true },
          { key: "placeholder", label: "Email placeholder", type: "text" },
          { key: "note", label: "Small note", type: "text" },
          { key: "success", label: "Success message", type: "textarea", full: true }
        ],
        ["newsletter"]
      ) +
      fieldsPanel(
        "Footer introduction",
        "The words and coordinates on the left side of the footer.",
        footer,
        [
          { key: "description", label: "Description", type: "textarea", full: true },
          { key: "coordsHtml", label: "Coordinates", type: "html", full: true, hint: "Two short lines. A <br> separates them." },
          { key: "copyright", label: "Copyright line", type: "text" },
          { key: "madeWith", label: "Made-with line", type: "text" },
          { key: "editorLogin", label: "Editor login link", type: "text" }
        ],
        ["footer"]
      ) +
      panel(
        "Footer columns",
        "Three columns of links. Leave the filter empty for a normal section link.",
        E.renderFields(
          footer,
          [
            {
              key: "columns",
              label: "Columns",
              type: "list",
              singular: "column",
              itemTitle: (item) => item.title || "Column",
              fields: [
                { key: "title", label: "Column title", type: "text" },
                {
                  key: "links",
                  label: "Links",
                  type: "list",
                  variant: "nested",
                  singular: "link",
                  itemTitle: (item) => item.label || "Link",
                  fields: [
                    { key: "label", label: "Label", type: "text" },
                    { key: "href", label: "Link", type: "text" },
                    { key: "filter", label: "Place filter", type: "select", options: filterOptions, allowBlank: true, blankLabel: "No filter" }
                  ]
                }
              ]
            }
          ],
          ["footer"]
        )
      ) +
      fieldsPanel(
        "Photo credits",
        "The credit line above the photograph list.",
        footer,
        [
          { key: "creditsSummary", label: "Credits summary", type: "text" },
          { key: "creditNote", label: "Licence note", type: "textarea", full: true }
        ],
        ["footer"]
      ) +
      panel(
        "Photograph credits",
        "Keep the artist, licence and Wikimedia link accurate whenever you add a photo from the commons.",
        E.renderFields(
          footer,
          [
            {
              key: "credits",
              label: "Credits",
              type: "list",
              singular: "credit",
              itemTitle: (item) => item.label || "Photograph",
              fields: [
                { key: "label", label: "Photograph", type: "text" },
                { key: "artist", label: "Artist", type: "text" },
                { key: "license", label: "Licence", type: "text" },
                { key: "url", label: "Source link", type: "text", full: true }
              ]
            }
          ],
          ["footer"]
        )
      );
  }

  /* --------------------------------------------------------------- interface */

  function uiField(key, label, hint) {
    return { key, label, type: "text", hint };
  }

  function renderUi(root) {
    const ui = E.state.content.ui;
    const saved = [
      uiField("savedLabel", "Saved-list label", "Appears in the header."),
      uiField("openList", "Open-list button"),
      uiField("openListAria", "Open-list screen-reader label", "Use {count} for the number saved."),
      uiField("mobileNoteHtml", "Mobile menu note", "Allows <br>."),
      uiField("drawerEyebrow", "Drawer eyebrow"),
      uiField("drawerTitle", "Drawer title"),
      uiField("drawerEmptyTitle", "Empty drawer title"),
      { key: "drawerEmptyCopy", label: "Empty drawer description", type: "textarea", full: true },
      uiField("drawerEmptyCta", "Empty drawer button"),
      uiField("copyList", "Copy-list button"),
      uiField("copyListTitle", "Copied-list heading"),
      uiField("clearList", "Clear-list button"),
      uiField("clearConfirm", "Clear-list confirmation"),
      uiField("saveAria", "Save-heart screen-reader label", "Use {name} for the place."),
      uiField("removeAria", "Remove-heart screen-reader label", "Use {name} for the place."),
      uiField("tripRemoveAria", "Remove-from-list screen-reader label", "Use {name} for the place.")
    ];

    const places = [
      uiField("searchPlaceholder", "Search placeholder"),
      uiField("allLabel", "“All” filter label"),
      uiField("filterGroupLabel", "Filter group screen-reader label"),
      uiField("sortLabel", "Sort screen-reader label"),
      uiField("sortCurated", "Sort option: editor’s order"),
      uiField("sortRating", "Sort option: highest rated"),
      uiField("sortName", "Sort option: A–Z"),
      uiField("resultsShowing", "Results line when filtered", "Use {shown} and {total}."),
      uiField("resultsAll", "Results line for everything", "Use {count}."),
      uiField("resultsNone", "Results line with no matches"),
      uiField("showMore", "Show-more button", "Use {count}."),
      uiField("emptyTitle", "Empty results title"),
      { key: "emptyCopy", label: "Empty results description", type: "textarea", full: true },
      uiField("emptyCta", "Reset-filters button"),
      uiField("modalSave", "Place window: save button"),
      uiField("modalSaved", "Place window: saved button"),
      uiField("modalBrowse", "Place window: close button"),
      uiField("reviewLabel", "Place window: review heading"),
      uiField("modalReviews", "Place window: review count", "Use {count}."),
      uiField("modalBestTime", "Place window: best-time label"),
      uiField("modalGettingThere", "Place window: getting-there label"),
      uiField("modalBudget", "Place window: budget label"),
      uiField("starsAria", "Star-rating screen-reader label", "Use {stars}.")
    ];

    const messages = [
      uiField("emailLabel", "Newsletter email screen-reader label"),
      uiField("newsletterSuccessToast", "Newsletter success toast"),
      uiField("newsletterErrorToast", "Newsletter error toast"),
      uiField("menuOpenLabel", "Open-menu screen-reader label"),
      uiField("menuCloseLabel", "Close-menu screen-reader label"),
      uiField("savedToast", "Saved toast", "Use {name}."),
      uiField("removedToast", "Removed toast", "Use {name}."),
      uiField("removedShortToast", "Removed-from-window toast"),
      uiField("copyEmptyToast", "Empty copy-list toast"),
      uiField("copiedToast", "Copied-list toast"),
      uiField("copyFailedToast", "Copy-failed toast"),
      uiField("clearedToast", "Cleared-list toast")
    ];

    root.innerHTML =
      '<section class="panel"><div class="panel__head"><div><h2>Placeholders</h2><p>Some labels contain braces. Keep the braces and the word inside — the public site replaces them with the place name or number.</p></div></div><p class="modal-copy"><strong>{name}</strong> · place name &nbsp; <strong>{count}</strong> · number of places or reviews &nbsp; <strong>{shown}</strong> / <strong>{total}</strong> · filtered results &nbsp; <strong>{stars}</strong> · rating</p></section>' +
      fieldsPanel("Saved list & drawer", "The floating list of places a reader keeps for later.", ui, saved, ["ui"]) +
      fieldsPanel("Place finder & place window", "Buttons, result lines and labels inside the place window.", ui, places, ["ui"]) +
      fieldsPanel("Newsletter, menu & toasts", "Small messages that confirm what just happened.", ui, messages, ["ui"]);
  }

  /* --------------------------------------------------------------------- team */

  function initials(name) {
    return String(name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("");
  }

  function formatDate(value) {
    if (!value) return "Never";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Unknown";
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric"
    }).format(date);
  }

  function renderTeam(root) {
    root.innerHTML =
      '<section class="panel"><div class="panel__head"><div><h2>People</h2><p>Loading the studio accounts…</p></div></div><p class="empty-note">One moment.</p></section>';
    loadTeam();
  }

  async function loadTeam() {
    try {
      const data = await A.api("/api/users");
      teamUsers = data;
      if (E.state.section !== "team") return;
      drawTeam();
    } catch (error) {
      if (E.state.section === "team") {
        A.$("#editor").innerHTML =
          '<section class="panel"><p class="empty-note">' +
          esc(error.message) +
          '</p><div class="modal-actions"><button class="btn btn--soft" type="button" data-action="team-refresh">Try again</button></div></section>';
      }
    }
  }

  function drawTeam() {
    if (!teamUsers) return;
    const root = A.$("#editor");
    if (!root) return;
    const current = E.state.user;
    const isOwner = current && current.role === "owner";
    const max = teamUsers.maxUsers || 3;
    const users = teamUsers.users || [];

    const cards = users
      .map((user) => {
        const isSelf = user.id === current.id;
        const canName = isOwner || isSelf;
        const canRemove = isOwner && !isSelf && user.role !== "owner";
        return (
          '<article class="team-card"><div class="team-card__top"><span class="avatar">' +
          esc(initials(user.name)) +
          '</span><div><h3>' +
          esc(user.name) +
          (isSelf ? ' <span class="muted">(you)</span>' : "") +
          "</h3><p>@" +
          esc(user.username) +
          " · joined " +
          esc(formatDate(user.createdAt)) +
          '</p></div></div><div><span class="badge ' +
          (user.role === "owner" ? "badge--owner" : "") +
          '">' +
          esc(user.role === "owner" ? "Owner" : "Editor") +
          "</span></div><p>Last signed in " +
          esc(formatDate(user.lastLoginAt)) +
          '</p><div class="team-card__actions">' +
          (canName
            ? '<button class="btn btn--ghost" type="button" data-action="team-name" data-user-id="' +
              esc(user.id) +
              '">Change name</button>'
            : "") +
          (isSelf || isOwner
            ? '<button class="btn btn--ghost" type="button" data-action="team-password" data-user-id="' +
              esc(user.id) +
              '">' +
              (isSelf ? "Change password" : "Reset password") +
              "</button>"
            : "") +
          (canRemove
            ? '<button class="btn btn--danger" type="button" data-action="team-remove" data-user-id="' +
              esc(user.id) +
              '">Remove</button>'
            : "") +
          "</div></article>"
        );
      })
      .join("");

    const openSeats = Math.max(0, max - users.length);
    const studioLink = String(window.location.origin || "") + "/admin";
    const shareNote =
      isOwner && openSeats > 0
        ? "They will be able to edit every part of the guide. You can also share <strong>" +
          esc(studioLink) +
          "</strong> and let the next person claim an open seat" +
          (teamUsers.registrationCodeRequired ? " with the studio code." : ".")
        : "They will be able to edit every part of the guide. The owner stays the only person who can manage accounts.";

    const addForm =
      isOwner && users.length < max
        ? '<div class="add-person"><h3>Add an editor</h3><p>' +
          shareNote +
          '</p><form id="add-person-form"><label class="field"><span>Name</span><input type="text" name="name" required minlength="2" maxlength="60" placeholder="e.g. Anna Meier"></label><label class="field"><span>Username</span><input type="text" name="username" required pattern="[a-z0-9][a-z0-9._\\-]{2,31}" placeholder="anna"></label><label class="field"><span>Temporary password</span><input type="password" name="password" required minlength="10" autocomplete="new-password" placeholder="At least 10 characters"></label><button class="btn btn--primary" type="submit">Add person</button></form></div>'
        : isOwner
        ? '<p class="empty-note">All three accounts are in use. Remove an editor before adding someone else.</p>'
        : '<p class="empty-note">' +
          esc(
            openSeats > 0
              ? "There are " +
                  openSeats +
                  " open seat" +
                  (openSeats === 1 ? "" : "s") +
                  ". The next person to open the studio can create an account."
              : "All three seats are in use. You can change your own name and password here."
          ) +
          "</p>";

    root.innerHTML =
      '<section class="panel"><div class="panel__head"><div><h2>Three people, one guide</h2><p>' +
      users.length +
      " of " +
      max +
      " seats are in use. Everyone shares the same content and the same save history; each person signs in with their own password." +
      (openSeats > 0 && !isOwner
        ? " The next person can claim a seat from the sign-in page."
        : "") +
      '</p></div><button class="btn btn--ghost btn--small" type="button" data-action="team-refresh"><svg class="icon" aria-hidden="true"><use href="#i-clock"/></svg> Refresh</button></div><div class="team-grid">' +
      cards +
      "</div>" +
      addForm +
      "</section>";

    const form = A.$("#add-person-form");
    if (form) {
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const submit = A.$("button[type=submit]", form);
        const data = new FormData(form);
        submit.disabled = true;
        submit.textContent = "Adding…";
        try {
          await A.api("/api/users", {
            method: "POST",
            body: {
              name: String(data.get("name") || "").trim(),
              username: String(data.get("username") || "").trim(),
              password: String(data.get("password") || "")
            }
          });
          teamUsers = null;
          A.toast("Editor added. Share the username and temporary password with them.");
          loadTeam();
        } catch (error) {
          submit.disabled = false;
          submit.textContent = "Add person";
          A.toast(error.message, true);
        }
      });
    }
  }

  function openNameModal(user) {
    A.openModal({
      title: "Change name",
      body:
        '<form id="team-name-form"><label class="field"><span>Name</span><input type="text" name="name" required minlength="2" maxlength="60" value="' +
        esc(user.name) +
        '"></label><p class="hint" style="margin-top:8px">This name appears beside saves in the history.</p></form>',
      footer:
        '<button class="btn btn--ghost" type="button" data-modal-close>Cancel</button><button class="btn btn--primary" type="submit" form="team-name-form" data-team-save>Save name</button>',
      onMount: (body) => {
        const form = A.$("#team-name-form", body);
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const button = A.$("[data-team-save]");
          button.disabled = true;
          button.textContent = "Saving…";
          try {
            const result = await A.api("/api/users/" + encodeURIComponent(user.id), {
              method: "PATCH",
              body: { name: form.elements.name.value.trim() }
            });
            if (user.id === E.state.user.id) {
              E.state.user = result.user;
              window.dispatchEvent(new CustomEvent("alpenglow:user-changed", { detail: result.user }));
            }
            A.closeModal();
            A.toast("Name updated.");
            teamUsers = null;
            loadTeam();
          } catch (error) {
            button.disabled = false;
            button.textContent = "Save name";
            A.toast(error.message, true);
          }
        });
      }
    });
  }

  function openPasswordModal() {
    const user = E.state.user;
    if (!user) return;
    A.openModal({
      title: "Change my password",
      body:
        '<form id="own-password-form"><div class="modal-form"><label class="field"><span>Current password</span><input type="password" name="current" required autocomplete="current-password"></label><label class="field"><span>New password</span><input type="password" name="password" required minlength="10" autocomplete="new-password"></label><label class="field"><span>Confirm new password</span><input type="password" name="confirm" required minlength="10" autocomplete="new-password"></label></div></form>',
      footer:
        '<button class="btn btn--ghost" type="button" data-modal-close>Cancel</button><button class="btn btn--primary" type="submit" form="own-password-form" data-password-save>Update password</button>',
      onMount: (body) => {
        const form = A.$("#own-password-form", body);
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const button = A.$("[data-password-save]");
          if (form.elements.password.value !== form.elements.confirm.value) {
            A.toast("The two new passwords don’t match.", true);
            return;
          }
          button.disabled = true;
          button.textContent = "Updating…";
          try {
            const result = await A.api("/api/password", {
              method: "POST",
              body: {
                currentPassword: form.elements.current.value,
                newPassword: form.elements.password.value
              }
            });
            E.state.user = result.user;
            window.dispatchEvent(new CustomEvent("alpenglow:user-changed", { detail: result.user }));
            A.closeModal();
            A.toast("Password changed.");
          } catch (error) {
            button.disabled = false;
            button.textContent = "Update password";
            A.toast(error.message, true);
          }
        });
      }
    });
  }
  V.openPasswordModal = openPasswordModal;

  function openResetPassword(user) {
    A.openModal({
      title: "Reset " + user.name + "’s password",
      body:
        '<p class="modal-copy">Give them this temporary password, then ask them to change it after signing in.</p><form id="reset-password-form"><div class="modal-form"><label class="field"><span>New password</span><input type="password" name="password" required minlength="10" autocomplete="new-password"></label><label class="field"><span>Confirm new password</span><input type="password" name="confirm" required minlength="10" autocomplete="new-password"></label></div></form>',
      footer:
        '<button class="btn btn--ghost" type="button" data-modal-close>Cancel</button><button class="btn btn--primary" type="submit" form="reset-password-form" data-reset-save>Reset password</button>',
      onMount: (body) => {
        const form = A.$("#reset-password-form", body);
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const button = A.$("[data-reset-save]");
          if (form.elements.password.value !== form.elements.confirm.value) {
            A.toast("The two passwords don’t match.", true);
            return;
          }
          button.disabled = true;
          button.textContent = "Resetting…";
          try {
            await A.api("/api/users/" + encodeURIComponent(user.id), {
              method: "PATCH",
              body: { password: form.elements.password.value }
            });
            A.closeModal();
            A.toast("Password reset. They will need the new one next time.");
          } catch (error) {
            button.disabled = false;
            button.textContent = "Reset password";
            A.toast(error.message, true);
          }
        });
      }
    });
  }

  async function removeUser(user) {
    const ok = await A.confirmDialog({
      title: "Remove " + user.name + "?",
      message: "They will lose access to the studio immediately. Their past saves stay in the history.",
      confirmLabel: "Remove editor"
    });
    if (!ok) return;
    try {
      await A.api("/api/users/" + encodeURIComponent(user.id), { method: "DELETE" });
      A.toast("Editor removed.");
      teamUsers = null;
      loadTeam();
    } catch (error) {
      A.toast(error.message, true);
    }
  }

  /* ------------------------------------------------------------------ history */

  function renderHistory(root) {
    root.innerHTML =
      '<section class="panel"><div class="panel__head"><div><h2>Version history</h2><p>Loading the last saves…</p></div></div><p class="empty-note">One moment.</p></section>';
    loadHistory();
  }

  async function loadHistory() {
    try {
      const data = await A.api("/api/revisions");
      historyEntries = data.revisions || [];
      if (E.state.section !== "history") return;
      drawHistory();
    } catch (error) {
      if (E.state.section === "history") {
        A.$("#editor").innerHTML =
          '<section class="panel"><p class="empty-note">' +
          esc(error.message) +
          '</p><div class="modal-actions"><button class="btn btn--soft" type="button" data-action="history-refresh">Try again</button></div></section>';
      }
    }
  }

  function drawHistory() {
    const root = A.$("#editor");
    if (!root) return;
    const entries = historyEntries || [];
    const cards = entries.length
      ? entries
          .map(
            (entry) =>
              '<article class="revision-card"><div class="revision-card__meta"><h3>Version ' +
              esc(entry.version) +
              ' <span class="badge">' +
              esc(formatDate(entry.savedAt)) +
              '</span></h3><p>Saved by ' +
              esc(entry.savedBy || "Someone") +
              " · " +
              esc(new Date(entry.savedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })) +
              "</p>" +
              (entry.note ? '<p class="note">“' + esc(entry.note) + "”</p>" : "") +
              '</div><div class="revision-card__actions"><button class="btn btn--ghost btn--small" type="button" data-action="history-view" data-revision="' +
              esc(entry.id) +
              '">Preview</button><button class="btn btn--soft btn--small" type="button" data-action="history-restore" data-revision="' +
              esc(entry.id) +
              '" data-version="' +
              esc(entry.version) +
              '">Restore</button></div></article>'
          )
          .join("")
      : '<p class="empty-note">No saved versions yet. The first save will appear here.</p>';

    root.innerHTML =
      '<section class="panel"><div class="panel__head"><div><h2>Every save, kept</h2><p>The studio keeps the last 60 versions. Restoring an old one creates a new version, so nothing is ever lost.</p></div><button class="btn btn--ghost btn--small" type="button" data-action="history-refresh"><svg class="icon" aria-hidden="true"><use href="#i-clock"/></svg> Refresh</button></div><p class="hint" style="margin-bottom:14px">Current version: <strong>v' +
      esc(E.state.version) +
      "</strong></p><div class=\"revision-list\">" +
      cards +
      "</div></section>";
  }

  async function viewRevision(id) {
    try {
      const data = await A.api("/api/revisions/" + encodeURIComponent(id));
      A.openModal({
        title: "Version " + data.revision.version,
        body: '<pre class="revision-pre">' + esc(JSON.stringify(data.content, null, 2)) + "</pre>",
        wide: true,
        footer:
          '<button class="btn btn--ghost" type="button" data-modal-close>Close</button><button class="btn btn--primary" type="button" data-restore-from-modal="' +
          esc(id) +
          '" data-version="' +
          esc(data.revision.version) +
          '">Restore this version</button>',
        onMount: (_body, foot) => {
          const restore = A.$("[data-restore-from-modal]", foot);
          restore.addEventListener("click", () => {
            A.closeModal();
            restoreRevision(id, data.revision.version);
          });
        }
      });
    } catch (error) {
      A.toast(error.message, true);
    }
  }

  async function restoreRevision(id, version) {
    const ok = await A.confirmDialog({
      title: "Restore version " + version + "?",
      message: "This replaces the current content with version " + version + ". It will be saved as a brand-new version, so the current version stays in the history.",
      confirmLabel: "Restore this version",
      danger: false
    });
    if (!ok) return;
    try {
      const result = await A.api("/api/revisions/" + encodeURIComponent(id) + "/restore", {
        method: "POST",
        body: {}
      });
      E.applyContent(result.content);
      if (E.notifyEmbedded) E.notifyEmbedded(result.content);
      A.toast("Version restored and saved as v" + result.content.version + ".");
      E.rerender(false);
    } catch (error) {
      A.toast(error.message, true);
    }
  }

  /* ---------------------------------------------------------- restaurant reset */

  async function resetRestaurants() {
    const content = E.state.content;
    const places = content.explore.places;
    const count = places.filter((place) => place.category === "restaurants").length;
    const ok = await A.confirmDialog({
      title: "Reset the restaurant section?",
      message:
        "This replaces the big review, the short reviews and " +
        count +
        " restaurant place" +
        (count === 1 ? "" : "s") +
        " with the three editable example tables. The previous version stays in History after you save.",
      confirmLabel: "Reset to template"
    });
    if (!ok) return;

    const template = clone(RESTAURANT_TEMPLATE);

    for (let index = places.length - 1; index >= 0; index -= 1) {
      if (places[index].category === "restaurants") places.splice(index, 1);
    }
    template.places.forEach((place) => {
      const existing = places.findIndex((entry) => entry.id === place.id);
      if (existing >= 0) places.splice(existing, 1);
    });
    places.unshift(...template.places);

    content.restaurants.feature = template.feature;
    content.restaurants.reviews = template.reviews;
    content.restaurants.noteHtml = template.noteHtml;
    content.restaurants.emptyTitle = template.emptyTitle;
    content.restaurants.emptyCopy = template.emptyCopy;
    content.restaurants.emptyCtaLabel = template.emptyCtaLabel;
    content.restaurants.emptyCtaHref = template.emptyCtaHref;

    selectedPlaceId = template.places[0].id;

    const category = (content.categories.items || []).find(
      (item) => item.filter === "restaurants"
    );
    if (category) {
      category.href = "#restaurants";
      category.meta = "3 honest reviews";
    }

    E.markDirty();
    E.rerender();
    A.toast("Restaurant template restored. Save to publish — History keeps the previous version.");
  }

  function addRestaurant() {
    const content = E.state.content;
    const places = content.explore.places;
    const id = uniquePlaceId("new-restaurant");
    const place = {
      id,
      name: "New restaurant",
      category: "restaurants",
      location: "Switzerland",
      rating: 0,
      reviews: 0,
      price: "",
      image: "",
      alt: "",
      blurb: "",
      desc: "",
      best: "",
      getting: "",
      budget: "",
      tags: [],
      badge: "",
      hidden: false,
      review: { score: "", quote: "", text: "" }
    };
    places.unshift(place);
    content.restaurants.reviews.push({
      placeId: id,
      name: "New restaurant",
      score: "",
      location: "",
      meta: "",
      stars: 0,
      ctaLabel: "Read the review",
      quote: ""
    });
    selectedPlaceId = id;
    E.markDirty();
    E.rerender();
    A.toast("Restaurant added. Edit the card here, or open Places to fill in the full entry.");
  }

  /* -------------------------------------------------------------- place actions */

  function uniquePlaceId(base) {
    const places = E.state.content.explore.places;
    let candidate = A.slugify(base) || "new-place";
    if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(candidate)) candidate = "new-place";
    let counter = 2;
    while (places.some((place) => place.id === candidate)) {
      candidate = (A.slugify(base) || "new-place").slice(0, 56) + "-" + counter;
      counter += 1;
    }
    return candidate;
  }

  function addPlace() {
    const places = E.state.content.explore.places;
    const labels = E.state.content.explore.categoryLabels || {};
    const category = Object.keys(labels)[0] || "attractions";
    const place = {
      id: uniquePlaceId("new-place"),
      name: "New place",
      category,
      location: "Switzerland",
      rating: 0,
      reviews: 0,
      price: "",
      image: "",
      alt: "",
      blurb: "",
      desc: "",
      best: "",
      getting: "",
      budget: "",
      tags: [],
      badge: "",
      hidden: false
    };
    places.push(place);
    selectedPlaceId = place.id;
    E.markDirty();
    E.rerender();
    A.toast("New place added. Give it a name, then save.");
  }

  function duplicatePlace(id) {
    const places = E.state.content.explore.places;
    const index = places.findIndex((place) => place.id === id);
    if (index < 0) return;
    const copy = clone(places[index]);
    copy.id = uniquePlaceId((places[index].id || "place") + "-copy");
    copy.name = (places[index].name || "Untitled place") + " copy";
    copy.hidden = true;
    places.splice(index + 1, 0, copy);
    selectedPlaceId = copy.id;
    E.markDirty();
    E.rerender();
    A.toast("Place duplicated and hidden. Edit it, then show it when ready.");
  }

  function movePlace(id, direction) {
    const places = E.state.content.explore.places;
    const index = places.findIndex((place) => place.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= places.length) return;
    const place = places.splice(index, 1)[0];
    places.splice(target, 0, place);
    E.markDirty();
    E.rerender();
  }

  async function removePlace(id) {
    const places = E.state.content.explore.places;
    const place = places.find((item) => item.id === id);
    if (!place) return;
    const ok = await A.confirmDialog({
      title: "Delete this place?",
      message: "“" + (place.name || "Untitled place") + "” will disappear from the guide. You can restore an earlier version from History.",
      confirmLabel: "Delete place"
    });
    if (!ok) return;
    const index = places.findIndex((item) => item.id === id);
    places.splice(index, 1);
    selectedPlaceId = places[Math.min(index, places.length - 1)] ? places[Math.min(index, places.length - 1)].id : null;
    E.markDirty();
    E.rerender();
    A.toast("Place deleted.");
  }

  /* ---------------------------------------------------------------- dispatch */

  V.render = function render(sectionId, root) {
    switch (sectionId) {
      case "site":
        renderSite(root);
        break;
      case "categories":
        renderCategories(root);
        break;
      case "places":
        renderPlaces(root);
        break;
      case "restaurants":
        renderRestaurants(root);
        break;
      case "transport":
        renderTransport(root);
        break;
      case "culture":
        renderCulture(root);
        break;
      case "others":
        renderOthers(root);
        break;
      case "seasons":
        renderSeasons(root);
        break;
      case "footer":
        renderFooter(root);
        break;
      case "ui":
        renderUi(root);
        break;
      case "team":
        renderTeam(root);
        break;
      case "history":
        renderHistory(root);
        break;
      default:
        renderSite(root);
    }
  };

  V.afterInput = function afterInput(sectionId, path, target) {
    if (sectionId !== "places") return;
    if (path[0] !== "explore" || path[1] !== "places" || typeof path[2] !== "number") return;
    if (["name", "category", "location", "hidden"].includes(path[3])) syncPlaceList();
    if (path[3] === "id" && target) target.value = A.slugify(target.value);
  };

  V.afterSave = function afterSave() {
    if (E.state.section === "history") loadHistory();
  };

  V.handleAction = function handleAction(action, button) {
    if (action === "restaurants-reset") {
      resetRestaurants();
      return true;
    }
    if (action === "restaurants-add") {
      addRestaurant();
      return true;
    }
    if (action === "place-select") {
      selectedPlaceId = button.dataset.placeId;
      E.rerender();
      return true;
    }
    if (action === "place-add") {
      addPlace();
      return true;
    }
    if (action === "place-duplicate") {
      duplicatePlace(button.dataset.placeId);
      return true;
    }
    if (action === "place-remove") {
      removePlace(button.dataset.placeId);
      return true;
    }
    if (action === "place-up") {
      movePlace(button.dataset.placeId, -1);
      return true;
    }
    if (action === "place-down") {
      movePlace(button.dataset.placeId, 1);
      return true;
    }
    if (action === "team-refresh") {
      teamUsers = null;
      loadTeam();
      return true;
    }
    if (action === "team-name") {
      const user = (teamUsers.users || []).find((entry) => entry.id === button.dataset.userId);
      if (user) openNameModal(user);
      return true;
    }
    if (action === "team-password") {
      const user = (teamUsers.users || []).find((entry) => entry.id === button.dataset.userId);
      if (!user) return true;
      if (user.id === E.state.user.id) openPasswordModal();
      else openResetPassword(user);
      return true;
    }
    if (action === "team-remove") {
      const user = (teamUsers.users || []).find((entry) => entry.id === button.dataset.userId);
      if (user) removeUser(user);
      return true;
    }
    if (action === "history-refresh") {
      loadHistory();
      return true;
    }
    if (action === "history-view") {
      viewRevision(button.dataset.revision);
      return true;
    }
    if (action === "history-restore") {
      restoreRevision(button.dataset.revision, button.dataset.version);
      return true;
    }
    return false;
  };
})();
