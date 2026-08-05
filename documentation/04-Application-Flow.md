# Application Flow — PromptVault

| | |
|---|---|
| **Product** | PromptVault |
| **Document owner** | Product + Engineering |
| **Status** | Living document — source of truth for user journeys, navigation, and workflows |
| **Version** | 1.0 |
| **Last updated** | 2026-08-05 |
| **Related** | [PRD](01-PRD.md) · [TRD](02-TRD.md) · [UI/UX](03-UI-UX-Design.md) · [Backend Schema](05-Backend-Schema.md) · [Implementation Plan](06-Implementation-Plan.md) |

---

## 1. Screen inventory

PromptVault has four screens plus a not-found state. Every route is server-rendered.

| # | Screen | Route | Rendering | Purpose |
|---|---|---|---|---|
| S1 | **Vault** | `/` | Server component | Browse, search, filter, sort, paginate all live prompts |
| S1b | **Trash** | `/?deleted=1` | Same component, `deleted` filter | Deleted prompts, restorable |
| S2 | **New prompt** | `/prompts/new` | Server shell + client form | Create a prompt (writes version 1) |
| S3 | **Prompt detail** | `/prompts/[id]` | Server component → client workbench | Read, edit, copy, star, delete |
| S4 | **History** | `/prompts/[id]/history` | Server component | Timeline, comparison, restore |
| S5 | **Not found** | any unmatched / missing prompt | Server component | Recovery link back to the vault |

---

## 2. Navigation structure

```
                       ┌──────────── Header (every screen) ────────────┐
                       │  PromptVault    Vault   Trash   [New prompt]  │
                       └───────────────────────────────────────────────┘
                                            │
        ┌───────────────────────────────────┼───────────────────────────────────┐
        │                                   │                                   │
        ▼                                   ▼                                   ▼
┌───────────────┐                  ┌─────────────────┐                 ┌─────────────────┐
│  S1  Vault    │  ?deleted=1 ───▶ │  S1b  Trash     │                 │ S2 New prompt   │
│  /            │ ◀─── back        │  /?deleted=1    │                 │ /prompts/new    │
└───────┬───────┘                  └────────┬────────┘                 └────────┬────────┘
        │ click card title                  │ click card title                  │ save → 201
        ▼                                   ▼                                   │
┌──────────────────────────────────────────────────────┐                        │
│  S3  Prompt detail   /prompts/[id]                   │ ◀──────────────────────┘
│  ├─ read mode  ⇄  edit mode (local state)            │
│  └─ actions: copy · star · edit · delete · restore   │
└───────┬──────────────────────────────────────────────┘
        │  "History (n)"  ·  "n versions"  ·  "What my last edit changed"
        ▼                                          ▲
┌──────────────────────────────────────────────────┴───┐
│  S4  History   /prompts/[id]/history?from=&to=       │
│  timeline + diff + restore                           │
└──────────────────────────────────────────────────────┘
```

### 2.1 Entry points to each screen

| Screen | Reachable from |
|---|---|
| Vault | Header logo, header "Vault", "Back to vault" in trash, breadcrumbs on S2/S3/S4, redirect after delete, 404 recovery link |
| Trash | Header "Trash" |
| New prompt | Header "New prompt", vault page header button |
| Detail | Card title, redirect after create, breadcrumb from history, "Back to prompt" |
| History | Detail "History (n)" button, sidebar "n versions" link, sidebar "What my last edit changed", sidebar "Restored from vN" link, card "n versions" link |

### 2.2 URL contract

Every piece of view state is a query parameter. Non-default values only, so a clean vault is a bare `/`.

