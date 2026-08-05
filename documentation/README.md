# PromptVault — Documentation

The single source of truth for PromptVault. Each document owns one area; when they disagree with each other, the document that owns the area wins. When any of them disagree with the code, the code is a bug or the document is stale — fix one of them in the same change.

| Document | Owns | Read it when |
|---|---|---|
| [01 — PRD](01-PRD.md) | Vision, goals, personas, features, user stories, success metrics | Deciding *what* to build or whether something is in scope |
| [02 — TRD](02-TRD.md) | Architecture, stack, layer boundaries, API surface, technical decisions, constraints, testing | Deciding *how* to build it, or asking why something is the way it is |
| [03 — UI/UX Design](03-UI-UX-Design.md) | Design principles, design system, wireframes, components, interactions, accessibility, responsive rules | Building or changing anything a user sees |
| [04 — Application Flow](04-Application-Flow.md) | Screens, navigation, URL contract, user journeys, workflows, state transitions, edge cases | Tracing what happens between a click and a database row |
| [05 — Backend Schema](05-Backend-Schema.md) | Data model, relationships, invariants, API contracts, validation, auth, migrations | Touching the database or an endpoint |
| [06 — Implementation Plan](06-Implementation-Plan.md) | Phases, milestones, tasks, dependencies, priorities, estimates, risks, definition of done | Planning work or checking whether something is finished |

---

## The one thing to know

**A `Prompt` row holds no editable content.** Title, body, model, and tags live on `PromptVersion`, which is written once and never updated. Editing appends. Restoring appends. This makes "never overwrite an edit" a structural property rather than a rule the code has to remember.

Any change that introduces an update path to a version row breaks the product. See [Backend Schema §4](05-Backend-Schema.md#4-data-model-invariants) for the full invariant list and [Implementation Plan §6](06-Implementation-Plan.md#6-definition-of-done) for what a versioning change must satisfy before it lands.

---

## Current blocking issue

`prisma/schema.prisma` declares `provider = "postgresql"`, but the only committed migration is SQLite DDL, and `.env.example` / the root `README.md` still describe `file:./dev.db`. A fresh clone cannot reproduce the database against PostgreSQL.

Resolution is [Implementation Plan — Phase 0](06-Implementation-Plan.md#phase-0--environment-correction-blocking), estimated at one day, and must complete before any deployment.
