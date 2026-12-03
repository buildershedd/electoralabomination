// Letter-to-sound for Korean (Hangul, split into its letters), Japanese (kana, with kanji read
// from a short list first), Tagalog and Hawaiian (both written much as they sound).
// Extra phonemes these use: M (the unrounded u of Korean ㅡ and Japanese う), R (a tap: Japanese r,
// Korean ㄹ between vowels, Tagalog r) and 7 (a glottal stop: the Hawaiian ʻokina).
import { JA_MAX_KEY, JA_READINGS } from "./jaDict.ts";

// ---------- Korean ----------

const KO_INIT = ["k", "k", "n", "t", "t", "R", "m", "p", "p", "s", "s", "", "tS", "tS", "tS", "k", "t", "p", "h"];
/** the same initials between voiced sounds (lenis stops voice; ㄹ stays a tap) */
const KO_INIT_V = ["g", "k", "n", "d", "t", "R", "m", "b", "p", "s", "s", "", "dZ", "tS", "tS", "k", "t", "p", "h"];
const KO_MED = [["a"], ["E"], ["j", "a"], ["j", "E"], ["V"], ["e"], ["j", "V"], ["j", "e"], ["o"], ["w", "a"], ["w", "E"], ["w", "e"], ["j", "o"], ["u"], ["w", "V"], ["w", "e"], ["w", "i"], ["j", "u"], ["M"], ["M", "i"], ["i"]];
/** a final consonant as heard at the end of a syllable */
const KO_FIN = ["", "k", "k", "k", "n", "n", "n", "t", "l", "k", "m", "l", "l", "l", "p", "l", "m", "p", "p", "t", "t", "N", "t", "t", "k", "t", "p", "t"];
/** a final consonant carried over to a following vowel (밥을 → 바블) */
const KO_FIN_ON = ["", "g", "k", "g s", "n", "n dZ", "n", "d", "R", "l g", "l m", "l b", "l s", "l t", "l p", "R", "m", "b", "b s", "s", "s", "N", "dZ", "tS", "k", "t", "p", ""];

export function koWord(w: string): string[] {
  const out: string[] = [];
  const syl = [...w].map((ch) => ch.codePointAt(0)! - 0xac00).filter((c) => c >= 0 && c < 11172);
  for (let i = 0; i < syl.length; i++) {
    const c = syl[i];
    const ini = Math.floor(c / 588), med = Math.floor((c % 588) / 28), fin = c % 28;
    const prevVoiced = out.length > 0 && /^[aeiouEVMlmnNR]$/.test(out[out.length - 1]);
    const onset = (prevVoiced ? KO_INIT_V : KO_INIT)[ini];
    if (onset) out.push(onset);
    out.push(...KO_MED[med]);
    if (!fin) continue;
    const next = syl[i + 1];
    const nextIni = next === undefined ? -1 : Math.floor(next / 588);
    if (nextIni === 11) {
      // the next syllable starts with a silent ㅇ: the final moves across
      out.push(...KO_FIN_ON[fin].split(" ").filter(Boolean));
      continue;
    }
    let f = KO_FIN[fin];
    // nasalisation before ㄴ / ㅁ: 국민 → 궁민, 입니다 → 임니다
    if (nextIni === 2 || nextIni === 6) f = f === "k" ? "N" : f === "t" ? "n" : f === "p" ? "m" : f;
    out.push(f);
  }
  return out;
}

// ---------- Japanese ----------

