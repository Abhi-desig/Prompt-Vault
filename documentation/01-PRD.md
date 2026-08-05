# Product Requirements Document — PromptVault

| | |
|---|---|
| **Product** | PromptVault |
| **Document owner** | Product |
| **Status** | Living document — source of truth for product scope |
| **Version** | 1.0 |
| **Last updated** | 2026-08-05 |
| **Related** | [TRD](02-TRD.md) · [UI/UX](03-UI-UX-Design.md) · [Application Flow](04-Application-Flow.md) · [Backend Schema](05-Backend-Schema.md) · [Implementation Plan](06-Implementation-Plan.md) |

---

## 1. Product vision

> **A prompt is not a note. It is a draft that gets better through editing — and the edit that broke it is the one you need back.**

PromptVault is a personal vault for AI prompts where **editing never destroys**. Every save appends a new immutable version. Users can read the full history of any prompt, compare any two versions line by line, and restore an earlier draft without losing the work that came after it.

The product exists because the tools people currently use for prompts — notes apps, sticky files, chat scrollback, `prompts.txt` — all share one failure: they overwrite. A prompt that was working last week is unrecoverable after three "improvements". PromptVault makes recovery structural rather than a habit the user has to maintain.

### 1.1 Positioning statement

For **individuals who write and iterate on AI prompts** (engineers, marketers, designers, researchers), who are **frustrated by losing prompt versions that used to work**, PromptVault is a **personal prompt manager** that **keeps every edit as an immutable version and makes any earlier draft one click away**. Unlike notes apps and shared docs, PromptVault treats prompt history as a first-class object — searchable, diffable, and restorable.

### 1.2 What PromptVault is not

- Not a prompt *execution* environment. It does not call model APIs, and does not evaluate or score prompts.
- Not a team collaboration product (in v1). No sharing, no comments, no permissions.
- Not a general note-taking app. The unit of storage is a prompt written for a specific model.

---

## 2. Goals and non-goals

### 2.1 Product goals

| # | Goal | Why it matters |
|---|---|---|
| G1 | **No edit is ever lost.** Every content change produces a new immutable version. | The single defining promise of the product. |
| G2 | **Any earlier version is recoverable in under 10 seconds** from opening the prompt. | Recovery must be faster than rewriting from memory, or the history is decorative. |
| G3 | **"What changed?" is answerable visually**, at line and word granularity. | History without diffing forces the user to compare two walls of text by eye. |
| G4 | **A prompt is findable in one search** across title, body, and tags. | A vault the user cannot search is an archive, not a tool. |
| G5 | **Copying the prompt text is one click** from every surface that displays a prompt. | This is the highest-frequency action in the product. |
| G6 | **Destructive actions are hard to trigger and easy to reverse.** | Deletion is the only path that can lose history; it must be deliberate. |

### 2.2 Non-goals for v1

