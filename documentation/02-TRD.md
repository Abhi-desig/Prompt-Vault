# Technical Requirements Document — PromptVault

| | |
|---|---|
| **Product** | PromptVault |
| **Document owner** | Engineering |
| **Status** | Living document — source of truth for architecture and technical decisions |
| **Version** | 1.0 |
| **Last updated** | 2026-08-05 |
| **Related** | [PRD](01-PRD.md) · [UI/UX](03-UI-UX-Design.md) · [Application Flow](04-Application-Flow.md) · [Backend Schema](05-Backend-Schema.md) · [Implementation Plan](06-Implementation-Plan.md) |

---

## 1. Scope

This document defines how PromptVault is built: its architecture, technology choices, layer boundaries, API surface, data access strategy, error contract, testing approach, constraints, and the reasoning behind each significant technical decision. Data modelling detail lives in the [Backend Schema](05-Backend-Schema.md); this document covers everything above and around it.

---

## 2. Architecture overview

### 2.1 Shape

PromptVault is a **single-process Next.js App Router application**. There is no separate backend service: server components, route handlers, and the service layer all run in the same Node process and talk to one relational database through Prisma.

```
┌──────────────────────────────────────────────────────────────────┐
│                          Browser                                 │
│  Server-rendered HTML  +  a small set of "use client" islands    │
│  (FilterBar, PromptEditor, DiffView, VersionTimeline, …)         │
└───────────┬──────────────────────────────────┬───────────────────┘
            │ navigation (URL state)           │ fetch() for mutations
            ▼                                  ▼
┌───────────────────────────┐      ┌───────────────────────────────┐
│  Server Components        │      │  Route Handlers               │
│  src/app/**/page.tsx      │      │  src/app/api/**/route.ts      │
│  read-only, direct calls  │      │  validate → call → serialize  │
└───────────┬───────────────┘      └───────────────┬───────────────┘
            │                                      │
            └──────────────┬───────────────────────┘
                           ▼
            ┌──────────────────────────────────┐
            │  Service layer  src/lib/prompts.ts│   ← ALL business logic
            │  + diff · search · tags · models  │
            └──────────────┬───────────────────┘
                           ▼
            ┌──────────────────────────────────┐
            │  Prisma Client   src/lib/db.ts   │
            └──────────────┬───────────────────┘
                           ▼
            ┌──────────────────────────────────┐
            │  Relational database             │
            │  (PostgreSQL — see §3.2)         │
            └──────────────────────────────────┘
```

### 2.2 Layer contract

| Layer | Location | May import | Must never |
|---|---|---|---|
| **Pages / server components** | `src/app/**/page.tsx` | service layer, DTO serializers, components | contain business rules or query Prisma directly for anything non-trivial |
| **Route handlers** | `src/app/api/**/route.ts` | validation schemas, service layer, `apiError` | contain business rules; each handler is validate → call → serialize → catch |
| **Client components** | `src/components/*.tsx` (`"use client"`) | DTO types, `fetch`, formatting helpers | import Prisma, the service layer, or anything server-only |
| **Service layer** | `src/lib/prompts.ts` | Prisma, domain errors, pure helpers | import anything from `next/*` or HTTP-shaped types |
| **Pure helpers** | `src/lib/{diff,search,tags,models,format}.ts` | nothing app-specific | touch the database |

The rule that makes the rest work: **the service layer never imports Next.js, and route handlers never contain logic.** That is what allows every versioning rule to be tested as a plain async function call, with no HTTP and no React.

### 2.3 Rendering and data flow

- **Reads are server-rendered.** Every page is an async server component that calls the service layer directly, `await`s in parallel where independent (`Promise.all`), and passes serialized DTOs to client islands.
- **Writes go through the JSON API.** Client components `fetch` a route handler, then call `router.refresh()` to re-run the server component and pick up the new state. There is no client-side store; the server is the single source of truth.
- **Filter state lives in the URL.** `FilterBar` pushes a new URL rather than holding state, so a filtered view is shareable, reloadable, and traversable with back/forward. Current values arrive as props from the server page, so no client component calls `useSearchParams` — and therefore no `<Suspense>` boundary is required.

