/**
 * Simulate: the current scenario run a thousand times, each with polls that miss by a different amount.
 *
 * Election night's miss (night.ts) has one size and one direction, chosen by hand. Here both are drawn afresh for every
 * run, around the usual miss: the country's, a "lopsided" error, each region's, each state's and each district's, as
 * night.ts describes them. Counting the precincts again a thousand times would take minutes, so the finished result is
 * moved instead: every place's and every district's vote, and the seats given out again by the same rules. Where a
 * country's own list rules are finer than these (blocks, linked seats), the difference from the real count at no
 * miss is added back, so a run without a miss is always the scenario's own result.
 */
import type { Area, PrFormula, RunResult, Settings } from "./types.ts";
import { countRace, countStv, viewsOf, type Views } from "./ballots.ts";
import { seatAreas } from "./simulate.ts";
import { proportional } from "./allocate.ts";
import { hash, invNorm } from "./math.ts";
import { REGION, rng } from "./night.ts";
import { isoOf } from "../data/regions.ts";
import { formGovernment } from "./government.ts";

export const RUNS = 1000;
/** how far presidential polls usually miss, points of margin (the mean of its size) */
export const USUAL_MISS = 3;

/** normal deviates, from a table: a big House needs a hundred million of them */
const TABLE = 8192;
const Z = Float64Array.from({ length: TABLE }, (_, i) => invNorm((i + 0.5) / TABLE));

type ListRule = "add" | "fill" | "exact" | "add-all" | "fill-all";
interface Place {
  id: string;
  region: string;
  sh: Float64Array;
  /** how one-sided it is against the country (night.ts), in 20 points of margin */
  z: number;
  cast: number;
  total: number;
  /** seats that go by districts, and each one's shares, one after another */
  nd: number;
  ds: Float64Array;
  /** single transferable vote: `ds` holds its areas instead, with the seats of each */
  areas: number[] | null;
  areaSeats: Float64Array;
  /** seats by list, and seats that go to whoever leads statewide */
  list: number;
  wta: number;
  /** over all runs: seats and votes by party, and each district's winners and votes */
  sumSeats: Float64Array;
  sumShares: Float64Array;
  dWins: Int32Array;
  /** runs each party carried the whole place in */
  wWins: Int32Array;
  dShares: Float64Array;
}

export interface Odds {
  runs: number;
  /** by party: runs with a majority; runs with the most seats; runs it led the government of (the House) */
  wins: number[];
  leads: number[];
  governs: number[];
  /** runs nobody had a majority in, and (the House) nobody could govern in */
  hung: number;
  nobody: number;
  /** by party: average seats, and the range 8 runs in 10 fall in */
  seats: { mean: number; lo: number; hi: number }[];
  votes: { mean: number; lo: number; hi: number }[];
  /** the Electoral College: the state that carried the winner over the line, most often first (share of the won runs) */
  tipping: { id: string; share: number }[];
}

/** averages as whole seats that still add up to `total` (largest remainders) */
function whole(v: number[], total: number): number[] {
  const sum = v.reduce((a, b) => a + b, 0) || 1;
  const x = v.map((y) => (y / sum) * total);
  const out = x.map(Math.floor);
  const order = x.map((_, j) => j).sort((a, b) => x[b] - out[b] - (x[a] - out[a]) || x[b] - x[a]);
  for (let left = total - out.reduce((a, b) => a + b, 0), i = 0; left > 0; left--, i++) out[order[i % order.length]]++;
  return out;
}

export class OddsRunner {
  readonly P: number;
  readonly majority: number;
  done = 0;
  private places: Place[];
  private A: number;
  private B: number;
  private rule: ListRule = "add";
  /** what the list rules above can't reproduce, by party */
  private fix: number[];
  private seatsLog: Int32Array;
  private votesLog: Float32Array;
  private wins: number[];
  private leads: number[];
  private governs: number[];
  private hung = 0;
  private nobody = 0;
  private won = 0;
  private tip = new Map<string, number>();
  private seen = new Map<string, number>();
  private run: RunResult;
  private s: Settings;
  private size: number;
  private views: Views | null;
  private seed: string;
  readonly runs: number;

