# UI/UX Design Documentation — PromptVault

| | |
|---|---|
| **Product** | PromptVault |
| **Document owner** | Design |
| **Status** | Living document — source of truth for design principles, components, and the design system |
| **Version** | 1.0 |
| **Last updated** | 2026-08-05 |
| **Related** | [PRD](01-PRD.md) · [TRD](02-TRD.md) · [Application Flow](04-Application-Flow.md) · [Backend Schema](05-Backend-Schema.md) · [Implementation Plan](06-Implementation-Plan.md) |

---

## 1. Design principles

### P1 — State the guarantee, don't hide it

The product's defining behaviour is that nothing is overwritten. That must be visible in the interface, not discovered through use.

- The save button reads **"Save as v3"**, not "Save".
- Below it: *"Editing never overwrites v2."*
- After saving: *"Saved as v3. v2 is kept in history."*
- The footer of every page: *"Every edit is saved as a new version. Nothing is overwritten."*
- The restore confirmation: *"Restore v1? This adds it as a new version — nothing is deleted."*

### P2 — The prompt text is the content; everything else is chrome

Prompt bodies render in monospace, preserving the author's line breaks exactly. Nothing reflows, reformats, or prettifies them. Metadata (badges, timestamps, notes) is small, low-contrast, and never competes with the text.

### P3 — Destructive actions require a sentence, not a shrug

No `window.confirm()`. Every irreversible or hard-to-reverse action arms an inline panel that states the specific consequence in product language — *"Permanently delete this prompt and all 4 versions?"* — with an explicit confirm label (*"Delete forever"*) and a cancel.

### P4 — A view is an address

Search, tags, model, sort, favorites, trash, pagination, and diff selection all live in the URL. A filtered vault or a specific version comparison can be bookmarked, shared, reloaded, and reached with the back button.

### P5 — Never claim work that did not happen

A save that changed nothing says so: *"No changes to save — this matches the current version."* A copy that failed says *"Copy failed"*. A conflict says the prompt was edited elsewhere and tells the user what to do about it.

### P6 — Optimize for the highest-frequency action

Copying prompt text is the most common thing a user does with a saved prompt. It is one click from every surface that displays one — the card and the detail header — and it always copies the full body, never the truncated excerpt.

### P7 — Both themes, fully

Light and dark are both first-class. `color-scheme: light dark` is set on `<html>` so browser-rendered scrollbars, form controls, and focus affordances match. Every colour token in this document has a dark counterpart.

---

## 2. Design system

### 2.1 Foundations

Tailwind CSS v4 with a CSS-first `@theme` block in `src/app/globals.css`. There is no `tailwind.config.js`; tokens are CSS custom properties and the palette is Tailwind's default scale, used in a deliberately narrow selection.

#### Typography

| Token | Value | Used for |
|---|---|---|
| `--font-sans` | `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif` | All interface text |
| `--font-mono` | `ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace` | Prompt bodies, diff rows, version numbers, normalized model values |

System font stacks only — no web fonts, no layout shift, no network dependency.

| Role | Classes | Notes |
|---|---|---|
| Page title | `text-xl font-semibold tracking-tight` | Vault, History, New prompt |
| Prompt title (detail) | `text-2xl font-semibold tracking-tight` | The one place text goes above `xl` |
| Card title | `text-sm font-semibold leading-snug` | Dense grid |
| Section heading | `text-sm font-semibold` | Panel headers |
| Field label | `text-xs font-semibold uppercase tracking-wide` + muted | `labelClass` |
| Body / prose | `text-sm leading-relaxed` | |
| Metadata | `text-xs` + muted | Timestamps, counts, hints |
| Micro-label | `text-[10px] font-semibold uppercase tracking-wide` | "Current" pill, `↺ from v1`, table headers |
| Prompt text | `font-mono text-sm leading-relaxed whitespace-pre-wrap break-words` | `PromptBody` |
| Diff rows | `font-mono text-xs` | Density matters more than comfort here |

#### Colour

**Neutrals** carry the interface. `neutral-50 → neutral-950`.

