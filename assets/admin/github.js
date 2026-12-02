/* Alpenglow Studio — GitHub repository bridge.
   The public site is static; this file is the entire storage and sign-in
   layer. Every save becomes a real Git commit, and history is Git history. */
(function () {
  "use strict";

  const A = (window.Alpenglow = window.Alpenglow || {});
  const { ApiError } = A;

  const OWNER = "MaxW139";
  const REPO = "my-website";
  const BRANCH = "main";
  const CONTENT_PATH = "data/content.json";
  const CONTENT_JS_PATH = "assets/js/content.js";
  const API_ROOT = "https://api.github.com";
  const TOKEN_KEY = "alpenglow:github-token";
  const SESSION_TOKEN_KEY = "alpenglow:github-token-session";

  const links = {
    repo: "https://github.com/" + OWNER + "/" + REPO,
    access: "https://github.com/" + OWNER + "/" + REPO + "/settings/access",
    ownerToken:
      "https://github.com/settings/personal-access-tokens/new" +
      "?name=Alpenglow%20editor" +
      "&description=Edit%20the%20Alpenglow%20guide" +
      "&target_name=" +
      encodeURIComponent(OWNER) +
      "&expires_in=90" +
      "&contents=write",
    classicToken:
      "https://github.com/settings/tokens/new?scopes=repo&description=Alpenglow%20editor"
  };

  let token = "";
  let user = null;
  let repository = null;

  function readStoredToken() {
    try {
      return (
        window.localStorage.getItem(TOKEN_KEY) ||
        window.sessionStorage.getItem(SESSION_TOKEN_KEY) ||
        ""
      );
    } catch (error) {
      return "";
    }
  }

  function storeToken(value, remember) {
    token = value;
    try {
      if (remember) {
        window.localStorage.setItem(TOKEN_KEY, value);
        window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
      } else {
        window.sessionStorage.setItem(SESSION_TOKEN_KEY, value);
        window.localStorage.removeItem(TOKEN_KEY);
      }
    } catch (error) {
      /* Private browsing can refuse storage; the token still works this session. */
    }
  }

  function clearToken() {
    token = "";
    user = null;
    repository = null;
    try {
      window.localStorage.removeItem(TOKEN_KEY);
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    } catch (error) {
      /* Nothing else to clear. */
    }
  }

  function repoPath(path) {
    return "/repos/" + OWNER + "/" + REPO + path;
  }

  /* GitHub serves some reads from a short-lived cache. A unique query string
     makes ref and content reads return the commit that was just pushed. */
  function fresh(path) {
    return path + (path.indexOf("?") === -1 ? "?" : "&") + "t=" + Date.now();
  }

  function normalizeUser(account) {
    const login = String(account.login || "");
    return {
      login,
      name: account.name || login,
      avatarUrl: account.avatar_url || "",
      profileUrl: account.html_url || "https://github.com/" + login,
      role: login.toLowerCase() === OWNER.toLowerCase() ? "owner" : "editor"
    };
  }

  async function request(path, options) {
    const settings = Object.assign({ method: "GET" }, options || {});
    const headers = Object.assign(
      {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28"
      },
      settings.headers || {}
    );

    if (token) headers.Authorization = "Bearer " + token;
    if (settings.body !== undefined) {
      headers["Content-Type"] = "application/json";
      settings.body = JSON.stringify(settings.body);
    }

    let response;
    try {
      response = await fetch(API_ROOT + path, {
        method: settings.method,
        headers,
        body: settings.body
      });
    } catch (error) {
      throw new ApiError(
        "Can’t reach GitHub. Check your connection and try again.",
        0
      );
    }

    const type = response.headers.get("content-type") || "";
    let data = null;
    if (type.includes("application/json")) {
      data = await response.json().catch(() => null);
    }

    if (!response.ok) {
      const message = data && data.message ? data.message : "";
      if (response.status === 401) {
        clearToken();
        window.dispatchEvent(new CustomEvent("alpenglow:unauthorized"));
        throw new ApiError(
          "GitHub rejected this token. It may have expired or been revoked. Connect again.",
          401
        );
      }
      if (response.status === 403) {
        if (/rate limit/i.test(message)) {
          throw new ApiError(
            "GitHub’s API rate limit was reached. Wait a few minutes, then try again.",
            403
          );
        }
        throw new ApiError(
          "This GitHub account doesn’t have permission to do that. Ask Max to check your access to the repository.",
          403
        );
      }
      if (response.status === 404) {
        throw new ApiError(
          "This GitHub account can’t see the Alpenglow repository. Ask Max to add you as a collaborator with Write access.",
          404
        );
      }
      if (response.status === 409 || response.status === 422) {
        throw new ApiError(
          message || "Someone else changed the repository. Reload and try again.",
          409
        );
      }
      throw new ApiError(message || "GitHub couldn’t complete that request.", response.status);
    }

    return data;
  }

  async function connect(value, remember) {
    const clean = String(value || "").trim();
    if (!clean) throw new ApiError("Paste a GitHub token to continue.", 400);

    token = clean;
    try {
      const account = await request("/user");
      const repo = await request("/repos/" + OWNER + "/" + REPO);
      const permissions = repo.permissions || {};
      if (!permissions.push && !permissions.maintain && !permissions.admin) {
        throw new ApiError(
          "This account can read the guide but can’t save. Ask Max to add you as a collaborator with Write access.",
          403
        );
      }
      user = normalizeUser(account);
      repository = repo;
      storeToken(clean, Boolean(remember));
      return { user, repo };
    } catch (error) {
      clearToken();
      throw error;
    }
  }

  async function connectStored() {
    const stored = readStoredToken();
    if (!stored) throw new ApiError("No GitHub token is saved on this device.", 401);
    const remember = Boolean(window.localStorage.getItem(TOKEN_KEY));
    return connect(stored, remember);
  }

  function decodeBase64(value) {
    const binary = atob(String(value || "").replace(/\s/g, ""));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder("utf-8").decode(bytes);
  }

  async function getContent(ref) {
    let commitSha = "";
    if (!ref) {
      const refData = await request(fresh(repoPath("/git/ref/heads/" + BRANCH)));
      commitSha = refData.object.sha;
    }

    const query =
      "?ref=" +
      encodeURIComponent(ref || commitSha || BRANCH) +
      "&t=" +
      Date.now();
    const file = await request(
      repoPath("/contents/" + CONTENT_PATH + query)
    );
    let content;
    try {
      content = JSON.parse(decodeBase64(file.content));
    } catch (error) {
      throw new ApiError("The guide’s content file could not be read.", 422);
    }

    return { content, commitSha, blobSha: file.sha };
  }

  function contentJs(content) {
    let json = JSON.stringify(content, null, 2);
    json = json.replace(/</g, "\\u003c");
    json = json.replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    return (
      "/* Generated from data/content.json by Alpenglow Studio. */\n" +
      "window.ALPENGLOW_CONTENT = " +
      json +
      ";\n"
    );
  }

  function validateContent(content) {
    if (!content || typeof content !== "object" || Array.isArray(content)) {
      throw new ApiError("The guide content is not a valid object.", 422);
    }

    const required = [
      "site",
      "categories",
      "explore",
      "restaurants",
      "transport",
      "culture",
      "others",
      "seasons",
      "quote",
      "newsletter",
      "footer",
      "ui"
    ];
    required.forEach((key) => {
      if (!content[key] || typeof content[key] !== "object") {
        throw new ApiError("The “" + key + "” section is missing.", 422);
      }
    });

    if (!String(content.site.title || "").trim()) {
      throw new ApiError("The site title cannot be empty.", 422);
    }

    const labels = content.explore.categoryLabels;
    if (!labels || typeof labels !== "object" || !Object.keys(labels).length) {
      throw new ApiError("Category labels are missing.", 422);
    }

    const places = content.explore.places;
    if (!Array.isArray(places)) {
      throw new ApiError("Places must be a list.", 422);
    }
    if (places.length > 300) {
      throw new ApiError("Too many places (300 maximum).", 422);
    }

    const seen = new Set();
    places.forEach((place, index) => {
      const number = index + 1;
      if (!place || typeof place !== "object") {
        throw new ApiError("Place " + number + " is not an object.", 422);
      }
      const id = String(place.id || "");
      if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(id)) {
        throw new ApiError(
          "Place " +
            number +
            " needs a lowercase id using letters, numbers and hyphens.",
          422
        );
      }
      if (seen.has(id)) {
        throw new ApiError("The place id “" + id + "” is used twice.", 422);
      }
      seen.add(id);
      if (!String(place.name || "").trim()) {
        throw new ApiError("Place " + number + " needs a name.", 422);
      }
      if (!labels[place.category]) {
        throw new ApiError(
          "Place “" + place.name + "” has an unknown category.",
          422
        );
      }
      const rating = Number(place.rating);
      if (!Number.isFinite(rating) || rating < 0 || rating > 5) {
        throw new ApiError(
          "Place “" + place.name + "” needs a rating between 0 and 5.",
          422
        );
      }
    });

    if (!Array.isArray(content.seasons.items)) {
      throw new ApiError("Seasons must be a list.", 422);
    }
    if (!Array.isArray(content.restaurants.reviews)) {
      throw new ApiError("Restaurant reviews must be a list.", 422);
    }
    if (!Array.isArray(content.footer.credits)) {
      throw new ApiError("Photo credits must be a list.", 422);
    }
  }

  async function createBlob(value, encoding) {
    return request(repoPath("/git/blobs"), {
      method: "POST",
      body: { content: value, encoding }
    });
  }

  async function saveContent(options) {
    const settings = options || {};
    const content = settings.content;
    const uploads = Array.isArray(settings.uploads) ? settings.uploads : [];
    validateContent(content);

    const refData = await request(fresh(repoPath("/git/ref/heads/" + BRANCH)));
    const parentSha = refData.object.sha;
    if (settings.baseCommitSha && parentSha !== settings.baseCommitSha) {
      throw new ApiError(
        "Someone else saved a newer version. Reload the latest guide and try again.",
        409
      );
    }

    const parent = await request(repoPath("/git/commits/" + parentSha));
    const tree = [];

    const jsonBlob = await createBlob(
      JSON.stringify(content, null, 2) + "\n",
      "utf-8"
    );
    tree.push({
      path: CONTENT_PATH,
      mode: "100644",
      type: "blob",
      sha: jsonBlob.sha
    });

    const jsBlob = await createBlob(contentJs(content), "utf-8");
    tree.push({
      path: CONTENT_JS_PATH,
      mode: "100644",
      type: "blob",
      sha: jsBlob.sha
    });

    for (const upload of uploads) {
      if (!upload || !upload.path || !upload.base64) continue;
      const blob = await createBlob(upload.base64, "base64");
      tree.push({
        path: upload.path,
        mode: "100644",
        type: "blob",
        sha: blob.sha
      });
    }

    const newTree = await request(repoPath("/git/trees"), {
      method: "POST",
      body: { base_tree: parent.tree.sha, tree }
    });

    const note = String(settings.note || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 200);
    const message =
      "v" +
      content.version +
      " — " +
      (note || "Update the guide") +
      "\n\nSaved with Alpenglow Studio by " +
      (settings.user && (settings.user.name || settings.user.login)
        ? settings.user.name || settings.user.login
        : "an editor") +
      (settings.user && settings.user.login ? " (@" + settings.user.login + ")" : "") +
      ".";

    const commit = await request(repoPath("/git/commits"), {
      method: "POST",
      body: {
        message,
        tree: newTree.sha,
        parents: [parentSha]
      }
    });

    try {
      await request(repoPath("/git/refs/heads/" + BRANCH), {
        method: "PATCH",
        body: { sha: commit.sha, force: false }
      });
    } catch (error) {
      if (error.status === 409 || error.status === 422) {
        throw new ApiError(
          "Someone else saved at the same moment. Your edits are still in this tab. Reload the latest guide and try again.",
          409
        );
      }
      throw error;
    }

    return { content, commitSha: commit.sha, commitUrl: commit.html_url };
  }

  async function listCommits(limit) {
    const commits = await request(
      fresh(
        repoPath(
          "/commits?path=" +
            encodeURIComponent(CONTENT_PATH) +
            "&per_page=" +
            (Number(limit) || 30)
        )
      )
    );
    return (commits || []).map((commit) => {
      const fullMessage = String(commit.commit && commit.commit.message ? commit.commit.message : "");
      const firstLine = fullMessage.split("\n")[0];
      const match = firstLine.match(/^v(\d+)\s+—\s+(.*)$/);
      return {
        id: commit.sha,
        version: match ? match[1] : "",
        note: match ? match[2] : firstLine,
        message: fullMessage,
        savedAt:
          (commit.commit && commit.commit.author && commit.commit.author.date) || "",
        savedBy: commit.author ? commit.author.login : (commit.commit && commit.commit.author && commit.commit.author.name) || "GitHub",
        authorName:
          (commit.commit && commit.commit.author && commit.commit.author.name) || "",
        url: commit.html_url || ""
      };
    });
  }

  async function getContentAt(sha) {
    return getContent(sha);
  }

  async function listImages() {
    let entries = [];
    try {
      const tree = await request(
        fresh(repoPath("/git/trees/" + encodeURIComponent(BRANCH) + "?recursive=1"))
      );
      entries = Array.isArray(tree.tree) ? tree.tree : [];
      if (tree.truncated) entries = [];
    } catch (error) {
      entries = [];
    }

    if (!entries.length) {
      const folders = await Promise.all(
        ["assets/img", "assets/uploads"].map((folder) =>
          request(repoPath("/contents/" + folder + "?ref=" + BRANCH)).catch(() => [])
        )
      );
      entries = folders
        .flat()
        .filter((entry) => entry && entry.type === "file")
        .map((entry) => ({ path: entry.path, type: "blob" }));
    }

    return entries
      .filter(
        (entry) =>
          entry &&
          entry.type === "blob" &&
          /^assets\/(img|uploads)\/.*\.(jpe?g|png|webp|gif|avif)$/i.test(entry.path)
      )
      .map((entry) => ({
        path: entry.path,
        name: entry.path.split("/").pop()
      }))
      .sort((a, b) => a.path.localeCompare(b.path));
  }

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        URL.revokeObjectURL(url);
        resolve(image);
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new ApiError("That file isn’t a photo Alpenglow can read.", 415));
      };
      image.src = url;
    });
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
      reader.onerror = () =>
        reject(new ApiError("The photo could not be read. Try another file.", 500));
      reader.readAsDataURL(blob);
    });
  }

  async function prepareImage(file) {
    if (!file) throw new ApiError("Choose a photo first.", 400);
    if (!/^image\//i.test(file.type || "")) {
      throw new ApiError("That file isn’t an image. Choose a JPG, PNG or WebP photo.", 415);
    }
    if (file.size > 20 * 1024 * 1024) {
      throw new ApiError("That photo is larger than 20 MB. Choose a smaller one.", 413);
    }

    const image = await loadImage(file);
    const max = 1800;
    const scale = Math.min(1, max / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);

    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.84)
    );
    if (!blob) {
      throw new ApiError("That photo could not be prepared. Try a different file.", 422);
    }
    if (blob.size > 4 * 1024 * 1024) {
      throw new ApiError(
        "The compressed photo is still larger than 4 MB. Try a smaller image.",
        413
      );
    }

    const stamp = new Date()
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\..+/, "")
      .replace("T", "-");
    const slug = A.slugify(String(file.name || "photo").replace(/\.[^.]+$/, "")) || "photo";
    const suffix = Math.random().toString(36).slice(2, 6);
    const path = "assets/uploads/" + stamp + "-" + suffix + "-" + slug + ".jpg";

    return {
      path,
      name: file.name || "photo.jpg",
      base64: await blobToBase64(blob),
      blob,
      objectUrl: URL.createObjectURL(blob),
      width,
      height,
      bytes: blob.size
    };
  }

  async function listCollaborators() {
    let collaborators = [];
    let invitations = [];
    let limited = false;

    try {
      collaborators = await request(
        repoPath("/collaborators?affiliation=direct&per_page=100")
      );
    } catch (error) {
      if (error.status === 403 || error.status === 404) limited = true;
      else throw error;
    }

    try {
      invitations = await request(repoPath("/invitations?per_page=100"));
    } catch (error) {
      /* Only repository admins can see pending invitations. */
    }

    return {
      collaborators: Array.isArray(collaborators) ? collaborators : [],
      invitations: Array.isArray(invitations) ? invitations : [],
      limited
    };
  }

  A.GitHub = {
    owner: OWNER,
    repo: REPO,
    branch: BRANCH,
    links,
    hasStoredToken: () => Boolean(readStoredToken()),
    connect,
    connectStored,
    disconnect: clearToken,
    getContent,
    getContentAt,
    saveContent,
    listCommits,
    listImages,
    prepareImage,
    listCollaborators,
    currentUser: () => user,
    currentRepo: () => repository
  };
})();
