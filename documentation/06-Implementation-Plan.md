# Implementation Plan — PromptVault

| | |
|---|---|
| **Product** | PromptVault |
| **Document owner** | Engineering |
| **Status** | Living document — source of truth for phasing, milestones, and sequencing |
| **Version** | 1.0 |
| **Last updated** | 2026-08-05 |
| **Related** | [PRD](01-PRD.md) · [TRD](02-TRD.md) · [UI/UX](03-UI-UX-Design.md) · [Application Flow](04-Application-Flow.md) · [Backend Schema](05-Backend-Schema.md) |

---

## 1. How to read this plan

Phases 1–6 describe the v1 build, **which is complete and in the repository**. They are documented as a plan rather than a changelog for two reasons: they record the dependency order that made the build work (and would make a rebuild or a fork work), and they define what "done" means for each area so that later changes can be checked against it.

**Phase 0 is not complete and blocks deployment.** It is listed first because it must be resolved before anything ships.

Phase 7 is forward-looking.

| Marker | Meaning |
|---|---|
| ✅ | Delivered and verified |
| ⚠️ | Delivered with known debt |
| ❌ | Not started |

Estimates are in **ideal engineering days** for one engineer familiar with the stack.

---

## 2. Status summary

| Phase | Title | Status | Est. | Blocking? |
|---|---|---|---|---|
| **0** | **Environment correction** | ❌ **Not started** | **1.0 d** | **Yes — blocks all deployment** |
| 1 | Foundation and data model | ✅ Complete | 2.0 d | — |
| 2 | Service layer and versioning core | ✅ Complete | 3.0 d | — |
| 3 | API surface | ✅ Complete | 1.5 d | — |
| 4 | Design system and read screens | ✅ Complete | 2.5 d | — |
| 5 | Write, compare, and recover screens | ✅ Complete | 3.5 d | — |
| 6 | Hardening and verification | ⚠️ Partial | 2.0 d *(1.0 d remaining)* | — |
| 7 | Post-v1 candidates | ❌ Backlog | 14–20 d | — |

**Delivered:** ~12.5 days across phases 1–6.
**Remaining to a deployable v1:** Phase 0 (1.0 d) + Phase 6 remainder (1.0 d) = **2.0 days**.

---

## Phase 0 — Environment correction *(blocking)*

**Goal:** a fresh clone can build, migrate, seed, and run against PostgreSQL.

**Why this exists.** Commit `145a7e8` changed `prisma/schema.prisma` from `sqlite` to `postgresql`, but the only committed migration (`20260729092628_init`) is still SQLite DDL — `DATETIME` columns, `TEXT NOT NULL PRIMARY KEY`, no PostgreSQL types. `prisma migrate deploy` against PostgreSQL will fail. `.env.example` and `README.md` still describe `file:./dev.db`. The application code itself is provider-agnostic and needs no changes.