| Role | Light | Dark |
|---|---|---|
| App background | `neutral-50` | `neutral-950` |
| Surface (cards, panels) | `white` | `neutral-900` |
| Input background | `white` | `neutral-950` |
| Border | `neutral-200` | `neutral-800` |
| Divider (subtle) | `neutral-100` | `neutral-800/60` |
| Primary text | `neutral-900` | `neutral-100` |
| Secondary text | `neutral-600` | `neutral-400` |
| Muted text | `neutral-500` | `neutral-400/500` |
| Faint text | `neutral-400` | `neutral-600` |

**Semantic colours** — each has exactly one meaning:

| Colour | Meaning | Where |
|---|---|---|
| **Indigo** (`600` / dark `500`) | Primary action, selection, links | Primary buttons, active tag chips, "Current" pill, links, focus ring, selection highlight |
| **Emerald** | Addition / success | Added diff lines and words, save confirmation, restore notice |
| **Red** | Removal / destruction / error | Removed diff lines and words, danger buttons, error alerts, trash marker on cards |
| **Amber** | Favorite, and "this is in the trash" warning | Star icon, favorites filter when active, trash banner |
| **Violet** | Restore provenance | `↺ from v{n}` badge, and the Veo model badge |

**Model badge palette** — one hue per model, defined in `src/lib/models.ts`. Each entry supplies `bg`, `text`, and `ring` classes for both themes.

| Model | Vendor | Kind | Hue |
|---|---|---|---|
| Claude | Anthropic | text | orange |
| GPT | OpenAI | text | teal |
| Gemini | Google | text | blue |
| Veo | Google | video | violet |
| Sora | OpenAI | video | fuchsia |
| Midjourney | Midjourney | image | indigo |
| DALL·E | OpenAI | image | emerald |
| Stable Diffusion | Stability AI | image | cyan |
| Llama | Meta | text | sky |
| Grok | xAI | text | slate |
| Mistral | Mistral AI | text | amber |
| Suno | Suno | audio | rose |
| *(unknown)* | Custom | other | neutral (fallback) |

Badge colour is decorative, never the sole carrier of meaning — the label always names the model.

#### Spacing, radius, elevation

| Token | Value | Use |
|---|---|---|
| Page container | `max-w-6xl px-4 py-8` | Vault, detail, history |
| Narrow container | `max-w-3xl` | New-prompt form |
| Section gap | `gap-5` | Between major blocks |
| Element gap | `gap-3` / `gap-2` | Within a block |
| Chip gap | `gap-1.5` | Badge and tag rows |
| Panel padding | `p-4` / `p-5` | Sidebar / main surfaces |
| Radius — surface | `rounded-xl` | Cards, panels |
| Radius — control | `rounded-lg` | Buttons, inputs, nav links |
| Radius — chip | `rounded-md` | Badges, tags, toggles |
| Elevation | `hover:shadow-sm` on cards only | Depth is carried by borders, not shadows |

Borders, not shadows, define surfaces. This keeps the dark theme legible without a shadow palette.

### 2.2 Component primitives (`src/components/ui.tsx`)

| Primitive | Definition | Notes |
|---|---|---|
| `surface` | `rounded-xl border border-neutral-200 bg-white` (+ dark) | Every panel and card |
| `btnBase` | `inline-flex items-center justify-center gap-1.5 rounded-lg text-sm font-medium px-3 py-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed` | Shared button geometry |
| `btnPrimary` | `btnBase` + indigo fill, white text | One per screen, maximum |
| `btnSecondary` | `btnBase` + border, surface fill | The default button |
| `btnGhost` | `btnBase` + no border, hover background | Low-emphasis toggles (star) |
| `btnDanger` | `btnBase` + red border and text on surface fill | Destructive triggers |
| `inputClass` | `rounded-lg border px-3 py-2 text-sm` + focus border indigo | **Width is deliberately not set** — Tailwind emits `w-full` and `w-auto` in a fixed order regardless of class-string order, so baking in `w-full` would beat a `w-auto` override at the call site. Callers set their own width. |
| `labelClass` | `block text-xs font-semibold uppercase tracking-wide` + muted | |
| `Badge` | pill with `ring-1 ring-inset` | Base for model and version badges |
| `ModelBadge` | `Badge` coloured from the registry; `title` = `vendor · kind` | Unknown models get neutral styling |
| `VersionBadge` | monospace `v{n}` in neutral | `title` = "Currently on version *n*" |
| `TagChip` | neutral chip, optionally a link | Link form is used on the detail screen to filter the vault by that tag |
| `EmptyState` | centred surface, title + supporting copy | Three distinct variants (see §7) |
| `PromptBody` | `<pre>` in monospace with `whitespace-pre-wrap break-words overflow-x-auto` | Preserves the author's line breaks exactly |

