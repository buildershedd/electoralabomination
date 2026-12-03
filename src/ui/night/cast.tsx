// The fictional election-night teams. Each broadcast look has its own people, with their own manners
// and leanings: the studio's anchor, data desk and analyst; the big board's map obsessive; the alert
// desk's anchor and partisan contributor; the public broadcaster's understated presenter and
// psephologist; the central broadcaster's lone announcer in pink; and the three young men who run the
// stream, known only by their usernames (no webcams). Slot 0 is the anchor, slot 1 is whoever works the wall, slot 2 the analyst. They are drawn on
// the canvas by cv/people.ts.
import type { Key } from "../../i18n/core.ts";
import type { LookId } from "./looks.ts";

export type Outfit = "suit" | "hanbok" | "hoodie" | "tee" | "shirt";
export interface Member {
  name: string;
  role: Key;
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
  { name: "Marion Vale", role: "nd.role0" as Key, skin: "#e3b48f", hair: "#3b2418", suit: "#1d2944", accent: "#c8102e", style: 0, glasses: false, voice: 0 },
  { name: "Theo Okafor", role: "nd.role1" as Key, skin: "#8a5636", hair: "#151515", suit: "#363b47", accent: "#2f7de1", style: 1, glasses: true, voice: 1 },
  { name: "Rosa Lindqvist", role: "nd.role2" as Key, skin: "#f0c8a4", hair: "#d9b46a", suit: "#5f1f33", accent: "#f2c94c", style: 2, voice: 2 },
];

export const CREWS: Record<LookId, Member[]> = {
  studio: CAST,
  board: [
    { name: "Grant Whitfield", role: "nv.role.anchor" as Key, skin: "#e8bf9c", hair: "#9a9a9a", suit: "#17213d", accent: "#2a5bd7", style: 1, voice: 3 },
    { name: "Danny Kessler", role: "nv.role.board" as Key, skin: "#f1c9a8", hair: "#5a3b22", suit: "#2c3240", accent: "#2a5bd7", style: 5, glasses: true, outfit: "shirt", voice: 4 },
    { name: "Celeste Ono", role: "nv.role.analyst" as Key, skin: "#efd0b0", hair: "#1c1410", suit: "#3b2d5c", accent: "#9fb6ff", style: 2, voice: 2 },
  ],
  alert: [
    { name: "Brett Calloway", role: "nv.role.anchor" as Key, skin: "#efc4a0", hair: "#c9a15a", suit: "#101a3a", accent: "#d71920", style: 1, voice: 5 },
    { name: "Dana Pruitt", role: "nv.role.decision" as Key, skin: "#f3cfb0", hair: "#e3c27a", suit: "#7a0f17", accent: "#d71920", style: 2, voice: 0 },
    { name: "Tammy Rourke", role: "nv.role.contributor" as Key, skin: "#f0c09a", hair: "#f0d48a", suit: "#c8102e", accent: "#ffffff", style: 2, voice: 6 },
  ],
  public: [
    { name: "Hugh Ashcombe", role: "nv.role.presenter" as Key, skin: "#efcfb4", hair: "#cfcfcf", suit: "#2a2a30", accent: "#e1001a", style: 1, glasses: true, voice: 7 },
    { name: "Ann Fairley", role: "nv.role.psephologist" as Key, skin: "#f2d2b8", hair: "#8a8a8a", suit: "#344a5e", accent: "#e1001a", style: 0, glasses: true, voice: 8 },
    { name: "Nick Pemberton", role: "nv.role.editor" as Key, skin: "#e9c09e", hair: "#3a2a1c", suit: "#1f2a38", accent: "#e1001a", style: 1, voice: 1 },
  ],
  central: [{ name: "Pak Hyang-ok", role: "nv.role.announcer" as Key, skin: "#f1d1b5", hair: "#120c0a", suit: "#f7a1c4", accent: "#c8102e", style: 3, outfit: "hanbok", voice: 9 }],
  neon: [
    { name: "jaxxed", role: "nv.role.host" as Key, skin: "#f2c6a2", hair: "#7a4a22", suit: "#2b2b2b", accent: "#ff3fa4", style: 4, outfit: "hoodie", voice: 10 },
    { name: "turbotanner", role: "nv.role.cohost" as Key, skin: "#e9b98f", hair: "#3a2a1a", suit: "#2a4d7a", accent: "#46e0ff", style: 1, outfit: "tee", voice: 11 },
    { name: "dustymaps", role: "nv.role.mapguy" as Key, skin: "#d9a47c", hair: "#2a1a10", suit: "#3c5a3a", accent: "#ffd23f", style: 5, outfit: "tee", glasses: true, voice: 12 },
  ],
};

/** who says a line in a look (the central broadcaster has one announcer for everything) */
export function member(look: LookId, who: number): Member {
  const c = CREWS[look] ?? CAST;
  return c[who] ?? c[0];
}
export type Look = Member;
export type Pose = "idle" | "point" | "tap" | "shock" | "cheer" | "spin" | "faint" | "sweat";
