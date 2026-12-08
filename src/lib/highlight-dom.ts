import { fitSpans, type Span } from "./highlights.ts";

/**
 * Passage highlights (M3-11) — the DOM half: turning a selection into spans,
 * and spans into `<mark>` elements.
 *
 * Marks are made with `document.createElement` and wrap text nodes that are
 * already there. No HTML string is ever built or parsed, so the server's
 * sanitising of the passage (non-negotiable #8) is untouched by highlighting.
 *
 * Only the inside of a block is ever changed, and a block is always an
 * element whose content React set with `dangerouslySetInnerHTML` — content
 * React never reconciles. Wrapping text React *does* manage would break it.
 */

/** Marks an element as a highlightable block; the value is its id. */
export const BLOCK_ATTR = "data-hl-block";
/** Marks a `<mark>` as ours, as opposed to one in the test's own HTML. */
export const MARK_ATTR = "data-hl";

/**
 * Elements whose neighbouring whitespace is layout, not text. A whitespace
 * node between two of them is never wrapped: a `<mark>` there would draw a
 * stray box between paragraphs, and inside a table it isn't even valid.
 */
const BLOCK_TAGS = new Set([
	"ADDRESS", "ARTICLE", "ASIDE", "BLOCKQUOTE", "BR", "CAPTION", "DD", "DIV", "DL", "DT",
	"FIGCAPTION", "FIGURE", "FOOTER", "H1", "H2", "H3", "H4", "H5", "H6", "HEADER", "HR",
	"LI", "OL", "P", "PRE", "SECTION", "TABLE", "TBODY", "TD", "TFOOT", "TH", "THEAD", "TR", "UL",
]);

/**
 * The part of `range` that falls inside `block`, as a span of the block's
 * text, with leading and trailing whitespace trimmed.
 *
 * @returns `null` when the range misses the block or covers only whitespace.
 */
export function spanInBlock(range: Range, block: Element): Span | null {
	if (!range.intersectsNode(block)) return null;
	const text = block.textContent ?? "";
	const whole = document.createRange();
	whole.selectNodeContents(block);

	let start = 0;
	let end = text.length;
	const before = document.createRange();
	before.setStart(block, 0);
	if (range.compareBoundaryPoints(Range.START_TO_START, whole) > 0) {
		before.setEnd(range.startContainer, range.startOffset);
		start = before.toString().length;
	}
	if (range.compareBoundaryPoints(Range.END_TO_END, whole) < 0) {
		before.setEnd(range.endContainer, range.endOffset);
		end = before.toString().length;
	}

	while (start < end && /\s/.test(text[start])) start++;
	while (end > start && /\s/.test(text[end - 1])) end--;
	return end > start ? [start, end] : null;
}

/**
 * Every highlightable block the range touches, with the part of it selected.
 *
 * @param root - Where to look for blocks; the whole document by default.
 */
export function selectedSpans(range: Range, root: ParentNode = document): { blockId: string; span: Span }[] {
	const out: { blockId: string; span: Span }[] = [];
	for (const block of root.querySelectorAll(`[${BLOCK_ATTR}]`)) {
		const blockId = block.getAttribute(BLOCK_ATTR);
		if (!blockId) continue;
		const span = spanInBlock(range, block);
		if (span) out.push({ blockId, span });
	}
	return out;
}

/** Takes away every mark this module added to `block`, leaving its text as it was. */
export function unpaint(block: Element): void {
	const marks = block.querySelectorAll(`mark[${MARK_ATTR}]`);
	if (marks.length === 0) return;
	for (const mark of marks) mark.replaceWith(...mark.childNodes);
	// Rejoin the text nodes painting split, so offsets count the same next time.
	block.normalize();
}

/**
 * Draws `spans` on `block` as `<mark>` elements, replacing whatever was drawn
 * before. Idempotent: painting the same spans twice leaves the same DOM.
 *
 * Each mark carries its whole highlight's start and end, so tapping any part
 * of a highlight that crosses a paragraph or a bold word removes all of it.
 */
export function paint(block: Element, spans: readonly Span[]): void {
	unpaint(block);
	const fitted = fitSpans(spans, block.textContent?.length ?? 0);
	if (fitted.length === 0) return;

	// Collect first: wrapping changes the tree a walker is walking.
	const nodes: Text[] = [];
	const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
	for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text);

	let pos = 0;
	for (const node of nodes) {
		const from = pos;
		const to = pos + node.data.length;
		pos = to;
		if (isLayoutWhitespace(node)) continue;

		// The pieces of this node to wrap, last first, so splitting the tail
		// never moves the offsets of the pieces still to come.
		const pieces = fitted
			.filter(([s, e]) => s < to && e > from)
			.map(([s, e]) => ({ a: Math.max(s, from) - from, b: Math.min(e, to) - from, s, e }))
			.reverse();
		for (const { a, b, s, e } of pieces) {
			if (b < node.data.length) node.splitText(b);
			const middle = a > 0 ? node.splitText(a) : node;
			const mark = document.createElement("mark");
			mark.setAttribute(MARK_ATTR, "");
			mark.dataset.hlStart = String(s);
			mark.dataset.hlEnd = String(e);
			// appendChild, not append: the Workers types redefine Element.append.
			middle.replaceWith(mark);
			mark.appendChild(middle);
		}
	}
}

/** Whitespace that only separates blocks (see {@link BLOCK_TAGS}). */
function isLayoutWhitespace(node: Text): boolean {
	if (/\S/.test(node.data)) return false;
	const sides = [node.previousSibling, node.nextSibling];
	return sides.some((s) => s === null || (s.nodeType === Node.ELEMENT_NODE && BLOCK_TAGS.has((s as Element).tagName)));
}