---

## 3. Layout and navigation shell

Defined in `src/app/layout.tsx`.

```
┌──────────────────────────────────────────────────────────────┐
│ [P] PromptVault                    Vault  Trash  [New prompt]│  sticky, blurred, z-20
├──────────────────────────────────────────────────────────────┤
│                                                              │
│                    main · max-w-6xl · px-4 py-8              │
│                                                              │
├──────────────────────────────────────────────────────────────┤
│ Every edit is saved as a new version. Nothing is overwritten.│  footer, xs, faint
└──────────────────────────────────────────────────────────────┘
```

- **Header** is `sticky top-0` with `bg-neutral-50/85 backdrop-blur` and a bottom border. The brand mark is a 28 px indigo rounded square with a white "P", marked `aria-hidden` since the wordmark beside it carries the name.
- **Navigation** is three items: *Vault* (`/`), *Trash* (`/?deleted=1`), and the primary *New prompt* action. There is no sidebar — the product has four screens and a nav rail would be furniture.
- **Footer** restates the product guarantee. It is the quietest text on the page and is present on every screen.

---

## 4. Wireframes

Text wireframes describing structure, not pixels. Every element shown is implemented.

### 4.1 Vault — `/`

```
┌────────────────────────────────────────────────────────────────────────┐
│ Your prompt vault                                       [New prompt]   │
│ 12 prompts · 27 versions saved · 3 starred                             │
├────────────────────────────────────────────────────────────────────────┤
│ ┌──────────────────────────────────┐ ┌────────────┐ ┌──────────┐ ┌───┐│
│ │ Search titles, prompt text… [/]  │ │All models ▾│ │Recently ▾│ │★  ││
│ └──────────────────────────────────┘ └────────────┘ └──────────┘ └───┘│
│ [cinematic 4] [coding 3] [video 5] [ugc 2] [research 1]   ← tag chips  │
│ 12 prompts     Clear filters                                           │
├────────────────────────────────────────────────────────────────────────┤
│ ┌────────────────────┐ ┌────────────────────┐ ┌────────────────────┐  │
│ │ Drone shot      ★  │ │ Code reviewer      │ │ Product hero shot  │  │
│ │ [Veo][v3][video]   │ │ [Claude][v1][code] │ │ [Midjourney][v2]   │  │
│ │ Slow aerial push…  │ │ You are a senior…  │ │ Studio lighting,…  │  │
│ │ ─────────────────  │ │ ─────────────────  │ │ ─────────────────  │  │
│ │ Edited 2 days ago  │ │ Edited a month ago │ │ Edited 3 hours ago │  │
│ │ · 3 versions [Copy]│ │ · 1 version  [Copy]│ │ · 2 versions [Copy]│  │
│ └────────────────────┘ └────────────────────┘ └────────────────────┘  │
├────────────────────────────────────────────────────────────────────────┤
│                  ← Previous    1–24 of 37    Next →                    │
└────────────────────────────────────────────────────────────────────────┘
```

Grid: 1 column mobile · `sm:grid-cols-2` · `lg:grid-cols-3`, `gap-3`.

### 4.2 Prompt detail — `/prompts/[id]`

```
┌────────────────────────────────────────────────────────────────────────┐
│ Vault / Drone shot                                        ← breadcrumb │
│                                                                        │
│ Drone shot over coastline                                    (2xl)     │
│ [Veo] [v3] [video] [cinematic]                                         │
│                                                                        │
│ [Copy prompt] [History (3)] [Edit] [★ Starred] [Delete]                │
├──────────────────────────────────────────┬─────────────────────────────┤
│ ┌──────────────────────────────────────┐ │ VERSIONS                    │
│ │ Slow aerial push-in over a rocky     │ │ 3 versions        (link)    │
│ │ coastline at golden hour.            │ │                             │
│ │                                      │ │ LAST EDITED                 │
│ │ Camera: 24mm, shallow depth…         │ │ 2 days ago                  │
│ │                              (mono)  │ │                             │
│ └──────────────────────────────────────┘ │ CREATED                     │
│                                          │ a month ago                 │
│                                          │                             │
│                                          │ NOTE ON V3                  │
│                                          │ tightened the wording       │
│                                          │                             │
│                                          │ COMPARE                     │
│                                          │ What my last edit changed   │
└──────────────────────────────────────────┴─────────────────────────────┘
        grid: lg:grid-cols-[minmax(0,1fr)_16rem]
```

