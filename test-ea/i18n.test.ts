// Every language has every English key, the same {placeholders}, and plural forms where English has them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { en } from "../src/i18n/en.ts";
import { CATALOGS, LANGS, setLang, t, fmt, pct, romanInt, romanNum, placeName, localParty, type Lang, type Msg } from "../src/i18n/core.ts";
import { PLACE_NAMES } from "../src/i18n/places.ts";
import { ENTITIES } from "../src/data/base.ts";
import { TEMPLATES } from "../src/data/templates.ts";

const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const forms = (m: Msg) => (typeof m === "string" ? [m] : Object.values(m).filter((x): x is string => typeof x === "string"));

for (const { id } of LANGS) {
  if (id === "en") continue;
  test(`${id}: same keys, placeholders and plural shape as English`, () => {
    const cat = CATALOGS[id] as Record<string, Msg>;
    const enCat = en as Record<string, Msg>;
    assert.deepEqual(Object.keys(cat).sort(), Object.keys(enCat).sort());
    for (const k of Object.keys(enCat)) {
      const want = [...new Set(forms(enCat[k]).flatMap(holes))].sort();
      assert.equal(typeof cat[k], typeof enCat[k], `${id} ${k}: string vs plural`);
      for (const f of forms(cat[k])) {
        const got = [...new Set(holes(f))].sort();
        // plural forms may leave out {n} (e.g. a word for "one"), but nothing else
        assert.deepEqual(got.filter((x) => x !== "n"), want.filter((x) => x !== "n"), `${id} ${k}: placeholders in "${f}"`);
        assert.ok(f.trim().length > 0, `${id} ${k} is empty`);
      }
      if (typeof cat[k] !== "string") assert.ok((cat[k] as { other?: string }).other, `${id} ${k} has no "other" form`);
    }
  });
  test(`${id}: a name for every place`, () => {
    const names = PLACE_NAMES[id];
    for (const e of ENTITIES) assert.ok(names?.[e.id], `${id} has no name for ${e.id}`);
  });
}

test("plural forms follow each language", () => {
  const bare = (s: string) => s.replace(/\u0301/g, "");
  setLang("ru");
  assert.equal(bare(t("n.seats", { n: 1 })), "1 место");
  assert.equal(bare(t("n.seats", { n: 3 })), "3 места");
  assert.equal(bare(t("n.seats", { n: 25 })), "25 мест");
  assert.match(JSON.stringify(CATALOGS.ru), /\u0301/);
  setLang("en");
  assert.equal(t("n.seats", { n: 1 }), "1 seat");
  assert.equal(t("n.seats", { n: 435 }), "435 seats");
});

test("template parties follow the language until someone renames them", () => {
  const spd = TEMPLATES.find((x) => x.id === "de")!.parties.find((p) => p.id === "de-spd")!;
  setLang("es");
  assert.equal(localParty(spd).name, "Partido Socialdemócrata");
  assert.equal(localParty(spd).plural, "los socialdemócratas");
  setLang("zh");
  assert.equal(localParty(spd).short, "SPD");
  assert.equal(localParty({ ...spd, name: "Sozialdemokratische Partei Deutschlands", short: "SPD", plural: undefined }).name, "社会民主党");
  setLang("en");
  assert.equal(localParty({ ...spd, name: "My Party", short: "SPD" }).name, "My Party");
  const ln = TEMPLATES.find((x) => x.id === "it24")!.parties.find((p) => p.id === "it-ln")!;
  const salf = TEMPLATES.find((x) => x.id === "es26")!.parties.find((p) => p.id === "es-salf")!;
  setLang("it");
  assert.equal(localParty(ln).name, "Partito Nazionale Fascista");
  assert.equal(localParty(ln).short, "PNF");
  assert.equal(localParty({ ...ln, name: "National List", short: "LN", plural: "the National List" }).name, "Partito Nazionale Fascista");
  assert.equal(localParty({ ...ln, name: "Lista Nazionale", short: "LN", plural: undefined }).short, "PNF");
  assert.equal(localParty(salf).name, "Si Accapò La Festa");
  setLang("fr");
  assert.equal(localParty(salf).name, "S'Acheva La Fête");
  setLang("en");
  assert.equal(localParty(salf).name, "The Party's Over");
  setLang("es");
  assert.equal(localParty(salf).name, "Se Acabó La Fiesta");
  setLang("de");
  assert.equal(localParty(salf).name, "Die Party ist vorbei");
  assert.equal(localParty({ ...salf, name: "Se Acabó La Fiesta", short: "SALF" }).name, "Die Party ist vorbei");
  setLang("en");
});

test("numbers follow each language", () => {
  const cases: [Lang, string, string][] = [["en", "1,234", "49.3%"], ["de", "1.234", "49,3 %"], ["fr", "1 234", "49,3 %"], ["ru", "1 234", "49,3 %"], ["he", "1,234", "49.3%"]];
  for (const [l, n, p] of cases) {
    setLang(l);
    assert.equal(fmt(1234).replace(/[  ]/g, " "), n, l);
    assert.equal(pct(49.3).replace(/[  ‎‏]/g, " ").replace(/\s+/g, " ").trim(), p, l);
  }
  setLang("en");
});

test("Latin: Roman numerals, inscription capitals, vinculum above 3,999", () => {
  assert.equal(romanInt(2024), "MMXXIV");
  assert.equal(romanInt(0), "N");
  assert.equal(romanInt(5525), "V̅DXXV");
  assert.equal(romanNum(2.5), "II·S");
  assert.equal(romanNum(0.4), "S");
  setLang("la");
  assert.equal(fmt(435), "CDXXXV");
  assert.match(t("tally.party"), /^[A-Z·]+$/);
  assert.equal(placeName("NY", "New York").replace(/\u200b/g, ""), "NOVVM·EBORACVM");
  // running text too: no lower case anywhere, and multi-line text keeps its lines
  for (const k of Object.keys(CATALOGS.en) as Key[]) assert.doesNotMatch(t(k, { n: 3, name: "X", party: "X", a: 1, b: 2 }), /[a-zà-ÿ]/, k);
  assert.equal(t("tty.helpBody").split("\n").length, String(CATALOGS.la["tty.helpBody"]).split("\n").length);
  setLang("en");
});
