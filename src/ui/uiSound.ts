// Clicks and backs for three themes. The recordings are named in public/sfx/CREDITS.json.
// Every other theme is silent. `sound off` (and the Sounds switch) mutes these and the Terminal keyboard.
import { useSyncExternalStore } from "react";
import type { ThemeId } from "../theme/themes.ts";
import { keyClick, onSound, soundOn } from "./tty/keys.ts";

export type UiSound = "click" | "back";

/** which recording set a theme uses; absent means that theme is silent */
export const THEME_KIT: Partial<Record<ThemeId, string>> = {
  newgen: "newgen",
  aero: "aero",
  view: "aero",
  terminal: "terminal",
};

const buffers = new Map<string, AudioBuffer>();
let ctx: AudioContext | null = null;
let warming: Promise<void> | null = null;
let last = 0;
let current: AudioBufferSourceNode | null = null;

function audio(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function kitNow(): string | undefined {
  const id = document.documentElement.dataset.theme as ThemeId | undefined;
  return id ? THEME_KIT[id] : undefined;
}

/** New Generation has a click and a back. Aero and View share one navigation clip. */
export function soundFile(kit: string, kind: UiSound): string | null {
  if (kit === "terminal") return null;
  if (kit === "aero") return "sfx/aero.ogg";
  return `sfx/${kit}-${kind}.ogg`;
}

function bufKey(kit: string, kind: UiSound): string | null {
  const file = soundFile(kit, kind);
  return file ? file.slice(4, -4) : null;
}

function warm(): Promise<void> {
  if (warming) return warming;
  if (typeof document === "undefined") return Promise.resolve();
  const c = audio();
  if (!c) return Promise.resolve();
  const keys = [...new Set(Object.values(THEME_KIT))].flatMap((kit) =>
    kit === "terminal" ? [] : (["click", "back"] as const).map((kind) => bufKey(kit, kind)).filter((k): k is string => !!k),
  );
  warming = Promise.all(
    [...new Set(keys)].map(async (key) => {
      if (buffers.has(key)) return;
      const res = await fetch(new URL(`sfx/${key}.ogg`, document.baseURI).href);
      if (!res.ok) return;
      buffers.set(key, await c.decodeAudioData(await res.arrayBuffer()));
    }),
  )
    .then(() => undefined)
    .catch(() => undefined);
  return warming;
}

function playBuf(c: AudioContext, buf: AudioBuffer, kind: UiSound, steady: boolean) {
  if (current) {
    try {
      current.stop();
    } catch {
      /* already finished */
    }
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = steady ? 1 : 0.97 + Math.random() * 0.06;
  const g = c.createGain();
  g.gain.value = kind === "back" ? 0.5 : 0.42;
  src.connect(g).connect(c.destination);
  current = src;
  src.onended = () => {
    if (current === src) current = null;
  };
  src.start();
}

/** a click, or the sound of going back, for the theme on screen now */
export function uiSound(kind: UiSound = "click") {
  if (!soundOn()) return;
  const kit = kitNow();
  if (!kit) return;
  if (kit === "terminal") {
    keyClick(kind === "back" ? "back" : "key");
    return;
  }
  const c = audio();
  if (!c) return;
  if (c.state === "suspended") void c.resume();
  const key = bufKey(kit, kind);
  if (!key) return;
  const buf = buffers.get(key);
  if (!buf) {
    void warm().then(() => {
      const ready = buffers.get(key);
      if (ready && soundOn()) playBuf(c, ready, kind, kit === "aero");
    });
    return;
  }
  playBuf(c, buf, kind, kit === "aero");
}

function pressed(e: Event): HTMLElement | null {
  const t = e.target;
  if (!(t instanceof Element)) return null;
  if (t.closest("[data-nosound]")) return null;
  if (t instanceof HTMLInputElement && (t.type === "checkbox" || t.type === "radio")) return t;
  if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return null;
  const el = t.closest("button, a, [role='button'], [role='tab'], [role='radio'], [role='switch'], summary, label");
  if (!(el instanceof HTMLElement)) return null;
  if (el.tagName === "LABEL") {
    const box = el.querySelector("input");
    if (box instanceof HTMLInputElement && box.type !== "checkbox" && box.type !== "radio") return null;
  }
  if (el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true") return null;
  return el;
}

/** buttons click, back buttons step back. Call once. */
export function installUiSound() {
  if (typeof document === "undefined") return;
  const go = (kind: UiSound) => {
    const now = performance.now();
    if (now - last < 45) return;
    last = now;
    uiSound(kind);
  };
  document.addEventListener(
    "click",
    (e) => {
      const el = pressed(e);
      if (!el) return;
      // the Terminal theme already clicks for keys; a keyboard-activated button would sound twice
      if (kitNow() === "terminal" && e.detail === 0) return;
      const back = el.classList.contains("back") || el.classList.contains("page-back");
      go(back ? "back" : "click");
    },
    true,
  );
  document.addEventListener(
    "change",
    (e) => {
      const t = e.target;
      if (t instanceof HTMLSelectElement && !t.closest("[data-nosound]")) go("click");
    },
    true,
  );
  document.addEventListener("pointerdown", () => void warm(), { once: true, capture: true });
}

export function useUiSound(): boolean {
  return useSyncExternalStore(onSound, soundOn, () => true);
}
