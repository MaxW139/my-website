# Alpenglow

A visual traveller’s guide to Switzerland, with a password-protected studio for up to three editors.

The public site is plain HTML, CSS and JavaScript. The editor is a small dependency-free Ruby server that stores content, accounts, image uploads and version history on disk.

## Run it locally

Ruby 2.6 or newer is enough — WEBrick ships with the system Ruby on macOS.

```sh
ruby server.rb
```

Open:

- Public site: <http://127.0.0.1:4173/>
- Editor: <http://127.0.0.1:4173/admin>

The first visit to `/admin` creates the owner account. After that, the owner can add two more editors under **People**. Usernames, passwords and content all live in `data/` and are never served publicly by the server.

The server binds to `127.0.0.1` by default. Set `PORT` or `BIND` to change that:

```sh
PORT=8080 BIND=0.0.0.0 ruby server.rb
```

## Editing

Each section of the site has its own screen in the studio:

- **Places** — every card in the place finder, including restaurants, views, transport, parks, museums and the other categories.
- **Eat & drink** — the big restaurant feature, the short review list and the how-we-review note.
- **The other sections** — headings, photographs, routes, seasons, newsletter copy, footer credits and interface text.

The restaurant section deliberately starts with three editable example tables. Rename them, replace their scores and quotes, change the linked place, upload a new photograph, or use **Add a restaurant** to create a fresh one. **Reset to restaurant template** brings back the three examples at any time.

Every save creates a numbered version. **History** can preview or restore an older one. Image uploads go to `assets/uploads/` locally (or the configured uploads folder on a host).

The content flow is:

```text
data/content.json  ──save──▶  assets/js/content.js
       │                              │
       └── source of truth            └── what the public page loads
```

`content.seed.json` is used only when `data/content.json` does not exist yet.

## Hosting

Static hosting alone (GitHub Pages, a plain Vercel deployment, Netlify drop) can display the public site, but it cannot run `server.rb`. Login, saving, uploads and history all require the Ruby server **and persistent storage**. If a host offers only an ephemeral filesystem, content will disappear on the next deploy or restart.

### Render (Docker + persistent disk)

The included `render.yaml` describes a Docker web service with a 1 GB disk mounted at `/var/data`.

1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint** and select the repository.
3. Apply the blueprint. The persistent disk is required; Render’s free instance type does not support disks.
4. Open the generated `onrender.com` address, go to `/admin` and create the owner account.
5. Add the other two editors under **People**.

The container reads these environment variables:

| Variable | Purpose | Render value |
| --- | --- | --- |
| `ALPENGLOW_DATA_DIR` | Content, users, sessions, backups and revisions | `/var/data` |
| `ALPENGLOW_UPLOADS_DIR` | Uploaded images | `/var/data/uploads` |
| `BIND` | Network interface | `0.0.0.0` |
| `PORT` | HTTP port | supplied by Render |

### Docker anywhere

```sh
docker build -t alpenglow .
docker run -d \
  --name alpenglow \
  -p 8080:8080 \
  -v alpenglow-data:/data \
  -e PORT=8080 \
  -e BIND=0.0.0.0 \
  -e ALPENGLOW_DATA_DIR=/data \
  -e ALPENGLOW_UPLOADS_DIR=/data/uploads \
  alpenglow
```

Then open <http://127.0.0.1:8080/admin>.

### Connecting a domain

Once the app is running on a host:

1. Add the domain in the host’s dashboard (Render: **Settings → Custom Domains**).
2. At the registrar, create the DNS record the host asks for — usually a `CNAME` for `www` and an `A`/`ALIAS` record for the root.
3. Wait for DNS and the host’s automatic TLS certificate.

Do not point the domain at a static-only deployment if you expect the editor to save.

## Security notes

The server writes private runtime files into `data/` and `assets/uploads/`. They are intentionally ignored by git:

- `data/users.json` — password hashes and token versions
- `data/.session-secret` — signs login cookies
- `data/backups/` and `data/revisions/` — private snapshots
- `assets/uploads/` — uploaded photographs

The initial public git history contained an older copy of `data/users.json` and `data/.session-secret`. The session secret has been rotated and those paths are no longer tracked. Because the password hash was visible in that public history, change the owner password once you sign in (**People → Change password**). If you want the old values purged from GitHub entirely, the repository’s single commit needs to be rewritten and force-pushed — do that only when you are ready to replace the remote history.

Keep the data disk backed up. The studio keeps the last 60 revisions and 40 automatic backups, but those live on the same disk.

## Project map

```text
index.html                  public page shell
admin.html                  studio shell
assets/css/style.css        public design
assets/admin/               studio styles and scripts
assets/js/content.js        generated content fallback / static build
assets/js/render.js         renders the content model into the page
assets/js/main.js           filters, saved list, place modal, newsletter
data/content.json           live content (private to the server on a host)
content.seed.json           first-run content
server.rb                   WEBrick server, auth, API, uploads, revisions
Dockerfile                  production container
render.yaml                 Render blueprint with a persistent disk
```
