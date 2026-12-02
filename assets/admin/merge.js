/* Alpenglow Studio — three-way merge for content saved by two people.
   The editor keeps the version it started from, the edited version, and the
   newest version from GitHub. This file combines them field by field, keeps
   list items matched by stable keys, and reports only the places where both
   people changed the same thing. */
(function () {
  "use strict";

  const A = (window.Alpenglow = window.Alpenglow || {});

  const FIELD_LABELS = {
    site: "Site & hero",
    nav: "Navigation",
    links: "Links",
    mobileNav: "Phone menu",
    hero: "Hero",
    actions: "Buttons",
    stats: "Stats",
    marquee: "Marquee",
    categories: "Categories",
    items: "Items",
    explore: "Places",
    places: "Places",
    restaurants: "Eat & drink",
    reviews: "Reviews",
    transport: "Getting around",
    routes: "Scenic routes",
    passes: "Travel passes",
    culture: "Parks & museums",
    cards: "Cards",
    others: "More ideas",
    seasons: "When to go",
    footer: "Footer",
    columns: "Columns",
    credits: "Photo credits",
    ui: "Interface",
    title: "Title",
    titleHtml: "Title",
    eyebrow: "Eyebrow",
    copy: "Text",
    description: "Description",
    name: "Name",
    location: "Location",
    category: "Category",
    rating: "Rating",
    price: "Price",
    priceNote: "Price note",
    image: "Photo",
    alt: "Alt text",
    blurb: "Summary",
    desc: "Description",
    best: "Best time",
    getting: "Getting there",
    budget: "Budget",
    tags: "Tags",
    badge: "Badge",
    hidden: "Hidden",
    id: "ID",
    placeId: "Place",
    score: "Score",
    meta: "Meta",
    quote: "Quote",
    stars: "Stars",
    ctaLabel: "Button label",
    ctaFilter: "Button filter",
    filter: "Filter",
    href: "Link",
    label: "Label",
    value: "Value",
    key: "Key",
    months: "Months",
    chip: "Chip",
    facts: "Facts",
    tip: "Tip",
    artist: "Artist",
    license: "License",
    url: "URL",
    tag: "Tag",
    wide: "Wide",
    icon: "Icon",
    route: "Route",
    time: "Time",
    feature: "Feature",
    style: "Style",
    newsletter: "Newsletter",
    note: "Note",
    placeholder: "Placeholder",
    action: "Action",
    text: "Text",
    heading: "Heading"
  };

  const IDENTITY_KEYS = {
    "explore.places": "id",
    "restaurants.reviews": "placeId",
    "seasons.items": "key",
    "footer.credits": "url"
  };

  const GENERIC_KEYS = [
    "id",
    "key",
    "placeId",
    "slug",
    "url",
    "href",
    "filter",
    "label",
    "title",
    "route",
    "name",
    "titleHtml",
    "ctaLabel"
  ];

  function clone(value) {
    if (value === undefined) return undefined;
    return JSON.parse(JSON.stringify(value));
  }

  function isPlainObject(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  function isPrimitive(value) {
    return (
      value === null ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    );
  }

  function pathKey(path) {
    return JSON.stringify(path);
  }

  function deepEqual(a, b) {
    if (a === b) return true;
    if (typeof a !== typeof b) return false;
    if (a === null || b === null) return false;
    if (typeof a !== "object") return false;

    if (Array.isArray(a) || Array.isArray(b)) {
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
        return false;
      }
      for (let index = 0; index < a.length; index += 1) {
        if (!deepEqual(a[index], b[index])) return false;
      }
      return true;
    }

    const aKeys = Object.keys(a);
    const bKeys = Object.keys(b);
    if (aKeys.length !== bKeys.length) return false;
    for (const key of aKeys) {
      if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
      if (!deepEqual(a[key], b[key])) return false;
    }
    return true;
  }

  function sameOrder(a, b) {
    if (a.length !== b.length) return false;
    for (let index = 0; index < a.length; index += 1) {
      if (a[index] !== b[index]) return false;
    }
    return true;
  }

  function humanize(value) {
    return String(value || "")
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/[-_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^./, (char) => char.toUpperCase());
  }

  function itemDisplay(item) {
    if (!isPlainObject(item)) return "";
    for (const key of ["name", "title", "label", "route"]) {
      const value = item[key];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
    if (typeof item.titleHtml === "string") {
      const text = item.titleHtml
        .replace(/<[^>]*>/g, "")
        .replace(/\s+/g, " ")
        .trim();
      if (text) return text;
    }
    return "";
  }

  function labelFor(path, context) {
    if (!path.length) return "Content";
    const parts = [];
    const prefix = [];
    path.forEach((segment) => {
      prefix.push(segment);
      const text = String(segment);
      if (text.charAt(0) === "#") {
        const hint = context.labels.get(pathKey(prefix));
        if (hint) {
          parts.push(hint);
        } else {
          const raw = text.slice(1);
          const equals = raw.indexOf("=");
          parts.push(humanize(equals >= 0 ? raw.slice(equals + 1) : raw));
        }
      } else {
        parts.push(FIELD_LABELS[text] || humanize(text));
      }
    });
    return parts
      .filter((part, index) => index === 0 || part !== parts[index - 1])
      .join(" → ");
  }

  function resolveConflict(context, path, kind, base, mine, theirs) {
    const key = pathKey(path) + "|" + kind;
    const choice = context.choices[key];
    if (choice === "mine" || choice === "theirs") return choice;

    if (!context.seen.has(key)) {
      context.seen.add(key);
      context.conflicts.push({
        key,
        kind,
        path: path.slice(),
        label: labelFor(path, context),
        base: clone(base),
        mine: clone(mine),
        theirs: clone(theirs)
      });
    }
    return "mine";
  }

  function itemKey(item, keyName) {
    if (!isPlainObject(item)) return "";
    const value = item[keyName];
    if (value === undefined || value === null) return "";
    return String(value);
  }

  function usableKey(lists, key) {
    const filled = lists.every((list) =>
      list.every((item) => {
        const value = item[key];
        return (
          (typeof value === "string" && value.trim()) ||
          typeof value === "number"
        );
      })
    );
    if (!filled) return false;

    return lists.every((list) => {
      const values = list.map((item) => String(item[key]));
      return new Set(values).size === values.length;
    });
  }

  function findIdentityKey(path, base, mine, theirs) {
    const lists = [base, mine, theirs].filter(Array.isArray);
    if (!lists.length) return "";
    if (!lists.every((list) => list.every(isPlainObject))) return "";

    const tail = path
      .filter((segment) => String(segment).charAt(0) !== "#")
      .slice(-2)
      .join(".");
    const preferred = IDENTITY_KEYS[tail];
    if (preferred && usableKey(lists, preferred)) return preferred;

    for (const key of GENERIC_KEYS) {
      if (key === preferred) continue;
      if (usableKey(lists, key)) return key;
    }

    return "";
  }

  function toMap(list, keyName) {
    const map = new Map();
    list.forEach((item) => {
      const key = itemKey(item, keyName);
      if (key && !map.has(key)) map.set(key, item);
    });
    return map;
  }

  function insertMissing(result, source) {
    source.forEach((key, index) => {
      if (result.indexOf(key) !== -1) return;

      let placed = false;
      for (let before = index - 1; before >= 0; before -= 1) {
        const at = result.indexOf(source[before]);
        if (at !== -1) {
          result.splice(at + 1, 0, key);
          placed = true;
          break;
        }
      }
      if (placed) return;

      for (let after = index + 1; after < source.length; after += 1) {
        const at = result.indexOf(source[after]);
        if (at !== -1) {
          result.splice(at, 0, key);
          placed = true;
          break;
        }
      }
      if (!placed) result.push(key);
    });
  }

  function orderKeys(base, mine, theirs, included, keyName) {
    const keysOf = (list) =>
      list
        .map((item) => itemKey(item, keyName))
        .filter((key) => key && included.has(key));
    const baseKeys = keysOf(base);
    const mineKeys = keysOf(mine);
    const theirsKeys = keysOf(theirs);
    const shared = (list, other, third) =>
      list.filter((key) => other.indexOf(key) !== -1 && third.indexOf(key) !== -1);
    const baseCommon = shared(baseKeys, mineKeys, theirsKeys);
    const mineCommon = shared(mineKeys, baseKeys, theirsKeys);
    const theirsCommon = shared(theirsKeys, baseKeys, mineKeys);
    const mineReordered = !sameOrder(mineCommon, baseCommon);
    const theirsReordered = !sameOrder(theirsCommon, baseCommon);

    let skeleton;
    if (mineReordered && !theirsReordered) skeleton = mineKeys;
    else if (theirsReordered && !mineReordered) skeleton = theirsKeys;
    else if (!mineReordered && !theirsReordered) skeleton = baseKeys;
    else skeleton = theirsKeys;

    const result = skeleton.slice();
    insertMissing(result, mineKeys);
    insertMissing(result, theirsKeys);
    return result;
  }

  function mergeKeyedArray(base, mine, theirs, path, context, keyName) {
    const baseMap = toMap(base, keyName);
    const mineMap = toMap(mine, keyName);
    const theirsMap = toMap(theirs, keyName);
    const keys = [];
    const addKey = (key) => {
      if (key && keys.indexOf(key) === -1) keys.push(key);
    };
    base.forEach((item) => addKey(itemKey(item, keyName)));
    mine.forEach((item) => addKey(itemKey(item, keyName)));
    theirs.forEach((item) => addKey(itemKey(item, keyName)));

    const included = new Map();

    keys.forEach((key) => {
      const hasBase = baseMap.has(key);
      const hasMine = mineMap.has(key);
      const hasTheirs = theirsMap.has(key);
      const baseItem = baseMap.get(key);
      const mineItem = mineMap.get(key);
      const theirsItem = theirsMap.get(key);
      const itemPath = path.concat("#" + keyName + "=" + key);
      const labelItem = baseItem || theirsItem || mineItem;
      if (labelItem) {
        context.labels.set(pathKey(itemPath), itemDisplay(labelItem) || key);
      }

      if (!hasMine && !hasTheirs) return;

      if (!hasMine) {
        if (!hasBase) {
          included.set(key, clone(theirsItem));
          return;
        }
        if (deepEqual(theirsItem, baseItem)) return;
        const choice = resolveConflict(
          context,
          itemPath,
          "removed-here",
          baseItem,
          undefined,
          theirsItem
        );
        if (choice === "theirs") included.set(key, clone(theirsItem));
        return;
      }

      if (!hasTheirs) {
        if (!hasBase) {
          included.set(key, clone(mineItem));
          return;
        }
        if (deepEqual(mineItem, baseItem)) return;
        const choice = resolveConflict(
          context,
          itemPath,
          "removed-latest",
          baseItem,
          mineItem,
          undefined
        );
        if (choice === "mine") included.set(key, clone(mineItem));
        return;
      }

      included.set(
        key,
        mergeValue(hasBase ? baseItem : undefined, mineItem, theirsItem, itemPath, context)
      );
    });

    return orderKeys(base, mine, theirs, included, keyName).map((key) =>
      included.get(key)
    );
  }

  function mergePrimitiveArray(base, mine, theirs) {
    const baseSet = new Set(base);
    const mineSet = new Set(mine);
    const theirsSet = new Set(theirs);
    const removedByMine = new Set(base.filter((value) => !mineSet.has(value)));

    let result = theirs.filter((value) => !removedByMine.has(value));
    const allowed = new Set(result);
    const baseCommon = base.filter(
      (value) => mineSet.has(value) && theirsSet.has(value)
    );
    const mineCommon = mine.filter(
      (value) => baseSet.has(value) && theirsSet.has(value)
    );
    const theirsCommon = theirs.filter(
      (value) => baseSet.has(value) && mineSet.has(value)
    );
    const mineReordered = !sameOrder(mineCommon, baseCommon);
    const theirsReordered = !sameOrder(theirsCommon, baseCommon);

    if (mineReordered && !theirsReordered) {
      const ordered = mine.filter((value) => allowed.has(value));
      theirs.forEach((value) => {
        if (allowed.has(value) && ordered.indexOf(value) === -1) ordered.push(value);
      });
      result = ordered;
    }

    mine.forEach((value) => {
      if (!baseSet.has(value) && result.indexOf(value) === -1) result.push(value);
    });
    return result;
  }

  function mergeIndexArray(base, mine, theirs, path, context) {
    if (mine.length === theirs.length) {
      return mine.map((item, index) =>
        mergeValue(
          base[index],
          item,
          theirs[index],
          path.concat(String(index)),
          context
        )
      );
    }

    const choice = resolveConflict(context, path, "changed", base, mine, theirs);
    return clone(choice === "theirs" ? theirs : mine);
  }

  function mergeArray(base, mine, theirs, path, context) {
    const keyName = findIdentityKey(path, base, mine, theirs);
    if (keyName) {
      return mergeKeyedArray(base, mine, theirs, path, context, keyName);
    }

    if (
      base.every(isPrimitive) &&
      mine.every(isPrimitive) &&
      theirs.every(isPrimitive)
    ) {
      return mergePrimitiveArray(base, mine, theirs);
    }

    return mergeIndexArray(base, mine, theirs, path, context);
  }

  function mergeObject(base, mine, theirs, path, context) {
    const result = {};
    const keys = [];
    const addKey = (key) => {
      if (keys.indexOf(key) === -1) keys.push(key);
    };
    Object.keys(mine).forEach(addKey);
    Object.keys(theirs).forEach(addKey);
    Object.keys(base).forEach(addKey);

    keys.forEach((key) => {
      const hasBase = Object.prototype.hasOwnProperty.call(base, key);
      const hasMine = Object.prototype.hasOwnProperty.call(mine, key);
      const hasTheirs = Object.prototype.hasOwnProperty.call(theirs, key);
      const fieldPath = path.concat(key);

      if (!hasMine && !hasTheirs) return;

      if (!hasMine) {
        if (!hasBase) {
          result[key] = clone(theirs[key]);
          return;
        }
        if (deepEqual(theirs[key], base[key])) return;
        const choice = resolveConflict(
          context,
          fieldPath,
          "removed-here",
          base[key],
          undefined,
          theirs[key]
        );
        if (choice === "theirs") result[key] = clone(theirs[key]);
        return;
      }

      if (!hasTheirs) {
        if (!hasBase) {
          result[key] = clone(mine[key]);
          return;
        }
        if (deepEqual(mine[key], base[key])) return;
        const choice = resolveConflict(
          context,
          fieldPath,
          "removed-latest",
          base[key],
          mine[key],
          undefined
        );
        if (choice === "mine") result[key] = clone(mine[key]);
        return;
      }

      const merged = mergeValue(
        hasBase ? base[key] : undefined,
        mine[key],
        theirs[key],
        fieldPath,
        context
      );
      if (merged !== undefined) result[key] = merged;
    });

    return result;
  }

  function mergeValue(base, mine, theirs, path, context) {
    if (deepEqual(mine, theirs)) return clone(mine);
    if (deepEqual(base, mine)) return clone(theirs);
    if (deepEqual(base, theirs)) return clone(mine);

    if (isPlainObject(mine) && isPlainObject(theirs)) {
      return mergeObject(
        isPlainObject(base) ? base : {},
        mine,
        theirs,
        path,
        context
      );
    }

    if (Array.isArray(mine) && Array.isArray(theirs)) {
      return mergeArray(Array.isArray(base) ? base : [], mine, theirs, path, context);
    }

    const choice = resolveConflict(context, path, "changed", base, mine, theirs);
    return clone(choice === "theirs" ? theirs : mine);
  }

  function threeWay(base, mine, theirs, options) {
    const settings = options || {};
    const context = {
      choices: settings.choices || {},
      conflicts: [],
      labels: new Map(),
      seen: new Set()
    };
    const content = mergeValue(base, mine, theirs, [], context);
    return { content, conflicts: context.conflicts };
  }

  A.Merge = {
    threeWay,
    deepEqual
  };
})();
