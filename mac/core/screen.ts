// What the web app's Adwaita and Breeze looks show beyond the ballot and the headline, as plain data a
// native window lays out the same way: the seat bar, closest races, tally, hemicycle, government,
// coalition builder, canvass, the model's notes, and the start screen with its maps.
import type { RunResult, Settings } from "../../src/engine/types.ts";
import { minimalWinning } from "../../src/engine/government.ts";
import { governmentOf, governmentLine, shorts } from "../../src/state/government.ts";
import { leadIn, ranked } from "../../src/engine/ballots.ts";
import { ideologicalOrder, nationalBallots, plural } from "../../src/ui/util.ts";
import { GENERAL_ELECTIONS, PRES_TEMPLATES } from "../../src/data/eras.ts";
import { FOREIGN_ELECTIONS } from "../../src/data/foreignElections.ts";
import { TEMPLATES } from "../../src/data/templates.ts";
import { fmt, num, pct, ucfirst, type Key, type Vars } from "../../src/i18n/core.ts";
import { REGIONS, hasUS, isoOf, regionPlaces, type Region } from "../../src/data/regions.ts";
import { weeklyFill } from "../../src/ui/weekly/fill.ts";
import { weeklyCard } from "./weekly-page.ts";

interface Deps {
  tr: (k: string, v?: Vars) => string;
  run: () => RunResult; // the run being shown
  base: () => RunResult;
  settings: () => Settings;
  placeLand: (id: string) => number[][] | null; // a place's rings, longitude and latitude
  allLand: () => string[];
  states: () => string[]; // the US states, which regionPlaces leaves out
  seatName: (e: RunResult["entities"][number], i: number) => string | null;
}

/** Seat positions for an N-seat hemicycle, left to right, in a half disc of radius 1 (web: Hemicycle). */
function layoutSeats(N: number) {
  const r0 = 0.38;
  let R = 1;
  while (R < 60) {
    const d = (1 - r0) / Math.max(1, R - 1 || 1);
    let cap = 0;
    for (let i = 0; i < R; i++) cap += Math.floor((Math.PI * (r0 + (R > 1 ? (i * (1 - r0)) / (R - 1) : 1 - r0))) / d);
    if (cap >= N) break;
    R++;
  }
  const radii = Array.from({ length: R }, (_, i) => (R > 1 ? r0 + (i * (1 - r0)) / (R - 1) : 1));
  const rsum = radii.reduce((a, b) => a + b, 0);
  const counts = radii.map((r) => Math.floor((N * r) / rsum));
  let left = N - counts.reduce((a, b) => a + b, 0);
  for (let i = R - 1; left > 0; i = (i - 1 + R) % R, left--) counts[i]++;
  const seats: { a: number; r: number }[] = [];
  radii.forEach((r, i) => {
    const n = counts[i];
    for (let k = 0; k < n; k++) seats.push({ a: n === 1 ? Math.PI / 2 : Math.PI - (Math.PI * k) / (n - 1), r });
  });
  seats.sort((p, q) => q.a - p.a || p.r - q.r);
  const spacing = (1 - r0) / Math.max(1, R - 1);
  return { seats, dot: Math.min(spacing, (Math.PI * r0) / Math.max(1, counts[0])) * 0.42 };
}

