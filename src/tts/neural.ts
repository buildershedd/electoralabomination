// Neural English voices: Kokoro (82 million parameters, Apache 2.0) running in the browser on
// WebAssembly. Nothing is bundled: the library comes from a CDN and the model (about 90 MB, cached
// by the browser after the first time) from Hugging Face, and only when someone picks neural voices.
// Where a page may not download them (a strict content policy, no network), loading fails once and
// the night carries on with the device's voices or the built-in one.

/** the library, tried in order: the CDN's module build, then the package's own browser bundle */
const LIBS = ["https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm", "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js"];
const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
const RATE = 24000;

export type NeuralState = "idle" | "loading" | "ready" | "failed";
interface Kokoro {
  generate(text: string, o: { voice: string; speed?: number }): Promise<{ audio: Float32Array; sampling_rate: number }>;
}

let state: NeuralState = "idle";
let progress = 0;
let tts: Kokoro | null = null;
let loading: Promise<Kokoro | null> | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());
export const onNeural = (f: () => void) => (listeners.add(f), () => listeners.delete(f));
export const neuralState = () => state;
/** how much of the model has arrived, 0 to 1 */
export const neuralProgress = () => progress;

/** start fetching the library and the model (once); resolves when ready, or null if it can't be had */
export function loadNeural(): Promise<Kokoro | null> {
  if (loading) return loading;
  state = "loading";
  tell();
  loading = (async () => {
    try {
      type Mod = { KokoroTTS: { from_pretrained(id: string, o: object): Promise<Kokoro> } };
      let mod: Mod | null = null;
      for (const url of LIBS) {
        try {
          mod = (await import(/* @vite-ignore */ url)) as Mod;
          if (mod?.KokoroTTS) break;
        } catch {
          mod = null;
        }
      }
      if (!mod?.KokoroTTS) throw new Error("no library");
      const files = new Map<string, [number, number]>();
      tts = await mod.KokoroTTS.from_pretrained(MODEL, {
        dtype: "q8",
        device: "wasm",
        progress_callback: (e: { status?: string; file?: string; loaded?: number; total?: number }) => {
          if (e.status !== "progress" || !e.file || !e.total) return;
          files.set(e.file, [e.loaded ?? 0, e.total]);
          let a = 0;
          let b = 0;
          for (const [l, t] of files.values()) (a += l), (b += t);
          progress = b ? a / b : 0;
          tell();
        },
      });
      state = "ready";
      progress = 1;
      tell();
      return tts;
    } catch {
      state = "failed";
      tell();
      return null;
    }
  })();
  return loading;
}

const cache = new Map<string, Promise<Float32Array | null>>();

/** a line in a neural voice, as 24 kHz samples (cached, so a line asked for twice is made once) */
export function neuralSamples(text: string, voice: string, speed = 1): Promise<Float32Array | null> {
  const key = `${voice}|${speed.toFixed(2)}|${text}`;
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      const t = tts ?? (await loadNeural());
      if (!t) return null;
      try {
        const out = await t.generate(text, { voice, speed });
        return out.audio;
      } catch {
        return null;
      }
    })();
    cache.set(key, p);
    if (cache.size > 200) cache.delete(cache.keys().next().value!);
  }
  return p;
}

/** the same line as an AudioBuffer for the given context */
export async function neuralBuffer(c: BaseAudioContext, text: string, voice: string, speed = 1): Promise<AudioBuffer | null> {
  const s = await neuralSamples(text, voice, speed);
  if (!s || !s.length) return null;
  const buf = c.createBuffer(1, s.length, RATE);
  buf.copyToChannel(new Float32Array(s), 0);
  return buf;
}