| Parameter | Screen | Values | Default |
|---|---|---|---|
| `q` | Vault | free text | none |
| `tag` | Vault | repeatable slug; multiple ANDed | none |
| `model` | Vault | normalized model id | all |
| `sort` | Vault | `recent` \| `oldest` \| `title` \| `versions` | `recent` |
| `favorites` | Vault | `1` | off |
| `deleted` | Vault | `1` | off (live prompts) |
| `limit` | Vault | 1–100 | 24 |
| `offset` | Vault | ≥ 0 | 0 |
| `from` | History | existing version number | previous version |
| `to` | History | existing version number | current version |

Invalid or non-existent `from`/`to` values fall back to a valid default rather than erroring — `clampToAvailable()` in `src/app/prompts/[id]/history/page.tsx`.

---

## 3. The complete user journey

### 3.1 First session — from empty vault to first recovery

```
 1. Land on /  ──────────────────────────────────────────────────────────
    Empty state: "Your vault is empty"
    Copy explains the versioning promise before the user has any data.
                                    │
 2. Click "New prompt"  ────────────▼──────────────────────────────────────
    /prompts/new · header: "This becomes version 1."
    Fill title, body, model, tags → Save prompt
                                    │  POST /api/prompts → 201
 3. Land on /prompts/[id]  ─────────▼──────────────────────────────────────
    Detail screen · [v1] badge · sidebar shows "1 version"
                                    │
 4. Use the prompt  ────────────────▼──────────────────────────────────────
    Click "Copy prompt" → clipboard → "Copied"
                                    │
 5. Improve it  ────────────────────▼──────────────────────────────────────
    Click "Edit" → panel becomes "Editing — saving creates v2"
    Change the body · add note "tightened wording"
    Button reads "Save as v2"; caption: "Editing never overwrites v1."
                                    │  PATCH → { createdVersion: true, versionNumber: 2 }
 6. Confirmation  ──────────────────▼──────────────────────────────────────
    "Saved as v2. v1 is kept in history."   ← the promise, delivered
    Sidebar now reads "2 versions"
                                    │
 7. Something breaks  ──────────────▼──────────────────────────────────────
    Sidebar → "What my last edit changed"
    /prompts/[id]/history?from=1&to=2
    Word-level diff shows exactly what moved
                                    │
 8. Recover  ───────────────────────▼──────────────────────────────────────
    Timeline row v1 → "Restore this version"
    Confirm: "Restore v1? This adds it as a new version — nothing is deleted."
                                    │  POST …/versions/1/restore
 9. Result  ────────────────────────▼──────────────────────────────────────
    "Restored v1 as the new v3. Every earlier version is still here."
    Timeline: v3 [Current] ↺ from v1 · v2 · v1     ← v2 never left
```

Step 9 is the moment the product proves itself. Everything before it is setup.

### 3.2 Returning session — retrieve and reuse

```
 /  →  press "/"  →  type "drone"  →  (250 ms)  →  filtered grid
    →  click tag chip "video"      →  URL: /?q=drone&tag=video
    →  click [Copy] on the card    →  "Copied"                    ← done, no navigation
```

The common case never opens a prompt at all. Search, narrow, copy — three interactions from a cold start.

---

## 4. Key workflows

Each workflow lists the UI path, the HTTP call, the service function, the database effect, and the resulting UI state.

### 4.1 Create a prompt

| Step | Detail |
|---|---|
| **UI** | `/prompts/new` → `PromptEditor` (no `prompt` prop) → submit |
| **HTTP** | `POST /api/prompts` `{ title, body, model, tags, note }` |
| **Validation** | `createPromptSchema` — title ≤200, body ≤50,000, model ≤60, ≤12 tags |
| **Service** | `createPrompt()` |
| **Transaction** | 1. `upsertTags()` 2. `prompt.create({ ownerId })` 3. `promptVersion.create({ versionNumber: 1, searchText, tags })` 4. `prompt.update({ currentVersionId })` |
| **Response** | `201` + full `PromptDetail` |
| **UI result** | `router.push('/prompts/{id}')` |

**Failure paths**

