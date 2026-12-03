// The fictional election-night teams. Each broadcast look has its own people, with their own manners
// and leanings: the studio's anchor, data desk and analyst; the big board's map obsessive; the alert
// desk's anchor and partisan contributor; the public broadcaster's understated presenter and
// psephologist; the central broadcaster's lone announcer in pink; and the three young men who run the
// stream, known only by their usernames (no webcams). Slot 0 is the anchor, slot 1 is whoever works the wall, slot 2 the analyst. They are drawn on
// the canvas by cv/people.ts.
import { t, type Key } from "../../i18n/core.ts";
import { VOICES } from "../../tts/synth.ts";
import type { Speaker } from "../../tts/voice.ts";
import type { LookId } from "./looks.ts";

export type Outfit = "suit" | "hanbok" | "hoodie" | "tee" | "shirt";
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
  outfit?: Outfit;
  glasses?: boolean;
  /** the built-in voice (tts/synth.ts VOICES) */
  voice: number;
}

export const CAST: Member[] = [
  { name: "Marion Vale", role: "nd.role0" as Key, gender: "f", neural: "af_heart", skin: "#e3b48f", hair: "#3b2418", suit: "#1d2944", accent: "#c8102e", style: 0, glasses: false, voice: 0 },
  { name: "Theo Okafor", role: "nd.role1" as Key, gender: "m", neural: "am_michael", skin: "#8a5636", hair: "#151515", suit: "#363b47", accent: "#2f7de1", style: 1, glasses: true, voice: 1 },
  { name: "Rosa Lindqvist", role: "nd.role2" as Key, gender: "f", neural: "af_bella", skin: "#f0c8a4", hair: "#d9b46a", suit: "#5f1f33", accent: "#f2c94c", style: 2, voice: 2 },
];

export const CREWS: Record<LookId, Member[]> = {
  studio: CAST,
  board: [
    { name: "Grant Whitfield", role: "nv.role.anchor" as Key, gender: "m", neural: "am_fenrir", skin: "#e8bf9c", hair: "#9a9a9a", suit: "#17213d", accent: "#2a5bd7", style: 1, voice: 3 },
    { name: "Danny Kessler", role: "nv.role.board" as Key, gender: "m", neural: "am_puck", skin: "#f1c9a8", hair: "#5a3b22", suit: "#2c3240", accent: "#2a5bd7", style: 5, glasses: true, outfit: "shirt", voice: 4 },
    { name: "Celeste Ono", role: "nv.role.analyst" as Key, gender: "f", neural: "af_nicole", skin: "#efd0b0", hair: "#1c1410", suit: "#3b2d5c", accent: "#9fb6ff", style: 2, voice: 2 },
  ],
  alert: [
    { name: "Brett Calloway", role: "nv.role.anchor" as Key, gender: "m", neural: "am_eric", skin: "#efc4a0", hair: "#c9a15a", suit: "#101a3a", accent: "#d71920", style: 1, voice: 5 },
    { name: "Dana Pruitt", role: "nv.role.decision" as Key, gender: "f", neural: "af_sarah", skin: "#f3cfb0", hair: "#e3c27a", suit: "#7a0f17", accent: "#d71920", style: 2, voice: 0 },
    { name: "Tammy Rourke", role: "nv.role.contributor" as Key, gender: "f", neural: "af_kore", skin: "#f0c09a", hair: "#f0d48a", suit: "#c8102e", accent: "#ffffff", style: 2, voice: 6 },
  ],
  public: [
    { name: "Hugh Ashcombe", role: "nv.role.presenter" as Key, gender: "m", neural: "bm_george", dialect: "gb", skin: "#efcfb4", hair: "#cfcfcf", suit: "#2a2a30", accent: "#e1001a", style: 1, glasses: true, voice: 7 },
    { name: "Ann Fairley", role: "nv.role.psephologist" as Key, gender: "f", neural: "bf_emma", dialect: "gb", skin: "#f2d2b8", hair: "#8a8a8a", suit: "#344a5e", accent: "#e1001a", style: 0, glasses: true, voice: 8 },
    { name: "Nick Pemberton", role: "nv.role.editor" as Key, gender: "m", neural: "bm_fable", dialect: "gb", skin: "#e9c09e", hair: "#3a2a1c", suit: "#1f2a38", accent: "#e1001a", style: 1, voice: 1 },
  ],
  central: [{ name: "Pak Hyang-ok", role: "nv.role.announcer" as Key, gender: "f", neural: "af_aoede", skin: "#f1d1b5", hair: "#120c0a", suit: "#f7a1c4", accent: "#c8102e", style: 3, outfit: "hanbok", voice: 9 }],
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
  const hanbok = m.outfit === "hanbok" && g === "m";
  return { ...m, gender: g, style, outfit: hanbok ? "suit" : m.outfit, suit: hanbok ? "#1d2433" : m.suit, accent: hanbok ? "#c8102e" : m.accent };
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