**Edit mode** replaces the body panel in place — it is local state, not a route — so cancelling leaves the reader exactly where they were. The panel gains a heading: *"Editing — saving creates v4"*.

**Trash state** adds an amber banner above the header: *"This prompt is in the trash. Its 3 versions are intact — restore it to edit again."* The action row changes to `[Copy prompt] [History] [Restore from trash] [Delete permanently]`; Edit and Star are removed.

### 4.3 History — `/prompts/[id]/history?from=&to=`

```
┌────────────────────────────────────────────────────────────────────────┐
│ Vault / Drone shot / History                                           │
│ Drone shot over coastline                            [Back to prompt]  │
│ 3 versions · currently on v3                                           │
├──────────────────────────┬─────────────────────────────────────────────┤
│ History                  │ Comparing v2 → v3                           │
│ Pick two versions to     │ +4 −2 lines · 1 field · 1 tag               │
│ compare. Restoring adds  │            [Unified][Side by side] | [Only ]│
│ a new version rather     ├─────────────────────────────────────────────┤
│ than deleting anything.  │ TITLE  Drone shot → Drone shot over coast…  │
│ ┌───┬───┬──────────────┐ │ TAGS   − draft   + cinematic                │
│ │Fr │To │ Version      │ ├─────────────────────────────────────────────┤
│ ├───┼───┼──────────────┤ │  1  1     Slow aerial push-in over a rocky  │
│ │ ○ │ ● │ v3 [Current] │ │  2     −  coastline at sunset.              │
│ │   │   │ [Veo] 2d ago │ │     2  +  coastline at golden hour.         │
│ │   │   │ Drone shot…  │ │  3  3                                       │
│ │   │   │ "tightened"  │ │     4  +  Camera: 24mm, shallow depth.      │
│ ├───┼───┼──────────────┤ │                                             │
│ │ ● │ ○ │ v2           │ │                                             │
│ │   │   │ [Veo] 5d ago │ │                                             │
│ │   │   │ [Restore…]   │ │                                             │
│ ├───┼───┼──────────────┤ │                                             │
│ │ ○ │ ○ │ v1 ↺ from v1 │ │                                             │
│ └───┴───┴──────────────┘ │                                             │
└──────────────────────────┴─────────────────────────────────────────────┘
        grid: lg:grid-cols-[22rem_minmax(0,1fr)]
```

Stacks vertically below `lg`: timeline first, diff below.

### 4.4 New prompt — `/prompts/new`

```
┌──────────────────────────────────────────────────┐   max-w-3xl
│ Vault / New prompt                                │
│ New prompt                                        │
│ This becomes version 1. Every later edit is saved │
│ as a new version, so you can always compare       │
│ drafts or go back to one.                         │
├──────────────────────────────────────────────────┤
│ TITLE                                             │
│ [What does this prompt do?                      ] │
│                                                   │
│ PROMPT TEXT                  1,204 / 50,000 chars │
│ ┌───────────────────────────────────────────────┐ │
│ │ Paste or write the prompt exactly as you send │ │
│ │ it to the model…                     (mono)   │ │
│ │                                    14 rows    │ │
│ └───────────────────────────────────────────────┘ │
│                                                   │
│ MODEL                    │ TAGS                   │
│ [Claude — Anthropic ▾]   │ [video ×][ugc ×][    ] │
│ Saved as `claude`·Anthr. │ Existing: +coding +…   │
│                                                   │
│ [Save prompt]                                     │
└──────────────────────────────────────────────────┘
```

When editing an existing prompt, one extra field appears between Tags and the actions:

```
│ WHAT CHANGED? (OPTIONAL)   Shown next to this version in the history. │
│ [e.g. tightened the wording, added an output format                 ] │
```

---

## 5. Component specifications

### 5.1 PromptCard *(server)*

Article on a `surface`, `flex-col gap-3 p-4`, `hover:shadow-sm`.