| Cause | Response | UI |
|---|---|---|
| Missing/oversized field | `400` + `fields` | Per-field red text; input preserved |
| Malformed JSON | `400` | Alert panel |
| Network failure | — | *"Could not reach the server…"* |

### 4.2 Edit a prompt (the append path)

```
User edits fields → Submit
        │
        ▼
PATCH /api/prompts/:id  { title?, body?, model?, tags?, note? }
        │
        ▼
updatePrompt(id, input)
        │
        ├─ loadCurrentVersion(id)              404 if missing or in trash
        │
        ├─ resolve next state: omitted fields inherit from the current version
        │
        ├─ compare (title, body, model, tag set — order- and case-insensitive)
        │   note is EXCLUDED: a note describes a change, it cannot be the change
        │
        ├──── identical? ──▶ return { createdVersion: false, versionNumber: n }
        │                     UI: "No changes to save — this matches the current version."
        │
        └──── different ──▶ appendVersion()
                              │  TRANSACTION
                              │  1. upsertTags()
                              │  2. promptVersion.create({ versionNumber: n+1, searchText, tags })
                              │  3. prompt.update({ currentVersionId })   ← also bumps updatedAt
                              │
                              ├─ P2002 (unique versionNumber) ──▶ ConflictError → 409
                              │     UI: "This prompt was edited somewhere else. Reload…"
                              │
                              └─ success ──▶ { createdVersion: true, versionNumber: n+1 }
                                    UI: "Saved as v{n+1}. v{n} is kept in history."
                                    router.refresh() → sidebar + timeline update
```

**Invariant:** version *n*'s row is byte-identical before and after this operation. Verified by test in `tests/versioning.test.ts`.

### 4.3 Compare two versions

| Step | Detail |
|---|---|
| **Entry** | "History (n)" button, sidebar links, or a card's version-count link |
| **Route** | `/prompts/[id]/history?from=&to=` |
| **Defaults** | `to` = current version; `from` = the highest version below `to`. This answers "what did my last edit change?" without any interaction. |
| **Clamping** | Non-integer, missing, or non-existent version numbers fall back to the default |
| **Server** | `getPromptDetail(id)` + `diffVersions(id, from, to)` in the page; `computeVersionDiff()` does the work |
| **Single version** | No diff computed; the page renders *"There is only one version so far…"* |
| **Selection** | Clicking a From/To radio pushes a new URL → full server re-render |
| **Local state** | Unified/side-by-side and "only changes" are client-side toggles only |

**Diff pipeline** (`src/lib/diff.ts`):

```
from.body, to.body
     │
     ├─ withTrailingNewline() on both sides    ← so "one" vs "one\ntwo" is one added line
     ├─ diffLines()                            ← chunk-level
     ├─ splitLines()                           ← chunks → display rows with from/to line numbers
     ├─ withInlineHighlights()
     │     pair runs of removals with the following run of additions, index-wise
     │     for each pair: diffWordsWithSpace()
     │     keep the word diff only if shared characters ≥ 30% of the longer line
     │     (below that, an unrelated rewrite reads better as clean remove/add)
     ▼
rows[] + fields[] (title, model) + tags{added, removed, unchanged} + summary
```

### 4.4 Restore a version

```
Timeline row (non-current, prompt not in trash)
        │  click "Restore this version" → ConfirmButton arms
        ▼
"Restore v1? This adds it as a new version — nothing is deleted."  [Restore] [Cancel]
        │
        ▼
POST /api/prompts/:id/versions/1/restore
        │
        ▼
restoreVersion(promptId, 1)
        │
        ├─ load current head (404 if prompt missing/in trash)
        ├─ load source version (404 if version missing)
        │
        ├─ source content already matches head?
        │     └─ yes ──▶ { createdVersion: false }
        │                UI: "v1 already matches the current version — nothing to restore."
        │
        └─ no ──▶ appendVersion({
                     title/body/model/tags copied from v1,
                     note: "Restored from v1",
                     restoredFromVersionId: <v1 id>
                  })
                  │
                  ▼
             { createdVersion: true, versionNumber: 4 }
             UI: "Restored v1 as the new v4. Every earlier version is still here."
             Timeline: v4 [Current] ↺ from v1 │ v3 │ v2 │ v1     ← nothing removed
```

