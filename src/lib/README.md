# `lib`

Pure domain modules live at this level; integration-heavy areas use their own
subdirectory README.

## R2 storage

| File | Responsibility |
|---|---|
| `r2-keys.ts` | Pure server-generated key builders, strict key parser and attempt-scoped download policy. No credentials or runtime access. |
| `r2.ts` | `server-only` Cloudflare binding reads and five-minute S3-compatible presigned GET URLs via `aws4fetch`. |
| `test-content.ts` | Pure, strict parser for a test's private `content.json` and its mapping to the player's `AttemptSection[]`. Refuses a content file carrying an answer. Used by the staff preview; the student player will use it once M2-07 creates attempts. |

Rules from `MVP-1.md` §14 are code, not caller convention:

- `content.json` and `key.json` can only be read through `CONTENT_BUCKET`.
- `key.json` is never signable, under any condition.
- `content.json` is never signable; React Server Components render it.
- audio and assets must match the attempt's test id and content version.
- transcripts additionally require `submitted` plus released results.
- every URL expires after 300 seconds; callers cannot request a longer TTL.
- author-supplied names never become R2 path segments. Asset keys use a
  server-derived ordinal and a fixed image extension.

Presigning needs `CLOUDFLARE_ACCOUNT_ID`, `R2_ACCESS_KEY_ID` and
`R2_SECRET_ACCESS_KEY`. Only the latter two are secrets. The API token should
be scoped to object read access on the two project buckets. Never use the
account-wide Wrangler OAuth token for application signing.

## Scoring

`scoring.ts` is `server-only` and accepts the private, runtime-validated
`key.json` shape produced by the importer. It normalises Unicode/case/spacing,
honours only explicitly authored variants, enforces word limits (hyphenated
terms count as one), keeps plurals distinct, and emits one zero-or-one mark per
numbered question. Multi-answer controls can earn partial credit but never a
negative mark; invalid selection counts earn zero.

`bandFor()` receives the selected `band_scale_rows` from the caller. No IELTS
conversion chart lives in application code. A `NULL` band row becomes
`belowBand`, derived from that scale's lowest numeric band.

The scorer returns domain data only. M2-17 will persist its per-question marks,
section totals and attempt total together with submission in one database RPC.
Never import this module into a Client Component; `server-only` blocks it and
the production bundle guard also searches for its exported function names.

## Student auto-refresh

| File | Purpose |
| --- | --- |
| `refresh-policy.ts` | Pure rules for when the student, teacher and admin apps re-read their data and re-check the session: every 60 s while someone is using a visible tab, and at once on the first touch after being idle. Applied by `AutoRefresh` (`components/auto-refresh.tsx`); unit-tested. |

## Staff layout bundles

| File | Purpose |
| --- | --- |
| `bundle-slots.ts` | Pure rule: a sidebar page's data goes to the browser only if the person holds that page's permission; otherwise the slot is `forbidden` and carries nothing. Unit-tested. |
| `staff-filters.ts` | Pure Students search/batch/status and Audit action filters, run in the browser over the admin bundle. Unit-tested. |
| `queries/staff-bundles.ts` | `server-only`. Starts every sidebar loader alongside the layout's guard (one round trip), then applies `bundle-slots.ts`. |

## Passage highlights (M3-11)

| File | Purpose |
| --- | --- |
| `highlights.ts` | Pure: a highlight is `[start, end)` in one block's text. Merge, remove, "already highlighted?", and the `localStorage` form — read defensively, so a tampered entry can only ever paint nothing. Unit-tested. |
| `highlight-dom.ts` | Browser-only: a selection → spans, and spans → `<mark data-hl>` elements made with `createElement` around existing text. Never builds HTML, so the sanitised passage stays sanitised. Proven in `tests/e2e/highlight.spec.ts`. |
