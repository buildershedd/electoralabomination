// The Mac app's engine: the web app's simulator, settings store, share codes, translations and
// election-night count, behind one JSON API (globalThis.EA) that Swift calls through JavaScriptCore.
// Nothing here draws: Swift renders every window natively.
import { offerFrom } from "../../src/state/update.ts";
import { RELEASE_VERSION } from "../../src/state/release.ts";
import { primaryField, PRIMARY_FIELDS } from "../../src/data/primaries.ts";
import { primaryParty, primarySettings } from "../../src/engine/primary.ts";
import { primaryPoll } from "../../src/engine/primaryVote.ts";
import { mergePictures, PARTS, type Part } from "../../src/state/parts.ts";
import { ELIGIBLE } from "../../src/engine/turnout.ts";
import { previousHouse } from "../../src/data/houseSeats.ts";
import "./env.ts";
import { Delaunay } from "d3-delaunay";
import type { Chamber, PartyDef, RunResult, Settings, Ticket, Vec3 } from "../../src/engine/types.ts";
import { Simulator } from "../../src/engine/simulate.ts";
import { ENTITIES, BUILTIN_PARTIES } from "../../src/data/base.ts";
import { carryPreset, sizePresets } from "../../src/engine/defaults.ts";
import { DECADE_IDS, DECADES, dcVotesIn, decadeOf, entitiesFor, houseTotal, senateSize, type DecadeId } from "../../src/data/decades.ts";
import { eraParties, GENERAL_ELECTIONS, PRES_TEMPLATES, templateSettings, INCUMBENT_BY_YEAR, slateKey } from "../../src/data/eras.ts";
import { TEMPLATES } from "../../src/data/templates.ts";
import { renamed } from "../../src/data/candidates.ts";
import { ageOf, MAX_AGE, MIN_AGE, TRAITS, traitsOf } from "../../src/engine/candidates.ts";
import { openingOf, slateSettings } from "../../src/state/slate.ts";
import { candidatePortrait } from "../../src/data/portraits.ts";
import { defaultLogo } from "../../src/data/logos.ts";
import { registerResettable } from "../../src/state/store.ts";
import { ISSUES, CATEGORIES, eraIssues, type IssueId } from "../../src/data/issues.ts";
import { defaultStance, dimensionsOn, issueWeight, exitPoll, turnoutMul } from "../../src/engine/issues.ts";
import { withTickets, emptyTicket, IDENTITY_OPTIONS, HOME_PRES, HOME_VP, MAX_DIV, MAX_IDIV } from "../../src/engine/tickets.ts";
import { getState, update, undo, resetAll, resimulate, select, packedSettings, shareCode, loadScenario, loadInitial, loadParts, readScenario, withExtras } from "../../src/state/store.ts";
import { fromB32 } from "../../src/state/share.ts";
import { INTRO_LINES, INTRO_STILL, INTRO_VERSION } from "../../src/state/intro.ts";
import { LANGS, setLang, setScript as applyScript, lang, textLang, t, fmt, num, pct, signed, localizeRun, localParty, plainParty, placeName, shownName, ucfirst, type Key, type Lang, type Vars } from "../../src/i18n/core.ts";
import { finding, ideologicalOrder, chamberName } from "../../src/ui/util.ts";
import { buildNight, nightAt, NIGHT_END, type Night } from "../../src/engine/night.ts";
import { liveRun, liveClock } from "../../src/ui/live/live.ts";
import { countyComposition, stateComposition } from "../../src/data/demography.ts";
import { mesh } from "../../src/engine/topojson.ts";
import { expandedOwner, unitOwner, type BorderMap } from "../../src/engine/borders.ts";
import { splitStateLines } from "../../src/engine/splitlines.ts";
import type { Polygon, Ring } from "../../src/engine/geo.ts";
import type { Plan } from "../../src/engine/redistrict.ts";
import EXPANDED_MAP from "../../src/data/expandedMap.json";
import { geo, loadGeo, provider, history, getPlan, getReference, getUnits, getShapePolys, constituencies, constituencyLand, constituencyNames, countPlaces, placeLand, landIds, worldPlaces, worldRoads } from "./data.ts";
import { makeScreen } from "./screen.ts";
import { weeklyCard } from "./weekly-page.ts";
import { governmentOf } from "../../src/state/government.ts";
import { BALLOT_RULES, leadIn, oneWinner, STV_SEATS } from "../../src/engine/ballots.ts";
import { homeOf, HOMES, realSeats, seatCountry, type Home } from "../../src/engine/realSeats.ts";
import { FOREIGN_ELECTIONS } from "../../src/data/foreignElections.ts";
import { roadStrokes, cityTier } from "../../src/ui/maproads.ts";
import { featureName } from "../../src/i18n/gazetteer.ts";
import { macString } from "./strings.ts";
import { bordersEditor } from "./borders-editor.ts";
import { mapShapes } from "./map-shapes.ts";
import { mapWorld, mapWorldRefs } from "./map-world.ts";
import { WORLD_BY_ID, WORLD_PLACES } from "../../src/data/world.ts";
import { makePages, type Prefs } from "./pages.ts";
import { holderLandFrom } from "../../src/ui/holderLand.ts";
import { districtLines } from "../../src/ui/districtLines.ts";
import { REGIONS, countryFlag, customPlaces, hasUS, isoOf, isRegion, regionOf, regionPlaces, setCustomPlaces, type Region } from "../../src/data/regions.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const J = (v: unknown) => JSON.stringify(v);
const S = () => getState().settings;
const tr = (k: string, v?: Vars) => macString(textLang(), k, v) ?? t(k as Key, v);

// ── the current run ─────────────────────────────────────────────────────────────
let last: { run: RunResult; base: RunResult; settings: Settings; nonce: number } | null = null;
function current() {
  const st = getState();
  if (last && last.settings === st.settings && last.nonce === st.nonce) return last;
  if (!last || last.nonce !== st.nonce) sim.reset(st.nonce);
  if (geo && !sim.geo) {
    sim.geo = geo;
    sim.plans = provider;
    sim.history = history;
    sim.realDistricts = constituencies;
  }
  countPlaces(homeOfSeats(st.settings));
  const eff = withTickets(st.settings);
  const run = localizeRun(sim.run(eff));
  const base = Object.values(st.settings.tweaks).some((v) => v) ? localizeRun(sim.run({ ...eff, tweaks: {} }, { count: false })) : run;
  last = { run, base, settings: st.settings, nonce: st.nonce };
  return last;
}

/** the places whose country's real constituencies are used: Britain and Germany on their own maps, and Japan,
 *  South Korea, Canada, France and Australia under their own templates. They're counted precinct by precinct, as in the web app. */
function homeOfSeats(s: Settings): string[] {
  const r = regionOf(s);
  if (r === "uk" || r === "de") return [...regionPlaces(r)].filter((id) => constituencies.count(id) > 0);
  if (s.template && s.template in HOMES) return [...HOMES[s.template as Home].places].filter((id) => constituencies.count(id) > 0);
  return s.template === "jp" ? ["JP"] : s.template === "kr" ? ["KR"] : [];
}
/** a constituency's name, where a place's districts are the real ones */
const seatName = (e: { id: string; planKey?: string | null } | undefined, i: number): string | null => (e && realSeats(e) ? (constituencyNames(e.id, lang().id)?.[i] ?? null) : null);

/** the result a page shows in place of the scenario's own: the night's count so far, or Simulate's average */
let shown: RunResult | null = null;
let shownHead: { headline: string; sub: string } | undefined;

// ── settings actions (the web ballot's, without React) ─────────────────────────
export const SYSTEMS: Record<Chamber, Settings["system"][]> = {
  house: ["fptp", "pr", "mmp", "parallel", "stv", "wta"],
  senate: ["fptp", "pr", "mmp", "parallel", "stv"],
  president: ["wta", "fptp", "pr"],
};
function chooseChamber(c: Chamber) {
  update((s) => ({ chamber: c, system: SYSTEMS[c].includes(s.system) ? s.system : SYSTEMS[c][0] }));
}
function chooseDecade(d: DecadeId) {
  update((s) => {
    const houseSize = carryPreset(s.houseSize, s.expanded, s.expanded, s.decade, d);
    const base = { decade: d === "2020" ? undefined : d, year: undefined, houseSize };
    if (s.template) return base;
    const parties = [...eraParties(d), ...s.parties.filter((p) => p.custom)];
    const ids = new Set(parties.map((p) => p.id));
    const keep = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([id]) => ids.has(id)));
    return { ...base, parties, removed: s.removed.filter((id) => ids.has(id)), majors: ["D", "R"], heirs: undefined, tweaks: keep(s.tweaks), tickets: Object.fromEntries(Object.entries(s.tickets).filter(([id, tk]) => ids.has(id) && !tk.baked)) };
  });
}
/** another country's election, as the web app's gallery sets it up: its map, its parties and the chamber */
function chooseForeign(id: string) {
  const f = FOREIGN_ELECTIONS[id];
  if (!f) return;
  if (f.region) chooseMap(f.region);
  else {
    const ids = ENTITIES.filter((e) => (e.kind === "state" || e.kind === "expanded") && isoOf(e.id) === f.iso).map((e) => e.id);
    setCustomPlaces(ids);
    update((s) => ({ region: "custom", expanded: true, customPlaces: ids, houseSize: carryPreset(s.houseSize, regionOf(s), "custom", s.decade, s.decade) }));
  }
  update(() => ({ chamber: "house" as Chamber, year: undefined, decade: undefined, gov: undefined }));
  applyTemplate(id);
}
function chooseElection(value: string | null) {
  if (value?.startsWith("tpl:")) return chooseForeign(value.slice(4));
  // back from another country's: its map and parties go too
  if (S().template && S().template! in FOREIGN_ELECTIONS) {
    chooseMap("usa");
    applyTemplate("us");
  }
  const year = value === null || value === "" ? null : Number(value);
  if (year === null) return chooseDecade(decadeOf(S().decade).id);
  const patch = templateSettings(year);
  if (patch) update(() => patch);
}
/** Populations of the places on a region's map, so the Wyoming rule follows its smallest (web: Ballot). */
function mapPops(s: Settings, region: Region = regionOf(s)): Record<string, number> {
  return Object.fromEntries(sim.inPlay({ ...s, region, expanded: region !== "usa" }).filter((e) => e.kind === "state" || e.kind === "expanded").map((e) => [e.id, e.pop]));
}
const HOME_MAPS: Record<string, string> = { jp: "JP", kr: "KR" };
/** 3.6 maps: a region, or a world government (the world map's House drawn as one state, "wgu", or
 *  with every country a state, "wgc"). Any other map drops a world government. */
function chooseMap(v: string) {
  // Japan's and South Korea's own maps (a custom map of one place, as the web app's main menu makes them)
  const one = HOME_MAPS[v];
  if (one) {
    update((s) => ({ region: "custom", expanded: true, customPlaces: [one], houseSize: carryPreset(s.houseSize, regionOf(s), "custom", s.decade, s.decade), gov: s.gov === "wu" || s.gov === "wc" ? undefined : s.gov }));
    return;
  }
  const r: Region = v === "wgu" || v === "wgc" ? "world" : isRegion(v) ? v : "usa";
  update((s) => {
    const from = regionOf(s);
    const houseSize = carryPreset(s.houseSize, from, r, s.decade, s.decade, mapPops(s), mapPops(s, r));
    const gov = v === "wgu" ? "wu" : v === "wgc" ? "wc" : s.gov === "wu" || s.gov === "wc" ? undefined : s.gov;
    return { region: r, expanded: r !== "usa", houseSize, gov, ...(v === "wgu" || v === "wgc" ? { chamber: "house" as Chamber } : {}) };
  });
}
/** Put a place (or, `whole`, every place of its country) on the map: the map becomes a custom one with what
 *  it had plus the new land (web: WorldCanvas addLand). */
