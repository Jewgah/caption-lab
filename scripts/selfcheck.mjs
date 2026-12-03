// npm test: fails if word cleaning, line grouping or the .srt export breaks.
import assert from "node:assert/strict";
import { cleanWords, groupWords, locate, toSrt } from "../src/captions.js";

// The shape the recognizer returns: leading spaces, [start, end] in seconds.
const raw = [
  { text: " And", timestamp: [0, 0.78] },
  { text: " so", timestamp: [0.78, 1.06] },
  { text: " my", timestamp: [1.06, 1.46] },
  { text: " fellow", timestamp: [1.46, 1.9] },
  { text: " Americans,", timestamp: [1.9, 3.1] },
  { text: " ask", timestamp: [3.9, 4.2] },
  { text: " not.", timestamp: [4.2, 4.6] },
  { text: " What", timestamp: [4.6, null] },   // missing end
  { text: "", timestamp: [5, 5.1] },           // empty: dropped
  { text: " now", timestamp: [5.2, 13.5] },    // last word hanging for 8 s
];

const words = cleanWords(raw);
assert.equal(words.length, 9);
assert.equal(words[0].text, "And");
assert.ok(words.every((w) => w.end > w.start), "every word has a positive duration");
assert.ok(words.every((w, i) => !words[i + 1] || w.end <= words[i + 1].start + 1e-9), "no word overlaps the next");
assert.ok(Math.abs(words[7].end - 4.9) < 1e-9, "a missing end becomes start + 0.3");
assert.ok(Math.abs(words.at(-1).end - 6.7) < 1e-9, "a hanging last word is cut to 1.5 s");
assert.deepEqual(cleanWords(null), []);

// Three words per line; the pause before "ask" and the full stop after "not." also close a line.
const lines = groupWords(words, 3);
assert.deepEqual(lines.map((l) => l.words.map((w) => w.text).join(" ")), ["And so my", "fellow Americans,", "ask not.", "What now"]);
assert.ok(groupWords(words, 99, 12).every((l) => l.words.length === 1 || l.words.map((w) => w.text).join(" ").length <= 12), "character limit holds");

// Which line and word are live at a given time.
assert.deepEqual(locate(lines, 0.9), [0, 1]);
assert.deepEqual(locate(lines, 1.5), [1, 0], "the next line wins over the previous line's linger");
assert.deepEqual(locate(lines, 3.6), [-1, -1], "nothing shown in a long pause");
assert.deepEqual(locate(lines, 4.3), [2, 1]);
assert.deepEqual(locate([], 1), [-1, -1]);

// SRT: numbered blocks, comma before the milliseconds, blank line between blocks.
const srt = toSrt(lines);
assert.ok(srt.startsWith("1\n00:00:00,000 --> 00:00:01,460\nAnd so my\n\n2\n00:00:01,460 --> 00:00:03,100\nfellow Americans,\n"));
assert.equal(toSrt([{ start: 3661.5, end: 3662, words: [{ text: "late" }] }]), "1\n01:01:01,500 --> 01:01:02,000\nlate\n");

console.log("captions self-check passed");
