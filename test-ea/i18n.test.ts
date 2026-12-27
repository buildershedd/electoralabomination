// Every language has every English key, the same {placeholders}, and plural forms where English has them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { en } from "../src/i18n/en.ts";
import { CATALOGS, LANGS, lang, setLang, setScript, t, fmt, pct, signed, romanInt, romanNum, placeName, localParty, zhInt, zhClock, type Key, type Lang, type Msg } from "../src/i18n/core.ts";
import { py } from "../src/i18n/py.ts";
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
  setScript({ inscription: true });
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

test("the Pinyin catalog stays in step with English, and it is not its own language", () => {
  assert.equal(LANGS.length, 21);
  assert.equal(LANGS.some((l) => (l.id as string) === "py"), false);
  const cat = py as unknown as Record<string, Msg>;
  const enCat = en as Record<string, Msg>;
  assert.deepEqual(Object.keys(cat).sort(), Object.keys(enCat).sort());
  for (const k of Object.keys(enCat)) {
    const want = [...new Set(forms(enCat[k]).flatMap(holes))].sort();
    assert.equal(typeof cat[k], typeof enCat[k], `py ${k}: string vs plural`);
    for (const f of forms(cat[k])) {
      const got = [...new Set(holes(f))].sort();
      assert.deepEqual(got.filter((x) => x !== "n"), want.filter((x) => x !== "n"), `py ${k}: placeholders in "${f}"`);
      assert.ok(f.trim().length > 0, `py ${k} is empty`);
    }
    if (typeof cat[k] !== "string") assert.ok((cat[k] as { other?: string }).other, `py ${k} has no "other" form`);
  }
  for (const e of ENTITIES) assert.ok(PLACE_NAMES.py?.[e.id], `py has no name for ${e.id}`);
});

test("Pinyin is a switch inside Chinese", () => {
  setLang("zh");
  setScript({ pinyin: false, zhNumerals: false, inscription: true });
  assert.equal(lang().id, "zh");
  assert.equal(t("size.abomination"), "纯粹异象");
  setScript({ pinyin: true });
  assert.equal(t("size.abomination"), "Chún cuì yì xiàng");
  assert.equal(placeName("NY", "New York"), "Niǔ yuē");
  const salf = TEMPLATES.find((x) => x.id === "es26")!.parties.find((p) => p.id === "es-salf")!;
  assert.equal(localParty(salf).name, "Pài duì jié shù le");
  setLang("py");
  assert.equal(lang().id, "zh");
  assert.equal(t("size.abomination"), "Chún cuì yì xiàng");
  setLang("en");
  setScript({ pinyin: false, zhNumerals: false, inscription: true });
});

test("Chinese numerals use 〇一二三, 点, and fullwidth ＋ － ％", () => {
  setLang("zh");
  setScript({ pinyin: false, zhNumerals: true, inscription: true });
  assert.equal(zhInt(0), "〇");
  assert.equal(zhInt(10), "十");
  assert.equal(zhInt(11), "十一");
  assert.equal(zhInt(20), "二十");
  assert.equal(zhInt(101), "一百〇一");
  assert.equal(zhInt(110), "一百一十");
  assert.equal(zhInt(1010), "一千〇一十");
  assert.equal(fmt(1234), "一千二百三十四");
  assert.equal(zhInt(10001), "一万〇一");
  assert.equal(zhInt(20500), "二万〇五百");
  assert.equal(zhInt(21000), "二万一千");
  assert.equal(zhInt(100000), "十万");
  assert.equal(zhInt(110000), "十一万");
  assert.equal(zhInt(101000), "十万一千");
  assert.equal(zhInt(123456789), "一亿二千三百四十五万六千七百八十九");
  assert.equal(zhInt(12340001), "一千二百三十四万〇一");
  assert.equal(zhInt(100000001), "一亿〇一");
  assert.equal(zhInt(1000000000), "十亿");
  assert.equal(zhInt(10000000010), "一百亿〇一十");
  assert.equal(zhInt(-10), "－十");
  assert.equal(pct(49.3), "四十九点三％");
  assert.equal(signed(3.5), "＋三点五");
  assert.equal(signed(-1), "－一点〇");
  assert.equal(zhClock(18, 5), "下午六点〇五分");
  assert.equal(zhClock(18, 0), "下午六点");
  assert.equal(zhClock(18, 15), "下午六点十五分");
  setScript({ pinyin: true });
  assert.equal(fmt(101), "一百〇一");
  assert.equal(t("size.abomination"), "Chún cuì yì xiàng");
  setScript({ zhNumerals: false, pinyin: false });
  assert.equal(fmt(1234), "1,234");
  setLang("en");
  setScript({ pinyin: false, zhNumerals: false, inscription: true });
});

test("Latin inscription spelling can be turned off; the numbers stay Roman", () => {
  setLang("la");
  setScript({ inscription: false });
  assert.equal(t("tally.party"), "Factio");
  assert.equal(placeName("NY", "New York"), "Novum Eboracum");
  assert.equal(fmt(435), "CDXXXV");
  setScript({ inscription: true });
  assert.equal(t("tally.party").replace(/\u200b/g, ""), "FACTIO");
  assert.equal(placeName("NY", "New York").replace(/\u200b/g, ""), "NOVVM·EBORACVM");
  assert.equal(fmt(435), "CDXXXV");
  setLang("en");
  setScript({ pinyin: false, zhNumerals: false, inscription: true });
});