function addLand(id: string, whole: boolean) {
  const iso = WORLD_BY_ID.get(id)?.iso;
  const add = whole && iso ? WORLD_PLACES.filter((p) => p.iso === iso).map((p) => p.id) : [id];
  update((s) => {
    const r = regionOf(s);
    const had = r === "custom" ? (s.customPlaces ?? []) : [...(hasUS(r) ? ENTITIES.filter((e) => e.kind === "state").map((e) => e.id) : []), ...regionPlaces(r)];
    const next = [...new Set([...had, ...add])];
    setCustomPlaces(next);
    return { region: "custom", expanded: true, customPlaces: next, houseSize: carryPreset(s.houseSize, r, "custom", s.decade, s.decade) };
  });
}
/** which map the settings are on, as the places menu names it */
function mapChoice(s: Settings): string {
  const r = regionOf(s);
  if (r === "world" && s.gov === "wu") return "wgu";
  if (r === "world" && s.gov === "wc") return "wgc";
  if (r === "custom" && s.customPlaces?.length === 1) return Object.keys(HOME_MAPS).find((k) => HOME_MAPS[k] === s.customPlaces![0]) ?? r;
  return r;
}
/** the places on the map, each with the place whose result colours it (itself, or the state or
 *  country it is part of under a world government or edited borders); Swift draws the rest of the
 *  world's land faint */
function mapPlaces(): [string, string][] {
  const st = S();
  const r = regionOf(st);
  const eff = sim.effectiveBorders(st);
  const ids = [...regionPlaces(r)];
  // (a map of chosen places holds the states chosen)
  if (hasUS(r)) ids.push(...ENTITIES.filter((e) => e.kind === "state" && (r !== "custom" || customPlaces().has(e.id))).map((e) => e.id));
  const bm = sim.borderMapFor(st);
  // a state is coloured by whoever holds most of its people (web: WorldCanvas holderOf)
  const held = (id: string): string => {
    const f = FIPS.get(id);
    if (!bm || !geo || !f) return id;
    const tally = new Map<string, number>();
    for (const ci of geo.byState.get(f) ?? []) {
      const own = bm.stateOf[ci];
      if (own) tally.set(own, (tally.get(own) ?? 0) + geo.counties[ci].pop);
    }
    let best = id, bp = -1;
    for (const [k, v] of tally) if (v > bp) [best, bp] = [k, v];
    return best;
  };
  return ids.map((id) => [id, (FIPS.has(id) ? held(id) : eff ? expandedOwner(eff, id, "*") : id) || ""]);
}
const FIPS = new Map(ENTITIES.filter((e) => e.fips).map((e) => [e.id, e.fips!]));
/** An edited US map's land as the web's flat and globe maps draw it: each holder's whole counties,
 *  and the precincts it holds where a county is split, in longitude and latitude (outer rings, to
 *  0.001°). Swift draws these in place of the states. null when the map isn't edited. */
let holderCache: { key: unknown; json: string } | null = null;
function holderShapes(): string {
  const st = S();
  const bm = sim.borderMapFor(st);
  if (!bm || !geo) return "null";
  if (holderCache?.key === bm) return holderCache.json;
  const land = holderLandFrom(geo, bm, { units: getUnits, polys: getShapePolys });
  const r = (v: number) => Math.round(v * 1000) / 1000;
  const out = land.ids.map((id, i) => {
    const g = land.feats[i].geometry as { coordinates: number[][][][] };
    return [id, g.coordinates.map((poly) => poly[0].map(([x, y]) => [r(x), r(y)]))];
  });
  const json = J({ states: ENTITIES.filter((e) => e.kind === "state").map((e) => e.id), holders: out });
  holderCache = { key: bm, json };
  return json;
}
function setExpanded(on: boolean) {
  const s = S();
  update({ expanded: on, houseSize: carryPreset(s.houseSize, s.expanded, on, s.decade, s.decade) });
}
const CUSTOM_COLORS = ["#e0610e", "#5c6b78", "#7a8a00", "#22307a", "#b0157f", "#6b4a2b", "#0a6e4f", "#d14d72"];
function patchParty(id: string, q: Partial<PartyDef>) {
  update((s) => ({ parties: s.parties.map((x) => (x.id === id ? { ...x, ...q } : x)) }), `party:${id}:${Object.keys(q).join(",")}`);
}
function addParty(): string {
  const s = S();
  const used = new Set(s.parties.map((p) => p.color));
  const id = `U${Date.now().toString(36)}`;
  const color = CUSTOM_COLORS.find((c) => !used.has(c)) ?? CUSTOM_COLORS[0];
  update((st) => ({ parties: [...st.parties, { id, name: t("parties.newName"), short: t("parties.newShort"), color, pos: [0, 0, 0], imp: [2, 2, 2], custom: true }] }));
  return id;
}
function deleteParty(id: string) {
  update((s) => {
    const tweaks = { ...s.tweaks };
    delete tweaks[id];
    const tickets = { ...s.tickets };
    delete tickets[id];
    return { parties: s.parties.filter((x) => x.id !== id), removed: s.removed.filter((x) => x !== id), majors: s.majors.filter((x) => x !== id), tweaks, tickets };
  });
}
function applyTemplate(id: string) {
  update((s) => slateSettings(id, s) ?? {});
}
function setTicket(pid: string, tk: Ticket, field: string) {
  update((s) => {
    const cur = s.tickets[pid] ?? emptyTicket();
    const role = (r: "pres" | "vp") => {
      const c = { ...tk[r], traits: tk[r].traits ?? cur[r].traits, years: tk[r].years ?? cur[r].years };
      return c.name === cur[r].name ? c : renamed({ ...c, name: cur[r].name }, c.name, s.year);
    };
    const next = { pres: role("pres"), vp: role("vp") };
    // (the home-state lift of a past ticket is already in its votes, until a home state changes)
    const baked = cur.baked && next.pres.home === cur.pres.home && next.vp.home === cur.vp.home;
    return { tickets: { ...s.tickets, [pid]: { ...next, ...(baked ? { baked: true } : {}) } } };
  }, `tk:${pid}:${field}`);
}

type Act = { type: string; [k: string]: unknown };
function choosePrimary(field: string) {
  const patch = primarySettings(field);
  if (patch) update(() => patch);
}
function act(a: Act): void {
  const v = a.value;
  if (a.type.startsWith("candidate:")) {
    const id = a.type.slice("candidate:".length);
    return update((st) => ({ removed: v ? st.removed.filter((x) => x !== id) : [...st.removed, id] }));
  }
  switch (a.type) {
    case "contest": {
      if (v === "D" || v === "R") return choosePrimary(PRIMARY_FIELDS.find((f) => f.party === v)!.id);
      const patch = templateSettings(primaryField(S().primary?.field)?.year ?? 2024);
      return S().primary && patch ? update(() => ({ ...patch, primary: undefined })) : undefined;
    }
    case "priField": return choosePrimary(String(v));
    case "priRules": return update((st) => ({ primary: { ...st.primary!, rules: v as "real" | "pr" | "wta" | "district" } }));
    case "chamber": return chooseChamber(v as Chamber);
    case "decade": return chooseDecade(v as DecadeId);
    case "election": return chooseElection(v === null || v === undefined ? null : String(v));
    case "size": return update({ houseSize: Number(v) });
    case "system": return update({ system: v as Settings["system"] });
    case "voting": return update({ ballot: v === "one" ? undefined : (v as Settings["ballot"]) });
    case "stvSeats": return update({ stvSeats: Number(v) });
    case "mene": return update({ splitMeNe: !!v });
    case "formula": return update({ prFormula: v as Settings["prFormula"] });
    case "threshold": return update({ threshold: Number(v) });
    case "squeeze": return update({ majorEffect: Number(v) });
    case "power": return update({ incumbent: String(v ?? ""), ...(v ? {} : { running: undefined }) });
    case "running": return update({ running: v ? true : undefined });
    case "mood": return update({ mood: Math.round(Number(v)) || undefined }, "mood");
    case "expanded": return setExpanded(!!v);
    case "map": return chooseMap(String(v));
    case "advanced": return update(() => ({ advanced: v ? true : undefined }));
    case "issueWeight": return update((st) => ({ issueWeight: { ...st.issueWeight, [a.issue as string]: Math.round(Number(v) * 10) / 10 } }), `iw:${a.issue}`);
    case "baseTurnout": return setTurnout("baseTurnout", String(a.party ?? ""), v);
    case "groupTurnout": return setTurnout("groupTurnout", String(a.cat ?? ""), v);
    case "resetTurnout": return update({ baseTurnout: undefined, groupTurnout: undefined });
    case "stance": return update((st) => ({ parties: st.parties.map((x) => (x.id === a.party ? { ...x, stances: { ...x.stances, [a.issue as string]: Math.round(Number(v) * 10) / 10 } } : x)) }), `st:${a.party}:${a.issue}`);
    case "resetStances": return update((st) => ({ parties: st.parties.map((x) => { if (x.id !== a.party) return x; const { stances: _s, ...rest } = x; return rest; }) }));
    case "ballot": return update((st) => ({ removed: st.removed.includes(a.party as string) ? st.removed.filter((x) => x !== a.party) : [...st.removed, a.party as string] }));
    case "major": return update((st) => ({ majors: st.majors.includes(a.party as string) ? st.majors.filter((x) => x !== a.party) : [...st.majors, a.party as string] }));
    case "swing": return update((st) => ({ tweaks: { ...st.tweaks, [a.party as string]: Math.max(-50, Math.min(50, Math.round(Number(v) * 10) / 10)) } }), `swing:${a.party}`);
    case "party": return patchParty(a.party as string, v as Partial<PartyDef>);
    case "axis": {
      const p = S().parties.find((x) => x.id === a.party);
      if (!p) return;
      const pos = [...p.pos] as Vec3;
      pos[Number(a.k)] = Number(v);
      return patchParty(p.id, { pos });
    }
    case "deleteParty": return deleteParty(a.party as string);
    case "template": return applyTemplate(v as string);
    case "ticket": return setTicket(a.party as string, v as Ticket, String(a.field ?? ""));
    case "undo": return undo();
    case "reset": return resetAll();
    case "resimulate": return resimulate();
    case "select": return select((v as string) || null);
    case "addLand": return addLand(String(v), !!a.whole);
  }
}

// ── the settings sidebar, as a description Swift draws with native controls ─────
type Opt = { value: string; label: string; desc?: string };
type Control =
  | { kind: "choice"; action: string; value: string; options: Opt[] }
  | { kind: "menu"; action: string; value: string; label: string; options: Opt[] }
  | { kind: "toggle"; action: string; value: boolean; label: string; desc?: string }
  | { kind: "segmented"; action: string; value: string; label: string; options: Opt[] }
  | { kind: "slider"; action: string; value: number; min: number; max: number; step: number; label: string; display: string }
  | { kind: "note"; text: string };
interface Section { id: string; title: string; caption: string; note?: string; controls: Control[] }