const KANA: Record<string, string> = {
  あ: "a", い: "i", う: "M", え: "e", お: "o",
  か: "k a", き: "k i", く: "k M", け: "k e", こ: "k o", が: "g a", ぎ: "g i", ぐ: "g M", げ: "g e", ご: "g o",
  さ: "s a", し: "S i", す: "s M", せ: "s e", そ: "s o", ざ: "z a", じ: "dZ i", ず: "z M", ぜ: "z e", ぞ: "z o",
  た: "t a", ち: "tS i", つ: "t s M", て: "t e", と: "t o", だ: "d a", ぢ: "dZ i", づ: "z M", で: "d e", ど: "d o",
  な: "n a", に: "n i", ぬ: "n M", ね: "n e", の: "n o",
  は: "h a", ひ: "C i", ふ: "f M", へ: "h e", ほ: "h o", ば: "b a", び: "b i", ぶ: "b M", べ: "b e", ぼ: "b o",
  ぱ: "p a", ぴ: "p i", ぷ: "p M", ぺ: "p e", ぽ: "p o",
  ま: "m a", み: "m i", む: "m M", め: "m e", も: "m o",
  や: "j a", ゆ: "j M", よ: "j o", ら: "R a", り: "R i", る: "R M", れ: "R e", ろ: "R o",
  わ: "w a", ゐ: "i", ゑ: "e", を: "o", ん: "N", ゔ: "v M",
};
const SMALL_Y: Record<string, string> = { ゃ: "a", ゅ: "M", ょ: "o" };
const SMALL_V: Record<string, string> = { ぁ: "a", ぃ: "i", ぅ: "M", ぇ: "e", ぉ: "o" };
const VOW = new Set(["a", "i", "M", "e", "o"]);

const toHira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const isKanji = (c: string) => /[㐀-鿿々〆ヶ]/.test(c);
const isHira = (c: string) => /[ぁ-ゟ]/.test(c);

/**
 * Japanese text to spaced kana: kanji read from the list, a space before each run of kanji,
 * katakana or Latin letters (so every content word starts a new "word" with its own accent), and
 * the particles は and へ read wa and e where they follow a word.
 */
export function jaToKana(text: string): string {
  let out = "";
  let i = 0;
  let prev = "";
  while (i < text.length) {
    const c = text[i];
    if (isKanji(c)) {
      let hit = "";
      for (let n = Math.min(JA_MAX_KEY, text.length - i); n > 0; n--) {
        const k = text.slice(i, i + n);
        if (JA_READINGS.has(k)) { hit = k; break; }
      }
      if (prev && !isKanji(prev)) out += " ";
      if (hit) {
        out += JA_READINGS.get(hit)!;
        i += hit.length;
        prev = text[i - 1];
      } else {
        i++;
        prev = c;
      }
      continue;
    }
    if (/[゠-ヿ]/.test(c) && prev && !/[゠-ヿ]/.test(prev)) out += " ";
    if (/[A-Za-z]/.test(c) && prev && !/[A-Za-z]/.test(prev)) out += " ";
    if ((c === "は" || c === "へ") && prev && (!isHira(prev) || /[にでとら]/.test(prev)) && !isHira(text[i + 1] ?? "")) {
      out += c === "は" ? "わ" : "え";
    } else out += c;
    prev = c;
    i++;
  }
  return out;
}

/** one run of kana (hiragana or katakana) to phonemes */
export function kanaWord(w: string): string[] {
  const s = toHira(w);
  const out: string[] = [];
  let gem = false;
  for (const ch of s) {
    if (ch === "っ") { gem = true; continue; }
    if (ch === "ー") {
      const v = [...out].reverse().find((p) => VOW.has(p));
      if (v) out.push(v);
      continue;
    }
    if (SMALL_Y[ch]) {
      // き + ゃ → kja; し + ゃ → Sa
      if (out[out.length - 1] === "i") {
        out.pop();
        const c = out[out.length - 1];
        if (c !== "S" && c !== "tS" && c !== "dZ") out.push("j");
      }
      out.push(SMALL_Y[ch]);
      continue;
    }
    if (SMALL_V[ch]) {
      // ファ, ティ, ウィ, ヴァ: the small vowel replaces the big one's
      const last = out.pop();
      if (last === "M" && (!out.length || VOW.has(out[out.length - 1]))) out.push("w");
      out.push(SMALL_V[ch]);
      continue;
    }
    const ph = KANA[ch];
    if (!ph) continue;
    const parts = ph.split(" ");
    if (gem && !VOW.has(parts[0])) out.push(parts[0] === "tS" ? "t" : parts[0]);
    gem = false;
    out.push(...parts);
  }
  // long vowels spelt おう and えい
  for (let k = 1; k < out.length; k++) {
    if (out[k] === "M" && out[k - 1] === "o") out[k] = "o";
    else if (out[k] === "i" && out[k - 1] === "e" && (k + 1 >= out.length || !VOW.has(out[k + 1]))) out[k] = "e";
  }
  // ん takes the place of the next consonant
  for (let k = 0; k < out.length - 1; k++) {
    if (out[k] !== "N") continue;
    const n = out[k + 1];
    if (/^[pbm]$/.test(n)) out[k] = "m";
    else if (/^(t|d|n|R|s|z|tS|dZ)$/.test(n)) out[k] = "n";
  }
  return out;
}