| Region | Content |
|---|---|
| Header | Title (links to detail) · amber ★ if favorited, right-aligned |
| Badges | `ModelBadge` · `VersionBadge` · tag chips (non-link on cards) |
| Excerpt | `line-clamp-3`, secondary text. Server-built: whitespace collapsed, truncated at 200 chars with an ellipsis |
| Footer | Top border · relative edit time + version-count link · `CopyButton` |

In the trash view the footer shows *"In trash · deleted 3 days ago"* in red instead of the edit metadata. The Copy button copies the **full body**, which is carried on the list item precisely so a card-level copy is not a copy of the excerpt.

### 5.2 FilterBar *(client)*

| Control | Behaviour |
|---|---|
| Search input | `type="search"`, debounced 250 ms before pushing a URL. Resyncs from props when navigation changes the URL underneath (back button, tag link elsewhere). |
| `/` hint | A `<kbd>` badge inside the field, hidden once there is a query so it never collides with the browser's native clear button. |
| `/` shortcut | Global `keydown`: focuses search unless the event target is an input, textarea, or contenteditable, or a modifier key is held. |
| Model select | "All models" plus models in use, each with a count, labelled from the registry. |
| Sort select | Recently edited (default) · Oldest first · Title A–Z · Most versions. |
| Favorites toggle | `aria-pressed`; amber styling when active. |
| Tag chips | Toggle buttons with `aria-pressed`; indigo fill when active; usage count at 60% opacity. |
| Result line | *"12 prompts"*, plus *"matching all selected tags"* when more than one tag is selected — because ANDing is a behaviour worth naming. |
| Clear filters | Appears only when a filter or non-default sort is active. |

Non-default values only are written to the URL, so a clean vault view has a bare `/` address.

### 5.3 PromptEditor *(client)*

One component for create and edit — the fields are identical; only the endpoint (`POST` vs `PATCH`) and the confirmation wording differ.

| Field | Control | Limit | Feedback |
|---|---|---|---|
| Title | text input | 200 | `required`, per-field errors |
| Prompt text | textarea, 14 rows, monospace, `resize-y`, `spellCheck={false}` | 50,000 | Live counter `1,204 / 50,000 characters` |
| Model | `ModelPicker` | 60 | Shows normalized stored value |
| Tags | `TagInput` | 12 tags × 40 chars | Limit surfaced in the placeholder |
| What changed? | text input, **edit mode only** | 280 | Hint: *"Shown next to this version in the history."* |

**States**

| State | Presentation |
|---|---|
| Idle (create) | Primary button: *"Save prompt"* |
| Idle (edit) | Primary button: *"Save as v4"* · caption: *"Editing never overwrites v3."* |
| Saving | Button disabled, label *"Saving…"* |
| Saved (create) | Navigates to the new prompt's detail screen |
| Saved (edit, changed) | Emerald `role="status"`: *"Saved as v4. v3 is kept in history."* Note field clears; `router.refresh()` updates the sidebar and timeline |
| Saved (edit, unchanged) | Emerald `role="status"`: *"No changes to save — this matches the current version."* |
| Field error | Red text beneath the field, from the API's `fields` map; typed input is preserved |
| Request error | Red `role="alert"` panel above the actions |
| Network error | *"Could not reach the server. Check your connection and try again."* |

### 5.4 TagInput *(client)*

Chip field styled as a single input surface.

- **Enter** or **comma** commits the draft. Pasting `"a, b, c"` commits `a` and `b` and leaves `c` in the draft.
- **Backspace** on an empty draft removes the last chip.
- **Blur** commits the draft, so a typed-but-uncommitted tag is not lost on submit.
- Deduplicates on the slug, matching exactly what the server will do.
- Suggestions row (*"Existing: + coding + video …"*, first 12) lists vocabulary not already applied.
- At 12 tags the input disables and the placeholder becomes *"Tag limit reached (12)"*.
- Each chip's remove button carries `aria-label="Remove tag {name}"`.

### 5.5 ModelPicker *(client)*

Select over the 12-model registry — each option reads `Label — Vendor (kind)` — plus a final **"Other…"** option that reveals an autofocused text field. A value not in the registry (loaded from an existing prompt) opens in custom mode automatically.

A caption always shows what will be stored: *"Saved as `veo` · Google"*, or for a custom value *"Saved as `flux-pro` — shown with neutral styling since it is not a known model."* Nothing about an unknown model is treated as an error.