function ballot(): Section[] {
  const s = S();
  const cur = decadeOf(s.decade).id;
  const out: Section[] = [];
  const sec = (id: string, caption: string, title: string, controls: Control[], note?: string) => out.push({ id, caption: tr(caption), title, controls, note });
  const contest: Control = { kind: "choice", action: "contest", value: s.primary ? primaryParty(s) : "", options: [{ value: "", label: tr("pri.general") }, { value: "D", label: tr("pri.d") }, { value: "R", label: tr("pri.r") }] };
  if (s.primary) {
    const side = primaryParty(s);
    sec("chamber", "tab.chamber", tr(side === "D" ? "pri.d" : "pri.r"), [
      contest,
      { kind: "menu", action: "priField", label: tr("pri.field"), value: s.primary.field, options: [...PRIMARY_FIELDS.filter((f) => f.party === side).map((f) => ({ value: f.id, label: String(f.year) })), { value: `custom${side}`, label: tr("pri.own") }] },
      { kind: "menu", action: "priRules", label: tr("pri.rules"), value: s.primary.rules, options: (["real", "pr", "wta", "district"] as const).map((r) => ({ value: r, label: tr(`pri.rule.${r}`) })) },
    ]);
    // each candidate in or out of the race
    sec("tickets", "tab.tickets", tr("pri.candidates"), s.parties.filter((p) => !p.lump).map((p) => ({ kind: "toggle" as const, action: `candidate:${p.id}`, value: !s.removed.includes(p.id), label: shownName(p.name) })));
    return out;
  }
  sec("decade", "tab.decade", tr("dec.q"), [
    { kind: "choice", action: "decade", value: cur, options: DECADE_IDS.map((d) => { const x = DECADES[d]; return { value: d, label: tr("dec.label", { y: d }), desc: x.projected ? tr("dec.projected", { year: String(x.year) }) : tr("dec.desc", { census: String(x.census), year: String(x.year) }) }; }) },
    { kind: "menu", action: "election", label: tr("pe.label"), value: s.year ? String(s.year) : s.template && s.template in FOREIGN_ELECTIONS ? `tpl:${s.template}` : "", options: [{ value: "", label: tr("pe.none") }, ...PRES_TEMPLATES.map((x) => ({ value: String(x.year), label: tr("pe.option", { year: String(x.year), names: Object.values(x.tickets).slice(0, 3).map((k) => k.pres.name.split(" ").filter((w) => !/^(Jr\.|[A-Z]\.)$/.test(w)).pop()).join(", ") }) })), ...GENERAL_ELECTIONS.map((year) => ({ value: String(year), label: tr("eg.usg", { year: String(year) }) })), ...Object.entries(FOREIGN_ELECTIONS).sort((a, b) => b[1].year - a[1].year).map(([id, f]) => ({ value: `tpl:${id}`, label: tr("eg.tpl", { year: String(f.year), country: tr(`tpl.${id}`).replace(/\s*\(.*\)\s*$/, "") }) }))] },
    { kind: "note", text: tr("pe.note") },
  ], tr("dec.note"));
  sec("chamber", "tab.chamber", tr("chamber.q"), [
    { kind: "choice", action: "chamber", value: s.chamber, options: [
      { value: "house", label: tr("chamber.house") },
      { value: "senate", label: tr("chamber.senate"), desc: tr("chamber.senateDesc", { n: senateSize(s) }) },
      { value: "president", label: tr("chamber.president") },
    ] },
    ...(s.chamber === "president" ? [contest] : []),
  ]);
  if (s.chamber !== "senate") {
    const dc = dcVotesIn(s);
    sec("size", "tab.size", tr("size.q"), [
      { kind: "choice", action: "size", value: String(s.houseSize), options: sizePresets(regionOf(s), s.decade, null, s.template).map((p) => ({ value: String(p.n), label: fmt(p.n), desc: tr(p.desc) })) },
    ], s.chamber === "president" ? tr(dc ? "size.noteElectors" : "size.noteElectorsNoDc", { n: houseTotal(s) + senateSize(s) + (dc ? 3 : 0) }) : tr("size.note"));
  }
  const usesList = s.system === "pr" || s.system === "mmp" || s.system === "parallel";
  const usesDistricts = (s.chamber === "house" && (s.system === "fptp" || s.system === "mmp" || s.system === "parallel" || s.system === "stv")) || (s.chamber === "president" && (s.system === "fptp" || (s.system === "wta" && s.splitMeNe)));
  const sys: Control[] = [{ kind: "choice", action: "system", value: s.system, options: SYSTEMS[s.chamber].map((x) => ({ value: x, label: tr(`sys.${s.chamber}.${x}`), desc: tr(`sys.${s.chamber}.${x}.d`) })) }];
  if (s.chamber === "president" && s.system === "wta") sys.push({ kind: "toggle", action: "mene", value: s.splitMeNe, label: tr("sys.mene"), desc: tr("sys.mene.d") });
  if (s.system === "stv" && s.chamber === "house") sys.push({ kind: "slider", action: "stvSeats", label: tr("rb.seats"), value: s.stvSeats ?? STV_SEATS, min: 3, max: 9, step: 1, display: fmt(s.stvSeats ?? STV_SEATS) });
  if (oneWinner(s)) sys.push({ kind: "menu", action: "voting", label: tr("rb.q"), value: s.ballot ?? "one", options: ["one", ...BALLOT_RULES].map((x) => ({ value: x, label: tr(`rb.${x}`) })) });
  if (usesList) {
    sys.push({ kind: "segmented", action: "formula", label: tr("sys.formula"), value: s.prFormula, options: [{ value: "dhondt", label: tr("sys.dhondt") }, { value: "sainte-lague", label: tr("sys.sl") }, { value: "hare", label: tr("sys.hare") }] });
    sys.push({ kind: "slider", action: "threshold", label: tr("sys.threshold"), value: s.threshold, min: 0, max: 10, step: 0.5, display: s.threshold ? pct(s.threshold, s.threshold % 1 ? 1 : 0) : tr("sys.none") });
  }
  if (usesDistricts) sys.push({ kind: "note", text: s.houseSize === 435 && !s.expanded && (s.system === "fptp" || s.chamber === "president") ? tr("sys.noteReal") : tr("sys.noteMaps") });
  sec("system", "tab.system", tr("sys.q"), sys);
  sec("baseline", "tab.baseline", tr("base.q"), [
    { kind: "note", text: tr(s.baseline === "ideology" ? "base.ideology.d" : "base.real") },
    { kind: "slider", action: "squeeze", label: tr("base.squeeze"), value: s.majorEffect, min: 0, max: 2, step: 0.05, display: pct(s.majorEffect * 100, 0) },
    { kind: "note", text: tr("base.squeezeNote") },
  ]);
  const off = new Set(s.removed);
  const power = s.incumbent && !off.has(s.incumbent) ? s.incumbent : "";
  sec("mood", "tab.mood", tr("mood.q"), [
    { kind: "menu", action: "power", label: tr("mood.power"), value: power, options: [{ value: "", label: tr("mood.none") }, ...s.parties.filter((p) => !off.has(p.id) && !p.lump).map((p) => ({ value: p.id, label: localParty(p).name }))] },
    ...(power
      ? ([
          { kind: "toggle", action: "running", value: !!s.running, label: tr("mood.run") },
          { kind: "slider", action: "mood", label: tr("tab.mood"), value: s.mood ?? 0, min: -100, max: 100, step: 5, display: signed(s.mood ?? 0, 0) },
        ] as Control[])
      : []),
  ], tr("mood.note"));
  const maps: Opt[] = REGIONS.map((r) => ({ value: r, label: tr(`region.${r}`), desc: tr(`region.${r}.d`) }));
  maps.splice(maps.findIndex((m) => m.value === "de") + 1, 0, ...Object.entries(HOME_MAPS).map(([value, id]) => ({ value, label: placeName(id, ENTITIES.find((e) => e.id === id)!.name) })));
  maps.push({ value: "wgu", label: tr("gov.wu"), desc: tr("gov.wu.d") }, { value: "wgc", label: tr("gov.wc"), desc: tr("gov.wc.d") });
  if (!maps.some((m) => m.value === mapChoice(s))) maps.push({ value: regionOf(s), label: tr(regionOf(s) === "custom" ? "menu.custom" : "region.legacy") });
  sec("places", "tab.places", tr("places.q"), [{ kind: "choice", action: "map", value: mapChoice(s), options: maps }]);
  sec("issues", "tab.issues", tr("iss.q"), [
    { kind: "choice", action: "advanced", value: s.advanced ? "1" : "", options: [{ value: "", label: tr("iss.simple"), desc: tr("iss.simpleD") }, { value: "1", label: tr("iss.advanced"), desc: tr("iss.advancedD") }] },
  ], tr("iss.note"));
  return out;
}