  constructor(run: RunResult, s: Settings, opt: { size?: number; runs?: number; seed?: number } = {}) {
    this.run = run;
    this.s = s;
    this.size = opt.size ?? USUAL_MISS;
    this.views = s.ballot || s.system === "stv" ? viewsOf(run.parties) : null;
    this.runs = opt.runs ?? RUNS;
    this.seed = `odds:${opt.seed ?? 1}`;
    const P = (this.P = run.parties.length);
    this.majority = run.majority;
    const order = run.votes.map((v, j) => [v, j]).sort((a, b) => b[0] - a[0]);
    let A = order[0]?.[1] ?? 0;
    let B = order[1]?.[1] ?? A;
    if (run.parties[A].pos[0] > run.parties[B].pos[0]) [A, B] = [B, A];
    this.A = A;
    this.B = B;
    const vt = run.votes.reduce((a, b) => a + b, 0) || 1;
    const lean = (run.votes[A] - run.votes[B]) / vt;
    const live = run.entities.filter((e) => e.total > 0);
    // abroad a country is a region, when there are several of them
    const several = new Set(live.map((e) => isoOf(e.id))).size > 1;
    const mixed = s.system === "mmp" || s.system === "parallel";
    this.places = live.map((e) => {
      const sum = e.shares.reduce((a, b) => a + b, 0) || 1;
      const sh = Float64Array.from(e.shares, (v) => v / sum);
      const list = s.system === "pr" ? e.total : mixed && e.listSeats ? e.listSeats.reduce((a, b) => a + b, 0) : 0;
      const dist = s.system === "pr" || !e.districts ? [] : e.districts;
      const areas = s.system === "stv" ? (e.areas ?? [{ members: [], shares: Array.from(sh), seats: e.seats, last: -1, margin: 0 }]) : null;
      const nd = areas ? areas.length : Math.min(dist.length, e.total - (this.fills(mixed) ? 0 : list));
      const ds = new Float64Array(nd * P);
      areas?.forEach((a, k) => ds.set(a.shares, k * P));
      for (let k = 0; k < nd && !areas; k++) {
        const d = dist[k];
        if (d.shares.length === P) ds.set(d.shares, k * P);
        else if (d.winner >= 0) {
          // a House too big to keep every district's vote: its winner and margin
          const other = d.winner === A ? B : A;
          ds[k * P + d.winner] = 0.5 + d.margin / 2;
          ds[k * P + other] = 0.5 - d.margin / 2;
        }
      }
      return {
        id: e.id, region: REGION[e.id] ?? (several ? isoOf(e.id) : e.id), sh, ds, nd, list, areas: areas?.map((a) => a.seats.reduce((x, y) => x + y, 0)) ?? null, areaSeats: new Float64Array(areas ? nd * P : 0), cast: e.cast ?? 1, total: e.total,
        z: Math.max(-2, Math.min(2, (sh[A] - sh[B] - lean) / 0.2)),
        wta: s.system === "pr" || areas ? 0 : s.chamber === "senate" ? (mixed ? 1 : e.total) : Math.max(0, e.total - nd - list),
        sumSeats: new Float64Array(P), sumShares: new Float64Array(P), dWins: new Int32Array(nd * P), wWins: new Int32Array(P), dShares: new Float64Array(nd * P),
      };
    });
    // the list rule that comes nearest the scenario's own count, and what it still misses
    const zero = new Float64Array(P).fill(1);
    let best = { off: Infinity, rule: "add" as ListRule, fix: new Array<number>(P).fill(0) };
    for (const rule of (mixed ? (s.system === "mmp" ? ["fill", "exact", "fill-all"] : ["add", "add-all"]) : s.system === "pr" ? ["add", "add-all"] : ["add"]) as ListRule[]) {
      this.rule = rule;
      const got = this.count(() => 0, zero, new Float64Array(P)).seats;
      const fix = run.totals.map((v, j) => v - got[j]);
      const off = fix.reduce((a, v) => a + Math.abs(v), 0);
      if (off < best.off) best = { off, rule, fix };
    }
    this.rule = best.rule;
    this.fix = best.fix;
    this.seatsLog = new Int32Array(this.runs * P);
    this.votesLog = new Float32Array(this.runs * P);
    this.wins = new Array<number>(P).fill(0);
    this.leads = new Array<number>(P).fill(0);
    this.governs = new Array<number>(P).fill(0);
  }

