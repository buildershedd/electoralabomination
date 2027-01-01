// Weekly Elections in the native apps: the same server as the website's, drawn as a page of controls. The
// engine can't use the network itself, so it asks the app to (__native.fetch) and looks for the answer while
// the page ticks.
import type { Item, Page } from "./pages.ts";
import { toNight } from "../../src/engine/weeklyCount.ts";
import { nightAt, type Contest } from "../../src/engine/night.ts";
import { DISTRICTS, initials, STATE_IDS } from "../../src/engine/weekly.ts";
import { WEEKLY_PARTIES } from "../../src/data/weeklyParties.ts";
import { ENTITIES } from "../../src/data/base.ts";
import { buildScript } from "../../src/ui/nightScript.ts";
import { fmt, lang, localParty, num, pct, placeName, setDelegateWords, t, type Key } from "../../src/i18n/core.ts";
import { liveClock } from "../../src/ui/live/live.ts";
import { phaseName } from "../../src/ui/weekly/phase.ts";
import type { PublicCandidate, PublicCount, PublicState, RaceCount, Where } from "../../src/lib/weekly.server.ts";

declare const __native: { fetch?(url: string, body: string): string; fetched?(id: string): string | null };

const SITE = "https://elabs-webapp.vercel.app/api/weekly/";
/** how long what was read counts as fresh */
const FRESH = 20_000;

type Me = Where & { voted: boolean; registered: boolean };
type Kind = "state" | "me" | "count" | "vote" | "register" | "report" | "faces";

let state: PublicState | null = null;
let me: Me | null = null;
let count: PublicCount | null = null;
let failed = false;
let read = 0;
let message: Key | null = null;
/** the count with this device's own vote in it: the server's answer is a cached one for some seconds yet */
let mine = { until: 0, submitted: 0 };
const pending = new Map<Kind, string>();
const ballot = { choice: "", state: "", district: "" };
const form = { name: "", pronoun: "their", party: "D", home: "", bio: "", policies: "", pic: "" };
/** candidates' pictures by id, as data: addresses ("" where there is none to be had) */
const faces = new Map<string, string>();
let asked: string[] = [];
/** campaigns already told of on this page */
const told = new Set<string>();
let news: PublicCandidate[] = [];

function device(): string {
  let id = localStorage.getItem("ea-weekly-device") ?? "";
  if (!id) {
    id = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
    localStorage.setItem("ea-weekly-device", id);
  }
  return id;
}
function ask(kind: Kind, path: string, body?: unknown): void {
  if (pending.has(kind)) return;
  const id = __native.fetch?.(SITE + path, body === undefined ? "" : JSON.stringify(body)) ?? "";
  if (id) pending.set(kind, id);
  else failed = true;
}
function reload(): void {
  read = Date.now();
  ask("state", "state");
  ask("me", `me?device=${device()}`);
  ask("count", "count");
}
function askFaces(week: string, ids: string[]): void {
  asked = ids;
  ask("faces", `faces?week=${week}&ids=${ids.join(",")}`);
}
/** the pictures not read yet, a page's worth at a time */
function wantFaces(): void {
  if (pending.has("faces")) return;
  for (const [week, list] of [[state?.week, state?.candidates ?? []], [count?.week, count?.races.flatMap((r) => r.candidates) ?? []]] as const) {
    const ids = list.filter((c) => c.pic && !faces.has(c.id)).map((c) => c.id).slice(0, 30);
    if (!week || !ids.length) continue;
    return askFaces(week, ids);
  }
}
/** take in whatever has arrived */
function collect(): void {
  for (const [kind, id] of [...pending]) {
    const text = __native.fetched?.(id);
    if (text === null || text === undefined) continue;
    pending.delete(kind);
    let r: any = null;
    try {
      r = JSON.parse(text);
    } catch {
      /* no answer */
    }
    if (kind === "faces") {
      // (one that didn't come isn't asked for again this visit)
      for (const id of asked) faces.set(id, typeof r?.faces?.[id] === "string" ? r.faces[id] : "");
    } else if (kind === "state" || kind === "me" || kind === "count") {
      if (!r || r.error) {
        failed = true;
        continue;
      }
      failed = false;
      if (kind === "state") state = r as PublicState;
      else if (kind === "me") me = r as Me;
      else count = r.count as PublicCount | null;
    } else if (kind === "vote" || kind === "register") {
      const why: Record<string, Key> = { closed: "wk.errClosed", voted: "wk.voted", address: "wk.errAddress", bad: "wk.errOther", state: "wk.pickState", district: "wk.pickDistrict", name: "wk.errName", taken: "wk.registered" };
      message = r?.ok ? null : (why[r?.error] ?? "wk.errOther");
      if (kind === "vote" && r?.ok && state?.submitted != null) mine = { until: state.until, submitted: state.submitted + 1 };
      reload();
    } else message = r?.ok ? "wk.reported" : "wk.offline";
  }
}

