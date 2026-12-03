// One way to read a caption aloud. Three kinds of voice: neural English voices (tts/neural.ts) when
// picked and loaded; otherwise the device's own voices, a different one cast for each host where the
// device has enough; otherwise the built-in synthesiser, which reads every language.
import { deviceSeconds, hasDeviceVoice, speakDevice, stopDevice } from "./device.ts";
import { loadNeural, neuralBuffer, neuralPieces, neuralState, prefetchNeural } from "./neural.ts";
import { audioContext, canSpeak, lineBuffer, speak, stopSpeaking, type Voice } from "./synth.ts";
import type { TtsLang } from "./words.ts";

export type VoiceKind = "device" | "builtin" | "neural";
/** what the user picked: the best available, always the built-in voice, or neural voices (English) */
export type VoicePref = "auto" | "builtin" | "neural";

/** how one host sounds in each kind of voice (made by ui/night/cast.tsx) */
export interface Speaker {
  /** the built-in synthesiser's voice */
  synth: Voice;
  gender: "f" | "m";
  dialect: "us" | "gb";
  /** the neural voice's name */
  neural: string;
  /** which host this is on the team (0 anchor, 1 wall, 2 analyst) */
  slot: number;
  rate: number;
  /** identifies the team, for casting device voices once per team */
  team: string;
}

export const neuralLangs = (lang: string) => lang === "en";

export function voiceFor(lang: string, pref: VoicePref): VoiceKind | null {
  if (!canSpeak(lang)) return null;
  if (pref === "neural" && neuralLangs(lang)) {
    if (neuralState() === "ready") return "neural";
    if (neuralState() === "idle") void loadNeural();
  }
  if (pref !== "builtin" && hasDeviceVoice(lang)) return "device";
  return "builtin";
}

const clean = (s: string) => s.replace(/[·​]+/g, " ");

/** counts lines started, so a line cut off mid-way doesn't carry on with its next sentence */
let turn = 0;

/** say a line in a host's voice; resolves when it has been said (or cut off) */
export async function sayLine(text: string, lang: TtsLang, sp: Speaker, team: Speaker[], kind: VoiceKind, ready?: AudioBuffer | null): Promise<void> {
  stopAll();
  const mine = ++turn;
  if (kind === "neural") {
    const c = audioContext();
    if (ready) return speak(clean(text), lang, sp.synth, ready);
    if (c) {
      // sentence by sentence: the first plays as soon as it's made while the rest are still being made
      const pieces = neuralPieces(c, clean(text), sp.neural, sp.rate);
      let said = false;
      for (const p of pieces) {
        const buf = await p;
        if (turn !== mine) return;
        if (!buf) break;
        await speak(clean(text), lang, sp.synth, buf);
        said = true;
        if (turn !== mine) return;
      }
      if (said) return;
    }
    kind = hasDeviceVoice(lang) ? "device" : "builtin";
  }
  if (kind === "device") return speakDevice(clean(text), lang, sp, team);
  return speak(clean(text), lang, sp.synth, ready);
}

/** have a line made ahead of time where that helps (neural voices), so it plays without a wait */
export function prefetchLine(text: string, sp: Speaker, kind: VoiceKind | null) {
  if (kind === "neural") prefetchNeural(clean(text), sp.neural, sp.rate);
}

export function stopAll() {
  turn++;
  stopSpeaking();
  stopDevice();
}

/** a line made ahead of time (for a pre-rendered night): its length, and its audio where the voice can be recorded */
export async function prepareLine(text: string, lang: TtsLang, sp: Speaker, kind: VoiceKind): Promise<{ seconds: number; buffer: AudioBuffer | null }> {
  if (kind === "device") return { seconds: deviceSeconds(clean(text), lang), buffer: null };
  if (kind === "neural") {
    const c = audioContext();
    const buf = c ? await neuralBuffer(c, clean(text), sp.neural, sp.rate) : null;
    if (buf) return { seconds: buf.duration, buffer: buf };
  }
  const buffer = lineBuffer(clean(text), lang, sp.synth);
  return { seconds: buffer ? buffer.duration : 0, buffer };
}
