/**
 * Real ballots: how a race is decided when voters can say more than one name.
 *
 * The vote model gives each party its first choices. Who its voters would take next follows from the same positions
 * the model works with: the nearer a party, the likelier (a chance that falls off with distance, as in the multinomial
 * logit behind the vote model), with a little extra for the parties that are big in the place, since those are the
 * names people know. Some voters rank nobody else, and more of them where nothing near is left: the constants leave about
 * a fifth to a third of a small party's ballots with nobody to go to, as in the American counts (test-ea/ballots.test.ts).
 *
 * Votes keep the first choice they started from, so a ballot that moves twice still moves by its own voter's views.
 */
import type { EntityResult, PartyDef, Settings } from "./types.ts";

/** ranked (instant runoff), a second round between the first two, approve as many as you like, or score each 0 to 5 */
export type BallotRule = "rank" | "tworound" | "approval" | "score";
export const BALLOT_RULES: BallotRule[] = ["rank", "tworound", "approval", "score"];
/** the highest score a ballot can give */
export const TOP_SCORE = 5;
/** seats in an area under the single transferable vote, unless set */
export const STV_SEATS = 5;

/** how fast the chance of a next choice falls with distance on the three axes */
const FALL = 0.33;
/** ranking nobody else is as likely as choosing a party this far away */
const NOBODY = 4.5;
/** approving: half would approve a party this far from their own, and how sharply that falls off */
const NEAR = 2.6;
const EDGE = 0.55;
/** no points for a party this far away or further */
const NO_POINTS = 6;

/** there are races with one winner in it, so how they're voted on matters */
export const oneWinner = (s: Pick<Settings, "system">) => s.system !== "pr" && s.system !== "stv";
/** the votes shown are first choices, and more than those decides */
export const ranked = (s: Pick<Settings, "system" | "ballot">) => s.system === "stv" || (!!s.ballot && oneWinner(s));

/** Who a whole place went to, and by how much (a fraction): at the end of its count, or on the votes alone. */
export function leadIn(e: Pick<EntityResult, "shares" | "race">): { winner: number; margin: number } {
  if (e.race) return e.race;
  const [a, b] = two(e.shares);
  return { winner: a, margin: a < 0 ? 0 : (e.shares[a] - (b < 0 ? 0 : e.shares[b])) / 100 };
}

/** What each party's voters think of every other, worked out once for a slate. */
export interface Views {
  P: number;
  /** [first choice × party]: weight as a next choice; chance of approving; mean score */
  next: Float64Array;
  yes: Float64Array;
  score: Float64Array;
  none: number;
}
const known = new WeakMap<PartyDef[], Views>();
export function viewsOf(parties: PartyDef[]): Views {
  const got = known.get(parties);
  if (got) return got;
  const P = parties.length;
  const v: Views = { P, next: new Float64Array(P * P), yes: new Float64Array(P * P), score: new Float64Array(P * P), none: Math.exp(-FALL * NOBODY) };
  parties.forEach((a, i) =>
    parties.forEach((b, j) => {
      const d = Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2]);
      // "Others" are many small lists: nobody's next choice in particular, and their voters are all over the place
      const vague = i !== j && (a.lump || b.lump) ? 0.4 : 1;
      v.next[i * P + j] = i === j ? 0 : Math.exp(-FALL * d) * vague;
      v.yes[i * P + j] = i === j ? 1 : (0.9 * vague) / (1 + Math.exp((d - NEAR) / EDGE));
      v.score[i * P + j] = i === j ? TOP_SCORE : 0.85 * vague * TOP_SCORE * Math.max(0, 1 - d / NO_POINTS);
    }),
  );
  known.set(parties, v);
  return v;
}

export interface Round {
  /** each party's votes, as a share of all ballots; approval: the share approving; score: the mean score */
  votes: number[];
  /** ballots with nobody left on them */
  spent: number;
  /** out after this round */
  out: number[];
  /** single transferable vote: seats held after this round */
  seats?: number[];
}
export interface Count {
  winner: number;
  /** the winner's lead at the end, as a share of the votes still counting (approval: of all ballots; score: of the top score) */
  margin: number;
  /** only when asked for */
  rounds: Round[];
}

/** how well known a party is in a place, against its biggest one: a name few have heard gets few second looks */
const fame = (share: number, top: number) => Math.sqrt(share / top);

/**
 * Ballots by the first choice they started from and the party they count for now. Only the parties on the ballot are in
 * it, numbered as in `ids`; the working arrays are shared, as Simulate makes hundreds of thousands of these.
 */