  private fills(mixed: boolean) {
    return mixed && this.s.system === "mmp";
  }

  /** seats and votes with every place moved by `err` (points of margin toward party A; district null: statewide) and every party's vote scaled */
  private count(err: (p: Place, k: number | null) => number, scale: Float64Array, votes: Float64Array, margins?: Float64Array, keep = false) {
    const { P, A, B, s } = this;
    const seats = new Array<number>(P).fill(0);
    const cur = new Float64Array(P);
    const move = (from: Float64Array, at: number, e: number) => {
      let d = e / 200;
      const a = from[at + A];
      const b = from[at + B];
      if (A === B) d = 0;
      d = d > 0 ? Math.min(d, Math.max(0, b - 0.002)) : -Math.min(-d, Math.max(0, a - 0.002));
      let w = 0;
      for (let j = 0; j < P; j++) {
        cur[j] = (from[at + j] + (j === A ? d : j === B ? -d : 0)) * scale[j];
        if (cur[j] > cur[w]) w = j;
      }
      return s.ballot && !stv ? countRace(s.ballot, cur, this.views!).winner : w;
    };
    const stv = s.system === "stv";
    const small = s.threshold > 0 ? s.parties.map((p) => !!p.lump) : null;
    const f: PrFormula = s.prFormula;
    const lists = (v: ArrayLike<number>) => Array.from({ length: P }, (_, j) => (small?.[j] ? 0 : v[j] * 100));
    let listAll = 0;
    let castAll = 0;
    let i = 0;
    for (const p of this.places) {
      const w = move(p.sh, 0, err(p, null));
      let sum = 0;
      for (let j = 0; j < P; j++) sum += cur[j];
      const own = cur.map((v) => v / (sum || 1));
      if (keep) {
        p.wWins[w]++;
        for (let j = 0; j < P; j++) p.sumShares[j] += own[j];
      }
      for (let j = 0; j < P; j++) votes[j] += own[j] * p.cast;
      castAll += p.cast;
      if (margins) {
        let second = 0;
        for (let j = 0; j < P; j++) if (j !== w && own[j] > second) second = own[j];
        this.lead[i] = w;
        margins[i++] = s.ballot ? countRace(s.ballot, own, this.views!).margin : own[w] - second;
      }
      const direct = new Array<number>(P).fill(0);
      direct[w] += p.wta;
      for (let k = 0; k < p.nd; k++) {
        const won = move(p.ds, k * P, err(p, k));
        if (p.areas) {
          const got = countStv(cur, p.areas[k], this.views!).seats;
          for (let j = 0; j < P; j++) {
            direct[j] += got[j];
            if (keep) p.areaSeats[k * P + j] += got[j];
          }
          continue;
        }
        direct[won]++;
        if (!keep) continue;
        p.dWins[k * P + won]++;
        let of = 0;
        for (let j = 0; j < P; j++) of += cur[j];
        for (let j = 0; j < P; j++) p.dShares[k * P + j] += cur[j] / (of || 1);
      }
      if (!p.list && this.rule.startsWith("add")) {
        // no list seats here
      } else if (this.rule === "add") proportional(lists(own), p.list, f, s.threshold).forEach((v, j) => (direct[j] += v));
      else if (this.rule === "fill" || this.rule === "exact") {
        const size = s.chamber === "senate" ? 2 : p.total;
        const want = proportional(lists(own), size, f, s.threshold);
        for (let j = 0; j < P; j++) direct[j] = this.rule === "exact" ? want[j] : Math.max(direct[j], want[j]);
      } else listAll += this.rule === "fill-all" ? p.total : p.list;
      for (let j = 0; j < P; j++) {
        if (this.rule !== "fill-all") seats[j] += direct[j];
        if (keep) p.sumSeats[j] += direct[j];
      }
    }
    if (listAll) proportional(lists(votes.map((v) => v / (castAll || 1))), listAll, f, s.threshold).forEach((v, j) => (seats[j] += v));
    return { seats, castAll };
  }
  private lead: number[] = [];

