// Neon Stream's laughs. Three real recordings, all CC0, played when a result goes the stream's way:
//   a mild chuckle (jodybruchon, freesound.org/s/459455),
//   a proper laugh (moxobna, freesound.org/s/44884),
//   a big laugh (arbernaut, freesound.org/s/450528).
// The broadcast stays fictional, so these are not taken from any real channel.
import type { MomentKind } from "../nightScript.ts";

export type LaughKind = "chuckle" | "laugh" | "cackle";

const FILES: Record<LaughKind, string> = {
  chuckle: "laugh-chuckle.ogg",
  laugh: "laugh-mid.ogg",
  cackle: "laugh-big.ogg",
};

/** which laugh a call deserves. The stream leans right, so it laughs when that side is winning. */
export function laughFor(kind: MomentKind, theirs: boolean): LaughKind | null {
  if (kind === "win" || kind === "landslide") return theirs ? "cackle" : null;
  if (kind === "mega" || kind === "nail" || kind === "flip24" || kind === "leadflip") return theirs ? "laugh" : null;
  if (kind === "shock") return theirs ? "laugh" : "chuckle";
  if (kind === "third") return theirs ? "laugh" : null;
  if (kind === "safe" || kind === "first" || kind === "batch") return theirs ? "chuckle" : null;
  return null;
}

let ctx: AudioContext | null = null;
const buffers = new Map<LaughKind, AudioBuffer>();
let warming: Promise<void> | null = null;
let failed = false;
let last = 0;
let current: AudioBufferSourceNode | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

/** Fetch the clips. Call this from the play button so the browser will allow sound. */
export function warmLaughs(): Promise<void> {
  const c = audio();
  if (!c) return Promise.resolve();
  if (c.state === "suspended") void c.resume();
  if (failed || buffers.size === 3) return Promise.resolve();
  if (warming) return warming;
  warming = Promise.all(
    (Object.keys(FILES) as LaughKind[]).map(async (kind) => {
      const res = await fetch(new URL("night/" + FILES[kind], document.baseURI).href);
      if (!res.ok) throw new Error(String(res.status));
      buffers.set(kind, await c.decodeAudioData(await res.arrayBuffer()));
    }),
  )
    .then(() => undefined)
    .catch(() => {
      failed = true;
      buffers.clear();
    })
    .finally(() => {
      warming = null;
    });
  return warming;
}

/** play one laugh. A big laugh cuts off a smaller one; chuckles don't pile up. */
export function laugh(kind: LaughKind) {
  const c = audio();
  if (!c) return;
  if (c.state === "suspended") void c.resume();
  const now = performance.now();
  const gap = kind === "chuckle" ? 4000 : 1600;
  if (now - last < gap && kind !== "cackle") return;
  const buf = buffers.get(kind);
  if (!buf) {
    void warmLaughs().then(() => {
      if (buffers.get(kind)) laugh(kind);
    });
    return;
  }
  last = now;
  if (current) {
    try {
      current.stop();
    } catch {
      /* already ended */
    }
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = 0.96 + Math.random() * 0.08;
  const g = c.createGain();
  g.gain.value = kind === "cackle" ? 0.85 : kind === "laugh" ? 0.7 : 0.55;
  src.connect(g).connect(c.destination);
  src.start();
  current = src;
  src.onended = () => {
    if (current === src) current = null;
  };
}
