import { cleanWords, groupWords, locate, toSrt } from "./captions.js";

const MAX_SECONDS = 180; // ponytail: the demo captions the first 3 minutes; raise it with a progress bar per chunk if needed
const RATE = 16000;      // what the recognizer expects
// mb: size of the 8-bit encoder + decoder files on the hub, used for the download bar.
const MODELS = { fast: { id: "onnx-community/whisper-tiny_timestamped", mb: 41 }, accurate: { id: "onnx-community/whisper-base_timestamped", mb: 77 } };
// Words per line for each look: punchy styles show a few words at a time.
const STYLES = { classic: { label: "Classic", words: 7 }, beast: { label: "MrBeast", words: 3 }, hormozi: { label: "Hormozi", words: 4 }, clean: { label: "Clean", words: 6 } };

const $ = (id) => document.getElementById(id);
const media = $("media"), cap = $("cap");
const state = { style: "beast", karaoke: true, model: "fast", language: "", audio: null, words: [], lines: [], busy: false, name: "captions" };
let shown = [-2, -2];

const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });

const status = (msg, pct = null) => {
  $("status").textContent = msg;
  $("bar").hidden = pct === null;
  if (pct !== null) $("bar").firstElementChild.style.width = `${pct}%`;
};

// ---------- recognizer ----------
worker.onmessage = ({ data }) => {
  if (data.type === "download") status(`Downloading the speech model, ${MODELS[state.model].mb} MB. Only the first time.`, Math.min(100, data.got / 1e4 / MODELS[state.model].mb));
  else if (data.type === "listening") status("Listening to the audio, on your device...");
  else if (data.type === "error") { state.busy = false; status(`The recognizer failed: ${data.message}`); syncUi(); }
  else if (data.type === "done") {
    state.busy = false;
    state.words = cleanWords(data.chunks);
    regroup();
    status(state.words.length ? "" : "No speech found in this audio.");
    syncUi();
    if (state.words.length) media.play().catch(() => {}); // autoplay may be refused: the controls are there
  }
};

const run = () => {
  if (!state.audio || state.busy) return;
  state.busy = true; state.words = []; regroup(); syncUi();
  status("Starting the recognizer...");
  worker.postMessage({ audio: state.audio.slice(), model: MODELS[state.model].id, language: state.language });
};

// Any audio or video file -> mono 16 kHz samples.
const decode = async (bytes) => {
  const ctx = new AudioContext({ sampleRate: RATE });
  try {
    const buf = await ctx.decodeAudioData(bytes);
    const n = Math.min(buf.length, MAX_SECONDS * RATE);
    const mono = new Float32Array(n);
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / buf.numberOfChannels; }
    return { mono, cut: buf.duration > MAX_SECONDS };
  } finally { ctx.close(); }
};

const load = async (blob, name) => {
  if (state.busy) return;
  // ponytail: the whole file is decoded in memory, so very large videos are refused; demux the audio track in a stream if this limit ever bites.
  if (blob.size > 300e6) return status("This file is over 300 MB. Try a shorter clip.");
  status("Reading the file...");
  try {
    const { mono, cut } = await decode(await blob.arrayBuffer());
    state.audio = mono;
    state.name = name.replace(/\.[^.]+$/, "") || "captions";
    if (media.src) URL.revokeObjectURL(media.src);
    media.src = URL.createObjectURL(blob);
    $("stage").classList.add("has-media");
    $("cutnote").hidden = !cut;
    run();
  } catch {
    status("Could not read the audio in this file. Try an mp3, wav, m4a or mp4.");
  }
};

// ---------- captions ----------
function regroup() {
  state.lines = groupWords(state.words, STYLES[state.style].words);
  shown = [-2, -2];
  $("words").replaceChildren(...state.words.map((w, i) => {
    const b = document.createElement("button");
    b.textContent = w.text; b.dataset.i = i;
    b.onclick = () => { media.currentTime = w.start + 0.01; media.play().catch(() => {}); };
    return b;
  }));
}

const frame = () => {
  const t = media.currentTime;
  const [li, wi] = locate(state.lines, t);
  if (li !== shown[0]) {
    cap.replaceChildren(...(li < 0 ? [] : state.lines[li].words.map((w) => { const s = document.createElement("span"); s.className = "w"; s.textContent = w.text; return s; })));
    cap.dir = "auto";
  }
  if (li !== shown[0] || wi !== shown[1]) {
    [...cap.children].forEach((s, i) => { s.classList.toggle("on", i === wi); s.classList.toggle("past", i < wi); });
    const first = li < 0 ? -1 : state.words.indexOf(state.lines[li].words[0]);
    $("words").querySelector(".on")?.classList.remove("on");
    if (wi >= 0) $("words").children[first + wi]?.classList.add("on");
    shown = [li, wi];
  }
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);

// ---------- UI ----------
const syncUi = () => {
  cap.className = `cap s-${state.style}${state.karaoke ? " karaoke" : ""}`;
  document.querySelectorAll("[data-style]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.style === state.style)));
  document.querySelectorAll("[data-model]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.model === state.model)));
  $("karaoke").setAttribute("aria-pressed", String(state.karaoke));
  $("srt").disabled = !state.words.length;
  $("transcript").hidden = !state.words.length;
  document.body.classList.toggle("busy", state.busy);
  for (const id of ["sample", "pick", "language"]) $(id).disabled = state.busy;
};

$("styles").replaceChildren(...Object.entries(STYLES).map(([key, s]) => {
  const b = document.createElement("button");
  b.className = "pill"; b.textContent = s.label; b.dataset.style = key;
  b.onclick = () => { state.style = key; regroup(); syncUi(); };
  return b;
}));
document.querySelectorAll("[data-model]").forEach((b) => { b.onclick = () => { if (state.busy || state.model === b.dataset.model) return; state.model = b.dataset.model; syncUi(); run(); }; });
$("karaoke").onclick = () => { state.karaoke = !state.karaoke; syncUi(); };
$("language").onchange = (e) => { state.language = e.target.value; run(); };
// Sound without a picture: the caption takes the middle of the stage.
media.onloadedmetadata = () => $("stage").classList.toggle("audio", !media.videoWidth);
$("sample").onclick = () => { status("Loading the sample..."); fetch(`${import.meta.env.BASE_URL}sample.wav`).then((r) => r.blob()).then((b) => load(b, "sample.wav")).catch(() => status("Could not load the sample.")); };
$("pick").onclick = () => $("file").click();
$("file").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) load(f, f.name); };
$("srt").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([toSrt(state.lines)], { type: "text/plain" }));
  a.download = `${state.name}.srt`;
  a.click();
  URL.revokeObjectURL(a.href);
};
addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("drag"); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("drag"); });
addEventListener("drop", (e) => { e.preventDefault(); document.body.classList.remove("drag"); const f = e.dataTransfer.files[0]; if (f) load(f, f.name); });

syncUi();