test("real states can be renamed, given an abbreviation and a colour, and go back to their own", async () => {
  const { renameState, colorState, sanitizeBorders, NO_BORDERS, hasBorders } = await import("../src/engine/borders.ts");
  const { setPlaceLabels, placeName, placeShort, setLang } = await import("../src/i18n/core.ts");
  setLang("en");
  let b = renameState(NO_BORDERS, "AR", "Natural State", "NS", { name: "Arkansas", short: "AR" });
  b = colorState(b, "AR", "#AA3300");
  assert.deepEqual(b.renamed, { AR: { name: "Natural State", short: "NS", color: "#aa3300" } });
  assert.ok(hasBorders(b));
  const kept = sanitizeBorders(JSON.parse(JSON.stringify(b)), new Set(["AR", "TX"]));
  assert.deepEqual(kept?.renamed, b.renamed);
  setPlaceLabels(kept);
  assert.equal(placeName("AR", "Arkansas"), "Natural State");
  assert.equal(placeShort("AR"), "NS");
  assert.equal(placeName("TX", "Texas"), "Texas");
  // emptied fields and the reset bring the state's own back
  b = colorState(renameState(b, "AR", "", "", { name: "Arkansas", short: "AR" }), "AR", null);
  assert.equal(b.renamed, undefined);
  assert.ok(!hasBorders(b));
  setPlaceLabels(b);
  assert.equal(placeName("AR", "Arkansas"), "Arkansas");
  assert.equal(placeShort("AR"), "AR");
});

test("a renamed state shows its new name in an English run too", async () => {
  const { setPlaceLabels, localizeRun, setLang } = await import("../src/i18n/core.ts");
  setLang("en");
  setPlaceLabels({ added: [], renamed: { AR: { name: "Natural State" } } });
  const run = { parties: [], entities: [{ id: "AR", name: "Arkansas" }, { id: "TX", name: "Texas" }] } as unknown as Parameters<typeof localizeRun>[0];
  assert.deepEqual(localizeRun(run).entities.map((e) => e.name), ["Natural State", "Texas"]);
  setPlaceLabels(undefined);
});

test("Latin and Old English names: the owner's forms, translated parts, natural endings", async () => {
  const { classicName } = await import("../src/i18n/classic.ts");
  const want: [string, string, string][] = [
    // the owner's own, and what follows from them
    ["Little Rock", "Petricula", "Lȳtel Stān"], ["Anchorage", "Ancoraticum", "Ancorstōw"], ["Tokyo", "Tocium", "Tocia"], ["Seoul", "Sevolum", "Seowol"],
    // attested
    ["London", "Londinium", "Lunden"], ["York", "Eboracum", "Eoforwīc"],
    // parts that mean something
    ["Green Bay", "Sinus Viridis", "Grēnbyht"], ["Fort Nelson", "Arx Nelsoniae", "Nelsuna Fæsten"], ["Puerto la Cruz", "Portus Crucis", "Rōdport"], ["Lake of the Woods", "Lacus Silvarum", "Mere on Wuda"], ["Adams", "Adami", "Ādames"],
    // sound
    ["Rason", "Rasonia", "Rason"], ["Shawnee", "Saunia", "Scawnē"],
  ];
  for (const [en, la, oe] of want) assert.deepEqual([classicName(en, "la"), classicName(en, "oe")], [la, oe], en);
  assert.equal(classicName("Lake County", "la"), "Comitatus Lacus");
  assert.equal(classicName("Lake County", "oe"), "Mere Hundred");
});

test("every place on the map has a Latin and an Old English name", () => {
  const ids = ENTITIES.filter((e) => e.kind === "state" || e.kind === "expanded").map((e) => e.id);
  assert.ok(ids.length > 700);
  for (const id of ids) for (const l of ["la", "oe"] as const) assert.ok(PLACE_NAMES[l]?.[id], `${l} ${id}`);
});

test("Latin can use Arabic digits: numbers, years and the catalog's own numerals", () => {
  setLang("la");
  setScript({ inscription: false, roman: false });
  assert.equal(fmt(12345), "12,345");
  assert.equal(pct(49.8), "49.8%");
  assert.equal(signed(3.5), "+3.5");
  assert.equal(t("dec.label", { y: "1930" }), "Anni 1930");
  assert.equal(t("size.realUK"), "650: Domus Communium");
  assert.match(t("about.expanded"), /69,997 sectiones/);
  // letters that aren't numbers stay as they are
  assert.equal(t("sys.dhondt"), "D'Hondt");
  assert.match(t("up.pasteNow"), /Ctrl\+V \(⌘V/);
  // no numeral is left behind (nothing but letters used as words or keys)
  for (const k of Object.keys(CATALOGS.la) as Key[]) {
    const left = t(k).replace(/D'Hondt|Ctrl\+V|⌘V/g, "").match(/(?<!\p{L})[IVXLCDM\u0305]{2,}(?![\p{L}\u0305])/gu) ?? [];
    assert.deepEqual(left.filter((w) => w !== "ID" && w !== "VIVI"), [], k);
  }
  // the inscription style is a switch of its own
  setScript({ inscription: true });
  assert.equal(t("dec.label", { y: "1930" }).replace(/\u200b/g, ""), "ANNI·1930");
  setScript({ roman: true });
  assert.equal(fmt(435), "CDXXXV");
  setLang("en");
  setScript({ roman: false });
  assert.equal(fmt(435), "435");
  setScript({ roman: true });
});

test("Latin writes years in its own numerals", () => {
  setLang("la");
  setScript({ inscription: false });
  assert.equal(t("dec.label", { y: "1930" }), "Anni MCMXXX");
  assert.match(t("eg.us", { year: "2012" }), /MMXII$/);
  setScript({ inscription: true });
  setLang("en");
});
