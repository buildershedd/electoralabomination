// The built-in voice: a small formant synthesiser (a glottal pulse and noise through five resonators),
// fed by the letter-to-sound rules. No voices to install; works offline.
import { isVowel, textToPhonemes, type Pause, type Word } from "./g2p.ts";
import { normalise, type TtsLang } from "./words.ts";

export const TTS_LANGS: TtsLang[] = ["en", "es", "de", "fr", "it", "ru", "he", "la", "oe", "ko", "ja", "tl", "haw"];
export const canSpeak = (lang: string): lang is TtsLang => (TTS_LANGS as string[]).includes(lang) && typeof window !== "undefined" && !!(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);

export interface Voice {
  /** pitch, Hz */
  f0: number;
  /** formant scale (shorter vocal tract: higher) */
  k: number;
  /** speaking rate (1 = normal) */
  rate: number;
}
/** every presenter's voice (ui/night/cast.tsx says whose is whose); `dev` is the device voice to use
 *  instead (0 and 2 two different higher voices, 1 a lower one) */
export const VOICES: (Voice & { dev: number })[] = [
  { f0: 196, k: 1.16, rate: 1, dev: 0 }, // the studio's anchor
  { f0: 112, k: 1, rate: 1.08, dev: 1 }, // the studio's data desk
  { f0: 214, k: 1.2, rate: 0.97, dev: 2 }, // the studio's analyst
  { f0: 104, k: 0.98, rate: 1, dev: 1 }, // the big board's anchor
  { f0: 128, k: 1.03, rate: 1.2, dev: 1 }, // the big board's map man, always in a hurry
  { f0: 98, k: 0.96, rate: 1.05, dev: 1 }, // the alert desk's anchor
  { f0: 226, k: 1.2, rate: 1.1, dev: 2 }, // the alert desk's contributor
  { f0: 106, k: 0.98, rate: 0.93, dev: 1 }, // the public broadcaster's presenter
  { f0: 188, k: 1.14, rate: 0.92, dev: 0 }, // the public broadcaster's psephologist
  { f0: 238, k: 1.22, rate: 0.84, dev: 2 }, // the central broadcaster's announcer: high, slow, declaiming
  { f0: 126, k: 1.05, rate: 1.24, dev: 1 }, // the stream's host
  { f0: 142, k: 1.07, rate: 1.26, dev: 1 }, // the stream's co-host
  { f0: 118, k: 1.02, rate: 1.16, dev: 1 }, // the stream's map guy
];

