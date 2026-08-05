# Backend Schema — PromptVault

| | |
|---|---|
| **Product** | PromptVault |
| **Document owner** | Engineering |
| **Status** | Living document — source of truth for the data model and API contracts |
| **Version** | 1.0 |
| **Last updated** | 2026-08-05 |
| **Source of record** | `prisma/schema.prisma` · `prisma/migrations/` |
| **Related** | [PRD](01-PRD.md) · [TRD](02-TRD.md) · [UI/UX](03-UI-UX-Design.md) · [Application Flow](04-Application-Flow.md) · [Implementation Plan](06-Implementation-Plan.md) |

---

## 1. Design principle

**A `Prompt` row holds no editable content.**

It is pure identity: an id, an owner, a favorite flag, a soft-delete marker, timestamps, and a pointer to its current version. Everything a user can change — title, body, model, tags — lives on `PromptVersion`, which is immutable once written.

This makes *"never overwrite an edit"* a **structural property** rather than a rule the application has to remember. There is nothing on `Prompt` to overwrite in the first place.

---

## 2. Entity relationship diagram

```
┌──────────────────────────────┐
│           Prompt             │
│──────────────────────────────│
│ PK  id                 cuid  │
│     ownerId       "local"    │◀────────────────┐
│ FK  currentVersionId  UNIQUE ├───────┐         │
│     isFavorite       bool    │       │         │  1 : N
│     deletedAt        ts?     │       │         │  "PromptVersions"
│     createdAt        ts      │       │         │  ON DELETE CASCADE
│     updatedAt        ts      │       │         │
└──────────────────────────────┘       │         │
                                       │         │
              1 : 0..1 "CurrentVersion"│         │
              ON DELETE SET NULL       │         │
                                       ▼         │
┌────────────────────────────────────────────────┴─────┐
│                   PromptVersion                      │
│──────────────────────────────────────────────────────│
│ PK  id                        cuid                   │
│ FK  promptId                  → Prompt.id  CASCADE   │
│     versionNumber             int                    │
│     title                     text                   │
│     body                      text                   │
│     model                     text                   │
│     note                      text?                  │
│     searchText                text   (denormalized)  │
│ FK  restoredFromVersionId     → PromptVersion.id ────┼──┐ self-ref
│     createdAt                 ts                     │◀─┘ SET NULL
│                                                      │
│  UNIQUE (promptId, versionNumber)   ← load-bearing   │
└───────────────────────┬──────────────────────────────┘
                        │ 1 : N   ON DELETE CASCADE
                        ▼
┌──────────────────────────────────────┐        ┌────────────────────────┐
│         PromptVersionTag             │  N : 1 │          Tag           │
│──────────────────────────────────────│───────▶│────────────────────────│
│ PK/FK  versionId  → PromptVersion.id │CASCADE │ PK  id          cuid   │
│ PK/FK  tagId      → Tag.id           │        │     name        text   │
│  PRIMARY KEY (versionId, tagId)      │        │     slug   text UNIQUE │
└──────────────────────────────────────┘        │     createdAt   ts     │
                                                └────────────────────────┘
```

### Relationship summary

| From | To | Cardinality | On delete | Meaning |
|---|---|---|---|---|
| `Prompt` | `PromptVersion` | 1 : N (`PromptVersions`) | CASCADE | A prompt owns its whole history |
| `Prompt` | `PromptVersion` | 1 : 0..1 (`CurrentVersion`) | SET NULL | Pointer to the head version |
| `PromptVersion` | `PromptVersion` | N : 1 (`RestoreSource`) | SET NULL | Provenance of a restored version |
| `PromptVersion` | `Tag` | M : N via `PromptVersionTag` | CASCADE both sides | Tags belong to a **version**, not a prompt |

---

## 3. Table definitions

### 3.1 `Prompt`

A prompt's stable identity.

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | `String` | PK, `@default(cuid())` | Stable identifier used in every URL |
| `ownerId` | `String` | `@default("local")` | Seam for future authentication. Single-user today; adding auth means populating this column rather than reshaping tables |
| `currentVersionId` | `String?` | `@unique`, FK → `PromptVersion.id`, `onDelete: SetNull` | Points at the newest version. Nullable **only** because the prompt row must exist before its first version can reference it — the create transaction always sets it before committing. A version is "current" for at most one prompt, which the unique constraint enforces |
| `isFavorite` | `Boolean` | `@default(false)` | Star. Not content, so toggling it creates no version |
| `deletedAt` | `DateTime?` | nullable | Soft delete. Set = in trash (reversible); null = live |
| `createdAt` | `DateTime` | `@default(now())` | |
| `updatedAt` | `DateTime` | `@updatedAt` | Bumped on every new version, so "recently edited" sorting is a single indexed column read instead of a subquery over versions |

