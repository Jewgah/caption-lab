// Speech-to-text off the main thread. The model files come from the Hugging Face hub on first use
// and are cached by the browser; the audio itself never leaves the page.
import { pipeline } from "@huggingface/transformers";

let asr = null;
let loaded = "";

self.onmessage = async ({ data: { audio, model, language } }) => {
  try {
    if (loaded !== model) {
      await asr?.dispose(); // free the previous model before loading another
      asr = null; loaded = "";
      const files = new Map(); // file -> bytes loaded, so the bar covers the whole download
      asr = await pipeline("automatic-speech-recognition", model, {
        // ponytail: WASM with 8-bit weights. Smallest download (41 MB tiny, 77 MB base) and it runs everywhere;
        // WebGPU needs the 120 MB+ full-precision files. Switch device/dtype here if speed ever matters more than size.
        device: "wasm",
        dtype: "q8",
        progress_callback: (p) => {
          if (p.status !== "progress" || !/\.onnx/.test(p.file)) return;
          files.set(p.file, p.loaded);
          let got = 0;
          for (const l of files.values()) got += l;
          self.postMessage({ type: "download", got });
        },
      });
      loaded = model;
    }
    self.postMessage({ type: "listening" });
    const out = await asr(audio, {
      return_timestamps: "word",
      chunk_length_s: 30,
      stride_length_s: 5,
      ...(language ? { language, task: "transcribe" } : {}),
    });
    self.postMessage({ type: "done", chunks: out.chunks });
  } catch (e) {
    self.postMessage({ type: "error", message: String(e?.message || e) });
  }
};