  /** Run on for `ms` at most. True: all of them are done. */
  step(ms: number): boolean {
    const t0 = performance.now();
    const { P, size, run } = this;
    const pres = this.s.chamber === "president";
    const house = this.s.chamber === "house";
    // the usual miss is the mean of its size, so the spread it is drawn from is a quarter wider
    const wide = size / 0.798;
    const cum = new Float64Array(this.places.length);
    while (this.done < this.runs) {
      const R = rng(hash(`${this.seed}:${this.done}`));
      const g = () => Z[(R() * TABLE) | 0];
      const nat = g() * wide;
      const lop = g() * 0.5 * size;
      const reg: Record<string, number> = {};
      const scale = new Float64Array(P);
      for (let j = 0; j < P; j++) scale[j] = j === this.A || j === this.B ? 1 : Math.exp(g() * 0.04 * size);
      let here = 0;
      const votes = new Float64Array(P);
      const { seats, castAll } = this.count(
        (p, k) => {
          if (k === null) return (here = nat + lop * p.z + (reg[p.region] ??= g() * 0.45 * size) + g() * 0.35 * size);
          // Maine's and Nebraska's districts follow the state closely; a House seat has candidates of its own
          return here + g() * (pres ? 0.3 : 1) * size;
        },
        scale, votes, pres ? cum : undefined, true,
      );
      this.fix.forEach((v, j) => (seats[j] = Math.max(0, seats[j] + v)));
      const n = this.done++;
      let top = 0;
      let tie = false;
      for (let j = 0; j < P; j++) {
        this.seatsLog[n * P + j] = seats[j];
        this.votesLog[n * P + j] = (votes[j] / (castAll || 1)) * 100;
        if (j && seats[j] === seats[top]) tie = true;
        if (seats[j] > seats[top]) {
          top = j;
          tie = false;
        }
      }
      if (!tie) this.leads[top]++;
      const total = seats.reduce((a, b) => a + b, 0);
      const need = Math.floor(total / 2) + 1;
      if (seats[top] >= need) {
        this.wins[top]++;
        if (pres) this.tipped(top, need, cum);
      } else this.hung++;
      if (house) {
        const key = seats.join();
        let gov = this.seen.get(key);
        if (gov === undefined) this.seen.set(key, (gov = formGovernment(run.parties, seats, need).lead));
        if (gov >= 0) this.governs[gov]++;
        else this.nobody++;
      }
      if (performance.now() - t0 >= ms) break;
    }
    return this.done >= this.runs;
  }

  /** the state that gave the winner its majority, counting from its safest */
  private tipped(w: number, need: number, margins: Float64Array) {
    this.won++;
    const own = this.places.map((p, i) => ({ p, m: this.lead[i] === w ? margins[i] : -1 })).filter((x) => x.m >= 0).sort((a, b) => b.m - a.m);
    let n = 0;
    for (const { p } of own) {
      n += p.total;
      if (n >= need) {
        this.tip.set(p.id, (this.tip.get(p.id) ?? 0) + 1);
        return;
      }
    }
  }

