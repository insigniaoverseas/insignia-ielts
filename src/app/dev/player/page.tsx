import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PlayerShell } from "@/components/player/player-shell";
import { sanitizeAttemptSession } from "@/lib/security/sanitize-attempt";
import type { AttemptSession } from "@/lib/view-models/attempt";

/*
 * /dev/player — the Reading player with demo content, for trying player
 * features (passage highlighting, M3-11) without an attempt, a sign-in or a
 * database, and for the browser checks in `tests/e2e/highlight.spec.ts`.
 *
 * Development only: a 404 in production. Demo text, no answers, nothing saved
 * to the server — the player has no onSave or onSubmit here.
 */

export const metadata: Metadata = {
	title: "Player demo",
	robots: { index: false, follow: false },
};

const DEMO: AttemptSession = {
	attemptId: "dev-player-demo",
	test: {
		id: "dev-player-demo",
		title: "Demo Reading test",
		skill: "reading",
		variant: "academic",
		difficulty: "easy",
		questionCount: 4,
		durationMinutes: 60,
	},
	mode: "practice",
	secondsRemaining: 60 * 60,
	expiresAt: "2099-01-01T00:00:00Z",
	audio: null,
	answers: {},
	flagged: [],
	sections: [
		{
			number: 1,
			label: "Passage 1",
			passages: [
				{
					title: "The town that learned to read the river",
					html: [
						'<p data-label="A">For most of its history the town of Kelwick ignored the river that ran beside it. The water was <strong>slow, brown and shallow</strong>, and nobody thought it worth watching.</p>',
						'<p data-label="B">That changed in a wet spring, when the river rose higher than anyone could remember. A schoolteacher began writing down the level every morning, and within a year her notebook was the most useful record the town owned.</p>',
						'<p data-label="C">Today a small team of volunteers keeps the record going. They say the habit of looking closely has changed how the whole town thinks about water.</p>',
					].join("\n"),
				},
			],
			groups: [
				{
					id: "s1-g1",
					heading: "Questions 1–2",
					instructionHtml: "<p>Do the following statements agree with the information in the passage?</p>",
					widget: "segmented_3",
					container: "plain",
					questions: [
						{ id: "q1", number: 1, promptHtml: "The river at Kelwick was once thought not worth watching." },
						{ id: "q2", number: 2, promptHtml: "The schoolteacher was paid to record the river level." },
					],
				},
				{
					id: "s1-g2",
					heading: "Question 3",
					instructionHtml: "<p>Write <strong>ONE WORD ONLY</strong> from the passage.</p>",
					widget: "text_gap",
					container: "plain",
					questions: [{ id: "q3", number: 3, promptHtml: "The level was written down every ______.", hint: "ONE WORD ONLY" }],
				},
			],
		},
		{
			number: 2,
			label: "Passage 2",
			passages: [
				{
					title: "Why bees dance",
					html: "<p>A honeybee that finds food returns to the hive and performs a short dance. The angle of the dance tells the others which way to fly, and its length tells them how far.</p>",
				},
			],
			groups: [
				{
					id: "s2-g1",
					heading: "Question 4",
					instructionHtml: "<p>Choose the correct letter.</p>",
					widget: "radio",
					container: "plain",
					questions: [
						{
							id: "q4",
							number: 4,
							promptHtml: "What does the length of the dance show?",
							options: [
								{ value: "A", label: "A  the direction of the food" },
								{ value: "B", label: "B  the distance to the food" },
							],
						},
					],
				},
			],
		},
	],
};

export default function DevPlayerPage() {
	if (process.env.NODE_ENV === "production") notFound();
	// The same server-side sanitising a real attempt goes through.
	return <PlayerShell session={sanitizeAttemptSession(DEMO)} keepHighlights />;
}
