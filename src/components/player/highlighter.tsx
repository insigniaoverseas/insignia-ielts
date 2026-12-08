"use client";

import { createContext, memo, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { BLOCK_ATTR, MARK_ATTR, paint, selectedSpans } from "@/lib/highlight-dom";
import {
	addSpan,
	isCovered,
	loadHighlights,
	removeSpan,
	saveHighlights,
	type HighlightMap,
	type Span,
} from "@/lib/highlights";

/**
 * Passage highlighting in the player (M3-11).
 *
 * The student selects words and a **Highlight** button appears just below
 * them; tapping a highlight offers **Remove highlight**. Right-click opens
 * the same button at the cursor, as the real computer-delivered test does.
 * Works with a mouse, a finger and a stylus; nothing to learn first.
 *
 * Three parts:
 * - {@link HighlightProvider} holds one attempt's highlights and, for a real
 *   attempt, keeps them in `localStorage` so a reload doesn't lose them.
 * - {@link HighlightableHtml} draws one block of sanitised HTML and paints its
 *   highlights. Only these blocks can be highlighted.
 * - The floating button, rendered once by the provider.
 *
 * Nothing here talks to the server: highlights are the student's own
 * scribbles, and never leave the browser.
 */

type Listener = () => void;

/** One attempt's highlights, with a subscription per block so only that block repaints. */
class HighlightStore {
	private map: HighlightMap;
	private readonly listeners = new Map<string, Set<Listener>>();

	constructor(
		private readonly attemptId: string,
		private readonly persist: boolean,
	) {
		this.map = persist && typeof window !== "undefined" ? loadHighlights(attemptId) : {};
	}

	get(blockId: string): readonly Span[] {
		return this.map[blockId] ?? [];
	}

	update(changes: { blockId: string; spans: Span[] }[]): void {
		for (const { blockId, spans } of changes) this.map = { ...this.map, [blockId]: spans };
		if (this.persist) saveHighlights(this.attemptId, this.map);
		for (const { blockId } of changes) this.listeners.get(blockId)?.forEach((fn) => fn());
	}

	subscribe(blockId: string, fn: Listener): () => void {
		let set = this.listeners.get(blockId);
		if (!set) this.listeners.set(blockId, (set = new Set()));
		set.add(fn);
		return () => set.delete(fn);
	}
}

const HighlightContext = createContext<HighlightStore | null>(null);

/**
 * Turns highlighting on for everything inside it.
 *
 * @param attemptId - Whose highlights these are. Another attempt's stored highlights are ignored.
 * @param persist - Keep them in `localStorage` across reloads. Off for the
 *   staff preview, which is not an attempt and saves nothing.
 */
export function HighlightProvider({
	attemptId,
	persist,
	children,
}: {
	attemptId: string;
	persist: boolean;
	children: React.ReactNode;
}) {
	const [store] = useState(() => new HighlightStore(attemptId, persist));
	return (
		<HighlightContext.Provider value={store}>
			{children}
			<HighlightMenu store={store} />
		</HighlightContext.Provider>
	);
}

/**
 * One block of **server-sanitised** HTML that can be highlighted: a passage,
 * a group's instructions, a question's prompt.
 *
 * Memoised, so React never re-renders it — and so never resets the HTML and
 * wipes the marks — while the student answers questions around it. When the
 * HTML itself changes, it is painted again.
 *
 * Outside a {@link HighlightProvider} (the Review screen) it is plain HTML.
 *
 * @param blockId - Stable for the attempt: `p:<section>:<index>` for a
 *   passage, `i:<groupId>` for instructions, `q:<questionId>` for a prompt.
 */
export const HighlightableHtml = memo(function HighlightableHtml({
	blockId,
	html,
	as = "div",
	className,
}: {
	blockId: string;
	html: string;
	as?: "div" | "span";
	className?: string;
}) {
	const store = useContext(HighlightContext);
	// One ref fits either tag.
	const ref = useRef<HTMLDivElement & HTMLSpanElement>(null);

	// Layout effect: paint before the browser draws, so a section never
	// flashes un-highlighted when the student moves back to it.
	useLayoutEffect(() => {
		const el = ref.current;
		if (!el || !store) return;
		paint(el, store.get(blockId));
		return store.subscribe(blockId, () => paint(el, store.get(blockId)));
	}, [store, blockId, html]);

	const props = {
		className,
		[BLOCK_ATTR]: store ? blockId : undefined,
		dangerouslySetInnerHTML: { __html: html },
	};
	return as === "span" ? <span ref={ref} {...props} /> : <div ref={ref} {...props} />;
});

/** What the floating button will do, and where it sits. */
type Menu = {
	action: "add" | "remove";
	targets: { blockId: string; span: Span }[];
	x: number;
	y: number;
	/** Opened by tapping a highlight rather than by selecting text. */
	fromMark: boolean;
};

/** Room between the selection and the button. */
const GAP = 12;
/** Pause after the selection stops changing before the button appears (touch handles). */
const SETTLE_MS = 200;

/**
 * The floating "Highlight" / "Remove highlight" button.
 *
 * Shown under the end of the selection (below, because phones put their own
 * Copy menu above it) or under the tapped highlight. It remembers what it was
 * opened for, so a phone clearing the selection as the button is tapped
 * doesn't lose the highlight.
 */
function HighlightMenu({ store }: { store: HighlightStore }) {
	const [menu, setMenu] = useState<Menu | null>(null);
	/** The same, readable at once by the next event — before React re-renders. */
	const menuRef = useRef<Menu | null>(null);
	const buttonRef = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		let mouseDown = false;
		const open = (next: Menu | null) => {
			menuRef.current = next;
			setMenu(next);
		};
		let timer: ReturnType<typeof setTimeout> | undefined;

		/** What the current selection would highlight, or null if it is nothing highlightable. */
		function fromSelection(at?: { x: number; y: number }): Menu | null {
			const sel = window.getSelection();
			if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
			const range = sel.getRangeAt(0);
			const targets = selectedSpans(range);
			if (targets.length === 0) return null;
			const covered = targets.every((t) => isCovered(store.get(t.blockId), t.span));
			const pos = at ?? below(range);
			return { action: covered ? "remove" : "add", targets, ...pos, fromMark: false };
		}

		function showSelection() {
			clearTimeout(timer);
			if (menuRef.current?.fromMark) return;
			open(fromSelection());
		}

		function onSelectionChange() {
			if (mouseDown) return; // Wait for the drag to finish.
			clearTimeout(timer);
			timer = setTimeout(showSelection, SETTLE_MS);
		}

		function onPointerDown(e: PointerEvent) {
			if (buttonRef.current?.contains(e.target as Node)) return;
			if (e.pointerType === "mouse" && e.button === 0) mouseDown = true;
			if (menuRef.current?.fromMark) open(null);
		}

		function onPointerUp(e: PointerEvent) {
			if (buttonRef.current?.contains(e.target as Node)) return;
			if (mouseDown) {
				mouseDown = false;
				// Let the click settle the selection first.
				setTimeout(showSelection, 0);
			}
		}

		function onClick(e: MouseEvent) {
			const mark = (e.target as Element | null)?.closest?.(`mark[${MARK_ATTR}]`);
			const sel = window.getSelection();
			if (!mark || (sel && !sel.isCollapsed)) return;
			const opened = fromMark(mark as HTMLElement, e.clientX, e.clientY);
			if (opened) open(opened);
		}

		function onContextMenu(e: MouseEvent) {
			const target = e.target as Element | null;
			if (!target?.closest?.(`[${BLOCK_ATTR}]`)) return;
			const at = { x: e.clientX, y: e.clientY + GAP };
			const opened =
				fromSelection(at) ??
				(target.closest(`mark[${MARK_ATTR}]`) ? fromMark(target.closest(`mark[${MARK_ATTR}]`) as HTMLElement, e.clientX, e.clientY) : null);
			if (!opened) return; // Nothing to offer: leave the browser's own menu alone.
			e.preventDefault();
			clearTimeout(timer);
			open(opened);
		}

		function onScroll() {
			// The panes scroll on their own; follow the selection, or let a mark's button go.
			if (!menuRef.current) return;
			if (menuRef.current.fromMark) open(null);
			else open(fromSelection());
		}

		function onKeyDown(e: KeyboardEvent) {
			if (e.key === "Escape") open(null);
		}

		document.addEventListener("selectionchange", onSelectionChange);
		document.addEventListener("pointerdown", onPointerDown, true);
		document.addEventListener("pointerup", onPointerUp, true);
		document.addEventListener("click", onClick);
		document.addEventListener("contextmenu", onContextMenu);
		document.addEventListener("scroll", onScroll, true);
		document.addEventListener("keydown", onKeyDown);
		window.addEventListener("resize", onScroll);
		return () => {
			clearTimeout(timer);
			document.removeEventListener("selectionchange", onSelectionChange);
			document.removeEventListener("pointerdown", onPointerDown, true);
			document.removeEventListener("pointerup", onPointerUp, true);
			document.removeEventListener("click", onClick);
			document.removeEventListener("contextmenu", onContextMenu);
			document.removeEventListener("scroll", onScroll, true);
			document.removeEventListener("keydown", onKeyDown);
			window.removeEventListener("resize", onScroll);
		};
	}, [store]);

	function apply() {
		if (!menu) return;
		store.update(
			menu.targets.map(({ blockId, span }) => ({
				blockId,
				spans: menu.action === "add" ? addSpan(store.get(blockId), span) : removeSpan(store.get(blockId), span),
			})),
		);
		menuRef.current = null;
		setMenu(null);
		window.getSelection()?.removeAllRanges();
	}

	if (!menu) return null;
	return createPortal(
		<button
			ref={buttonRef}
			type="button"
			// Keep the selection (and the student's place) while the button is pressed.
			onPointerDown={(e) => e.preventDefault()}
			onMouseDown={(e) => e.preventDefault()}
			onClick={apply}
			style={{ left: menu.x, top: menu.y }}
			// Dark, so it can't be mistaken for passage text on the white card.
			className="fixed z-50 min-h-touch -translate-x-1/2 cursor-pointer rounded-control bg-ink px-5 text-body font-semibold text-surface shadow-soft hover:bg-ink-2"
		>
			{menu.action === "add" ? "Highlight" : "Remove highlight"}
		</button>,
		document.body,
	);
}

