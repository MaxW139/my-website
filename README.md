# Alpenglow

A visual traveller’s guide to Switzerland, with a three-person editor that publishes straight to GitHub. No server, no database, no CMS.

- **Public guide:** <https://maxw139.github.io/my-website/>
- **Editor:** open the guide and choose **Edit**, or go to <https://maxw139.github.io/my-website/admin.html>

## How it works

The public site is plain HTML, CSS and JavaScript. The editor is the same static site with a GitHub connection: it reads `data/content.json`, writes every save back to the repository as a commit, and regenerates `assets/js/content.js` so the public page can render without a build step.

```text
data/content.json  ──save──▶  Git commit  ──▶  GitHub Pages
       │                         │
       │                         └── full revision history
       └── assets/js/content.js  ──▶  public guide
```

There is one website. The editor opens over the guide in an overlay, so there is no separate admin deployment and no redirect. Direct `admin.html` remains available as a fallback.

## Editing

1. Open the guide and choose **Edit** in the header, **Edit this guide** in the phone menu, or **Editor login** in the footer.
2. Connect GitHub with a personal access token (one-time setup per browser).
3. Edit any section, upload photos, and choose **Save changes**.
4. The guide behind the editor updates immediately. GitHub Pages publishes the committed version for everyone else, usually within a minute.

Every save is a commit. **History** lists the last 30 saves, previews any version, and restores an old one as a new commit — nothing is overwritten or lost.

### When two people save at once

The editor remembers the version you opened. If someone saves first, **Save changes** offers **Merge my changes** instead of overwriting their work:

- changes to different fields are combined automatically;
- places, reviews, seasons and photo credits are matched by their stable ids, so adding or editing different entries also combines;
- only fields that both people changed ask you to choose **Keep mine** or **Use latest**;
- photos you uploaded but have not saved yet stay attached to the merge.

The merged result appears in the editor as unsaved changes. Review it, then choose **Save merged version** (or **Review in editor** first). The other person’s save remains in History, and the merged save becomes the next version on top of it.

### Connecting GitHub

The editor never stores a password. It uses a GitHub token that you create and can revoke at any time.

**Owner (Max):**

1. Open [Create a fine-grained token](https://github.com/settings/personal-access-tokens/new?name=Alpenglow%20editor&description=Edit%20the%20Alpenglow%20guide&target_name=MaxW139&expires_in=90&contents=write).
2. Under **Repository access**, choose **Only select repositories** → `MaxW139/my-website`.
3. Under **Permissions → Repository permissions**, set **Contents** to **Read and write**.
4. Generate the token, copy it, and paste it into the editor.
5. Add the other two editors under [Repository access](https://github.com/MaxW139/my-website/settings/access) with **Write** permission.

**Editors:**

GitHub does not allow a fine-grained token to write to someone else’s personal repository, so use a classic token:

1. Open [Create a classic token](https://github.com/settings/tokens/new?scopes=repo&description=Alpenglow%20editor).
2. Select the **repo** scope and generate the token.
3. Paste it into the editor.

The token is kept in this browser only (or just this tab if **Remember this device** is unchecked). It is sent only to `api.github.com`. Use **Sign out** to remove it from the browser, and revoke it on GitHub if a device is lost.

## Local preview

The site is fully static, so any static file server works:

```sh
ruby -run -e httpd . -p 4173
```

Open <http://127.0.0.1:4173/>. The editor works locally too — it still saves to GitHub, so local edits publish to the live guide.

Opening `index.html` directly with `file://` shows the guide, but the editor needs an `http://` origin for browser storage and GitHub API calls.

## Content and photos

- `data/content.json` is the source of truth.
- `assets/js/content.js` is generated from it on every save and is what the public page loads first.
- Photos already in `assets/img/` can be chosen from the photo picker.
- New photos are resized to 1800px, converted to JPEG and committed to `assets/uploads/` with the content in the same save.
- Photo credits live in the footer section of the editor.

The public page also asks for `data/content.json` once after loading. If GitHub Pages is still serving a cached `content.js`, the newer JSON is rendered instead.

## GitHub Pages

The site is published from the `main` branch at the repository root. `.nojekyll` keeps GitHub Pages from running Jekyll over the static files.

If Pages ever needs to be re-enabled:

1. Open **Settings → Pages** in the repository.
2. Set **Source** to **Deploy from a branch**.
3. Choose `main` and `/ (root)`, then save.

No build step, environment variables or persistent disk are required. The repository is the storage.

## Project map

```text
index.html                  public guide shell
admin.html                  editor shell
assets/css/style.css        public design
assets/admin/               editor styles and scripts
assets/admin/github.js      GitHub auth, content, images and history
assets/admin/merge.js       three-way merge for simultaneous edits
assets/js/content.js        generated content loaded by the public page
assets/js/render.js         renders the content model into the page
assets/js/main.js           filters, saved list, place modal, editor overlay
data/content.json           live content and the editor’s source of truth
assets/img/                 curated photography
assets/uploads/             photos uploaded through the editor
```

## A note on the old editor

The previous version used a Ruby server with custom passwords, local uploads and on-disk revisions. That server and its private `data/users.json` / `.session-secret` files have been removed. GitHub now handles identity and history, so there is no password database to maintain and no server to deploy.

The old public Git history still contains an earlier copy of the retired password data. It is no longer usable against this site, but if you reused the old owner password anywhere else, change it there.