---

## 3. Technology stack

### 3.1 Dependencies

| Layer | Technology | Version | Why |
|---|---|---|---|
| Runtime | Node.js | ≥ 20.9.0 | Required by Next 16. |
| Framework | Next.js (App Router) | 16.2.12 | Server components remove the read-path API layer entirely; route handlers cover writes. One deployable unit. |
| UI | React | 19.2.8 | Bundled with Next 16. |
| Language | TypeScript | 5.9.3 | `strict` mode; the service-layer return types are the internal contract. |
| Styling | Tailwind CSS | 4.3.3 (`@tailwindcss/postcss`) | Utility-first with a CSS-first `@theme` config; no separate `tailwind.config.js`. |
| ORM | Prisma | 6.19.3 | Typed queries, migrations, and a schema file that doubles as data-model documentation. |
| Validation | Zod | 4.4.3 | One schema per request shape; the wire contract is readable in a single file. |
| Diffing | `diff` | 9.0.0 | `diffLines` + `diffWordsWithSpace`; battle-tested, no rendering opinions. |
| Class merging | `clsx` | 2.1.1 | Conditional class names. |
| Testing | Vitest | 4.1.10 | Fast, native ESM/TS, no transform config. |
| Seeding / scripts | `tsx` | 4.23.1 | Run TypeScript scripts without a build step. |

### 3.2 Database

`prisma/schema.prisma` declares `provider = "postgresql"`, reading `DATABASE_URL` from the environment.

