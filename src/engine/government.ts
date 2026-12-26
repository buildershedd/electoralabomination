/**
 * Who governs a House nobody won: the government that forms by itself, and the talks a player can lead.
 *
 * Version 1 had the largest party add its nearest neighbour on the three axes until it had a majority.
 * It still starts there, with what that left out: a partner has to be able to sit with every other member and not
 * only the leader, parties too far apart refuse each other, a second party may try when the largest fails, a
 * minority can govern while others hold it up from outside, and sometimes nobody can.
 *
 * The limit fits Germany's 2025 Bundestag (test-ea/government.test.ts). It knows only the three axes: a feud that isn't
 * about them, such as Spain's over Catalonia, isn't in it.
 */
import type { PartyDef, Vec3 } from "./types.ts";

/** two parties further apart than this on the three axes won't share a cabinet, or keep one another in office */
export const REFUSE = 3.4;
/** cabinet posts to share out */
export const POSTS = 20;
/** offers a party can make before the talks fail */
export const ROUNDS = 5;
/** the biggest parties looked at (every combination of them is tried) */
const POOL = 10;

export type GovKind = "alone" | "coalition" | "minority" | "none";
export interface Government {
  kind: GovKind;
  /** the party that leads it, -1 if none could form */
  lead: number;
  /** in the cabinet, the leader first */
  members: number[];
  seats: number;
  /** minority: the parties holding it up from outside */
  support: number[];
  /** largest parties that tried first and failed */
  failed: number[];
  /** cabinet posts, in the order of `members` */
  posts: number[];
}

export const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Cabinet posts by seats brought in (they really go about so), at least one each. */
export function sharePosts(seats: number[], posts = POSTS): number[] {
  const out = seats.map(() => 1);
  for (let left = posts - seats.length; left > 0; left--) {
    let best = 0;
    seats.forEach((v, i) => (v / (2 * out[i] + 1) > seats[best] / (2 * out[best] + 1) ? (best = i) : 0));
    out[best]++;
  }
  return out;
}

/** Sinn Féin has never taken its seats at Westminster */
const ABSENT = new Set(["uk-sf"]);
/** "Others" are many small lists, so they never govern */
export const able = (p: PartyDef) => !p.lump && !ABSENT.has(p.id);