**What restore is not:** it does not move the head pointer backwards, and it does not delete v2 or v3. The restore is itself an auditable entry in the history.

### 4.5 Search and filter

```
Type in search ──250 ms debounce──▶ router.push('/?q=…')
Click tag chip ──immediate───────▶ router.push('/?tag=a&tag=b')
Change model / sort ─immediate───▶ router.push('/?model=veo&sort=title')
Toggle favorites ──immediate─────▶ router.push('/?favorites=1')
                                          │
                                          ▼
                       VaultPage (server) — parseListParams()
                                          │
                       ┌──────────────────┴──────────────────┐
                       ▼                                     ▼
              listPrompts(filters)              listTags() · listModelsInUse() · countPrompts()
                       │                                     │
                       ▼                                     ▼
        buildPromptWhere():                          facet counts for the
          ownerId = "local"                          filter bar and header
          deletedAt = null  (or NOT null for trash)
          isFavorite = true            (if set)
          currentVersion.searchText contains q   (lowercased both sides)
          currentVersion.model = normalized      (if set)
          currentVersion.tags AND every selected slug
                       │
                       ▼
        orderBy: updatedAt desc │ createdAt asc │ currentVersion.title asc │ versions._count desc
        take/skip → { items, total, limit, offset, hasMore }
```

**Notable behaviours**

- Filters apply to the **current version only**, not to history. Searching for a phrase that existed in v1 but was removed in v2 does not return the prompt.
- Multiple tags **AND** together — selecting `video` and `cinematic` returns prompts carrying both.
- Tag facet counts include only tags on the current version of a **live** prompt, so the filter bar reflects what the user could actually find. Zero-count tags are omitted entirely.
- The search input resyncs from props on navigation, so the back button and tag links elsewhere in the app keep it consistent.

### 4.6 Delete and recover

```
                     ┌──────────── LIVE ────────────┐
                     │  deletedAt = null            │
                     │  appears in vault            │
                     │  editable, star-able         │
                     └───────┬──────────────────────┘
                             │ DELETE /api/prompts/:id
                             │ confirm: "Move this prompt to the trash?"
                             ▼
                     ┌──────────── TRASH ───────────┐
                     │  deletedAt = <timestamp>     │
                     │  hidden from vault           │
                     │  visible at /?deleted=1      │
                     │  still fetchable by URL      │
                     │  ALL VERSIONS INTACT         │
                     │  edit / star / restore-      │
                     │  version disabled            │
                     └───┬───────────────────┬──────┘
     POST /api/prompts/  │                   │  DELETE /api/prompts/:id/permanent
     :id/restore         │                   │  confirm: "Permanently delete this
                         │                   │  prompt and all 4 versions?"
                         ▼                   ▼
                  ┌────────────┐      ┌──────────────────────────────┐
                  │    LIVE    │      │  GONE                        │
                  │  history   │      │  currentVersionId nulled     │
                  │  intact    │      │  prompt deleted              │
                  └────────────┘      │  versions cascade-deleted    │
                                      │  version-tag rows cascade    │
                                      │  Tag rows survive            │
                                      └──────────────────────────────┘
                                        ↑ the ONLY operation in the
                                          product that destroys history
```

Permanent deletion nulls `Prompt.currentVersionId` before deleting the row, so the circular foreign key between `Prompt` and `PromptVersion` does not have to be resolved during the cascade.

### 4.7 Toggle favorite