const listText = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : t("nd.list", { a: xs.slice(0, -1).join(", "), b: xs[xs.length - 1] }));
const NAMES = new Map(ENTITIES.map((e) => [e.id, e.name]));
const place = (id: string) => (id === "abroad" ? t("wk.abroad") : placeName(id, NAMES.get(id) ?? id));
const when = (at: number) => new Intl.DateTimeFormat(lang().locale, { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(at));
/** a candidate's picture, or their initials where there's none */
const face = (c: PublicCandidate) => ({ src: faces.get(c.id) ?? "", face: true, color: c.color, text: initials(c.name, c.partyShort), party: c.id, role: "pres" });
const states = () => STATE_IDS.map((id) => ({ value: id, label: place(id) })).sort((a, b) => a.label.localeCompare(b.label, lang().locale));
const about = (c: PublicCandidate) => [c.partyName, place(c.home), c.mate ? t("wk.with", { name: c.mate.name }) : ""].filter(Boolean);

/** one race as it is counted: the tally, the states and what the anchors are saying */
function counted(c: PublicCount, race: RaceCount, items: Item[]): void {
  const parties = race.candidates.map((x) => ({ id: x.id, name: x.name, short: x.name.split(" ").pop() ?? x.name, plural: x.name, color: x.color, pos: [0, 0, 0] as [number, number, number], imp: [2, 2, 2] as [number, number, number] }));
  const night = toNight(race.frame, parties, Date.parse(c.week) / 86_400_000);
  const now = nightAt(night, race.frame.t);
  const votes = now.popular.reduce((a, b) => a + b, 0);
  setDelegateWords(c.primary);
  try {
    if (race.party) items.push({ kind: "head", text: race.partyName });
    if (race.frame.winner >= 0) items.push({ kind: "note", strong: true, text: t("nb.presWin", { who: parties[race.frame.winner].name }) });
    items.push({ kind: "note", text: `${t("live.updated", { time: liveClock(race.frame.t, false) })} · ${t("live.toWin", { n: fmt(night.majority) })}` });
    for (const j of parties.map((_, j) => j).sort((a, b) => now.ev[b] - now.ev[a] || now.popular[b] - now.popular[a]))
      items.push({ kind: "row", label: parties[j].name, color: parties[j].color, pic: face(race.candidates[j]), values: [t("n.ev", { n: now.ev[j] }), pct(votes ? (now.popular[j] / votes) * 100 : 0, 1)] });
    // the broadcast, as the anchors have it
    const name = (j: number) => parties[j]?.name ?? "";
    const where = (x: Contest) => (x.district === null ? place(x.place) : t("sp.districtOf", { n: x.district + 1, m: DISTRICTS[x.place] ?? 1 }) + ` · ${place(x.place)}`);
    const script = buildScript(night, { place: where, who: name, anchor: "", clock: (m) => liveClock(m, false), pct: (f) => pct(f * 100, 0), pts: (f) => num(f * 100, 1), list: listText, prior: () => -1, look: "studio", hosts: undefined as never });
    const said = [...script.desks.flatMap((d) => d.lines), ...script.moments.filter((m) => m.line).map((m) => ({ at: m.start, line: m.line! }))]
      .filter((l) => l.at <= race.frame.t - 2)
      .sort((a, b) => b.at - a.at)
      .slice(0, 4);
    if (said.length) items.push({ kind: "head", text: t("nb.show") });
    for (const l of said) items.push({ kind: "note", text: `${liveClock(l.at, false)}  ${t(l.line.key, l.line.vars)}` });
    const seen = now.contests.filter((x) => x.c.major && x.status !== "open").sort((a, b) => (b.c.callAt ?? 1e9) - (a.c.callAt ?? 1e9));
    for (const x of seen)
      items.push({ kind: "row", label: place(x.c.place), color: x.status === "called" ? parties[x.c.winner]?.color : undefined, values: [x.status === "called" ? name(x.c.winner) : x.lead >= 0 ? name(x.lead) : "", x.status === "called" ? "" : x.c.turnout ? pct(x.r * 100, 0) : "—"].filter(Boolean) });
  } finally {
    setDelegateWords(false);
  }
}

/** a start screen's card has room for this many faces */
const MOST = 6;
/** whom the card shows, drawn once for a field of candidates and kept while it stands */
let shown = { field: "", ids: [] as string[] };
let cardRead = 0;

export interface WeeklyCard {
  title: string;
  /** what is on now ("" until the server has said, and offline) */
  phase: string;
  /** who is standing: as pictures, and by name for the terminal */
  faces: ReturnType<typeof face>[];
  names: string[];
  /** ask again in this many milliseconds */
  tick: number;
}
/** Weekly Elections on an app's first screen: its name, the phase it is in and the candidates. */
export function weeklyCard(): WeeklyCard {
  collect();
  if (!pending.size && Date.now() - cardRead > FRESH) {
    cardRead = Date.now();
    ask("state", "state"); // only this: nothing of the device's is sent until the page is opened
  }
  const all = state?.candidates ?? [];
  const field = all.map((c) => c.id).join();
  if (field !== shown.field) {
    // (every nominee; of a primary's crowd, some, drawn afresh so that none is always left out)
    const some = all.length > MOST ? all.map((c) => [Math.random(), c.id] as const).sort((a, b) => a[0] - b[0]).slice(0, MOST).map((x) => x[1]) : all.map((c) => c.id);
    shown = { field, ids: some };
  }
  const who = shown.ids.flatMap((id) => all.filter((c) => c.id === id));
  const unread = who.filter((c) => c.pic && !faces.has(c.id)).map((c) => c.id);
  if (state && unread.length && !pending.has("faces")) askFaces(state.week, unread);
  return {
    title: t("wk.title"),
    phase: state ? phaseName(state) : "",
    faces: who.map(face),
    names: who.map((c) => c.name),
    tick: pending.size ? 500 : 60_000,
  };
}

export function weeklyPage(): Page {
  collect();
  if (!pending.size && Date.now() - read > FRESH) reload();
  wantFaces();
  const items: Item[] = [];
  const page = (tick?: number): Page => ({ id: "weekly", title: t("wk.title"), items, tick });
  if (!state) {
    items.push({ kind: "note", text: t(failed && !pending.size ? "wk.offline" : "wk.loading") });
    if (!pending.size) items.push({ kind: "button", label: t("wk.retry"), action: "ui.wk", args: { do: "reload" } });
    return page(pending.size ? 500 : undefined);
  }
  const phase = state.phase;
  const line = phase === "soon" ? t("wk.soon", { when: when(state.until) }) : phase === "general" ? t("wk.closes", { when: when(state.until) })
    : phase === "announce" ? t("wk.announce", { when: when(state.until) }) : phase === "primaries" ? t("wk.primaries", { when: when(state.until) })
    : t(phase === "primaryNight" ? "wk.primaryNight" : "wk.night");
  items.push({ kind: "note", strong: true, text: line });
  // (a server from before the count was added sends none)
  if (state.submitted != null) items.push({ kind: "note", text: t("wk.submitted", { n: mine.until === state.until ? Math.max(state.submitted, mine.submitted) : state.submitted }) });
  if (message) items.push({ kind: "note", strong: true, text: t(message) });
  if (phase === "announce" || phase === "primaries") {
    for (const c of state.candidates) if (!told.has(c.id)) (told.add(c.id), news.push(c));
    news = news.slice(-3);
    for (const c of news) items.push({ kind: "row", label: t(`wk.banner_${c.pronoun === "his" || c.pronoun === "her" ? c.pronoun : "their"}` as Key, { name: c.name }), color: c.color, values: [] });
  }
  if (count) for (const race of count.races) counted(count, race, items);

  if (phase === "announce" && me) {
    items.push({ kind: "head", text: t("wk.register") });
    if (me.registered) items.push({ kind: "note", text: t("wk.registered") });
    else {
      const field = (f: keyof typeof form, label: Key): Item => ({ kind: "text", label: t(label), value: form[f], action: "ui.wk", args: { do: "form", field: f } });
      items.push(
        field("name", "wk.name"),
        { kind: "menu", label: t("wk.pronoun"), value: form.pronoun, options: (["his", "her", "their"] as const).map((v) => ({ value: v, label: t(`wk.${v}`) })), action: "ui.wk", args: { do: "form", field: "pronoun" } },
        { kind: "menu", label: t("wk.party"), value: form.party, options: [...WEEKLY_PARTIES.values()].map((p) => ({ value: p.id, label: localParty(p).name })), action: "ui.wk", args: { do: "form", field: "party" } },
        { kind: "menu", label: t("wk.home"), value: form.home, options: [{ value: "", label: "—" }, ...states()], action: "ui.wk", args: { do: "form", field: "home" } },
        field("bio", "wk.bio"),
        field("policies", "wk.policies"),
        { kind: "image", label: t("wk.picture"), action: "ui.wk", args: { do: "form", field: "pic" } },
        ...(form.pic ? [{ kind: "picture", label: form.name, pic: { src: form.pic, face: true, color: "#888888", text: "", party: "", role: "pres" } } as Item] : []),
        { kind: "button", label: t("wk.submit"), action: "ui.wk", args: { do: "register" }, disabled: pending.has("register") },
      );
    }
  }

  const voting = phase === "general" || phase === "primaries";
  if (state.candidates.length && phase !== "generalNight") {
    items.push({ kind: "head", text: t(voting && phase === "general" ? "wk.tickets" : "wk.candidates") });
    for (const c of state.candidates) {
      items.push({ kind: "row", label: c.name, color: c.color, pic: face(c), values: about(c) });
      for (const text of [c.bio, c.policies]) if (text) items.push({ kind: "note", text });
      items.push({ kind: "button", label: `${t("wk.report")}: ${c.name}`, action: "ui.wk", args: { do: "report", id: c.id } });
    }
  }
  if (voting && me?.voted) items.push({ kind: "note", strong: true, text: t(phase === "primaries" ? "wk.votedPrimary" : "wk.voted") });
  if (voting && me && !me.voted && state.candidates.length) {
    const primary = phase === "primaries";
    const away = primary && me.abroad;
    const mine = me.state ?? (away ? "abroad" : ballot.state);
    const seats = primary ? 0 : (DISTRICTS[mine] ?? 0);
    items.push({ kind: "menu", label: t("wk.vote"), value: ballot.choice, options: [{ value: "", label: "—" }, ...state.candidates.map((c) => ({ value: c.id, label: `${c.name} (${c.partyName})` }))], action: "ui.wk", args: { do: "ballot", field: "choice" } });
    if (me.state || away) items.push({ kind: "note", text: t("wk.from", { place: place(away ? "abroad" : me.state!) }) });
    else items.push({ kind: "menu", label: t("wk.pickState"), value: ballot.state, options: [{ value: "", label: "—" }, ...states()], action: "ui.wk", args: { do: "ballot", field: "state" } });
    if (seats) items.push({ kind: "menu", label: t("wk.pickDistrict"), value: ballot.district, options: [{ value: "", label: "—" }, ...Array.from({ length: seats }, (_, i) => ({ value: String(i + 1), label: t("sp.districtOf", { n: i + 1, m: seats }) }))], action: "ui.wk", args: { do: "ballot", field: "district" } });
    items.push({ kind: "note", text: t("wk.once") }, { kind: "button", label: t("wk.vote"), action: "ui.wk", args: { do: "vote" }, disabled: !ballot.choice || !mine || (seats > 0 && !ballot.district) || pending.has("vote") });
  }

  if ((phase === "general" || phase === "primaries") && state.candidates.length) {
    items.push({ kind: "head", text: t("wk.polls") });
    if (!state.polls.length) items.push({ kind: "note", text: t("wk.noPolls") });
    const by = new Map(state.candidates.map((c) => [c.id, c]));
    for (const p of state.polls.slice(0, 3)) {
      items.push({ kind: "note", strong: true, text: `${p.pollster} · ${when(p.at)} · ${t("wk.moe", { n: p.sample, m: p.moe })}` });
      for (const [id, share] of Object.entries(p.shares).sort((a, b) => b[1] - a[1])) if (by.has(id)) items.push({ kind: "row", label: by.get(id)!.name, color: by.get(id)!.color, values: [pct(share, 0)] });
    }
  }
  items.push({ kind: "button", label: t("wk.retry"), action: "ui.wk", args: { do: "reload" } });
  // asked again while an answer is on its way, and while a count is running
  return page(pending.size ? 500 : count && !count.done ? 20_000 : undefined);
}

export function weeklyAct(a: { value?: unknown; [k: string]: unknown }): void {
  const value = String(a.value ?? "");
  if (a.do === "form") (form as Record<string, string>)[String(a.field)] = value;
  else if (a.do === "ballot") (ballot as Record<string, string>)[String(a.field)] = value;
  else if (a.do === "reload") {
    message = null;
    reload();
  } else if (a.do === "report") ask("report", "report", { device: device(), id: a.id });
  else if (a.do === "register") ask("register", "register", { device: device(), ...form });
  else if (a.do === "vote" && state && me) {
    const away = state.phase === "primaries" && me.abroad;
    ask("vote", "vote", { device: device(), choice: ballot.choice, state: away ? null : (me.state ?? ballot.state), district: ballot.district ? Number(ballot.district) : null });
  }
}
