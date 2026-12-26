// The fictional election-night teams. Each broadcast look has its own people, with their own manners
// and leanings: the studio's anchor, data desk and analyst; the big board's map obsessive; the alert
// desk's anchor and partisan contributor; the public broadcaster's understated presenter and
// psephologist; the central broadcaster's lone announcer in pink; and the three young men who run the
// stream, known only by their usernames (no webcams). Slot 0 is the anchor, slot 1 is whoever works the wall, slot 2 the analyst. They are drawn on
// the canvas by cv/people.ts and modelled in 3D by gl/head.ts and gl/body.ts.
import { t, type Key } from "../../i18n/core.ts";
import { VOICES } from "../../tts/synth.ts";
import type { Speaker } from "../../tts/voice.ts";
import type { LookId } from "./looks.ts";

export type Outfit = "suit" | "dress" | "hanbok" | "hoodie" | "tee" | "shirt";
/** haircuts (cv/people.ts draws them) */
export type Cut = "side" | "swept" | "bald" | "messy" | "fade" | "cap" | "bob" | "blowout" | "straight" | "updo" | "pixie";
export type Gender = "f" | "m";
export interface Member {
  name: string;
  role: Key;
  gender: Gender;
  /** how they sound: an American or a British voice */
  dialect?: "us" | "gb";
  /** their neural voice (English only; tts/neural.ts) */
  neural: string;
  skin: string;
  hair: string;
  suit: string;
  accent: string;
  /** hair: 0 short, 1 cropped, 2 long, 3 set and swept up, 4 a cap worn backwards, 5 a messy mop */
  style: number;
  /** their own haircut, when it isn't the usual one for their style */
  cut?: Cut;
  outfit?: Outfit;
  glasses?: boolean;
  /** 0..1: stubble to a full short beard */
  beard?: number;
  /** 1 lived-in, 2 a veteran */
  years?: 1 | 2;
  eyes?: string;
  lips?: string;
  /** the top under a jacket */
  shell?: string;
  /** trousers worn with shirtsleeves */
  legs?: string;
  /** the face's own proportions, each around 1: its width, the jaw, the nose, the lips, the eyes, the
   *  brows; and how much longer the chin is (−6 .. 6) */
  shape?: { w?: number; jaw?: number; chin?: number; nose?: number; lip?: number; eye?: number; brow?: number };
  /** the built-in voice (tts/synth.ts VOICES) */
  voice: number;
}

export const CAST: Member[] = [
  { name: "Marion Vale", role: "nd.role0" as Key, gender: "f", neural: "af_heart", skin: "#e8bd9a", hair: "#4a2a1c", suit: "#1f3056", accent: "#c8102e", style: 0, cut: "bob", shell: "#f5efe9", years: 1, eyes: "#4f7a5a", shape: { w: 0.98, jaw: 1.02, chin: -1, nose: 1.02, lip: 0.95, eye: 1 }, voice: 0 },
  { name: "Theo Okafor", role: "nd.role1" as Key, gender: "m", neural: "am_michael", skin: "#8d5a3a", hair: "#17120f", suit: "#2f4a7a", accent: "#2f7de1", style: 1, cut: "fade", beard: 0.5, glasses: true, outfit: "shirt", legs: "#b39b6d", shape: { w: 1.04, jaw: 1.06, chin: 0, nose: 1.2, lip: 1.35, eye: 1.02, brow: 1.1 }, voice: 1 },
  { name: "Rosa Lindqvist", role: "nd.role2" as Key, gender: "f", neural: "af_bella", skin: "#f1cba9", hair: "#d8b163", suit: "#6b2239", accent: "#f2c94c", style: 2, cut: "straight", shell: "#1b1418", eyes: "#5b84a8", shape: { w: 1.02, jaw: 1.06, chin: -2, nose: 0.92, lip: 1.05, eye: 1.04 }, voice: 2 },
];