// ── pictures ────────────────────────────────────────────────────────────────────
// Whose face (or party symbol) a row shows, by the web app's rules: a picture the user uploaded (from an
// .elabs file), else the bundled portrait, else the party's symbol. `src` is a data: URL or a path under the
// data folder; "" leaves the party's colour with its short name.
export interface Pic { src: string; face: boolean; color: string; text: string; party: string; role: string }
const PICTURES = "ea-pictures";
let uploaded: Record<string, string> | null = null;
function pictures(): Record<string, string> {
  if (!uploaded) {
    try { uploaded = JSON.parse(localStorage.getItem(PICTURES) ?? "{}"); } catch { uploaded = {}; }
  }
  return uploaded!;
}
function setPictures(next: Record<string, string>) {
  uploaded = { ...next };
  localStorage.setItem(PICTURES, JSON.stringify(uploaded));
}
registerResettable({ snapshot: () => pictures(), clear: () => setPictures({}), restore: (x) => setPictures(x as Record<string, string>) });
function picture(party: PartyDef, role: "pres" | "vp" | "lead", name: string): Pic {
  const color = party.color, text = localParty(party).short;
  const photo = pictures()[`${party.id}:${role}`] || (name.trim() ? candidatePortrait(name, current().settings.year)?.replace(/^\//, "") : "");
  const who = { color, text, party: party.id, role };
  if (photo) return { src: photo, face: true, ...who };
  return { src: pictures()[`${party.id}:sym`] || defaultLogo(party.id) || "", face: false, ...who };
}
/** who stands for a party in this race: the nominee for president, its leader otherwise */
function standard(party: PartyDef): Pic {
  const s = current().settings;
  return s.chamber === "president"
    ? picture(party, "pres", s.tickets[party.id]?.pres.name ?? "")
    : picture(party, "lead", s.leaders?.[party.id]?.pres.name ?? "");
}

// ── scenario files (.elabs) ─────────────────────────────────────────────────────
// The front reads and writes the file (header, and inflating): these take and give its body.
/** a file body to save, uncompressed: the JSON, with the pictures in it as data: URLs */
function elabsHead(): string {
  const p = pictures();
  return JSON.stringify({ app: "electoral-abomination", v: 1, saved: new Date().toISOString(), s: packedSettings(), ...(Object.keys(p).length ? { p } : {}) });
}
function base64Bytes(text: string): Uint8Array {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = text.replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let bits = 0, have = 0, at = 0;
  for (const c of clean) {
    bits = ((bits << 6) | abc.indexOf(c)) & 0xffffff;
    have += 6;
    if (have >= 8) out[at++] = (bits >> (have -= 8)) & 255;
  }
  return out;
}
function bytesBase64(b: Uint8Array): string {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const out: string[] = [];
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    out.push(abc[n >> 18] + abc[(n >> 12) & 63] + (i + 1 < b.length ? abc[(n >> 6) & 63] : "=") + (i + 2 < b.length ? abc[n & 63] : "="));
  }
  return out.join("");
}
/** open a file body (inflated, as base64): "" or the message key that says why not. `only` names the parts
 *  to take, with commas (state/parts.ts); "" opens the file whole. */
function openElabs(body64: string, only = ""): string {
  try {
    const body = base64Bytes(body64);
    const len = (body[0] | (body[1] << 8) | (body[2] << 16) | (body[3] << 24)) >>> 0;
    if (body.length < 4 || 4 + len > body.length) return "file.broken";
    const head = JSON.parse(new TextDecoder().decode(body.subarray(4, 4 + len)));
    if (head?.app !== "electoral-abomination") return "file.notElabs";
    const tail = body.subarray(4 + len);
    const next: Record<string, string> = {};
    for (const [key, v] of Object.entries(head.p ?? {})) {
      if (typeof v === "string") {
        if (v.startsWith("data:image/")) next[key] = v;
      } else if (Array.isArray(v)) {
        const [mime, off, n] = v;
        if (typeof mime === "string" && /^image\/[a-z0-9.+-]+$/i.test(mime) && off >= 0 && n >= 0 && off + n <= tail.length) next[key] = `data:${mime};base64,${bytesBase64(tail.subarray(off, off + n))}`;
      }
    }
    const settings = head.s && typeof head.s === "object" ? head.s : {};
    const chosen = new Set(only.split(",").map((x) => x.trim()).filter((x): x is Part => (PARTS as readonly string[]).includes(x)));
    if (only && !chosen.size) return "file.noParts";
    const opened = withExtras(() => {
      if (!chosen.size) {
        if (!loadScenario(settings)) return false;
        setPictures(next);
        return true;
      }
      const file = readScenario(settings);
      if (!file || !loadParts(file, chosen)) return false;
      setPictures(mergePictures(next, pictures(), chosen, getState().settings.parties.map((p) => p.id)));
      return true;
    });
    return opened ? "" : "file.broken";
  } catch {
    return "file.broken";
  }
}

// ── results ─────────────────────────────────────────────────────────────────────
function results() {
  const { run, base, settings: s } = current();
  return { ...resultsOf(shown ?? run, shown ? run : base, s), ...(shown && shownHead) };
}
function resultsOf(run: RunResult, base: RunResult, s: Settings) {
  const f = finding(run, s);
  const removed = new Set(s.removed);
  const parties = run.parties.map((p, j) => {
    const bj = base.parties.findIndex((q) => q.id === p.id);
    return {
      id: p.id, name: p.name, short: p.short, color: p.color, colorDark: p.colorDark ?? null,
      seats: run.totals[j], change: bj >= 0 ? run.totals[j] - base.totals[bj] : 0,
      vote: run.votes[j] ?? 0, votes: run.counted ? Math.round(run.counted[j] ?? 0) : null, voteChange: bj >= 0 ? (run.votes[j] ?? 0) - (base.votes[bj] ?? 0) : 0,
      onBallot: !removed.has(p.id), major: s.majors.includes(p.id), pic: standard(p),
    };
  });
  // the closest races: districts where there are districts, otherwise whole places
  const close: { place: string; name: string; label: string; district: number | null; winner: number; second: number; margin: number; votes: number | null }[] = [];
  /** the winning margin in votes, where the votes are counted */
  const lead = (v: number[] | undefined, w: number, s2: number) => (v && w >= 0 ? Math.round((v[w] ?? 0) - (s2 >= 0 ? (v[s2] ?? 0) : 0)) : null);
  for (const e of run.entities) {
    if (e.live === "open") continue;
    const ds = e.districts;
    if (ds && ds.length) {
      ds.forEach((d, i) => {
        if (d.winner < 0 || !d.shares.length) return;
        const second = d.shares.map((v, k) => [v, k]).filter(([, k]) => k !== d.winner).sort((a, b) => b[0] - a[0])[0]?.[1] ?? -1;
        close.push({ place: e.id, name: e.name, label: ds.length > 1 ? (seatName(e, i) ?? tr("sp.districtOf", { n: i + 1, m: ds.length })) : "", district: ds.length > 1 ? i : null, winner: d.winner, second, margin: d.margin, votes: lead(d.votes, d.winner, second) });
      });
    } else if (e.plurality >= 0) {
      const order = e.shares.map((v, k) => [v, k]).sort((a, b) => b[0] - a[0]);
      const won = leadIn(e);
      const second = order.find((x) => x[1] !== won.winner)?.[1] ?? -1;
      close.push({ place: e.id, name: e.name, label: "", district: null, winner: won.winner, second, margin: won.margin, votes: e.race ? null : lead(e.counted, won.winner, second) });
    }
  }
  close.sort((a, b) => a.margin - b.margin);
  const best = run.totals.reduce((b, v, j) => (v > run.totals[b] ? j : b), 0);
  return {
    winner: run.totals[best] > 0 && run.totals[best] >= run.majority ? standard(run.parties[best]) : null,
    headline: f.title, sub: f.sub, chamber: chamberName(s), chamberId: s.chamber,
    totalSeats: run.totalSeats, majority: run.majority, pending: run.pending,
    parties, order: ideologicalOrder(run.parties), coalition: governmentOf(run).members,
    entities: run.entities.map((e) => ({
      id: e.id, name: e.name, seats: e.seats, total: e.total, shares: e.shares, plurality: e.plurality, tied: e.tiedParties,
      districts: e.districts?.length ?? 0, drawn: e.drawn, live: e.live ?? null, liveIn: e.liveIn ?? null,
      listSeats: e.listSeats, overhang: e.overhang, uncovered: e.uncovered ?? 0, counted: e.counted?.map((v) => Math.round(v)) ?? null,
    })),
    closest: close.slice(0, 12),
  };
}

// ── one place in detail ────────────────────────────────────────────────────────
function place(id: string) {
  const { run, base, settings: s } = current();
  const e = run.entities.find((x) => x.id === id);
  if (!e) return null;
  const b = base.entities.find((x) => x.id === id);
  const def = sim.defFor(id) ?? ENTITIES.find((x) => x.id === id);
  const slate = slateKey(decadeOf(s.decade).id, s.year);
  let poll: { id: string; label: string; rows: { cat: string; label: string; weight: number; shares: number[] }[] }[] = [];
  if (s.advanced && def) {
    const comp = stateComposition(def.id, decadeOf(s.decade).id);
    if (comp) poll = Object.entries(s.primary ? primaryPoll(withTickets(s), def.id) : exitPoll(comp, e.shares, s, slate)).map(([d, rows]) => ({ id: d, label: tr(`ex.dim.${d}`), rows: rows.map((r) => ({ cat: r.cat, label: tr(`ex.cat.${r.cat}`), weight: r.weight, shares: r.shares })) }));
  }
  return {
    id: e.id, name: e.name, pop: def?.pop ?? 0,
    seats: e.seats, total: e.total, shares: e.shares, change: b ? e.shares.map((v, j) => v - (b.shares[j] ?? 0)) : null,
    plurality: e.plurality, drawer: e.drawer, drawerBasis: e.drawerBasis, listSeats: e.listSeats, overhang: e.overhang,
    counted: e.counted?.map((v) => Math.round(v)) ?? null,
    districts: (e.districts ?? []).map((d, i) => ({ n: i + 1, name: seatName(e, i), winner: d.winner, margin: d.margin, shares: d.shares, votes: d.votes?.map((v) => Math.round(v)) ?? null })),
    exitPoll: poll,
  };
}

// ── map geometry: computed once, drawn by Swift (Albers USA, 975 × 610 units) ──
const flat = (r: Ring) => r.flatMap(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
/** Alaska and Hawaii on the Expanded map move into their boxes (as in the web app). */
function insetMoveOf(label: string, fips: string): { k: number; tx: number; ty: number } | null {
  if (!geo) return null;
  const xmap = EXPANDED_MAP as unknown as { boxes: [number, number, number, number, string][] };
  const box = xmap.boxes.find((x) => x[4] === label);
  const b = geo.stateBBox.get(fips);
  if (!box || !b) return null;
  const [x0, y0, x1, y1] = [box[0] + 8, box[1] + 64, box[2] - 8, box[3] - 8];
  const k = Math.min((x1 - x0) / (b[2] - b[0]), (y1 - y0) / (b[3] - b[1]));
  return { k, tx: (x0 + x1) / 2 - (k * (b[0] + b[2])) / 2, ty: (y0 + y1) / 2 - (k * (b[1] + b[3])) / 2 };
}
function akMoveOf() {
  return insetMoveOf("Alaska", "02");
}
function hiMoveOf() {
  return insetMoveOf("Hawaii", "15");
}
function geometry() {
  if (!geo) return null;
  const topo = geo.topo as { objects: { counties: unknown } };
  const lines = (f: (a: { id: string }, b: { id: string }) => boolean) =>
    (mesh(topo, topo.objects.counties, f) as { coordinates: number[][][] }).coordinates.map((l) => l.flatMap(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]));
  const xmap = EXPANDED_MAP as unknown as { places: { id: string; rings: number[][] }[]; boxes: [number, number, number, number, string][] };
  const akMove = akMoveOf();
  const hiMove = hiMoveOf();
  const ak = (x: { id: string }) => x.id.startsWith("02");
  const hi = (x: { id: string }) => x.id.startsWith("15");
  const inset = (x: { id: string }) => ak(x) || hi(x);
  return {
    frame: [0, 0, 975, 610],
    akMove,
    hiMove,
    stateLinesNoAK: lines((a, b) => a.id.slice(0, 2) !== b.id.slice(0, 2) && !inset(a) && !inset(b)),
    nationNoAK: lines((a, b) => a === b && !inset(a)),
    akLines: lines((a, b) => (a === b ? ak(a) : ak(a) !== ak(b))),
    hiLines: lines((a, b) => (a === b ? hi(a) : hi(a) !== hi(b))),
    counties: geo.counties.map((c) => ({ fips: c.fips, state: c.state, name: c.name, polys: c.polys.map((p) => p.map(flat)) })),
    stateLines: lines((a, b) => a.id.slice(0, 2) !== b.id.slice(0, 2)),
    countyLines: lines((a, b) => a !== b && a.id.slice(0, 2) === b.id.slice(0, 2)),
    nation: lines((a, b) => a === b),
    fipsToId: Object.fromEntries(ENTITIES.filter((e) => e.fips).map((e) => [e.fips, e.id])),
    expanded: xmap.places.map((p) => ({ id: p.id, rings: p.rings.map((r) => r.map((v) => v / 10)) })),
    boxes: xmap.boxes.map((b) => ({ rect: [b[0], b[1], b[2], b[3]], label: b[4] })),
  };
}

/** every county's winner and margin in the current run, by county index ([winner, margin] pairs) */
function countyColors() {
  const { run: own, settings: s } = current();
  const run = shown ?? own;
  const out = new Array<number>((geo?.counties.length ?? 0) * 2).fill(-1);
  if (!geo) return out;
  const eff = withTickets(s);
  const idByFips = new Map(ENTITIES.filter((e) => e.fips).map((e) => [e.fips!, e.id]));
  const bm = s.borders ? sim.borderMapFor(eff) : null;
  for (const e of run.entities) {
    const def = sim.defFor(e.id);
    const fips = ENTITIES.find((x) => x.id === e.id)?.fips;
    const edited = !!bm?.changed.has(e.id);
    if (!def || e.live === "open" || (!edited && (!fips || !geo.byState.has(fips) || !idByFips.has(fips)))) continue;
    for (const [ci, v] of sim.countyShares(def, eff, e.shares, geo)) {
      let win = 0, top = -1, second = 0;
      v.s.forEach((x, j) => {
        if (x > top) { second = Math.max(second, top); top = x; win = j; } else if (x > second) second = x;
      });
      out[ci * 2] = win;
      out[ci * 2 + 1] = Math.round((top - second) * 1000) / 1000;
    }
  }
  return out;
}

// districts: whole counties where a county sits in one district, Voronoi slices of the county otherwise
function clipRing(ring: Ring, cell: [number, number][]): Ring {
  let out = ring;
  for (let i = 0; i < cell.length - 1 && out.length; i++) {
    const [ax, ay] = cell[i];
    const [bx, by] = cell[i + 1];
    const inside = (p: [number, number]) => (bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax) >= 0;
    const cut = (p: [number, number], q: [number, number]): [number, number] => {
      const a1 = by - ay, b1 = ax - bx, c1 = a1 * ax + b1 * ay;
      const a2 = q[1] - p[1], b2 = p[0] - q[0], c2 = a2 * p[0] + b2 * p[1];
      const d = a1 * b2 - a2 * b1;
      return d === 0 ? p : [(b2 * c1 - b1 * c2) / d, (a1 * c2 - a2 * c1) / d];
    };
    const next: Ring = [];
    for (let k = 0; k < out.length; k++) {
      const p = out[k];
      const q = out[(k + 1) % out.length];
      const pi = inside(p), qi = inside(q);
      if (pi) next.push(p);
      if (pi !== qi) next.push(cut(p, q));
    }
    out = next;
  }
  return out;
}
const pieceCache = new WeakMap<Plan, { d: number; polys: number[][][] }[]>();
/** An edited state's units' precinct shapes (borrowed from the real states its land comes from), by unit. */
function editedUnitPolys(id: string): Polygon[][] | null {
  const { settings: s } = current();
  const bm = s.borders ? sim.borderMapFor(withTickets(s)) : null;
  if (!bm?.changed.has(id) || !geo) return null;
  const info = sim.unitsFor(id, withTickets(s));
  if (!info?.from || !info.parts) return null;
  const donors = info.parts.map((p) => (p.units.precinct ? getShapePolys(p.state) : []));
  if (donors.some((x) => !x)) return null;
  const u = info.units;
  return info.from.map((f, i) => {
    const g = info.parts![f.part].units.geom[f.unit];
    const po = donors[f.part]!;
    return g >= 0 && po[g] ? po[g] : (geo!.counties[u.county[i]]?.polys ?? []);
  });
}
/** counties an edit splits between states (their precincts moved) */
function partCounties(): Set<number> {
  const { settings: s } = current();
  const bm = s.borders ? sim.borderMapFor(withTickets(s)) : null;
  const out = new Set<number>();
  if (!bm) return out;
  for (const [home, moved] of bm.pmoves) {
    const u = getUnits(home);
    if (u) for (const [k, to] of moved) if (k < u.n && to !== (bm.stateOf[u.county[k]] ?? null)) out.add(u.county[k]);
  }
  return out;
}
const unitPieceCache = new WeakMap<Plan, { d: number; polys: number[][][] }[]>();
/** A plan's pieces, with an edited state's precinct shapes where a county is split (between districts,
 *  or with another state): whole counties elsewhere. */
function planPieces(plan: Plan, unitPolys: Polygon[][] | null = null) {
  if (unitPolys && unitPolys.length > 0 && geo && plan.unit.every((un) => un < unitPolys.length)) {
    const hit = unitPieceCache.get(plan);
    if (hit) return hit;
    const parted = partCounties();
    const byCounty = new Map<number, number[]>();
    for (let i = 0; i < plan.county.length; i++) (byCounty.get(plan.county[i]) ?? byCounty.set(plan.county[i], []).get(plan.county[i])!).push(i);
    const pieces: { d: number; polys: number[][][] }[] = [];
    for (const [c, idx] of byCounty) {
      const k = geo.counties[c];
      const d0 = plan.district[idx[0]];
      if (k && !parted.has(c) && idx.every((i) => plan.district[i] === d0)) {
        pieces.push({ d: d0, polys: k.polys.map((p) => p.map(flat)) });
        continue;
      }
      const byD = new Map<number, Set<number>>();
      for (const i of idx) (byD.get(plan.district[i]) ?? byD.set(plan.district[i], new Set()).get(plan.district[i])!).add(plan.unit[i]);
      for (const [d, units] of byD) {
        const polys: number[][][] = [];
        for (const un of units) for (const p of unitPolys[un] ?? []) polys.push(p.map(flat));
        if (polys.length) pieces.push({ d, polys });
      }
    }
    unitPieceCache.set(plan, pieces);
    return pieces;
  }
  const hit = pieceCache.get(plan);
  if (hit || !geo) return hit ?? [];
  const byCounty = new Map<number, number[]>();
  for (let i = 0; i < plan.county.length; i++) (byCounty.get(plan.county[i]) ?? byCounty.set(plan.county[i], []).get(plan.county[i])!).push(i);
  const pieces: { d: number; polys: number[][][] }[] = [];
  for (const [c, idx] of byCounty) {
    const k = geo.counties[c];
    // a plan for a place outside the US counties (an Expanded place) has no county shapes here
    if (!k) continue;
    const d0 = plan.district[idx[0]];
    if (idx.every((i) => plan.district[i] === d0)) {
      pieces.push({ d: d0, polys: k.polys.map((p) => p.map(flat)) });
      continue;
    }
    const [x0, y0, x1, y1] = k.bbox;
    const vor = Delaunay.from(idx.map((i) => [plan.x[i], plan.y[i]] as [number, number])).voronoi([x0 - 1, y0 - 1, x1 + 1, y1 + 1]);
    const merged = new Map<number, number[][][]>();
    idx.forEach((pi, j) => {
      const cell = vor.cellPolygon(j) as [number, number][] | null;
      if (!cell) return;
      // the cell is counter-clockwise in screen space; clipRing keeps the left side of each edge
      const polys: Polygon[] = k.polys.map((poly) => poly.map((r) => clipRing(r, cell)).filter((r) => r.length >= 3)).filter((p) => p.length);
      const d = plan.district[pi];
      const list = merged.get(d) ?? [];
      for (const p of polys) list.push(p.map(flat));
      merged.set(d, list);
    });
    for (const [d, polys] of merged) pieces.push({ d, polys });
  }
  pieceCache.set(plan, pieces);
  return pieces;
}
function districtsAvailable(run: RunResult): boolean {
  const withD = run.entities.filter((e) => e.districts && (ENTITIES.find((x) => x.id === e.id)?.fips || sim.planByKey(e.planKey ?? "")));
  if (!withD.length || run.pending > 0) return false;
  const total = withD.reduce((a, e) => a + (e.districts?.length ?? 0), 0);
  return total <= 5000 && withD.every((e) => e.drawn);
}
const lineCache = new WeakMap<Plan, number[][]>();
/** a place's districts: their pieces, the lines between them and how each voted (null: none to draw) */
function districtsOf(e: RunResult["entities"][number]) {
  const plan = e.districts && e.planKey ? (getPlan(e.planKey) ?? sim.planByKey(e.planKey)?.plan) : undefined;
  if (!plan || !geo) return null;
  const polys = editedUnitPolys(e.id);
  const pieces = planPieces(plan, polys);
  if (!pieces.length) return null;
  let lines = lineCache.get(plan);
  if (!lines) lineCache.set(plan, (lines = districtLines(geo, plan, polys, polys ? partCounties() : undefined)));
  // `loose`: drawn from precincts' own shapes, which leave hairline gaps between them
  return { place: e.id, pieces, lines, loose: !!polys, results: (e.districts ?? []).map((d) => [d.winner, d.margin]) };
}
/** one place's districts (an opened place), whether or not the whole map can draw its districts */
function placeDistrictGeometry(id: string) {
  const { run } = current();
  const e = run.entities.find((x) => x.id === id);
  const d = e && districtsOf(e);
  return d ? [d] : null;
}
/** the districts layer: per place, its pieces (district index + polygons) and lines; null when the run has no drawn districts */
function districtGeometry() {
  const { run } = current();
  if (!districtsAvailable(run)) return null;
  return run.entities.map(districtsOf).filter(Boolean);
}

// ── the real constituencies on the world map ─────
/** The places drawn by constituency now, each with its constituencies' names and results. Swift asks for a
 *  place's outlines (seatLand) once and keeps them. */
function seatResults(run: RunResult = shown ?? current().run) {
  return run.entities.filter((e) => e.districts && e.districts.length > 1 && realSeats(e)).map((e) => ({
    place: e.id, names: constituencyNames(e.id, lang().id) ?? [],
    // winner (-1: not called), margin
    results: e.districts!.flatMap((d) => [d.winner, Math.round(d.margin * 1e4) / 1e4]),
    shares: e.districts!.map((d) => d.shares.map((v) => Math.round(v * 1e4) / 1e4)),
  }));
}
/** one place's constituencies: each one's rings and the lines between them, as runs of longitude and latitude */
function seatLand(id: string) {
  const land = constituencyLand(id);
  if (!land) return null;
  const run = (r: [number, number][]) => r.flatMap(([x, y]) => [x, y]);
  return { country: seatCountry(id), within: placeLand(id), seats: land.seats.map((polys) => polys.flatMap((p) => p.map(run))), lines: land.lines.map(run) };
}

// ── one state's precincts (the web map's precinct results when a state is open) ─────
/** the open state's precinct shapes (map units), once per state; null where it has none */
function precinctShapes(id: string) {
  const u = getUnits(id);
  if (!geo || !u?.precinct || getState().settings.borders) return null;
  const po = getShapePolys(id);
  if (!po) return null;
  return { place: id, polys: Array.from({ length: u.n }, (_, i) => (u.geom[i] >= 0 && po[u.geom[i]] ? po[u.geom[i]] : (geo!.counties[u.county[i]]?.polys ?? [])).map((poly) => poly.map(flat))) };
}
/** each precinct's winner and margin in the current run ([winner, margin] pairs) */
function precinctColors(id: string) {
  const { run, settings: s } = current();
  const u = getUnits(id);
  const e = run.entities.find((x) => x.id === id);
  const def = sim.defFor(id);
  if (!u || !e || !def || s.borders) return null;
  const P = run.parties.length;
  const us = sim.unitShares(def, u, withTickets(s), e.shares);
  const out = new Array<number>(u.n * 2);
  for (let i = 0; i < u.n; i++) {
    let win = 0, top = -1, second = 0;
    for (let j = 0; j < P; j++) {
      const x = us.s[i * P + j];
      if (x > top) { second = Math.max(second, top); top = x; win = j; } else if (x > second) second = x;
    }
    out[i * 2] = top > 0 ? win : -1;
    out[i * 2 + 1] = Math.round((top - second) * 1000) / 1000;
  }
  return out;
}

// ── cities, towns and roads (reference.json), in map units ───────────────────────
/** Roads by class (0 trunk, 1 major, 2 minor) as point runs, and cities and towns with their
 *  tier (0 largest … 3 towns) and rank (0 the most important). Alaska's points move into its box on the Expanded map. */
function mapOverlay(expanded: boolean) {
  const ref = getReference();
  if (!ref || !geo) return null;
  const akMv = expanded ? akMoveOf() : null;
  const hiMv = expanded ? hiMoveOf() : null;
  const akBox = geo.stateBBox.get("02");
  const hiBox = geo.stateBBox.get("15");
  const at = (x: number, y: number): [number, number, boolean] => {
    const ak = !!(akMv && akBox && x >= akBox[0] && x <= akBox[2] && y >= akBox[1] && y <= akBox[3]);
    if (ak && akMv) return [x * akMv.k + akMv.tx, y * akMv.k + akMv.ty, true];
    const hi = !!(hiMv && hiBox && x >= hiBox[0] && x <= hiBox[2] && y >= hiBox[1] && y <= hiBox[3]);
    if (hi && hiMv) return [x * hiMv.k + hiMv.tx, y * hiMv.k + hiMv.ty, true];
    return [x, y, false];
  };
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const roads: number[][][] = [[], [], []];
  type Mark = { x: number; y: number; tier: number; rank: number; name: string };
  const cities: Mark[] = [];
  const towns: Mark[] = [];
  for (const [id, place] of Object.entries(ref)) {
    if (id !== "us" && !expanded) continue;
    place.c.forEach(([x10, y10, name], i) => {
      const [x, y] = at(x10 / 10, y10 / 10);
      const rank = place.c.length - 1 - i;
      cities.push({ x: r2(x), y: r2(y), tier: cityTier(rank, place.c.length, place.cp?.[i]), rank, name: featureName(name) });
    });
    place.t.forEach(([x10, y10, name], i) => {
      const [x, y] = at(x10 / 10, y10 / 10);
      towns.push({ x: r2(x), y: r2(y), tier: 3, rank: place.t.length - 1 - i, name: featureName(name) });
    });
    for (const st of roadStrokes(place.r, place.rt)) {
      // split where a line jumps (more than 80 units) or crosses into Alaska's box
      let run: number[] = [];
      let prevAk = false;
      for (let i = 0; i + 1 < st.pts.length; i += 2) {
        const [x, y, ak] = at(st.pts[i] / 10, st.pts[i + 1] / 10);
        const n = run.length;
        if (n && (ak !== prevAk || Math.hypot(x - run[n - 2], y - run[n - 1]) > 80)) {
          if (run.length >= 4) roads[st.cls].push(run);
          run = [];
        }
        run.push(r2(x), r2(y));
        prevAk = ak;
      }
      if (run.length >= 4) roads[st.cls].push(run);
    }
  }
  return { roads, cities, towns };
}

// ── edited borders: who holds each county, and the state lines that follow ─────
function borderKey(): string {
  const { settings: s } = current();
  return s.borders ? (sim.borderMapFor(withTickets(s))?.key ?? "") : "";
}
/** Counties split between states by moved precincts: each state's part, from the precincts it holds there. */
function splitPieces(bm: BorderMap): { ci: number; state: string; polys: Polygon[] }[] {
  const out: { ci: number; state: string; polys: Polygon[] }[] = [];
  if (!geo) return out;
  for (const [home, moved] of bm.pmoves) {
    const u = getUnits(home);
    const po = getShapePolys(home);
    if (!u || !po) continue;
    const split = new Set<number>();
    for (const [k, to] of moved) if (k < u.n && to !== (bm.stateOf[u.county[k]] ?? null)) split.add(u.county[k]);
    for (const ci of split) {
      const by = new Map<string, Polygon[]>();
      for (let k = 0; k < u.n; k++) {
        if (u.county[k] !== ci || u.geom[k] < 0 || !po[u.geom[k]]) continue;
        const o = unitOwner(bm, home, k, ci);
        const key = o ?? ""; // "" is no state
        (by.get(key) ?? by.set(key, []).get(key)!).push(...po[u.geom[k]]);
      }
      if (by.size > 1) for (const [state, polys] of by) out.push({ ci, state, polys });
      // every precinct moved to one other state: the whole county is that state's
      else if (by.size === 1) {
        const [state] = by.keys();
        if (state !== (bm.stateOf[ci] ?? "")) out.push({ ci, state, polys: geo.counties[ci].polys });
      }
    }
  }
  return out;
}
/** each split part's winner and margin ([winner, margin] pairs, in splitPieces' order) */
function pieceColors() {
  const { run, settings: s } = current();
  const bm = s.borders ? sim.borderMapFor(withTickets(s)) : null;
  if (!bm || !geo) return [];
  const pieces = splitPieces(bm);
  if (!pieces.length) return [];
  const eff = withTickets(s);
  const res = new Map<string, [number, number]>();
  for (const st of new Set(pieces.map((p) => p.state))) {
    const e = run.entities.find((x) => x.id === st);
    const def = sim.defFor(st);
    if (!e || !def) continue;
    for (const [ci, v] of sim.countyShares(def, eff, e.shares, geo)) {
      let win = 0, top = -1, second = 0;
      v.s.forEach((x, j) => {
        if (x > top) { second = Math.max(second, top); top = x; win = j; } else if (x > second) second = x;
      });
      res.set(`${st}|${ci}`, [win, Math.round((top - second) * 1000) / 1000]);
    }
  }
  return pieces.flatMap((p) => res.get(`${p.state}|${p.ci}`) ?? [-1, -1]);
}
function borderView() {
  const { settings: s } = current();
  const bm = s.borders ? sim.borderMapFor(withTickets(s)) : null;
  if (!bm || !geo) return null;
  const topo = geo.topo as { objects: { counties: unknown } };
  const idx = new Map(geo.counties.map((c, i) => [c.fips, i]));
  const owner = (a: { id: string }) => bm.stateOf[idx.get(a.id) ?? -1] ?? "";
  const inset = (x: { id: string }) => x.id.startsWith("02") || x.id.startsWith("15");
  // where precincts split counties between states, the lines come from the precincts
  const idOf = new Map(ENTITIES.filter((e) => e.fips).map((e) => [e.fips!, e.id]));
  const sl = bm.pmoves.size ? splitStateLines(geo, bm, (ci) => idOf.get(geo!.counties[ci]?.state ?? ""), getUnits, getShapePolys) : null;
  const cut = (a: { id: string }) => !!sl?.split.has(idx.get(a.id) ?? -1);
  // land in no state drawn as water: lines with no state on one side are coast
  const sea = !!s.borders?.sea;
  const segs = (wet: boolean) =>
    (sl?.segs ?? []).filter((_, i) => {
      const [a, b] = sl!.sides[i];
      return !sea ? true : wet ? !a !== !b : !!a && !!b;
    }).map(([x1, y1, x2, y2]) => [x1, y1, x2, y2].map((v) => Math.round(v * 100) / 100));
  const lines = (f: (a: { id: string }, b: { id: string }) => boolean, wet = false) =>
    (mesh(topo, topo.objects.counties, (a: { id: string }, b: { id: string }) => f(a, b) && !cut(a) && !cut(b)) as { coordinates: number[][][] }).coordinates
      .map((l) => l.flatMap(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]))
      .concat(segs(wet));
  const between = (a: { id: string }, b: { id: string }) => a !== b && owner(a) !== owner(b) && (!sea || (!!owner(a) && !!owner(b)));
  const shore = (a: { id: string }, b: { id: string }) => (a === b ? !!owner(a) : !owner(a) !== !owner(b));
  // names for the new states (the map labels and tooltips come from the results)
  return {
    key: bm.key,
    owners: bm.stateOf,
    pieces: splitPieces(bm).map((p) => ({ ci: p.ci, state: p.state, polys: p.polys.map((poly) => poly.map(flat)) })),
    lines: lines(between),
    linesNoAK: lines((a, b) => between(a, b) && !inset(a) && !inset(b)),
    coast: sea ? lines(shore, true) : null,
    coastNoAK: sea ? lines((a, b) => shore(a, b) && !inset(a) && !inset(b), true) : null,
  };
}