type Kind = "v" | "n" | "l" | "f" | "p" | "h";
interface Ph {
  k: Kind;
  voiced: boolean;
  f: [number, number, number];
  d: number;
  /** noise: centre, bandwidth, amplitude */
  nf?: number;
  nb?: number;
  na?: number;
}
const P = (k: Kind, voiced: boolean, f: [number, number, number], d: number, nf?: number, nb?: number, na?: number): Ph => ({ k, voiced, f, d, nf, nb, na });
const PH: Record<string, Ph> = {
  i: P("v", true, [280, 2250, 2890], 105), I: P("v", true, [400, 1920, 2560], 75), e: P("v", true, [420, 2050, 2600], 100), E: P("v", true, [580, 1800, 2500], 90),
  Q: P("v", true, [690, 1660, 2490], 110), a: P("v", true, [750, 1300, 2450], 110), A: P("v", true, [710, 1100, 2540], 110), O: P("v", true, [590, 880, 2540], 110),
  o: P("v", true, [450, 820, 2450], 105), U: P("v", true, [450, 1030, 2380], 80), u: P("v", true, [310, 870, 2250], 105), V: P("v", true, [640, 1190, 2390], 85),
  "@": P("v", true, [500, 1500, 2500], 55), "3": P("v", true, [490, 1350, 1690], 110), y: P("v", true, [280, 1800, 2200], 100), "2": P("v", true, [420, 1500, 2300], 100),
  Y: P("v", true, [350, 1500, 2500], 95), M: P("v", true, [330, 1400, 2400], 85),
  m: P("n", true, [280, 1000, 2200], 70), n: P("n", true, [280, 1600, 2600], 62), N: P("n", true, [280, 2000, 2700], 70), J: P("n", true, [280, 2100, 2800], 70),
  l: P("l", true, [360, 1100, 2700], 62), L: P("l", true, [300, 2000, 2800], 70), r: P("l", true, [330, 1100, 1500], 50), w: P("l", true, [300, 650, 2200], 50),
  j: P("l", true, [270, 2200, 3000], 50),
  f: P("f", false, [300, 1000, 2300], 90, 5500, 4000, 0.12), v: P("f", true, [300, 1000, 2300], 70, 5000, 3000, 0.04),
  T: P("f", false, [300, 1500, 2600], 90, 6000, 5000, 0.12), D: P("f", true, [300, 1500, 2600], 55, 6000, 5000, 0.05),
  s: P("f", false, [300, 1800, 2700], 100, 5600, 2200, 0.55), z: P("f", true, [300, 1800, 2700], 80, 5600, 2200, 0.28),
  S: P("f", false, [300, 2000, 2700], 100, 3000, 1600, 0.55), Z: P("f", true, [300, 2000, 2700], 80, 3000, 1600, 0.25),
  x: P("f", false, [400, 1400, 2400], 90, 1700, 1400, 0.35), C: P("f", false, [300, 2100, 2900], 90, 3600, 1600, 0.4),
  h: P("h", false, [500, 1500, 2500], 60, 1500, 3000, 0.22),
  p: P("p", false, [250, 900, 2200], 75, 1200, 2500, 0.45), b: P("p", true, [250, 900, 2200], 60, 1200, 2500, 0.3),
  t: P("p", false, [300, 1800, 2700], 75, 4200, 3000, 0.45), d: P("p", true, [300, 1800, 2700], 60, 4200, 3000, 0.3),
  k: P("p", false, [300, 2000, 2600], 80, 2300, 1800, 0.45), g: P("p", true, [300, 2000, 2600], 65, 2300, 1800, 0.3),
  // a quick tongue tap, and a glottal stop (a moment of closure with no burst)
  R: P("p", true, [320, 1500, 2500], 28, 3000, 2500, 0.04), "7": P("p", false, [450, 1500, 2500], 45, 1000, 1000, 0),
};
// affricates as two phonemes
const SPLIT: Record<string, string[]> = { tS: ["t", "S"], dZ: ["d", "Z"] };

interface Frame {
  f1: number;
  f2: number;
  f3: number;
  av: number;
  ah: number;
  af: number;
  nf: number;
  nb: number;
  pitch: number;
  /** nasal murmur: widen F1 and damp the upper formants */
  nas: number;
}
const FRAME = 0.005;

/** a moving average over frames (for smooth formant and pitch movement) */
function smooth(xs: number[], half: number): number[] {
  if (half <= 0) return xs;
  const out = new Array<number>(xs.length);
  let sum = 0;
  let n = 0;
  for (let i = 0; i < Math.min(xs.length, half); i++) (sum += xs[i]), n++;
  for (let i = 0; i < xs.length; i++) {
    const add = i + half;
    const drop = i - half - 1;
    if (add < xs.length) (sum += xs[add]), n++;
    if (drop >= 0) (sum -= xs[drop]), n--;
    out[i] = sum / n;
  }
  return out;
}

/**
 * Phonemes to 5 ms frames of synthesis parameters. The melody works like a newsreader's: each
 * phrase starts a little high and drifts down, stressed syllables get a pitch accent (the first one
 * of a phrase the biggest), a comma lifts the end of its phrase, a statement falls at the end, a
 * question rises and an exclamation spreads the range. Phrase-final syllables stretch, unstressed
 * vowels shrink, and formants glide between sounds instead of jumping.
 */