export function formGovernment(parties: PartyDef[], totals: number[], majority: number): Government {
  const none = (failed: number[] = []): Government => ({ kind: "none", lead: -1, members: [], seats: 0, support: [], failed, posts: [] });
  const order = totals.map((_, j) => j).filter((j) => totals[j] > 0 && able(parties[j])).sort((a, b) => totals[b] - totals[a] || a - b);
  if (!order.length) return none();
  if (totals[order[0]] >= majority) return { kind: "alone", lead: order[0], members: [order[0]], seats: totals[order[0]], support: [], failed: [], posts: [POSTS] };
  const pool = order.slice(0, POOL);
  const n = pool.length;
  const d = pool.map((a) => pool.map((b) => distance(parties[a].pos, parties[b].pos)));
  // the best majority each party could lead: members near one another, few of them, no more seats than needed
  const best: { mask: number; cost: number }[] = pool.map(() => ({ mask: 0, cost: Infinity }));
  /** groups that could sit together, majority or not: seats by set of parties */
  let bloc = { mask: 0, seats: 0 };
  const groups: { mask: number; seats: number }[] = [];
  for (let mask = 1; mask < 1 << n; mask++) {
    let seats = 0;
    let size = 0;
    let top = -1;
    let apart = 0;
    let ok = true;
    for (let i = 0; i < n && ok; i++) {
      if (!(mask & (1 << i))) continue;
      if (top < 0) top = i;
      seats += totals[pool[i]];
      size++;
      for (let k = i + 1; k < n; k++)
        if (mask & (1 << k)) {
          if (d[i][k] > REFUSE) {
            ok = false;
            break;
          }
          apart = Math.max(apart, d[i][k]);
        }
    }
    if (!ok || size > 6) continue;
    if (seats < majority) {
      groups.push({ mask, seats });
      if (seats > bloc.seats) bloc = { mask, seats };
    }
    if (seats < majority || size < 2) continue;
    let spare = false;
    for (let i = 0; i < n; i++) if (mask & (1 << i) && seats - totals[pool[i]] >= majority) spare = true;
    if (spare) continue;
    // the largest member leads it (pool is in order of size)
    const cost = apart + 0.35 * (size - 2);
    if (cost < best[top].cost) best[top] = { mask, cost };
  }
  const failed: number[] = [];
  const tries = Math.min(3, n);
  for (let i = 0; i < tries; i++) {
    if (best[i].cost < Infinity) {
      const rest = pool.filter((_, k) => k !== i && best[i].mask & (1 << k));
      const members = [pool[i], ...rest];
      return { kind: "coalition", lead: pool[i], members, seats: members.reduce((a, j) => a + totals[j], 0), support: [], failed, posts: sharePosts(members.map((j) => totals[j])) };
    }
    failed.push(pool[i]);
  }
  // no majority sits together: the largest party that enough smaller ones would keep in office governs alone
  for (let i = 0; i < tries; i++) {
    const near = pool.map((_, k) => k).filter((k) => k > i && d[i][k] <= REFUSE).sort((a, b) => d[i][a] - d[i][b]);
    let seats = totals[pool[i]];
    const support: number[] = [];
    for (const k of near) {
      if (seats >= majority) break;
      seats += totals[pool[k]];
      support.push(pool[k]);
    }
    if (seats >= majority) return { kind: "minority", lead: pool[i], members: [pool[i]], seats: totals[pool[i]], support, failed: failed.slice(0, i), posts: [POSTS] };
  }
  // or the largest group governs without a majority, as those against it can't agree on anything else either:
  // not a small one, and not against a group just as large
  const total = totals.reduce((a, b) => a + b, 0);
  const rival = Math.max(0, ...groups.filter((g) => !(g.mask & bloc.mask)).map((g) => g.seats));
  if (bloc.seats >= total * 0.4 && bloc.seats > rival) {
    const members = pool.filter((_, k) => bloc.mask & (1 << k));
    return { kind: "minority", lead: members[0], members, seats: bloc.seats, support: [], failed: failed.filter((j) => j !== members[0]), posts: sharePosts(members.map((j) => totals[j])) };
  }
  return none(failed);
}

/** An offer in the talks: who is in, the posts each gets (the leader's are what is left) and the programme. */
export interface Offer {
  lead: number;
  /** cabinet posts by partner (party index) */
  posts: Map<number, number>;
  programme: Vec3;
}
export type Answer =
  | { party: number; yes: true }
  /** won't sit with that member */
  | { party: number; yes: false; why: "with"; other: number }
  /** wants the programme moved along an axis: `dir` −1 or +1 */
  | { party: number; yes: false; why: "programme"; axis: 0 | 1 | 2; dir: -1 | 1 }
  /** wants that many more posts */
  | { party: number; yes: false; why: "posts"; more: number };

/** a programme this far from a party costs it nothing it minds */
const EASY = 1.9;
/** how far off its programme one post more makes up for */
const POST_WORTH = 0.4;
/** no number of posts buys a programme this far away */
const NEVER = 2.7;

/** What a member of the offered cabinet says to it, the leader's own party included. */
export function answerTo(o: Offer, j: number, parties: PartyDef[], totals: number[]): Answer {
  const members = [o.lead, ...o.posts.keys()];
  for (const k of members) if (k !== j && distance(parties[j].pos, parties[k].pos) > REFUSE) return { party: j, yes: false, why: "with", other: k };
  const fair = sharePosts(members.map((k) => totals[k]))[members.indexOf(j)];
  const got = j === o.lead ? leaderPosts(o) : o.posts.get(j)!;
  const off = distance(o.programme, parties[j].pos);
  const short = Math.max(0, off - EASY) / POST_WORTH + (fair - got);
  if (short <= 0.5 && off <= NEVER) return { party: j, yes: true };
  if (off > EASY) {
    let axis: 0 | 1 | 2 = 0;
    for (const a of [1, 2] as const) if (Math.abs(o.programme[a] - parties[j].pos[a]) > Math.abs(o.programme[axis] - parties[j].pos[axis])) axis = a;
    return { party: j, yes: false, why: "programme", axis, dir: parties[j].pos[axis] > o.programme[axis] ? 1 : -1 };
  }
  return { party: j, yes: false, why: "posts", more: Math.max(1, Math.ceil(short - 0.5)) };
}
/** posts left for the leader's own party */
export const leaderPosts = (o: Offer) => POSTS - [...o.posts.values()].reduce((a, b) => a + b, 0);

