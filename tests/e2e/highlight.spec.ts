import { expect, test, type Page } from "@playwright/test";

/**
 * Passage highlighting in the Reading player (M3-11), against `/dev/player` —
 * the real player with demo content, no sign-in, nothing written anywhere.
 *
 * `/dev/player` only exists in development, so against a production URL
 * every check here is skipped.
 */

const PASSAGE = '[data-hl-block="p:1:0"]';
const marks = (page: Page, block = PASSAGE) => page.locator(`${block} mark[data-hl]`);

/**
 * Selects inside `block` with the Selection API — the way a phone's selection
 * handles do, with no mouse involved. From the first `from` to the end of the
 * first `to` after it (or of `from` itself).
 */
async function select(page: Page, block: string, from: string, to?: string) {
	await page.evaluate(
		({ block, from, to }) => {
			const root = document.querySelector(block);
			if (!root) throw new Error(`no block ${block}`);
			const text = root.textContent ?? "";
			const start = text.indexOf(from);
			if (start < 0) throw new Error(`"${from}" not in ${block}`);
			const toAt = to === undefined ? start : text.indexOf(to, start);
			if (toAt < 0) throw new Error(`"${to}" not in ${block}`);
			const end = toAt + (to ?? from).length;
			const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
			const range = document.createRange();
			let pos = 0;
			for (let n = walker.nextNode(); n; n = walker.nextNode()) {
				const len = (n as Text).data.length;
				if (pos <= start && start < pos + len) range.setStart(n, start - pos);
				if (pos < end && end <= pos + len) range.setEnd(n, end - pos);
				pos += len;
			}
			const sel = window.getSelection()!;
			sel.removeAllRanges();
			sel.addRange(range);
		},
		{ block, from, to },
	);
}

const highlightButton = (page: Page) => page.getByRole("button", { name: "Highlight", exact: true });
const removeButton = (page: Page) => page.getByRole("button", { name: "Remove highlight" });

test.beforeEach(async ({ page }) => {
	const res = await page.goto("/dev/player");
	test.skip(res?.status() === 404, "/dev/player only exists in development");
	await page.evaluate(() => localStorage.clear());
	await page.reload();
	await expect(page.locator(PASSAGE)).toBeVisible();
});

test("selecting words shows Highlight; tapping it paints them", async ({ page }) => {
	await select(page, PASSAGE, "ignored the river");
	await highlightButton(page).click();

	await expect(marks(page)).toHaveText(["ignored the river"]);
	await expect(highlightButton(page)).toBeHidden();
	// The selection is gone, so the next tap starts fresh.
	expect(await page.evaluate(() => window.getSelection()?.isCollapsed)).toBe(true);
});

test("a double-click with the mouse works the same", async ({ page }) => {
	await page.locator(PASSAGE).getByText("schoolteacher", { exact: false }).dblclick({ position: { x: 60, y: 10 } });
	const selected = await page.evaluate(() => window.getSelection()?.toString().trim());
	expect(selected).toBeTruthy();
	await highlightButton(page).click();
	await expect(marks(page)).toHaveText([selected!]);
});

test("a highlight can cross bold text and paragraphs, and stays one highlight", async ({ page }) => {
	await select(page, PASSAGE, "brown and shallow");
	await highlightButton(page).click();
	await select(page, PASSAGE, "worth watching.");
	await highlightButton(page).click();
	// Out of the <strong>, over both highlights and into paragraph B.
	await select(page, PASSAGE, "shallow", "That changed");
	await highlightButton(page).click();

	const starts = await marks(page).evaluateAll((ms) => [...new Set(ms.map((m) => (m as HTMLElement).dataset.hlStart))]);
	expect(starts).toHaveLength(1);
	await expect(page.locator(`${PASSAGE} p[data-label="A"] strong mark[data-hl]`)).toHaveCount(1);
	await expect(page.locator(`${PASSAGE} p[data-label="B"] mark[data-hl]`)).toHaveText(["That changed"]);
	// No stray mark between the paragraphs.
	expect(await page.locator(`${PASSAGE} > mark`).count()).toBe(0);
});

test("tapping a highlight offers Remove highlight, which removes all of it", async ({ page }) => {
	await select(page, PASSAGE, "most useful record");
	await highlightButton(page).click();
	await marks(page).first().click();
	await removeButton(page).click();

	await expect(marks(page)).toHaveCount(0);
	// The passage's text is exactly as it was.
	await expect(page.locator(`${PASSAGE} p[data-label="B"]`)).toContainText("the most useful record the town owned");
});

