# Caption Lab

Word-by-word captions, made in your browser. Load a clip, the speech is recognized on your device, and the captions play over it with each word lighting up as it is spoken.

Live: https://jewgah.github.io/caption-lab/

## What you can do

- Try the built-in sample, or load your own audio or video file (drag and drop works). The demo captions the first 3 minutes.
- Switch between four caption looks: Classic, MrBeast, Hormozi and Clean, the same four that [Brollwise](https://brollwise.com) offers. Turn the karaoke highlight on or off.
- Click any word in the transcript to jump to that moment.
- Download the result as an `.srt` subtitle file.
- Pick the Fast model (41 MB) or the Accurate one (77 MB), and set the spoken language if auto-detection gets it wrong.

## Privacy

Your file is decoded and transcribed inside the page and is never uploaded. The page does download two things on first use, which the browser then caches: the speech model from the Hugging Face hub, and the ONNX runtime from jsDelivr.

## How it works

- The browser decodes the file's audio to mono 16 kHz (`AudioContext.decodeAudioData`).
- `src/worker.js` runs Whisper in a Web Worker with [Transformers.js](https://github.com/huggingface/transformers.js), asking for word-level timestamps. It uses the `whisper-tiny_timestamped` and `whisper-base_timestamped` models with 8-bit weights on WebAssembly, the smallest download that runs in every modern browser.
- `src/captions.js` repairs the word timings, groups words into caption lines (a line closes when it is full, when a sentence ends, or when the speaker pauses) and writes the `.srt`.
- The captions are plain HTML over the video: one span per word, styled with CSS and sized in container units so they scale with the player.

## Stack

Transformers.js (Whisper, ONNX Runtime Web), Web Audio, Web Workers, plain HTML and CSS, Vite, GitHub Pages.

## Run

```bash
npm install
npm run dev
npm test      # self-check of the word cleanup, the line grouping and the .srt export
```

## Credits

The sample is the opening of John F. Kennedy's 1961 inaugural address, taken from the Transformers.js documentation dataset.

MIT License.
