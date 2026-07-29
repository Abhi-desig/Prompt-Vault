# PromptVault

Save, organize, and version your AI prompts. **Editing a prompt never overwrites it** — every save appends a new immutable version, so you can read the full history, compare any two versions, and restore an earlier draft without losing what came after it.

Built with Next.js 16 (App Router), TypeScript, Prisma, SQLite, and Tailwind CSS v4.

---

## Quick start

```bash
npm install
cp .env.example .env
npx prisma migrate deploy   # creates prisma/dev.db from the committed migration
npm run db:seed             # 12 example prompts with real edit histories
npm run dev                 # http://localhost:3000
```

The seed is not just a list of prompts: several have two or three versions, and one has been restored to an earlier draft — so the history and diff screens have something real to show on a fresh clone.

> **Note on `npm run dev`:** if the app renders but nothing interactive responds (buttons, search, toggles), the dev server's HMR WebSocket is being blocked by a proxy — Turbopack's dev runtime waits on it before hydrating. `npm run build && npm start` has no HMR dependency and behaves normally.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` / `npm start` | Production build / serve |
| `npm test` | Vitest suite (42 tests) against a throwaway SQLite file |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:migrate` | Create a new migration after editing the schema |
| `npm run db:seed` | Seed (no-ops if the database already has prompts) |
| `npm run db:reset` | Drop, re-migrate, and re-seed |
| `npm run db:studio` | Browse the database in Prisma Studio |

---

## The three design decisions that shape everything else

### 1. A prompt holds no content — its versions do

```
Prompt                          PromptVersion  (immutable)
├─ id                           ├─ promptId
├─ ownerId                      ├─ versionNumber   ← unique per prompt
├─ currentVersionId ────────────┤  title
├─ isFavorite                   ├─ body
├─ deletedAt                    ├─ model
├─ createdAt                    ├─ note            ← "what changed?"
└─ updatedAt                    ├─ searchText      ← denormalized index
                                ├─ restoredFromVersionId
Tag                             └─ createdAt
├─ name  (display form)                │
└─ slug  (unique key) ──── PromptVersionTag ──┘
```

A `Prompt` row is pure identity: timestamps, a favorite flag, a soft-delete marker, and a pointer to its current version. Everything a user can change — title, body, model, tags — lives on `PromptVersion`.

This makes "never overwrite an edit" a *structural* property rather than a rule the code has to remember. There is nothing on `Prompt` to overwrite in the first place.

### 2. Restore is an append, not a rewind

Restoring v1 while the head is v3 does **not** delete v2 and v3, and does not move a pointer backwards. It creates **v4**, copying v1's content, with `restoredFromVersionId` set so the timeline can show `↺ from v1`. History stays strictly append-only, and the restore is itself an auditable entry.

`src/lib/prompts.ts` also guards against pointless versions: saving content identical to the current version writes nothing and reports `createdVersion: false`, so opening the editor and hitting save does not litter the history. A `note` is deliberately excluded from that comparison — a note describes a change, so it cannot *be* the change.

### 3. Search reads one denormalized, pre-lowercased column

Each version stores `searchText` = lowercased `title + body + model + tag names`. Two reasons:

- Prisma's SQLite connector has no `mode: "insensitive"`, so case-insensitive matching would otherwise depend on SQLite's `LIKE` folding rules — and behave differently again on Postgres. Comparing a lowercased needle to a lowercased column is identical everywhere.
- It collapses a multi-column `OR` plus a join through the tag tables into one indexed column read, which makes tag names searchable for free.

The cost is rebuilding the column on write — but because versions are immutable, "on write" only ever means "when a version is created", which happens in one place per service function.

