/* Alpenglow Studio — boot, sign-in and account chrome. */
(function () {
  "use strict";

  const A = window.Alpenglow;
  const E = A.Editor;
  const { $, esc } = A;

  let currentUser = null;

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
    if (name) name.textContent = user.name;
    if (role) role.textContent = user.role === "owner" ? "Owner" : "Editor";
    if (avatar) avatar.textContent = initials(user.name);
  }

  function showAuth(mode, message) {
    const boot = $("#admin-boot");
    const auth = $("#auth-screen");
    const app = $("#app");
    if (boot) boot.hidden = true;
    if (app) app.hidden = true;
    if (auth) auth.hidden = false;

    const setup = mode === "setup";
    const loginForm = $("#login-form");
    const setupForm = $("#setup-form");
    if (loginForm) loginForm.hidden = setup;
    if (setupForm) setupForm.hidden = !setup;

    $("#auth-eyebrow").textContent = setup ? "First visit" : "Editor access";
    $("#auth-title").textContent = setup ? "Make it yours." : "Welcome back.";
    $("#auth-copy").textContent = setup
      ? "Create the owner account first. You can add two editors after signing in."
      : "Sign in to edit the guide. Your changes appear on the public site when you save.";

    const errorBox = $(setup ? "#setup-error" : "#login-error");
    if (errorBox) {
      errorBox.hidden = !message;
      errorBox.textContent = message || "";
    }

    const otherError = $(setup ? "#login-error" : "#setup-error");
    if (otherError) {
      otherError.hidden = true;
      otherError.textContent = "";
    }

    setTimeout(() => {
      const input = $(setup ? '#setup-form input[name="name"]' : '#login-form input[name="username"]');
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
      const data = await A.api("/api/content");
      E.start(data.content, user);
    } catch (error) {
      A.toast(error.message, true);
      $("#editor").innerHTML =
        '<section class="panel"><div class="panel__head"><div><h2>The guide could not be loaded</h2><p>' +
        esc(error.message) +
        '</p></div></div><div class="modal-actions"><button class="btn btn--primary" type="button" onclick="window.location.reload()">Try again</button></div></section>';
    }
  }

  async function boot() {
    try {
      const status = await A.api("/api/status");
      if (status.setupRequired) showAuth("setup");
      else if (status.user) await enterApp(status.user);
      else showAuth("login");
    } catch (error) {
      showAuth(
        "login",
        "The studio server is not reachable. Start it with “ruby server.rb”, then open http://127.0.0.1:4173/admin."
      );
    }
  }

  function bindAuth() {
    const loginForm = $("#login-form");
    if (loginForm) {
      const remembered = window.localStorage.getItem("alpenglow:username");
      if (remembered && loginForm.elements.username) loginForm.elements.username.value = remembered;
      loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const errorBox = $("#login-error");
        const button = $('button[type="submit"]', loginForm);
        errorBox.hidden = true;
        button.disabled = true;
        button.textContent = "Signing in…";
        try {
          const result = await A.api("/api/login", {
            method: "POST",
            body: {
              username: loginForm.elements.username.value.trim(),
              password: loginForm.elements.password.value
            }
          });
          window.localStorage.setItem("alpenglow:username", loginForm.elements.username.value.trim());
          loginForm.reset();
          await enterApp(result.user);
        } catch (error) {
          errorBox.textContent = error.message;
          errorBox.hidden = false;
          button.disabled = false;
          button.innerHTML =
            'Sign in <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg>';
        }
      });
    }

    const setupForm = $("#setup-form");
    if (setupForm) {
      setupForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const errorBox = $("#setup-error");
        const button = $('button[type="submit"]', setupForm);
        errorBox.hidden = true;
        if (setupForm.elements.password.value !== setupForm.elements.confirm.value) {
          errorBox.textContent = "The two passwords don’t match.";
          errorBox.hidden = false;
          return;
        }
        button.disabled = true;
        button.textContent = "Creating the studio…";
        try {
          const result = await A.api("/api/setup", {
            method: "POST",
            body: {
              name: setupForm.elements.name.value.trim(),
              username: setupForm.elements.username.value.trim(),
              password: setupForm.elements.password.value
            }
          });
          setupForm.reset();
          await enterApp(result.user);
        } catch (error) {
          errorBox.textContent = error.message;
          errorBox.hidden = false;
          button.disabled = false;
          button.innerHTML =
            'Create the studio <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg>';
        }
      });
    }
  }

  function bindChrome() {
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

    const changePassword = $("[data-change-password]");
    if (changePassword) {
      changePassword.addEventListener("click", () => {
        if (menu) menu.hidden = true;
        if (menuButton) menuButton.setAttribute("aria-expanded", "false");
        if (A.Views && A.Views.openPasswordModal) A.Views.openPasswordModal();
      });
    }

    const logout = $("#logout-btn");
    if (logout) {
      logout.addEventListener("click", async () => {
        if (menu) menu.hidden = true;
        if (E.state.dirty) {
          const ok = await A.confirmDialog({
            title: "Sign out with unsaved changes?",
            message: "Your edits in this tab will be lost. Save first if you want to keep them.",
            confirmLabel: "Sign out anyway"
          });
          if (!ok) return;
        }
        try {
          await A.api("/api/logout", { method: "POST", body: {} });
        } catch (error) {
          /* Signing out locally is still the right outcome. */
        }
        currentUser = null;
        E.setUser(null);
        showAuth("login", "You have signed out.");
      });
    }

    window.addEventListener("alpenglow:unauthorized", () => {
      if (!currentUser) return;
      currentUser = null;
      E.setUser(null);
      showAuth("login", "Your session has expired. Sign in again to keep editing.");
    });

    window.addEventListener("alpenglow:user-changed", (event) => {
      if (event.detail) updateUserUI(event.detail);
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    bindAuth();
    bindChrome();
    boot();
  });
})();