### 5.6 VersionTimeline *(client)*

Ordered list, newest first, inside a `surface` with a header explaining the two selector columns and stating that restoring adds rather than deletes.

Each row: two radio inputs (`diff-from`, `diff-to`) in fixed 3 rem columns, then a content column with:

- monospace `v{n}`
- indigo **Current** pill on the head version
- violet `↺ from v{n}` badge when the version came from a restore, with `title="Copied from version {n}"`
- `ModelBadge`
- relative time, `title` = absolute time
- truncated title
- the change note in italic quotes, when present
- a `ConfirmButton` — *"Restore this version"* — on every non-current version, hidden entirely when the prompt is in the trash

Selected rows (either column) get an indigo tint. Selecting a radio **navigates** to `?from=&to=` rather than fetching, so the diff is server-rendered and the comparison is a shareable URL.

Post-restore feedback appears as an emerald `role="status"` bar inside the panel: *"Restored v1 as the new v4. Every earlier version is still here."* — or, for a no-op, *"v1 already matches the current version — nothing to restore."*

### 5.7 DiffView *(client)*

Purely presentational. Every decision about what changed was made in `src/lib/diff.ts`.

**Header** — *"Comparing v2 → v3"* with a summary line (`+4 −2 lines · 1 field · 1 tag`, or *"No changes"*), and three toggles: **Unified** / **Side by side** (mutually exclusive) and **Only changes**.

**Field and tag strip** — rendered only when a non-body field changed. Title as struck-through red → emerald. Model as `ModelBadge → ModelBadge`. Tags as `− removed` and `+ added` chips.

**Body table**

| Mode | Columns |
|---|---|
| Unified | from-line · to-line · `+`/`−`/blank marker · text |
| Side by side | from-line · from-text · to-line · to-text, `table-fixed`, 50/50 |

Word-level `segments` render as `bg-emerald-200` / `bg-red-200` spans inside the line. Rows are tinted `emerald-50` / `red-50` (dark: `…-950/40`).

**Three distinct empty results, each with its own copy:**

| Condition | Message |
|---|---|
| Only one version exists | *"There is only one version so far. Edit the prompt and this page will show you exactly what changed."* (rendered by the page, not `DiffView`) |
| Versions are identical | *"These two versions are identical."* |
| Only metadata changed | *"The prompt text is unchanged between these versions."* |

### 5.8 ConfirmButton *(client)*

Two-step. Unarmed it is a normal button (`btnSecondary` or danger styling). Armed it becomes an inline `role="group"` panel labelled with the question, containing the question text, a filled confirm button, and a cancel button. While the action runs the confirm label becomes *"Working…"* and is disabled.

| Usage | Question | Confirm label |
|---|---|---|
| Soft delete | *"Move this prompt to the trash?"* | Move to trash |
| Permanent delete | *"Permanently delete this prompt and all 4 versions?"* | Delete forever |
| Restore version | *"Restore v1? This adds it as a new version — nothing is deleted."* | Restore |

### 5.9 CopyButton *(client)*

Secondary button, `aria-live="polite"`. Writes to `navigator.clipboard`, shows **Copied** for 1.8 s, then reverts. On rejection — denied permission, or a non-secure origin — shows **Copy failed** rather than silently doing nothing.

### 5.10 PromptWorkbench *(client)*

The detail-screen shell. Holds the read/edit toggle, the action row, the error region, the body panel, and the metadata sidebar. Every mutation is a `fetch` followed by `router.refresh()` or `router.push("/")`; failures set a red `role="alert"` region rather than throwing.

The sidebar suppresses the note row when the current version came from a restore, because a restore's note is always *"Restored from v{n}"* and the Origin row below already states that as a link. Saying it twice is noise.

---

## 6. User interactions

### 6.1 Interaction inventory