test("selecting inside a highlight removes only that part", async ({ page }) => {
	await select(page, PASSAGE, "a small team of volunteers");
	await highlightButton(page).click();
	await select(page, PASSAGE, "team");
	await removeButton(page).click();

	await expect(marks(page)).toHaveText(["a small", "of volunteers"]);
});

test("right-click on a selection opens the same button at the cursor", async ({ page }) => {
	await select(page, PASSAGE, "looking closely");
	// Right-click in the middle of the selection, as a student would.
	const r = await page.evaluate(() => {
		const b = window.getSelection()!.getRangeAt(0).getBoundingClientRect();
		return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
	});
	await page.mouse.click(r.x, r.y, { button: "right" });
	const button = highlightButton(page);
	await expect(button).toBeVisible();
	// It opens at the cursor, not somewhere else on the page.
	const box = await button.boundingBox();
	expect(Math.abs(box!.x + box!.width / 2 - r.x)).toBeLessThan(4);
	expect(box!.y).toBeGreaterThan(r.y);
	await button.click();
	await expect(marks(page)).toHaveText(["looking closely"]);
});

test("answering a question doesn't wipe the highlights", async ({ page }) => {
	await select(page, PASSAGE, "slow, brown and shallow");
	await highlightButton(page).click();
	await page.getByRole("radio", { name: "True" }).first().check({ force: true });
	await page.getByRole("textbox").first().fill("morning");

	await expect(marks(page)).toHaveText(["slow, brown and shallow"]);
});

test("question text and instructions can be highlighted too", async ({ page }) => {
	const prompt = '[data-hl-block="q:q2"]';
	await select(page, prompt, "paid");
	await highlightButton(page).click();
	await expect(marks(page, prompt)).toHaveText(["paid"]);

	const instruction = '[data-hl-block="i:s1-g2"]';
	await select(page, instruction, "ONE WORD ONLY");
	await highlightButton(page).click();
	await expect(marks(page, instruction)).toHaveText(["ONE WORD ONLY"]);
});

test("highlights survive moving to another passage and back", async ({ page }) => {
	await select(page, PASSAGE, "notebook");
	await highlightButton(page).click();

	await page.getByRole("button", { name: "Next", exact: true }).click();
	await expect(page.locator('[data-hl-block="p:2:0"]')).toBeVisible();
	await expect(page.locator(PASSAGE)).toHaveCount(0);

	await page.getByRole("button", { name: "Previous", exact: true }).click();
	await expect(marks(page)).toHaveText(["notebook"]);
});

test("highlights survive a reload", async ({ page }) => {
	await select(page, PASSAGE, "volunteers");
	await highlightButton(page).click();
	await page.reload();
	await expect(marks(page)).toHaveText(["volunteers"]);
});

test("a stored entry for another attempt, or a tampered one, paints nothing", async ({ page }) => {
	await page.evaluate(() => {
		localStorage.setItem(
			"insignia-highlights-v1",
			JSON.stringify({ attemptId: "someone-else", blocks: { "p:1:0": [[0, 10]] } }),
		);
	});
	await page.reload();
	await expect(marks(page)).toHaveCount(0);

	await page.evaluate(() => {
		localStorage.setItem(
			"insignia-highlights-v1",
			JSON.stringify({ attemptId: "dev-player-demo", blocks: { "p:1:0": [[0, 999_999]], "q:q1": [["<b>", 3]] } }),
		);
	});
	await page.reload();
	await expect(marks(page)).toHaveCount(0);
	await expect(page.locator(PASSAGE)).toContainText("For most of its history");
});

test("Escape or tapping elsewhere puts the button away", async ({ page }) => {
	await select(page, PASSAGE, "spring");
	await expect(highlightButton(page)).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(highlightButton(page)).toBeHidden();

	await select(page, PASSAGE, "spring");
	await expect(highlightButton(page)).toBeVisible();
	await page.locator("header").click();
	await expect(highlightButton(page)).toBeHidden();
});

test.describe("on a phone", () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

	test("the button is a full-size tap target and works with a tap", async ({ page }) => {
		await select(page, PASSAGE, "the habit of looking closely");
		const button = highlightButton(page);
		await expect(button).toBeVisible();
		const box = await button.boundingBox();
		expect(box!.height).toBeGreaterThanOrEqual(48);
		expect(box!.x).toBeGreaterThanOrEqual(0);
		expect(box!.x + box!.width).toBeLessThanOrEqual(390);
		await button.tap();
		await expect(marks(page)).toHaveText(["the habit of looking closely"]);

		// Over to the questions and back: still there.
		await page.getByRole("button", { name: /^questions$/i }).tap();
		await page.getByRole("button", { name: /^passage$/i }).tap();
		await expect(marks(page)).toHaveText(["the habit of looking closely"]);
	});
});
