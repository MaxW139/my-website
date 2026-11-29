/* Alpenglow Studio — shared helpers, API and dialogs. */
(function () {
  "use strict";

  const A = (window.Alpenglow = window.Alpenglow || {});

  const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

  A.$ = (selector, root) => (root || document).querySelector(selector);
  A.$$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));
  A.esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ESCAPES[char]);
  A.clone = (value) => JSON.parse(JSON.stringify(value));
  A.pathKey = (path) => JSON.stringify(path);
  A.decodePath = (value) => {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  };
  A.getAt = (root, path) =>
    path.reduce((node, key) => (node == null ? undefined : node[key]), root);
  A.setAt = (root, path, value) => {
    if (!path.length) return;
    let node = root;
    for (let index = 0; index < path.length - 1; index += 1) {
      node = node[path[index]];
      if (node == null) return;
    }
    node[path[path.length - 1]] = value;
  };
  A.slugify = (value) =>
    String(value || "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64);

  A.imageSrc = (value) => {
    const source = String(value == null ? "" : value).trim();
    if (!source) return "";
    if (/^(https?:\/\/|\/|data:)/i.test(source)) return source;
    return "/" + source.replace(/^\.?\//, "");
  };

  A.debounce = (fn, wait) => {
    let timer = null;
    return function debounced() {
      const args = arguments;
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(null, args), wait);
    };
  };

  class ApiError extends Error {
    constructor(message, status) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  }
  A.ApiError = ApiError;

  A.api = async function api(path, options) {
    const settings = Object.assign({ method: "GET" }, options || {});
    const headers = Object.assign({ Accept: "application/json" }, settings.headers || {});
    const method = String(settings.method || "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") headers["X-Alpenglow"] = "1";

    const request = {
      method,
      credentials: "same-origin",
      headers
    };

    if (settings.body !== undefined) {
      headers["Content-Type"] = "application/json";
      request.body = JSON.stringify(settings.body);
    }

    let response;
    try {
      response = await fetch(path, request);
    } catch (error) {
      throw new ApiError("Can’t reach the studio server. Is it running?", 0);
    }

    const type = response.headers.get("content-type") || "";
    let data = null;
    if (type.includes("application/json")) {
      data = await response.json().catch(() => null);
    }

    if (!response.ok) {
      if (response.status === 401) {
        window.dispatchEvent(new CustomEvent("alpenglow:unauthorized"));
      }
      throw new ApiError(
        (data && data.error) || "The server couldn’t complete that request.",
        response.status
      );
    }

    return data;
  };

  A.uploadImage = async function uploadImage(file) {
    const url = "/api/upload?name=" + encodeURIComponent(file.name || "image");
    let response;
    try {
      response = await fetch(url, {
        method: "POST",
        credentials: "same-origin",
        headers: { "X-Alpenglow": "1", Accept: "application/json" },
        body: file
      });
    } catch (error) {
      throw new ApiError("Can’t reach the studio server. Is it running?", 0);
    }

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 401) {
        window.dispatchEvent(new CustomEvent("alpenglow:unauthorized"));
      }
      throw new ApiError(
        (data && data.error) || "The image could not be uploaded.",
        response.status
      );
    }
    return data;
  };

  /* ------------------------------------------------------------------ toast */

  let toastTimer = null;

  A.toast = function toast(message, isError) {
    const element = A.$("#admin-toast");
    if (!element) return;
    element.textContent = message;
    element.classList.toggle("is-error", Boolean(isError));
    element.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.remove("show"), 3600);
  };

  /* ------------------------------------------------------------------ modal */

  const modal = A.$("#admin-modal");
  let modalDismiss = null;
  let previousFocus = null;

  A.openModal = function openModal(options) {
    if (!modal) return;
    const card = A.$(".admin-modal__card", modal);
    const body = A.$("#admin-modal-body", modal);
    const foot = A.$("#admin-modal-foot", modal);

    A.$("#admin-modal-title", modal).textContent = options.title || "";
    body.innerHTML = "";
    if (typeof options.body === "string") body.innerHTML = options.body;
    else if (options.body) body.appendChild(options.body);

    foot.innerHTML = "";
    if (typeof options.footer === "string") foot.innerHTML = options.footer;
    else if (options.footer) foot.appendChild(options.footer);
    foot.hidden = !foot.innerHTML.trim();

    card.classList.toggle("admin-modal__card--wide", Boolean(options.wide));
    modalDismiss = options.onDismiss || null;
    previousFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add("modal-open");

    if (options.onMount) options.onMount(body, foot);

    setTimeout(() => {
      const focusable = A.$(
        "input:not([type=hidden]), textarea, select, button:not([disabled])",
        body
      );
      if (focusable) focusable.focus();
      else {
        const close = A.$(".admin-modal__head .icon-btn", modal);
        if (close) close.focus();
      }
    }, 30);
  };

  A.closeModal = function closeModal() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove("modal-open");
    const dismiss = modalDismiss;
    modalDismiss = null;
    if (dismiss) dismiss();
    if (previousFocus && typeof previousFocus.focus === "function") {
      previousFocus.focus();
    }
    previousFocus = null;
  };

  A.confirmDialog = function confirmDialog(options) {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        modalDismiss = null;
        A.closeModal();
        resolve(value);
      };

      A.openModal({
        title: options.title || "Are you sure?",
        body: '<p class="modal-copy">' + A.esc(options.message || "") + "</p>",
        footer:
          '<button class="btn btn--ghost" type="button" data-confirm-cancel>Cancel</button>' +
          '<button class="btn ' +
          (options.danger === false ? "btn--primary" : "btn--danger") +
          '" type="button" data-confirm-ok>' +
          A.esc(options.confirmLabel || "Delete") +
          "</button>",
        onDismiss: () => finish(false),
        onMount: (_body, foot) => {
          A.$("[data-confirm-cancel]", foot).addEventListener("click", () => finish(false));
          A.$("[data-confirm-ok]", foot).addEventListener("click", () => finish(true));
        }
      });
    });
  };

  document.addEventListener("click", (event) => {
    const close = event.target.closest("[data-modal-close]");
    if (close) A.closeModal();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && modal && !modal.hidden) A.closeModal();
  });
})();