function frames(items: (Word | Pause)[], voice: Voice): Frame[] {
  const out: Frame[] = [];
  const pitchT: number[] = [];
  const silent = (n: number) => {
    for (let i = 0; i < n; i++) {
      out.push({ f1: 450, f2: 1500, f3: 2500, av: 0, ah: 0, af: 0, nf: 3000, nb: 1000, pitch: 0, nas: 0 });
      pitchT.push(NaN);
    }
  };
  // phrases (split at any pause), each knowing how it ends
  type Phrase = { words: Word[]; end: Pause | null };
  const phrases: Phrase[] = [];
  let cur: Word[] = [];
  for (const it of items) {
    if (typeof it === "string") {
      if (cur.length) phrases.push({ words: cur, end: it });
      else if (phrases.length && it !== ",") phrases[phrases.length - 1].end = it;
      cur = [];
    } else cur.push(it);
  }
  if (cur.length) phrases.push({ words: cur, end: "." });

  let prevF: [number, number, number] = [500, 1500, 2500];
  let sentenceStart = true;
  for (const ph0 of phrases) {
    const { words, end } = ph0;
    const range = end === "!" ? 1.35 : 1;
    const totalPh = words.reduce((a, w) => a + w.ph.length, 0) || 1;
    let seen = 0;
    let accents = 0;
    words.forEach((w, wi) => {
      const lastWord = wi === words.length - 1;
      const ph = w.ph.flatMap((p) => SPLIT[p] ?? [p]);
      const stressAt = w.stress >= 0 ? ph.indexOf(w.ph[w.stress], Math.max(0, w.stress - 1)) : -1;
      // the last vowel of the phrase carries the boundary tone
      let lastV = -1;
      if (lastWord) for (let i = ph.length - 1; i >= 0; i--) if (isVowel(ph[i])) { lastV = i; break; }
      ph.forEach((p, pi) => {
        const def = PH[p];
        if (!def) return;
        const pos = (seen + pi) / totalPh;
        const stressed = pi === stressAt;
        // baseline: declination over the phrase (a sentence starts a bit higher than a phrase after a comma)
        let pitch = voice.f0 * ((sentenceStart ? 1.08 : 1.02) - 0.2 * pos);
        if (stressed && isVowel(p)) {
          pitch *= 1 + (accents === 0 ? 0.24 : 0.13) * range * (lastWord ? 0.6 : 1);
          accents++;
        }
        if (lastV >= 0 && pi >= lastV) pitch = voice.f0 * (end === "?" ? 1.32 : end === "," ? 1.06 : end === "!" ? 0.82 : 0.76);
        // micro-prosody: pitch dips through a voiced obstruent and starts high after a voiceless one
        const prevDef = PH[ph[pi - 1]];
        if (def.voiced && (def.k === "f" || def.k === "p")) pitch *= 0.94;
        const kick = isVowel(p) && prevDef && !prevDef.voiced && prevDef.k !== "v" ? 1.07 : 1;
        // loudness: stressed vowels full, unstressed ones softer, the end of a statement fading
        const loud = isVowel(p) ? (stressed ? 1 : 0.7) * (lastV >= 0 && pi >= lastV && end !== "?" ? 0.78 : 1) : 1;
        const target = def.f.map((x, i) => (def.k === "h" ? (PH[ph[pi + 1]]?.f[i] ?? x) : x) * voice.k) as [number, number, number];
        const finalLen = lastWord && pi >= ph.length - 3 ? (end === "," ? 1.25 : 1.45) : 1;
        let dur = (def.d / voice.rate) * finalLen;
        if (isVowel(p)) dur *= stressed ? 1.3 : 0.78;
        else if (pi > 0 && !isVowel(ph[pi - 1]) && PH[ph[pi - 1]]) dur *= 0.8; // clusters run together
        if (def.k === "p") {
          // closure, burst, then aspiration for voiceless stops
          const closure = Math.round((dur * 0.55) / 5);
          for (let i = 0; i < closure; i++) {
            out.push({ f1: 250, f2: target[1], f3: target[2], av: def.voiced ? 0.1 : 0, ah: 0, af: 0, nf: def.nf!, nb: def.nb!, pitch, nas: 0 });
            pitchT.push(pitch);
          }
          out.push({ f1: target[0], f2: target[1], f3: target[2], av: def.voiced ? 0.2 : 0, ah: 0, af: def.na!, nf: def.nf!, nb: def.nb!, pitch, nas: 0 });
          out.push({ f1: target[0], f2: target[1], f3: target[2], av: def.voiced ? 0.35 : 0, ah: 0, af: def.na! * 0.55, nf: def.nf!, nb: def.nb!, pitch, nas: 0 });
          pitchT.push(pitch, pitch);
          if (!def.voiced) {
            const next = PH[ph[pi + 1]];
            const nf = next ? (next.f.map((x) => x * voice.k) as [number, number, number]) : target;
            const asp = isVowel(ph[pi + 1] ?? "") ? 8 : 4;
            for (let i = 0; i < asp; i++) {
              out.push({ f1: nf[0], f2: nf[1], f3: nf[2], av: 0, ah: 0.22 * (1 - i / asp), af: 0, nf: 2000, nb: 2000, pitch, nas: 0 });
              pitchT.push(pitch);
            }
          }
          prevF = target;
          return;
        }
        dur = Math.max(22, dur);
        const n = Math.max(2, Math.round(dur / 1000 / FRAME));
        for (let i = 0; i < n; i++) {
          const av = def.k === "v" ? 1 : def.k === "n" ? 0.6 : def.k === "l" ? 0.72 : def.voiced ? 0.35 : 0;
          const ah = def.k === "h" ? def.na! : 0;
          const af = def.k === "f" ? def.na! : 0;
          // vowels swell in and taper out
          const env = def.k === "v" ? Math.min(1, 0.5 + (i + 1) / 6, 0.55 + (n - i) / 5) : 1;
          const pk = kick === 1 ? 1 : 1 + (kick - 1) * Math.max(0, 1 - i / 4);
          out.push({ f1: target[0], f2: target[1], f3: target[2], av: av * env * loud, ah, af, nf: def.nf ?? 3000, nb: def.nb ?? 1500, pitch: pitch * pk, nas: def.k === "n" ? 1 : 0 });
          pitchT.push(pitch * pk);
        }
        prevF = target;
      });
      seen += ph.length;
      if (!lastWord) silent(1);
    });
    sentenceStart = end !== ",";
    silent(end === "," ? 28 : 75);
  }
  void prevF;
  // glide formants between sounds (about 30 ms either side), and pitch smoothly between accents
  const f1 = smooth(out.map((f) => f.f1), 5);
  const f2 = smooth(out.map((f) => f.f2), 6);
  const f3 = smooth(out.map((f) => f.f3), 6);
  // pitch: fill the pauses with the neighbouring value so the smoothing doesn't dip into them
  let last = voice.f0;
  const filled = pitchT.map((p) => (Number.isNaN(p) ? last : (last = p)));
  // a slow, irregular wander in pitch, as in a real voice that never holds a note exactly
  const ph1 = (voice.f0 % 7) / 7;
  const pitch = smooth(smooth(filled, 7), 7).map((p, i) => p * (1 + 0.018 * Math.sin(2 * Math.PI * (i / 57 + ph1)) + 0.01 * Math.sin(2 * Math.PI * (i / 19.3 + ph1 * 3))));
  const av = smooth(out.map((f) => f.av), 1);
  out.forEach((f, i) => {
    f.f1 = f1[i];
    f.f2 = f2[i];
    f.f3 = f3[i];
    f.pitch = pitch[i];
    f.av = av[i];
  });
  return out;
}