// ── editors ─────────────────────────────────────────────────────────────────────
function partiesModel() {
  const s = S();
  const { run } = current();
  return {
    templates: TEMPLATES.map((x) => ({ id: x.id, label: tr(`tpl.${x.id}`) })),
    template: s.template ?? "us",
    advanced: !!s.advanced,
    colors: CUSTOM_COLORS,
    parties: s.parties.map((p) => {
      const shown = plainParty(p);
      const j = run.parties.findIndex((q) => q.id === p.id);
      return {
        id: p.id, name: shown.name, short: shown.short, color: p.color, colorDark: p.colorDark ?? null, pos: p.pos, custom: !!p.custom,
        onBallot: !s.removed.includes(p.id), major: s.majors.includes(p.id), swing: s.tweaks[p.id] ?? 0,
        seats: j >= 0 ? run.totals[j] : 0, vote: j >= 0 ? run.votes[j] : 0, pic: picture(p, "lead", ""),
      };
    }),
    axes: [
      { name: tr("axis.economy"), lo: tr("axis.left"), hi: tr("axis.right") },
      { name: tr("axis.foreign"), lo: tr("axis.global"), hi: tr("axis.national") },
      { name: tr("axis.culture"), lo: tr("axis.progressive"), hi: tr("axis.traditional") },
    ],
  };
}
function ticketsModel() {
  const s = S();
  const decade = decadeOf(s.decade).id;
  const places = entitiesFor(decade).filter((e) => e.kind !== "expanded" || s.expanded).map((e) => ({ id: e.id, name: placeName(e.id, e.name) })).sort((a, b) => a.name.localeCompare(b.name, lang().locale));
  const removed = new Set(s.removed);
  return {
    note: tr(s.advanced ? "tk.noteAdv" : "tk.note", { p: HOME_PRES, v: HOME_VP }),
    advanced: !!s.advanced, maxDiv: MAX_DIV, maxIdiv: MAX_IDIV, places,
    identity: Object.fromEntries(Object.entries(IDENTITY_OPTIONS).map(([k, list]) => [k, (list as readonly string[]).map((v) => ({ value: v, label: tr(`ex.cat.${v}`) }))])),
    issues: ISSUES.map((i) => ({ id: i, name: tr(`iss.${i}`), lo: tr(`iss.${i}.lo`), hi: tr(`iss.${i}.hi`) })),
    traits: TRAITS.map((k) => ({ id: k, name: tr(`tr.${k}`), desc: tr(`tr.${k}.d`) })),
    age: { name: tr("tr.age"), desc: tr("tr.age.d"), min: MIN_AGE, max: MAX_AGE },
    preset: s.year ? tr("tk.preset") : null,
    parties: s.parties.filter((p) => !removed.has(p.id)).map((p) => {
      const tk = s.tickets[p.id] ?? emptyTicket();
      const full = (c: Ticket["pres"]) => ({ ...c, traits: traitsOf(c), years: ageOf(c) });
      return { id: p.id, name: localParty(p).name, color: p.color, ticket: { ...tk, pres: full(tk.pres), vp: full(tk.vp) }, pic: picture(p, "pres", tk.pres.name), vpPic: picture(p, "vp", tk.vp.name) };
    }),
  };
}
function setTurnout(key: "baseTurnout" | "groupTurnout", id: string, v: unknown) {
  const n = turnoutMul(Number(v));
  update((st) => {
    const next = { ...(st[key] ?? {}) };
    if (n === 1) delete next[id];
    else next[id] = n;
    return { [key]: Object.keys(next).length ? next : undefined };
  }, `${key === "baseTurnout" ? "bt" : "gt"}:${id}`);
}
function issuesModel() {
  const s = S();
  const era = eraIssues(slateKey(decadeOf(s.decade).id, s.year));
  const removed = new Set(s.removed);
  const on = s.parties.filter((p) => !removed.has(p.id));
  return {
    advanced: !!s.advanced,
    issues: ISSUES.map((iss) => ({ id: iss, name: tr(`iss.${iss}`), lo: tr(`iss.${iss}.lo`), hi: tr(`iss.${iss}.hi`), weight: issueWeight(s, iss), era: era.salience[iss] ?? null })),
    parties: on.map((p) => ({
      id: p.id, name: localParty(p).name, color: p.color,
      stances: ISSUES.map((iss) => p.stances?.[iss] ?? defaultStance(p, iss as IssueId)),
      defaults: ISSUES.map((iss) => defaultStance({ ...p, stances: undefined }, iss as IssueId)),
      custom: !!p.stances && Object.keys(p.stances).length > 0,
    })),
    categories: CATEGORIES.filter(([, d]) => dimensionsOn(s).includes(d)).map(([c]) => ({ id: c, label: tr(`ex.cat.${c}`) })),
    base: on.map((p) => ({ id: p.id, name: localParty(p).name, value: s.baseTurnout?.[p.id] ?? 1 })),
    groups: dimensionsOn(s).map((dim) => ({
      id: dim,
      name: tr(`ex.dim.${dim}`),
      rows: CATEGORIES.filter(([, d]) => d === dim).map(([c]) => ({ id: c, name: tr(`ex.cat.${c}`), value: s.groupTurnout?.[c] ?? 1 })),
    })),
  };
}