**Indexes**

| Index | Serves |
|---|---|
| `@@unique([currentVersionId])` | The 1:0..1 head pointer |
| `@@index([ownerId, deletedAt, updatedAt])` | The default vault query: owner + live + recency ordering |
| `@@index([deletedAt, isFavorite])` | The favorites filter and the trash view |

### 3.2 `PromptVersion`

An immutable snapshot of a prompt's content. **Never updated. Never deleted** except by cascade when the parent prompt is permanently deleted.

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | `String` | PK, `cuid()` | |
| `promptId` | `String` | FK → `Prompt.id`, `onDelete: Cascade` | Owner prompt |
| `versionNumber` | `Int` | unique per prompt | 1-based and contiguous. The unique constraint is **load-bearing**: two concurrent edits racing for the same number fail loudly instead of silently producing a duplicate or losing one edit |
| `title` | `String` | ≤ 200 (app-enforced) | |
| `body` | `String` | ≤ 50,000 (app-enforced) | The prompt text, stored exactly as typed including line breaks |
| `model` | `String` | ≤ 60 (app-enforced) | Free-form so unlisted models still work; `src/lib/models.ts` supplies display labels and badge colours for known ones. Stored normalized: lowercased, whitespace → hyphens |
| `note` | `String?` | ≤ 280 (app-enforced) | Optional "what changed" message. `null` when blank after trimming |
| `searchText` | `String` | not null | Denormalized, lowercased, whitespace-collapsed `title + body + model + tag names`. Written by `buildSearchText()` |
| `restoredFromVersionId` | `String?` | self FK, `onDelete: SetNull` | Set when this version was produced by restoring an older one, so the timeline can show "restored from v3" and the restore is itself auditable |
| `createdAt` | `DateTime` | `@default(now())` | |

**Indexes**

| Index | Serves |
|---|---|
| `@@unique([promptId, versionNumber])` | Version-number integrity + direct lookup by `(prompt, n)` |
| `@@index([promptId, versionNumber(sort: Desc)])` | Newest-first timeline reads |
| `@@index([searchText])` | The single-column search filter |
| `@@index([model])` | The model filter and the `groupBy` behind model facet counts |

### 3.3 `Tag`

Global tag vocabulary, deduplicated by slug.

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | `String` | PK, `cuid()` | |
| `name` | `String` | — | Display form, as first typed by the user |
| `slug` | `String` | `@unique` | Normalized lookup key. **Uniqueness lives here, not on `name`**, so "Video", "video", and " VIDEO " all resolve to one row while the user still sees the capitalization they chose |
| `createdAt` | `DateTime` | `@default(now())` | |

Slug rule (`slugifyTag`): trim → lowercase → non-alphanumeric runs to `-` → strip leading/trailing `-`. Input that slugifies to an empty string (e.g. `"!!!"`) is discarded rather than stored.

### 3.4 `PromptVersionTag`

Join table. Tags attach to a **version**, not to a prompt — deliberately, so retagging is a real edit that produces a new version and appears in diffs. Filtering by tag still works because queries join through `Prompt.currentVersionId`.

| Column | Type | Constraints |
|---|---|---|
| `versionId` | `String` | PK part, FK → `PromptVersion.id`, CASCADE |
| `tagId` | `String` | PK part, FK → `Tag.id`, CASCADE |

`@@id([versionId, tagId])` composite primary key; `@@index([tagId])` for reverse lookups and usage counts.

---

## 4. Data model invariants

These hold at all times and are enforced by the database, the service layer, or both.

