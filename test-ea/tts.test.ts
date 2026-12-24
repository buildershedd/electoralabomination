// The built-in voice: numbers become words, Latin is read the classical way, and every language makes sound.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalise, sayNumber, type TtsLang } from "../src/tts/words.ts";
import { romanValue } from "../src/i18n/roman.ts";
import { textToPhonemes, type Word } from "../src/tts/g2p.ts";
import { synth, TTS_LANGS, VOICES } from "../src/tts/synth.ts";

const phon = (text: string, lang: "la" | "en") =>
  textToPhonemes(normalise(text, lang), lang)
    .filter((w): w is Word => typeof w !== "string")
    .map((w) => w.ph.join(""));

test("numbers, percentages and clock times are read as words", () => {
  assert.equal(normalise("At 9:30 PM, 49.3% of 1,234 votes", "en"), "At nine thirty P M, forty nine point three percent of one thousand two hundred thirty four votes");
  assert.equal(sayNumber(270, "es"), "doscientos setenta");
  assert.equal(sayNumber(312, "la"), "trecenti duodecim");
});

test("Roman numerals are read only when they are written the usual way", () => {
  assert.equal(romanValue("CCLXX"), 270);
  assert.equal(romanValue("MMXXIV"), 2024);
  assert.equal(romanValue("X̅I̅I̅CCCXLV"), 12345);
  assert.equal(romanValue("IIII"), null);
  assert.equal(romanValue("DIC"), null);
  assert.equal(romanValue("VIX"), null);
});

test("Latin in inscription style becomes plain Latin with the numbers in words", () => {
  assert.equal(normalise("HORA·​VI:XXX·​P.M.", "la"), "hora sex triginta post meridiem");
  assert.equal(normalise("CCLXX·​AD·​VICTORIAM", "la"), "ducenti septuaginta ad victoriam");
  assert.equal(normalise("XLIX·S%", "la"), "quadraginta novem et semis per centum");
  assert.equal(normalise("N", "la"), "nihil");
  // a clock without AM or PM keeps its distance from the next word
  assert.equal(normalise("Um 21:30 hat er", "de"), "Um einundzwanzig dreißig hat er");
  // and with the Roman numerals switched off
  assert.equal(normalise("HORA·\u200b6:30·\u200bP.M.", "la"), "hora sex triginta post meridiem");
  assert.equal(normalise("270·\u200bAD·\u200bVICTORIAM", "la"), "ducenti septuaginta ad victoriam");
});

test("Latin uses the classical pronunciation", () => {
  // C and G always hard, V as w before a vowel and u elsewhere, AE as ai, consonantal I as y
  assert.deepEqual(phon("CAESAR CICERO", "la"), ["kajsar", "kikero"]);
  assert.deepEqual(phon("VOX VNVS SILVA DVO", "la"), ["woks", "unus", "silwa", "duo"]);
  assert.deepEqual(phon("IVLIVS MAIOR QVINQVE MAGNVS", "la"), ["julius", "major", "kwiNkwe", "maNnus"]);
});

test("Old English: soft c and g by front vowels, sc as sh, voiced fricatives between vowels", () => {
  const ph = (t: string) => textToPhonemes(t, "oe").filter((w): w is Word => typeof w !== "string").map((w) => w.ph.join(""));
  assert.deepEqual(ph("scip ecg cyning dæg ǣfen"), ["Sip", "edZ", "tSyniNg", "dQj", "Qven"]);
  assert.equal(normalise("270", "oe"), "twā hund and hundseofontig");
});

test("questions rise at the end, statements fall", async () => {
  const fr = (await import("../src/tts/synth.ts")).synth;
  // compare the pitch of the last voiced stretch through an autocorrelation estimate
  const lastPitch = (d: Float32Array, sr: number) => {
    let end = d.length - 1;
    while (end > 0 && Math.abs(d[end]) < 0.02) end--;
    const s = Math.max(0, end - 1400);
    let best = 0;
    let bl = 0;
    for (let lag = Math.round(sr / 400); lag < Math.round(sr / 70); lag++) {
      let c = 0;
      for (let i = s; i < end - lag; i++) c += d[i] * d[i + lag];
      if (c > best) (best = c), (bl = lag);
    }
    return sr / bl;
  };
  const q = lastPitch(fr("Is it close to call?", "en", VOICES[0], 16000), 16000);
  const st = lastPitch(fr("It is close to call.", "en", VOICES[0], 16000), 16000);
  assert.ok(q > st * 1.2, `question ${q.toFixed(0)} Hz vs statement ${st.toFixed(0)} Hz`);
});

test("every language the voice reads produces clean sound", () => {
  const sample: Record<string, string> = {
    en: "Florida goes to the Republican ticket.",
    es: "Florida es para el candidato republicano.",
    de: "Florida geht an die Republikaner.",
    fr: "La Floride revient aux républicains.",
    it: "La Florida va ai repubblicani.",
    ru: "Флорида достаётся республиканцам.",
    he: "פלורידה הולכת לרפובליקנים.",
    la: "FLORIDA·REPVBLICANIS·CEDIT·CVM·XXX·SVFFRAGIIS.",
    oe: "Florida gǣþ tō þǣm Gemǣnrīcum mid 30 cēosendra stefnum.",
    ko: "플로리다는 공화당 후보에게 갑니다. 선거인단 30표.",
    ja: "フロリダは予想どおり共和党へ。選挙人30票です。",
    tl: "Napunta sa mga Republikano ang Florida, may 30 boto elektoral.",
    haw: "Lilo ʻo Florida i nā Lepupalika, me 30 pāloka ʻelele.",
  };
  for (const lang of TTS_LANGS) {
    const d = synth(sample[lang], lang, VOICES[0], 16000);
    assert.ok(d.length > 16000 * 0.8, `${lang}: too short`);
    let peak = 0;
    for (const x of d) {
      assert.ok(Number.isFinite(x), `${lang}: not a number`);
      peak = Math.max(peak, Math.abs(x));
    }
    assert.ok(peak > 0.05 && peak <= 1, `${lang}: peak ${peak}`);
  }
});

test("Hangul, kana, Tagalog and Hawaiian come out as their sounds", () => {
  const ph = (s: string, l: TtsLang) => textToPhonemes(normalise(s, l), l).filter((w) => typeof w !== "string").map((w) => (w as { ph: string[] }).ph.join(""));
  // a final consonant moves onto a following vowel; ㄱ before ㅁ turns nasal
  assert.deepEqual(ph("밥을 국민", "ko"), ["pabMl", "kuNmin"]);
  // kanji read from the list, the particle は read wa, a small ゃ palatalises, っ doubles
  assert.deepEqual(ph("今夜は、ちょっと", "ja"), ["koNjawa", "tSotto"]);
  assert.equal(normalise("21:30", "ja"), "にじゅういちじ さんじゅっぷん");
  assert.equal(normalise("9:30 PM", "tl"), "alas nuwebe y medya ng gabi");
  assert.deepEqual(ph("mga Pilipino", "tl"), ["maNa", "pilipino"]);
  // the ʻokina is a stop, a kahakō doubles the vowel, w is v after i
  assert.deepEqual(ph("Hawaiʻi Pō", "haw"), ["hawai7i", "poo"]);
  assert.equal(normalise("270", "haw"), "ʻelua haneli kanahiku");
  assert.equal(normalise("270", "ko"), "이백 칠십");
});
