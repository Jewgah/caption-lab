// Pure caption logic: clean the recognizer's word list, group words into caption lines, export .srt.
// Checked by scripts/selfcheck.mjs.

// Whisper word chunks -> [{ text, start, end }], times in seconds. Repairs missing or backwards end times.
export const cleanWords = (chunks) => {
  const words = [];
  for (const c of chunks || []) {
    const text = (c.text || "").trim();
    const start = c.timestamp?.[0];
    if (!text || typeof start !== "number") continue;
    const end = typeof c.timestamp[1] === "number" && c.timestamp[1] > start ? c.timestamp[1] : start + 0.3;
    words.push({ text, start, end });
  }
  // A word never runs into the next one, and a last word left hanging for seconds is cut short.
  for (let i = 0; i < words.length; i++) {
    const next = words[i + 1];
    words[i].end = Math.min(words[i].end, next ? Math.max(next.start, words[i].start + 0.05) : words[i].start + 1.5);
  }
  return words;
};

// A line closes when it is full, when a sentence ends, or when the speaker pauses.
export const groupWords = (words, maxWords, maxChars = 42, maxGap = 0.7) => {
  const lines = [];
  let cur = [];
  const close = () => { if (cur.length) lines.push({ start: cur[0].start, end: cur.at(-1).end, words: cur }); cur = []; };
  for (const w of words) {
    const len = cur.reduce((n, x) => n + x.text.length + 1, 0) + w.text.length;
    if (cur.length && (cur.length >= maxWords || len > maxChars || w.start - cur.at(-1).end > maxGap)) close();
    cur.push(w);
    if (/[.!?…]["')\]]?$/.test(w.text)) close();
  }
  close();
  return lines;
};

// Index of the line to show at time t (-1 between lines), and of the word being spoken in it.
export const locate = (lines, t) => {
  let li = -1;
  for (let i = 0; i < lines.length; i++) if (t >= lines[i].start) li = i;
  // A line lingers a quarter second after its last word, but never over the next line.
  if (li < 0 || t >= lines[li].end + 0.25) return [-1, -1];
  const ws = lines[li].words;
  let wi = -1;
  for (let i = 0; i < ws.length; i++) if (t >= ws[i].start) wi = i;
  return [li, wi];
};

const stamp = (s) => {
  const ms = Math.max(0, Math.round(s * 1000));
  const p = (n, l = 2) => String(n).padStart(l, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

export const toSrt = (lines) =>
  lines.map((l, i) => `${i + 1}\n${stamp(l.start)} --> ${stamp(l.end)}\n${l.words.map((w) => w.text).join(" ")}\n`).join("\n");
