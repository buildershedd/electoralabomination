// The website reads a live update aloud (SpaceXSI). The apps keep their own voices and do not call this.
import { textLang } from "../../i18n/core.ts";
import { speakLiveLine } from "../../tts/spacexsi.functions.ts";
import { liveLineSpoken, type Update } from "./live.ts";

const VOICE_KEY = "ea-live-voice";

/** the published site and the preview, not the desktop, Mac or Android app */
export function onTheWeb(): boolean {
  if (typeof window === "undefined") return false;
  if (/\bEAApp\//.test(navigator.userAgent)) return false;
  const w = window as unknown as { eaWindow?: unknown; eaDesktop?: unknown; Capacitor?: { isNativePlatform?: () => boolean }; webkit?: { messageHandlers?: Record<string, unknown> } };
  return !w.eaWindow && !w.eaDesktop && !w.Capacitor?.isNativePlatform?.() && !w.webkit?.messageHandlers?.ea;
}

export function liveVoiceOn(): boolean {
  try {
    return localStorage.getItem(VOICE_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setLiveVoice(on: boolean) {
  try {
    localStorage.setItem(VOICE_KEY, on ? "1" : "0");
  } catch {
    /* storage unavailable */
  }
}

let current: HTMLAudioElement | null = null;
let currentUrl = "";
let busy = false;
let pending: { id: string; text: string } | null = null;
const said = new Set<string>();

/** pinyin is Latin letters; the speech API has no code for it, so it is read as English */
function spokenLanguage(): string {
  const id = textLang();
  return id === "py" ? "en" : id;
}

function stop() {
  if (current) {
    current.pause();
    current.src = "";
  }
  current = null;
  if (currentUrl) URL.revokeObjectURL(currentUrl);
  currentUrl = "";
}

async function play(id: string, text: string) {
  busy = true;
  said.add(id);
  try {
    const out = await speakLiveLine({ data: { text, language: spokenLanguage() } });
    if (!out.ok) return;
    const bin = atob(out.audio);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    stop();
    currentUrl = URL.createObjectURL(new Blob([bytes], { type: out.type }));
    const audio = new Audio(currentUrl);
    current = audio;
    await audio.play();
    await new Promise<void>((done) => {
      audio.onended = () => done();
      audio.onerror = () => done();
    });
  } catch {
    /* no voice here: the count carries on in silence */
  } finally {
    busy = false;
    const next = pending;
    pending = null;
    if (next && next.id !== id) void play(next.id, next.text);
  }
}

/** read this update, unless it was just read or the speed makes it noise */
export function sayLiveUpdate(id: string, text: string, kind: Update["kind"], speed: number) {
  if (!onTheWeb() || !liveVoiceOn() || !liveLineSpoken(kind, speed) || !text || said.has(id)) return;
  if (busy) {
    pending = { id, text };
    return;
  }
  void play(id, text);
}

export function stopLiveVoice() {
  pending = null;
  stop();
}

/** a restarted night should be read again */
export function resetLiveVoice() {
  pending = null;
  said.clear();
  stop();
}