/** A two-pole resonator (Klatt). */
class Reso {
  a = 0;
  b = 0;
  c = 0;
  y1 = 0;
  y2 = 0;
  set(f: number, bw: number, sr: number) {
    const T = 1 / sr;
    this.c = -Math.exp(-2 * Math.PI * bw * T);
    this.b = 2 * Math.exp(-Math.PI * bw * T) * Math.cos(2 * Math.PI * Math.min(f, sr * 0.45) * T);
    this.a = 1 - this.b - this.c;
  }
  run(x: number) {
    const y = this.a * x + this.b * this.y1 + this.c * this.y2;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

/**
 * Synthesise text to samples. The voice source is a Rosenberg glottal pulse with a little breath
 * in it, and each cycle's length and loudness wobble slightly (jitter and shimmer) the way a real
 * voice's do; five formants in cascade shape it, with a nasal murmur for m, n and ng.
 */
export function synth(text: string, lang: TtsLang, voice: Voice, sr = 22050): Float32Array {
  const items = textToPhonemes(normalise(text, lang), lang);
  const fr = frames(items, voice);
  const per = Math.round(sr * FRAME);
  const out = new Float32Array(fr.length * per);
  const r1 = new Reso();
  const r2 = new Reso();
  const r3 = new Reso();
  const r4 = new Reso();
  const r5 = new Reso();
  const rn = new Reso();
  r4.set(3500 * voice.k, 250, sr);
  r5.set(4500 * voice.k, 300, sr);
  let phase = 0;
  let prevG = 0;
  let seed = 22222;
  const noise = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x3fffffff - 1;
  };
  let jit = 1;
  let shim = 1;
  let vib = 0;
  let tilt = 0;
  let lp = 0;
  let prevNoise = 0;
  let dc = 0;
  let prevX = 0;
  for (let f = 0; f < fr.length; f++) {
    const a = fr[f];
    const b = fr[f + 1] ?? a;
    // bandwidths grow with frequency; a nasal widens F1 and mutes the rest
    r1.set(a.f1, 75 + a.f1 * 0.06 + a.nas * 120, sr);
    r2.set(a.f2, 85 + a.f2 * 0.05 + a.nas * 200, sr);
    r3.set(a.f3, 130 + a.f3 * 0.05, sr);
    rn.set(a.nf, a.nb, sr);
    for (let i = 0; i < per; i++) {
      const t = i / per;
      const av = a.av + (b.av - a.av) * t;
      const ah = a.ah + (b.ah - a.ah) * t;
      const af = a.af + (b.af - a.af) * t;
      vib += 5.2 / sr;
      const pitch = (a.pitch + (b.pitch - a.pitch) * t) * jit * (1 + 0.004 * Math.sin(2 * Math.PI * vib));
      phase += pitch / sr;
      if (phase >= 1) {
        phase -= 1;
        // a new glottal cycle: a slightly different length and strength each time
        jit = 1 + 0.011 * noise();
        shim = 1 + 0.07 * noise();
      }
      // Rosenberg pulse: opening 40% of the cycle, closing 16%, then closed
      const g = phase < 0.4 ? 0.5 * (1 - Math.cos((Math.PI * phase) / 0.4)) : phase < 0.56 ? Math.cos(((phase - 0.4) / 0.16) * (Math.PI / 2)) : 0;
      const dg = (g - prevG) * (sr / Math.max(60, pitch)) * 0.08;
      prevG = g;
      const nz = noise();
      // breath: noise while the folds are open, plus the aspiration of h and released stops
      const breath = av * 0.05 * (phase < 0.56 ? 1 : 0.25) * nz;
      tilt += (dg * av * shim - tilt) * (0.3 + 0.35 * Math.min(1, av));
      const src = tilt + breath + ah * nz;
      let vo = r3.run(r2.run(r1.run(src)));
      vo = vo * (1 - a.nas * 0.5) + r5.run(r4.run(vo)) * 0.15 * (1 - a.nas);
      const hp = nz - prevNoise;
      prevNoise = nz;
      const fo = af ? rn.run(a.nf > 4000 ? hp * 0.5 : nz) * af * 0.8 : 0;
      const x = vo + fo;
      // remove DC, then soften the very top
      dc = x - prevX + 0.995 * dc;
      prevX = x;
      lp += (dc - lp) * 0.65;
      out[f * per + i] = lp;
    }
  }
  let peak = 0;
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 0) for (let i = 0; i < out.length; i++) out[i] = (out[i] / peak) * 0.85;
  return out;
}

