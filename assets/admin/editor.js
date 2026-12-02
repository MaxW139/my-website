/* Alpenglow Studio — content model, fields, lists and live preview. */
(function () {
  "use strict";

  const A = window.Alpenglow;
  const E = (A.Editor = {});
  const { esc, $, $$, clone, pathKey, decodePath, getAt, setAt } = A;

  const state = {
    content: null,
    saved: null,
    version: 1,
    commitSha: "",
    user: null,
    section: "site",
    saving: false,
    merging: false,
    dirty: false,
    listSchemas: new Map(),
    pendingUploads: new Map(),
    imagePreviews: new Map(),
    previewOn: !window.matchMedia("(max-width: 1180px)").matches,
    previewTimer: null,
    initialized: false
  };

  E.state = state;

  function editorEl() {
    return $("#editor");
  }

  /* ------------------------------------------------------------------ fields */

  function optionList(field) {
    const options = typeof field.options === "function" ? field.options(state.content) : field.options;
    return (options || []).map((option) => {
      if (typeof option === "string") return { value: option, label: option };
      return option;
    });
  }

  function fieldShell(field, control, extraClass) {
    const full = field.full || field.type === "list" || field.type === "image";
    const classes = ["field"];
    if (full) classes.push("field--full");
    if (extraClass) classes.push(extraClass);
    const label = field.label
      ? "<span>" + esc(field.label) + "</span>"
      : '<span class="sr-only">' + esc(field.key || "Field") + "</span>";
    const hint = field.hint ? '<p class="hint">' + esc(field.hint) + "</p>" : "";
    return (
      '<div class="' +
      classes.join(" ") +
      '">' +
      label +
      control +
      hint +
      "</div>"
    );
  }

  function inputAttrs(path, field) {
    const attrs = ['data-path="' + esc(pathKey(path)) + '"'];
    if (field.placeholder) attrs.push('placeholder="' + esc(field.placeholder) + '"');
    if (field.maxlength) attrs.push('maxlength="' + Number(field.maxlength) + '"');
    if (field.readonly) attrs.push("readonly");
    return attrs.join(" ");
  }

  function renderField(field, value, path) {
    if (!field || !field.type) return "";

    if (field.type === "divider") {
      return '<div class="section-divider">' + esc(field.label || "") + "</div>";
    }

    if (field.type === "list") {
      return renderList(field, Array.isArray(value) ? value : [], path);
    }

    if (field.type === "image") {
      return imageField(field, value, path);
    }

    if (field.type === "checkbox") {
      return fieldShell(
        field,
        '<label class="check"><input type="checkbox" data-path="' +
          esc(pathKey(path)) +
          '"' +
          (value ? " checked" : "") +
          "> <span>" +
          esc(field.checkLabel || field.label || "On") +
          "</span></label>"
      );
    }

    if (field.type === "select") {
      const options = optionList(field);
      const selectedValue = value == null ? "" : String(value);
      const optionHtml = options
        .map(
          (option) =>
            '<option value="' +
            esc(option.value) +
            '"' +
            (String(option.value) === selectedValue ? " selected" : "") +
            ">" +
            esc(option.label) +
            "</option>"
        )
        .join("");
      return fieldShell(
        field,
        '<select data-path="' +
          esc(pathKey(path)) +
          '">' +
          (field.allowBlank ? '<option value="">' + esc(field.blankLabel || "None") + "</option>" : "") +
          optionHtml +
          "</select>"
      );
    }

    if (field.type === "textarea" || field.type === "html") {
      return fieldShell(
        field,
        '<textarea data-path="' +
          esc(pathKey(path)) +
          '"' +
          (field.rows ? ' rows="' + Number(field.rows) + '"' : "") +
          (field.placeholder ? ' placeholder="' + esc(field.placeholder) + '"' : "") +
          ">" +
          esc(value) +
          "</textarea>"
      );
    }

    if (field.type === "number") {
      return fieldShell(
        field,
        '<input type="number" data-number="1" data-path="' +
          esc(pathKey(path)) +
          '" value="' +
          esc(value == null ? "" : value) +
          '"' +
          (field.min != null ? ' min="' + esc(field.min) + '"' : "") +
          (field.max != null ? ' max="' + esc(field.max) + '"' : "") +
          (field.step != null ? ' step="' + esc(field.step) + '"' : "") +
          ">"
      );
    }

    const type = field.type === "url" ? "url" : field.type === "email" ? "email" : "text";
    return fieldShell(
      field,
      '<input type="' +
        type +
        '" ' +
        inputAttrs(path, field) +
        ' value="' +
        esc(value == null ? "" : value) +
        '">'
    );
  }

  function renderFields(data, fields, basePath) {
    const html = (fields || [])
      .map((field) => {
        if (!field) return "";
        if (field.type === "divider") return renderField(field, null, basePath);
        return renderField(field, getAt(data, [field.key]), basePath.concat(field.key));
      })
      .join("");
    return '<div class="fields-grid">' + html + "</div>";
  }

  E.renderFields = renderFields;

  E.renderField = renderField;

  /* ------------------------------------------------------------------- lists */

  function defaultForField(field) {
    if (Object.prototype.hasOwnProperty.call(field, "default")) return clone(field.default);
    switch (field.type) {
      case "number":
        return 0;
      case "checkbox":
        return false;
      case "list":
        return [];
      case "select":
        return (optionList(field)[0] || {}).value || "";
      default:
        return "";
    }
  }

  function blankItem(field) {
    if (field.blank) return clone(field.blank);
    if (field.itemType === "string") return "";
    const item = {};
    (field.fields || []).forEach((child) => {
      if (child.type === "divider") return;
      item[child.key] = defaultForField(child);
    });
    return item;
  }
  E.blankItem = blankItem;

  function itemTitle(field, item, index) {
    let title = "";
    if (typeof field.itemTitle === "function") {
      try {
        title = field.itemTitle(item, index);
      } catch (error) {
        title = "";
      }
    } else if (field.titleField) {
      title = getAt(item, field.titleField.split("."));
    } else if (item && typeof item === "object") {
      title = item.name || item.label || item.title || item.value || "";
    } else {
      title = item;
    }
    return String(title || field.singular || "Untitled").trim() || "Untitled";
  }

  function listAction(action, label, icon, listKey, index, extra) {
    return (
      '<button type="button" data-action="' +
      action +
      '" data-list="' +
      esc(listKey) +
      '" data-index="' +
      Number(index) +
      '" title="' +
      esc(label) +
      '" aria-label="' +
      esc(label) +
      '"' +
      (extra || "") +
      '><svg class="icon" aria-hidden="true"><use href="#i-' +
      icon +
      '"/></svg></button>'
    );
  }

  function renderList(field, items, path) {
    const listKey = pathKey(path);
    state.listSchemas.set(listKey, field);
    const isString = field.itemType === "string";
    const addLabel = field.addLabel || "Add " + (field.singular || "item");
    const nested = field.variant === "nested";
    const openItems = field.open !== false && (nested || items.length <= 2);

    let html =
      '<div class="repeater' +
      (nested ? " repeater--nested" : "") +
      '" data-repeater="' +
      esc(listKey) +
      '">' +
      '<div class="repeater__head"><h3>' +
      esc(field.label || "Items") +
      '</h3><button class="btn btn--soft btn--small" type="button" data-action="list-add" data-list="' +
      esc(listKey) +
      '"><svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg> ' +
      esc(addLabel) +
      "</button></div>";

    if (!items.length) {
      html += '<p class="empty-note">' + esc(field.empty || "Nothing here yet.") + "</p></div>";
      return html;
    }

    if (isString) {
      html += '<div class="string-list">';
      items.forEach((item, index) => {
        html +=
          '<div class="string-item">' +
          '<input type="text" data-path="' +
          esc(pathKey(path.concat(index))) +
          '" value="' +
          esc(item) +
          '" placeholder="' +
          esc(field.placeholder || "") +
          '">' +
          '<span class="string-item__actions">' +
          listAction("list-up", "Move up", "up", listKey, index) +
          listAction("list-down", "Move down", "down", listKey, index) +
          listAction("list-remove", "Remove", "trash", listKey, index, ' data-title="' + esc(item) + '"') +
          "</span></div>";
      });
      html += "</div></div>";
      return html;
    }

    if (nested) {
      html += '<div class="nested-list"><div class="nested-list__head"><h4>' + esc(field.label || "Items") + "</h4>";
      html +=
        '<button class="btn btn--soft btn--small" type="button" data-action="list-add" data-list="' +
        esc(listKey) +
        '"><svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg> ' +
        esc(addLabel) +
        "</button></div>";
      items.forEach((item, index) => {
        html +=
          '<div class="nested-item">' +
          '<div class="nested-item__actions">' +
          listAction("list-up", "Move up", "up", listKey, index) +
          listAction("list-down", "Move down", "down", listKey, index) +
          listAction("list-remove", "Remove", "trash", listKey, index, ' data-title="' + esc(itemTitle(field, item, index)) + '"') +
          "</div>" +
          renderFields(item, field.fields, path.concat(index)) +
          "</div>";
      });
      html += "</div></div>";
      return html;
    }

    items.forEach((item, index) => {
      const title = itemTitle(field, item, index);
      html +=
        '<details class="repeat-item"' +
        (openItems ? " open" : "") +
        '><summary><strong data-repeat-title>' +
        esc(title) +
        '</strong><span class="repeat-item__actions">' +
        listAction("list-up", "Move up", "up", listKey, index) +
        listAction("list-down", "Move down", "down", listKey, index) +
        listAction("list-duplicate", "Duplicate", "copy", listKey, index) +
        listAction("list-remove", "Remove", "trash", listKey, index, ' data-title="' + esc(title) + '"') +
        '</span></summary><div class="repeat-item__body">' +
        renderFields(item, field.fields, path.concat(index)) +
        "</div></details>";
    });

    html += "</div>";
    return html;
  }

  E.renderList = renderList;

  /* ------------------------------------------------------------------ images */

  function previewSrc(value) {
    if (!value) return "";
    return state.imagePreviews.get(value) || A.imageSrc(value);
  }

  function imageField(field, value, path) {
    const key = pathKey(path);
    const source = value ? previewSrc(value) : "";
    const preview = source
      ? '<img src="' + esc(source) + '" alt="">'
      : '<span class="image-empty">No image</span>';
    return (
      '<div class="field field--full">' +
      '<span>' +
      esc(field.label || "Photo") +
      "</span>" +
      '<div class="image-field" data-image-field data-path-key="' +
      esc(key) +
      '"><div class="image-field__preview" data-image-preview>' +
      preview +
      '</div><div class="image-field__body">' +
      '<input type="text" data-path="' +
      esc(key) +
      '" data-image-input value="' +
      esc(value == null ? "" : value) +
      '" placeholder="assets/img/photo.jpg" spellcheck="false">' +
      '<div class="field-row">' +
      '<button class="btn btn--soft btn--small" type="button" data-action="pick-image" data-path="' +
      esc(key) +
      '"><svg class="icon" aria-hidden="true"><use href="#i-image"/></svg> Choose photo</button>' +
      '<button class="btn btn--ghost btn--small" type="button" data-action="clear-image" data-path="' +
      esc(key) +
      '">Clear</button>' +
      "</div>" +
      '<p class="hint">' +
      esc(field.hint || "Choose a photo from the library or upload a new one. JPG, PNG, WebP or GIF.") +
      "</p></div></div></div>"
    );
  }

  E.imageField = imageField;

  function updateImageField(path, value) {
    const key = pathKey(path);
    $$("[data-image-field]").forEach((wrapper) => {
      if (wrapper.dataset.pathKey !== key) return;
      const input = $("[data-image-input]", wrapper);
      if (input) input.value = value || "";
      const preview = $("[data-image-preview]", wrapper);
      if (!preview) return;
      if (value) {
        preview.innerHTML = '<img src="' + esc(previewSrc(value)) + '" alt="">';
      } else {
        preview.innerHTML = '<span class="image-empty">No image</span>';
      }
    });
  }
  E.updateImageField = updateImageField;

  function refreshImagePreviews() {
    $$("[data-image-field]").forEach((wrapper) => {
      const input = $("[data-image-input]", wrapper);
      const preview = $("[data-image-preview]", wrapper);
      if (!input || !preview) return;
      const value = input.value;
      preview.innerHTML = value
        ? '<img src="' + esc(previewSrc(value)) + '" alt="">'
        : '<span class="image-empty">No image</span>';
    });
  }

  function applyImage(path, value) {
    setAt(state.content, path, value);
    updateImageField(path, value);
    markDirty();
  }
  E.applyImage = applyImage;

  function addPendingUpload(upload) {
    if (!upload || !upload.path) return;
    state.pendingUploads.set(upload.path, upload);
    if (upload.objectUrl) state.imagePreviews.set(upload.path, upload.objectUrl);
  }
  E.addPendingUpload = addPendingUpload;

  function collectPendingUploads(content) {
    const used = new Set();
    const walk = (value) => {
      if (typeof value === "string") {
        if (state.pendingUploads.has(value)) used.add(value);
        return;
      }
      if (Array.isArray(value)) {
        value.forEach(walk);
        return;
      }
      if (value && typeof value === "object") {
        Object.keys(value).forEach((key) => walk(value[key]));
      }
    };
    walk(content);
    return Array.from(used).map((path) => state.pendingUploads.get(path));
  }

  function clearPendingUploads() {
    state.imagePreviews.forEach((url) => {
      if (url && url.indexOf("blob:") === 0) URL.revokeObjectURL(url);
    });
    state.pendingUploads.clear();
    state.imagePreviews.clear();
  }
  E.clearPendingUploads = clearPendingUploads;

  function openImagePicker(path) {
    A.GitHub.listImages()
      .then((images) => {
        const grid = images.length
          ? '<div class="image-picker-grid">' +
            images
              .map(
                (image) =>
                  '<button type="button" data-pick-image="' +
                  esc(image.path) +
                  '" title="' +
                  esc(image.name) +
                  '"><img src="' +
                  esc(A.imageSrc(image.path)) +
                  '" alt="" loading="lazy"><span>' +
                  esc(image.name) +
                  "</span></button>"
              )
              .join("") +
            "</div>"
          : '<p class="empty-note">No photos found in the repository yet. Upload the first one below.</p>';

        const body =
          '<div class="upload-row"><div><strong>Add a new photo</strong><p>JPG, PNG or WebP up to 20 MB. Alpenglow resizes it to 1800px and saves it to the guide when you save.</p></div>' +
          '<button class="btn btn--primary btn--small" type="button" data-upload-image><svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg> Choose a photo</button>' +
          '<input type="file" accept="image/jpeg,image/png,image/webp" data-upload-input hidden></div>' +
          grid +
          '<p class="hint" style="margin-top:14px">Photos from Wikimedia Commons should keep their credit in the footer.</p>';

        A.openModal({
          title: "Choose a photo",
          body,
          wide: true,
          footer: '<button class="btn btn--ghost" type="button" data-modal-close>Cancel</button>',
          onMount: (modalBody) => {
            const uploadButton = $("[data-upload-image]", modalBody);
            const fileInput = $("[data-upload-input]", modalBody);

            modalBody.addEventListener("click", (event) => {
              const choice = event.target.closest("[data-pick-image]");
              if (!choice) return;
              applyImage(path, choice.dataset.pickImage);
              A.closeModal();
              A.toast("Photo updated. Remember to save.");
            });

            uploadButton.addEventListener("click", () => fileInput.click());
            fileInput.addEventListener("change", async () => {
              const file = fileInput.files && fileInput.files[0];
              if (!file) return;
              uploadButton.disabled = true;
              uploadButton.textContent = "Preparing…";
              try {
                const upload = await A.GitHub.prepareImage(file);
                addPendingUpload(upload);
                applyImage(path, upload.path);
                A.closeModal();
                A.toast("Photo ready. Save to publish it with the guide.");
              } catch (error) {
                uploadButton.disabled = false;
                uploadButton.textContent = "Choose a photo";
                A.toast(error.message, true);
              }
            });
          }
        });
      })
      .catch((error) => A.toast(error.message, true));
  }
  E.openImagePicker = openImagePicker;

  /* ------------------------------------------------------------ dirty / save */

  function isDirty() {
    if (!state.content || !state.saved) return false;
    return JSON.stringify(state.content) !== JSON.stringify(state.saved);
  }
  E.isDirty = isDirty;

  function refreshSaveState() {
    state.dirty = isDirty();
    const button = $("#save-content");
    const dot = $("#dirty-dot");
    const label = $("#save-state");
    const version = $("#version-label");
    if (button) button.disabled = !state.dirty || state.saving;
    if (dot) dot.classList.toggle("is-dirty", state.dirty);
    if (label) {
      label.textContent = state.saving
        ? "Saving changes…"
        : state.dirty
        ? "Unsaved changes"
        : "All changes saved";
      label.classList.toggle("is-dirty", state.dirty);
    }
    if (version) version.textContent = "v" + state.version;
  }
  E.refreshSaveState = refreshSaveState;

  function markDirty() {
    refreshSaveState();
    schedulePreview();
  }
  E.markDirty = markDirty;

  function applyContent(content) {
    state.content = content;
    state.saved = clone(content);
    state.version = Number(content.version) || 1;
    refreshSaveState();
    schedulePreview();
  }
  E.applyContent = applyContent;

  function notifyEmbedded(content) {
    if (window.parent === window) return;
    window.parent.postMessage({ type: "alpenglow:editor-saved", content }, window.location.origin);
  }
  E.notifyEmbedded = notifyEmbedded;

  async function loadFromServer() {
    const data = await A.GitHub.getContent();
    state.commitSha = data.commitSha;
    applyContent(data.content);
    notifyEmbedded(data.content);
    renderCurrentSection();
    return data.content;
  }
  E.loadFromServer = loadFromServer;

  async function savePrepared(content, note) {
    if (state.saving || !content) return null;

    state.saving = true;
    refreshSaveState();
    try {
      const result = await A.GitHub.saveContent({
        content,
        note,
        baseCommitSha: state.commitSha,
        user: state.user,
        uploads: collectPendingUploads(content)
      });

      state.content = result.content;
      state.saved = clone(result.content);
      state.version = Number(result.content.version) || state.version;
      state.commitSha = result.commitSha;
      clearPendingUploads();
      refreshImagePreviews();
      refreshSaveState();
      notifyEmbedded(result.content);
      schedulePreview();
      if (A.Views && A.Views.afterSave) A.Views.afterSave();
      return result;
    } catch (error) {
      if (error.status === 409) showConflict(error.message);
      else A.toast(error.message, true);
      throw error;
    } finally {
      state.saving = false;
      refreshSaveState();
    }
  }
  E.savePrepared = savePrepared;

  async function saveContent() {
    if (state.saving || !state.content) return;
    if (!state.dirty) {
      A.toast("There are no changes to save.");
      return;
    }

    const noteInput = $("#save-note");
    const note = noteInput ? noteInput.value.trim() : "";
    const next = clone(state.content);
    next.version = (Number(state.version) || 1) + 1;
    next.updatedAt = new Date().toISOString();
    next.updatedBy = state.user ? state.user.name || state.user.login : "Editor";

    try {
      await savePrepared(next, note);
      if (noteInput) noteInput.value = "";
      A.toast("Saved to GitHub. The public guide updates in about a minute.");
    } catch (error) {
      /* savePrepared already explained the problem. */
    }
  }
  E.saveContent = saveContent;

  function downloadDraft() {
    const blob = new Blob([JSON.stringify(state.content, null, 2) + "\n"], {
      type: "application/json"
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "alpenglow-draft-v" + state.version + ".json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  }

  function previewConflictValue(value) {
    if (value === undefined) {
      return '<span class="merge-removed">Removed</span>';
    }
    if (value === null || value === "") {
      return '<span class="merge-removed">Empty</span>';
    }
    if (typeof value === "string") {
      return esc(value.length > 220 ? value.slice(0, 220) + "…" : value);
    }
    if (typeof value === "number" || typeof value === "boolean") {
      return esc(String(value));
    }
    const json = JSON.stringify(value, null, 2);
    return (
      '<pre class="merge-json">' +
      esc(json.length > 360 ? json.slice(0, 360) + "…" : json) +
      "</pre>"
    );
  }

  function applyMergedContent(merged, latest) {
    state.content = merged;
    state.saved = clone(latest.content);
    state.version = Number(latest.content.version) || state.version;
    state.commitSha = latest.commitSha;
    refreshSaveState();
    renderCurrentSection();
    schedulePreview();
  }

  async function mergeLatest() {
    if (state.merging || !state.content || !state.saved) return;
    if (!A.Merge) {
      A.toast("The merge helper did not load. Reload the page and try again.", true);
      return;
    }

    state.merging = true;
    const button = $("[data-merge-changes]");
    if (button) {
      button.disabled = true;
      button.textContent = "Merging…";
    }
    const base = clone(state.saved);
    const mine = clone(state.content);

    try {
      const latest = await A.GitHub.getContent();
      const modal = $("#admin-modal");
      if (!modal || modal.hidden) return;
      const result = A.Merge.threeWay(base, mine, latest.content);
      if (result.conflicts.length) {
        showMergeConflicts(result, latest, base, mine);
      } else {
        showMergeReview(result.content, latest, 0);
      }
    } catch (error) {
      A.toast(error.message, true);
      if (button) {
        button.disabled = false;
        button.textContent = "Merge my changes";
      }
    } finally {
      state.merging = false;
    }
  }

  function showMergeConflicts(result, latest, base, mine) {
    const conflicts = result.conflicts;
    const cards = conflicts
      .map((conflict, index) => {
        const name = "merge-choice-" + index;
        return (
          '<section class="merge-conflict" data-conflict-index="' +
          index +
          '"><p class="merge-conflict__label">' +
          esc(conflict.label || "Content") +
          '</p><div class="merge-options">' +
          '<label class="merge-option"><input type="radio" name="' +
          name +
          '" value="mine"><span class="merge-option__head">Keep mine</span><span class="merge-option__value">' +
          previewConflictValue(conflict.mine) +
          "</span></label>" +
          '<label class="merge-option"><input type="radio" name="' +
          name +
          '" value="theirs"><span class="merge-option__head">Use latest</span><span class="merge-option__value">' +
          previewConflictValue(conflict.theirs) +
          "</span></label></div></section>"
        );
      })
      .join("");

    A.openModal({
      title: "Merge your changes",
      wide: true,
      body:
        '<p class="modal-copy">Everything that changed in only one place was combined automatically. <strong>' +
        conflicts.length +
        " field" +
        (conflicts.length === 1 ? "" : "s") +
        "</strong> changed in both versions. Choose what to keep for each one.</p>" +
        '<div class="merge-bulk"><button class="btn btn--ghost btn--small" type="button" data-merge-all="mine">Keep all mine</button><button class="btn btn--ghost btn--small" type="button" data-merge-all="theirs">Use latest for all</button></div>' +
        cards,
      footer:
        '<button class="btn btn--ghost" type="button" data-modal-close>Cancel</button>' +
        '<button class="btn btn--primary" type="button" data-merge-continue disabled>Choose ' +
        conflicts.length +
        " more</button>",
      onMount: (body, foot) => {
        const continueButton = $("[data-merge-continue]", foot);
        const choices = {};

        const update = () => {
          const answered = Object.keys(choices).length;
          continueButton.disabled = answered < conflicts.length;
          continueButton.textContent =
            answered < conflicts.length
              ? "Choose " + (conflicts.length - answered) + " more"
              : "Review merged version";
        };

        const select = (input) => {
          const card = input.closest("[data-conflict-index]");
          if (!card) return;
          const index = Number(card.dataset.conflictIndex);
          choices[index] = input.value;
          $$(".merge-option", card).forEach((option) => {
            option.classList.toggle("is-selected", option.contains(input));
          });
          card.classList.add("is-answered");
          update();
        };

        body.addEventListener("change", (event) => {
          const input = event.target.closest('input[type="radio"]');
          if (input) select(input);
        });

        body.addEventListener("click", (event) => {
          const bulk = event.target.closest("[data-merge-all]");
          if (!bulk) return;
          const value = bulk.dataset.mergeAll;
          conflicts.forEach((conflict, index) => {
            const input = $(
              'input[name="merge-choice-' + index + '"][value="' + value + '"]',
              body
            );
            if (input) select(input);
          });
        });

        continueButton.addEventListener("click", () => {
          const choiceMap = {};
          conflicts.forEach((conflict, index) => {
            choiceMap[conflict.key] = choices[index] === "theirs" ? "theirs" : "mine";
          });
          const final = A.Merge.threeWay(base, mine, latest.content, {
            choices: choiceMap
          });
          if (final.conflicts.length) {
            A.toast("Some conflicts still need a decision.", true);
            return;
          }
          A.closeModal();
          showMergeReview(final.content, latest, conflicts.length);
        });
      }
    });
  }

  function showMergeReview(merged, latest, conflictCount) {
    const changed = !A.Merge.deepEqual(merged, latest.content);
    A.openModal({
      title: conflictCount ? "Merged with your choices" : "Merged cleanly",
      body:
        '<p class="modal-copy">' +
        (conflictCount
          ? "Your decisions are applied and everything else was combined automatically."
          : "Your edits and the latest saved version were combined automatically.") +
        " Nothing has been saved yet.</p>" +
        '<p class="modal-copy" style="margin-top:10px">Review the merged guide, then save it as the next version. The other editor’s work stays in the history.</p>' +
        (changed
          ? ""
          : '<p class="modal-copy" style="margin-top:10px"><strong>Your changes are already in the latest version.</strong> There is nothing new to save.</p>'),
      footer:
        '<button class="btn btn--ghost" type="button" data-modal-close>Cancel</button>' +
        '<button class="btn btn--ghost" type="button" data-merge-review>Review in editor</button>' +
        (changed
          ? '<button class="btn btn--primary" type="button" data-merge-save>Save merged version</button>'
          : ""),
      onMount: (_body, foot) => {
        $("[data-merge-review]", foot).addEventListener("click", () => {
          A.closeModal();
          applyMergedContent(merged, latest);
          A.toast("Merged. Review the result, then save when you’re ready.");
        });
        const save = $("[data-merge-save]", foot);
        if (save) {
          save.addEventListener("click", async () => {
            A.closeModal();
            applyMergedContent(merged, latest);
            await saveContent();
          });
        }
      }
    });
  }

  function showConflict(message) {
    A.openModal({
      title: "Someone saved before you",
      body:
        '<p class="modal-copy">' +
        esc(message || "A newer version of the guide exists on GitHub.") +
        "</p><p class=\"modal-copy\" style=\"margin-top:10px\">Your edits are still in this tab. Alpenglow can combine them with the latest saved version, and only ask you about fields you both changed.</p>" +
        '<p class="modal-copy merge-reload"><button class="merge-link" type="button" data-reload-latest>Reload the latest version and discard my edits</button></p>',
      footer:
        '<button class="btn btn--ghost" type="button" data-download-draft>Download my draft</button>' +
        '<button class="btn btn--ghost" type="button" data-modal-close>Keep editing</button>' +
        '<button class="btn btn--primary" type="button" data-merge-changes>Merge my changes</button>',
      onMount: (body, foot) => {
        $("[data-download-draft]", foot).addEventListener("click", downloadDraft);
        $("[data-merge-changes]", foot).addEventListener("click", () => {
          mergeLatest().catch((error) => A.toast(error.message, true));
        });
        $("[data-reload-latest]", body).addEventListener("click", async () => {
          try {
            await loadFromServer();
            A.closeModal();
            A.toast("Loaded the newest saved version.");
          } catch (error) {
            A.toast(error.message, true);
          }
        });
      }
    });
  }

  /* ---------------------------------------------------------------- preview */

  function sendPreview() {
    const frame = $("#preview-frame");
    if (!frame || !frame.contentWindow || !state.content) return;
    frame.contentWindow.postMessage(
      { type: "alpenglow:preview", content: state.content },
      window.location.origin
    );
  }
  E.sendPreview = sendPreview;

  function schedulePreview() {
    clearTimeout(state.previewTimer);
    state.previewTimer = setTimeout(sendPreview, 160);
  }
  E.schedulePreview = schedulePreview;

  function applyPreviewState() {
    const app = $("#app");
    const toggle = $("#preview-toggle");
    if (!app) return;
    const mobile = window.matchMedia("(max-width: 1180px)").matches;
    app.classList.toggle("preview-hidden", !state.previewOn && !mobile);
    app.classList.toggle("preview-open", state.previewOn && mobile);
    if (toggle) toggle.setAttribute("aria-pressed", String(state.previewOn));
    if (state.previewOn) schedulePreview();
  }
  E.applyPreviewState = applyPreviewState;

  /* ---------------------------------------------------------------- sections */

  function renderSidebar() {
    const nav = $("#sidebar-nav");
    if (!nav || !A.Views) return;
    const groups = [];
    A.Views.sections.forEach((section) => {
      let group = groups.find((entry) => entry.name === section.group);
      if (!group) {
        group = { name: section.group, items: [] };
        groups.push(group);
      }
      group.items.push(section);
    });

    nav.innerHTML = groups
      .map(
        (group) =>
          '<p class="sidebar__group">' +
          esc(group.name) +
          "</p>" +
          group.items
            .map((section) => {
              const count =
                A.Views.count && A.Views.count(section.id) != null
                  ? '<span class="count">' + esc(A.Views.count(section.id)) + "</span>"
                  : "";
              return (
                '<button type="button" data-section="' +
                esc(section.id) +
                '" class="' +
                (state.section === section.id ? "is-active" : "") +
                '"><span>' +
                esc(section.label) +
                "</span>" +
                count +
                "</button>"
              );
            })
            .join("")
      )
      .join("");
  }
  E.renderSidebar = renderSidebar;

  function currentSection() {
    return A.Views ? A.Views.sections.find((section) => section.id === state.section) : null;
  }

  function renderCurrentSection() {
    if (!A.Views || !state.content) return;
    const section = currentSection();
    const editor = editorEl();
    if (!section || !editor) return;

    $("#section-eyebrow").textContent = section.eyebrow || "Content";
    $("#section-title").textContent = section.title || section.label;
    $("#section-desc").textContent = section.description || "";

    state.listSchemas.clear();
    try {
      A.Views.render(state.section, editor);
    } catch (error) {
      console.error(error);
      editor.innerHTML =
        '<div class="empty-note">This section could not be drawn. Check the content data and try again.</div>';
      A.toast("This section could not be drawn.", true);
    }
    renderSidebar();
  }
  E.renderCurrentSection = renderCurrentSection;

  function navigate(sectionId) {
    if (!A.Views) return;
    const exists = A.Views.sections.some((section) => section.id === sectionId);
    if (!exists) sectionId = "site";
    state.section = sectionId;
    if (window.location.hash !== "#" + sectionId) {
      window.history.replaceState(null, "", "#" + sectionId);
    }
    renderCurrentSection();
    const editor = editorEl();
    if (editor) editor.scrollTop = 0;
  }
  E.navigate = navigate;

  function rerender(keepScroll) {
    const editor = editorEl();
    const top = keepScroll !== false && editor ? editor.scrollTop : 0;
    renderCurrentSection();
    if (editor && keepScroll !== false) editor.scrollTop = top;
  }
  E.rerender = rerender;

  /* ------------------------------------------------------------ field events */

  function onFieldEvent(event) {
    const target = event.target.closest("[data-path]");
    if (!target || target.matches("[data-upload-input]")) return;

    let value;
    if (target.type === "checkbox") value = target.checked;
    else if (target.dataset.number) {
      const number = Number(target.value);
      value = Number.isFinite(number) ? number : 0;
    } else value = target.value;

    const path = decodePath(target.dataset.path);
    setAt(state.content, path, value);
    markDirty();

    if (target.matches("[data-image-input]")) {
      const wrapper = target.closest("[data-image-field]");
      const preview = wrapper ? $("[data-image-preview]", wrapper) : null;
      if (preview) {
        preview.innerHTML = value
          ? '<img src="' + esc(previewSrc(value)) + '" alt="">'
          : '<span class="image-empty">No image</span>';
      }
    }

    if (A.Views && A.Views.afterInput) {
      try {
        A.Views.afterInput(state.section, path, target);
      } catch (error) {
        console.warn(error);
      }
    }
  }

  async function handleListAction(action, button) {
    const path = decodePath(button.dataset.list);
    const index = Number(button.dataset.index);
    const schema = state.listSchemas.get(button.dataset.list);
    const list = getAt(state.content, path);
    if (!Array.isArray(list) || !schema) return;

    if (action === "list-add") {
      list.push(blankItem(schema));
      markDirty();
      rerender();
      A.toast("Added. Open the new item to fill it in.");
      return;
    }

    if (action === "list-remove") {
      const title = button.dataset.title || itemTitle(schema, list[index], index);
      const ok = await A.confirmDialog({
        title: "Remove this item?",
        message: "“" + title + "” will be removed. You can restore an earlier version from History if you change your mind.",
        confirmLabel: "Remove"
      });
      if (!ok) return;
      list.splice(index, 1);
      markDirty();
      rerender();
      return;
    }

    if (action === "list-duplicate") {
      list.splice(index + 1, 0, clone(list[index]));
      markDirty();
      rerender();
      A.toast("Duplicated.");
      return;
    }

    if (action === "list-up" && index > 0) {
      const item = list.splice(index, 1)[0];
      list.splice(index - 1, 0, item);
      markDirty();
      rerender();
      return;
    }

    if (action === "list-down" && index < list.length - 1) {
      const item = list.splice(index, 1)[0];
      list.splice(index + 1, 0, item);
      markDirty();
      rerender();
    }
  }

  function onEditorClick(event) {
    const button = event.target.closest("[data-action]");
    if (!button) return;

    const action = button.dataset.action;
    if (action.startsWith("list-")) {
      event.preventDefault();
      handleListAction(action, button).catch((error) => A.toast(error.message, true));
      return;
    }

    if (action === "pick-image") {
      event.preventDefault();
      openImagePicker(decodePath(button.dataset.path));
      return;
    }

    if (action === "clear-image") {
      event.preventDefault();
      applyImage(decodePath(button.dataset.path), "");
      return;
    }

    if (A.Views && A.Views.handleAction) {
      const handled = A.Views.handleAction(action, button, event);
      if (handled) event.preventDefault();
    }
  }

  /* -------------------------------------------------------------------- init */

  E.init = function init() {
    if (state.initialized) return;
    state.initialized = true;

    const editor = editorEl();
    if (editor) {
      editor.addEventListener("input", onFieldEvent);
      editor.addEventListener("change", onFieldEvent);
      editor.addEventListener("click", onEditorClick);
    }

    const nav = $("#sidebar-nav");
    if (nav) {
      nav.addEventListener("click", (event) => {
        const button = event.target.closest("[data-section]");
        if (button) navigate(button.dataset.section);
      });
    }

    const saveButton = $("#save-content");
    if (saveButton) saveButton.addEventListener("click", saveContent);

    const previewToggle = $("#preview-toggle");
    if (previewToggle) {
      previewToggle.addEventListener("click", () => {
        state.previewOn = !state.previewOn;
        applyPreviewState();
      });
    }

    const frame = $("#preview-frame");
    if (frame) frame.addEventListener("load", () => sendPreview());

    window.addEventListener("resize", A.debounce(applyPreviewState, 180));

    document.addEventListener("keydown", (event) => {
      if ((event.metaKey || event.ctrlKey) && String(event.key).toLowerCase() === "s") {
        event.preventDefault();
        saveContent();
      }
    });

    window.addEventListener("beforeunload", (event) => {
      if (!state.dirty) return;
      event.preventDefault();
      event.returnValue = "";
    });
  };

  E.start = function start(content, user, meta) {
    state.user = user;
    state.commitSha = (meta && meta.commitSha) || "";
    clearPendingUploads();
    applyContent(content);
    const requested = window.location.hash.replace(/^#/, "");
    navigate(requested || "site");
    applyPreviewState();
  };

  E.setUser = function setUser(user) {
    state.user = user;
  };

  E.setPreviewOn = function setPreviewOn(value) {
    state.previewOn = Boolean(value);
    applyPreviewState();
  };
})();
