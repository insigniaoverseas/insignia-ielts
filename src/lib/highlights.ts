/**
 * Passage highlights (M3-11) — the pure part: spans, merging, and the stored
 * form. No DOM here, so it is unit-tested in Node; the DOM half is
 * `highlight-dom.ts`.
 *
 * A highlight is a stretch of one block's text, `[start, end)` in characters
 * of that block's `textContent`. A block is one piece of server-sanitised HTML
 * the player draws: a passage, a group's instructions, a question's prompt.
 * Its text never changes during an attempt (the attempt is pinned to one
 * version of the test), so character offsets are stable — and they are only
 * numbers, so what is stored can never carry markup.
 *
 * Highlights live in this browser only: no table, no Server Action, no
 * request. They survive a reload (`localStorage`, one attempt at a time) and
 * are cleared on submit, on sign-out and on the sign-in screen.
 */

/** A highlighted stretch of one block's text: `[start, end)` in characters. */
export type Span = readonly [start: number, end: number];

/** Block id → its highlights, sorted and never overlapping. */
export type HighlightMap = Record<string, Span[]>;

/** Where the current attempt's highlights are kept in `localStorage`. */
export const HIGHLIGHT_STORAGE_KEY = "insignia-highlights-v1";

/** Generous ceilings, so a tampered or corrupt entry can't make the player do unbounded work. */
const MAX_BLOCKS = 1000;
const MAX_SPANS_PER_BLOCK = 500;
const MAX_OFFSET = 1_000_000;
const BLOCK_ID = /^[a-z]:[A-Za-z0-9:_-]{1,120}$/;

/**
 * Adds a span, merging it with any it overlaps or touches, so a block never
 * holds two highlights side by side (and the DOM never nests marks).
 *
 * @returns A new sorted list; `spans` is not changed.
 */
export function addSpan(spans: readonly Span[], span: Span): Span[] {
	let [start, end] = span;
	if (!(end > start)) return [...spans];
	const out: Span[] = [];
	for (const [s, e] of spans) {
		if (e < start || s > end) out.push([s, e]);
		else {
			start = Math.min(start, s);
			end = Math.max(end, e);
		}
	}
	out.push([start, end]);
	return out.sort((a, b) => a[0] - b[0]);
}

/**
 * Removes a stretch of text from the highlights. Whatever of a highlight lies
 * outside the stretch stays highlighted.
 *
 * @returns A new sorted list; `spans` is not changed.
 */
export function removeSpan(spans: readonly Span[], span: Span): Span[] {
	const [start, end] = span;
	if (!(end > start)) return [...spans];
	const out: Span[] = [];
	for (const [s, e] of spans) {
		if (e <= start || s >= end) {
			out.push([s, e]);
			continue;
		}
		if (s < start) out.push([s, start]);
		if (e > end) out.push([end, e]);
	}
	return out;
}

/** True when every character of `span` is already highlighted. */
export function isCovered(spans: readonly Span[], span: Span): boolean {
	const [start, end] = span;
	return spans.some(([s, e]) => s <= start && e >= end);
}

/**
 * Keeps only the spans that fit inside a block's text. A stored span that
 * runs past the end is dropped whole rather than clipped to something the
 * student never highlighted.
 */
export function fitSpans(spans: readonly Span[], textLength: number): Span[] {
	return spans.filter(([s, e]) => s >= 0 && e <= textLength && e > s);
}

/**
 * Reads the stored highlights for one attempt.
 *
 * Anything unexpected — another attempt's highlights, broken JSON, a span
 * that isn't two whole numbers in order, an odd block id — is dropped rather
 * than trusted. The result is always safe to paint.
 *
 * @param raw - The `localStorage` value, or `null` when there is none.
 * @param attemptId - The attempt on screen. Another attempt's entry reads as empty.
 */
export function parseHighlights(raw: string | null, attemptId: string): HighlightMap {
	if (!raw) return {};
	let data: unknown;
	try {
		data = JSON.parse(raw);
	} catch {
		return {};
	}
	if (!isRecord(data) || data.attemptId !== attemptId || !isRecord(data.blocks)) return {};

	const out: HighlightMap = {};
	let blocks = 0;
	for (const [id, list] of Object.entries(data.blocks)) {
		if (blocks >= MAX_BLOCKS) break;
		if (!BLOCK_ID.test(id) || !Array.isArray(list)) continue;
		let spans: Span[] = [];
		for (const item of list.slice(0, MAX_SPANS_PER_BLOCK)) {
			if (!Array.isArray(item) || item.length !== 2) continue;
			const [s, e] = item;
			if (!Number.isInteger(s) || !Number.isInteger(e) || s < 0 || e > MAX_OFFSET || e <= s) continue;
			spans = addSpan(spans, [s, e]);
		}
		if (spans.length > 0) {
			out[id] = spans;
			blocks++;
		}
	}
	return out;
}

/** The stored form of one attempt's highlights. Blocks with none are left out. */
export function serializeHighlights(attemptId: string, map: HighlightMap): string {
	const blocks: Record<string, Span[]> = {};
	for (const [id, spans] of Object.entries(map)) if (spans.length > 0) blocks[id] = spans;
	return JSON.stringify({ attemptId, blocks });
}

/** Reads this attempt's highlights from `localStorage`; empty when storage is unavailable. */
export function loadHighlights(attemptId: string): HighlightMap {
	try {
		return parseHighlights(localStorage.getItem(HIGHLIGHT_STORAGE_KEY), attemptId);
	} catch {
		return {};
	}
}

/**
 * Saves this attempt's highlights, replacing any other attempt's. A full or
 * blocked storage (a private window) is ignored: highlights then last until
 * the page is reloaded, which is all a highlight needs.
 */
export function saveHighlights(attemptId: string, map: HighlightMap): void {
	try {
		localStorage.setItem(HIGHLIGHT_STORAGE_KEY, serializeHighlights(attemptId, map));
	} catch {
		// Nothing to do: the highlights still work for this page load.
	}
}

/**
 * Forgets every stored highlight. Called on submit, on sign-out and on the
 * sign-in screen, so the next student on a shared machine starts clean.
 */
export function clearHighlights(): void {
	try {
		localStorage.removeItem(HIGHLIGHT_STORAGE_KEY);
	} catch {
		// Storage unavailable: there is nothing stored to clear.
	}
}

function isRecord(v: unknown): v is Record<string, unknown> {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