export const CREWS: Record<LookId, Member[]> = {
  studio: CAST,
  board: [
    { name: "Grant Whitfield", role: "nv.role.anchor" as Key, gender: "m", neural: "am_fenrir", skin: "#e6bb97", hair: "#b9bcc2", suit: "#1c2748", accent: "#7a1f2b", style: 1, cut: "swept", years: 2, eyes: "#5b7f9c", shape: { w: 1.04, jaw: 1.1, chin: 1, nose: 1.14, lip: 0.85, eye: 0.94, brow: 1.2 }, voice: 3 },
    { name: "Danny Kessler", role: "nv.role.board" as Key, gender: "m", neural: "am_puck", skin: "#efc6a4", hair: "#5b3a22", suit: "#23457f", accent: "#2a5bd7", style: 5, cut: "messy", glasses: true, outfit: "shirt", legs: "#9c8a68", shape: { w: 0.96, jaw: 0.94, chin: 1, nose: 1.08, lip: 0.95, eye: 1 }, voice: 4 },
    { name: "Celeste Ono", role: "nv.role.analyst" as Key, gender: "f", neural: "af_nicole", skin: "#eccaa8", hair: "#1c1512", suit: "#3a3f8c", accent: "#9fb6ff", style: 2, cut: "straight", shell: "#e9edf8", eyes: "#3a2216", shape: { w: 1.05, jaw: 1, chin: -3, nose: 0.94, lip: 1.1, eye: 0.98 }, voice: 2 },
  ],
  alert: [
    { name: "Brett Calloway", role: "nv.role.anchor" as Key, gender: "m", neural: "am_eric", skin: "#edbd93", hair: "#8a5c32", suit: "#131f45", accent: "#d71920", style: 1, cut: "side", years: 1, eyes: "#4c7fae", shape: { w: 1, jaw: 1.16, chin: 2, nose: 1.04, lip: 0.9, eye: 0.95, brow: 1.1 }, voice: 5 },
    { name: "Dana Pruitt", role: "nv.role.decision" as Key, gender: "f", neural: "af_sarah", skin: "#f0c9a8", hair: "#a8703c", suit: "#1746a8", accent: "#d71920", style: 2, cut: "blowout", outfit: "dress", lips: "#b8293a", shape: { w: 1, jaw: 0.97, chin: 0, nose: 0.96, lip: 1.2, eye: 1.05 }, voice: 0 },
    { name: "Tammy Rourke", role: "nv.role.contributor" as Key, gender: "f", neural: "af_kore", skin: "#f2c39d", hair: "#ecca78", suit: "#d0131f", accent: "#ffffff", style: 2, cut: "blowout", outfit: "dress", lips: "#c81e34", eyes: "#4c93c0", shape: { w: 0.97, jaw: 1.05, chin: 1, nose: 0.9, lip: 1.25, eye: 1.05 }, voice: 6 },
  ],
  public: [
    { name: "Hugh Ashcombe", role: "nv.role.presenter" as Key, gender: "m", neural: "bm_george", dialect: "gb", skin: "#ecc6a8", hair: "#d6d6d8", suit: "#2b2f3a", accent: "#7d1128", style: 1, cut: "bald", glasses: true, years: 2, shape: { w: 1.07, jaw: 1.04, chin: -1, nose: 1.22, lip: 0.8, eye: 0.92, brow: 1.3 }, voice: 7 },
    { name: "Ann Fairley", role: "nv.role.psephologist" as Key, gender: "f", neural: "bf_emma", dialect: "gb", skin: "#efcdb2", hair: "#a7a6a8", suit: "#24505f", accent: "#e1001a", style: 0, cut: "pixie", glasses: true, years: 2, shell: "#f4efe8", eyes: "#5a7f86", shape: { w: 1.02, jaw: 0.98, chin: -2, nose: 1.08, lip: 0.85, eye: 0.96 }, voice: 8 },
    { name: "Nick Pemberton", role: "nv.role.editor" as Key, gender: "m", neural: "bm_fable", dialect: "gb", skin: "#e4b792", hair: "#3b291c", suit: "#33425c", accent: "#31466e", style: 1, cut: "side", beard: 0.42, years: 1, shape: { w: 1.02, jaw: 1.08, chin: 0, nose: 1.12, lip: 0.95, eye: 0.96, brow: 1.15 }, voice: 1 },
  ],
  central: [{ name: "Pak Hyang-ok", role: "nv.role.announcer" as Key, gender: "f", neural: "af_aoede", skin: "#f0cfb1", hair: "#17100e", suit: "#f7a1c4", accent: "#c8102e", style: 3, cut: "updo", outfit: "hanbok", years: 2, lips: "#b3203a", eyes: "#2f1b12", shape: { w: 1.08, jaw: 1.06, chin: -3, nose: 0.96, lip: 1, eye: 0.96 }, voice: 9 }],
  neon: [
    { name: "jaxxed", role: "nv.role.host" as Key, gender: "m", neural: "am_puck", skin: "#f2c6a2", hair: "#7a4a22", suit: "#2b2b2b", accent: "#ff3fa4", style: 4, outfit: "hoodie", voice: 10 },
    { name: "turbotanner", role: "nv.role.cohost" as Key, gender: "m", neural: "am_liam", skin: "#e9b98f", hair: "#3a2a1a", suit: "#2a4d7a", accent: "#46e0ff", style: 1, outfit: "tee", voice: 11 },
    { name: "dustymaps", role: "nv.role.mapguy" as Key, gender: "m", neural: "am_echo", skin: "#d9a47c", hair: "#2a1a10", suit: "#3c5a3a", accent: "#ffd23f", style: 5, outfit: "tee", glasses: true, voice: 12 },
  ],
};