| Step | Detail |
|---|---|
| **UI** | ☆ Star / ★ Starred button on the detail screen, `aria-pressed` reflects state |
| **HTTP** | `POST /api/prompts/:id/favorite` — empty body toggles; `{ isFavorite: true\|false }` sets explicitly (idempotent) |
| **Effect** | `Prompt.isFavorite` updated. **No version is created** — favoriting is not content |
| **UI result** | `router.refresh()`; the amber ★ appears on the card in the vault |

Favorite and soft-delete are the only mutations that touch `Prompt` without creating a version, because neither is prompt content.

---

## 5. State transitions

### 5.1 Prompt lifecycle

| State | `deletedAt` | Appears in vault | Editable | Restorable versions | Reachable by URL |
|---|---|---|---|---|---|
| Live | `null` | yes | yes | yes | yes |
| Trashed | timestamp | no (trash only) | no | no | yes |
| Deleted | *(row gone)* | no | — | — | 404 |

### 5.2 Version lifecycle

A version has exactly one lifecycle: **created → immutable → (cascade-deleted with its prompt)**. There is no update path anywhere in the codebase.

| Event | New row | Head moves | Old rows |
|---|---|---|---|
| Create prompt | v1 | → v1 | — |
| Edit (changed) | v*n+1* | → v*n+1* | untouched |
| Edit (unchanged) | none | stays | untouched |
| Restore v*k* (differs from head) | v*n+1*, `restoredFrom = v_k` | → v*n+1* | untouched |
| Restore v*k* (matches head) | none | stays | untouched |
| Soft delete / restore from trash | none | stays | untouched |
| Favorite | none | stays | untouched |
| Permanent delete | — | — | all deleted |

### 5.3 Editor state machine

```
      ┌─────────┐  click Edit    ┌─────────┐
      │  READ   │───────────────▶│ EDITING │
      │  mode   │◀───────────────│  mode   │
      └─────────┘  click Cancel  └────┬────┘
                   or Close editor    │ submit
                                      ▼
                                 ┌─────────┐
                                 │ SAVING  │  button disabled, "Saving…"
                                 └────┬────┘
              ┌───────────────────────┼───────────────────────┐
              ▼                       ▼                       ▼
      ┌───────────────┐      ┌────────────────┐      ┌────────────────┐
      │ SAVED (new)   │      │ SAVED (no-op)  │      │ ERROR          │
      │ "Saved as v4. │      │ "No changes to │      │ 400 → fields   │
      │ v3 is kept…"  │      │ save…"         │      │ 409 → reload   │
      │ note cleared  │      │                │      │ net → retry    │
      │ router.refresh│      │                │      │                │
      └───────┬───────┘      └────────┬───────┘      └────────┬───────┘
              └───────────────────────┴───────────────────────┘
                                      ▼
                             stays in EDITING mode
                    (the user decides when to close the editor)
```

Staying in edit mode after a successful save is deliberate: iterating usually means several saves in a row, and each one is already safely versioned.

---

## 6. Error and edge-case flows

