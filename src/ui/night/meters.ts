// Neon Stream's two hidden meters. Nothing on screen shows them: they decide what the hosts blurt out
// (nightScript.ts) and how the chat behaves (cv/streamers.ts). The stream leans right, so its hosts take
// every result personally:
//   the crashout meter fills when a party that isn't right-wing does shockingly well (an upset, a state
//   flipped from 2024, a result well past what the polls said), and with every big win for one;
//   the excitement meter fills the same way for right-wing parties.
// Each meter drains slowly, and good news for one side cools the other. Both are worked out minute by
// minute from the night itself, so a replay, a scrub and a pre-rendered video all agree.
import type { Contest, Night } from "../../engine/night.ts";
import type { PartyDef } from "../../engine/types.ts";
import { NIGHT_END } from "../../engine/night.ts";

export type MeterSide = "crash" | "hype";
export interface Meters {
  crash: Float32Array;
  hype: Float32Array;
  /** the minute each meter first reaches each level (25, 50, 75, 100), and again after it has cooled off */
  tiers: { at: number; side: MeterSide; level: 1 | 2 | 3 | 4 }[];
}

/** right-wing: its economic and cultural positions, together, are right of centre */
export const isRight = (p: PartyDef) => (p.pos[0] + p.pos[2]) / 2 > 0;

/** how shocking a call is for whoever won it, 0 and up */
export function shock(night: Night, c: Contest, flipped: boolean): number {
  const j = c.winner;
  if (j < 0) return 0;
  const other = c.final.map((v, k) => (k === j ? -1 : v)).reduce((a, v, k, s) => (v > s[a] ? k : a), 0);
  const was = (c.base[j] ?? 0) - (c.base[other] ?? 0);
  const now = (c.final[j] ?? 0) - (c.final[other] ?? 0);
  const upset = was < 0 && now > 0;
  const better = Math.max(0, (now - was) * 100); // margin points past the polls
  const weight = Math.min(2.2, 0.45 + c.ev / 18);
  return ((upset ? 30 : 0) + (flipped ? 16 : 0) + better * 3) * weight;
}

const DRAIN = 1 / 55; // per minute: a meter loses about a third of its level every 22 minutes
const COOL = 0.4; // good news for one side takes this share off the other meter

const cache = new WeakMap<Night, Meters>();
export function meters(night: Night, flipped: (c: Contest) => boolean): Meters {
  const hit = cache.get(night);
  if (hit) return hit;
  const add = { crash: new Float32Array(NIGHT_END + 1), hype: new Float32Array(NIGHT_END + 1) };
  for (const c of night.contests) {
    if (c.callAt === null || c.winner < 0 || c.callAt > NIGHT_END) continue;
    const v = shock(night, c, c.major && flipped(c));
    if (v <= 0) continue;
    add[isRight(night.parties[c.winner]) ? "hype" : "crash"][c.callAt] += v;
  }
  if (night.winAt !== null && night.winner >= 0) add[isRight(night.parties[night.winner]) ? "hype" : "crash"][night.winAt] += 70;
  const crash = new Float32Array(NIGHT_END + 1);
  const hype = new Float32Array(NIGHT_END + 1);
  const tiers: Meters["tiers"] = [];
  const reached = { crash: 0, hype: 0 };
  let cr = 0;
  let hy = 0;
  for (let t = 0; t <= NIGHT_END; t++) {
    cr = Math.max(0, cr * (1 - DRAIN) + add.crash[t] - COOL * add.hype[t]);
    hy = Math.max(0, hy * (1 - DRAIN) + add.hype[t] - COOL * add.crash[t]);
    cr = Math.min(100, cr);
    hy = Math.min(100, hy);
    crash[t] = cr;
    hype[t] = hy;
    for (const [side, v] of [["crash", cr], ["hype", hy]] as const) {
      const level = Math.min(4, Math.floor(v / 25)) as 0 | 1 | 2 | 3 | 4;
      // a level counts again only after the meter has cooled well below it
      if (level > reached[side]) {
        reached[side] = level;
        if (level > 0) tiers.push({ at: t, side, level: level as 1 | 2 | 3 | 4 });
      } else if (v < reached[side] * 25 - 18) reached[side] = Math.max(0, Math.floor((v + 18) / 25));
    }
  }
  const out = { crash, hype, tiers };
  cache.set(night, out);
  return out;
}

/** a meter's level at a moment of the night (minutes, fractional) */
export function meterAt(m: Meters, side: MeterSide, minute: number): number {
  const a = m[side];
  const t = Math.max(0, Math.min(NIGHT_END, minute));
  const i = Math.floor(t);
  const j = Math.min(NIGHT_END, i + 1);
  return a[i] + (a[j] - a[i]) * (t - i);
}