/** the owner's changes to a team: a new name or gender per host, by look */
export interface HostEdit {
  name?: string;
  gender?: Gender;
}
export type HostEdits = Partial<Record<LookId, HostEdit[]>>;
let edits: HostEdits = {};
/** set from the night screen whenever the owner edits a host */
export function setHostEdits(e: HostEdits) {
  edits = e;
}

/** the same person drawn as the other gender: a hairstyle and clothes to match */
function regender(m: Member, g: Gender): Member {
  if (g === m.gender) return m;
  const style = g === "m" ? (m.style === 4 || m.style === 5 || m.style === 1 ? m.style : 1) : m.style === 0 || m.style === 2 || m.style === 3 ? m.style : 2;
  const gown = (m.outfit === "hanbok" || m.outfit === "dress") && g === "m";
  // a cut and a face that go with it: no beard, no lipstick, the style's usual hair
  return { ...m, gender: g, style, cut: undefined, beard: undefined, lips: undefined, shape: undefined, outfit: gown ? "suit" : m.outfit, suit: gown ? "#1d2433" : m.suit, accent: gown ? "#c8102e" : m.accent };
}

/** the team for a look as the owner has it: each host with any new name or gender */
export function crew(look: LookId): Member[] {
  const base = CREWS[look] ?? CAST;
  const e = edits[look] ?? [];
  return base.map((m, i) => {
    const x = e[i];
    if (!x) return m;
    const r = x.gender ? regender(m, x.gender) : m;
    const name = x.name?.trim();
    return name ? { ...r, name: name.slice(0, 40) } : r;
  });
}

/** who says a line in a look (the central broadcaster has one announcer for everything) */
export function member(look: LookId, who: number): Member {
  const c = crew(look);
  return c[who] ?? c[0];
}

/** a host's job title, in the form for their gender where the language has one */
export function roleOf(m: Member): string {
  return t(`${m.role}.${m.gender}` as Key);
}

/** the voices that sound most natural, by gender and dialect, best first (tts/neural.ts) */
const NEURAL: Record<string, string[]> = {
  "f-us": ["af_heart", "af_bella", "af_nicole", "af_aoede", "af_kore", "af_sarah", "af_nova"],
  "m-us": ["am_michael", "am_fenrir", "am_puck", "am_echo", "am_eric", "am_liam", "am_onyx"],
  "f-gb": ["bf_emma", "bf_isabella", "bf_alice", "bf_lily"],
  "m-gb": ["bm_george", "bm_fable", "bm_lewis", "bm_daniel"],
};

/** how a host sounds in every kind of voice; a host whose gender was changed gets a voice to match */
export function speakerOf(look: LookId, who: number): Speaker {
  const team = crew(look);
  const i = Math.max(0, Math.min(team.length - 1, who));
  const m = team[i];
  const base = VOICES[m.voice] ?? VOICES[0];
  const native: Gender = base.dev === 1 ? "m" : "f";
  // the built-in voice: the same character, pitched for the other gender if changed
  const swap = native !== m.gender;
  const synth = swap ? { ...base, f0: m.gender === "m" ? base.f0 / 1.85 : base.f0 * 1.85, k: m.gender === "m" ? base.k / 1.18 : base.k * 1.18 } : base;
  const dialect = m.dialect ?? "us";
  let neural = m.neural;
  const defaultGender = (CREWS[look] ?? CAST)[i]?.gender;
  if (m.gender !== defaultGender) {
    // a voice of the right gender that no teammate is already using
    const taken = new Set(team.filter((_, j) => j !== i).map((o) => o.neural));
    const pool = NEURAL[`${m.gender}-${dialect}`];
    neural = pool.find((v) => !taken.has(v)) ?? pool[0];
  }
  return { synth, gender: m.gender, dialect, neural, slot: i, rate: base.rate, team: `${look}:${team.map((o) => o.gender + (o.dialect ?? "us")).join(",")}` };
}

/** everyone's speakers for a look, for casting distinct device voices */
export const speakersOf = (look: LookId): Speaker[] => crew(look).map((_, i) => speakerOf(look, i));
/** the hosts' names as lines refer to them ({h0}, {h1}, {h2}) */
export const hostVars = (look: LookId, shown: (s: string) => string): Record<string, string> =>
  Object.fromEntries(crew(look).map((m, i) => [`h${i}`, shown(m.name.split(" ")[0])]));
export type Look = Member;
export type Pose = "idle" | "point" | "tap" | "shock" | "cheer" | "spin" | "faint" | "sweat";
