// The device's own voices (the Web Speech API): natural-sounding where the browser has a voice for
// the language. The broadcast prefers them, and falls back to the built-in synthesiser for
// languages the device can't read (Latin, Old English, Hawaiian, often Tagalog).
import type { TtsLang } from "./words.ts";

const synthApi = (): SpeechSynthesis | null => (typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null);

/** BCP 47 prefixes a device voice may carry for each language (none: the device can't read it) */
const TAGS: Partial<Record<TtsLang, string[]>> = {
  en: ["en-US", "en-GB", "en"], es: ["es-US", "es-MX", "es-ES", "es"], de: ["de"], fr: ["fr-FR", "fr"], it: ["it"], ru: ["ru"], he: ["he", "iw"],
  ko: ["ko"], ja: ["ja"], tl: ["fil", "tl"],
};

let voices: SpeechSynthesisVoice[] = [];
const listeners = new Set<() => void>();
function load() {
  const s = synthApi();
  if (!s) return;
  voices = s.getVoices();
  listeners.forEach((f) => f());
}
if (synthApi()) {
  load();
  synthApi()!.addEventListener?.("voiceschanged", load);
}
export const onVoices = (f: () => void) => (listeners.add(f), () => listeners.delete(f));

const FEMALE = /female|woman|samantha|victoria|karen|moira|tessa|fiona|zira|aria|jenny|michelle|monica|paulina|anna|amelie|amélie|alice|federica|milena|yuna|kyoko|carmit|sara|helena|elsa|hedda|katja|denise|elvira|laura|lucia|sabina|catherine|hazel|susan|libby|sonia|natasha|ava|allison|serena|joana|luciana|marie|julie|google us english|google uk english female|nanami|sun-hi|seoyeon|blessica|ana/i;
const MALE = /\bmale\b|daniel|alex|fred|david|mark|guy|ryan|jorge|diego|thomas|luca|yuri|otoya|aaron|arthur|gordon|reed|rocko|eddy|grandpa|ralph|albert|conrad|stefan|henri|paul|pablo|alvaro|cosimo|dmitry|keita|injoon|hyunsu|angelo|google uk english male|tom|oliver|james|george/i;
const quality = (v: SpeechSynthesisVoice) => (/natural|neural|online|premium|enhanced|siri/i.test(v.name) ? 3 : 0) + (/google/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);

/** the device voices for a language, best first */
export function deviceVoices(lang: TtsLang): SpeechSynthesisVoice[] {
  const tags = TAGS[lang];
  if (!tags || !voices.length) return [];
  const rank = (v: SpeechSynthesisVoice) => {
    const l = v.lang.replace("_", "-").toLowerCase();
    const i = tags.findIndex((t) => l === t.toLowerCase() || l.startsWith(t.toLowerCase() + "-") || l === t.toLowerCase().split("-")[0]);
    return i < 0 ? -1 : (tags.length - i) * 10 + quality(v);
  };
  return voices.filter((v) => rank(v) >= 0).sort((a, b) => rank(b) - rank(a));
}
export const hasDeviceVoice = (lang: TtsLang) => deviceVoices(lang).length > 0;

/** pick a voice for each of the three presenters: a woman, a man, a woman, all different if possible */
function castVoices(lang: TtsLang): { v: SpeechSynthesisVoice; pitch: number }[] {
  const all = deviceVoices(lang);
  if (!all.length) return [];
  const f = all.filter((v) => FEMALE.test(v.name) && !MALE.test(v.name));
  const m = all.filter((v) => MALE.test(v.name));
  const anchor = f[0] ?? all[0];
  const theo = m[0] ?? all.find((v) => v !== anchor) ?? all[0];
  const rosa = f.find((v) => v !== anchor) ?? all.find((v) => v !== anchor && v !== theo) ?? anchor;
  // when two presenters must share a voice, pitch tells them apart
  return [
    { v: anchor, pitch: 1 },
    { v: theo, pitch: theo === anchor ? 0.78 : 1 },
    { v: rosa, pitch: rosa === anchor ? 1.18 : 1 },
  ];
}

let current: SpeechSynthesisUtterance | null = null;
let finish: (() => void) | null = null;

export function stopDevice() {
  const s = synthApi();
  current = null;
  finish?.();
  finish = null;
  if (s && (s.speaking || s.pending)) s.cancel();
}

/** Say a line with a device voice; resolves when it ends or is cut off (or at once if it can't). */
export function speakDevice(text: string, lang: TtsLang, who: number, rate = 1): Promise<void> {
  const s = synthApi();
  const cast = castVoices(lang);
  if (!s || !cast.length) return Promise.resolve();
  stopDevice();
  const pick = cast[Math.max(0, Math.min(2, who))];
  const u = new SpeechSynthesisUtterance(text);
  u.voice = pick.v;
  u.lang = pick.v.lang;
  u.pitch = pick.pitch;
  u.rate = Math.max(0.6, Math.min(1.6, (who === 1 ? 1.06 : 1) * rate));
  current = u;
  return new Promise((resolve) => {
    // a safety net: some browsers never fire onend
    const guard = setTimeout(() => end(), 1500 + text.length * 110);
    const end = () => {
      clearTimeout(guard);
      if (current === u) current = null;
      if (finish === resolve) finish = null;
      resolve();
    };
    finish = resolve;
    u.onend = end;
    u.onerror = end;
    s.speak(u);
  });
}

/** a rough length for a line read by a device voice, in seconds (for planning a pre-rendered night) */
export function deviceSeconds(text: string, lang: TtsLang): number {
  const cjk = lang === "ja" || lang === "ko";
  const chars = [...text].length;
  return 0.4 + (cjk ? chars / 7.5 : chars / 15.5);
}