> **⚠ Known inconsistency.** The repository was migrated from SQLite to PostgreSQL (commit `145a7e8`), but the committed migration `prisma/migrations/20260729092628_init/migration.sql` is still SQLite-flavoured DDL (`DATETIME`, `TEXT NOT NULL PRIMARY KEY`), and `.env.example` and `README.md` still describe `file:./dev.db`. Applying that migration against PostgreSQL will fail. See [§8.1](#81-open-technical-debt) and [Implementation Plan — Phase 0](06-Implementation-Plan.md#phase-0--environment-correction-blocking).

The data model is provider-portable by design: no provider-specific column types, no raw SQL, and case-insensitive search implemented without `mode: "insensitive"` (which the SQLite connector does not support) — see [§6.2](#62-search).

### 3.3 Build and tooling configuration

| File | Purpose | Notable content |
|---|---|---|
| `next.config.ts` | Next configuration | `serverExternalPackages: ["@prisma/client", ".prisma/client"]` — Prisma's query engine is a native binary and must stay out of the bundler so route handlers load the real client at runtime. |
| `tsconfig.json` | TypeScript | `strict`, path alias `@/* → src/*`. |
| `vitest.config.ts` | Test runner | Node environment; `globalSetup` builds a throwaway database; `DATABASE_URL` injected via `test.env` **before** any import of `src/lib/db.ts`; `fileParallelism: false` and `maxWorkers: 1` so concurrent writers never contend. |
| `postcss.config.mjs` | Tailwind v4 pipeline | Single `@tailwindcss/postcss` plugin. |
| `package.json` | Scripts | `build` runs `prisma generate && next build`; `postinstall` runs `prisma generate` so a fresh clone has a client before typechecking. |

---

## 4. Module inventory

### 4.1 `src/lib` — logic

| Module | LOC | Responsibility |
|---|---|---|
| `prompts.ts` | 712 | **The service layer.** Every read and write. All versioning rules. |
| `diff.ts` | 266 | Pure version comparison. Returns structured data — never HTML or class names. |
| `validation.ts` | 125 | Zod schemas for every request; length limits; query-string parsing; `ZodError` → field-error map. |
| `models.ts` | 157 | Model registry (12 entries): id, label, vendor, kind, badge classes. Normalization and fallback metadata for unknown models. |
| `tags.ts` | 79 | Slugify, normalize, dedupe, compare, and transactionally upsert tags. |
| `dto.ts` | 62 | Date → ISO-string serialization so server-component props and API responses have identical shapes. |
| `format.ts` | 48 | Absolute/relative date formatting and pluralization. |
| `search.ts` | 48 | `searchText` construction and query normalization. |
| `api.ts` | 46 | Domain error → HTTP response mapping; safe JSON body parsing. |
| `errors.ts` | 41 | `NotFoundError` (404), `ValidationError` (400), `ConflictError` (409). |
| `db.ts` | 21 | Prisma singleton (HMR-safe via `globalThis`) and the `OWNER_ID` constant. |

### 4.2 `src/components` — presentation

| Component | Type | Responsibility |
|---|---|---|
| `ui.tsx` | server | Shared primitives: `surface`, button classes, `Badge`, `ModelBadge`, `VersionBadge`, `TagChip`, `EmptyState`, `PromptBody`. |
| `PromptCard.tsx` | server | Vault grid card. |
| `PromptWorkbench.tsx` | client | Detail screen shell: read/edit toggle, favorite, delete, restore, metadata sidebar. |
| `PromptEditor.tsx` | client | Create **and** edit form — identical fields, differing only in endpoint and confirmation wording. |
| `VersionTimeline.tsx` | client | History list plus the two comparison radio columns and per-version restore. |
| `DiffView.tsx` | client | Pure projection of a `VersionDiff`: unified/side-by-side, only-changes filter. |
| `FilterBar.tsx` | client | Search (debounced 250 ms), model select, sort select, favorites toggle, tag chips, `/` shortcut. |
| `TagInput.tsx` | client | Chip-based tag entry: Enter/comma to commit, Backspace to remove, suggestions from existing vocabulary. |
| `ModelPicker.tsx` | client | Registry dropdown with an "Other…" free-text escape hatch. |
| `ConfirmButton.tsx` | client | Two-step inline confirmation for destructive/irreversible actions. |
| `CopyButton.tsx` | client | Clipboard write with `copied` / `failed` feedback. |

---

## 5. API specification

All endpoints are JSON over HTTP, served by Next route handlers under `/api`. Full request/response bodies are in the [Backend Schema §5](05-Backend-Schema.md#5-api-contracts).

### 5.1 Endpoint table

| Method | Route | Success | Description |
|---|---|---|---|
| `GET` | `/api/prompts` | 200 | List with `?q=` `&tag=` (repeatable, ANDed) `&model=` `&sort=` `&favorites=1` `&deleted=1` `&limit=` `&offset=` |
| `POST` | `/api/prompts` | 201 | Create prompt + version 1 |
| `GET` | `/api/prompts/:id` | 200 | Current version + full timeline |
| `PATCH` | `/api/prompts/:id` | 200 | **Append** a new version; omitted fields inherit |
| `DELETE` | `/api/prompts/:id` | 204 | Soft delete (trash) |
| `POST` | `/api/prompts/:id/restore` | 200 | Undo a soft delete |
| `DELETE` | `/api/prompts/:id/permanent` | 204 | Destroy prompt and all versions |
| `POST` | `/api/prompts/:id/favorite` | 200 | `{ isFavorite }` sets; empty body toggles |
| `GET` | `/api/prompts/:id/versions` | 200 | Timeline (bodies omitted) |
| `GET` | `/api/prompts/:id/versions/:n` | 200 | One version, in full |
| `POST` | `/api/prompts/:id/versions/:n/restore` | 200 | **Append** a copy of version *n* |
| `GET` | `/api/prompts/:id/diff?from=&to=` | 200 | Structured diff; defaults to previous vs current |
| `GET` | `/api/tags` | 200 | Tag vocabulary with usage counts |
| `GET` | `/api/models` | 200 | `{ known, inUse }` |

### 5.2 Response conventions

- `PATCH /api/prompts/:id`, `POST …/restore`, and `POST …/versions/:n/restore` return `{ detail, createdVersion, versionNumber }`. `createdVersion: false` means the submitted content matched what was already stored — no row was written.
- Every other endpoint returns the resource directly.
- `204` responses have no body.

### 5.3 Error contract

One shape, produced in exactly one place (`src/lib/api.ts`):

```jsonc
{ "error": "Human-readable message", "fields": { "title": ["Title is required"] } }
```

| Status | Cause | Source |
|---|---|---|
| `400` | Zod parse failure or malformed JSON body | `ZodError` → `fieldErrors()`, or `ValidationError` |
| `404` | Prompt or version does not exist / not owned | `NotFoundError` |
| `409` | Concurrent write raced for the same version number | `ConflictError`, raised from a Prisma `P2002` |
| `500` | Unexpected — logged server-side, generic message returned | anything else |

`fields` is present only for validation failures that map to named inputs.

### 5.4 Handler template

Every route handler is the same four lines of structure:

```ts
export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;                                   // Next 16: params is a Promise
    const input = updatePromptSchema.parse(await readJsonBody(request));
    return NextResponse.json(await updatePrompt(id, input));
  } catch (error) {
    return apiError(error);                                        // single mapping point
  }
}
```

---

## 6. Key technical decisions

Each decision is recorded as **context → decision → consequence**.

### 6.1 Content lives on versions, not on prompts

**Context.** "Never overwrite an edit" is easy to state and easy to violate; any `UPDATE` on a content column breaks it.

**Decision.** `Prompt` holds no editable content — only identity, `ownerId`, `isFavorite`, `deletedAt`, timestamps, and a pointer to the current version. Title, body, model, and tags all live on `PromptVersion`, which is written once and never updated.

**Consequences.**
- The guarantee is structural: there is nothing on `Prompt` to overwrite.
- Every read of "the prompt" is a join to `currentVersion`; the pointer is indexed and unique.
- Tags attach to a *version*, so retagging is a real edit that appears in diffs.
- `Prompt.currentVersionId` is nullable only because the prompt row must exist before its first version can reference it; the create transaction always sets it before committing.

### 6.2 Search reads one denormalized, pre-lowercased column

**Context.** Prisma's SQLite connector has no `mode: "insensitive"`, and `LIKE` folding differs between SQLite and PostgreSQL. Searching title + body + model + tag names would otherwise mean a multi-column `OR` plus a join through two tag tables.

**Decision.** Each `PromptVersion` stores `searchText` — lowercased, whitespace-collapsed `title + body + model + tag names` — built by `buildSearchText()` at write time. Queries lowercase the needle and run a single `contains` against that indexed column.

**Consequences.**
- Identical behaviour on every provider; tag names become searchable for free.
- One indexed column read instead of an OR-plus-join.
- The column must be rebuilt on write — but versions are immutable, so "on write" only ever means "when a version is created", which happens in exactly one place per service function.
- **Known limitation:** a literal `%` or `_` in the query acts as a `LIKE` wildcard and over-matches. Removed by the full-text-search upgrade ([§9.2](#92-full-text-search)).

### 6.3 Restore appends; it does not rewind

**Context.** The intuitive implementation of "restore v1" is to move the head pointer back, or to delete everything after v1. Both destroy work.

**Decision.** `restoreVersion()` copies v1's content into a **new** version at the head, sets `restoredFromVersionId`, and writes the note `Restored from v{n}`.

**Consequences.**
- History stays strictly append-only and the restore is itself an auditable entry.
- The timeline can render `↺ from v1`, and the detail screen can link to the originating comparison.
- Restoring content that already matches the head is a no-op rather than a duplicate.

### 6.4 One append path, protected by a database constraint

**Context.** Two concurrent edits both read head = v3 and both try to write v4. Renumbering silently would hide that one user was editing a stale copy.

**Decision.** All post-v1 version creation funnels through a single private `appendVersion()` helper inside a transaction. `@@unique([promptId, versionNumber])` is load-bearing: the loser of the race gets Prisma error `P2002`, which is translated into a `ConflictError` → `409` with a recovery instruction.

**Consequences.**
- The append rule, the search index, and the current-version pointer can only ever be updated together.
- Lost updates are impossible; the honest outcome is surfaced to the user.
- Under heavy concurrency this is optimistic — appropriate for a single-user product, revisited if multi-user editing arrives.

### 6.5 No-op saves write nothing

**Context.** Opening the editor and pressing save should not litter the history.

**Decision.** `updatePrompt()` compares the resolved next state (title, body, model, tag set — order- and case-insensitive) against the current version. If identical, it returns `createdVersion: false` without writing. The **note is deliberately excluded** from the comparison: a note describes a change, so it cannot itself be the change.

**Consequence.** The UI distinguishes "Saved as v3" from "No changes to save", which is the honest report in each case.

### 6.6 Diff logic returns data, not markup

**Context.** Diff renderers that emit HTML are untestable and lock the presentation to one design.

**Decision.** `computeVersionDiff()` returns `{ from, to, fields, tags, rows, summary }` where each row carries `kind`, `text`, `fromLine`, `toLine`, and optional word-level `segments`. `DiffView` only picks colours and layout.

**Consequences.**
- Diff behaviour is unit-tested without React or a database.
- Two significant refinements live in the pure layer:
  - **Pairing.** `diffLines` reports an edited line as a removal followed by an addition. Runs of removals and additions are paired index-wise and word-diffed to recover intra-line detail.
  - **Similarity threshold.** Paired lines sharing < 30% of their characters are left as clean remove/add rather than being shredded into word-level confetti.
  - **Trailing-newline normalization.** Both sides are normalized to end with `\n` before diffing, so `"one"` vs `"one\ntwo"` reports one added line instead of a full rewrite; `splitLines()` strips the artifact back out.

### 6.7 Filter state lives in the URL, not in React

**Decision.** `FilterBar` reads current values from server-supplied props and writes changes by `router.push`-ing a new URL.

**Consequences.** Shareable filtered views, working back/forward, reload-safe state, and no `useSearchParams` — hence no `<Suspense>` boundary. Search input is debounced 250 ms so typing does not fire a round trip per keystroke.

### 6.8 The model column is free-form

**Decision.** `PromptVersion.model` is a plain string, normalized to `lowercase-with-hyphens`. `src/lib/models.ts` is a code-level registry supplying labels, vendors, kinds, and badge colours for 12 known models; unknown values render title-cased with neutral styling.

**Consequences.** New model releases need no migration and never block a save. The registry changes on vendor announcements, not on user action, so keeping it in code is correct.

### 6.9 Tags deduplicate on a slug, not a name

**Decision.** `Tag.slug` carries the unique constraint; `Tag.name` preserves the first display form typed by the user. `normalizeTagNames()` trims, drops blanks and unslugifiable input (e.g. `"!!!"`), truncates to 40 characters, dedupes by slug, and caps at 12 per prompt.

**Consequence.** "Video", "video", and " VIDEO " resolve to one row while the user still sees the capitalization they chose.

### 6.10 Prisma client is a `globalThis` singleton

**Decision.** `src/lib/db.ts` stashes the client on `globalThis` outside production.

**Consequence.** Next's dev server hot-reloads modules on every edit; without this, each reload would construct a new client and open a new connection pool until the database refused connections.

---

## 7. Non-functional requirements

### 7.1 Performance

| Requirement | Target | How it is met |
|---|---|---|
| Vault list render | p95 < 500 ms at 500 prompts | Single indexed query + `count` in parallel; `updatedAt` bumped on write so "recently edited" is an indexed column read rather than a subquery over versions. |
| Detail render | p95 < 300 ms | One query with `currentVersion` + version summaries; version **bodies are omitted** from the timeline select. |
| Diff render | p95 < 300 ms for a 500-line body | Line diff + bounded word diff on paired lines only. |
| Search | p95 < 400 ms at 5,000 versions | Indexed `searchText` column. |
| Payload discipline | — | `/versions` returns summaries without bodies; a prompt edited fifty times would otherwise return fifty copies of a long body. |

### 7.2 Reliability and data integrity

- **Zero tolerance for version mutation.** A `PromptVersion` row, once written, is never updated. Only permanent deletion of the parent prompt removes versions, and it removes all of them at once.
- Multi-row writes (create, append) run inside `prisma.$transaction`.
- The unique constraint on `(promptId, versionNumber)` is enforced by the database, not by application code.
- Hard delete breaks the `Prompt → currentVersion` foreign key before deleting, so the circular reference does not have to be resolved during the cascade.

### 7.3 Security

| Concern | Position in v1 |
|---|---|
| Authentication | **None.** Single-user local product; every row is owned by the constant `OWNER_ID = "local"` and every query filters on it. |
| Authorization | Structurally present but trivially satisfied — `ownerId` is threaded through every service query, so adding sessions means populating the column, not reshaping tables. |
| Injection | All access is via Prisma's parameterized query builder. No raw SQL anywhere. |
| XSS | React escapes by default; prompt bodies render inside `<pre>`; the diff layer emits data, never markup. |
| Input limits | Enforced server-side by Zod regardless of client behaviour: title 200, body 50,000, note 280, model 60, 12 tags × 40 chars. |
| Error leakage | Unexpected errors are logged server-side and returned as a generic `500`. |
| Secrets | Only `DATABASE_URL`; never committed (`.env.example` documents the shape). |

> **Deployment note.** Because there is no authentication, an exposed deployment is world-writable. Until auth ships, deploy behind network-level access control or keep it local. This is called out in [Implementation Plan — Phase 7](06-Implementation-Plan.md#phase-7--post-v1-candidates).

### 7.4 Accessibility

Requirements are specified in [UI/UX §8](03-UI-UX-Design.md#8-accessibility-guidelines). Technical enforcement points:

- `:focus-visible` outline defined globally in `globals.css` for every interactive element.
- Diff changes marked with `+` / `−` glyphs as well as colour.
- Toggles expose `aria-pressed`; radio inputs carry explicit `aria-label`s; status regions use `role="status"` / `role="alert"`.
- `color-scheme: light dark` so browser-rendered scrollbars and form controls match the theme.

### 7.5 Browser support

Evergreen Chrome, Firefox, Safari, and Edge. Clipboard writes require a secure context; `CopyButton` degrades to a visible "Copy failed" state rather than failing silently.

---

## 8. Constraints and technical debt

### 8.1 Open technical debt

| # | Item | Impact | Resolution |
|---|---|---|---|
| D1 | **Migration/provider mismatch.** `schema.prisma` says `postgresql`; the only committed migration is SQLite DDL. `.env.example` and `README.md` still describe `file:./dev.db`. | A fresh clone cannot reproduce the database. **Blocking for any deployment.** | Regenerate the baseline migration against PostgreSQL; update `.env.example` and the README. [Phase 0](06-Implementation-Plan.md#phase-0--environment-correction-blocking) |
| D2 | `%` and `_` in a search query act as `LIKE` wildcards. | Over-matching, not failure. | Full-text search ([§9.2](#92-full-text-search)). |
| D3 | No authentication. | Any deployment is world-writable. | Populate `ownerId` from a session. |
| D4 | `npm audit` reports 3 high-severity advisories in `postcss` and `sharp`, both transitive dependencies of Next.js. `npm audit fix --force` "resolves" them by downgrading to `next@9`. | Accepted risk; not exploitable in this app's usage. | Wait for updated Next pins. |
| D5 | Prisma pinned to 6.x. Prisma 7 requires driver adapters. | None today. | Planned migration, deliberately not bundled into the initial build. |
| D6 | Test suite covers the service layer, not route handlers or components. | Handler wiring and UI regressions are caught only by manual verification. | Add route-handler integration tests ([Phase 6](06-Implementation-Plan.md#phase-6--hardening-and-verification)). |
| D7 | Restore is offered only from the timeline, not from the diff view. | Minor friction in the primary recovery flow. | Product decision Q4 in the [PRD](01-PRD.md#8-open-questions). |

### 8.2 Accepted constraints

- **Single writer assumed.** Version numbering is optimistic; conflicts surface rather than being merged.
- **No background jobs.** Everything happens in the request cycle. The trash never auto-purges.
- **Offset pagination.** Adequate at expected vault sizes; would need keyset pagination at very large scale.
- **`npm run dev` and HMR.** If the app renders but nothing interactive responds, the dev server's HMR WebSocket is being blocked by a proxy — Turbopack's dev runtime waits on it before hydrating. `npm run build && npm start` has no HMR dependency.

---

## 9. Integrations and upgrade paths

### 9.1 External integrations

**None.** PromptVault has no third-party runtime dependencies: no model APIs, no analytics, no auth provider, no object storage, no email. The only external system is the database. This is deliberate — it keeps the product deployable as a single container with one connection string.

### 9.2 Full-text search

Replace the `contains` filter in `buildPromptWhere()` (`src/lib/prompts.ts`) with a `tsvector` query on PostgreSQL, or an FTS5 virtual table on SQLite. This removes the `%`/`_` quirk (D2) and adds relevance ranking and stemming. Because search is confined to one function and one column, the blast radius is small.

### 9.3 Authentication

`Prompt.ownerId` already exists and is threaded through every query via the `OWNER_ID` constant in `src/lib/db.ts`. Adding real auth means replacing that constant with a value read from the session and adding an index-aware `ownerId` filter to the remaining owner-agnostic queries (`listTags`, `listModelsInUse`, `getVersion`, `diffVersions`). No table reshaping is required.

### 9.4 Prisma 7

Requires driver adapters (e.g. `@prisma/adapter-better-sqlite3`, `@prisma/adapter-pg`). A worthwhile migration; it touches only `src/lib/db.ts`.

---

## 10. Testing strategy

### 10.1 Current coverage

42 tests across three files, run by Vitest against a throwaway database rebuilt from the committed migrations on every run (`tests/global-setup.ts`, `tests/test-db.ts`).

| File | Tests | Scope |
|---|---|---|
| `tests/versioning.test.ts` | 17 | `createPrompt`, `updatePrompt`, `restoreVersion`, version numbering |
| `tests/search.test.ts` | 15 | search, filters, sorting, pagination, soft delete, facets |
| `tests/diff.test.ts` | 10 | `computeVersionDiff` |

### 10.2 Invariants under test

- An edit appends v2 and leaves v1's row **byte-identical**.
- A no-op save (same title/body/model/tag set in any order or casing) writes nothing.
- A tag-only edit is a real change and appears under `tags.added` in the diff.
- Restoring v1 while the head is v3 creates v4 and leaves v2 and v3 intact.
- A duplicate `versionNumber` is rejected by the database, and a moved head surfaces as a `409` rather than a lost edit.
- Search is case-insensitive across title, body, and tag name, and searches the **current** version, not history.
- Multiple tag filters AND together rather than OR.
- Soft delete hides a prompt from the list, keeps it fetchable, and restores with history intact.

### 10.3 Verification beyond unit tests

- `npm run typecheck` — `tsc --noEmit`.
- End-to-end browser verification against the production build: diff toggles, comparison selectors, `/`-to-search, editing (including the "Saved as v2 — v1 is kept in history" confirmation), the no-op save path, restore-with-confirmation, and the delete flow — 24 checks, no console errors, no horizontal overflow on mobile.

### 10.4 Gaps

Route handlers, client components, and accessibility are not covered by automated tests. See D6 and [Implementation Plan — Phase 6](06-Implementation-Plan.md#phase-6--hardening-and-verification).

---

## 11. Environments and operations

### 11.1 Configuration

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Database connection string. |
| `NODE_ENV` | implicit | Controls Prisma log level and the client singleton behaviour. |

### 11.2 Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | `prisma generate && next build` |
| `npm start` | Serve the production build |
| `npm test` | Vitest suite against a throwaway database |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:migrate` | Create a migration after editing the schema |
| `npm run db:seed` | Seed 12 example prompts with real edit histories (no-ops if prompts exist) |
| `npm run db:reset` | Drop, re-migrate, re-seed |
| `npm run db:studio` | Browse the database in Prisma Studio |

The seed goes **through the service layer**, so it exercises real versioning: several prompts have two or three versions and one has been restored, giving the history and diff screens something real to show on a fresh clone.

### 11.3 Deployment

Single Node process. `prisma migrate deploy` must run before the app starts. The only stateful dependency is the database. No CDN, queue, or cache is required.

**Pre-deployment blockers:** D1 (migration/provider mismatch) and D3 (no authentication, if the deployment is publicly reachable).
