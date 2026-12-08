import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  addSpan,
  fitSpans,
  isCovered,
  parseHighlights,
  removeSpan,
  serializeHighlights,
} from "../../src/lib/highlights.ts";

const ATTEMPT = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

describe("highlight spans (M3-11)", () => {
  test("adding keeps them sorted and apart", () => {
    let spans = addSpan([], [20, 30]);
    spans = addSpan(spans, [0, 5]);
    assert.deepEqual(spans, [[0, 5], [20, 30]]);
  });

  test("overlapping or touching highlights become one, so marks never nest", () => {
    assert.deepEqual(addSpan([[0, 10]], [5, 15]), [[0, 15]]);
    assert.deepEqual(addSpan([[0, 10]], [10, 15]), [[0, 15]]);
    assert.deepEqual(addSpan([[0, 5], [10, 15], [20, 25]], [3, 22]), [[0, 25]]);
    assert.deepEqual(addSpan([[0, 50]], [10, 20]), [[0, 50]]);
  });

  test("an empty or backwards span changes nothing", () => {
    assert.deepEqual(addSpan([[0, 5]], [7, 7]), [[0, 5]]);
    assert.deepEqual(addSpan([[0, 5]], [9, 7]), [[0, 5]]);
    assert.deepEqual(removeSpan([[0, 5]], [3, 3]), [[0, 5]]);
  });

  test("removing the middle of a highlight leaves both ends highlighted", () => {
    assert.deepEqual(removeSpan([[0, 30]], [10, 20]), [[0, 10], [20, 30]]);
  });

  test("removing a whole highlight, or across several, clears exactly that stretch", () => {
    assert.deepEqual(removeSpan([[0, 10], [20, 30]], [0, 10]), [[20, 30]]);
    assert.deepEqual(removeSpan([[0, 10], [20, 30], [40, 50]], [5, 45]), [[0, 5], [45, 50]]);
    assert.deepEqual(removeSpan([[0, 10]], [10, 20]), [[0, 10]]);
  });

  test("the input list is never changed", () => {
    const spans = [[0, 10]];
    addSpan(spans, [5, 20]);
    removeSpan(spans, [0, 5]);
    assert.deepEqual(spans, [[0, 10]]);
  });

  test("covered means every character is already highlighted", () => {
    assert.equal(isCovered([[0, 10]], [2, 8]), true);
    assert.equal(isCovered([[0, 10]], [0, 10]), true);
    assert.equal(isCovered([[0, 10]], [5, 12]), false);
    assert.equal(isCovered([[0, 5], [5, 10]], [3, 7]), false);
    assert.equal(isCovered([], [0, 1]), false);
  });

  test("a span the block's text can't hold is dropped, not clipped", () => {
    assert.deepEqual(fitSpans([[0, 5], [8, 40]], 20), [[0, 5]]);
  });
});

describe("stored highlights (M3-11)", () => {
  test("round-trip for the same attempt", () => {
    const map = { "p:1:0": [[0, 5], [10, 20]], "q:q3": [[2, 4]] };
    assert.deepEqual(parseHighlights(serializeHighlights(ATTEMPT, map), ATTEMPT), map);
  });

  test("blocks with no highlights are left out", () => {
    const stored = JSON.parse(serializeHighlights(ATTEMPT, { "p:1:0": [], "q:q3": [[2, 4]] }));
    assert.deepEqual(Object.keys(stored.blocks), ["q:q3"]);
  });

  test("another attempt's highlights never show", () => {
    const raw = serializeHighlights(OTHER, { "p:1:0": [[0, 5]] });
    assert.deepEqual(parseHighlights(raw, ATTEMPT), {});
  });

  test("nothing stored, or garbage stored, reads as none", () => {
    assert.deepEqual(parseHighlights(null, ATTEMPT), {});
    assert.deepEqual(parseHighlights("", ATTEMPT), {});
    assert.deepEqual(parseHighlights("{not json", ATTEMPT), {});
    assert.deepEqual(parseHighlights("[]", ATTEMPT), {});
    assert.deepEqual(parseHighlights(JSON.stringify({ attemptId: ATTEMPT, blocks: [] }), ATTEMPT), {});
  });

  test("anything that isn't two whole numbers in order is dropped", () => {
    const raw = JSON.stringify({
      attemptId: ATTEMPT,
      blocks: {
        "p:1:0": [[0, 5], [5, 2], [-1, 3], [1.5, 4], ["0", "3"], [0, 2_000_000], [1, 2, 3], "x", [20, 25]],
      },
    });
    assert.deepEqual(parseHighlights(raw, ATTEMPT), { "p:1:0": [[0, 5], [20, 25]] });
  });

  test("stored spans are merged on the way in, so a tampered entry can't nest marks", () => {
    const raw = JSON.stringify({ attemptId: ATTEMPT, blocks: { "p:1:0": [[10, 20], [0, 15]] } });
    assert.deepEqual(parseHighlights(raw, ATTEMPT), { "p:1:0": [[0, 20]] });
  });

  test("odd block ids are refused, so storage can't reach a selector or markup", () => {
    const raw = JSON.stringify({
      attemptId: ATTEMPT,
      blocks: {
        '"]<img src=x onerror=alert(1)>': [[0, 5]],
        "__proto__": [[0, 5]],
        "P:1:0": [[0, 5]],
        "q:q1": [[0, 5]],
      },
    });
    assert.deepEqual(parseHighlights(raw, ATTEMPT), { "q:q1": [[0, 5]] });
  });

  test("a huge entry is cut off rather than painted", () => {
    const many = Array.from({ length: 2000 }, (_, i) => [i * 2, i * 2 + 1]);
    const raw = JSON.stringify({ attemptId: ATTEMPT, blocks: { "p:1:0": many } });
    assert.equal(parseHighlights(raw, ATTEMPT)["p:1:0"].length, 500);
  });
});