export function makeScreen(d: Deps) {
  const tr = d.tr;
  let picked: string[] = []; // the coalition builder's parties
  const round = (v: number) => Math.round(v * 1000) / 1000;

  function results() {
    const run = d.run(), base = d.base(), s = d.settings();
    const order = ideologicalOrder(run.parties);
    const seated = order.filter((j) => run.totals[j] > 0);
    const total = run.totalSeats || 1;

    // closest races
    const close: { place: string; name: string; line: string; lead: string; votes: string; color: string; margin: number }[] = [];
    const add = (place: string, name: string, line: string, w: number, margin: number, votes: number[] | undefined, shares: number[]) => {
      const second = shares.map((v, k) => [v, k]).filter(([, k]) => k !== w).sort((a, b) => b[0] - a[0])[0]?.[1];
      const by = votes ? Math.round((votes[w] ?? 0) - (second === undefined ? 0 : (votes[second] ?? 0))) : null;
      close.push({ place, name, line, margin, color: run.parties[w].color, lead: `${run.parties[w].short} +${num(margin * 100)}`, votes: by === null ? "" : tr("sp.byVotes", { n: fmt(by) }) });
    };
    for (const e of run.entities) {
      if (e.live === "open") continue;
      if (e.districts?.length) {
        e.districts.forEach((x, i) => {
          if (x.winner >= 0 && x.shares.length) add(e.id, e.name, e.districts!.length > 1 ? (d.seatName(e, i) ?? tr("sp.districtOf", { n: i + 1, m: e.districts!.length })) : "", x.winner, x.margin, x.votes, x.shares);
        });
      } else if (e.plurality >= 0) {
        const won = leadIn(e);
        add(e.id, e.name, "", won.winner, won.margin, e.race ? undefined : e.counted, e.shares);
      }
    }
    close.sort((a, b) => a.margin - b.margin);

    // the tally
    const ballots = nationalBallots(run);
    const changed = run.totals.reduce((a, v, j) => a + Math.abs(v - (base.totals[j] ?? 0)), 0) / 2;
    const rows = order.filter((j) => run.totals[j] > 0 || run.votes[j] >= 1).map((j) => {
      const by = run.totals[j] - (base.totals[j] ?? 0);
      const cells = [ballots ? `${fmt(ballots[j])} · ${pct(run.votes[j])}` : pct(run.votes[j]), fmt(run.totals[j]), pct((run.totals[j] / total) * 100)];
      if (changed > 0) cells.push(by === 0 ? "" : `${by > 0 ? "+" : "−"}${fmt(Math.abs(by))}`);
      return { color: run.parties[j].color, name: run.parties[j].name, pic: d.pic(run.parties[j]), cells };
    });
    const gallagher = Math.sqrt(0.5 * run.parties.reduce((a, _, j) => a + (run.votes[j] - (run.totals[j] / total) * 100) ** 2, 0));
    const head = [tr("tally.party"), tr(ranked(s) ? "rb.first" : "tally.votes"), tr("tally.seats"), tr("tally.share")];
    if (changed > 0) head.push(tr("tally.swings"));
    const figures = [{ label: tr("fig.gallagher"), note: tr("fig.gallagherNote"), value: num(gallagher) }];
    if (changed > 0) figures.push({ label: tr("fig.moved"), note: tr("fig.movedNote"), value: fmt(changed) });

    // the hemicycle: dots as [x, y, colour], x from -1 to 1, y from 0 (the foot) to 1
    const colors = seated.map((j) => run.parties[j].color);
    const n = Math.min(2500, run.totalSeats);
    const { seats, dot } = layoutSeats(n);
    const per = run.totalSeats / (n || 1);
    let k = 0, upTo = 0;
    const dots = seats.map((p, i) => {
      while (k < seated.length && i * per >= upTo + run.totals[seated[k]]) upTo += run.totals[seated[k++]];
      return [round(Math.cos(p.a) * p.r), round(Math.sin(p.a) * p.r), k < seated.length ? k : -1];
    });

    // who governs
    const g = governmentOf(run);
    const government = s.chamber !== "house" ? null : {
      title: tr("gov.title"),
      text: g.kind === "alone" ? tr("co.single", { party: ucfirst(plural(run.parties[g.lead])) })
        : [governmentLine(run, g), g.support.length ? tr("gov.support", { list: shorts(run, g.support) }) : "", g.kind !== "none" && g.failed.length ? tr("gov.failed", { list: shorts(run, g.failed) }) : ""].filter(Boolean).join(" "),
      posts: g.kind === "alone" || g.kind === "none" ? [] : g.members.map((j, i) => ({ color: run.parties[j].color, name: run.parties[j].name, posts: tr("gov.posts", { n: g.posts[i] }) })),
      talks: g.kind === "alone" ? "" : tr("neg.button"),
    };

    // the coalition builder
    const sel = seated.filter((j) => picked.includes(run.parties[j].id));
    const sum = sel.reduce((a, j) => a + run.totals[j], 0), spare = sum - run.majority;
    const range = (axis: number) => (sel.length ? Math.max(...sel.map((j) => run.parties[j].pos[axis])) - Math.min(...sel.map((j) => run.parties[j].pos[axis])) : 0);
    const idx = sel.map((j) => seated.indexOf(j));
    const connected = sel.length < 2 || Math.max(...idx) - Math.min(...idx) === sel.length - 1;
    const suggestions = minimalWinning(run.parties, run.totals, run.majority, seated);
    const coalition = s.chamber !== "house" ? null : {
      title: tr("co.title"),
      note: tr("co.note", { m: run.majority, n: run.totalSeats }),
      chips: seated.map((j) => ({ id: run.parties[j].id, color: run.parties[j].color, short: run.parties[j].short, seats: fmt(run.totals[j]), on: sel.includes(j) })),
      bar: sel.map((j) => ({ color: run.parties[j].color, seats: run.totals[j] })),
      verdict: sel.length ? `${tr("co.seats", { n: sum })}: ${spare >= 0 ? tr("co.enough", { x: spare }) : tr("co.short", { x: -spare })}` : tr("co.note", { m: run.majority, n: run.totalSeats }),
      spread: sel.length > 1 ? `${tr("co.spread", { e: num(range(0)), c: num(range(2)) })} ${tr(connected ? "co.connected" : "co.gap")}` : "",
      clear: sel.length ? tr("co.clear") : "",
      suggestTitle: tr("co.suggest"),
      suggest: suggestions.length && suggestions[0].set.length > 1 ? suggestions.map((c) => ({ ids: c.set.map((j) => run.parties[j].id), label: `${c.set.map((j) => run.parties[j].short).join(" + ")}  ${fmt(c.set.reduce((a, j) => a + run.totals[j], 0))}` })) : [],
    };

    // the canvass
    const places = [...run.entities].sort((a, b) => a.name.localeCompare(b.name));
    const cols = order.filter((j) => run.totals[j] > 0);
    const canvass = {
      title: tr(s.expanded ? "canvass.places" : "canvass.states", { n: places.length }),
      head: [tr("canvass.state"), tr(s.chamber === "president" ? "canvass.electors" : "canvass.seats"), ...cols.map((j) => run.parties[j].short), tr("canvass.lead")],
      rows: places.map((e) => {
        const { winner, margin } = leadIn(e);
        return { place: e.id, cells: [e.name, fmt(e.total), ...cols.map((j) => (e.seats[j] ? fmt(e.seats[j]) : "")), winner >= 0 ? `${run.parties[winner].short} +${num(margin * 100)}` : ""] };
      }),
    };

    return {
      bar: seated.map((j) => ({ color: run.parties[j].color, seats: run.totals[j], label: `${run.parties[j].short} ${fmt(run.totals[j])}` })),
      total: run.totalSeats,
      majority: run.majority,
      majorityText: tr(s.chamber === "president" ? "seat.toWin" : "seat.forMajority", { n: run.majority }),
      closestTitle: tr("sp.closest"),
      closest: close.slice(0, 8),
      tally: { head, rows, figures },
      hemicycle: { dots, dot: round(dot), colors, total: fmt(run.totalSeats), majority: run.majority / total, label: tr(s.chamber === "president" ? "seat.toWin" : "seat.forMajority", { n: run.majority }) },
      government,
      coalition,
      canvass,
      model: { title: tr("about.title"), paragraphs: (["votes", "real", "districts", "expanded", "seats"] as const).map((key) => ({ head: tr(`about.${key}Head`), text: (tr(`about.${key}`) + (key === "real" ? ` ${tr("about.jpkr")}` : "")).replace(/\*\*|<\/?[a-z]+>/g, "") })) },
    };
  }
  function pick(ids: string[]) {
    picked = ids;
  }
  function toggle(id: string) {
    picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
  }

  // ── the start screen's maps ──
  const CHOICES = [...REGIONS, "wgu", "wgc", "custom"] as const;
  function choices() {
    const name = (c: string) => (c === "custom" ? tr("menu.custom") : c === "wgu" ? tr("gov.wu") : c === "wgc" ? tr("gov.wc") : tr(`region.${c}` as Key));
    const desc = (c: string) => (c === "custom" ? tr("menu.customD") : c === "wgu" ? tr("gov.wu.d") : c === "wgc" ? tr("gov.wc.d") : tr(`region.${c}.d` as Key));
    // Weekly Elections, which opens its own page, comes before the maps: its desc is the phase it is in, and it
    // has who is standing and when to ask again
    const card = weeklyCard();
    return [{ id: "weekly", name: card.title, desc: card.phase, faces: card.faces, tick: card.tick }, ...CHOICES.map((c) => ({ id: c, name: name(c), desc: desc(c) }))];
  }
  /** a choice's map in a w × h frame: the places voting, and the land around them, ready to draw */
  const pictures = new Map<string, unknown>();
  function picture(choice: string, w: number, h: number, paint?: (id: string) => string | undefined): unknown {
    const key = `${choice}:${w}x${h}${paint ? ":painted" : ""}`;
    if (pictures.has(key)) return pictures.get(key);
    // (the weekly card's map is the US, each state in its own colour: `colors`, one for every ring of `places`)
    if (choice === "weekly") {
      const us = picture("usa", w, h, weeklyFill);
      pictures.set(key, us);
      return us;
    }
    const region = choice.startsWith("iso:") ? null : (choice === "wgu" || choice === "wgc" ? "world" : choice === "custom" ? null : choice) as Region | null;
    const iso = choice.startsWith("iso:") ? choice.slice(4) : "";
    const ids = new Set<string>(iso ? d.allLand().filter((id) => isoOf(id) === iso) : region ? regionPlaces(region) : []);
    if (region && hasUS(region)) for (const id of d.states()) ids.add(id);
    const mine: number[][] = [], rest: number[][] = [], whose: string[] = [];
    for (const id of d.allLand()) for (const r of d.placeLand(id) ?? []) {
      if (ids.has(id)) mine.push(r), whose.push(id);
      else rest.push(r);
    }
    // frame the places (the far side of the date line stays off), or the whole world
    let x0 = -180, x1 = 180, y0 = -58, y1 = 84;
    if (iso || (region && region !== "world")) {
      const big = [...mine].sort((a, b) => b.length - a.length).slice(0, 60);
      if (big.length) {
        x0 = y0 = 1e9, x1 = y1 = -1e9;
        for (const r of big) for (let i = 0; i < r.length; i += 2) {
          if (region !== "world" && (region === "usa" || region === "na") && r[i] > 0) continue;
          x0 = Math.min(x0, r[i]), x1 = Math.max(x1, r[i]), y0 = Math.min(y0, r[i + 1]), y1 = Math.max(y1, r[i + 1]);
        }
        if (region === "usa") (x0 = -126, x1 = -66, y0 = 24, y1 = 50);
      }
    }
    const local = !!iso || (!!region && region !== "world");
    const kx = Math.cos((((y0 + y1) / 2) * Math.PI) / 180) || 1;
    const scale = Math.min((w * 0.94) / ((x1 - x0) * (local ? kx : 1)), (h * 0.94) / (y1 - y0));
    const sx = scale * (local ? kx : 1);
    const ox = w / 2 - ((x0 + x1) / 2) * sx, oy = h / 2 + ((y0 + y1) / 2) * scale;
    const fit = (rings: number[][]) => rings.map((r) => {
      const out: number[] = [];
      let seen = false;
      for (let i = 0; i < r.length; i += 2) {
        const x = Math.round((r[i] * sx + ox) * 10) / 10, y = Math.round((oy - r[i + 1] * scale) * 10) / 10;
        if (x > -20 && x < w + 20 && y > -20 && y < h + 20) seen = true;
        if (!out.length || Math.abs(x - out[out.length - 2]) + Math.abs(y - out[out.length - 1]) > 0.7) out.push(x, y);
      }
      return seen && out.length >= 6 ? out : null;
    });
    const places = fit(mine);
    const made = {
      places: places.filter(Boolean),
      rest: fit(rest).filter(Boolean),
      ...(paint ? { colors: whose.filter((_, i) => places[i]).map((id) => paint(id) ?? "#888888") } : {}),
    };
    pictures.set(key, made);
    return made;
  }
  /** the past elections of the start screen's gallery: the value the "election" action takes */
  function gallery() {
    const last = (n: string) => n.split(" ").filter((w) => !/^(Jr\.|[A-Z]\.)$/.test(w)).pop() ?? n;
    const us = PRES_TEMPLATES.map((x) => ({ value: String(x.year), title: tr("eg.us", { year: String(x.year) }), sub: Object.values(x.tickets).slice(0, 3).map((k) => last(k.pres.name)).join(", "), year: x.year, picture: "usa" }));
    const general = GENERAL_ELECTIONS.map((year) => ({ value: String(year), title: tr("eg.usg", { year: String(year) }), sub: tr("chamber.house"), year, picture: "usa" }));
    const abroad = TEMPLATES.filter((t) => FOREIGN_ELECTIONS[t.id]).map((t) => {
      const f = FOREIGN_ELECTIONS[t.id];
      const country = tr(`tpl.${t.id}` as Key).replace(/\s*\(.*\)\s*$/, "");
      return { value: `tpl:${t.id}`, title: tr("eg.tpl", { year: String(f.year), country }), sub: t.parties.slice(0, 3).map((p) => p.short).join(", "), year: f.year, picture: f.region ?? `iso:${f.iso}` };
    });
    return [...us, ...general, ...abroad].sort((a, b) => b.year - a.year);
  }
  return { results, pick, toggle, choices, picture, gallery };
}
