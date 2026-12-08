# Insignia IELTS — MVP 1 Specification

> **This file is the contract.** It says what to build, how it must behave, and what it must never do.
> For *where the project currently stands*, read [`PROJECT-MEMORY.md`](PROJECT-MEMORY.md) — that is where progress is tracked.
>
> **Status:** Specification complete · Build not started · Active milestone: **M0**
> **Last updated:** 2026-09-14

---

## Table of contents

1. [How to use this file](#1-how-to-use-this-file)
2. [Source documents](#2-source-documents)
3. [Decision log](#3-decision-log)
4. [Stack](#4-stack)
5. [Architecture](#5-architecture)
6. [Database — ERD and table design](#6-database--erd-and-table-design)
7. [Server authority](#7-server-authority-d6)
8. [Security — threat model and controls](#8-security--threat-model-and-controls-d7)
9. [Accounts, invites and login](#9-accounts-invites-and-login-d9)
10. [Question types](#10-question-types-d12)
11. [Test upload JSON, importer and MCP](#11-test-upload-json-importer-and-mcp-d11)
12. [Audio caching](#12-audio-caching-d8--d10)
13. [Row-Level Security](#13-row-level-security)
14. [R2 layout and signing rules](#14-r2-layout-and-signing-rules)
15. [Repo structure and design system](#15-repo-structure-and-design-system)
16. [Documentation and code organisation](#16-documentation-and-code-organisation-d13)
17. [Screen inventory](#17-screen-inventory)
18. [Milestones and tasks](#18-milestones-and-tasks)
19. [Verification](#19-verification)
20. [Risks](#20-risks)

---

## 1. How to use this file

**The product.** An IELTS Listening + Reading practice-test platform for a coaching institute in India. Students take timed mock tests, class tests and question-type practice in a computer lab or at home; teachers assign tests and release results; admins manage accounts, batches and plan validity.

**The one design rule that overrides everything** (from `DESIGN-PROMPT.md`): *a 10-year-old must be able to use the student side without being told how.* One obvious action per screen, words over icons, plain language, nothing below 16px, no nesting deeper than two taps from home. Teacher and admin sides may be dense — they are power users — but use the same visual language.

### For agents picking this up cold

1. Read this file for the contract.
2. Read [`PROJECT-MEMORY.md`](PROJECT-MEMORY.md) for where we actually are.
3. Pick the next `todo` task from the status board in that file.
4. Build it. Update the memory file **in the same commit**.

### Conventions

| Thing | Rule |
|---|---|
| Task ID | `M<milestone>-<nn>`, e.g. `M2-07`. Defined in [§18](#18-milestones-and-tasks), ticked in `PROJECT-MEMORY.md`. |
| This file | Stable. Edit it only when the *contract* changes, and record why in the memory file's decision log. |
| Progress | Never tracked here. Only in `PROJECT-MEMORY.md`. |
| New decisions | Log in `PROJECT-MEMORY.md` §4; promote to `docs/adr/` if architectural. |
| Commits | Conventional commits. Reference the task ID: `feat(player): server-authoritative timer (M2-08)`. |

### Definition of done

A task is done when **all** of these hold:

- [ ] It works, and you have run it — not just typechecked it.
- [ ] Typecheck, lint and tests pass.
- [ ] Any rule from [§7](#7-server-authority-d6) it touches has a test.
- [ ] Any threat from [§8](#8-security--threat-model-and-controls-d7) it touches is addressed, not deferred.
- [ ] Exported functions have TSDoc; new modules have a `README.md`.
- [ ] `PROJECT-MEMORY.md` is updated in the same commit.

---

## 2. Source documents

| Document | Authoritative for | Status |
|---|---|---|
| [`Design files/DESIGN-PROMPT.md`](Design%20files/DESIGN-PROMPT.md) | Design system, all 30 screens, UX rules | **Current** |
| [`Design files/TECH-STACK.md`](Design%20files/TECH-STACK.md) | Stack, India-specific constraints, costing | Current **except §3 (auth)** — superseded by [D9](#3-decision-log) |
| [`Design files/PLAN-V2.md`](Design%20files/PLAN-V2.md) | Requirements by role, build phases | Current **except §4 (`questions` table)** — see [D4](#3-decision-log) |
| [`Design files/PLAN.md`](Design%20files/PLAN.md) | Costing, IELTS marking rules | Superseded by PLAN-V2 except §4 and §7 |
| [`Design files/Prioritizing project scope/`](Design%20files/Prioritizing%20project%20scope/) | 12 rendered student screens + design system | **Current** — the visual reference |
| [ielts.org format pages](https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-listening) | Official question types and test structure | Fetched 2026-09-14 → [§10](#10-question-types-d12) |

**Where this file and a source doc disagree, this file wins.**

---

## 3. Decision log

| # | Decision | Rationale |
|---|---|---|
| **D1** | **Next.js 16 App Router + React 19 + TypeScript**, deployed via `@opennextjs/cloudflare` to Workers | `TECH-STACK.md` §4. The repo's existing `vinext` scaffold is boilerplate only; re-scaffold. Avoid `@vercel/*` packages so hosting stays a swap, not a rewrite. |
| **D2** | Scope = **full product**: student + teacher + admin | PLAN-V2 phases 0–3 plus analytics. |
| **D3** | **Build admin UI**, not Supabase Studio | Non-technical staff must run a batch without a developer. Students/Invites, Test library and Answer-key editor ship first. |
| **D4** | **Postgres** for people and results; **R2** for content | Supabase: users, auth, sessions, roles, plans, batches, assignments, attempts, answers, stats. R2: test content, answer keys, transcripts, audio, images. See the consequence note below. |
| **D5** | Difficulty is **`easy` / `medium` / `hard`** | Word plus three-bar indicator, never colour alone. Display labels are **Easy / Medium / Hard** (settled 2026-09-15, `PROJECT-MEMORY.md` §7 Q1). |
| **D6** | **The client holds no authority over anything affecting a score** | Timer, progress, attempt state, correctness and statistics are computed and stored server-side. [§7](#7-server-authority-d6). |
| **D7** | Security is designed in from M0 | Not a hardening milestone. [§8](#8-security--threat-model-and-controls-d7). A security review gates every milestone. |
| **D8** | **One audio file per Listening test** | Not one per section. Sections are timestamp markers into it. Downloads fully before the timer starts, plays straight through; section navigation never seeks or re-requests. |
| **D9** | **Invite-only. No public signup route exists.** | Admin invites by email; student uses their own Gmail/any address, sets a **password**, then a **PIN for fast login on that device**. [§9](#9-accounts-invites-and-login-d9). Supersedes `TECH-STACK.md` §3's phone+PIN synthetic-email design. |
| **D10** | Audio cache is **bound to the student who cached it** | A different student logging in on the same machine purges the local copy. The R2 object is never touched. [§12](#12-audio-caching-d8--d10). |
| **D11** | An **MCP server for authoring tests** | Drives the same server-side importer as the admin UI. Addresses the real bottleneck: 40-question answer keys per test. [§11](#11-test-upload-json-importer-and-mcp-d11). |
| **D12** | **All official IELTS question types**, gated per skill/variant | Sourced from ielts.org. [§10](#10-question-types-d12). |
| **D13** | A prescribed `docs/` tree, ADRs, TSDoc, per-module READMEs, component gallery | Enforced by the definition of done. [§16](#16-documentation-and-code-organisation-d13). |

### D4 consequence — the one deviation from `PLAN-V2.md` §4

PLAN-V2 puts a `questions` table in Postgres. D4 puts test content in R2, so **there is no `questions` table**. Instead, `answer_marks` rows carry `q_number`, `section_no` and `question_type` **denormalised at scoring time** (they lived on `answers` until 2026-09-15 — see §6 Assessment).

This is deliberate, and it preserves the thing `TECH-STACK.md` §11 warns you'd lose:

- *"Which question does this batch miss most?"* → `GROUP BY test_id, q_number` on `answer_marks` ⨝ `attempts`.
- *"True/False/Not Given — 41%"* (screen 11) → `GROUP BY question_type` on `answer_marks`.
- Content edits don't corrupt history, because each attempt records the `content_version` it was scored against.

### On "foolproof, no cyber threat can occur"

Stated plainly rather than implied: **no system is foolproof, and a test delivered in a browser cannot be made cheat-proof against a determined student.** They can photograph the screen, use a second device, or have someone else sit the test.

What this specification *does* guarantee is a specific, testable set of properties:

- The answer key never reaches a browser.
- One student can never read another student's data.
- The clock cannot be edited.
- Progress and scores cannot be forged.

Everything outside that boundary is **detected and flagged, not prevented**. Those residual risks are listed in [§20](#20-risks) so nobody mistakes a flag for a block.

---

## 4. Stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | Next.js 16 App Router · React 19 · TypeScript | D1 |
| Hosting | Cloudflare Workers via `@opennextjs/cloudflare` | ~₹450/mo. No `@vercel/*` packages, no Node-runtime middleware. |
| Styling | Tailwind CSS v4 + shadcn/ui | **v4 uses CSS-first `@theme`**, not the v3 `tailwind.config.js` block printed in `00 Design System.dc.html`. Token *values* carry over; the mechanism does not. |
| Database | Supabase Postgres — **`ap-south-1` (Mumbai)** | ⚠️ Region is chosen at project creation and **cannot be changed**. |
| Auth | Supabase Auth, email + password, invite-only | D9 |
| Authorization | Postgres Row-Level Security + `lib/rbac.ts` | Two independent gates. [§13](#13-row-level-security) |
| Content, audio, keys | Cloudflare R2 | Zero egress. [§14](#14-r2-layout-and-signing-rules) |
| Live monitor | Staff screen polls one aggregated query every 10 s — **no Supabase Realtime in MVP** | Free-plan budget — [below](#free-plans-200-students-at-once) (M7) |
| Email | **Resend** | Critical path — invite-only means no email, no enrolment. |
| Errors | Sentry, PII scrubbed | |
| CI | GitHub Actions | [§16](#16-documentation-and-code-organisation-d13) |

### Supporting libraries

```
Data (server)     @supabase/ssr + supabase-js · types from `supabase gen types` · no ORM
                  Multi-statement writes (submit) and heavy analytics → Postgres functions
                  called via .rpc(), SECURITY INVOKER by default so RLS still applies
Data (client)     TanStack Query
Tables            TanStack Table
Forms             react-hook-form + zod
Charts            Recharts
Dates             date-fns + date-fns-tz  (store UTC, render Asia/Kolkata, always)
CSV               papaparse
Sanitisation      rehype-sanitize          (teacher-authored passage HTML — see §8)
Rate limiting     Cloudflare Durable Object counter
Bot protection    Cloudflare Turnstile      (login + accept-invite)
MCP               @modelcontextprotocol/sdk (D11)
Audio             native <audio> + custom controls — no library
Testing           Node `node:test` (unit) · Playwright (E2E)
```

### Budget

The player bundle must stay **under ~200 KB gzipped**. Students practise at home on four-year-old mid-range Android phones. Test on one, not on your laptop.

### Free plans, 200 students at once

**Target:** 200 students in one timed test at the same moment, on **Supabase Free** (decided 2026-09-15, `PROJECT-MEMORY.md` §4). Every rule below exists to fit that.

| Limit | What it means here | Design rule |
|---|---|---|
| **Supabase compute (Nano):** shared CPU, 0.5 GB RAM, 60 direct / 200 pooled connections | ~5–10 small writes a second at peak — comfortable | Students never hold a database connection. Data goes Worker → `supabase-js` over HTTPS → PostgREST's own small pool. |
| **Supabase Auth, per IP:** password sign-in and token refresh share `/auth/v1/token` — bursts of ~30, then ~1 every 2 s; the sign-in limit is configurable | A lab behind one IP logging in together would get "too many requests" | Raise the sign-in limit (our lockout, Durable Object limiter and Turnstile are the real brute-force guard — §8). IP forwarding (`Sb-Forwarded-For`, secret key) so limits apply per real client. JWT lifetime longer than the longest test, so nothing refreshes mid-test. Verify sessions locally with `getClaims()`, never an Auth round-trip per request. Tests open 10–15 min early. |
| **Supabase Realtime:** 200 connections, 100 messages/s | — | **Not used in MVP.** The live monitor polls. |
| **Supabase database: 500 MB** | ~40 `answers` rows per attempt ≈ 250–300 MB a year at 200 students × 3 tests a week | Lean `answers` rows. Before 400 MB, archive old per-question detail to R2 and keep per-type summaries. |
| **Supabase egress: 5 GB/month** | Only small JSON rows leave Supabase | Audio, content and images come from R2, which has no egress fee (D4). |
| **No backups on Free** | A disk failure loses results | Nightly `supabase db dump` → private R2 bucket, from GitHub Actions (M9-06). |
| **Paused after ~7 quiet days** | Over a holiday, logins fail until someone presses Resume (data is kept 90 days) | Daily use prevents it. For long breaks, a tiny daily scheduled request — or Resume. In `docs/runbook.md`. |
| **Cloudflare Workers Free** — the account's plan (Q11): 100,000 app requests/day, **resetting 05:30 IST**; 10 ms CPU per request (small tolerance for rare overruns); 64 MiB uncompressed bundle (4.5 MiB today). **Static files don't count.** Durable Objects: 100,000 requests and 100,000 rows written per day. | A fixed 10-second autosave is ~75,000 requests for one 200-student hour. Over the cap, **every page** shows Cloudflare error 1027 until 05:30 IST. | Budget ≈ **120 Worker requests per student per test** → roughly 600–700 student-tests a day with room for everything else. Save on change + a 60 s heartbeat (§7). Images, scripts and styles are served as static assets, never through the Worker — don't widen `run_worker_first`. The Durable Object counter guards only login, PIN, invite and MCP — never autosave. Keep server rendering light on hot paths and measure CPU per route. Workers Paid ($5/month) is the escape hatch if the load test demands it. |

**Proof, not hope:** the load test (M9-05) runs **200** concurrent attempts against a second, throwaway free Supabase project — first as soon as autosave exists (M2-07), again before go-live.

---

## 5. Architecture

```mermaid
graph TB
    subgraph Users["Users — all in India"]
        ST["Student<br/>lab PC / home phone"]
        TC["Teacher / Invigilator"]
        AD["Admin"]
        MC["Authoring agent<br/>via MCP"]
    end

    subgraph Edge["Cloudflare — Indian POPs"]
        CDN["CDN + Turnstile + WAF"]
        W["Next.js 16 on Workers (OpenNext)<br/>Server Components · Route Handlers · Server Actions"]
        DO["Durable Object<br/>rate limiter"]
        R2[("R2 — private<br/>content.json · key.json<br/>transcript.json · assets<br/>test.mp3")]
    end

    subgraph SB["Supabase — Mumbai ap-south-1"]
        AUTH["Auth<br/>email + password"]
        PG[("Postgres<br/>+ Row-Level Security")]
    end

    subgraph Ext["External"]
        RS["Resend<br/>invite email"]
        SEN["Sentry"]
    end

    ST --> CDN
    TC --> CDN
    AD --> CDN
    MC --> W
    CDN --> W
    W --> DO
    W -->|"reads content.json + key.json<br/>via binding — never signed"| R2
    ST -.->|"ONE signed URL: test.mp3 only"| R2
    W <--> AUTH
    W <-->|"RLS-scoped queries"| PG
    W --> RS
    W --> SEN

    style W fill:#EFF4FF,stroke:#1D4ED8,stroke-width:2px
    style PG fill:#ECFDF3,stroke:#15803D,stroke-width:2px
    style R2 fill:#FFFBEB,stroke:#B45309,stroke-width:2px
```

### The one thing to understand about this diagram

**`content.json` is fetched by the Worker and rendered through React Server Components. The browser never receives a signed URL to test content.** This is a deliberate change from `TECH-STACK.md` §5, which had the browser reading published test JSON directly from R2.

Only **`test.mp3`** is signed directly to the client, because streaming 9 MB through the Worker would forfeit R2's zero-egress benefit — the single decision that keeps the bill near zero.

Everything else is a server round-trip. See [§7](#7-server-authority-d6).

### Three non-negotiables

1. **The server owns the timer.** The browser displays it; Postgres decides when time is up.
2. **Scoring never runs in the browser.** If `lib/scoring.ts` ships to the client, the answer key ships with it.
3. **Audio downloads completely before the timer starts.** This is the difference between a smooth lab session and thirty raised hands.

---

## 6. Database — ERD and table design

```mermaid
erDiagram
    branches ||--o{ users : "scopes"
    branches ||--o{ batches : "scopes"
    roles ||--o{ users : "assigns"
    roles ||--o{ invitations : "grants"
    users ||--o{ invitations : "invited_by"
    users ||--o{ user_devices : "owns"
    users ||--o{ user_sessions : "holds"
    users ||--o{ student_plans : "has"
    student_plans ||--o{ plan_history : "audits"
    batches ||--o{ batch_students : "enrols"
    batches ||--o{ batch_teachers : "staffed_by"
    users ||--o{ batch_students : "member_of"
    users ||--o{ batch_teachers : "teaches"
    tests ||--o{ assignments : "assigned_as"
    band_scales ||--o{ band_scale_rows : "contains"
    band_scales ||--o{ assignments : "scored_with"
    assignments ||--o{ assignment_targets : "targets"
    assignments ||--o{ assignment_unlocks : "overrides"
    assignments ||--o{ attempts : "produces"
    tests ||--o{ attempts : "taken_as"
    users ||--o{ attempts : "sits"
    attempts ||--o{ answers : "records"
    attempts ||--o{ attempt_events : "logs"
    users ||--o{ audit_log : "acts"
```

> `rate_limits` is standalone (no FKs) and omitted from the diagram.

### Identity

**`branches`** — `id` · `name` · `address` · `created_at`

**`roles`** — `id` · `key` (`super_admin`|`admin`|`teacher`|`invigilator`|`student`) · `name` · `permissions jsonb` · `created_at`
**`super_admin` is shown as "Owner"** (decided 2026-09-15): the Owner is the only role that can add or remove admins and change roles; Admins run the day-to-day. `permissions` maps permission → scope (`own`|`batch`|`branch`|`all`), missing = not allowed, validated by a `CHECK`; the vocabulary is `lib/permissions.ts`. The agreed matrix is in `PROJECT-MEMORY.md` §4.
Stored as data, not hardcoded strings, so a new role does not need a deploy (`PLAN-V2.md` §3).

**`users`** — `id uuid PK` (= `auth.users.id`) · **`email unique`** *(the identifier — D9)* · `name` · `phone` *(optional contact only)* · `country_code` · `role_id` · `branch_id` · `status` (`active`|`inactive`|`suspended`) · `dob` · `guardian_consent bool` · `guardian_name` · `guardian_phone` · `created_by` · `created_at` · `updated_at`

- **No `pin_hash` here** — the PIN lives on `user_devices`, because a PIN is device-bound (D9).
- **No password hash here** — Supabase Auth owns it.
- `dob` + `guardian_*` exist for **DPDP Act 2023**: anyone under 18 requires verifiable guardian consent, and IELTS candidates are routinely 16–17.

**`invitations`** *(new — D9)* — `id` · `email` · **`name`** · **`phone`** · **`country_code`** · `role_id` · `branch_id` · `batch_id` *(intended)* · `plan_template jsonb` · **`token_hash`** *(never the raw token)* · `expires_at` · `invited_by` · `accepted_at` · `status` (`pending`|`accepted`|`revoked`|`expired`) · `created_at`

> **Corrected 2026-09-17 (M1-02):** `name`, `phone` and `country_code` added. The built invite screen (M5-04) collects them, `users.name` is `NOT NULL`, and nobody but the inviting admin can supply it. See `PROJECT-MEMORY.md` §4.

**`user_devices`** *(new — D9)* — `id` · `user_id` · **`device_secret_hash`** · **`pin_hash`** · `label` · `user_agent` · `failed_pin_attempts int` · `locked_until` · `last_used_at` · `revoked_at` · `created_at`
A PIN is **only** valid alongside a matching device secret. See [§9](#9-accounts-invites-and-login-d9).

**`user_sessions`** — `id` · `user_id` · `device_id` · `issued_at` · `last_seen_at` · `revoked_at` · `ip` · `user_agent`
Enforces **one active session per student** — kills PIN/password sharing and doubles as anti-cheat (`PLAN-V2.md` §1.4). A new login revokes the old session.

### Plans

**`student_plans`** — `id` · `student_id` · `plan_name` · `starts_on` · `expires_on` · `test_quota int NULL` · `tests_used int DEFAULT 0` · `status` (`active`|`expired`|`suspended`) · `created_by` · `created_at`
`test_quota` is nullable so the time-vs-quota question (`PLAN-V2.md` §7.3) stays cheap to resolve later.
**At most one `active` plan per student** (partial unique index). Every column here is readable by the student the plan belongs to — they are the facts the student paid for.

**`student_plan_notes`** — `plan_id` (PK) · `body` · `updated_by` · `created_at` · `updated_at`
The internal staff note, **split out of `student_plans` so RLS keeps it away from the student** (`PROJECT-MEMORY.md` §7 Q12, answered 2026-09-16). Same audience as `plan_history`: admins in the student's branch, and Owner — not teachers, never the student. A note about fees or family circumstances must not be one careless sentence away from the student's Profile screen.

**`plan_history`** — `id` · `plan_id` · `action` (`create`|`extend`|`suspend`|`resume`) · `old_expiry` · `new_expiry` · `reason` · `actor_id` · `at`
The audit trail required by `PLAN-V2.md` §1.2 A4. **Append-only**: a trigger refuses every `UPDATE`; rows go only when their plan is deleted (DPDP erasure).

### Cohorts

**`batches`** — `id` · `name` · `branch_id` · `starts_on` · `ends_on` · `status` · `created_at`
**`batch_teachers`** — `batch_id` · `teacher_id` · PK both
**`batch_students`** — `batch_id` · `student_id` · `joined_at` · `left_at` · PK(`batch_id`,`student_id`)

### Content catalogue

**`tests`** — `id` · `title` · `skill` (`listening`|`reading`|`writing`|`speaking`) · `variant` (`academic`|`general`|`n_a`) · **`difficulty`** (`easy`|`medium`|`hard` — D5) · `duration_seconds` · `transfer_seconds` · `total_questions` · `section_count` · `status` (`draft`|`published`|`archived`) · `tags text[]` · **`content_version int`** · **`r2_content_key`** · **`r2_key_key`** · **`r2_transcript_key`** · **`r2_audio_key`** *(one file — D8)* · **`r2_assets_prefix`** *(labelling images — §10)* · `audio_duration_seconds` · **`kind`** (`mock`|`class`|`practice`) · **`practice_question_type`** *(practice only, optional — the one official type a practice set drills, from §10; `NULL` on a full-paper practice test (M10-17) and always on mock/class, enforced by a `CHECK`)* · `created_by` · `published_at` · `created_at` · `updated_at`

**No child `questions` table** — see the D4 consequence note in [§3](#3-decision-log).

The `r2_*` path columns are **never granted to API roles** — only server code (service role) reads them, so no caller can learn where `key.json` lives. A `published` test must have its content and key paths, plus audio for Listening (DB `CHECK`). `practice_question_type` is a key from `lib/question-types.ts`, validated by the importer, not duplicated in the database.

**Three separate pools — a test belongs to exactly one `kind`** (decided 2026-09-15, `PROJECT-MEMORY.md` §7 Q3):

| `kind` | What it is | Conditions | Results |
|---|---|---|---|
| `mock` | Full test, exam conditions | Server timer, audio once, no seek | Per assignment — see `results_release` below |
| `class` | Full test, **different papers from the mocks** | Same as mock | Per assignment — see `results_release` below |
| `practice` | **Short sets, one question type each** (e.g. "Matching headings — Set 3"). Not a full paper. | Full audio controls; untimed or loosely timed | Instant, per question ([§7](#7-server-authority-d6)) |

Because the pools never overlap, a student can't meet a mock paper at home — the old `usage_policy` column is gone.

**`band_scales`** — `id` · `skill` · **`variant`** *(Academic and General Training reading use different ladders — added 2026-09-15)* · `name` · `is_default bool` *(one default per skill + variant)* · `created_by` · `created_at`
**`band_scale_rows`** — `scale_id` · `raw_min` · `raw_max` · `band numeric(2,1)` *(half-bands only; ranges in one scale may not overlap — `btree_gist` exclusion constraint; **`band` NULL = "Below" the scale's lowest band**, at most one such row per scale — added 2026-09-15)*
**Default scales** (M0-19): the institute's charts for Listening, Academic Reading and General Training Reading, each covering raw 0–40, lowest row "Below 4" (Listening/Academic 0–9, GT 0–14).
Editable in admin, **never hardcoded** — official conversions vary by paper (`PLAN.md` §4). Seed with the Listening ladder in [§18 M0-19](#m0--foundations--2-weeks), then verify against a current Cambridge book before go-live.

### Assignment

**`assignments`** — `id` · `test_id` *(its `kind` is the assignment's mode)* · **`branch_id`** *(added 2026-09-15 — admins see their branch's assignments)* · `available_from` · `due_by` · `max_attempts` · `allow_review bool` · **`results_release`** (`immediate`|`scheduled`|`manual`) · **`results_released_at timestamptz NULL`** · `released_by` · `band_scale_id` · `created_by` · `created_at`

**Result release is chosen per assignment by the admin or the batch's teacher** (Q2) — and can be changed later, e.g. "release now" on a scheduled one:

| `results_release` | Student sees their result… | `results_released_at` |
|---|---|---|
| `immediate` | right after submitting | unused |
| `scheduled` | from a set date and time | set when assigning, in the future |
| `manual` *(default)* | when a teacher or admin presses Release | `NULL` until pressed, then `now()` |

The gate is one Postgres expression, evaluated against the **server** clock: `results_release = 'immediate' OR (results_released_at IS NOT NULL AND results_released_at <= now())`. No cron job is needed for scheduled release. Practice attempts ignore this — their feedback is always instant.
**`assignment_targets`** — `id` · `assignment_id` · **`batch_id` | `student_id`** — exactly one set per row, both real foreign keys *(replaces a polymorphic `target_type`/`target_id`, 2026-09-15)*
**`assignment_unlocks`** — `id` · `assignment_id` · `student_id` · `unlocked_by` · `until` · **`extra_attempts`** *(what a retake unlock grants — added 2026-09-15)* · `reason` · `at`
The per-student "unlock now" override for latecomers and retakes (`PLAN-V2.md` §1.3 T2).

### Assessment

**`attempts`** — `id` · `assignment_id NULL` *(`NULL` only for self-started practice)* · `test_id` · `student_id` · `kind` *(copied from `tests.kind` at start)* · **`content_version`** · `started_at` · **`expires_at`** *(the server clock)* · `submitted_at` · `time_remaining_seconds` · `last_autosave_at` · `audio_downloaded_at` · `audio_started_at` · `audio_completed_at` · `status` (`in_progress`|`submitted`|`expired`|`voided`) · `tab_switches int` · `device_info jsonb` · `created_at`
A trigger sets `kind`, `content_version`, `status`, `started_at` and **`expires_at`** from the test at insert — whatever the caller sends is ignored. It also refuses an assignment for a different test, or one that doesn't target the student. Another trigger enforces the state machine: `expires_at` only grows and only while in progress; identity columns never change. One open attempt per student per test (partial unique index).

**`answers`** — **PK (`attempt_id`, `q_number`)** · **`section_no`** · `given_answer text` *(≤ 500 chars)* · `flagged bool` · **`revision int`** · `answered_at` · `updated_at` — only what the student entered.
The PK makes autosave an idempotent upsert. A trigger rejects any write unless the attempt is `in_progress` and `now() <= expires_at` — **for every role, service role included** — keeps `q_number` within the test, and requires `revision` to rise, so a replayed or out-of-order save is rejected. Students write their own answers through RLS (insert/update policies + column grants), so even buggy server code can't write into someone else's attempt.

**`answer_marks`** — PK (`attempt_id`, `q_number`) · `section_no` · **`question_type`** *(denormalised at scoring time — D4)* · `is_correct bool` · `marks_awarded numeric(3,1)` · `overridden_by` · `override_note` · `overridden_at` · `scored_at` — one row per question, answered or not. Written by the scorer.
**`attempt_scores`** — `attempt_id` PK · `raw_score` · `band numeric(2,1)` *(NULL when below the scale)* · **`below_band`** *(set instead of `band`: 4.0 → shown "Below 4", left out of band averages — exactly one of the two)* · `section_scores jsonb` · `scored_at`.
**Why two extra tables (2026-09-15):** RLS hides rows, not columns. Correctness and scores can't sit on rows the student must read mid-test, so they have their own tables whose policies only show a student a row once the attempt is finished and the release gate is open — `answer_marks` additionally needs `allow_review`. Practice: visible at once. Staff in scope always see them.

**`attempt_events`** — `id` · `attempt_id` · `type` (`start`|`resume`|`tab_blur`|`tab_focus`|`paste_blocked`|`audio_error`|`clock_skew`|`cache_purged`|`force_submit`|`extra_time`) · `meta jsonb` · `at`
Append-only integrity log (UPDATE trigger). Written by server code; read only by staff.

### Cross-cutting

**`audit_log`** — `id` · `actor_id` *(no foreign key — the trail must survive a user's erasure)* · **`branch_id`** *(added 2026-09-15 — admins read their branch)* · `action` *(`entity.verb`, e.g. `plan.extend`)* · `entity` · `entity_id` · `meta jsonb` · `at`. Append-only (UPDATE trigger); written only by server code.
**`rate_limits`** — PK (`key`, `window_start`) · `count` — Postgres fallback behind the Durable Object counter. **No API access at all** — keys contain IP addresses; RLS on with no policy.

**Audit trails keep actor ids without foreign keys.** `plan_history.actor_id` lost its FK in M0-10: its `ON DELETE SET NULL` was an UPDATE the append-only trigger refused, so erasing a staff user who had changed a plan failed.

---

## 7. Server authority (D6)

**The client holds no authority over anything that affects a score.** Every row below becomes an acceptance test in [§19](#19-verification).

| Concern | Rule |
|---|---|
| **Timer** | `attempts.expires_at` is set **by a database trigger** at start, from the test's duration — no caller can choose it. Every server response carries `server_now` + `expires_at`; the browser only *renders* a countdown derived from them and re-syncs on each autosave. A client clock change does nothing — expiry is decided by Postgres. |
| **Attempt state** | A state machine (`in_progress → submitted \| expired \| voided`; finished → `voided`) enforced by a DB trigger. Every write re-reads the row and rejects if it is not `in_progress`, or if `now() > expires_at` — in which case it force-submits and scores. |
| **Answers in flight** | Autosave is a Server Action, sent **when an answer changes** (debounced ~3 s, every changed answer in one request), plus a heartbeat every 60 s (reset by any save) that also re-syncs the clock — never a fixed 10-second timer ([§4 free-plan budget](#free-plans-200-students-at-once)). A crash loses at most the last few seconds. `localStorage` is a crash-recovery convenience **only** — never the source of truth on submit. The server scores what the server stored. Payloads are zod-validated: `q_number` in range, value shaped for the question's type, length-capped. |
| **Replay / rewind** | Optimistic concurrency via `answers.revision`, enforced by a DB trigger. An out-of-order or replayed request is rejected (`stale revision`), not applied. |
| **Answer key** | Lives only at `key.json`, read through the R2 **binding** inside a Server Action. Never signed, never in a response body, never in the client bundle. CI-enforced. |
| **Correctness before submit** | No endpoint can return `is_correct` for an `in_progress` mock or class attempt — enforced in the route **and** in RLS: correctness lives in `answer_marks`, which shows a student nothing until the release gate opens. Practice mode's instant feedback is a per-question server round-trip returning the verdict for **that one committed answer only**, never the rest of the key. |
| **Results & review** | Gated on `attempt.status = 'submitted'` **and** the assignment's release gate ([§6](#assignment) — `immediate`, or `results_released_at <= now()` on the server clock). The transcript is signed only after that gate opens. Only an admin or the batch's teacher can change an assignment's release setting, and every change is audit-logged. |
| **Progress & stats** | Aggregated in Postgres, delivered server-rendered. No endpoint accepts a client-supplied score, band or time-taken. |
| **Test content** | Server-rendered via RSC. The browser never holds the full test JSON. |

---

## 8. Security — threat model and controls (D7)

| Threat | Control | Where | Milestone |
|---|---|---|---|
| **Account takeover** | Password strength check at invite acceptance; Supabase-managed hashing; lockout after 5 failures on **both** password and PIN; rate limit by IP **and** account; Turnstile. **Accepted risk (M10-11, user's choice 2026-10-11):** sign-in, code and reset screens say "no account with this email" — they confirm which emails have accounts, in exchange for students knowing what they got wrong. Bulk checking is held off by Turnstile and the per-IP limits (unknown emails count against the IP). Auth is a Route Handler — the browser never talks to Supabase Auth directly. | `app/api/auth/*`, `lib/security/` | M1 |
| **Invite abuse** | Single-use hashed tokens, short TTL, revocable, rate-limited sends. **Accepting an invite can never grant a role above the inviter's.** No public signup route exists to attack. | `lib/invitations.ts` | M1 |
| **PIN is only 4–6 digits** | A PIN authenticates nothing on its own — valid only alongside a device secret bound at PIN setup. PIN lockout falls back to full password login, never to a bypass. | [§9](#9-accounts-invites-and-login-d9) | M1 |
| **One student reading another's data** | RLS as the floor (`student_id = auth.uid()`); `lib/rbac.ts` as an independent second gate; explicit ownership re-check on every attempt/result/profile route so an IDOR can't slip past a missing policy; UUID keys, no enumerable integers. **A student-role session has no route, query or policy that can return another user's name, email, attempt, answer, band or plan.** | everywhere | M0, M1 |
| **Answer-key leakage** | [§7](#7-server-authority-d6), plus a CI check that fails the build if scoring logic or an R2 key path appears in a client bundle. | `.github/workflows` | M0 |
| **Cross-student data on a shared lab PC** | Owner-bound cache purge ([§12](#12-audio-caching-d8--d10)); `localStorage`/IndexedDB cleared on logout **and** on user change. | service worker | M2 |
| **Session hijacking / credential sharing** | httpOnly + Secure + SameSite cookies; JWT lifetime just longer than the longest test, so no refresh happens mid-test (Auth rate limits — §4) — the per-request `user_sessions` check is what revokes, not JWT expiry; `user_sessions` enforcing one active session; concurrent-login flag; device revocation from Profile. | `lib/security/session.ts` | M1, M4 |
| **Stored XSS via teacher-authored passage HTML** | **The highest-likelihood web vulnerability in this product** — passages are rich HTML entered by staff *and* by the MCP. Sanitised on write **and** on render (`rehype-sanitize`, strict allowlist), plus a nonce-based CSP with no `unsafe-inline`. | `lib/security/sanitize.ts` | M0, M3, M8 |
| **CSRF** | Server Actions' built-in origin checking; origin + double-submit token on Route Handlers. | middleware | M0 |
| **SQL injection** | `supabase-js` query builder and `.rpc()` only — values travel as parameters, never concatenated into SQL. Inside Postgres functions, dynamic SQL uses `format()` with `%L`/`%I` only. No string-built SQL anywhere. zod at every boundary, including the MCP's. | `lib/supabase/`, `supabase/migrations/` | M0 |
| **Privilege escalation** | The Supabase service-role key exists only as a Wrangler secret used inside explicitly role-checked server code — never in `wrangler.jsonc` vars, never in a client bundle. Role changes are audit-logged. | `lib/supabase/admin.ts` | M0 |
| **MCP as an attack surface** | Scoped service credential tied to a real admin/teacher user; normal RBAC + audit path; **authoring only — cannot touch students, attempts, answers, results or plans**; rate-limited. [§11](#11-test-upload-json-importer-and-mcp-d11). | `mcp/` | M8 |
| **Malicious upload** (audio, images, CSV) | MIME + magic-byte validation; size caps; **server-generated R2 keys** so no user-controlled path can traverse; CSV parsed and validated row-by-row before any write. | `lib/r2.ts`, `lib/import/` | M0, M5 |
| **R2 exposure** | Buckets private; public dev URL disabled; 5-minute signed-URL TTL scoped per attempt; **`key.json` is never signable**. | `lib/r2.ts` | M0 |
| **Transport** | HSTS, nonce CSP, `frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy`. | middleware | M0 |
| **Supply chain** | Committed lockfile, pinned actions, `npm audit` + Dependabot in CI. | CI | M0 |
| **Abuse / DoS** | Per-route budgets for login, PIN, invite and MCP via a Durable Object counter (counts in memory; storage written only on a lockout — the free plan allows 100,000 rows written a day). Autosave and submit are bounded by attempt state, `revision` and ownership instead — a Durable Object call per autosave would spend the free quota. Cloudflare WAF in front. | `lib/security/rate-limit.ts` | M0, M1 |
| **Data protection (DPDP 2023)** | Mumbai-only storage; DOB + guardian consent for under-18s; stated retention period; PII scrubbed from Sentry; documented deletion path. | schema, `docs/security.md` | M0, M9 |
| **Auditability** | `audit_log` on every privileged action; `attempt_events` for integrity signals. | everywhere | ongoing |

### Residual risks — flagged, not prevented

These are **not** solved by this software. Say so to the institute rather than implying otherwise.

| Risk | What we actually do |
|---|---|
| Student photographs the screen | Nothing. Invigilation. |
| Student uses a second device for answers | Nothing technical. Invigilation. |
| Someone else sits the test | One active session; device binding; invigilator identity check. |
| Password shared and used off-site | One active session per account; concurrent-login flagged to the teacher. |
| Browser extension reads the DOM | Nothing. The DOM has no answers in it during a mock — that is the mitigation. |
| Tab-switching to search | Counted in `attempts.tab_switches` and shown on the results screen. A flag, not a block. |

**Gate:** run `/security-review` on every milestone's diff. A full review precedes go-live (M9-07).

---

## 9. Accounts, invites and login (D9)

> Supersedes `TECH-STACK.md` §3 entirely. The phone + PIN synthetic-email pattern described there is **not** what we build.
>
> **Corrected 2026-09-16 — there is no PIN.** The user ruled it out: sign-in is
> **email and password only**. The PIN fast path, device-secret binding, the
> five-wrong-PINs device lock and the "Set your PIN" step of invitation
> acceptance (M1-07) are all dropped. What survives is everything about
> *invitations*, which is the more important half. See `PROJECT-MEMORY.md` §4.
>
> The trade-off, recorded because it will be felt in a lab: the PIN existed so a
> student could get back in quickly on a shared machine mid-session. Mitigate
> that with a long-lived "stay signed in" session cookie (M1-12), not with a
> 4-digit secret.

**There is no signup page.** Every account begins as an invitation.

> **The one exception, and why it is not a hole (added 2026-09-17, M1-02).** The
> first Owner has no one to invite them, so that account is created by hand in
> the Supabase dashboard and linked by migration. A one-time `/setup` screen
> then collects the centre and the owner's own details. It is guarded in the
> database: only one pinned uuid may run it, and only while `public.users` is
> empty. See `PROJECT-MEMORY.md` §4.

```mermaid
stateDiagram-v2
    [*] --> pending: admin invites by email
    pending --> accepted: student opens link,<br/>sets password, sets PIN
    pending --> revoked: admin revokes
    pending --> expired: TTL elapses
    revoked --> [*]
    expired --> [*]
    accepted --> [*]: user account active
```

### The flow

1. **Admin invites.** Enters a **name and email** (or bulk-pastes / uploads a CSV), picks role, branch, batch and plan length. *(Corrected 2026-09-17: the name travels on the invitation — see §6.)* The server creates an `invitations` row with a **hashed** single-use token and sends the link via Resend.
2. **Student accepts.** Opens the link from their own Gmail or any email account. The token is verified server-side; expired, used or revoked tokens hit a plain-language dead end — *"This link has expired. Ask your teacher for a new one."* Receiving the email proves the address, so there is no separate verification step.
3. **Sets a password.** Strength-checked, and checked against known-breached passwords (Supabase leaked-password protection, M1-01). This is the account's only credential.
4. ~~**Sets a PIN.**~~ — dropped 2026-09-16, see the note above.
5. **Teacher and admin accounts** are invited the same way, with optional 2FA. Different threat model — they can delete data.

**An admin never sets or resets a password.** A password is only ever chosen by
the person who owns it — through an invitation link, or through a reset link
sent to their own email. Never an admin typing one they then have to read out
loud.

> **Corrected 2026-09-17 (M1-15): there is now a self-serve reset.** This
> section previously said there was none, reasoning that a locked-out student is
> standing in a building with their teacher in it, so a fresh invitation beats an
> email round trip.
>
> That holds for students. It **fails for the Owner**, who has nobody above
> them — nobody can invite an Owner, by design — so a forgotten Owner password
> made the Supabase dashboard the only way back into the product, permanently.
> The user hit exactly that and chose to open the reset to every role rather
> than special-case one.
>
> `/forgot` asks for an email and says what happened — sent, no account with
> that email, or the account is switched off (M10-11: the user chose clear
> messages over hiding which emails have accounts; see §8). `/reset/[token]` takes a hashed, single-use token with a **one-hour**
> TTL — against an invitation's seven days, because a reset is asked for by
> someone sitting at the screen, while an invitation has to survive a weekend.
> Completing one **revokes every session that account holds**: if someone else
> was signed in, changing the password has to put them out. Suspended accounts
> are silently not sent a link. See `PROJECT-MEMORY.md` §4.

### ~~How PIN fast-login actually works~~ — removed 2026-09-16

This section described a device secret bound at PIN-setting time, fast login as
device secret + PIN, and a five-attempt device lock. **None of it is built.**

One piece of it is still wanted on its own merits: the **device list and revoke**
on Profile (M1-14 / M4-06). "Is someone else in my account?" is a question worth
answering however people sign in.

Rate limiting and lockout still apply — to the password (M1-09, M1-10).

**Sign in with an emailed code** (M10-10, added 2026-10-11). Class tests run on
lab PCs, and a student who has forgotten or locked their password should not
have to open their email there. "Sign in without a password" emails six digits;
they read them on their own phone and type them on the PC. Ten minutes, single
use, five guesses, three codes per address per 15 minutes. Teachers and admins can send one from the roster or
student page. A QR-code option was considered and dropped by the user.

### Screens this changes

| Screen | Change | Status |
|---|---|---|
| **01 Login** | Email + password. No signup link, one error message for both fields. **Links to `/forgot`** since M1-15. | ✅ Built (M1-08). The rendered phone+PIN design does not apply. |
| **NEW — Forgotten password** | `/forgot` asks for an email; `/reset/[token]` sets a new one. Same answer whether or not the account exists. | ✅ Built (M1-15). |
| ~~**02 First-login PIN change**~~ | Dropped with the PIN. | ❌ Not built, not wanted. |
| **NEW — Accept invitation** | Token landing → set password. Expired / used / revoked / unknown each get a plain sentence and a way forward. | ✅ Built (M1-05, M1-06). |

**Open question:** "Sign in with Google" OAuth. The design allows it; this MVP does not build it. Logged in `PROJECT-MEMORY.md` §7.

---

## 10. Question types (D12)

Fetched from ielts.org on 2026-09-14. **Recorded verbatim first**, because "we already support 7 types" was the prototype's scope, not IELTS's.

### Official lists

| Listening (6) | Academic Reading (11) | General Training Reading (8) |
|---|---|---|
| Multiple choice | Multiple choice | Multiple choice |
| Matching | Identifying information (True/False/Not Given) | Identifying information (True/False/Not Given) |
| Plan/map/diagram labelling | Identifying writer's views/claims (Yes/No/Not Given) | Matching information |
| Form/note/table/flow-chart completion | Matching information | Matching headings |
| Sentence completion | Matching headings | Matching features |
| Short-answer questions | Matching features | Summary/note/sentence/table/flow-chart completion |
| | Matching sentence endings | Diagram label completion |
| | Sentence completion | Short-answer questions |
| | Summary/note/table/flow-chart completion | |
| | Diagram label completion | |
| | Short-answer questions | |

⚠️ **The official GT list omits Yes/No/Not Given and Matching sentence endings.** That is not an error in this document — it is what ielts.org says. The authoring UI defaults to the official set per variant; a teacher may override with a warning. Recorded here so nobody "fixes" it later.

### Canonical model

Three orthogonal fields collapse those 25 official name-slots into **18 canonical types** rendered by **6 widgets**, without losing analytics fidelity:

- **`type`** — the **official IELTS name**. This is the unit analytics groups by, and it is what makes screen 11's *"True/False/Not Given — 41%"* possible. It must stay official-accurate.
- **`widget`** — the renderer.
- **`container`** — the layout, for completion types only.

| `type` | Official name | `widget` | `container` | L | AC | GT |
|---|---|---|---|:-:|:-:|:-:|
| `mcq_single` | Multiple choice | `radio` | — | ✅ | ✅ | ✅ |
| `mcq_multi` | Multiple choice (choose N) | `checkbox_n` | — | ✅ | ✅ | ✅ |
| `identifying_information` | Identifying information (T/F/NG) | `segmented_3` | — | — | ✅ | ✅ |
| `identifying_views_claims` | Identifying writer's views/claims (Y/N/NG) | `segmented_3` | — | — | ✅ | ⚠️ |
| `matching` | Matching | `dropdown_bank` | — | ✅ | — | — |
| `matching_information` | Matching information | `dropdown_bank` | — | — | ✅ | ✅ |
| `matching_headings` | Matching headings | `dropdown_bank` | — | — | ✅ | ✅ |
| `matching_features` | Matching features | `dropdown_bank` | — | — | ✅ | ✅ |
| `matching_sentence_endings` | Matching sentence endings | `dropdown_bank` | — | — | ✅ | ⚠️ |
| `form_completion` | Form completion | `text_gap` | `form` | ✅ | — | — |
| `note_completion` | Note completion | `text_gap` | `note` | ✅ | ✅ | ✅ |
| `table_completion` | Table completion | `text_gap` | `table` | ✅ | ✅ | ✅ |
| `flow_chart_completion` | Flow-chart completion | `text_gap` | `flow_chart` | ✅ | ✅ | ✅ |
| `summary_completion` | Summary completion | `text_gap` | `summary` | — | ✅ | ✅ |
| `sentence_completion` | Sentence completion | `text_gap` | `sentence` | ✅ | ✅ | ✅ |
| `short_answer` | Short-answer questions | `text_gap` | `plain` | ✅ | ✅ | ✅ |
| `plan_map_diagram_labelling` | Plan/map/diagram labelling | `image_label` | — | ✅ | — | — |
| `diagram_label_completion` | Diagram label completion | `image_label` | — | — | ✅ | ✅ |

⚠️ = not on the official list for that variant; allowed with a warning in the authoring UI.

### The six widgets

| Widget | Behaviour | Design reference |
|---|---|---|
| `radio` | One choice from a list. 56px rows. | `00 Design System.dc.html` §8 "single choice" |
| `checkbox_n` | Choose exactly N, with a live "1 of 2 chosen" counter. | §8 "choose two" |
| `segmented_3` | Three big segmented buttons. Serves both T/F/NG and Y/N/NG. | §8 "True / False / Not Given" |
| `dropdown_bank` | A dropdown per item, drawing from one shared option bank. Serves all five matching types. | §8 "matching" |
| `text_gap` | Text input with a word limit. Serves every completion type plus short answer — the `container` decides the layout around it. | §8 "short text", "gap-fill in a paragraph" |
| `image_label` | Positioned inputs or dropdowns over an image. | **No design** — build from `DESIGN-PROMPT.md` §A5.8 |

`summary_completion` additionally carries an optional **`word_bank`** (`PLAN.md` §4: "with and without word bank").

**`lib/question-types.ts` is the single source of truth.** The upload schema, the player and the scorer all import it. Do not duplicate this table in code.

### Two consequences the source docs miss

1. **Labelling questions need images.** `plan_map_diagram_labelling` and `diagram_label_completion` render over a picture. Hence `r2_assets_prefix` on `tests`, the `assets` block in the upload JSON, and an upload path in both the admin UI and the MCP.
2. **A reading section can hold more than one text.** GT section 1 has 2–3 texts, section 2 has 2, section 3 has 1; Academic has one passage per section. So `content.json` sections carry **`passages[]`**, not a single `passage_html` — a structural fix to `PLAN-V2.md` §4's `test_sections.passage_html`.

### Test structure and marking

| | Listening | Academic Reading | GT Reading |
|---|---|---|---|
| Questions | 40 | 40 | 40 |
| Sections | 4 parts × 10 | 3 passages | 3 sections (2–3 / 2 / 1 texts) |
| Time | ~30 min + 2 min check (computer) | 60 min, **no transfer time** | 60 min, **no transfer time** |
| Audio | **Heard once only** | — | — |
| Text length | — | 2,150–2,750 words | 2,150–2,375 words |
| Progression | Social → educational | — | Social survival → workplace → general interest |

**Marking rules** (`PLAN.md` §4, confirmed by ielts.org):

- 1 mark per question, **no negative marking**.
- Case-insensitive.
- Accept both British and American spelling — via `accepted_variants`.
- **Enforce word limits.** "NO MORE THAN TWO WORDS AND/OR A NUMBER" — over the limit scores **zero**.
- **Hyphenated words count as one word** (e.g. "check-in").
- Plural mismatch is wrong.
- Multiple accepted answers per question are stored, not hardcoded.
- Raw score → band via `band_scales`, **editable in admin, never hardcoded**.

---

## 11. Test upload JSON, importer and MCP (D11)

### The upload format

One versioned, zod-backed schema: `lib/import/test-upload.schema.ts`. Full field documentation and one complete worked sample per variant live in `docs/test-authoring.md`.

```jsonc
{
  "schema_version": 1,
  "title": "Listening Mock Test 2",
  "skill": "listening",                    // listening | reading
  "variant": "n_a",                        // academic | general | n_a
  "difficulty": "medium",                  // easy | medium | hard        (D5)
  "duration_seconds": 1800,
  "transfer_seconds": 120,
  "kind": "mock",                          // mock | class | practice — one pool per test
  // "practice_question_type": "matching_headings",   // optional, practice only: the one §10 type a drill set practises; omit for a full paper (M10-17)
  "tags": ["cambridge-18", "urban"],

  // ONE audio file for the whole test (D8)
  "audio": { "file": "test.mp3", "duration_seconds": 1830 },

  // images referenced by image_label questions (§10)
  "assets": [{ "id": "club-map", "file": "club-plan.png", "alt": "Plan of the sports club" }],

  "sections": [{
    "n": 1,
    "title": "A phone call about a sports club",

    // offsets into the single audio file — drive the section indicator
    // and the "Play this part" jump on screen 10
    "starts_at_seconds": 0,
    "ends_at_seconds": 425,

    // reading only: 1..3 texts per section (§10)
    "passages": [],

    "question_groups": [{
      "type": "form_completion",           // official IELTS name — from lib/question-types.ts
      "widget": "text_gap",
      "container": "form",
      "instructions": "Write ONE WORD AND/OR A NUMBER for each answer.",
      "word_limit": 2,
      "questions": [{
        "n": 1,
        "prompt": "Club name: Riverside ___ Club",
        "marks": 1,
        "answer": ["Tennis"],              // → key.json, never content.json
        "accepted_variants": ["tennis"]    // → key.json
      }]
    }, {
      "type": "mcq_single",
      "widget": "radio",
      "questions": [{
        "n": 8,
        "prompt": "How did the caller hear about the club?",
        "options": ["A poster at the library", "A friend at work", "The club website"],
        "marks": 1,
        "answer": ["A friend at work"]
      }]
    }]
  }],

  "transcript": [{ "at_seconds": 12, "speaker": "Receptionist", "text": "Riverside Tennis Club..." }]
}
```

### The importer — one code path, three callers

`lib/import/import-test.ts` **validates → splits → uploads**. It is called by `scripts/import-test.ts` (CLI), the admin UI (M5), and the MCP (M8).

| Input field | Destination |
|---|---|
| `answer`, `accepted_variants`, `marks`, `word_limit` | **`key.json`** — server binding only, never signed |
| everything else (prompts, options, passages, instructions, markers) | `content.json` |
| `transcript` | `transcript.json` |
| the MP3 | `r2_audio_key` |
| the images | `r2_assets_prefix` |
| catalogue fields | a `tests` row, with `content_version` |

**The split is the whole reason the key never reaches a browser. Never reimplement it per caller.**

### The authoring MCP server

Lives in `mcp/`, over that same importer.

| Tool | Does |
|---|---|
| `validate_test` | Dry-run against the schema; returns per-question errors. **No writes.** |
| `create_test` | Create a draft from upload JSON. |
| `update_test` | Edit a draft; bumps `content_version`. |
| `set_answer_key` | Write or patch the key for an existing test. |
| `request_audio_upload` | Scoped, short-TTL upload target for the single MP3 (D8). |
| `request_asset_upload` | Same, for labelling images. |
| `list_tests` / `get_test` | Catalogue and read back. **Never returns answers** unless the caller is admin/teacher. |
| `publish_test` | Draft → published, after a completeness check: all 40 keys present, audio attached, timestamp markers covering the duration, every group's `type` valid for the skill/variant. |

**Non-negotiable security rules** — an MCP is a real new attack surface:

- Authenticates with a **scoped service credential tied to a real admin/teacher user**. No anonymous access. **Never the service-role key.**
- Runs the normal RBAC and audit path — every call writes an `audit_log` row attributed to that user.
- **Authoring only. Cannot touch students, attempts, answers, results or plans.**
- Sanitises all prompt and passage HTML on write, exactly as the admin UI does.
- Rate-limited.
- `publish_test` is blocked until the completeness check passes.

**Why this exists:** `PLAN-V2.md` §7.6 names the real bottleneck — *"40-question answer keys per test is the real bottleneck, not code."* This is the fix.

---

## 12. Audio caching (D8 + D10)

**One file per test** (D8), cached locally, **bound to the student who cached it** (D10).

| Step | Behaviour |
|---|---|
| **Download** | The full MP3 is fetched from a 5-minute signed URL on the pre-test screen, **before the timer starts** — and the pre-test screen opens 10–15 minutes before the test, so 200 downloads spread out. Progress bar: *"Getting your audio ready…"* |
| **Encoding** | Speech at **48–64 kbps mono** — about 11–15 MB for a 30-minute test, so 200 students is 2–3 GB through the lab line (≈3–4 min at 100 Mbps). The importer rejects anything above 64 kbps. |
| **Cache key** | Written to the Cache API under a **stable key** — `/audio-cache/{testId}/v{n}` — so the expiring signature never becomes part of the cache identity. |
| **Ownership** | An IndexedDB record stores `cache_owner = user_id` alongside each cached entry. |
| **Purge on user change** | On **every session start and on logout**, the service worker compares `cache_owner` to the current user. **If they differ, the cached audio and all local attempt state are deleted before the app renders.** The R2 object is untouched. |
| **Post-attempt purge** | For `mock` and `class` tests, the local copy is dropped once the attempt is submitted, so it cannot be replayed. |
| **Logging** | Cache hits and purges write to `attempt_events`. |

**Why the purge matters:** without it, student B sitting down at student A's lab PC could pull a cached copy of a test B hasn't taken yet. This is the single highest-value line of code in the caching layer.

**Operational fallback** (not MVP code): `PLAN.md` §1 suggests a ~₹12,000 mini-PC on the lab LAN caching audio locally if wifi still struggles with 200 simultaneous downloads. Documented in `docs/runbook.md`.

---

## 13. Row-Level Security

### Two hard rules

1. **Policies ship in the same migration as the table.** Retrofitting RLS onto a live app is miserable.
2. **Every table has RLS enabled with a default-deny.** A table with no matching policy returns *nothing*, not everything.

### Helper functions

`SECURITY DEFINER` functions in the **`private`** schema, used by every policy. `private` is not exposed through the Data API, so nobody can call them over HTTP; `authenticated` gets `EXECUTE` so policies can. (Supabase no longer lets projects create objects in `auth` — corrected 2026-09-15.) Each answers only about the caller, and returns `NULL`/`false` for a suspended or inactive user.

```
private.auth_role()           → the caller's role key                          M0-06
private.auth_branch()         → the caller's branch_id                         M0-06
private.is_staff()            → role in (super_admin, admin, teacher, invigilator)  M0-06
private.same_branch(uuid)     → true if that user is in the caller's branch    M0-06
private.is_teacher_of(uuid)   → caller is an active teacher of a batch that student is *currently* in   M0-07
private.teaches_batch(uuid)   → caller is an active teacher of that batch                   M0-07
private.in_batch(uuid)        → caller is currently a student in that batch                 M0-07
private.batch_in_my_branch(uuid) → that batch is in the caller's branch                     M0-07
private.plan_in_my_branch(uuid)  → that plan belongs to a student in the caller's branch    M0-07
private.assigned_to_me(uuid)     → that assignment targets the caller or their current batch  M0-08
private.test_assigned_to_me(uuid) → some assignment of that test targets the caller          M0-08
private.teacher_sees_assignment(uuid) → active teacher who created it or teaches a target    M0-08
private.assignment_in_my_branch(uuid) → that assignment is in the caller's branch            M0-08
private.staff_sees_attempt(uuid) → teacher of the student/assignment, admin of the branch, super  M0-09
private.results_visible(uuid)    → caller's own attempt, and practice or finished + released   M0-09
private.review_visible(uuid)     → results_visible, and the assignment allows review          M0-09
private.my_attempt(uuid) / my_open_attempt(uuid) → caller's attempt / and still open, in time  M0-09
private.has_attempt_on(uuid)     → caller has sat that test (keeps it in their history)       M0-09
```

Policies never query another RLS-protected table directly — `batches` ↔ `batch_students` would recurse — they call these helpers instead. **One `SELECT` policy per table**, its conditions OR-ed (Supabase advisor: multiple permissive policies are slower).

### Grants are a gate too

RLS decides *which rows*; grants decide *which tables and columns*. Supabase grants every new `public` table to `anon` and `authenticated` by default, so each migration revokes that and grants back explicitly:

- **`anon` gets nothing.**
- **`authenticated` gets only the columns it needs.** Secret hashes (`pin_hash`, `device_secret_hash`, `token_hash`) are never granted, so a student calling the Data API with their own JWT still can't read them. A consequence: `select *` on those tables is refused — always name columns.
- **Identity tables are read-only through the API.** Creating users, changing role/status/branch, issuing invitations, devices and sessions is server code using the service role, behind `lib/rbac.ts`, audit-logged.

### Policy intent

| Table | Student | Teacher | Admin | Owner (`super_admin`) |
|---|---|---|---|---|
| `users` | own row only | students *currently* in own batches | own branch | all |
| `student_plans` | own | own batches (read) | own branch | all |
| `plan_history` | none | none | own branch | all |
| `batches` | own membership | assigned batches | own branch | all |
| `batch_students` | own rows only — never classmates | own batches | own branch | all |
| `batch_teachers` | none | own + co-teachers | own branch | all |
| `tests` | published practice sets; mock/class only when assigned (still visible once archived) | own + published | **all** — the library is shared across branches | all |
| `band_scales`, `band_scale_rows` | none — students see only their band | read | read | all |
| `assignments` | those targeting them | created, or targeting own batches/students | own branch | all |
| `assignment_targets` | rows pointing at them or their batch | as `assignments` | own branch | all |
| `assignment_unlocks` | own | as `assignments` | own branch | all |
| `attempts` | **own only** | own batches | own branch | all |
| `answers` | **own only** — read any time; write only while open and in time | own batches | own branch | all |
| `answer_marks` | **own, only once finished + released + review allowed** (practice: at once) | own batches | own branch | all |
| `attempt_scores` | **own, only once finished + released** (practice: at once) | own batches | own branch | all |
| `attempt_events` | none | own batches | own branch | all |
| `audit_log` | none | none | own branch | all |
| `rate_limits` | none | none | none | none — server code only |

**The student row is the one that matters most.** A student-role session must have no route, no query and no policy that can return another user's name, email, attempt, answer, band or plan. Tested independently at both the route layer and the RLS layer — see [§19](#19-verification).

---

## 14. R2 layout and signing rules

```
tests/{testId}/v{n}/content.json      sections, passages[], question_groups, audio markers — NO answers
tests/{testId}/v{n}/key.json          answers, accepted_variants, marks
tests/{testId}/v{n}/transcript.json   cues timestamped into the single audio file
tests/{testId}/v{n}/assets/*          labelling images (§10)
audio/{testId}/v{n}/test.mp3          ONE file for the whole test (D8)
```

### Signing rules

| Object | May be signed to a browser? | When |
|---|---|---|
| `test.mp3` | ✅ **Yes** — the only one | Pre-test screen, 5-min TTL, scoped to the attempt |
| `assets/*` | ✅ Yes | While rendering an `image_label` question, 5-min TTL |
| `content.json` | ❌ **Never** | Read by the Worker via binding, rendered through RSC |
| `transcript.json` | ⚠️ Only after release | `attempt.status='submitted'` **and** the assignment's release gate ([§6](#assignment)) |
| `key.json` | ❌ **Never, under any condition** | Read by the Worker via binding, inside a Server Action, for scoring only |

Buckets are **private**. The R2 public dev URL is **disabled**. All R2 keys are **server-generated** — no user-controlled path component, ever.

---

## 15. Repo structure and design system

> **Corrected 2026-09-16 — the staff areas are real URL segments, not route
> groups.** This tree previously gave both `(teacher)/batches` and
> `(admin)/batches`, and both `(teacher)/results/[id]` and
> `(student)/results/[id]`. Route groups do not create URL segments, so those
> were the *same URLs*, and it shipped a real bug: `/batches` rendered the Admin
> shell while `/batches/b-0`, linked from that very list, rendered the Teacher
> one. A role cannot select a layout — the group is chosen at build time, not
> per user. Staff paths now carry their prefix (`/admin/…`, `/teacher/…`);
> students keep the short top-level paths, because theirs are the URLs read
> aloud. See `PROJECT-MEMORY.md` §4.

**App code lives under `src/`** — the layout the OpenNext scaffold generated. The `@/*` alias resolves to `./src/*`, so imports read `@/lib/scoring`. Tooling that its CLI expects at the root stays at the root. *(Corrected 2026-09-15 — see `PROJECT-MEMORY.md` §4.)* **Where this document writes `lib/…`, `components/…` or `db/…`, read `src/lib/…` etc.**

```
insignia-ielts/
├─ src/
│  ├─ app/
│  │  ├─ (auth)/                     a route GROUP — no URL segment
│  │  │   ├─ login/                  /login — email + password (D9, corrected)
│  │  │   └─ invite/[token]/         /invite/… accept → set password
│  │  ├─ (student)/                  a route GROUP — students keep short URLs
│  │  │   ├─ home/ tests/ progress/ practice/ profile/
│  │  │   ├─ results/[attemptId]/    the band, released or held
│  │  │   └─ review/[attemptId]/     gated mistakes review
│  │  ├─ attempt/[attemptId]/        the test player — OUTSIDE (student):
│  │  │                              during a test there is no navigation
│  │  ├─ teacher/                    a real SEGMENT, not a group — see below
│  │  │   └─ dashboard/ assign/ batches/[id]/ batches/[id]/analytics/
│  │  │       live/[id]/ results/[id]/
│  │  ├─ admin/                      a real SEGMENT, not a group
│  │  │   └─ overview/ students/ students/[id]/ students/new/
│  │  │       students/import/ plans/ batches/ library/
│  │  │       library/[testId]/answer-key/ users/ audit/
│  │  ├─ dev/components/             the design system, live          (D13)
│  │  ├─ api/
│  │  │   ├─ auth/                   rate limit, lockout live here
│  │  │   ├─ attempts/[id]/autosave/
│  │  │   ├─ attempts/[id]/submit/   scoring — server only
│  │  │   └─ media/sign/             issues R2 signed URLs
│  │  ├─ layout.tsx
│  │  └─ globals.css                 Tailwind v4 @theme tokens
│  ├─ proxy.ts                       per-request nonce + security headers (Next 16 proxy)
│  ├─ components/
│  │  ├─ ui/                         shadcn — the design system
│  │  └─ player/                     audio, navigator, widgets, containers
│  └─ lib/
│     ├─ supabase/{server,admin,env}.ts  no browser client — all data access is server-side
│     ├─ supabase/database.types.ts  generated by `supabase gen types` — never edited
│     ├─ security/{rate-limit,sanitize,headers,session}.ts  headers.ts done (M0-13)
│     ├─ import/{test-upload.schema,import-test}.ts
│     ├─ question-types.ts           §10 — single source of truth
│     ├─ scoring.ts                  SERVER ONLY — band tables, variant matching
│     ├─ permissions.ts           permission vocabulary + pure checks (unit-tested)
│     ├─ rbac.ts                  server-only: getActor, requirePermission — the second gate
│     └─ r2.ts
├─ supabase/migrations/              schema + RLS + functions, always together — the only schema source
├─ tests/db/                         access-control test on PGlite + policy sweep (M0-11)
├─ mcp/                              authoring MCP server            (D11)
├─ scripts/                         check-client-bundle.mjs (CI), importers later
│  ├─ import-test.ts
│  └─ import-legacy-tests.ts
├─ docs/                             §16
├─ public/                           static assets + _headers
├─ wrangler.jsonc                    worker: insignia-test
├─ open-next.config.ts
├─ next.config.ts
├─ cloudflare-env.d.ts               generated by `npm run cf-typegen`
├─ MVP-1.md                          this file
├─ PROJECT-MEMORY.md                 progress
├─ BUILD-STEPS.md                    ordered walkthrough
└─ CLAUDE.md                         agent entry point
```

### Design tokens — Tailwind v4

From `DESIGN-PROMPT.md` §A2–A4. **Tailwind v4 is CSS-first** — this goes in `src/app/globals.css`, not a `tailwind.config.js`:

```css
@import "tailwindcss";

@theme {
  --color-brand:        #1D4ED8;   /* primary buttons, links, focus */
  --color-brand-hover:  #1E40AF;
  --color-brand-soft:   #EFF4FF;   /* selected rows, info panels */
  --color-success:      #15803D;   /* correct, passed, active plan */
  --color-success-soft: #ECFDF3;
  --color-warning:      #B45309;   /* expiring soon, time low */
  --color-warning-soft: #FFFBEB;
  --color-danger:       #B42318;   /* wrong, expired, destructive */
  --color-danger-soft:  #FEF3F2;
  --color-ink:          #111827;   /* primary text */
  --color-ink-2:        #4B5563;   /* secondary text */
  --color-ink-3:        #9CA3AF;   /* hints, placeholders, disabled */
  --color-line:         #E5E7EB;
  --color-surface:      #FFFFFF;
  --color-bg:           #F7F8FA;

  --font-sans: Inter, system-ui, "Segoe UI", Roboto, sans-serif;
  --font-mono: "IBM Plex Mono", ui-monospace, monospace;  /* timers, scores, phone numbers */

  --text-small:   14px;  --text-small-line:   20px;
  --text-body:    16px;  --text-body-line:    26px;   /* never below 16px for students */
  --text-h3:      17px;  --text-h3-line:      24px;
  --text-h2:      20px;  --text-h2-line:      28px;
  --text-h1:      24px;  --text-h1-line:      32px;
  --text-display: 32px;  --text-display-line: 40px;
  --text-passage: 17px;  --text-passage-line: 1.7;    /* max ~70ch — legibility IS the product */

  --radius:      8px;    /* inputs, buttons */
  --radius-card: 12px;
  --shadow-soft: 0 1px 3px rgb(16 24 40 / 0.06);      /* modals, dropdowns, sticky bars ONLY */
}
```

**Rules that are not negotiable:**

- Cards use a **1px `--color-line` border**, never a shadow.
- **Colour never carries meaning alone.** Correct/wrong always pair colour with a mark (✓/✕) **and** a word.
- Spacing stays on the 8pt scale: 4, 8, 12, 16, 24, 32, 48, 64.
- Focus rings are visible: 2px `--color-brand`.
- Student primary buttons are **56px**; admin, 40px. Minimum tap target 48×48.

### Component inventory

| # | Component | Source |
|---|---|---|
| 1 | Buttons — primary/secondary/ghost/danger, all states | shadcn `Button`, restyled |
| 2 | Text input · PIN input (4–6 boxes, masked, show toggle) | shadcn `Input` + custom PIN |
| 3 | Email input | shadcn `Input` |
| 4 | Card | shadcn `Card` |
| 5 | Status pill | custom |
| 6 | **Countdown timer** — calm → warning at 5 min → danger + gentle pulse at 1 min | **custom** |
| 7 | **Question navigator** — 1–40 grid, 4 states, legend always visible | **custom** |
| 8 | **Answer widgets** — the 6 from [§10](#10-question-types-d12) | **custom** |
| 8b | **Containers** — form, note, table, flow_chart, summary, sentence, plain | **custom** |
| 9 | **Audio player** — mock and class: no seek, no replay; practice: full controls + speed | **custom** |
| 10 | **Band score display** — the hero number | **custom** |
| 11 | Data table — sticky header, multi-select, sticky bulk bar | shadcn + TanStack Table |
| 12 | Filter chips + search | shadcn |
| 13 | Modal / confirm | shadcn `Dialog` |
| 14 | Toast | shadcn `Sonner` |
| 15 | Empty state | custom |
| 16 | Loading — skeletons, never full-page spinners | shadcn `Skeleton` |
| 17 | Banner — info/warning/danger | custom |
| 18 | Stat card | custom |
| 19 | Line chart (band over time) · bar chart (accuracy by type) | Recharts |
| 20 | Navigation — student bottom tabs (max 4, labelled); teacher/admin sidebar | custom |
| 21 | **Difficulty indicator** — word + three bars (D5) | **custom** |

Every component is rendered in every state at `/dev/components` — the in-repo successor to `00 Design System.dc.html`.

---

## 16. Documentation and code organisation (D13)

```
MVP-1.md                    the contract (this file)
PROJECT-MEMORY.md           where we are
CLAUDE.md                   agent entry point
docs/
  architecture.md           diagrams, request flows, the R2/Postgres split
  data-model.md             ERD + every column, kept in step with supabase/migrations/
  security.md               threat model, controls, residual risks, DPDP posture
  question-types.md         the §10 matrix — the reference the player is built against
  test-authoring.md         upload schema, worked samples per variant, MCP guide
  runbook.md                deploy, rotate secrets, restore a backup, run a lab session
  adr/
    0001-nextjs-opennext.md
    ...                     one file per architectural decision — D1–D13 seeded
```

### Code conventions

- **TSDoc on every exported function.** What it does, what it assumes, what it throws.
- **A `README.md` in each `lib/` module** stating its one responsibility.
- **zod schemas are the single source of truth** — infer types, never hand-write them alongside.
- **Generated types only** for the database — `supabase gen types` after every migration. Never hand-maintained.
- **Conventional commits**, referencing the task ID.
- **PR template** carrying the security and documentation checklist from [§1](#1-how-to-use-this-file).

### Testing and CI

| Layer | Covers |
|---|---|
| **Permissions** (`npm run test:unit`) | `lib/permissions.ts` against the permissions the migrations actually seed — the agreed matrix, who can invite whom, fail-closed parsing, the `CHECK` on `roles.permissions`. Uses Node's built-in test runner. |
| **DB access control** (`npm run test:db`, `test:db:sweep`) | Every migration on PGlite, probed as each role: RLS, column grants, triggers (clock, state machine, deadline, revision), append-only tables. The sweep drops each policy in turn and requires a failure. `tests/db/README.md`. |
| **Node unit tests** | `lib/scoring.ts` — normalisation, accepted variants, word limits, hyphens, plurals, band lookup. `lib/question-types.ts` — the variant gating matrix. |
| **Playwright** | The three annotated flows in `DESIGN-PROMPT.md` Part D: student completes a mock · teacher assigns and releases · admin invites and extends plans. Plus the [§19](#19-verification) security checks. |
| **CI gates** (`.github/workflows/ci.yml`) | typecheck · lint · `test:unit` (Node) · `test:db` + `test:db:sweep` · build · `check:bundle` · `npm audit --audit-level=high` · **bundle grep that fails the build if scoring logic or an R2 key path reaches the client**. |

---

## 17. Screen inventory

**Status** — ✅ built (2026-09-16). The *Design file* column says where the
look came from: a rendered `.dc.html` where one exists, otherwise
`DESIGN-PROMPT.md` Part C against the design system in
[§15](#15-repo-structure-and-design-system).

| # | Screen | Role | Design file | Status | Milestone |
|---|---|---|---|---|---|
| 00 | Design system | — | [`00 Design System.dc.html`](Design%20files/Prioritizing%20project%20scope/00%20Design%20System.dc.html) | ✅ built | M0 |
| — | **Accept invitation** *(new, D9)* | Student | — | ✅ built | M1 |
| 01 | Login | Student | [`01 Login.dc.html`](Design%20files/Prioritizing%20project%20scope/01%20Login.dc.html) | ✅ built — design superseded (email+password, no PIN) | M1 |
| ~~02~~ | ~~Set your PIN~~ | — | ~~`02 First Login PIN Change.dc.html`~~ | ❌ **dropped 2026-09-16** — no PIN (§9) | — |
| 03 | Student Home | Student | [`03 Student Home.dc.html`](Design%20files/Prioritizing%20project%20scope/03%20Student%20Home.dc.html) | ✅ built | M2 |
| 04 | My Tests | Student | [`04 My Tests.dc.html`](Design%20files/Prioritizing%20project%20scope/04%20My%20Tests.dc.html) | ✅ built | M2 |
| 05 | Pre-test instructions | Student | [`05 Pre-test Instructions.dc.html`](Design%20files/Prioritizing%20project%20scope/05%20Pre-test%20Instructions.dc.html) | ✅ built | M2 |
| 06 | Test player — Listening | Student | [`06 Test Player Listening.dc.html`](Design%20files/Prioritizing%20project%20scope/06%20Test%20Player%20Listening.dc.html) | ✅ built | M2 |
| 07 | Test player — Reading | Student | — | ✅ built | M3 |
| 08 | Submit confirmation | Student | *modal inside 06* | ✅ built | M2 |
| 09 | Result | Student | [`09 Result.dc.html`](Design%20files/Prioritizing%20project%20scope/09%20Result.dc.html) | ✅ built | M2 |
| 10 | Review my mistakes | Student | [`10 Review My Mistakes.dc.html`](Design%20files/Prioritizing%20project%20scope/10%20Review%20My%20Mistakes.dc.html) | ✅ built | M4 |
| 11 | My Progress | Student | [`11 My Progress.dc.html`](Design%20files/Prioritizing%20project%20scope/11%20My%20Progress.dc.html) | ✅ built | M4 |
| 12 | Practice at home | Student | [`12 Practice at Home.dc.html`](Design%20files/Prioritizing%20project%20scope/12%20Practice%20at%20Home.dc.html) | ✅ built | M4 |
| 13 | Profile | Student | [`13 Profile.dc.html`](Design%20files/Prioritizing%20project%20scope/13%20Profile.dc.html) | ✅ built | M4 |
| 14 | Teacher dashboard | Teacher | — | ✅ built | M6 |
| 15 | Batch view | Teacher | — | ✅ built | M6 |
| 16 | Assign a test | Teacher | — | ✅ built | M6 |
| 17 | Live session monitor | Invigilator | — | ✅ built | M7 |
| 18 | Results & release | Teacher | — | ✅ built | M6 |
| 19 | Class analytics | Teacher | — | ✅ built | M6 |
| 20 | Admin overview | Admin | — | ✅ built | M5 |
| 21 | Students list | Admin | — | ✅ built | M5 |
| 22 | Invite / bulk invite | Admin | — | ✅ built | M5 |
| 23 | Student detail *(built as a page, not a drawer — §4)* | Admin | — | ✅ built | M5 |
| 24 | Plans & validity | Admin | — | ✅ built | M5 |
| 25 | Batches | Admin | — | ✅ built | M5 |
| 26 | Test library | Admin | — | ✅ built | M5 |
| 27 | Answer key editor | Admin | — | ✅ built | M5 |
| 28 | Users & roles | Admin | — | ✅ built | M9 |
| 29 | Audit log | Admin | — | ✅ built | M9 |
| 30 | Error / edge screens | Shared | — | ✅ not-found, error, connection-lost, test-not-available, signed-out, browser-unsupported | M9 |

**All 30 screens are built** as of 2026-09-16 (screen 02 dropped with the PIN).
They render from `lib/view-models/*` — one type per screen — satisfied by
fixtures in `lib/mock/*` today and by real queries later. Swapping the source
must not change a screen file; if it has to, the view-model was wrong.

Still to come on these screens: the Server Actions behind them (autosave,
submit, scoring, invite, extend, release, save-key), plus M2-14 `image_label`,
M3-04…M3-11's remaining Reading question types, and the M3-11 passage
note (the highlight itself is built).

---

## 18. Milestones and tasks

> Task IDs are defined here and **ticked in [`PROJECT-MEMORY.md`](PROJECT-MEMORY.md)**, never here.

| ID | Milestone | Estimate |
|---|---|---|
| [M0](#m0--foundations--2-weeks) | Foundations | 2 wk |
| [M1](#m1--invites--auth--15-weeks) | Invites & auth | 1.5 wk |
| [M2](#m2--student-core-listening--25-weeks) | Student core, Listening | 2.5 wk |
| [M3](#m3--reading-player--15-weeks) | Reading player | 1.5 wk |
| [M4](#m4--review-progress-practice-profile--1-week) | Review, progress, practice, profile | 1 wk |
| [M5](#m5--admin-essentials--15-weeks) | Admin essentials | 1.5 wk |
| [M6](#m6--teacher--15-weeks) | Teacher | 1.5 wk |
| [M7](#m7--live-session-monitor--05-weeks) | Live session monitor | 0.5 wk |
| [M8](#m8--test-authoring-mcp--1-week) | Test-authoring MCP | 1 wk |
| [M9](#m9--hardening--go-live--15-weeks) | Hardening & go-live | 1.5 wk |

**≈14.5 weeks sequential, ~13.5 with M8 in parallel.** `PLAN-V2.md` §6 estimated 9–10; the difference is D6, D7, D9, D11 and D12 work. Stated openly rather than hidden in the estimates.

### M0 — Foundations · 2 weeks

Nothing user-visible; everything depends on it. **One task here is irreversible.**

| ID | Task | Depends on |
|---|---|---|
| M0-01 | Re-scaffold: Next.js 16 App Router + `@opennextjs/cloudflare`; remove `vinext`, `next.config.ts` boilerplate, `app/page.tsx` | — |
| M0-02 | Tailwind v4 `@theme` tokens + Inter / IBM Plex Mono ([§15](#15-repo-structure-and-design-system)) | M0-01 |
| M0-03 | shadcn/ui init + restyle base components to the tokens | M0-02 |
| M0-04 | ⚠️ **Create the Supabase project in `ap-south-1` (Mumbai). Region cannot be changed later.** | — |
| M0-05 | Supabase CLI (`init`, `link`, `db push`) + generated types (`lib/supabase/database.types.ts`) | M0-04 |
| M0-06 | Migration + RLS: `branches`, `roles`, `users`, `invitations`, `user_devices`, `user_sessions` | M0-05 |
| M0-07 | Migration + RLS: `batches`, `batch_teachers`, `batch_students`, `student_plans`, `plan_history` | M0-06 |
| M0-08 | Migration + RLS: `tests`, `band_scales`, `band_scale_rows`, `assignments`, `assignment_targets`, `assignment_unlocks` | M0-06 |
| M0-09 | Migration + RLS: `attempts`, `answers`, `attempt_events` | M0-08 |
| M0-10 | Migration + RLS: `audit_log`, `rate_limits` | M0-06 |
| M0-11 | RLS helper functions + **a test proving default-deny on every table** | M0-06..10 |
| M0-12 | R2 private buckets, Worker bindings, `lib/r2.ts` signing with the [§14](#14-r2-layout-and-signing-rules) rules | M0-01 |
| M0-13 | Security headers + nonce CSP middleware; `lib/security/sanitize.ts` | M0-01 |
| M0-14 | Wrangler secrets wiring + `.dev.vars.example`; confirm no secret is in `wrangler.jsonc` | M0-01 |
| M0-15 | `lib/question-types.ts` — the [§10](#10-question-types-d12) matrix, with variant gating | — |
| M0-16 | `lib/import/test-upload.schema.ts` (zod) + `docs/test-authoring.md` with a worked sample per variant | M0-15 |
| M0-17 | `lib/import/import-test.ts` — validate → split → upload; `scripts/import-test.ts` CLI | M0-12, M0-16 |
| M0-18 | `lib/scoring.ts` (server-only) + Node unit suite for the [§10](#10-question-types-d12) marking rules | M0-15 |
| M0-19 | Seed: roles + permissions, default Listening band scale (39–40→9.0, 37–38→8.5, 35–36→8.0, 32–34→7.5, 30–31→7.0, 26–29→6.5, 23–25→6.0, 18–22→5.5, 16–17→5.0 — **verify against a current Cambridge book**) | M0-08 |
| M0-20 | Port the legacy Listening test from [`ielts-data.js`](Design%20files/Prioritizing%20project%20scope/ielts-data.js) into upload JSON and import it | M0-17, M0-19 |
| M0-21 | `docs/` tree + ADRs 0001–0013 seeded from [§3](#3-decision-log) | — |
| M0-22 | CI: typecheck, lint, Node unit tests, `npm audit`, **bundle grep guard** | M0-18 |
| M0-23 | `/dev/components` gallery route | M0-03 |

### M1 — Invites & auth · 1.5 weeks

| ID | Task |
|---|---|
| M1-01 | Supabase Auth config: email + password, **signup disabled** |
| M1-02 | `invitations` server actions: create, bulk create, revoke, resend |
| M1-03 | Resend integration + invite email template |
| M1-04 | SPF / DKIM / DMARC on the sending domain — *invite in spam = enrolment blocked* |
| M1-05 | Accept-invitation screen + server-side token verification (expired/used/revoked dead ends) |
| M1-06 | Set-password screen + strength check |
| M1-07 | Set-PIN screen + device binding into `user_devices` |
| M1-08 | Login screen: password path + PIN fast path (PIN offered only on a known device) |
| M1-09 | Lockout on password and PIN; `locked_until` handling |
| M1-10 | Durable Object rate limiter + `lib/security/rate-limit.ts` |
| M1-11 | Turnstile on login and accept-invite |
| M1-12 | Session cookies + single-active-session enforcement + concurrent-login flag |
| M1-13 | `lib/rbac.ts` + route guards; the independent second gate over RLS |
| M1-14 | Device list + revoke (server side; UI lands in M4-06) |

### M2 — Student core, Listening · 2.5 weeks

| ID | Task |
|---|---|
| M2-01 | Student app shell — bottom tabs on mobile, top bar on desktop, max 4 labelled items |
| M2-02 | Student Home (03) — one "Next up" card, plan-expiry banner, three tiles, last band |
| M2-03 | My Tests (04) — To do / Practice / Done, with the *reason* a locked item is locked |
| M2-04 | Assignment eligibility resolver — windows, attempt limits, plan validity, per-student unlocks |
| M2-05 | Pre-test instructions (05) + headphone check with "Play test sound" |
| M2-06 | Audio preload + Cache API + **owner-bound purge service worker** ([§12](#12-audio-caching-d8--d10)) |
| M2-07 | Attempt lifecycle server actions: start, resume, autosave, submit, expire ([§7](#7-server-authority-d6)) |
| M2-08 | **Server-authoritative timer** + countdown component with the 5-min / 1-min states |
| M2-09 | Question navigator + flag-for-review |
| M2-10 | Widget `text_gap` + containers `form`, `note`, `table`, `flow_chart`, `sentence`, `plain` |
| M2-11 | Widget `radio` |
| M2-12 | Widget `checkbox_n` with the "1 of 2 chosen" counter |
| M2-13 | Widget `dropdown_bank` (Listening `matching`) |
| M2-14 | Widget `image_label` + asset signing (`plan_map_diagram_labelling`) |
| M2-15 | Listening player shell (06) — sticky bar, single-play audio, section navigation that never re-requests |
| M2-16 | Submit confirmation modal (08) — unanswered questions as clickable chips |
| M2-17 | Scoring on submit + band lookup + `section_scores` |
| M2-18 | Result screen (09) — band hero, raw score, section bars, held-for-release variant ("Results on Mon 9:00 AM" when scheduled, "Your teacher will share results" when manual) |
| M2-19 | Crash-recovery E2E: kill the browser mid-test, resume with correct server time |

### M3 — Reading player · 1.5 weeks

| ID | Task |
|---|---|
| M3-01 | Reading player shell (07) — split view, draggable divider, tablet Passage/Questions toggle |
| M3-02 | Multi-passage section rendering (`passages[]`) + sanitised HTML |
| M3-03 | Widget `segmented_3` — serves `identifying_information` and `identifying_views_claims` |
| M3-04 | `matching_headings` |
| M3-05 | `matching_features` |
| M3-06 | `matching_information` |
| M3-07 | `matching_sentence_endings` |
| M3-08 | `summary_completion` + optional word bank |
| M3-09 | `diagram_label_completion` for Reading |
| M3-10 | Academic vs GT variant gating in the player and authoring UI |
| M3-11 | Passage highlight + note (right-click menu) |

### M4 — Review, progress, practice, profile · 1 week

| ID | Task |
|---|---|
| M4-01 | Review my mistakes (10) + release gating ([§7](#7-server-authority-d6)) |
| M4-02 | Transcript rendering + "Play this part" jump to timestamp in the single audio file |
| M4-03 | My Progress (11) — band over time, accuracy by question type, plain-English advice |
| M4-04 | Practice at home (12) — library of `kind = practice` sets grouped **by question type**, difficulty filter, attempt counts |
| M4-05 | Practice mode: per-question instant feedback as a server round-trip (one verdict, never the key) |
| M4-06 | Profile (13) — plan validity bar, change password, change PIN, **device list + revoke**, log out |

### M5 — Admin essentials · 1.5 weeks

| ID | Task |
|---|---|
| M5-01 | Admin shell + grouped sidebar |
| M5-02 | Admin overview (20) — four stat cards, expiring-soon table, recent activity |
| M5-03 | Students list (21) — search, filters, multi-select, sticky bulk bar |
| M5-04 | Invite student + **bulk invite via CSV** (22) — column mapping preview, per-row errors |
| M5-05 | Student detail drawer (23) — plan timeline, batches, attempts, reset PIN, change email, audit trail |
| M5-06 | Plans & validity workqueue (24) — grouped by expiry, bulk extend with reason and confirm dialog |
| M5-07 | Batches (25) |
| M5-08 | Test library (26) — filters by skill, variant, difficulty, status |
| M5-09 | Answer key editor (27) — 40-row grid, keyboard-first, autosave indicator, "34 of 40 entered" |

### M6 — Teacher · 1.5 weeks

| ID | Task |
|---|---|
| M6-01 | Teacher dashboard (14) |
| M6-02 | Batch view (15) — roster with last band, attempts, expiry pills |
| M6-03 | Assign a test (16) — 3-step inline flow, live selected count, **result release choice (right away / on a date / when I release — default)**, plain-English summary |
| M6-04 | Results & release (18) — attempts table, multi-select release, change a scheduled release or release now |
| M6-05 | Mark override + note ([§6](#6-database--erd-and-table-design) `answers.overridden_by`) |
| M6-06 | Class analytics (19) — band distribution, most-missed questions, weakest types |

### M7 — Live session monitor · 0.5 weeks

| ID | Task |
|---|---|
| M7-01 | Live-monitor endpoint — one aggregated query per session, polled every 10 s by staff screens (no Realtime — §4) |
| M7-02 | Live session monitor (17) — student grid, status, time left, answered count, "last updated" |
| M7-03 | Invigilator actions: +5 minutes, force submit, unlock — all server-side |

### M8 — Test-authoring MCP · 1 week

*Parallelisable — can start once M0-17 lands.*

| ID | Task |
|---|---|
| M8-01 | MCP server scaffold + scoped-credential auth tied to a real staff user |
| M8-02 | `validate_test`, `create_test`, `update_test` |
| M8-03 | `set_answer_key` |
| M8-04 | `request_audio_upload`, `request_asset_upload` |
| M8-05 | `list_tests`, `get_test` (answers withheld unless staff) |
| M8-06 | `publish_test` + completeness check |
| M8-07 | `docs/test-authoring.md` MCP guide + a worked authoring session |

### M9 — Hardening & go-live · 1.5 weeks

| ID | Task |
|---|---|
| M9-01 | Anti-cheat flags — tab switches, blocked paste, concurrent login; surfaced on results |
| M9-02 | Audit log screen (29) |
| M9-03 | Users & roles (28) — role permission matrix |
| M9-04 | Error / edge screens (30) — *"Your answers are saved. Reconnecting…"* |
| M9-05 | Load test at **200** concurrent attempts, against a throwaway free Supabase project — first run as soon as M2-07 lands |
| M9-06 | Nightly `supabase db dump` → private R2 (Free has no backups) + **a restore drill that actually restores**. Must exist before the first real student. |
| M9-07 | Full `/security-review` pass |
| M9-08 | DPDP retention policy + deletion path |
| M9-09 | Documentation completeness pass against [§16](#16-documentation-and-code-organisation-d13) |

---

## 19. Verification

Every rule in [§7](#7-server-authority-d6) has a test here. These are the checks that must pass before go-live.

### Server authority

| # | Check | Expected |
|---|---|---|
| V1 | Kill the browser mid-test, reopen | Attempt resumes with the **server-computed** remaining time |
| V2 | Change the OS clock; override `Date` in devtools | Countdown re-syncs on next autosave; `expires_at` unaffected |
| V3 | Let the timer run out with the tab closed | Attempt is `expired` and scored on next touch |
| V4 | Replay a captured autosave request | Rejected; prior answer intact (`revision` guard) |
| V5 | POST a score / band / time-taken directly | Rejected — no endpoint accepts them |

### Answer-key containment

| # | Check | Expected |
|---|---|---|
| V6 | Inspect every network response during an `in_progress` mock | No correct answer, no `is_correct`, no `key.json` path |
| V7 | `grep` the production client bundle for scoring logic and R2 key paths | Zero hits — **CI-enforced** (M0-22) |
| V8 | Request a signed URL for `key.json` | Refused under every condition |
| V9 | Request the transcript before results are released | Refused |

### Data isolation

| # | Check | Expected |
|---|---|---|
| V10 | As student A, request student B's attempt / profile / result by ID | 404 at the **route layer** |
| V11 | Same, with the route guard bypassed | Empty at the **RLS layer** — two independent gates |
| V12 | Query any table with no matching policy | Returns nothing (default-deny, M0-11) |

### Audio

| # | Check | Expected |
|---|---|---|
| V13 | Move through all four sections mid-test | Audio never seeks, pauses, restarts or re-requests (D8) |
| V14 | Student A caches audio; student B logs in on the same machine | Local cache purged **before render**; R2 object intact (D10) |
| V15 | Start a mock before audio finishes downloading | Timer does not start |

### Accounts

| # | Check | Expected |
|---|---|---|
| V16 | Hit any plausible signup URL directly | No such route (D9) |
| V17 | Try PIN login from an unrecognised device | PIN screen never offered; password required |
| V18 | Reuse an accepted or revoked invite token | Refused with a plain-language message |
| V19 | Accept an invite granting a role above the inviter's | Refused |

### Content and MCP

| # | Check | Expected |
|---|---|---|
| V20 | Author one test per variant exercising all 18 canonical types | Each renders, scores and reports correctly |
| V21 | Run the MCP with a student-scoped credential | Every authoring tool refused (D11) |
| V22 | `publish_test` with 39 of 40 keys | Blocked by the completeness check |
| V23 | Submit a passage containing a `<script>` tag | Stripped on write **and** on render |

---

## 20. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| 200 students downloading audio on lab wifi | Session collapses | R2 + 48–64 kbps mono + preload on a pre-test screen that opens early; owner-bound cache ([§12](#12-audio-caching-d8--d10)); LAN mini-PC fallback (~₹12,000) |
| **A whole lab logging in at once** | "Too many requests" at the door — Supabase Auth limits per IP | Raised sign-in limit, IP forwarding, long-enough JWT, local `getClaims()`, early opening ([§4](#free-plans-200-students-at-once)) |
| **Workers free daily cap (100,000) reached** | Every page shows error 1027 until 05:30 IST — possibly mid-test | ~120 requests per student per test; count requests in the load test (M9-05); watch the daily count in the Cloudflare dashboard; Workers Paid ($5/month) if real usage approaches the cap |
| Power or browser crash mid-mock | Lost attempt, angry student | Save-on-change autosave + 60 s heartbeat + server-held clock. **Build in M2, not M9** — power cuts in Indian labs are a *when*, not an *if* |
| **Email deliverability** | **Invite-only means an invite in spam blocks enrolment entirely** | SPF/DKIM/DMARC in M1-04, not later. Monitor bounce rate. |
| Content-entry backlog | A platform with nothing to test on | The MCP (M8) and the answer-key editor (M5-09) exist precisely for this |
| **Question-type breadth** | 18 canonical types across 6 widgets is the largest single chunk of player work | Most likely source of slippage in M2/M3. Widgets are shared deliberately. |
| OpenNext adapter friction on Next 16 | Build or runtime surprises | Keep business logic in Route Handlers and Server Actions; avoid `@vercel/*` and Node middleware, so a move to Vercel Pro stays a one-day migration |
| Content/key drift vs. scored attempts | Historical results become unexplainable | `content_version` on `tests` **and** `attempts`; versioned R2 paths |
| Free-tier limit hit mid-session | Outage during a live test | Design to the budget in [§4](#free-plans-200-students-at-once); prove it with the 200-student load test (M9-05). The user chose not to set a usage alert. |
| **Supabase Free has no backups** | Results lost on a disk failure | Nightly `db dump` to R2 + restore drill (M9-06), before the first real student |
| **Free project paused after a quiet week** | Logins fail after a holiday | Daily use; a daily scheduled request over long breaks; Resume in the dashboard — steps in `docs/runbook.md` |
| **500 MB database cap** | Writes restricted once exceeded | Lean `answers`; archive old per-question detail to R2 before 400 MB |
| Student reuses a mock paper at home | Burns the paper | `tests.kind` — mock, class and practice are separate pools; the practice library only lists `practice`. Staff may move a paper into practice (M10-17, the user's choice 2026-10-12): the confirm warns when a published, already-set paper would become visible at home, and question-type drills never leave practice |
| PIN or password sharing | Cheating | One active session; device binding; concurrent-login flag |
| Region chosen wrong | Full migration | ⚠️ M0-04 — `ap-south-1`, **cannot be changed after creation** |

### Residual risks — see [§8](#8-security--threat-model-and-controls-d7)

Screen photography · a second device · an impersonator · a shared password used off-site · a browser extension reading the DOM. **These are flagged and invigilated, not prevented.** Do not tell the institute otherwise.