| Interaction | Trigger | Response |
|---|---|---|
| Search | Typing | 250 ms debounce → URL push → server re-render |
| Focus search | `/` outside a text field | Search input focused |
| Filter by tag | Click chip | Toggles chip in the URL; multiple tags AND together |
| Filter by model / sort | Select change | Immediate URL push |
| Toggle favorites | Click | Immediate URL push |
| Clear filters | Click | Resets q, tags, model, favorites, sort — keeps the trash flag |
| Paginate | Click Previous/Next | URL push preserving all other params |
| Open prompt | Click card title | Navigate to detail |
| Copy | Click Copy | Clipboard write + 1.8 s confirmation |
| Star | Click ★/☆ | `POST /favorite` → `router.refresh()` |
| Edit | Click Edit | Body panel swaps to the editor in place |
| Cancel edit | Click Cancel | Returns to read view; scroll position preserved |
| Save edit | Submit | `PATCH` → status message → `router.refresh()` |
| Compare versions | Click a From/To radio | Navigate to `?from=&to=` |
| Switch diff mode | Click Unified / Side by side | Local state, instant |
| Filter diff rows | Click Only changes | Local state, instant |
| Restore version | Click → confirm | `POST …/restore` → notice → `router.refresh()` |
| Delete | Click → confirm | `DELETE` → navigate to `/` |
| Restore from trash | Click | `POST /restore` → `router.refresh()` |
| Delete permanently | Click → confirm | `DELETE /permanent` → navigate to `/` |

### 6.2 Feedback taxonomy

| Kind | Presentation | ARIA |
|---|---|---|
| Success | Emerald bordered panel | `role="status"` |
| Error | Red bordered panel | `role="alert"` |
| Warning (in trash) | Amber bordered banner | — (persistent context, not an event) |
| Transient (copy) | Button label change | `aria-live="polite"` |
| Pending | Disabled control + verb-ing label (*Saving…*, *Working…*) | disabled state |

### 6.3 Motion

Deliberately minimal: `transition-colors` on interactive elements and `hover:shadow-sm` on cards. No entrance animations, no layout transitions, no spinners — pending states are communicated by label text. Nothing in the interface moves without a user action.

---

## 7. Content and empty states

### 7.1 Voice

Plain, specific, second person. Name the version numbers. State consequences before they happen and outcomes after. Never use "oops", never apologize, never use exclamation marks.

| Instead of | Write |
|---|---|
| "Saved!" | "Saved as v4. v3 is kept in history." |
| "Nothing changed" | "No changes to save — this matches the current version." |
| "Are you sure?" | "Permanently delete this prompt and all 4 versions?" |
| "Error" | "This prompt was edited somewhere else. Reload to see the latest version, then re-apply your changes." |

### 7.2 Empty states

| Context | Title | Body |
|---|---|---|
| Vault, no prompts | *Your vault is empty* | *Save your first prompt and every later edit will be kept as a new version, so you can always compare drafts or go back to one.* |
| Vault, filters match nothing | *No prompts match those filters* | *Try a different search, or clear the filters to see everything.* |
| Trash empty | *Nothing in the trash* | *Deleted prompts appear here until you remove them permanently.* |
| Prompt not found (404) | *That prompt does not exist* | *It may have been permanently deleted, or the link may be wrong.* + "Back to the vault" |
| Single version | — | *There is only one version so far. Edit the prompt and this page will show you exactly what changed.* |

Each empty state explains the product's behaviour rather than merely reporting absence.

---

## 8. Accessibility guidelines

**Target: WCAG 2.1 AA.**

### 8.1 Implemented

| Requirement | Implementation |
|---|---|
| Visible focus | Global `:focus-visible { outline: 2px solid var(--color-indigo-500); outline-offset: 2px }` — applies to every interactive element, including custom chips and toggles |
| Colour independence | Diff additions and removals carry `+` / `−` glyphs in a dedicated column; the side-by-side mode separates them positionally; model badges always show a text label |
| Toggle state | `aria-pressed` on the favorites toggle, tag chips, diff mode toggles, and the star button |
| Labelled controls | `aria-label` on the search input, model and sort selects, both radio columns (`"Compare from version 3"`), the tag draft input, and each tag's remove button |
| Live regions | `role="status"` for save/restore confirmations, `role="alert"` for errors, `aria-live="polite"` on the copy button |
| Semantic structure | One `<h1>` per screen; `<article>` for cards; `<ol>`/`<li>` for the timeline; `<nav aria-label="Pagination">`; `<table>` for diffs |
| Native controls | Real `<input type="radio">`, `<select>`, `<button>` — no div-based widgets, so keyboard and screen-reader behaviour is inherited rather than reimplemented |
| Confirmation dialogs | Inline `role="group"` with `aria-label` set to the question, keeping focus in the flow rather than trapping it in a modal |
| Both themes | `color-scheme: light dark` so scrollbars and native controls follow the theme |
| Text scaling | Relative units throughout; layouts reflow without clipping at 200% zoom |
| Timestamps | Relative time is rendered server-side (accurate as of the request rather than ticking), with the absolute time in `title` — this also avoids a hydration mismatch between server and client clocks |

