// Pre-rendering: the whole night drawn frame by frame ahead of time and encoded into a video, so it
// plays back perfectly smoothly however slow the device is at drawing. The voice isn't in the video:
// its lines are made ahead too and played at their times during playback.
import { speakerOf } from "../cast.ts";
import { NIGHT_END } from "../../../engine/night.ts";
import { lineString } from "../hud.tsx";
import { planAt, type Plan, type Scene } from "../plan.ts";
import { prepareLine, type VoiceKind } from "../../../tts/voice.ts";
import type { TtsLang } from "../../../tts/words.ts";
import { mp4, webm, type Chunk } from "./mux.ts";
import { openStage, Painter, type PainterOpts } from "./painter.ts";

export interface SpokenLine {
  /** video time it starts, seconds */
  t: number;
  text: string;
  /** which host says it (their slot on the team) */
  who: number;
  seconds: number;
  buffer: AudioBuffer | null;
}
export interface Rendered {
  url: string;
  blob: Blob;
  ext: "mp4" | "webm";
  fps: number;
  /** the night's clock (minutes) at each frame */
  minutes: Float32Array;
  lines: SpokenLine[];
  /** playback rate that plays the video at 1× (a slowed-down recording plays faster) */
  rate: number;
  width: number;
  height: number;
  voice: VoiceKind | null;
  /** which night it is (settings, randomizer, night number, language, theme) */
  key: string;
}

export const QUALITY = { fast: [960, 540, 24, 1_000_000], standard: [1280, 720, 30, 1_800_000], sharp: [1920, 1080, 30, 3_500_000] } as const;
export type Quality = keyof typeof QUALITY;

/** The playback clock frame by frame: a minute of night per second, holding while a line is read. */
export async function timeline(sc: Scene, fps: number, voice: { kind: VoiceKind; lang: TtsLang } | null) {
  const minutes: number[] = [];
  const lines: SpokenLine[] = [];
  const plans = new Map<number, Plan>();
  const plan = (m: number) => {
    let p = plans.get(m);
    if (!p) plans.set(m, (p = planAt(sc, m, true)));
    return p;
  };
  let clock = 0;
  let hold = 0;
  let lastCap = "";
  while (clock < NIGHT_END) {
    const p = plan(Math.floor(clock));
    if (p.capKey && p.capKey !== lastCap) {
      lastCap = p.capKey;
      if (voice && p.cap) {
        const text = lineString(p.cap.line);
        const who = p.cap.line.who;
        const made = await prepareLine(text, voice.lang, speakerOf(sc.look.id, who), voice.kind);
        lines.push({ t: minutes.length / fps, text, who, seconds: made.seconds, buffer: made.buffer });
        hold = Math.ceil(Math.min(12, made.seconds + 0.3) * fps);
      }
    }
    minutes.push(clock);
    if (hold > 0) hold--;
    else clock = Math.min(NIGHT_END, clock + 1 / fps);
  }
  // a few seconds on the final picture
  for (let i = 0; i < fps * 4; i++) minutes.push(NIGHT_END);
  return { minutes: Float32Array.from(minutes), lines };
}

async function pickCodec(w: number, h: number, fps: number, bitrate: number): Promise<{ cfg: VideoEncoderConfig; ext: "mp4" | "webm" } | null> {
  if (typeof VideoEncoder === "undefined") return null;
  const v = document.createElement("video");
  const tries: { cfg: VideoEncoderConfig; ext: "mp4" | "webm"; play: string }[] = [
    { cfg: { codec: h > 720 ? "avc1.640028" : "avc1.4d401f", width: w, height: h, bitrate, framerate: fps, avc: { format: "avc" } } as VideoEncoderConfig, ext: "mp4", play: 'video/mp4; codecs="avc1.4d401f"' },
    { cfg: { codec: "vp09.00.40.08", width: w, height: h, bitrate, framerate: fps }, ext: "webm", play: 'video/webm; codecs="vp9"' },
    { cfg: { codec: "vp8", width: w, height: h, bitrate, framerate: fps }, ext: "webm", play: 'video/webm; codecs="vp8"' },
  ];
  for (const t of tries) {
    if (!v.canPlayType(t.play)) continue;
    try {
      const r = await VideoEncoder.isConfigSupported(t.cfg);
      if (r.supported) return { cfg: t.cfg, ext: t.ext };
    } catch {
      /* not this one */
    }
  }
  return null;
}

export interface PrerenderOpts {
  quality: Quality;
  painter: Omit<PainterOpts, "detail" | "live">;
  voice: { kind: VoiceKind; lang: TtsLang } | null;
  key: string;
  onProgress: (done: number, total: number) => void;
  signal: AbortSignal;
}