// ── playback ──────────────────────────────────────────────────────────────────
let ctx: AudioContext | null = null;
let playing: AudioBufferSourceNode | null = null;
let done: (() => void) | null = null;

/** the page's one audio context (made on first use) */
export function audioContext(): AudioContext | null {
  return audio();
}
function audio(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

/** Call from a click so the browser lets the page make sound. */
export function unlockAudio() {
  const c = audio();
  if (c && c.state === "suspended") void c.resume();
}

export function stopSpeaking() {
  if (playing) {
    try {
      playing.onended = null;
      playing.stop();
    } catch {
      /* already stopped */
    }
    playing = null;
  }
  done?.();
  done = null;
}

/** Say a line; resolves when it ends or is cut off. */
let chain: AudioNode | null = null;
/** the room the voice is heard in: a soft studio reverb and a gentle EQ (a dry synthesiser sounds robotic) */
function room(c: AudioContext): AudioNode {
  if (chain) return chain;
  const input = c.createGain();
  input.gain.value = 0.9;
  const low = c.createBiquadFilter();
  low.type = "lowshelf";
  low.frequency.value = 220;
  low.gain.value = 3;
  const high = c.createBiquadFilter();
  high.type = "highshelf";
  high.frequency.value = 5500;
  high.gain.value = -4;
  input.connect(low).connect(high);
  high.connect(c.destination);
  // impulse response: a short, dense, decaying noise tail (about 0.45 s), slightly different per ear
  const len = Math.round(c.sampleRate * 0.45);
  const ir = c.createBuffer(2, len, c.sampleRate);
  let seed = 7;
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const n = seed / 0x3fffffff - 1;
      d[i] = n * Math.pow(1 - i / len, 3) * (i < c.sampleRate * 0.012 ? i / (c.sampleRate * 0.012) : 1);
    }
  }
  const verb = c.createConvolver();
  verb.buffer = ir;
  const wet = c.createGain();
  wet.gain.value = 0.16;
  high.connect(verb).connect(wet).connect(c.destination);
  chain = input;
  return chain;
}

/** Synthesise a line into an audio buffer (for playing now, or ahead of time). */
export function lineBuffer(text: string, lang: TtsLang, voice: Voice): AudioBuffer | null {
  const c = audio();
  if (!c) return null;
  const sr = 32000;
  const data = synth(text, lang, voice, sr);
  if (!data.length) return null;
  const buf = c.createBuffer(1, data.length, sr);
  buf.getChannelData(0).set(data);
  return buf;
}

export function speak(text: string, lang: TtsLang, voice: Voice, ready?: AudioBuffer | null): Promise<void> {
  stopSpeaking();
  const c = audio();
  if (!c) return Promise.resolve();
  if (c.state === "suspended") void c.resume();
  const buf = ready ?? lineBuffer(text, lang, voice);
  if (!buf) return Promise.resolve();
  const src = c.createBufferSource();
  src.buffer = buf;
  src.connect(room(c));
  return new Promise((resolve) => {
    done = resolve;
    src.onended = () => {
      if (playing === src) playing = null;
      done = null;
      resolve();
    };
    playing = src;
    src.start();
  });
}