**Known limitation:** a `%` or `_` typed into the search box acts as a `LIKE` wildcard, so it over-matches. See [Upgrade paths](#upgrade-paths).

---

## Layout

```
prisma/
  schema.prisma            Data model, heavily commented
  migrations/              Committed — `migrate deploy` reproduces the DB exactly
  seed.ts                  Goes through the service layer, so it exercises real versioning
src/lib/
  prompts.ts               ★ SERVICE LAYER — all business logic. Read this first.
  diff.ts                  Version comparison (structured output, no HTML)
  search.ts                searchText construction + query normalization
  tags.ts                  Slugify, normalize, dedupe, upsert
  models.ts                Model registry: labels, vendors, badge colors
  validation.ts            Zod schemas for every request
  errors.ts / api.ts       Domain errors and their single HTTP mapping
  dto.ts / format.ts       Date serialization for client props; date formatting
src/app/
  page.tsx                 Vault: search, filter, sort, paginate
  prompts/new/             Create
  prompts/[id]/            Detail + inline editor
  prompts/[id]/history/    Timeline + version comparison + restore
  api/...                  Thin route handlers over the service layer
src/components/            PromptCard, FilterBar, PromptEditor, DiffView, VersionTimeline, …
tests/                     Vitest against the service layer
```

**All business logic is in `src/lib/prompts.ts`.** Route handlers only validate input and shape responses. That is what makes the versioning rules testable without HTTP, and it is the file to read first when reviewing.

---

## API

| Method | Route | Notes |
|---|---|---|
| `GET` | `/api/prompts` | `?q=` `&tag=` (repeatable, ANDed) `&model=` `&sort=` `&favorites=1` `&deleted=1` `&limit=` `&offset=` |
| `POST` | `/api/prompts` | Creates the prompt and its version 1 → `201` |
| `GET` | `/api/prompts/:id` | Current version + full timeline |
| `PATCH` | `/api/prompts/:id` | **Appends a new version.** Omitted fields inherit from the current one |
| `DELETE` | `/api/prompts/:id` | Soft delete (trash) → `204` |
| `POST` | `/api/prompts/:id/restore` | Undo a soft delete |
| `DELETE` | `/api/prompts/:id/permanent` | Destroys the prompt and every version → `204` |
| `POST` | `/api/prompts/:id/favorite` | `{ isFavorite }` to set, empty body to toggle |
| `GET` | `/api/prompts/:id/versions` | Timeline (bodies omitted) |
| `GET` | `/api/prompts/:id/versions/:n` | One version, in full |
| `POST` | `/api/prompts/:id/versions/:n/restore` | **Appends** a copy of version `n` |
| `GET` | `/api/prompts/:id/diff?from=&to=` | Structured diff; defaults to previous vs current |
| `GET` | `/api/tags` | Tags with usage counts (current versions of live prompts only) |
| `GET` | `/api/models` | Known registry + models actually in use |

`PATCH` and both restore endpoints return `{ detail, createdVersion, versionNumber }` — `createdVersion: false` means the submitted content matched what was already there. Every other endpoint returns the resource directly.

Errors are uniform: `{ error: string, fields?: { field: string[] } }` with `400` for validation, `404` for missing, `409` on a concurrent-edit conflict.

### Example

```bash
# Create
ID=$(curl -s -X POST localhost:3000/api/prompts -H 'Content-Type: application/json' \
  -d '{"title":"Drone shot","body":"line one\nline two","model":"veo","tags":["video"]}' \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["id"])')

# Edit → becomes v2, v1 untouched
curl -s -X PATCH localhost:3000/api/prompts/$ID -H 'Content-Type: application/json' \
  -d '{"body":"line one\nline two changed","note":"tightened wording"}'

# What changed?
curl -s "localhost:3000/api/prompts/$ID/diff?from=1&to=2"

# Restore v1 → becomes v3; v2 stays exactly where it was
curl -s -X POST localhost:3000/api/prompts/$ID/versions/1/restore
```

---

## Tests

```bash
npm test
```

42 tests over the service layer, using their own `prisma/test.db` built fresh from the committed migrations on every run. The ones worth knowing about:

- an edit appends v2 and leaves v1's **row byte-identical** to before the edit
- a no-op save (same title/body/model/tag set, in any order or casing) writes nothing
- a tag-only edit *is* a real change, and shows up under `tags.added` in the diff
- restoring v1 while the head is v3 creates v4 and leaves v2 and v3 intact
- a duplicate `versionNumber` is rejected by the database, and a moved head surfaces as a `409` conflict rather than silently losing an edit
- search is case-insensitive across title, body, and tag name — and searches the *current* version, not history
- multiple tag filters AND together rather than OR
- soft delete hides a prompt from the list, keeps it fetchable, and restores with history intact

Also verified end-to-end in a real browser against the production build: the diff toggles, comparison selectors, `/`-to-search, editing (including the "Saved as v2 — v1 is kept in history" confirmation), the no-op save path, restore-with-confirmation, and the delete flow — 24 checks, no console errors, no horizontal overflow on mobile.

---

## Upgrade paths

**Postgres.** Change `provider` in `prisma/schema.prisma` to `postgresql`, point `DATABASE_URL` at your server, and re-run migrations. No model or query changes are needed — the `searchText` approach was chosen partly because it behaves identically on both.

**SQLite FTS5 / Postgres full-text search.** Replace the `contains` filter in `buildPromptWhere` (`src/lib/prompts.ts`) with a raw query against an FTS5 virtual table, or with `to_tsvector` on Postgres. This also removes the `%`/`_` wildcard quirk and adds relevance ranking and stemming.

**Authentication.** `Prompt.ownerId` already exists and is threaded through every query via the `OWNER_ID` constant in `src/lib/db.ts`. Adding real auth means populating that column from a session instead of reshaping tables.

Not implemented: prompt sharing or public links, variable templating (`{{input}}`), folders/collections, import/export, and calling model APIs from the app.

---

## Notes

- `npm audit` reports 3 high-severity advisories in `postcss` and `sharp`. Both are transitive dependencies of Next.js itself; `npm audit fix --force` "resolves" them by downgrading to `next@9`, so they are left alone until Next ships updated pins.
- Prisma is pinned to 6.x. Prisma 7 requires driver adapters (e.g. `@prisma/adapter-better-sqlite3`) — a worthwhile migration, but not one to bundle into an initial build.