  /**
   * The average of the runs as a result the page can show. Votes are averaged; seats are given out by the scenario's
   * own rules, so whatever goes whole to one winner (a state's electors, a district) still does: to the party ahead
   * in the average, or the one that won the district most often. Only list seats are averaged.
   */
  average(): RunResult {
    const { P, run, done } = this;
    const n = done || 1;
    const at = new Map(this.places.map((p) => [p.id, p]));
    const national = this.rule === "add-all" || this.rule === "fill-all";
    const lists = this.places.some((p) => p.list > 0 || p.areas);
    const entities = run.entities.map((e) => {
      const p = at.get(e.id);
      if (!p) return e;
      let lead = 0;
      for (let j = 1; j < P; j++) if (this.s.ballot ? p.wWins[j] > p.wWins[lead] : p.sumShares[j] > p.sumShares[lead]) lead = j;
      const shares = Array.from(p.sumShares, (v) => (v / n) * 100);
      // seats shared out nationwide belong to no place in particular: these keep the scenario's own
      const own = new Array<number>(P).fill(0);
      own[lead] += p.wta;
      if (!p.areas) for (let k = 0; k < p.nd; k++) {
        let w = 0;
        for (let j = 1; j < P; j++) if (p.dWins[k * P + j] > p.dWins[k * P + w]) w = j;
        own[w]++;
      }
      const seats = national ? e.seats : p.list || p.areas ? whole(Array.from(p.sumSeats, (v) => v / n), e.total) : own;
      const top = Math.max(...seats);
      const tied = seats.flatMap((v, j) => (v === top ? [j] : []));
      const next = Math.max(...shares.map((v, j) => (j === lead ? 0 : v)));
      const whose = p.wta > 0 ? { odds: p.wWins[lead] / n, ...(this.s.ballot ? { race: { winner: lead, margin: Math.max(0, shares[lead] - next) / 100 } } : {}) } : {};
      const areas = p.areas && e.areas?.map((a, k): Area => ({ ...a, seats: whole(Array.from(p.areaSeats.subarray(k * P, k * P + P), (v) => v / n), p.areas![k]) }));
      const districts = areas && e.districts ? seatAreas(e.districts, areas) : e.districts?.map((d, k) => {
        if (k >= p.nd) return d;
        let w = 0;
        for (let j = 1; j < P; j++) if (p.dWins[k * P + j] > p.dWins[k * P + w]) w = j;
        const sh = Array.from({ length: P }, (_, j) => p.dShares[k * P + j] / n);
        const next = Math.max(...sh.map((v, j) => (j === w ? 0 : v)));
        return { ...d, shares: d.shares.length ? sh : d.shares, winner: w, margin: Math.max(0, sh[w] - next), odds: p.dWins[k * P + w] / n, votes: undefined };
      });
      return { ...e, seats, shares, listSeats: null, overhang: 0, uncovered: undefined, counted: undefined, race: undefined, ...whose, ...(areas ? { areas } : {}), districts: districts ?? null, plurality: tied.length === 1 ? tied[0] : -1, tiedParties: tied.length > 1 ? tied : [] };
    });
    const o = this.result();
    // (the totals are what the map adds up to; the average number of seats is in the window of odds)
    const sum = Array.from({ length: P }, (_, j) => entities.reduce((a, e) => a + (e.seats[j] ?? 0), 0));
    const totals = lists || sum.reduce((a, b) => a + b, 0) !== run.totalSeats ? whole(o.seats.map((s) => s.mean), run.totalSeats) : sum;
    return { ...run, entities, totals, votes: o.votes.map((v) => v.mean), counted: undefined };
  }

  result(): Odds {
    const { P, done } = this;
    const spread = (log: ArrayLike<number>, j: number) => {
      const v = Float64Array.from({ length: done }, (_, n) => log[n * P + j]).sort();
      return { mean: done ? v.reduce((a, b) => a + b, 0) / done : 0, lo: v[Math.floor(done * 0.1)] ?? 0, hi: v[Math.min(done - 1, Math.floor(done * 0.9))] ?? 0 };
    };
    const js = Array.from({ length: P }, (_, j) => j);
    return {
      runs: done, wins: this.wins.slice(), leads: this.leads.slice(), governs: this.governs.slice(), hung: this.hung, nobody: this.nobody,
      seats: js.map((j) => spread(this.seatsLog, j)), votes: js.map((j) => spread(this.votesLog, j)),
      tipping: [...this.tip].map(([id, n]) => ({ id, share: n / this.won })).sort((a, b) => b.share - a.share),
    };
  }
}