/** The cabinet an offer everyone took makes: a majority, or a minority others put up with; null if it can't govern. */
export function cabinetFrom(o: Offer, parties: PartyDef[], totals: number[], majority: number): Government | null {
  const members = [o.lead, ...o.posts.keys()];
  const seats = members.reduce((a, j) => a + totals[j], 0);
  const posts = [leaderPosts(o), ...o.posts.values()];
  if (seats >= majority) return { kind: members.length > 1 ? "coalition" : "alone", lead: o.lead, members, seats, support: [], failed: [], posts };
  let held = seats;
  const support: number[] = [];
  const near = totals.map((_, j) => j).filter((j) => totals[j] > 0 && !members.includes(j) && able(parties[j]) && distance(o.programme, parties[j].pos) <= EASY);
  for (const j of near.sort((a, b) => totals[b] - totals[a])) {
    if (held >= majority) break;
    held += totals[j];
    support.push(j);
  }
  return held >= majority ? { kind: "minority", lead: o.lead, members, seats, support, failed: [], posts } : null;
}
/** The offer the talks open with: the government that would form anyway if this party leads it, else its nearest neighbours. */
export function openingOffer(lead: number, parties: PartyDef[], totals: number[], majority: number): Offer {
  const near = totals.map((_, j) => j).filter((j) => j !== lead && totals[j] > 0 && able(parties[j]) && distance(parties[j].pos, parties[lead].pos) <= REFUSE)
    .sort((a, b) => distance(parties[a].pos, parties[lead].pos) - distance(parties[b].pos, parties[lead].pos));
  const members = [lead];
  for (let seats = totals[lead], i = 0; seats < majority && i < near.length && members.length < 6; i++) {
    members.push(near[i]);
    seats += totals[near[i]];
  }
  const share = sharePosts(members.map((j) => totals[j]));
  return { lead, posts: new Map(members.slice(1).map((j, i) => [j, share[i + 1]])), programme: [...parties[lead].pos] };
}

/** Every coalition that reaches a majority and would lose it without any one member, the six simplest first.
 *  `all`: the parties with seats, left to right. */
export function minimalWinning(parties: PartyDef[], totals: number[], majority: number, all: number[]) {
  // beyond 14 parties, only the biggest 14 are combined (16,384 subsets)
  const pool = all.length > 14 ? all.slice().sort((a, b) => totals[b] - totals[a]).slice(0, 14) : all;
  const out: { set: number[]; seats: number; spread: number; connected: boolean }[] = [];
  const n = pool.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    const set: number[] = [];
    let seats = 0;
    for (let i = 0; i < n; i++)
      if (mask & (1 << i)) {
        set.push(pool[i]);
        seats += totals[pool[i]];
      }
    if (seats < majority) continue;
    if (set.some((j) => seats - totals[j] >= majority)) continue;
    const xs = set.map((j) => parties[j].pos[0]);
    const idx = set.map((j) => all.indexOf(j)).sort((a, b) => a - b);
    out.push({ set: set.sort((a, b) => all.indexOf(a) - all.indexOf(b)), seats, spread: Math.max(...xs) - Math.min(...xs), connected: idx[idx.length - 1] - idx[0] === idx.length - 1 });
  }
  // fewest parties first, then the barest majority, then the closest together
  return out.sort((a, b) => a.set.length - b.set.length || a.seats - b.seats || Number(b.connected) - Number(a.connected) || a.spread - b.spread).slice(0, 6);
}