### 8.2 Contrast

All body and interactive text meets 4.5:1; large text and non-text UI meet 3:1. Deliberate choices worth noting:

- `neutral-400` faint text is used **only** for decorative or duplicated information (the `/` kbd hint, disabled pagination arrows, the diff line-number gutter), never for information available nowhere else.
- Model badge colours use `-100` backgrounds with `-900` text in light and `-950`/`-200` in dark, both clearing 4.5:1.
- Diff row tints (`emerald-50`, `red-50`) sit behind normal-contrast text and do not carry meaning alone.

### 8.3 Keyboard paths

Every flow is completable without a pointer:

- **Create:** `Tab` to New prompt → `Enter` → fill fields (`Enter`/comma commits tags) → `Enter` to submit.
- **Find and copy:** `/` → type → `Tab` to a card → `Enter` to open, or `Tab` to Copy → `Enter`.
- **Compare and restore:** `Tab` into the timeline → arrow keys move within each radio group → `Tab` to "Restore this version" → `Enter` → `Enter` on the confirm.
- **Delete:** `Tab` to Delete → `Enter` (arms) → `Tab` to the confirm → `Enter`.

### 8.4 Known gaps

| Gap | Impact | Planned |
|---|---|---|
| No skip-to-content link | Header is only 4 tab stops, so cost is low | Phase 6 |
| No automated a11y test coverage | Regressions caught only by manual review | Phase 6 — axe-core in CI |
| Diff tables have no caption or scope attributes | Screen readers announce structure without a summary | Phase 6 |
| Radio-group navigation across a long timeline can be tedious | Many versions means many arrow presses | Post-v1 — consider a version dropdown at high version counts |

---

## 9. Responsive behaviour

Breakpoints are Tailwind defaults: `sm` 640 · `lg` 1024. Mobile-first — the base styles are the mobile layout.

| Region | < 640 px | 640–1023 px | ≥ 1024 px |
|---|---|---|---|
| Vault grid | 1 column | 2 columns | 3 columns |
| Filter bar | Controls wrap; search takes the full first row (`min-w-56 flex-1`) | Wraps to two rows | Single row |
| Detail | Body then sidebar, stacked | Stacked | `[minmax(0,1fr) 16rem]` |
| History | Timeline then diff, stacked | Stacked | `[22rem minmax(0,1fr)]` |
| Editor field pair | Model and tags stacked | `sm:grid-cols-2` | `sm:grid-cols-2` |
| Diff table | Horizontally scrollable inside its own container | same | same |

**No horizontal page overflow at any width.** Wide content is contained: diff tables scroll inside `overflow-x-auto`, prompt bodies use `whitespace-pre-wrap break-words`, long titles use `truncate` in breadcrumbs and timeline rows, and grid columns use `minmax(0,1fr)` so children cannot force the track wider.

---

## 10. Design decisions worth preserving

| Decision | Reasoning |
|---|---|
| Edit is in-place state, not a route | Cancelling returns the reader exactly where they were, with no navigation cost or scroll jump. |
| Diff selection navigates rather than fetches | The comparison becomes a shareable URL and is server-rendered — no client diff computation, no loading state. |
| Inline confirmation instead of `window.confirm` | The consequence can be written in the product's own words, which is the part that actually prevents mistakes. |
| Restore is offered on every non-current version, but never in the trash | Restoring into a deleted prompt would be a confusing no-op. |
| Card copies the full body, not the excerpt | A copy button that copies truncated text is worse than no copy button. |
| Save button names the version it will create | The product's guarantee is stated at the exact moment the user might doubt it. |
| Tag chips on the detail screen are links; on cards they are not | On the detail screen, a tag is a navigation affordance; on a card, the whole card is already the target and competing links hurt scanability. |
| No spinner anywhere | Every pending state has a specific label (*Saving…*, *Working…*) that says what is happening. |
| Faint text is reserved for duplicated information | Anything a user must be able to read meets full contrast. |