/** draw and encode the whole night; rejects with an AbortError if cancelled */
export async function prerender(sc: Scene, o: PrerenderOpts): Promise<Rendered> {
  const [w, h, fps, bitrate] = QUALITY[o.quality];
  await document.fonts?.ready;
  const { minutes, lines } = await timeline(sc, fps, o.voice);
  const total = minutes.length;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { alpha: false })!;
  const po = { ...o.painter, detail: w / 1920, live: false };
  const painter = new Painter(sc, po, await openStage(sc, po));
  try {
    const plans = new Map<number, Plan>();
    const draw = (i: number) => {
      const m = Math.floor(minutes[i]);
      let p = plans.get(m);
      if (!p) {
        plans.clear();
        plans.set(m, (p = planAt(sc, m, true)));
      }
      g.setTransform(w / 1920, 0, 0, h / 1080, 0, 0);
      painter.frame(g, p, i / fps, 1 / fps, true);
    };
    const abort = () => {
      throw new DOMException("cancelled", "AbortError");
    };
    const pick = await pickCodec(w, h, fps, bitrate);
    if (pick) {
      const chunks: Chunk[] = [];
      let description: Uint8Array | null = null;
      let failure: Error | null = null;
      const enc = new VideoEncoder({
        output: (chunk, meta) => {
          const data = new Uint8Array(chunk.byteLength);
          chunk.copyTo(data);
          chunks.push({ data, key: chunk.type === "key", ts: chunk.timestamp });
          const d = meta?.decoderConfig?.description;
          if (d && !description) description = new Uint8Array(d instanceof ArrayBuffer ? d : (d as ArrayBufferView).buffer.slice((d as ArrayBufferView).byteOffset, (d as ArrayBufferView).byteOffset + (d as ArrayBufferView).byteLength));
        },
        error: (e) => (failure = e as Error),
      });
      enc.configure(pick.cfg);
      let lastYield = performance.now();
      for (let i = 0; i < total; i++) {
        if (o.signal.aborted) {
          enc.close();
          abort();
        }
        if (failure) throw failure;
        draw(i);
        const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
        enc.encode(frame, { keyFrame: i % (fps * 2) === 0 });
        frame.close();
        // keep the encoder's queue short, and let the page breathe
        while (enc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 2));
        if (performance.now() - lastYield > 40) {
          o.onProgress(i, total);
          await new Promise((r) => setTimeout(r, 0));
          lastYield = performance.now();
        }
      }
      await enc.flush();
      enc.close();
      if (failure) throw failure;
      const blob = pick.ext === "mp4" ? mp4(chunks, description ?? new Uint8Array(), w, h, fps) : webm(chunks, pick.cfg.codec.startsWith("vp09") ? "V_VP9" : "V_VP8", w, h);
      o.onProgress(total, total);
      return { url: URL.createObjectURL(blob), blob, ext: pick.ext, fps, minutes, lines, rate: 1, width: w, height: h, voice: o.voice?.kind ?? null, key: o.key };
    }
    // no WebCodecs: record the canvas in slow motion with MediaRecorder, and play it back faster
    if (typeof MediaRecorder === "undefined" || !canvas.captureStream) throw new Error("This browser can't make videos.");
    const SLOW = 2;
    const stream = canvas.captureStream(0);
    const track = stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void };
    const types = ["video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
    const mime = types.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
    const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: bitrate });
    const parts: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const done = new Promise<void>((r) => (rec.onstop = () => r()));
    rec.start(1000);
    const t0 = performance.now();
    for (let i = 0; i < total; i++) {
      if (o.signal.aborted) {
        rec.stop();
        abort();
      }
      draw(i);
      track.requestFrame?.();
      const due = t0 + ((i + 1) * 1000 * SLOW) / fps;
      const wait = due - performance.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      if (i % 10 === 0) o.onProgress(i, total);
    }
    rec.stop();
    await done;
    const blob = new Blob(parts, { type: rec.mimeType || "video/webm" });
    o.onProgress(total, total);
    return { url: URL.createObjectURL(blob), blob, ext: rec.mimeType.includes("mp4") ? "mp4" : "webm", fps, minutes, lines, rate: SLOW, width: w, height: h, voice: o.voice?.kind ?? null, key: o.key };
  } finally {
    painter.release();
  }
}

/** the frame shown at a minute of the night */
export function frameAt(r: Rendered, minute: number): number {
  let lo = 0, hi = r.minutes.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (r.minutes[mid] < minute) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
