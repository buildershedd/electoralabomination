// Neural English voices: Kokoro (82 million parameters, Apache 2.0) running in the browser. Nothing is
// bundled: the library comes from a CDN and the model from Hugging Face (cached by the browser after
// the first time), and only when someone picks neural voices. Where a page may not download them (a
// strict content policy, no network), loading fails once and the night carries on with the device's
// voices or the built-in one.
//
// Speed matters more than anything here, because a line that takes seconds to make is a pause on air:
// - the model runs in a background worker, so making a line never stalls the picture;
// - on a graphics card (WebGPU) where there is one, which is many times faster than the processor;
// - lines are made a sentence at a time, so the first sentence can play while the rest is made;
// - the night asks for its next lines ahead of time (`prefetchNeural`), and a line wanted now jumps
//   the queue;
// - one short line is made as soon as the model is in, so the first real line isn't the slow one.

/** the library, tried in order: the CDN's module build, then the package's own browser bundle */
const LIBS = ["https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm", "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js"];
const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
const RATE = 24000;

export type NeuralState = "idle" | "loading" | "ready" | "failed";
/** where the model runs once loaded */
export type NeuralDevice = "gpu" | "cpu" | null;
interface Kokoro {
  generate(text: string, o: { voice: string; speed?: number }): Promise<{ audio: Float32Array; sampling_rate: number }>;
}
interface ProgressEvent {
  status?: string;
  file?: string;
  loaded?: number;
  total?: number;
}

let state: NeuralState = "idle";
let device: NeuralDevice = null;
let progress = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());
export const onNeural = (f: () => void) => (listeners.add(f), () => listeners.delete(f));
export const neuralState = () => state;
export const neuralDevice = () => device;
/** how much of the model has arrived, 0 to 1 */
export const neuralProgress = () => progress;

const files = new Map<string, [number, number]>();
function onProgress(e: ProgressEvent) {
  if (e.status !== "progress" || !e.file || !e.total) return;
  files.set(e.file, [e.loaded ?? 0, e.total]);
  let a = 0;
  let b = 0;
  for (const [l, t] of files.values()) (a += l), (b += t);
  progress = b ? a / b : 0;
  tell();
}

// ── the engine: a worker where the browser allows one, else this page ──────────
/** makes one line; null when it can't */
type Engine = (text: string, voice: string, speed: number) => Promise<Float32Array | null>;

/** the worker's whole program (a module worker made from this text, so nothing extra is served) */
export const WORKER = `
let tts = null;
const post = (m, t) => self.postMessage(m, t || []);
async function load(m) {
  let mod = null;
  for (const u of m.libs) {
    try { mod = await import(u); if (mod && mod.KokoroTTS) break; } catch { mod = null; }
  }
  if (!mod || !mod.KokoroTTS) throw new Error("no library");
  const progress_callback = (e) => post({ type: "progress", e: { status: e.status, file: e.file, loaded: e.loaded, total: e.total } });
  let gpu = false;
  try { gpu = !!(self.navigator.gpu && (await self.navigator.gpu.requestAdapter())); } catch { gpu = false; }
  if (gpu) {
    try {
      tts = await mod.KokoroTTS.from_pretrained(m.model, { dtype: "fp32", device: "webgpu", progress_callback });
      return "gpu";
    } catch { tts = null; }
  }
  tts = await mod.KokoroTTS.from_pretrained(m.model, { dtype: "q8", device: "wasm", progress_callback });
  return "cpu";
}
self.onmessage = async (ev) => {
  const m = ev.data;
  if (m.type === "load") {
    try { post({ type: "ready", device: await load(m) }); }
    catch (e) { post({ type: "failed", error: String(e && e.message || e) }); }
  } else if (m.type === "gen") {
    try {
      const out = await tts.generate(m.text, { voice: m.voice, speed: m.speed });
      const a = new Float32Array(out.audio);
      post({ type: "done", id: m.id, audio: a }, [a.buffer]);
    } catch { post({ type: "done", id: m.id, audio: null }); }
  }
};`;

function workerEngine(): Promise<Engine | null> {
  let w: Worker;
  try {
    if (typeof Worker === "undefined" || typeof Blob === "undefined") return Promise.resolve(null);
    w = new Worker(URL.createObjectURL(new Blob([WORKER], { type: "text/javascript" })), { type: "module" });
  } catch {
    return Promise.resolve(null);
  }
  const waiting = new Map<number, (a: Float32Array | null) => void>();
  let next = 1;
  return new Promise((resolve) => {
    let settled = false;
    const give = (e: Engine | null) => {
      if (settled) return;
      settled = true;
      if (!e) w.terminate();
      resolve(e);
    };
    w.onerror = () => give(null);
    w.onmessage = (ev: MessageEvent) => {
      const m = ev.data;
      if (m.type === "progress") onProgress(m.e);
      else if (m.type === "failed") give(null);
      else if (m.type === "ready") {
        device = m.device === "gpu" ? "gpu" : "cpu";
        give((text, voice, speed) => new Promise((done) => {
          const id = next++;
          waiting.set(id, done);
          w.postMessage({ type: "gen", id, text, voice, speed });
        }));
      } else if (m.type === "done") {
        const done = waiting.get(m.id);
        waiting.delete(m.id);
        done?.(m.audio && m.audio.length ? m.audio : null);
      }
    };
    w.postMessage({ type: "load", libs: LIBS, model: MODEL });
  });
}