| # | Invariant | Enforced by |
|---|---|---|
| I1 | A `PromptVersion` row is never updated after insert | Convention — there is no `promptVersion.update` call anywhere in the codebase; verified by test |
| I2 | `versionNumber` is unique per prompt | Database unique constraint |
| I3 | `versionNumber` is 1-based and contiguous | Service layer: v1 on create; `previousVersionNumber + 1` on append |
| I4 | Every live prompt has a non-null `currentVersionId` | Set inside the create transaction; only nulled immediately before a hard delete |
| I5 | A version is "current" for at most one prompt | Unique constraint on `Prompt.currentVersionId` |
| I6 | `searchText` always matches its version's title/body/model/tags | Both are written together in the same insert; versions never change afterwards |
| I7 | `Prompt.updatedAt` reflects the newest version's creation | The append transaction updates the prompt row, triggering `@updatedAt` |
| I8 | Tag slugs are unique globally | Database unique constraint + `upsertTags` |
| I9 | A prompt in the trash cannot gain new versions | `loadCurrentVersion()` filters `deletedAt: null` |
| I10 | Deleting a prompt permanently deletes every one of its versions and their tag links | FK cascades |
| I11 | `Tag` rows survive prompt deletion | No cascade from version-tag deletion back to `Tag`; orphaned tags simply drop out of facet counts (which filter on usage) |

---

## 5. API contracts

Base path `/api`. All bodies are JSON. Dates are ISO 8601 strings.

### 5.1 Shared types

```ts
type VersionSummary = {
  id: string
  versionNumber: number
  title: string
  model: string
  note: string | null
  restoredFromVersionNumber: number | null
  createdAt: string                    // ISO
}

type FullVersion = VersionSummary & {
  body: string
  tags: string[]                       // display names
}

type PromptDetail = {
  id: string
  isFavorite: boolean
  deletedAt: string | null
  createdAt: string
  updatedAt: string
  current: FullVersion
  versions: VersionSummary[]           // newest first, bodies omitted
  versionCount: number
}

type PromptListItem = {
  id: string
  title: string
  model: string
  tags: string[]
  excerpt: string                      // whitespace-collapsed, ≤200 chars + ellipsis
  body: string                         // full text, so a card-level copy copies the real prompt
  versionNumber: number
  versionCount: number
  isFavorite: boolean
  deletedAt: string | null
  createdAt: string
  updatedAt: string
}

type SaveResult = {
  detail: PromptDetail
  createdVersion: boolean              // false = the submitted content matched what was stored
  versionNumber: number
}
```

### 5.2 `GET /api/prompts`

List, search, filter, sort, paginate.

| Query param | Type | Default | Notes |
|---|---|---|---|
| `q` | string | — | Case-insensitive substring over title + body + model + tag names of the **current** version |
| `tag` | string, repeatable | — | Tag slugs. Multiple values are **ANDed** |
| `model` | string | — | Normalized before matching |
| `sort` | `recent` \| `oldest` \| `title` \| `versions` | `recent` | |
| `favorites` | `1` | off | |
| `deleted` | `1` | off | When set, returns **only** trashed prompts |
| `limit` | int 1–100 | 24 | |
| `offset` | int ≥ 0 | 0 | |

**200**

```jsonc
{
  "items": [ /* PromptListItem[] */ ],
  "total": 37,
  "limit": 24,
  "offset": 0,
  "hasMore": true
}
```

### 5.3 `POST /api/prompts`

Create a prompt and its version 1.

```jsonc
// request
{
  "title": "Drone shot over coastline",   // required, 1–200
  "body":  "Slow aerial push-in…",        // required, 1–50000
  "model": "veo",                         // required, 1–60
  "tags":  ["video", "cinematic"],        // optional, ≤12 items, each ≤40 chars
  "note":  "initial draft"                // optional, ≤280
}
```

**201** → `PromptDetail`
**400** → validation error with `fields`

### 5.4 `GET /api/prompts/:id`

**200** → `PromptDetail` (soft-deleted prompts are returned too; callers check `deletedAt`)
**404** → `{ "error": "Prompt not found" }`

### 5.5 `PATCH /api/prompts/:id`

Edit by **appending** a new version. PATCH semantics: omitted fields inherit from the current version. At least one of `title`, `body`, `model`, `tags` must be present.

```jsonc
// request — every field optional, but not all four absent
{ "body": "Slow aerial push-in at golden hour.", "note": "tightened wording" }
```

**200** → `SaveResult`

```jsonc
{ "detail": { /* PromptDetail */ }, "createdVersion": true, "versionNumber": 4 }
```

`createdVersion: false` means the resolved content (title, body, model, tag set — order- and case-insensitive) matched the current version, so nothing was written. **`note` is excluded from that comparison**: a note describes a change, so it cannot be the change.

**400** validation · **404** missing or trashed · **409** concurrent edit:

```jsonc
{ "error": "This prompt was edited somewhere else. Reload to see the latest version, then re-apply your changes." }
```