| Non-goal | Rationale |
|---|---|
| Multi-user auth and accounts | Single-user local product; the data model reserves `Prompt.ownerId` as the seam ([TRD §8](02-TRD.md#8-known-constraints-and-technical-debt)). |
| Sharing / public links | Requires auth and an access model first. |
| Variable templating (`{{input}}`) | Valuable, but changes the meaning of "prompt body" and therefore of diffing. |
| Folders / collections | Tags cover organization for a personal vault at expected scale. |
| Import / export | Deferred to post-v1 (see [Implementation Plan §Phase 7](06-Implementation-Plan.md#phase-7--post-v1-candidates)). |
| Running prompts against model APIs | Out of product scope — PromptVault stores prompts, it does not execute them. |
| Prompt performance analytics / A-B evaluation | Requires execution, which is out of scope. |

### 2.3 Guiding product principles

1. **Append, never overwrite.** If an operation would destroy content, redesign it as an append.
2. **State the guarantee in the UI.** The user should never have to discover that history is kept — the editor says "Save as v3", the confirmation says "v2 is kept in history".
3. **Filters live in the URL.** A filtered view is a shareable, reloadable, back-button-able address.
4. **Never write a meaningless version.** Saving unchanged content is a no-op, reported honestly as "No changes to save".
5. **Honest failure.** A concurrent edit surfaces as a conflict, not a silent overwrite.

---

## 3. Target users and personas

### Persona A — "Ravi, the prompt engineer" *(primary)*

- Maintains 30–100 prompts across Claude, GPT, and Gemini.
- Iterates constantly; a prompt may have 5–15 versions.
- **Core need:** "v4 broke the output format. What did I change between v3 and v4, and can I get v3 back without losing v4?"
- **Success looks like:** opens history, selects v3 → v4, reads the word-level diff, restores v3 as v5.

### Persona B — "Mara, the creative operator" *(primary)*

- Writes image and video prompts (Midjourney, Veo, Sora); prompt text is long and stylistic.
- Organizes by tag (`cinematic`, `product`, `ugc`) and by model.
- **Core need:** "Find the drone-shot prompt I used last month and copy it exactly."
- **Success looks like:** searches `drone`, filters `video` tag, clicks Copy on the card.

### Persona C — "Dan, the occasional user" *(secondary)*

- Saves 5–20 prompts, edits rarely.
- **Core need:** a reliable place to put prompts that is better than a text file.
- **Success looks like:** the vault is empty-state-friendly, and creating a prompt takes under a minute.

---

## 4. Feature requirements

Priority: **P0** = required for v1 · **P1** = should have · **P2** = nice to have / post-v1.

### 4.1 Prompt management

| ID | Feature | Priority | Description |
|---|---|---|---|
| F-01 | Create prompt | P0 | Title, prompt body, model, up to 12 tags. Creation writes version 1. |
| F-02 | Read prompt | P0 | Detail screen showing the current version's body in monospace with line breaks preserved, plus model, version and tag badges. |
| F-03 | Edit prompt | P0 | Inline editor on the detail screen. Saving appends a new version; the previous version is untouched. |
| F-04 | No-op save protection | P0 | If the submitted content matches the current version exactly (title, body, model, tag set), nothing is written and the UI reports "No changes to save". Notes are excluded from the comparison. |
| F-05 | Change note | P1 | Optional ≤280-char "what changed?" message attached to the version, shown in the timeline. |
| F-06 | Copy prompt text | P0 | One-click clipboard copy from the card and from the detail screen. Copies the full body, not the truncated excerpt. |
| F-07 | Favorite / star | P1 | Toggle on the detail screen; surfaced as a filter and a card marker. |

### 4.2 Versioning

| ID | Feature | Priority | Description |
|---|---|---|---|
| F-10 | Immutable version history | P0 | Version rows are never updated after they are written. Numbering is 1-based, contiguous, unique per prompt. |
| F-11 | Version timeline | P0 | Newest-first list showing version number, title, model, note, relative time, "Current" marker, and restore origin. |
| F-12 | Compare any two versions | P0 | Radio selectors for `from` and `to`; the comparison is encoded in the URL and server-rendered. |
| F-13 | Line + word level diff | P0 | Line-level diff of the body with intra-line word highlighting when two lines are similar enough (≥30% shared characters). |
| F-14 | Field and tag diff | P0 | Title and model changes shown as before → after; tags shown as added / removed. |
| F-15 | Diff view modes | P1 | Unified / side-by-side toggle, plus an "only changes" filter. |
| F-16 | Restore a version | P0 | Restoring v*n* **appends** a copy of v*n* as a new version. Nothing between v*n* and the head is deleted or rewound. |
| F-17 | Restore provenance | P1 | A restored version records its source and displays `↺ from v{n}` in the timeline and an "Origin" link on the detail screen. |
| F-18 | Restore no-op protection | P1 | Restoring a version whose content already matches the head writes nothing. |
| F-19 | Concurrent-edit conflict | P0 | Two saves racing for the same version number produce a `409` with a recovery instruction, never a silent lost update. |

### 4.3 Organization and retrieval

| ID | Feature | Priority | Description |
|---|---|---|---|
| F-20 | Full-text search | P0 | Case-insensitive substring search across title, body, model, and tag names of the **current** version. |
| F-21 | Tag filter | P0 | Multi-select tag chips with usage counts. Multiple tags are **ANDed** (narrowing). |
| F-22 | Model filter | P0 | Dropdown of models actually in use, with counts. |
| F-23 | Favorites filter | P1 | Toggle restricting the list to starred prompts. |
| F-24 | Sorting | P1 | Recently edited (default), oldest first, title A–Z, most versions. |
| F-25 | Pagination | P1 | Offset/limit paging; default 24 per page, max 100. |
| F-26 | URL-encoded filter state | P0 | Every filter, sort, and page is a query parameter, so a view is shareable and survives reload and back/forward. |
| F-27 | Keyboard shortcut | P2 | `/` focuses the search field from anywhere outside a text input. |
| F-28 | Tag normalization | P0 | Tags deduplicate by slug — "Video", "video", and " VIDEO " resolve to one tag while preserving the first display form. |
| F-29 | Model registry | P1 | 12 known models with vendor, kind, and badge color; free-form entry accepted for unlisted models with neutral styling. |

### 4.4 Deletion and recovery

| ID | Feature | Priority | Description |
|---|---|---|---|
| F-30 | Soft delete (trash) | P0 | Deleting moves a prompt to the trash. It disappears from the vault, keeps all versions, and remains directly addressable. |
| F-31 | Trash view | P0 | Dedicated view of deleted prompts, reached from the header. |
| F-32 | Restore from trash | P0 | Returns the prompt to the vault with history intact. |
| F-33 | Permanent delete | P0 | Separate endpoint and separate confirmation. The only operation that destroys history. |
| F-34 | Two-step confirmation | P0 | Destructive actions use an inline confirm panel stating the consequence in product language, not a browser `confirm()`. |

### 4.5 Cross-cutting

| ID | Feature | Priority | Description |
|---|---|---|---|
| F-40 | Light and dark themes | P1 | Both themes fully styled, following the OS preference. |
| F-41 | Responsive layout | P0 | Usable from 360 px to desktop with no horizontal overflow. |
| F-42 | Keyboard accessibility | P0 | Every interactive element reachable and operable by keyboard with a visible focus ring. |
| F-43 | Input limits with feedback | P1 | Title 200, body 50,000, note 280, model 60 chars, 12 tags of 40 chars — enforced client- and server-side, with a live character counter on the body. |
| F-44 | Empty states | P1 | Distinct copy for an empty vault, a no-match filter, and an empty trash. |

---

## 5. User stories

Format: *As a … I want … so that …* — with acceptance criteria.

### Epic 1 — Capture

**US-1.1** As a prompt author, I want to save a prompt with a title, body, model, and tags, so that I can find it again later.
- **AC1:** Title, body, and model are required; tags are optional.
- **AC2:** Saving creates the prompt and version 1 atomically, then navigates to the prompt detail screen.
- **AC3:** Validation errors are shown per field without losing typed input.

**US-1.2** As a prompt author, I want to type a model that is not in the list, so that a new model release does not block me.
- **AC1:** Selecting "Other…" reveals a free-text field.
- **AC2:** The value is normalized (lowercased, spaces → hyphens) and shown back to me before saving.
- **AC3:** The saved prompt renders with neutral badge styling rather than failing.

### Epic 2 — Iterate without loss

**US-2.1** As a prompt author, I want every edit saved as a new version, so that I never lose a draft that worked.
- **AC1:** Saving an edit creates version *n+1*; version *n*'s stored row is unchanged.
- **AC2:** The confirmation names the new version and states that the previous one is kept.
- **AC3:** The prompt's "last edited" timestamp updates.

**US-2.2** As a prompt author, I want a save with no changes to do nothing, so that my history is not littered.
- **AC1:** Identical title, body, model, and tag set (ignoring order and case) writes no row.
- **AC2:** The UI says "No changes to save — this matches the current version."
- **AC3:** Supplying only a note does not by itself create a version.

**US-2.3** As a prompt author, I want to record what I changed, so that my history reads like a changelog.
- **AC1:** An optional note field appears when editing an existing prompt.
- **AC2:** The note is displayed next to its version in the timeline.

### Epic 3 — Understand change

**US-3.1** As a prompt author, I want to see exactly what my last edit changed.
- **AC1:** The history screen defaults to comparing the previous version against the current one.
- **AC2:** Added and removed lines are marked with `+` / `−` as well as color.
- **AC3:** Where a line was edited rather than replaced, the changed words are highlighted inside the line.

**US-3.2** As a prompt author, I want to compare any two versions, and share that comparison.
- **AC1:** Two radio columns select `from` and `to`.
- **AC2:** The selection is reflected in the URL as `?from=&to=` and is server-rendered.
- **AC3:** An invalid or missing version in the URL falls back to a valid default rather than erroring.

**US-3.3** As a prompt author, I want to see title, model, and tag changes, not just body changes.
- **AC1:** Changed title and model render as before → after.
- **AC2:** Tag changes render as `+ tag` / `− tag`.
- **AC3:** A tag-only edit is a real change and produces a version.

### Epic 4 — Recover

**US-4.1** As a prompt author, I want to restore an earlier version without losing the versions after it.
- **AC1:** Restoring v1 while the head is v3 creates v4 containing v1's content.
- **AC2:** v2 and v3 remain in the timeline, unmodified.
- **AC3:** The confirmation states "Restored v1 as the new v4. Every earlier version is still here."
- **AC4:** v4 is labelled `↺ from v1` in the timeline.

**US-4.2** As a prompt author, I want deletion to be reversible by default.
- **AC1:** Delete moves the prompt to the trash after an inline confirmation.
- **AC2:** The trash view lists deleted prompts and when they were deleted.
- **AC3:** Restore returns the prompt with every version intact.
- **AC4:** Permanent deletion is a separate action with its own confirmation naming the version count.

### Epic 5 — Retrieve

**US-5.1** As a vault owner, I want to search across everything I have written.
- **AC1:** Search matches title, body, model, and tag names, case-insensitively.
- **AC2:** Search matches against the current version, not history.
- **AC3:** Typing is debounced so the list does not reload on every keystroke.

**US-5.2** As a vault owner, I want to narrow by tag and model.
- **AC1:** Selecting two tags returns prompts carrying **both**.
- **AC2:** Tag chips show usage counts for live prompts only.
- **AC3:** "Clear filters" resets search, tags, model, favorites, and sort.

**US-5.3** As a vault owner, I want to copy a prompt without opening it.
- **AC1:** Each card has a Copy button that copies the full body.
- **AC2:** The button confirms with "Copied" and reverts after ~1.8 s.
- **AC3:** If clipboard access is denied, the button says "Copy failed" rather than silently doing nothing.

---

## 6. Success metrics

### 6.1 North-star metric

**Recovered versions per active user per month** — the count of successful restore operations. This is the one metric that only rises if the core promise is both working and *believed*.

### 6.2 Supporting metrics

| Category | Metric | Target (first 90 days post-launch) |
|---|---|---|
| **Activation** | New users who save ≥1 prompt in session 1 | ≥ 70% |
| **Activation** | New users who reach ≥3 prompts in week 1 | ≥ 40% |
| **Core behavior** | Prompts with ≥2 versions | ≥ 50% of prompts older than 14 days |
| **Core behavior** | Users who open the history screen at least once | ≥ 60% of users with a multi-version prompt |
| **Core behavior** | Restore operations per active user per month | ≥ 0.5 |
| **Retrieval** | Sessions containing a search or filter | ≥ 45% |
| **Retrieval** | Copy actions per session | ≥ 1.5 |
| **Quality** | No-op saves as a share of all save attempts | Tracked, not targeted — a rising share suggests the editor invites pointless saves |
| **Quality** | `409` conflict responses | < 0.1% of writes |
| **Safety** | Permanent deletions as a share of all deletions | < 10% |
| **Safety** | Soft deletes later restored | Tracked — a high rate validates that trash is the right default |

### 6.3 Product health guardrails

| Guardrail | Threshold |
|---|---|
| Vault list p95 render time | < 500 ms at 500 prompts |
| Diff render p95 for a 500-line body | < 300 ms |
| Unhandled `500` responses | 0 in normal operation |
| Data-loss incidents (a version row modified or lost outside permanent delete) | **0 — non-negotiable** |

### 6.4 Qualitative signals

- Users describe the product as "the one where I can go back" in unprompted feedback.
- Support/issue reports about lost prompt text: zero.
- Users voluntarily write change notes on more than a third of edits — evidence they treat history as a record, not a safety net.

---

## 7. Release scope

### v1.0 — Shipped

All **P0** and most **P1** requirements above: create/read/edit/copy, immutable versioning, timeline, diff with unified and side-by-side modes, restore, favorites, tags, model registry, search, filters, sorting, pagination, soft delete, trash, permanent delete, light/dark themes, responsive layout.

### v1.1 — Next

See [Implementation Plan — Phase 7](06-Implementation-Plan.md#phase-7--post-v1-candidates). Leading candidates, in priority order:

1. **Full-text search upgrade** (Postgres `tsvector`) — removes the `%`/`_` wildcard quirk and adds ranking.
2. **Authentication** — populate `Prompt.ownerId` from a session; no schema reshaping required.
3. **Import / export** — JSON round-trip including history.
4. **Variable templating** — `{{placeholder}}` with a fill-in-and-copy flow.

---

## 8. Open questions

| # | Question | Owner | Needed by |
|---|---|---|---|
| Q1 | Should the trash auto-purge after N days, or stay manual forever? | Product | Before multi-user release |
| Q2 | Do users want to *name* versions (e.g. "v3 — production") rather than only note them? | Product / Research | v1.2 planning |
| Q3 | At what vault size does tag-only organization break down and folders become necessary? | Research | Post-launch analytics |
| Q4 | Should restore be offered directly from the diff view, not only from the timeline? | Design | v1.1 |
