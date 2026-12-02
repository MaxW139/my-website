/* Alpenglow Studio — boot, sign-in and account chrome. */
(function () {
  "use strict";

  const A = window.Alpenglow;
  const E = A.Editor;
  const { $, esc } = A;

  const embedded = document.documentElement.classList.contains("is-embedded");

  function closeEditorOverlay() {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "alpenglow:close-editor" }, window.location.origin);
    }
  }

  let currentUser = null;
  let authStatus = {
    userCount: 0,
    maxUsers: 3,
    registrationOpen: true,
    registrationCodeRequired: false
  };

  function seatCounts(status) {
    const max = status.maxUsers || 3;
    const count = status.userCount || 0;
    return { max, count, open: Math.max(0, max - count) };
  }

  async function refreshAuthStatus() {
    try {
      authStatus = await A.api("/api/status");
    } catch (error) {
      /* Keep the last known seat count if the status call fails. */
    }
    return authStatus;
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
    if (name) name.textContent = user.name;
    if (role) role.textContent = user.role === "owner" ? "Owner" : "Editor";
    if (avatar) avatar.textContent = initials(user.name);
  }

  function showAuth(mode, message, status) {
    if (status) authStatus = status;
    const boot = $("#admin-boot");
    const auth = $("#auth-screen");
    const app = $("#app");
    if (boot) boot.hidden = true;
    if (app) app.hidden = true;
    if (auth) auth.hidden = false;

    const register = mode === "register";
    const { max, count, open } = seatCounts(authStatus);
    const loginForm = $("#login-form");
    const registerForm = $("#register-form");
    if (loginForm) loginForm.hidden = register;
    if (registerForm) registerForm.hidden = !register;

    const showRegister = $("#show-register");
    const showLogin = $("#show-login");
    if (showRegister) showRegister.hidden = register || !authStatus.registrationOpen;
    if (showLogin) showLogin.hidden = !register || count === 0;

    $("#auth-eyebrow").textContent = register && count === 0 ? "First visit" : "Editor access";
    if (register) {
      $("#auth-title").textContent = count === 0 ? "Claim the first seat." : "Claim a seat.";
      $("#auth-copy").textContent =
        count === 0
          ? "Create the first account. The studio holds three people, and the next two can join from this page."
          : open + " of " + max + " editor seats " + (open === 1 ? "is" : "are") + " open. Create your account and start editing.";
      $("#register-hint").textContent =
        count === 0
          ? "You’ll be the owner: set up the studio, then invite the other two. No code, no CMS."
          : "Everyone shares the same guide and save history. Use your own name and password.";
    } else {
      $("#auth-title").textContent = "Welcome back.";
      $("#auth-copy").textContent =
        count === 0
          ? "No studio accounts yet. Claim the first seat to start editing."
          : authStatus.registrationOpen
            ? "Sign in to edit the guide. " + open + " of " + max + " seats are still open."
            : "All three editor seats are taken. Sign in to keep editing.";
    }

    const codeField = $("#register-code-field");
    if (codeField) {
      codeField.hidden = !authStatus.registrationCodeRequired;
      const codeInput = $('input[name="code"]', codeField);
      if (codeInput) codeInput.required = Boolean(authStatus.registrationCodeRequired);
    }

    const errorBox = $(register ? "#register-error" : "#login-error");
    if (errorBox) {
      errorBox.hidden = !message;
      errorBox.textContent = message || "";
    }

    const otherError = $(register ? "#login-error" : "#register-error");
    if (otherError) {
      otherError.hidden = true;
      otherError.textContent = "";
    }

    setTimeout(() => {
      const input = $(register ? '#register-form input[name="name"]' : '#login-form input[name="username"]');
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
      authStatus = status;
      if (status.user) {
        await enterApp(status.user);
      } else if (status.registrationOpen) {
        showAuth(status.userCount === 0 ? "register" : "login", "", status);
      } else {
        showAuth("login", "All three editor seats are taken. Sign in with your account.", status);
      }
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

    const registerForm = $("#register-form");
    if (registerForm) {
      registerForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const errorBox = $("#register-error");
        const button = $('button[type="submit"]', registerForm);
        errorBox.hidden = true;
        if (registerForm.elements.password.value !== registerForm.elements.confirm.value) {
          errorBox.textContent = "The two passwords don’t match.";
          errorBox.hidden = false;
          return;
        }
        button.disabled = true;
        button.textContent = "Creating your account…";
        try {
          const result = await A.api("/api/register", {
            method: "POST",
            body: {
              name: registerForm.elements.name.value.trim(),
              username: registerForm.elements.username.value.trim(),
              password: registerForm.elements.password.value,
              code: registerForm.elements.code ? registerForm.elements.code.value.trim() : ""
            }
          });
          registerForm.reset();
          await enterApp(result.user);
        } catch (error) {
          errorBox.textContent = error.message;
          errorBox.hidden = false;
          button.disabled = false;
          button.innerHTML =
            'Create my account <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg>';
        }
      });
    }

    const showRegister = $("#show-register");
    if (showRegister) {
      showRegister.addEventListener("click", async () => {
        const status = await refreshAuthStatus();
        showAuth("register", "", status);
      });
    }

    const showLogin = $("#show-login");
    if (showLogin) {
      showLogin.addEventListener("click", async () => {
        const status = await refreshAuthStatus();
        showAuth("login", "", status);
      });
    }
  }

  function bindChrome() {
    if (embedded) {
      const brandNote = $(".topbar__brand small");
      if (brandNote) brandNote.textContent = "Editing the live guide";
      document.addEventListener("click", (event) => {
        if (event.target.closest("[data-close-editor]")) {
          event.preventDefault();
          closeEditorOverlay();
          return;
        }
        const siteLink = event.target.closest('a[href="/"]');
        if (siteLink) {
          event.preventDefault();
          closeEditorOverlay();
        }
      });
    }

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
        const status = await refreshAuthStatus();
        showAuth("login", "You have signed out.", status);
      });
    }

    window.addEventListener("alpenglow:unauthorized", async () => {
      if (!currentUser) return;
      currentUser = null;
      E.setUser(null);
      const status = await refreshAuthStatus();
      showAuth("login", "Your session has expired. Sign in again to keep editing.", status);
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