const work = { ids: new Int32Array(0), m: new Float64Array(0), votes: new Float64Array(0), next: new Float64Array(0), on: new Uint8Array(0) };
class Piles {
  readonly n: number;
  readonly ids = work.ids;
  readonly m = work.m;
  readonly votes = work.votes;
  readonly on = work.on;
  private readonly next = work.next;
  private readonly none: number;
  readonly P: number;
  spent = 0;
  constructor(v: Views, shares: ArrayLike<number>) {
    const P = (this.P = v.P);
    if (work.ids.length < P) {
      this.ids = work.ids = new Int32Array(P);
      this.m = work.m = new Float64Array(P * P);
      this.votes = work.votes = new Float64Array(P);
      this.next = work.next = new Float64Array(P * P);
      this.on = work.on = new Uint8Array(P);
    }
    let n = 0;
    let sum = 0;
    let top = 0;
    for (let j = 0; j < P; j++) {
      const x = shares[j];
      if (!(x > 0)) continue;
      this.ids[n++] = j;
      sum += x;
      if (x > top) top = x;
    }
    this.n = n;
    this.none = v.none;
    for (let a = 0; a < n; a++) {
      const x = shares[this.ids[a]];
      const known = fame(x, top);
      this.on[a] = 1;
      this.votes[a] = x / sum;
      for (let i = 0; i < n; i++) {
        this.m[i * n + a] = 0;
        this.next[i * n + a] = v.next[this.ids[i] * P + this.ids[a]] * known;
      }
      this.m[a * n + a] = x / sum;
    }
  }
  /** move `part` of what party `c` holds on to the parties still in */
  pass(c: number, part: number) {
    const { n, m, next, votes, on } = this;
    for (let i = 0; i < n; i++) {
      const x = m[i * n + c] * part;
      if (x <= 0) continue;
      let w = this.none;
      for (let j = 0; j < n; j++) if (on[j]) w += next[i * n + j];
      m[i * n + c] -= x;
      votes[c] -= x;
      const each = x / w;
      for (let j = 0; j < n; j++) {
        if (!on[j]) continue;
        const y = each * next[i * n + j];
        m[i * n + j] += y;
        votes[j] += y;
      }
      this.spent += each * this.none;
    }
  }
  /** a round as it is shown: by party, over the whole slate */
  round(out: number[], seats?: ArrayLike<number>): Round {
    const full = (x: ArrayLike<number>) => {
      const y = new Array<number>(this.P).fill(0);
      for (let a = 0; a < this.n; a++) y[this.ids[a]] = Math.max(0, x[a]);
      return y;
    };
    return { votes: full(this.votes), spent: this.spent, out: out.map((a) => this.ids[a]), ...(seats ? { seats: full(seats) } : {}) };
  }
}

/** One winner, from a place's first choices (any scale). */
export function countRace(rule: BallotRule, shares: ArrayLike<number>, v: Views, keep = false): Count {
  const P = v.P;
  const rounds: Round[] = [];
  let sum = 0;
  for (let j = 0; j < P; j++) sum += shares[j];
  if (!(sum > 0)) return { winner: -1, margin: 0, rounds };
  const [a, b] = two(shares);
  if (rule === "approval" || rule === "score") {
    const by = rule === "approval" ? v.yes : v.score;
    const got = new Array<number>(P).fill(0);
    for (let j = 0; j < P; j++) {
      if (!(shares[j] > 0)) continue;
      let others = 0;
      for (let i = 0; i < P; i++) if (i !== j && shares[i] > 0) others += shares[i] * by[i * P + j];
      got[j] = (shares[j] * by[j * P + j] + others * fame(shares[j], shares[a])) / sum;
    }
    if (keep) rounds.push({ votes: got.slice(), spent: 0, out: [] });
    const [x, y] = two(got);
    return { winner: x, margin: (got[x] - (y < 0 ? 0 : got[y])) / (rule === "score" ? TOP_SCORE : 1), rounds };
  }
  // over half on first choices: nothing moves
  if (!keep && shares[a] * 2 > sum) return { winner: a, margin: (shares[a] - (b < 0 ? 0 : shares[b])) / sum, rounds };
  const piles = new Piles(v, shares);
  const { n, votes, on, ids } = piles;
  let left = n;
  for (;;) {
    let live = 0;
    let w = -1;
    let second = -1;
    for (let j = 0; j < n; j++) {
      if (!on[j]) continue;
      live += votes[j];
      if (w < 0 || votes[j] > votes[w]) {
        second = w;
        w = j;
      } else if (second < 0 || votes[j] > votes[second]) second = j;
    }
    if (left <= 1 || votes[w] * 2 > live || (rule === "tworound" && left === 2)) {
      if (keep) rounds.push(piles.round([]));
      return { winner: ids[w], margin: (votes[w] - (second < 0 ? 0 : votes[second])) / live, rounds };
    }
    // the last goes out, and with it any others that couldn't catch the next one up even with all of theirs
    const out: number[] = [];
    if (rule === "tworound") {
      for (let j = 0; j < n; j++) if (on[j] && j !== w && j !== second) out.push(j);
    } else {
      const up: number[] = [];
      for (let j = 0; j < n; j++) if (on[j]) up.push(j);
      up.sort((x, y) => votes[x] - votes[y] || y - x);
      let k = 1;
      for (let i = 1, held = 0; i < up.length - 1; i++) {
        held += votes[up[i - 1]];
        if (held < votes[up[i]]) k = i;
      }
      for (let i = 0; i < k; i++) out.push(up[i]);
    }
    if (keep) rounds.push(piles.round(out));
    for (const j of out) on[j] = 0;
    for (const j of out) piles.pass(j, 1);
    left -= out.length;
  }
}