// ---------- Tagalog ----------

export function tlWord(raw: string): string[] {
  const w = raw.toLowerCase().replace(/[’']/g, "");
  if (w === "mga") return ["m", "a", "N", "a"];
  if (w === "ng") return ["n", "a", "N"];
  if (w === "y") return ["i"];
  const out: string[] = [];
  for (let i = 0; i < w.length; i++) {
    const c = w[i], n = w[i + 1] ?? "";
    const two = c + n;
    if (two === "ng") { out.push("N"); i++; continue; }
    if (two === "ny") { out.push("J"); i++; continue; }
    if (two === "ts" || two === "ch") { out.push("tS"); i++; continue; }
    if (two === "dy" && /[aeiou]/.test(w[i + 2] ?? "")) { out.push("dZ"); i++; continue; }
    if (two === "sy" && /[aeiou]/.test(w[i + 2] ?? "")) { out.push("S"); i++; continue; }
    if (two === "ll") { out.push("l", "j"); i++; continue; }
    if (two === "qu") { out.push("k"); i++; continue; }
    if (c === n && !/[aeiou]/.test(c)) continue;
    const m: Record<string, string> = { a: "a", e: "e", i: "i", o: "o", u: "u", á: "a", é: "e", í: "i", ó: "o", ú: "u", b: "b", d: "d", f: "f", g: "g", h: "h", j: "dZ", k: "k", l: "l", m: "m", n: "n", ñ: "J", p: "p", r: "R", s: "s", t: "t", v: "v", w: "w", y: "j", z: "z" };
    if (c === "c") out.push(/[ei]/.test(n) ? "s" : "k");
    else if (c === "x") out.push("k", "s");
    else if (m[c]) out.push(m[c]);
  }
  return out;
}

// ---------- Hawaiian ----------

/** Hawaiian: the ʻokina is a glottal stop, a kahakō lengthens its vowel, w is v after i and e. */
export function hawWord(raw: string): { ph: string[]; stress: number } {
  const w = raw.toLowerCase().replace(/[’']/g, "ʻ");
  const ph: string[] = [];
  const morae: number[] = [];
  const LONG: Record<string, string> = { ā: "a", ē: "e", ī: "i", ō: "o", ū: "u" };
  const SIMPLE: Record<string, string> = { a: "a", e: "e", i: "i", o: "o", u: "u", h: "h", k: "k", l: "l", m: "m", n: "n", p: "p", b: "b", d: "d", f: "f", g: "g", j: "dZ", r: "R", s: "s", t: "t", v: "v", z: "z", c: "k", y: "j" };
  for (let i = 0; i < w.length; i++) {
    const c = w[i];
    if (c === "ʻ") { if (ph.length) ph.push("7"); continue; }
    if (LONG[c]) {
      morae.push(ph.length, ph.length + 1);
      ph.push(LONG[c], LONG[c]);
      continue;
    }
    if (c === "w") { ph.push(/[ie]/.test(w[i - 1] ?? "") ? "v" : "w"); continue; }
    if (c === "x") { ph.push("k", "s"); continue; }
    const p = SIMPLE[c];
    if (!p || (c === w[i - 1] && !/[aeiou]/.test(c))) continue;
    if (/[aeiou]/.test(c)) morae.push(ph.length);
    ph.push(p);
  }
  // stress on the next-to-last mora (a final long vowel takes it)
  const stress = morae.length >= 2 ? morae[morae.length - 2] : morae.length ? morae[0] : -1;
  return { ph, stress };
}
