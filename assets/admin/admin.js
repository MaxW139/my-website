/* Alpenglow Studio — boot, GitHub connection and account chrome. */
(function () {
  "use strict";

  const A = window.Alpenglow;
  const E = A.Editor;
  const G = A.GitHub;
  const { $, esc } = A;

  const embedded = document.documentElement.classList.contains("is-embedded");

  let currentUser = null;

  function closeEditorOverlay() {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "alpenglow:close-editor" }, window.location.origin);
    }
  }

  function initials(name) {
    return String(name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("");
  }

  function updateUserUI(user) {
    if (!user) return;
    currentUser = user;
    E.setUser(user);

    const name = $("#topbar-user");
    const role = $("#topbar-role");
    const avatar = $("#user-avatar");
    const profile = $("#github-profile");

    if (name) name.textContent = user.name || user.login;
    if (role) role.textContent = user.role === "owner" ? "Owner" : "Editor";
    if (avatar) {
      if (user.avatarUrl) {
        avatar.innerHTML = '<img src="' + esc(user.avatarUrl) + '" alt="">';
      } else {
        avatar.textContent = initials(user.name || user.login);
      }
    }
    if (profile && user.profileUrl) profile.href = user.profileUrl;
  }

  function showAuth(message) {
    const boot = $("#admin-boot");
    const auth = $("#auth-screen");
    const app = $("#app");
    if (boot) boot.hidden = true;
    if (app) app.hidden = true;
    if (auth) auth.hidden = false;

    const errorBox = $("#auth-error");
    if (errorBox) {
      errorBox.hidden = !message;
      errorBox.textContent = message || "";
    }

    setTimeout(() => {
      const input = $("#github-token");
      if (input) input.focus();
    }, 80);
  }

  async function enterApp(user) {
    updateUserUI(user);

    const boot = $("#admin-boot");
    const auth = $("#auth-screen");
    const app = $("#app");
    if (boot) boot.hidden = true;
    if (auth) auth.hidden = true;
    if (app) app.hidden = false;

    E.init();

    try {
      const data = await G.getContent();
      E.start(data.content, user, { commitSha: data.commitSha });
    } catch (error) {
      A.toast(error.message, true);
      $("#editor").innerHTML =
        '<section class="panel"><div class="panel__head"><div><h2>The guide could not be loaded</h2><p>' +
        esc(error.message) +
        '</p></div></div><div class="modal-actions"><button class="btn btn--primary" type="button" data-retry-load>Try again</button></div></section>';
      const retry = $("[data-retry-load]");
      if (retry) {
        retry.addEventListener("click", () => enterApp(user));
      }
    }
  }

  async function boot() {
    if (!G.hasStoredToken()) {
      showAuth("");
      return;
    }

    try {
      const session = await G.connectStored();
      await enterApp(session.user);
    } catch (error) {
      showAuth(error.message);
    }
  }

  function bindAuth() {
    const form = $("#github-form");
    if (!form) return;

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const errorBox = $("#auth-error");
      const button = $('button[type="submit"]', form);
      const token = form.elements.token.value.trim();
      const remember = Boolean(form.elements.remember.checked);

      errorBox.hidden = true;
      button.disabled = true;
      button.textContent = "Connecting…";

      try {
        const session = await G.connect(token, remember);
        form.reset();
        await enterApp(session.user);
      } catch (error) {
        errorBox.textContent = error.message;
        errorBox.hidden = false;
        button.disabled = false;
        button.innerHTML =
          'Connect GitHub <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg>';
        const input = $("#github-token");
        if (input) input.focus();
      }
    });

    const toggle = $("#toggle-token");
    const input = $("#github-token");
    if (toggle && input) {
      toggle.addEventListener("click", () => {
        const visible = input.type === "text";
        input.type = visible ? "password" : "text";
        toggle.textContent = visible ? "Show" : "Hide";
        toggle.setAttribute("aria-label", visible ? "Show token" : "Hide token");
      });
    }
  }

  function bindChrome() {
    if (embedded) {
      const brandNote = $(".topbar__brand small");
      if (brandNote) brandNote.textContent = "Editing the live guide";
    }

    document.addEventListener("click", (event) => {
      const close = event.target.closest("[data-close-editor]");
      if (!close) return;
      event.preventDefault();
      if (embedded) closeEditorOverlay();
      else window.location.href = "./";
    });

    const menuButton = $("#user-menu");
    const menu = $("#user-menu-panel");
    if (menuButton && menu) {
      menuButton.addEventListener("click", (event) => {
        event.stopPropagation();
        const open = menu.hidden;
        menu.hidden = !open;
        menuButton.setAttribute("aria-expanded", String(open));
      });
      document.addEventListener("click", (event) => {
        if (!menu.hidden && !event.target.closest(".topbar__actions")) {
          menu.hidden = true;
          menuButton.setAttribute("aria-expanded", "false");
        }
      });
    }

    const logout = $("#logout-btn");
    if (logout) {
      logout.addEventListener("click", async () => {
        if (menu) menu.hidden = true;
        if (menuButton) menuButton.setAttribute("aria-expanded", "false");
        if (E.state.dirty) {
          const ok = await A.confirmDialog({
            title: "Sign out with unsaved changes?",
            message: "Your edits in this tab will be lost. Save first if you want to keep them.",
            confirmLabel: "Sign out anyway"
          });
          if (!ok) return;
        }
        G.disconnect();
        currentUser = null;
        E.setUser(null);
        showAuth("You have signed out. Connect GitHub again to keep editing.");
      });
    }

    window.addEventListener("alpenglow:unauthorized", () => {
      if (!currentUser) return;
      currentUser = null;
      E.setUser(null);
      showAuth("Your GitHub token expired or was revoked. Connect again to keep editing.");
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    bindAuth();
    bindChrome();
    boot();
  });
})();