| Situation | Where detected | Behaviour |
|---|---|---|
| Prompt id does not exist | `getPromptDetail()` → `NotFoundError` | Page calls `notFound()` → S5 with a recovery link |
| Version number does not exist | `getVersion()` | `404` from the API; on the history screen the URL value is clamped to a valid default instead |
| `from`/`to` not integers | `clampToAvailable()` | Silent fallback to the default comparison |
| Concurrent edit races | `@@unique(promptId, versionNumber)` → `P2002` | `409` + *"This prompt was edited somewhere else. Reload to see the latest version, then re-apply your changes."* |
| Save with no changes | `updatePrompt()` comparison | No write; *"No changes to save"* |
| Restore a version identical to head | `restoreVersion()` comparison | No write; *"v1 already matches the current version — nothing to restore."* |
| Edit a trashed prompt | `loadCurrentVersion()` filters `deletedAt: null` | `404`; the UI also hides the Edit button and the restore controls |
| Soft-delete an already-trashed prompt | Service filters `deletedAt: null` | `404` |
| Restore a prompt that is not in the trash | Service filters `deletedAt: { not: null }` | `404` *"Prompt is not in the trash"* |
| Clipboard denied or insecure origin | `CopyButton` catch | Button reads *"Copy failed"* |
| Server unreachable | `fetch` rejection | *"Could not reach the server. Check your connection and try again."* |
| Malformed JSON body | `readJsonBody()` | `400` *"Request body must be valid JSON"* |
| Unexpected server error | `apiError()` fallback | Logged server-side; generic `500` returned |
| Search containing `%` or `_` | — | Treated as a `LIKE` wildcard; over-matches rather than failing. Known limitation D2 in the [TRD](02-TRD.md#81-open-technical-debt) |
| Tag input containing only punctuation (`"!!!"`) | `normalizeTagNames()` | Dropped silently — it slugifies to nothing |
| Duplicate tags in different casing | Slug dedupe (client and server) | Collapsed to one; first display form kept |
| More than 12 tags submitted | Zod + `normalizeTagNames()` | Rejected with a field error; the client disables input at the limit |

---

## 7. Data flow per screen

### S1 — Vault (`/`)

```
searchParams (Promise) → toSearchParams() → parseListParams()  [Zod]
                                    │
        ┌───────────────┬───────────┴──────────┬──────────────────┐
        ▼               ▼                      ▼                  ▼
  listPrompts()     listTags()         listModelsInUse()    countPrompts()
        │               │                      │                  │
        └───────────────┴──────────┬───────────┴──────────────────┘
                                   ▼
        FilterBar (client, props only)  +  PromptCard × n (server)
```

Four queries issued in parallel via `Promise.all`. The card list is serialized through `serializePromptListItem()` so dates cross the server/client boundary as ISO strings.

### S2 — New prompt (`/prompts/new`)

```
listTags() → tag name suggestions → PromptEditor (client)
                                          │ submit
                                          ▼
                              POST /api/prompts → router.push(detail)
```

### S3 — Detail (`/prompts/[id]`)

```
params.id → getPromptDetail(id)  ─┬─ NotFoundError → notFound()
            listTags()            │
                                  ▼
              serializePromptDetail() → PromptWorkbench (client)
                                              │
                    ┌─────────────────────────┼──────────────────────┐
                    ▼                         ▼                      ▼
              PromptBody / PromptEditor   action row            metadata sidebar
                                          (fetch + refresh)
```

`generateMetadata()` runs the same fetch to set the document title, falling back to *"Prompt not found · PromptVault"*.

### S4 — History (`/prompts/[id]/history`)

```
params.id + searchParams(from,to)
        │
        ├─ getPromptDetail(id) ── NotFoundError → notFound()
        ├─ clampToAvailable(to)   → default: current version
        ├─ clampToAvailable(from) → default: highest version below `to`
        │
        ├─ versionCount > 1 ? diffVersions(id, from, to) : null
        ▼
VersionTimeline (client) │ DiffView (client) or single-version message
```

---

## 8. Performance characteristics of each flow

| Flow | Queries | Notes |
|---|---|---|
| Vault load | 4 parallel (list + count, tags, models, counts) | `updatedAt` is bumped on write, so "recently edited" sorting is an indexed column read rather than a subquery over versions |
| Detail load | 1 (prompt + current version + version summaries + count) | Version **bodies are excluded** from the timeline select |
| History load | 2 (detail, then two version fetches for the diff) | Diff computed server-side; the client receives structured rows |
| Create | 1 transaction (4 statements) | |
| Edit (changed) | 1 read + 1 transaction | |
| Edit (unchanged) | 1 read + 1 re-read for the response | No write |
| Restore version | 2 reads + 1 transaction | |
| Search | 2 (filtered list + count), same `where` | Single indexed `searchText` column read |
| Favorite / soft delete | 1 read + 1 update | |
| Permanent delete | 1 read + 1 update (null the FK) + 1 delete (cascades) | |