### 5.6 `DELETE /api/prompts/:id`

Soft delete — sets `deletedAt`. Reversible; history untouched.
**204** no body · **404** if missing or already trashed

### 5.7 `POST /api/prompts/:id/restore`

Bring a prompt out of the trash.
**200** → `PromptDetail` · **404** `{ "error": "Prompt is not in the trash" }`

### 5.8 `DELETE /api/prompts/:id/permanent`

Destroys the prompt and every version. **The only operation in the product that loses history** — a separate endpoint from the soft delete precisely so it cannot be reached by accident.
**204** no body · **404** if missing

Implementation detail: `currentVersionId` is nulled first so the circular `Prompt ↔ PromptVersion` foreign key does not have to be resolved during the cascade.

### 5.9 `POST /api/prompts/:id/favorite`

```jsonc
{ "isFavorite": true }   // explicit set — idempotent
{}                       // empty body toggles
```

**200** → `PromptDetail`. No version is created.

### 5.10 `GET /api/prompts/:id/versions`

Timeline, newest first. **Bodies omitted** — a prompt edited fifty times would otherwise return fifty copies of a long body.

```jsonc
{
  "promptId": "clx…",
  "currentVersionNumber": 4,
  "versionCount": 4,
  "versions": [ /* VersionSummary[] */ ]
}
```

### 5.11 `GET /api/prompts/:id/versions/:n`

**200** → `FullVersion` · **404** `{ "error": "Version 7 not found" }`

### 5.12 `POST /api/prompts/:id/versions/:n/restore`

Restores by **appending** a copy of version *n* as a new version. Versions between *n* and the head are left exactly as they are. The response's `versionNumber` is the **newly created** version, not the target.

**200** → `SaveResult`. `createdVersion: false` when version *n* already matches the head.

The created version has `note = "Restored from v{n}"` and `restoredFromVersionId` pointing at the source.

### 5.13 `GET /api/prompts/:id/diff?from=&to=`

Defaults: `to` = current version; `from` = `max(1, to - 1)` — the "what did my last edit change?" question.

**200**

```jsonc
{
  "from": { "versionNumber": 2, "title": "…", "body": "…", "model": "veo",
            "tagNames": ["video"], "note": null, "createdAt": "2026-07-30T…" },
  "to":   { "versionNumber": 3, "…": "…" },
  "fields": [
    { "field": "title", "label": "Title", "from": "Drone shot", "to": "Drone shot over coastline", "changed": true },
    { "field": "model", "label": "Model", "from": "veo", "to": "veo", "changed": false }
  ],
  "tags": { "added": ["cinematic"], "removed": ["draft"], "unchanged": ["video"] },
  "rows": [
    { "kind": "unchanged", "text": "Slow aerial push-in",  "fromLine": 1, "toLine": 1,    "segments": null },
    { "kind": "removed",   "text": "over a coast at dusk", "fromLine": 2, "toLine": null,
      "segments": [ { "text": "over a coast at ", "kind": "unchanged" },
                    { "text": "dusk",             "kind": "removed"   } ] },
    { "kind": "added",     "text": "over a coast at golden hour", "fromLine": null, "toLine": 2,
      "segments": [ { "text": "over a coast at ", "kind": "unchanged" },
                    { "text": "golden hour",      "kind": "added"     } ] }
  ],
  "summary": { "addedLines": 1, "removedLines": 1, "changedFields": 1, "tagChanges": 2, "identical": false }
}
```

`segments` is populated only when a removed line could be paired with an added line **and** the two share at least 30% of their characters — below that threshold, two unrelated lines read better as a clean removal and addition than as a shredded word diff.

### 5.14 `GET /api/tags`

```jsonc
{ "tags": [ { "id": "clx…", "name": "video", "slug": "video", "count": 5 } ] }
```

Counts include only versions that are **current** for a **live** prompt, so the filter bar reflects what a user could actually find rather than every tag that ever existed in history. Zero-count tags are omitted.

### 5.15 `GET /api/models`

```jsonc
{
  "known": [ { "id": "claude", "label": "Claude", "vendor": "Anthropic",
               "kind": "text", "badge": "bg-orange-100 …" } ],
  "inUse": [ { "model": "veo", "count": 4 }, { "model": "claude", "count": 3 } ]
}
```

`known` drives the picker; `inUse` drives the filter dropdown and can include models absent from `known`, because the column accepts free-form values. `inUse` is sorted by count descending, then alphabetically.