/** the two biggest, -1 for none */
function two(x: ArrayLike<number>): [number, number] {
  let a = -1;
  let b = -1;
  for (let j = 0; j < x.length; j++) {
    if (!(x[j] > 0)) continue;
    if (a < 0 || x[j] > x[a]) {
      b = a;
      a = j;
    } else if (b < 0 || x[j] > x[b]) b = j;
  }
  return [a, b];
}

/**
 * The single transferable vote: several seats from one ranked ballot. A seat takes a quota of the votes (Droop: one more
 * than an equal share among the seats and one loser). Parties stand enough candidates and their voters rank those first,
 * so a party's surplus stays with it until its next candidate is out.
 */
export function countStv(shares: ArrayLike<number>, seats: number, v: Views, keep = false): { seats: number[]; last: number; margin: number; rounds: Round[] } {
  const P = v.P;
  const rounds: Round[] = [];
  const all = new Array<number>(P).fill(0);
  let sum = 0;
  for (let j = 0; j < P; j++) sum += shares[j];
  if (!(sum > 0) || seats <= 0) return { seats: all, last: -1, margin: 0, rounds };
  const piles = new Piles(v, shares);
  const { n, votes, on, ids } = piles;
  const won = new Float64Array(n);
  const quota = 1 / (seats + 1);
  let left = seats;
  let last = -1;
  const rest = (j: number) => votes[j] - won[j] * quota;
  for (;;) {
    for (let j = 0; j < n; j++)
      while (on[j] && left > 0 && rest(j) > quota - 1e-12) {
        won[j]++;
        last = j;
        left--;
      }
    let live = 0;
    for (let j = 0; j < n; j++) live += on[j];
    const done = (margin: number) => {
      if (keep) rounds.push(piles.round([], won));
      for (let j = 0; j < n; j++) all[ids[j]] = won[j];
      return { seats: all, last: ids[last], margin, rounds };
    };
    if (left <= 0) {
      // how near the best loser came to a seat of its own
      let best = 0;
      for (let j = 0; j < n; j++) if (on[j]) best = Math.max(best, rest(j));
      return done(Math.max(0, quota - best));
    }
    // as many candidates left as seats: they are in, short of a quota or not
    if (live <= left) {
      while (left > 0)
        for (let j = 0; j < n && left > 0; j++) {
          if (!on[j]) continue;
          won[j]++;
          last = j;
          left--;
        }
      return done(0);
    }
    // the last goes out, and with it any others that together couldn't catch the next one up
    const up: number[] = [];
    for (let j = 0; j < n; j++) if (on[j]) up.push(j);
    up.sort((x, y) => rest(x) - rest(y) || y - x);
    let k = 1;
    for (let i = 1, held = 0; i <= up.length - Math.max(left, 1) && i < up.length; i++) {
      held += Math.max(0, rest(up[i - 1]));
      if (held < rest(up[i])) k = i;
    }
    const out = up.slice(0, k);
    if (keep) rounds.push(piles.round(out, won));
    const parts = out.map((j) => Math.max(0, rest(j)) / Math.max(1e-12, votes[j]));
    for (const j of out) on[j] = 0;
    out.forEach((j, i) => piles.pass(j, parts[i]));
  }
}