/** the old way, on this page (where a worker can't load the library) */
async function pageEngine(): Promise<Engine | null> {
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
  if (!mod?.KokoroTTS) return null;
  try {
    const tts = await mod.KokoroTTS.from_pretrained(MODEL, { dtype: "q8", device: "wasm", progress_callback: onProgress });
    device = "cpu";
    return async (text, voice, speed) => {
      try {
        const out = await tts.generate(text, { voice, speed });
        return out.audio;
      } catch {
        return null;
      }
    };
  } catch {
    return null;
  }
}

let engine: Engine | null = null;
let loading: Promise<Engine | null> | null = null;

/** start fetching the library and the model (once); resolves when ready, or null if it can't be had */
export function loadNeural(): Promise<Engine | null> {
  if (loading) return loading;
  state = "loading";
  tell();
  loading = (async () => {
    const e = (await workerEngine()) ?? (await pageEngine());
    if (!e) {
      state = "failed";
      tell();
      return null;
    }
    engine = e;
    // the first line through a fresh model is the slow one: make a throwaway one now
    await e("Good evening.", "af_heart", 1).catch(() => null);
    state = "ready";
    progress = 1;
    tell();
    pump();
    return e;
  })();
  return loading;
}

// ── the queue: one line at a time, wanted-now lines first ─────────────────────
interface Job {
  key: string;
  text: string;
  voice: string;
  speed: number;
  done: (a: Float32Array | null) => void;
}
const queue: Job[] = [];
let busy = false;
const made = new Map<string, Promise<Float32Array | null>>();
const queued = new Map<string, Job>();

async function pump() {
  if (busy || !engine) return;
  const job = queue.shift();
  if (!job) return;
  busy = true;
  queued.delete(job.key);
  let a: Float32Array | null = null;
  try {
    a = await engine(job.text, job.voice, job.speed);
  } catch {
    a = null;
  }
  job.done(a);
  busy = false;
  void pump();
}

const keyOf = (text: string, voice: string, speed: number) => `${voice}|${speed.toFixed(2)}|${text}`;

/** a piece of speech in a neural voice, as 24 kHz samples; cached, and `now` puts it at the front */
function piece(text: string, voice: string, speed: number, now: boolean): Promise<Float32Array | null> {
  const key = keyOf(text, voice, speed);
  const have = made.get(key);
  if (have) {
    const j = queued.get(key);
    if (now && j) {
      queue.splice(queue.indexOf(j), 1);
      queue.unshift(j);
    }
    return have;
  }
  const p = new Promise<Float32Array | null>((done) => {
    const job: Job = { key, text, voice, speed, done };
    queued.set(key, job);
    if (now) queue.unshift(job);
    else queue.push(job);
  });
  made.set(key, p);
  if (made.size > 300) {
    const old = made.keys().next().value!;
    if (!queued.has(old)) made.delete(old);
  }
  if (engine) void pump();
  else void loadNeural().then((e) => (e ? pump() : flush()));
  return p;
}

/** the model couldn't be had: everything waiting gets nothing */
function flush() {
  for (const j of queue.splice(0)) j.done(null);
  queued.clear();
  made.clear();
}

/** split a line into sentences, joining very short ones, so the first can play while the rest is made */
export function sentences(text: string): string[] {
  const parts = text.split(/(?<=[.!?…])\s+/).map((s) => s.trim()).filter(Boolean);
  const out: string[] = [];
  for (const s of parts) {
    if (out.length && (out[out.length - 1].length < 24 || s.length < 16)) out[out.length - 1] += " " + s;
    else out.push(s);
  }
  return out.length ? out : [text];
}

/** ask for a line ahead of time, so it's ready when it comes up (does nothing until neural voices are on) */
export function prefetchNeural(text: string, voice: string, speed = 1) {
  if (state !== "ready" && state !== "loading") return;
  for (const s of sentences(text)) void piece(s, voice, speed, false);
}

/** the pieces of a line, each as an AudioBuffer as soon as it's made (the first is asked for first) */
export function neuralPieces(c: BaseAudioContext, text: string, voice: string, speed = 1): Promise<AudioBuffer | null>[] {
  const list = sentences(text);
  // ask in reverse so the first ends up at the front of the queue
  const ps = list.map(() => null as Promise<Float32Array | null> | null);
  for (let i = list.length - 1; i >= 0; i--) ps[i] = piece(list[i], voice, speed, true);
  return ps.map((p) => p!.then((s) => toBuffer(c, s)));
}

function toBuffer(c: BaseAudioContext, s: Float32Array | null): AudioBuffer | null {
  if (!s || !s.length) return null;
  const buf = c.createBuffer(1, s.length, RATE);
  buf.copyToChannel(new Float32Array(s), 0);
  return buf;
}

/** a whole line as one AudioBuffer (for a pre-rendered night, where waiting doesn't matter) */
export async function neuralBuffer(c: BaseAudioContext, text: string, voice: string, speed = 1): Promise<AudioBuffer | null> {
  const bufs = await Promise.all(neuralPieces(c, text, voice, speed));
  if (bufs.some((b) => !b)) return null;
  const gap = Math.round(RATE * 0.12);
  const len = bufs.reduce((n, b) => n + b!.length, 0) + gap * (bufs.length - 1);
  const out = c.createBuffer(1, len, RATE);
  const data = out.getChannelData(0);
  let at = 0;
  for (const b of bufs) {
    data.set(b!.getChannelData(0), at);
    at += b!.length + gap;
  }
  return out;
}
