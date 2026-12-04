// Clicks and backs, one set per kind of theme. The recordings are CC0 (public/sfx/CREDITS.json).
// Ballot, Encyclopedia and High contrast stay quiet. `sound off` (and the Sounds switch) mutes everything,
// including the Terminal keyboard.
import { useSyncExternalStore } from "react";
import type { ThemeId } from "../theme/themes.ts";
import { keyClick, onSound, soundOn } from "./tty/keys.ts";

export type UiSound = "click" | "back";

/** which recording set a theme uses; absent means that theme is silent */
export const THEME_KIT: Partial<Record<ThemeId, string>> = {
  newgen: "newgen",
  redmond: "retro",
  aqua: "aqua",
  aero: "aero",
  view: "aero",
  metro: "metro",
  fluent: "fluent",
  "fluent-dark": "fluent",
  glass: "glass",
  "glass-dark": "glass",
  material: "material",
  "material-dark": "material",
  adwaita: "gnome",
  "adwaita-dark": "gnome",
  night: "night",
  ddhq: "desk",
  broadsheet: "print",
  charter: "print",
  nyt: "print",
  blueprint: "blueprint",
  civics: "civics",
  terminal: "terminal",
};

const FILES = ["click", "back"] as const;
let ctx: AudioContext | null = null;
const buffers = new Map<string, AudioBuffer>();
let warming: Promise<void> | null = null;
let last = 0;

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

function warm(): Promise<void> {
  if (warming) return warming;
  if (typeof document === "undefined") return Promise.resolve();
  const c = audio();
  if (!c) return Promise.resolve();
  const kits = [...new Set(Object.values(THEME_KIT))].filter((k) => k !== "terminal");
  warming = Promise.all(
    kits.flatMap((kit) =>
      FILES.map(async (kind) => {
        const key = `${kit}-${kind}`;
        if (buffers.has(key)) return;
        const res = await fetch(new URL(`sfx/${key}.ogg`, document.baseURI).href);
        if (!res.ok) return;
        buffers.set(key, await c.decodeAudioData(await res.arrayBuffer()));
      }),
    ),
  )
    .then(() => undefined)
    .catch(() => undefined);
  return warming;
}

function playBuf(c: AudioContext, buf: AudioBuffer, kind: UiSound) {
  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = 0.97 + Math.random() * 0.06;
  const g = c.createGain();
  g.gain.value = kind === "back" ? 0.5 : 0.42;
  src.connect(g).connect(c.destination);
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
  const key = `${kit}-${kind}`;
  const buf = buffers.get(key);
  if (!buf) {
    void warm().then(() => {
      const ready = buffers.get(key);
      if (ready && soundOn()) playBuf(c, ready, kind);
    });
    return;
  }
  playBuf(c, buf, kind);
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