/** A "Remove highlight" menu for the whole highlight a tapped mark belongs to. */
function fromMark(mark: HTMLElement, x: number, y: number): Menu | null {
	const blockId = mark.closest(`[${BLOCK_ATTR}]`)?.getAttribute(BLOCK_ATTR);
	const start = Number(mark.dataset.hlStart);
	const end = Number(mark.dataset.hlEnd);
	if (!blockId || !Number.isInteger(start) || !Number.isInteger(end)) return null;
	// Under the line that was tapped, not under the whole (perhaps multi-line) mark.
	const line = [...mark.getClientRects()].find((r) => y >= r.top && y <= r.bottom) ?? mark.getBoundingClientRect();
	return { action: "remove", targets: [{ blockId, span: [start, end] }], ...clamp(x, line.bottom + GAP), fromMark: true };
}

/** Just below where the selection ends, kept on screen. */
function below(range: Range): { x: number; y: number } {
	const rects = range.getClientRects();
	const last = rects[rects.length - 1] ?? range.getBoundingClientRect();
	return clamp(last.left + last.width / 2, last.bottom + GAP);
}

/** Keeps the button inside the window, whatever the selection's position. */
function clamp(x: number, y: number): { x: number; y: number } {
	const margin = 96; // Half the widest label, plus breathing room.
	return {
		x: Math.min(Math.max(x, margin), window.innerWidth - margin),
		y: Math.min(Math.max(y, 8), window.innerHeight - 64),
	};
}