### 5.16 Error contract

Produced in exactly one place — `apiError()` in `src/lib/api.ts`.

```jsonc
{ "error": "Validation failed", "fields": { "title": ["Title is required"] } }
```

| Status | Meaning | Thrown by |
|---|---|---|
| `400` | Validation failure or malformed JSON | `ZodError`, `ValidationError` |
| `404` | Prompt or version not found / not owned | `NotFoundError` |
| `409` | Concurrent write raced for the same version number | `ConflictError` (from Prisma `P2002`) |
| `500` | Unexpected — logged server-side, generic message returned | anything else |

`fields` maps a dotted field path to its messages and appears only on validation failures.

---

## 6. Validation rules

Defined once in `src/lib/validation.ts` and applied by every route handler before the service layer runs, so services can trust their arguments.

| Field | Rule | Message on failure |
|---|---|---|
| `title` | trimmed, 1–200 chars | "Title is required" / "Title must be 200 characters or fewer" |
| `body` | 1–50,000 chars (**not** trimmed — leading whitespace can be meaningful in a prompt) | "Prompt text is required" / "…50000 characters or fewer" |
| `model` | trimmed, 1–60 chars | "Model is required" / "…60 characters or fewer" |
| `note` | trimmed, ≤ 280, optional, nullable | "Note must be 280 characters or fewer" |
| `tags` | ≤ 12 items, each trimmed to ≤ 40 chars | "Use at most 12 tags" |
| `versionNumber` | coerced positive integer | Zod default |
| `limit` | coerced int, 1–100 | Zod default |
| `offset` | coerced int, ≥ 0 | Zod default |
| `sort` | enum `recent \| oldest \| title \| versions` | Zod default |
| PATCH body | must contain at least one of title, body, model, tags | "Provide at least one of title, body, model, or tags" |

**Normalization applied after validation**

| Input | Transformation |
|---|---|
| `model` | `trim().toLowerCase().replace(/\s+/g, "-")` |
| tag names | trim → truncate to 40 → drop blanks and unslugifiable values → dedupe by slug (keeping the first display form and caller order) → cap at 12 |
| `note` | trimmed; empty string becomes `null` |
| `searchText` | `[title, body, model, ...tagNames].join(" \n ").toLowerCase()` with whitespace collapsed |
| search query | lowercased, whitespace collapsed, trimmed; empty result means "no filter" |

---

## 7. Authentication and authorization

### 7.1 Current state

**There is no authentication in v1.** PromptVault is a single-user local product.

- Every `Prompt` row carries `ownerId = "local"`, the `OWNER_ID` constant exported from `src/lib/db.ts`.
- Every owner-scoped service query filters on it: `listPrompts`, `getPromptDetail`, `toggleFavorite`, `softDeletePrompt`, `restorePrompt`, `hardDeletePrompt`, `countPrompts`.
- There are no sessions, cookies, tokens, or password storage anywhere in the codebase.

