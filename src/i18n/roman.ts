// Roman numerals, both ways: writing them (core.ts) and reading them back (the voice in tts/words.ts,
// and the Latin catalog's own numerals when the reader has switched to Arabic digits).

const ROMAN: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
/** a bar (vinculum) over a letter multiplies it by a thousand */
const BAR = "\u0305";

function toRoman(n: number): string {
  let r = "";
  for (const [v, sym] of ROMAN) while (n >= v) { r += sym; n -= v; }
  return r;
}
/** Whole numbers: N for nothing; above 3,999 a bar (vinculum) multiplies by a thousand; millions as MILL. */
export function romanInt(n: number): string {
  n = Math.round(n);
  if (n < 0) return "−" + romanInt(-n);
  if (n === 0) return "N";
  if (n < 4000) return toRoman(n);
  if (n >= 4_000_000) return `${romanNum(n / 1e6)}·MILL.`;
  const rest = n % 1000;
  return toRoman(Math.floor(n / 1000)).split("").map((c) => c + BAR).join("") + (rest ? toRoman(rest) : "");
}
/** Fractions to the nearest half, written with S (semis): 2.5 → II·S. */
export function romanNum(n: number): string {
  const sign = n < 0 ? "−" : "";
  const half = Math.round(Math.abs(n) * 2) / 2;
  const whole = Math.floor(half);
  const s = half - whole >= 0.25;
  if (whole === 0 && s) return sign + "S";
  return sign + romanInt(whole) + (s ? "·S" : "");
}

function plainRoman(s: string): number | null {
  if (!s) return 0;
  let n = 0;
  let i = 0;
  for (const [v, sym] of ROMAN) while (s.startsWith(sym, i)) { n += v; i += sym.length; }
  return i === s.length && toRoman(n) === s ? n : null;
}
/** the value of a Roman numeral as this app writes them, or null when the letters aren't a numeral
 *  written the usual way (so a word like DIC stays a word) */
export function romanValue(tok: string): number | null {
  const m = /^((?:[IVXLCDM]\u0305)*)([IVXLCDM]*)$/.exec(tok);
  if (!m || !tok) return null;
  const th = plainRoman(m[1].replace(/\u0305/g, ""));
  const rest = plainRoman(m[2]);
  if (th === null || rest === null) return null;
  return th * 1000 + rest;
}
/** Running Latin text with its numerals in Arabic digits: "anni MMXXIV" → "anni 2024". Not letters that
 *  stand for something else: D'Hondt, Ctrl+V, ⌘V. */
export function arabicText(s: string): string {
  return s.replace(/(?<![\p{L}\d\u0305{⌘]|Ctrl\+)(?:N|(?:[IVXLCDM]\u0305?)+)(?![\p{L}\d\u0305}'’])/gu, (tok) => {
    const v = tok === "N" ? 0 : romanValue(tok);
    return v === null ? tok : tok.includes(BAR) ? v.toLocaleString("en-US") : String(v);
  });
}
