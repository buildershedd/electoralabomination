// The Terminal theme's keyboard. Each key plays a real IBM 5150 buckling-spring click (press, then the
// release), recorded with a KM184 and released to the public domain:
// https://archive.org/details/ibm-5150-sounds
// `sound off` switches every theme's sounds off, remembered in this browser.

export type KeyKind = "key" | "space" | "enter" | "back";

const FILES: Record<KeyKind, string> = { key: "key.ogg", space: "space.ogg", enter: "enter.ogg", back: "back.ogg" };

let ctx: AudioContext | null = null;
const buffers = new Map<KeyKind, AudioBuffer>();
let warming: Promise<void> | null = null;
let failed = false;
let on = (() => {
  try {
    return localStorage.getItem("ea-tty-sound") !== "off";
  } catch {
    return true;
  }
})();
const soundSubs = new Set<() => void>();
export function onSound(fn: () => void) {
  soundSubs.add(fn);
  return () => soundSubs.delete(fn);
}
export const soundOn = () => on;
export function setSound(v: boolean) {
  on = v;
  try {
    localStorage.setItem("ea-tty-sound", v ? "on" : "off");
  } catch {
    /* storage unavailable */
  }
  soundSubs.forEach((f) => f());
  if (v) void warmKeys();
}

function audio(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

/** Fetch and decode the clicks so the first key isn't silent. Safe to call more than once. */
export function warmKeys(): Promise<void> {
  if (failed || buffers.size === 4) return Promise.resolve();
  if (warming) return warming;
  if (typeof document === "undefined") return Promise.resolve();
  const c = audio();
  if (!c) return Promise.resolve();
  warming = Promise.all(
    (Object.keys(FILES) as KeyKind[]).map(async (kind) => {
      const res = await fetch(new URL("tty/" + FILES[kind], document.baseURI).href);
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

/** one key going down and coming back up */
export function keyClick(kind: KeyKind = "key") {
  if (!on) return;
  const c = audio();
  if (!c) return;
  if (c.state === "suspended") void c.resume();
  const buf = buffers.get(kind);
  if (!buf) {
    void warmKeys().then(() => {
      const ready = buffers.get(kind);
      if (ready && on) play(c, ready, kind);
    });
    return;
  }
  play(c, buf, kind);
}

function play(c: AudioContext, buf: AudioBuffer, kind: KeyKind) {
  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = 0.97 + Math.random() * 0.06;
  const g = c.createGain();
  g.gain.value = kind === "enter" || kind === "space" ? 0.72 : 0.58;
  src.connect(g).connect(c.destination);
  src.start();
}

/** what a key press sounds like */
export const kindOf = (key: string): KeyKind | null => (key === "Enter" ? "enter" : key === " " ? "space" : key === "Backspace" || key === "Delete" ? "back" : key.length === 1 ? "key" : null);