> **Deployment consequence.** An exposed deployment is world-writable by anyone who can reach it. Until auth ships, deploy behind network-level access control or keep it local. Tracked as D3 in the [TRD](02-TRD.md#81-open-technical-debt).

### 7.2 Migration path to real authentication

The schema already carries the seam, so this is an application change rather than a data-model change.

1. **Add a session provider** (e.g. Auth.js) and a `User` table; keep `Prompt.ownerId` as the foreign key column.
2. **Replace the constant.** `OWNER_ID` becomes a per-request value resolved from the session and threaded into the service layer as an argument.
3. **Close the owner-agnostic queries.** Four service functions currently do not filter by owner because there is only one owner. Each needs an `ownerId` scope before multi-user:

   | Function | Current scope | Needed scope |
   |---|---|---|
   | `getVersion(promptId, n)` | version by `(promptId, versionNumber)` | + parent prompt's `ownerId` |
   | `diffVersions(promptId, a, b)` | two `getVersion` calls | inherits the above |
   | `listTags()` | global vocabulary | tags used by the caller's prompts |
   | `listModelsInUse()` | global `groupBy` | models used by the caller's prompts |

4. **Add an index** on `Prompt(ownerId, deletedAt, updatedAt)` — already present.
5. **Decide tag scoping.** `Tag` is currently a global vocabulary. Multi-user requires either per-user tags (add `ownerId` to `Tag` and move uniqueness to `(ownerId, slug)`) or a deliberate decision that the vocabulary is shared. This is the only real schema question in the migration.

No table needs to be reshaped for steps 1–4.

---

## 8. Migrations

| Migration | Applies |
|---|---|
| `20260729092628_init` | All four tables, all foreign keys, all indexes listed in §3 |

**Baseline DDL created by the init migration** (index names as generated by Prisma):

```
Prompt_currentVersionId_key                  UNIQUE (currentVersionId)
Prompt_ownerId_deletedAt_updatedAt_idx              (ownerId, deletedAt, updatedAt)
Prompt_deletedAt_isFavorite_idx                     (deletedAt, isFavorite)
PromptVersion_promptId_versionNumber_key     UNIQUE (promptId, versionNumber)
PromptVersion_promptId_versionNumber_idx            (promptId, versionNumber DESC)
PromptVersion_searchText_idx                        (searchText)
PromptVersion_model_idx                             (model)
Tag_slug_key                                 UNIQUE (slug)
PromptVersionTag_tagId_idx                          (tagId)
```

> **⚠ Blocking issue.** `schema.prisma` declares `provider = "postgresql"`, but this migration's SQL is SQLite-flavoured (`DATETIME`, `TEXT NOT NULL PRIMARY KEY`, no `TIMESTAMP`/`BOOLEAN` PostgreSQL types). Running `prisma migrate deploy` against PostgreSQL will fail. `.env.example` and `README.md` also still describe `file:./dev.db`.
>
> **Resolution:** regenerate a PostgreSQL baseline — drop the migrations directory, point `DATABASE_URL` at a PostgreSQL instance, run `npx prisma migrate dev --name init`, and update `.env.example` and the README. This is [Phase 0](06-Implementation-Plan.md#phase-0--environment-correction-blocking) of the Implementation Plan and must complete before any deployment.

### 8.1 Migration policy going forward

- Migrations are committed, so `prisma migrate deploy` reproduces the database exactly.
- **Never edit a version row's schema in a way that permits mutation** — for example, do not add a trigger, default, or `ON UPDATE` behaviour to `PromptVersion`.
- Adding a column to `PromptVersion` requires deciding what it means for existing immutable rows; prefer nullable columns with an explicit "unknown for historical versions" reading.
- Changing `searchText` construction requires a backfill migration, because existing rows were built with the old rules.

---

## 9. Seed data

`prisma/seed.ts` goes **through the service layer**, so it exercises real versioning rather than inserting rows directly. It creates 12 example prompts; several have two or three versions, and one has been restored from an earlier draft — so the history and diff screens have something real to show on a fresh clone. The seed no-ops if the database already contains prompts.

---

## 10. Query reference

The read and write paths the service layer actually issues.

### 10.1 Vault list

```
WHERE  ownerId = 'local'
  AND  deletedAt IS NULL                                     -- or IS NOT NULL for trash
  AND  isFavorite = true                                     -- if favorites filter
  AND  currentVersion.searchText CONTAINS <lowercased q>     -- if searching
  AND  currentVersion.model = <normalized model>             -- if model filter
  AND  currentVersion has tag slug = s   (one clause per selected slug, ANDed)
ORDER BY  updatedAt DESC | createdAt ASC | currentVersion.title ASC | versions._count DESC
LIMIT/OFFSET
```

Issued alongside a `count` with the identical `where`, in parallel.

### 10.2 Facet counts

| Facet | Query |
|---|---|
| Tags | `tag.findMany` with `_count.versions` filtered to `version.currentOf.deletedAt = null`, then zero-count tags dropped |
| Models | `promptVersion.groupBy({ by: ['model'], where: { currentOf: { deletedAt: null } } })`, sorted by count desc then name |
| Header counts | Four parallel `count` queries: live, deleted, favorites, versions of live prompts |

### 10.3 Write paths

| Operation | Statements |
|---|---|
| Create | *(transaction)* upsert tags → insert prompt → insert version 1 → update `currentVersionId` |
| Append (edit or restore) | *(transaction)* upsert tags → insert version *n+1* → update `currentVersionId` (bumps `updatedAt`) |
| Favorite | select → update `isFavorite` |
| Soft delete | select (live only) → update `deletedAt` |
| Restore from trash | select (trashed only) → update `deletedAt = null` |
| Hard delete | select → update `currentVersionId = null` → delete prompt (cascades to versions and version-tags) |

All post-v1 version creation funnels through the single private `appendVersion()` helper, so the append rule, the search index, and the head pointer can only ever be updated together.
