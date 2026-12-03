// One way to read a caption aloud: the device's natural voices where it has one for the language,
// otherwise the built-in synthesiser.
import { deviceSeconds, hasDeviceVoice, speakDevice, stopDevice } from "./device.ts";
import { canSpeak, lineBuffer, speak, stopSpeaking, VOICES } from "./synth.ts";
import type { TtsLang } from "./words.ts";

export type VoiceKind = "device" | "builtin";
/** what the user picked: the best available, or always the built-in voice */
export type VoicePref = "auto" | "builtin";

export function voiceFor(lang: string, pref: VoicePref): VoiceKind | null {
  if (!canSpeak(lang)) return null;
  if (pref !== "builtin" && hasDeviceVoice(lang)) return "device";
  return "builtin";
}

const clean = (s: string) => s.replace(/[·​]+/g, " ");

/** say a line in a presenter's voice (`who`: an index into VOICES); resolves when it has been said (or cut off) */
export function sayLine(text: string, lang: TtsLang, who: number, kind: VoiceKind, ready?: AudioBuffer | null): Promise<void> {
  stopAll();
  const v = VOICES[who] ?? VOICES[0];
  if (kind === "device") return speakDevice(clean(text), lang, v.dev, v.rate / (v.dev === 1 ? 1.06 : 1));
  return speak(clean(text), lang, VOICES[who] ?? VOICES[0], ready);
}

export function stopAll() {
  stopSpeaking();
  stopDevice();
}

/** a line made ahead of time (for a pre-rendered night): its length, and the audio for the built-in voice */
export function prepareLine(text: string, lang: TtsLang, who: number, kind: VoiceKind): { seconds: number; buffer: AudioBuffer | null } {
  if (kind === "device") return { seconds: deviceSeconds(clean(text), lang), buffer: null };
  const buffer = lineBuffer(clean(text), lang, VOICES[who] ?? VOICES[0]);
  return { seconds: buffer ? buffer.duration : 0, buffer };
}