// ── election night ─────────────────────────────────────────────────────────────
let night: { n: Night; key: unknown } | null = null;
function nightBuild(seed: number, miss: number) {
  const { run, settings } = current();
  night = { n: buildNight({ run, settings: withTickets(settings), entities: sim.nightEntities(settings), homeOf: (id) => sim.homeOf(id), seed, miss }), key: run };
  return { end: NIGHT_END, winAt: night.n.winAt, winner: night.n.winner, majority: night.n.majority };
}
function nightNow(tm: number) {
  if (!night) nightBuild(1, 0);
  const { base, settings } = current();
  const now = nightAt(night!.n, tm);
  const live = liveRun(night!.key as RunResult, now);
  const names = (c: { place: string; district: number | null }) => {
    const e = live.entities.find((x) => x.id === c.place);
    const nm = e?.name ?? c.place;
    return c.district === null ? nm : seatName(e, c.district) ?? tr("nb.district", { state: nm, n: c.district + 1 });
  };
  return {
    clock: liveClock(tm, false), t: tm, share: now.share, won: now.won, winner: now.won ? night!.n.winner : -1,
    results: resultsOf(live, base, settings), seats: seatResults(live),
    contests: now.contests.filter((x) => x.c.major).map((x) => ({ place: x.c.place, name: names(x.c), status: x.status, r: x.r, lead: x.lead, margin: x.margin, votes: Math.round(x.votes), close: x.c.close, callAt: x.c.callAt })),
  };
}