| # | Task | Priority | Est. | Depends on | Done when |
|---|---|---|---|---|---|
| 0.1 | Stand up a PostgreSQL instance for local development and document the connection string shape | P0 | 0.1 d | — | A developer can connect with `psql` |
| 0.2 | Regenerate the baseline migration: remove `prisma/migrations/`, point `DATABASE_URL` at PostgreSQL, run `prisma migrate dev --name init` | P0 | 0.2 d | 0.1 | `migration.sql` contains PostgreSQL DDL with all 9 indexes from [Backend Schema §8](05-Backend-Schema.md#8-migrations) |
| 0.3 | Verify the regenerated schema against the documented index list — no index silently dropped | P0 | 0.1 d | 0.2 | Index names and columns match §8 exactly |
| 0.4 | Update `.env.example` with a PostgreSQL URL and remove the SQLite path guidance | P0 | 0.1 d | 0.2 | A new developer copying the file gets a working default |
| 0.5 | Update `README.md`: quick start, the "Upgrade paths → Postgres" section (now the default), and the tech-stack line | P0 | 0.2 d | 0.4 | Quick start works verbatim on a clean machine |
| 0.6 | Verify the test harness against PostgreSQL — `tests/test-db.ts` and `tests/global-setup.ts` assume a throwaway file database | P0 | 0.2 d | 0.2 | `npm test` passes; the 42 tests run against a disposable schema or database |
| 0.7 | Confirm `npm run db:seed` and `npm run db:reset` work end to end | P0 | 0.1 d | 0.6 | Fresh clone → 12 seeded prompts with real histories |

**Exit criteria**
- `git clone && npm install && cp .env.example .env && npx prisma migrate deploy && npm run db:seed && npm run build && npm start` succeeds on a clean machine.
- `npm test` — 42 passing.
- `npm run typecheck` — clean.

**Risk:** the throwaway-database strategy in the test harness may need rework for PostgreSQL (a per-run schema rather than a per-run file). Mitigation is budgeted in 0.6; if it proves larger, an acceptable interim is a dedicated `promptvault_test` database dropped and recreated by `global-setup`.

---

## Phase 1 — Foundation and data model ✅

**Goal:** the schema encodes the append-only guarantee structurally, and the project builds.

**Milestone M1:** `prisma migrate dev` produces a database in which "never overwrite" is impossible to violate by accident.

| # | Task | Priority | Est. | Depends on |
|---|---|---|---|---|
| 1.1 | Scaffold Next 16 App Router + TypeScript strict + path alias `@/*` | P0 | 0.2 d | — |
| 1.2 | Tailwind v4 via `@tailwindcss/postcss`; `@theme` tokens in `globals.css` | P0 | 0.2 d | 1.1 |
| 1.3 | Prisma setup; `serverExternalPackages` in `next.config.ts` so the native query engine stays out of the bundler | P0 | 0.2 d | 1.1 |
| 1.4 | **Design the schema around content-on-versions** — `Prompt` (identity) / `PromptVersion` (immutable content) split | P0 | 0.5 d | 1.3 |
| 1.5 | Add `Tag` + `PromptVersionTag`, with uniqueness on `slug` and tags attached to versions, not prompts | P0 | 0.2 d | 1.4 |
| 1.6 | Index design: the five indexes serving the vault query, timeline reads, search, and model facets | P0 | 0.2 d | 1.5 |
| 1.7 | `@@unique([promptId, versionNumber])` — the load-bearing constraint that turns a concurrent-edit race into a loud failure | P0 | 0.1 d | 1.4 |
| 1.8 | Prisma client singleton on `globalThis` so dev-server HMR does not exhaust the connection pool | P0 | 0.1 d | 1.3 |
| 1.9 | Initial migration + seed script routed **through the service layer** so seeded data has real version histories | P1 | 0.3 d | 1.7, 2.2 |

**Key decision made here:** `Prompt.currentVersionId` is nullable, purely because the prompt row must exist before its first version can reference it. The create transaction always sets it before committing. Documented in the schema so it is never "fixed" into non-nullable.

---

## Phase 2 — Service layer and versioning core ✅

**Goal:** every business rule lives in plain async functions, testable without HTTP or React.

**Milestone M2:** the append-only invariant is proven by tests, not asserted by comment.

| # | Task | Priority | Est. | Depends on |
|---|---|---|---|---|
| 2.1 | Domain errors (`NotFoundError` 404, `ValidationError` 400, `ConflictError` 409) with no HTTP imports | P0 | 0.1 d | 1.4 |
| 2.2 | `createPrompt()` — transactional prompt + version 1 + head pointer | P0 | 0.3 d | 1.7, 2.1 |
| 2.3 | **`appendVersion()`** — the single private path for every post-v1 version; upsert tags, insert version, move head, all in one transaction | P0 | 0.4 d | 2.2 |
| 2.4 | Map Prisma `P2002` on `(promptId, versionNumber)` to `ConflictError` with a recovery-instruction message | P0 | 0.2 d | 2.3 |
| 2.5 | `updatePrompt()` — PATCH inheritance from the current version, plus the no-op comparison **excluding `note`** | P0 | 0.4 d | 2.3 |
| 2.6 | `restoreVersion()` — append a copy, set `restoredFromVersionId`, write the `Restored from v{n}` note, no-op when it already matches the head | P0 | 0.4 d | 2.3 |
| 2.7 | Tag pipeline: `slugifyTag`, `normalizeTagNames` (trim, drop unslugifiable, truncate, dedupe by slug, cap at 12), `sameTagSet`, `upsertTags` | P0 | 0.3 d | 1.5 |
| 2.8 | Search: `buildSearchText()` + `normalizeSearchQuery()` — one denormalized, pre-lowercased column | P0 | 0.2 d | 1.4 |
| 2.9 | `listPrompts()` — `buildPromptWhere` (owner, deleted, favorites, search, model, ANDed tags) + four sort modes + pagination | P0 | 0.4 d | 2.8 |
| 2.10 | Reads: `getPromptDetail`, `getVersion`, `diffVersions`, `listTags`, `listModelsInUse`, `countPrompts` | P0 | 0.3 d | 2.9 |
| 2.11 | Soft delete, restore-from-trash, hard delete (nulling the head FK first so the cascade has no circular reference) | P0 | 0.3 d | 2.2 |
| 2.12 | Model registry: 12 models with vendor/kind/badge, `normalizeModel`, neutral fallback for unknown values | P1 | 0.2 d | — |
| 2.13 | DTO serialization so server-component props and API responses have identical shapes | P1 | 0.2 d | 2.10 |
| 2.14 | **17 versioning tests + 15 search/filter tests** against a throwaway database | P0 | 0.8 d | 2.11 |

**Non-negotiable exit criterion, verified by test:** after an edit, version *n*'s stored row is **byte-identical** to what it was before.

---

## Phase 3 — API surface ✅

**Goal:** 14 endpoints, each a four-line handler over the service layer, with one error contract.

**Milestone M3:** every product operation is reachable over HTTP, and no handler contains a business rule.

| # | Task | Priority | Est. | Depends on |
|---|---|---|---|---|
| 3.1 | Zod schemas for every request shape; length limits as exported constants shared with the UI | P0 | 0.3 d | 2.1 |
| 3.2 | `fieldErrors()` — `ZodError.issues` → `{ field: [messages] }` (avoids the deprecated `.flatten()`) | P0 | 0.1 d | 3.1 |
| 3.3 | `apiError()` — the single domain-error → status-code mapping; `readJsonBody()` turning malformed input into 400 not 500 | P0 | 0.2 d | 3.2 |
| 3.4 | `/api/prompts` — GET (list) + POST (create, 201) | P0 | 0.2 d | 3.3 |
| 3.5 | `/api/prompts/[id]` — GET / PATCH / DELETE (204) | P0 | 0.2 d | 3.4 |
| 3.6 | Lifecycle routes: `/restore`, `/permanent`, `/favorite` (explicit-set or toggle) | P0 | 0.2 d | 3.5 |
| 3.7 | Version routes: `/versions`, `/versions/[n]`, `/versions/[n]/restore` | P0 | 0.2 d | 3.5 |
| 3.8 | `/diff` with defaults resolving to "what did my last edit change?" | P0 | 0.1 d | 3.7 |
| 3.9 | Facet routes: `/tags`, `/models` | P1 | 0.1 d | 3.3 |

**Convention established here:** timeline responses omit version bodies. A prompt edited fifty times would otherwise return fifty copies of a long prompt.

---

## Phase 4 — Design system and read screens ✅

**Goal:** the vault is browsable, searchable, and shareable; both themes work.

**Milestone M4:** a user can find any prompt and copy it without opening it.

| # | Task | Priority | Est. | Depends on |
|---|---|---|---|---|
| 4.1 | `ui.tsx` primitives: `surface`, four button variants, `inputClass`, `labelClass`, `Badge`, `ModelBadge`, `VersionBadge`, `TagChip`, `EmptyState`, `PromptBody` | P0 | 0.5 d | 1.2 |
| 4.2 | App shell: sticky blurred header, three-item nav, footer restating the guarantee | P0 | 0.2 d | 4.1 |
| 4.3 | Global CSS: `color-scheme: light dark`, `:focus-visible` ring, selection colour, font smoothing | P0 | 0.1 d | 1.2 |
| 4.4 | `PromptCard` — badges, 3-line clamped excerpt, edit metadata, full-body copy | P0 | 0.3 d | 4.1 |
| 4.5 | `CopyButton` with `copied` / `failed` states (clipboard can be denied or unavailable on a non-secure origin) | P0 | 0.2 d | 4.1 |
| 4.6 | Vault page: four parallel service calls, responsive grid, header counts | P0 | 0.4 d | 2.10, 4.4 |
| 4.7 | `FilterBar`: debounced search, model/sort selects, favorites toggle, tag chips with counts, clear-filters | P0 | 0.5 d | 4.6 |
| 4.8 | **URL-as-state**: all filters are query params; props flow from the server page so no `useSearchParams` and no Suspense boundary | P0 | 0.2 d | 4.7 |
| 4.9 | `/` keyboard shortcut, ignoring events originating in text inputs | P2 | 0.1 d | 4.7 |
| 4.10 | Pagination controls preserving every other query parameter | P1 | 0.2 d | 4.6 |
| 4.11 | Trash view via `?deleted=1` — same page component, different filter and copy | P0 | 0.2 d | 4.6 |
| 4.12 | Three empty states + the 404 page | P1 | 0.2 d | 4.1 |

---

## Phase 5 — Write, compare, and recover screens ✅

**Goal:** the product's defining flows — edit without loss, see what changed, get an old version back.

**Milestone M5:** a user can restore v1 while the head is v3 and watch v2 and v3 stay exactly where they were.

| # | Task | Priority | Est. | Depends on |
|---|---|---|---|---|
| 5.1 | `PromptEditor` — one component for create and edit, differing only in endpoint and confirmation wording | P0 | 0.5 d | 3.5, 4.1 |
| 5.2 | Save-state messaging: *"Saved as v4. v3 is kept in history."* / *"No changes to save…"* / field errors / conflict / network | P0 | 0.3 d | 5.1 |
| 5.3 | `TagInput` — Enter/comma commit, comma-paste splitting, Backspace removal, blur commit, slug dedupe matching the server, suggestions, 12-tag limit | P1 | 0.4 d | 4.1 |
| 5.4 | `ModelPicker` — registry select with an "Other…" escape hatch; shows the normalized value that will be stored | P1 | 0.3 d | 2.12 |
| 5.5 | New-prompt page with the "This becomes version 1" framing | P0 | 0.2 d | 5.1 |
| 5.6 | `PromptWorkbench` — detail shell, in-place edit toggle, action row, error region, metadata sidebar | P0 | 0.5 d | 5.1 |
| 5.7 | `ConfirmButton` — inline two-step confirmation stating the specific consequence, in place of `window.confirm` | P0 | 0.3 d | 4.1 |
| 5.8 | **`computeVersionDiff()`** — structured output only; line diff, field diff, tag diff, summary | P0 | 0.5 d | 2.10 |
| 5.9 | Diff refinements: pair removal/addition runs and word-diff them; drop word highlighting below 30% character similarity; normalize trailing newlines so `"one"` → `"one\ntwo"` is one added line | P0 | 0.4 d | 5.8 |
| 5.10 | `DiffView` — unified / side-by-side / only-changes, `+`/`−` markers so colour is never the sole signal, three distinct empty results | P0 | 0.5 d | 5.9 |
| 5.11 | `VersionTimeline` — radio comparison columns that navigate rather than fetch, `Current` pill, `↺ from v{n}` badge, per-version restore | P0 | 0.5 d | 5.7 |
| 5.12 | History page — `from`/`to` clamping to valid versions, sensible defaults, single-version message | P0 | 0.3 d | 5.10, 5.11 |
| 5.13 | Trash affordances on the detail screen: amber banner, restore, permanent delete, edit and restore-version suppressed | P0 | 0.2 d | 5.6 |
| 5.14 | **10 diff tests** | P0 | 0.3 d | 5.9 |

---

## Phase 6 — Hardening and verification ⚠️

**Goal:** the app is correct, accessible, and responsive under real use.

**Milestone M6:** every flow completable by keyboard, no console errors, no horizontal overflow at 360 px.

### Complete ✅

| # | Task | Est. |
|---|---|---|
| 6.1 | `npm run typecheck` clean under `strict` | 0.2 d |
| 6.2 | 42 tests green against a throwaway database rebuilt from migrations each run | 0.2 d |
| 6.3 | Manual end-to-end verification on the production build — 24 checks: diff toggles, comparison selectors, `/`-to-search, edit incl. the "Saved as v2" confirmation, the no-op save path, restore-with-confirmation, delete flow. No console errors | 0.4 d |
| 6.4 | Responsive audit 360 px → desktop; no horizontal overflow; diff tables scroll inside their own container | 0.2 d |
| 6.5 | Accessibility pass: focus ring, `aria-pressed` on toggles, `aria-label` on unlabelled controls, `role="status"` / `role="alert"`, semantic landmarks, colour-independent diff markers | 0.4 d |
| 6.6 | Dark theme parity across every component | 0.2 d |
| 6.7 | Documentation: schema comments, service-layer doc comments, README covering the three shaping decisions | 0.3 d |

### Remaining ❌ *(1.0 d)*

| # | Task | Priority | Est. | Depends on | Done when |
|---|---|---|---|---|---|
| 6.8 | Route-handler integration tests — status codes, error bodies, PATCH inheritance, 409 path (debt D6) | P1 | 0.4 d | Phase 0 | Every endpoint in [Backend Schema §5](05-Backend-Schema.md#5-api-contracts) has at least a happy-path and an error-path test |
| 6.9 | Automated accessibility checks (axe-core) over the four screens | P1 | 0.3 d | — | Zero critical/serious violations in CI |
| 6.10 | Skip-to-content link; `<caption>` and scope attributes on diff tables | P2 | 0.1 d | — | Screen-reader review passes |
| 6.11 | CI pipeline: install → generate → typecheck → test → build on every push | P1 | 0.2 d | Phase 0 | A red build blocks merge |

---

## Phase 7 — Post-v1 candidates ❌

Backlog, in recommended order. Each item lists its dependency on the others.

### 7.1 Full-text search — **P1 · 2 d**

Replace the `contains` filter in `buildPromptWhere()` with a PostgreSQL `tsvector` query (or an FTS5 virtual table on SQLite). Removes debt D2 — a literal `%` or `_` in a query currently acts as a `LIKE` wildcard and over-matches — and adds relevance ranking and stemming.

*Blast radius:* one function and one column. *Depends on:* Phase 0.

| Task | Est. |
|---|---|
| Add a generated `tsvector` column + GIN index via migration | 0.5 d |
| Backfill existing versions | 0.2 d |
| Swap the query in `buildPromptWhere` | 0.5 d |
| Add ranking to the `relevance` sort option | 0.3 d |
| Tests: wildcards are literal, stemming works, ranking orders sensibly | 0.5 d |

### 7.2 Authentication — **P1 · 4 d**

Removes debt D3, without which any exposed deployment is world-writable.

| Task | Est. |
|---|---|
| Session provider + `User` table | 1.0 d |
| Replace the `OWNER_ID` constant with a per-request value threaded into the service layer | 1.0 d |
| Scope the four currently owner-agnostic queries: `getVersion`, `diffVersions`, `listTags`, `listModelsInUse` ([Backend Schema §7.2](05-Backend-Schema.md#72-migration-path-to-real-authentication)) | 0.5 d |
| **Decide tag scoping** — per-user tags (`ownerId` on `Tag`, uniqueness moved to `(ownerId, slug)`) vs. a deliberately shared vocabulary. The one real schema question in this phase | 0.5 d |
| Sign-in / sign-up screens | 0.5 d |
| Authorization tests: cross-owner access returns 404, never 403 (do not leak existence) | 0.5 d |

### 7.3 Import / export — **P2 · 2 d**

JSON round-trip **including history**, so a vault is portable and backupable. Export must preserve version numbers, notes, restore provenance, and tags; import must either recreate history faithfully or refuse — a lossy import would quietly break the product's core promise.

### 7.4 Variable templating — **P2 · 3 d**

`{{placeholder}}` syntax with a fill-in-and-copy flow. Requires a product decision first: does the diff view highlight variables as structure, and does filling a variable count as an edit? (It should not.)

### 7.5 Prisma 7 migration — **P2 · 1 d**

Requires driver adapters (`@prisma/adapter-pg`). Touches only `src/lib/db.ts`. Clears debt D5.

### 7.6 Restore from the diff view — **P2 · 0.5 d**

Offer restore directly from the comparison screen rather than only from the timeline. Answers open question Q4 in the [PRD](01-PRD.md#8-open-questions).

### 7.7 Trash auto-purge — **P3 · 1 d**

Requires a scheduling mechanism, which the app currently does not have, and a product decision on the retention window (PRD Q1).

### 7.8 Folders / collections — **P3 · 3 d**

Only if post-launch analytics show tag-only organization breaking down (PRD Q3). Note that folders belong on `Prompt` (identity), not on `PromptVersion` — moving a prompt between folders is not a content edit and must not create a version.

---

## 3. Dependency graph

```
Phase 0 ─── (blocks deployment; independent of 1–6, which are already built)
   │
   ├──────────────────────────────────▶ 6.8 route tests
   └──────────────────────────────────▶ 6.11 CI
                                          │
Phase 1 ──▶ Phase 2 ──▶ Phase 3 ──┐       │
                │                 │       │
                └──▶ Phase 4 ─────┼──▶ Phase 5 ──▶ Phase 6
                                  │
                                  ▼
                            Phase 7.1 (needs 0)
                            Phase 7.2 (needs 0; independent of 7.1)
                            Phase 7.3 (needs 7.2 for multi-user export)
                            Phase 7.4 (independent)
                            Phase 7.5 (independent)
```

**Critical path to a deployable v1:** Phase 0 → 6.8 → 6.11. **2.0 days.**

---

## 4. Priorities

| Priority | Definition | Items |
|---|---|---|
| **P0** | v1 cannot ship without it | All of Phase 0; everything marked P0 in Phases 1–5 |
| **P1** | Ships with v1 if time allows; otherwise the first thing after | 6.8, 6.9, 6.11, 7.1, 7.2 |
| **P2** | Valuable, not urgent | 6.10, 7.3, 7.4, 7.5, 7.6 |
| **P3** | Only on evidence of need | 7.7, 7.8 |

---

## 5. Risks

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | The PostgreSQL baseline regeneration silently drops an index, degrading search and list performance | Medium | High | Task 0.3 diffs the generated DDL against the documented index list in [Backend Schema §8](05-Backend-Schema.md#8-migrations) |
| R2 | The test harness's throwaway-database strategy does not port cleanly to PostgreSQL | Medium | Medium | Budgeted in 0.6; fallback is a dedicated `promptvault_test` database dropped and recreated by `global-setup` |
| R3 | A future change adds an `UPDATE` path to `PromptVersion`, silently breaking the core guarantee | Low | **Critical** | The byte-identical test in `tests/versioning.test.ts` is the tripwire; schema comments say so explicitly; any PR touching `src/lib/prompts.ts` gets a versioning-focused review |
| R4 | Deploying without auth exposes a world-writable vault | Medium | High | Documented in [TRD §7.3](02-TRD.md#73-security) and [Backend Schema §7.1](05-Backend-Schema.md#71-current-state); Phase 7.2 is prioritized P1; interim mitigation is network-level access control |
| R5 | `npm audit` advisories in transitive Next.js dependencies (`postcss`, `sharp`) remain unresolved | High | Low | Accepted — `audit fix --force` downgrades to `next@9`. Re-check on each Next release |
| R6 | Offset pagination degrades at very large vault sizes | Low | Low | Keyset pagination is a contained change to `listPrompts`; not worth doing before evidence |
| R7 | The full-text-search migration (7.1) changes match semantics and surprises existing users | Medium | Medium | Ship stemming and ranking together with a short in-app note; keep substring behaviour as a fallback for quoted queries |

---

## 6. Definition of done

A change is done when all of the following hold.

**Every change**
- `npm run typecheck` passes.
- `npm test` passes.
- The production build (`npm run build`) succeeds and the flow is verified in a browser against it.
- No new console errors or warnings.
- Both light and dark themes are correct.
- The flow is completable by keyboard, and every interactive element shows a focus ring.
- No horizontal overflow at 360 px.

**Changes touching versioning (`src/lib/prompts.ts`, `prisma/schema.prisma`)**
- No `promptVersion.update` call is introduced — anywhere.
- The byte-identical-after-edit test still passes.
- Any new write path goes through `appendVersion()` rather than inserting a version directly.
- [Backend Schema](05-Backend-Schema.md) is updated in the same change.

**Changes touching the API**
- A Zod schema covers the request shape.
- Errors flow through `apiError()`; no handler builds its own error response.
- The endpoint table in [Backend Schema §5](05-Backend-Schema.md#5-api-contracts) is updated.

**Changes touching the UI**
- New patterns are added to [UI/UX](03-UI-UX-Design.md) §2 or §5, or an existing primitive is reused.
- Copy follows the voice rules in [UI/UX §7.1](03-UI-UX-Design.md#71-voice) — name the version, state the consequence, never claim work that did not happen.