// ── infobox (an encyclopedia election infobox, and its wikitext) ───────────────
const INCUMBENT: Record<string, [string, string] | null> = { "1930": ["Herbert Hoover", "R"], "1940": ["Franklin D. Roosevelt", "D"], "1950": ["Harry S. Truman", "D"], "1960": ["Dwight D. Eisenhower", "R"], "1990": ["George H. W. Bush", "R"], "2000": ["George W. Bush", "R"], "2010": ["Barack Obama", "D"], "2020": ["Donald Trump", "R"], "2030": null };
const startYear = (s: Settings) => s.year ?? (decadeOf(s.decade).id === "2020" ? 2028 : decadeOf(s.decade).id === "2030" ? 2032 : decadeOf(s.decade).year);
function electionDay(year: number) {
  const d = new Date(Date.UTC(year, 10, 1));
  return new Date(Date.UTC(year, 10, 1 + ((8 - d.getUTCDay()) % 7) + 1));
}
const delta = (v: number, digits: number, f: (x: number) => string) => (Math.abs(v) < 0.5 * 10 ** -digits ? "—" : `${v > 0 ? "▲" : "▼"} ${f(Math.abs(v))}`);
function carriedLine(entities: RunResult["entities"], j: number): string {
  let states = 0;
  const extra: string[] = [];
  for (const e of entities) {
    const ds = e.districts;
    const split = !!ds && ds.length > 1 && ds.some((d) => d.winner !== ds[0].winner);
    let statewide = e.plurality;
    if (split) {
      statewide = leadIn(e).winner;
    }
    if (statewide === j && (e.seats[j] ?? 0) > 0) { if (e.id === "DC") extra.push("DC"); else states++; }
    if (!split || !ds) continue;
    ds.forEach((d, i) => { if (d.winner === j && d.winner !== statewide) extra.push(`${e.id}-${String(i + 1).padStart(2, "0")}`); });
  }
  const districts = extra.filter((x) => x.includes("-"));
  const named = extra.filter((x) => !x.includes("-"));
  return [states ? String(states) : "", ...named, ...(districts.length <= 8 ? districts : [])].filter(Boolean).join(" + ") || "0";
}
function infobox(titleIn: string | null) {
  const { run, settings: s } = current();
  const pres = s.chamber === "president";
  const before = localizeRun(previousHouse(sim.run(withTickets(openingOf(s))), s.chamber, s.year));
  const votes = run.parties.map((_, j) => run.entities.reduce((a, e) => a + (e.counted ? (e.counted[j] ?? 0) : ((e.shares[j] ?? 0) / 100) * (e.cast ?? 0)), 0));
  const total = votes.reduce((a, b) => a + b, 0) || 1;
  const order = run.parties.map((_, j) => j).filter((j) => !s.removed.includes(run.parties[j].id)).sort((a, b) => run.totals[b] - run.totals[a] || votes[b] - votes[a]);
  const shown = order.filter((j, i) => i < 2 || (i < 3 && (run.totals[j] > 0 || votes[j] / total >= 0.05)));
  const cols = shown.map((j) => {
    const party = localParty(run.parties[j]);
    const tk = s.tickets[run.parties[j].id];
    const bj = before.parties.findIndex((p) => p.id === run.parties[j].id);
    const homeId = tk?.pres.home ?? null;
    const ld = pres ? undefined : s.leaders?.[run.parties[j].id];
    const ldHome = ld?.pres.home ?? "";
    return {
      leader: shownName(ld?.pres.name.trim() ?? ""),
      leaderHome: ldHome ? placeName(ldHome, ENTITIES.find((e) => e.id === ldHome)?.name ?? ldHome) : "",
      j, party: party.name, short: party.short, color: party.color,
      pic: standard(run.parties[j]),
      nominee: shownName(tk?.pres.name.trim() ?? "") || tr("tk.unnamed", { party: party.name }),
      mate: shownName(tk?.vp.name.trim() ?? ""),
      home: homeId ? placeName(homeId, ENTITIES.find((e) => e.id === homeId)?.name ?? homeId) : "",
      seats: run.totals[j], seatsBefore: bj >= 0 ? before.totals[bj] : null, carried: carriedLine(run.entities, j),
      votes: votes[j], share: votes[j] / total, swing: bj >= 0 ? (run.votes[j] - before.votes[bj]) / 100 : null,
    };
  });
  const flag = countryFlag(s);
  // the "before" figures come from the American starting map: another country's has none
  const foreign = flag !== "us";
  const title = titleIn || (pres || !foreign
    ? tr(pres ? "ib.titlePres" : s.chamber === "senate" ? "ib.titleSenate" : "ib.titleHouse", { year: String(startYear(s)) })
    : tr("ib.titleGeneral", { year: String(startYear(s)), country: tr(`ib.country.${flag}`) }));
  const year = Number(/\b(\d{4})\b/.exec(title)?.[1] ?? startYear(s));
  const step = pres ? 4 : 2;
  const winnerJ = run.totals.findIndex((v) => v >= run.majority);
  const beforeJ = before.totals.findIndex((v) => v >= before.majority);
  const winner = winnerJ >= 0 ? cols.find((c) => c.j === winnerJ) : undefined;
  const inc = s.year ? (INCUMBENT_BY_YEAR[s.year] ?? null) : INCUMBENT[decadeOf(s.decade).id];
  const incParty = inc ? run.parties.find((p) => p.id === inc[1]) : undefined;
  const beforeName = foreign ? "—" : pres ? (inc ? inc[0] : "—") : beforeJ >= 0 ? localParty(before.parties[beforeJ]).name : tr("ib.none");
  const beforeParty = foreign ? "" : pres ? (incParty ? localParty(incParty).name : "") : beforeJ >= 0 ? localParty(before.parties[beforeJ]).name : "";
  type Col = (typeof cols)[number];
  const leaders = !pres && cols.some((c) => c.leader);
  const rows: { label: string; cells: string[]; bold?: boolean; link?: boolean }[] = (pres
    ? [
        { label: tr("ib.nominee"), cell: (c: Col) => c.nominee, bold: true, link: true },
        { label: tr("ib.party"), cell: (c: Col) => c.party, link: true },
        { label: tr("ib.home"), cell: (c: Col) => c.home, link: true },
        { label: tr("ib.mate"), cell: (c: Col) => c.mate, bold: true, link: true },
        { label: tr("ib.ev"), cell: (c: Col) => fmt(c.seats), bold: true },
        { label: tr("ib.states"), cell: (c: Col) => c.carried },
        { label: tr("ib.popular"), cell: (c: Col) => fmt(Math.round(c.votes)), bold: true },
        { label: tr("ib.pct"), cell: (c: Col) => pct(c.share * 100, 1), bold: true },
        { label: tr("ib.swing"), cell: (c: Col) => (c.swing === null ? "" : delta(c.swing * 100, 1, (x) => num(x, 1))) },
      ]
    : [
        ...(leaders ? [{ label: tr("ib.leader"), cell: (c: Col) => c.leader, bold: true, link: true }] : []),
        ...(leaders && cols.some((c) => c.leaderHome) ? [{ label: tr("ib.leaderSeat"), cell: (c: Col) => c.leaderHome, link: true }] : []),
        { label: tr("ib.party"), cell: (c: Col) => c.party, link: true },
        { label: tr("ib.seatsBefore"), cell: (c: Col) => (c.seatsBefore === null ? "" : fmt(c.seatsBefore)) },
        { label: tr("ib.seatsWon"), cell: (c: Col) => fmt(c.seats) },
        { label: tr("ib.change"), cell: (c: Col) => (c.seatsBefore === null ? "" : delta(c.seats - c.seatsBefore, 0, (x) => fmt(x))) },
        { label: tr("ib.popular"), cell: (c: Col) => fmt(Math.round(c.votes)) },
        { label: tr("ib.pct"), cell: (c: Col) => pct(c.share * 100, 1) },
        { label: tr("ib.swing"), cell: (c: Col) => (c.swing === null ? "" : delta(c.swing * 100, 1, (x) => num(x, 1))) },
      ]
  ).map((r) => ({ label: r.label, cells: cols.map(r.cell), bold: "bold" in r ? r.bold : undefined, link: "link" in r ? r.link : undefined }));
  const L = ["{{Infobox election", `| election_name = ${title}`, `| country = ${foreign ? tr(`ib.country.${flag}`) : "United States"}`, `| type = ${pres ? "presidential" : "legislative"}`, "| ongoing = no"];
  L.push(`| previous_election = ${year - step}`, `| next_election = ${year + step}`, `| election_date = ${new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(electionDay(year))}`);
  if (pres) L.push(`| votes_for_election = ${run.totalSeats} members of the Electoral College`, `| needed_votes = ${run.majority} electoral`);
  else L.push(`| seats_for_election = All ${run.totalSeats} seats`, `| majority_seats = ${run.majority}`);
  cols.forEach((c, i) => {
    const n = i + 1;
    const en = (x: number) => Math.round(x).toLocaleString("en-US");
    if (pres) L.push(`| nominee${n} = ${c.nominee}`, `| party${n} = ${c.party}`, `| home_state${n} = ${c.home}`, `| running_mate${n} = ${c.mate}`, `| electoral_vote${n} = ${c.seats}`, `| states_carried${n} = ${c.carried}`);
    else if (c.leader) L.push(`| leader${n} = ${c.leader}`, ...(c.leaderHome ? [`| leaders_seat${n} = ${c.leaderHome}`] : []));
    if (!pres) L.push(`| party${n} = ${c.party}`, `| last_election${n} = ${c.seatsBefore ?? ""}`, `| seats${n} = ${c.seats}`, `| seat_change${n} = ${c.seatsBefore === null ? "" : (c.seats - c.seatsBefore >= 0 ? "{{increase}} " : "{{decrease}} ") + Math.abs(c.seats - c.seatsBefore)}`);
    L.push(`| popular_vote${n} = ${en(c.votes)}`, `| percentage${n} = ${(c.share * 100).toFixed(1)}%`);
    if (c.swing !== null) L.push(`| swing${n} = ${c.swing >= 0 ? "{{increase}}" : "{{decrease}}"} ${Math.abs(c.swing * 100).toFixed(1)} [[percentage point|pp]]`);
  });
  L.push(`| map_caption = ${tr("ib.mapCap")}`, `| title = ${pres ? "President" : "Majority"}`, `| before_election = ${beforeName}`, `| before_party = ${beforeParty}`);
  L.push(`| after_election = ${winner ? (pres ? winner.nominee : winner.leader || winner.party) : ""}`, `| after_party = ${winner?.party ?? ""}`, "}}");
  const pop = run.entities.reduce((a, e) => a + (sim.defFor(e.id)?.pop ?? 0), 0);
  return {
    title, pres, prev: String(year - step), next: String(year + step),
    date: new Intl.DateTimeFormat(lang().locale, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(electionDay(year)),
    seatsLine: pres ? tr("ib.ecLine", { n: fmt(run.totalSeats) }) : tr("ib.seatsLine", { n: fmt(run.totalSeats) }),
    neededLine: pres ? tr("ib.needEv", { m: fmt(run.majority) }) : tr("ib.needSeats", { m: fmt(run.majority) }),
    turnout: pop ? pct(Math.min(100, (total / (pop * ELIGIBLE)) * 100), 1) : "",
    cols: cols.map((c) => ({ pic: c.pic, party: c.party, color: c.color, legend: pres ? (c.nominee.trim().split(/\s+/).pop() ?? c.short) : c.short })),
    rows, winner: winner ? (pres ? winner.nominee : winner.leader || winner.party) : "", winnerParty: winner?.party ?? "",
    beforeName, beforeParty, wikitext: L.join("\n"),
  };
}

// ── share codes and scenario files ─────────────────────────────────────────────
function loadCode(code: string): boolean {
  const h = code.trim().replace(/^.*#/, "").split("~")[0].replace(/-p-[a-z2-7]{8,32}$/, "");
  try {
    if (h.startsWith("c-")) return loadScenario(JSON.parse(new TextDecoder().decode(fromB32(h.slice(2)))));
  } catch {
    return false;
  }
  return false;
}

// ── the API ────────────────────────────────────────────────────────────────────
const BD = bordersEditor(sim, () => geo, () => void current());
/** the native fronts' settings (the Mac app keeps its own) */
function nativePrefs(): Partial<Prefs> {
  try { return JSON.parse(localStorage.getItem("ea-native-prefs") ?? "{}"); } catch { return {}; }
}
let chosen: Prefs = { lang: "en", layout: "theme" };
const SCREEN = makeScreen({
  tr, run: () => shown ?? current().run, base: () => (shown ? current().run : current().base), settings: () => current().settings,
  placeLand, allLand: landIds, seatName, states: () => ENTITIES.filter((e) => e.kind === "state").map((e) => e.id),
  // the tally's mark: the nominee's face for president, the party's symbol otherwise
  pic: (p) => (current().settings.chamber === "president" ? standard(p) : picture(p, "lead", "")),
});
function applyPrefs(p: Prefs) {
  applyScript({ pinyin: !!p.pinyin, zhNumerals: !!p.zhNumerals, inscription: !!p.inscription, roman: !!p.roman });
  setLang(p.lang as Lang);
  last = null;
}
const PAGES = makePages({
  sim,
  prefs: () => chosen,
  setPrefs: (p) => {
    chosen = { ...chosen, ...p };
    localStorage.setItem("ea-native-prefs", JSON.stringify(chosen));
    applyPrefs(chosen);
  },
  langs: LANGS,
  tr, S, run: () => current().run, parties: partiesModel, tickets: ticketsModel, issues: issuesModel, ballot, infobox,
  act: (a) => (a.type === "addParty" ? { id: addParty() } : act(a)),
  night: { build: nightBuild, at: nightNow },
  pic: (id) => { const p = current().run.parties.find((q) => q.id === id); return p ? standard(p) : undefined; },
  nightRun: (tm) => liveRun(night!.key as RunResult, nightAt(night!.n, tm)),
  show: (run, head) => {
    shown = run;
    shownHead = head;
  },
  borders: BD,
});
/** A region the US county map can't draw: each place's own border, in its result's colour (longitude and latitude). */
function worldMap() {
  const s = S();
  const r = regionOf(s);
  if (r === "usa" || r === "na" || r === "legacy") return null;
  const res = results();
  const by = new Map(res.entities.map((e) => [e.id, e]));
  const out: { place: string; rings: number[][]; winner: number; margin: number }[] = [];
  for (const [id, holder] of mapPlaces()) {
    const rings = placeLand(id);
    const e = by.get(holder) ?? by.get(id);
    if (!rings) continue;
    const w = e ? e.plurality : -1;
    const second = e ? Math.max(0, ...e.shares.filter((_, j) => j !== w)) : 0;
    out.push({ place: holder, rings, winner: w, margin: w >= 0 ? (e!.shares[w] - second) / 100 : 0 });
  }
  return out;
}
const MAP = {
  results,
  state: () => S(),
  seatResults: () => seatResults(),
  seatLand,
  worldMap,
  geometry,
  countyColors,
  mapPlaces,
};
const WORLD = { ...MAP, mapPlaces, placeLand, allLand: landIds, refPlaces: worldPlaces, refRoads: worldRoads };
const EA = {
  ...BD,
  mapWorld: (have: string) => J(mapWorld(WORLD, have)),
  mapWorldRefs: () => J(mapWorldRefs(WORLD, featureName)),
  mapShapes: (have: string) => J(mapShapes(MAP, have)),
  init(langId: string, scriptJson?: string) {
    if (typeof scriptJson === "string" && scriptJson.startsWith("{")) {
      try { applyScript(JSON.parse(scriptJson)); } catch { /* keep the defaults */ }
    }
    if (langId === "py") applyScript({ pinyin: true });
    setLang((langId === "py" ? "zh" : LANGS.some((l) => l.id === langId) ? langId : "en") as Lang);
    loadInitial();
    return J({ geo: loadGeo() });
  },
  /** init for the fronts with a settings page: the system's language until one is chosen there */
  initNative(systemLang: string) {
    const kept = nativePrefs();
    const lang = kept.lang ?? (LANGS.some((l) => l.id === systemLang) ? systemLang : "en");
    chosen = { layout: "theme", ...kept, lang };
    applyPrefs(chosen);
    loadInitial();
    return J({ geo: loadGeo() });
  },
  /** the intro film's timing and words, for the native apps' players (each keeps its own "seen" mark) */
  intro: () => J({ version: INTRO_VERSION, seam: INTRO_STILL, lines: INTRO_LINES.map(([from, to, key]) => ({ from, to, text: tr(key) })), skip: tr("intro.skip"), watch: tr("intro.watch"), sound: tr("disp.sound"), play: tr("nb.play"), title: tr("app.title"), rtl: !!lang().rtl }),
  /** the offer a GitHub release (as its API tells it) makes to a native app, with the prompt's words, or null */
  update(release: string, platform: "linux-native" | "win-native") {
    let o: ReturnType<typeof offerFrom> = null;
    try {
      o = offerFrom(JSON.parse(release), { version: RELEASE_VERSION, platform });
    } catch {
      /* not a release */
    }
    if (!o) return "null";
    return J({ ...o, app: tr("app.title"), title: tr("up.title"), body: tr("up.body", { new: o.version, cur: o.current }), go: tr("up.update"), later: tr("up.later"), downloading: tr("up.downloading", { pct: "{pct}" }), installing: tr("up.installing"), failed: tr("up.failed"), open: tr("up.page"), rtl: !!lang().rtl });
  },
  prefs: () => J({ ...chosen, rtl: !!lang().rtl }),
  langs: () => J(LANGS.map((l) => ({ id: l.id, name: l.name, rtl: !!l.rtl }))),
  setLang(id: string) {
    setLang(id as Lang);
    last = null;
  },
  setScript(json: string) {
    applyScript(JSON.parse(json));
    last = null;
  },
  lang: () => lang().id,
  t: (key: string, vars?: string) => tr(key, vars ? JSON.parse(vars) : undefined),
  strings: (keys: string) => J(Object.fromEntries((JSON.parse(keys) as string[]).map((k) => [k, tr(k)]))),
  state() {
    const st = getState();
    return J({ settings: { ...st.settings, region: regionOf(st.settings) }, canUndo: st.past.length > 0, selected: st.selected });
  },
  mapPlaces: () => J(mapPlaces()),
  holderShapes,
  menu: () => J(PAGES.menu()),
  page: (id: string) => J(PAGES.page(id)),
  pageAct: (json: string) => J(PAGES.act(JSON.parse(json))),
  bordersMap: (have: string) => J(PAGES.bordersMap(have)),
  pointer: (json: string) => {
    const p = JSON.parse(json) as { phase: string; ci: number; k: number; unit: number; x: number; y: number };
    return PAGES.pointer(p.phase, p.ci, p.k, p.unit, p.x, p.y);
  },
  worldMap: () => J(worldMap()),
  seatResults: () => J(seatResults()),
  seatLand: (id: string) => J(seatLand(id)),
  act(json: string) {
    const a = JSON.parse(json) as Act;
    if (a.type === "addParty") return J({ id: addParty() });
    act(a);
    return J({ ok: true });
  },
  ballot: () => J(ballot()),
  /** the web look's lower sections, its start screen's maps, and its coalition builder */
  screen: () => J(SCREEN.results()),
  coalition: (json: string) => {
    const a = JSON.parse(json) as { toggle?: string; pick?: string[] };
    if (a.toggle) SCREEN.toggle(a.toggle);
    else SCREEN.pick(a.pick ?? []);
  },
  // Weekly Elections' card, which every front shows before the maps
  weeklyCard: () => J(weeklyCard()),
  startChoices: () => J(SCREEN.choices()),
  startGallery: () => J(SCREEN.gallery()),
  startPicture: (choice: string, w: number, h: number) => J(SCREEN.picture(choice, w, h)),
  results: () => J(results()),
  place: (id: string) => J(place(id)),
  geometry: () => J(geometry()),
  countyColors: () => J(countyColors()),
  districts: () => J(districtGeometry()),
  placeDistricts: (id: string) => J(placeDistrictGeometry(id)),
  overlay: (expanded: boolean) => J(mapOverlay(!!expanded)),
  precinctShapes: (id: string) => J(precinctShapes(id)),
  precinctColors: (id: string) => J(precinctColors(id)),
  borderKey: () => borderKey(),
  borderView: () => J(borderView()),
  pieceColors: () => J(pieceColors()),
  parties: () => J(partiesModel()),
  tickets: () => J(ticketsModel()),
  issues: () => J(issuesModel()),
  nightBuild: (seed: number, miss: number) => J(nightBuild(seed, miss)),
  nightAt: (tm: number) => J(nightNow(tm)),
  infobox: (title: string) => J(infobox(title || null)),
  shareCode: () => shareCode(),
  elabsHead: () => elabsHead(),
  openElabs: (body64: string, only?: string) => openElabs(body64, only),
  loadCode: (code: string) => loadCode(code),
  scenario: () => J(packedSettings()),
  loadScenario: (json: string) => loadScenario(JSON.parse(json)),
  fmt: (n: number) => fmt(n),
  pct: (n: number, d: number) => pct(n, d),
  signed: (n: number, d: number) => signed(n, d),
  num: (n: number, d: number) => num(n, d),
  ucfirst: (s: string) => ucfirst(s),
};
(globalThis as Record<string, unknown>).EA = EA;
