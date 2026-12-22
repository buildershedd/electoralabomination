// The studio for the canvas picture: the set (sets.ts says what each broadcast's looks like), the wall
// someone works, the map on the floor, the presenter who stands and the ones at the desk, placed with
// the 3D helpers.
import { fmt, num, pct, t } from "../../../i18n/core.ts";
import type { ContestNow } from "../../../engine/night.ts";
import { leadPair } from "../../nightScript.ts";
import { member, type Pose } from "../cast.tsx";
import { DARK_MAP, drawNation, drawState, MAP_H, MAP_W, mapped, nightBox, nightFit, silhouette, type MapPal } from "../maps.ts";
import type { Plan, Scene, Shot } from "../plan.ts";
import { DESIGNS, type Design, type Kit } from "./sets.ts";
import { alpha, avatar, lin, mix, pc, picture, rad, rr, text, type Fonts } from "./draw.ts";
import { ARMS, bust, deskArms, photoFigure, setLamps, theo, type Arms, type FaceState } from "./people.ts";
import { apply, bezier, chain, clamp01, easeOut, faceOn, lerp, plane, project, quad, RX, RY, RZ, S, T, type M, type View } from "./three.ts";

const camEase = bezier(0.65, 0, 0.25, 1);
const armEase = bezier(0.3, 1.4, 0.5, 1);
/** the swingometer's scale, in points of lead either way */
const DIAL = 0.15;
/** a seated presenter's picture (300×350) at the size of the ones who stand */
const SEATED = 0.74;
/** and the one who stands, against 340×718 */
const STANDING = 1.1;
const ICE_MAP: MapPal = { bg: "#dfeaff", grey: "#c3d2ea", open: "#dbe6f7", line: "#ffffff", line2: "rgba(20,50,120,0.5)", close: "#0a1a4a" };
/** the foot of the floor's map, under the caption when the camera is over it */
const FOOT = 0.12;
const VIEW: View = { d: 1300, cx: 960, cy: 540 };

interface Tex {
  c: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  w: number;
  h: number;
}
function tex(w: number, h: number, k: number, old?: Tex): Tex {
  const pw = Math.max(1, Math.round(w * k)), ph = Math.max(1, Math.round(h * k));
  const c = old && old.c.width === pw && old.c.height === ph ? old.c : document.createElement("canvas");
  c.width = pw;
  c.height = ph;
  const g = c.getContext("2d")!;
  g.setTransform(pw / w, 0, 0, ph / h, 0, 0);
  return { c, g, w, h };
}

export interface Pictures {
  /** the uploaded presidential candidate's picture for a party, if any */
  pic: (j: number) => string | undefined;
  /** the presidential candidate's typed name for a party */
  name: (j: number) => string;
  /** the uploaded network logo */
  logo?: string;
  /** a presenter's uploaded picture (0 anchor, 1 Theo, 2 analyst), used as the head or the whole figure */
  person: (who: number) => { src: string; mode: "head" | "figure" } | null;
}

/** a presenter's picture once it has loaded */
export function personPhoto(pics: Pictures, who: number, mode: "head" | "figure") {
  const p = pics.person(who);
  return p && p.mode === mode ? picture(p.src) : null;
}

export class StudioPainter {
  private d: Design;
  private kit: Kit;
  private cam: { from: number[]; to: number[]; start: number; shot: Shot };
  private arm: { from: Arms; to: Arms; start: number } = { from: ARMS.idle, to: ARMS.idle, start: -9 };
  private pose: { key: string; start: number } = { key: "", start: 0 };
  private floorTex: Tex | null = null;
  private wallTex: Tex | null = null;
  private wallKey = "";
  private mapTex: Tex | null = null;
  private mapKey = "";
  private bwTex: Tex | null = null;
  private bwKey = "";
  private bwTextTex: Tex | null = null;
  private deskFront: { key: string; parts: Tex[] } | null = null;
  private marker: Tex | null = null;
  private markKey = "";
  private markAt = -9;
  private swingTex: Tex | null = null;
  private swingKey = "";
  private needle = { from: 0, to: 0, at: -9 };
  private stateMap: Tex | null = null;
  private stateKey = "";
  private fm: Tex | null = null;
  private fmPrev: Tex | null = null;
  private fmKey = "";
  private fmAt = -9;
  private fmLastDraw = -9;
  private rises = new Map<string, number>();
  private sil = new Map<string, HTMLCanvasElement>();

  constructor(
    private sc: Scene,
    private f: Fonts,
    private pics: Pictures,
    /** texture detail: texture pixels per picture pixel */
    private k: number,
    private lite: boolean,
    /** live pictures throttle the map redraw; a pre-render draws every minute */
    private live: boolean,
  ) {
    this.d = DESIGNS[sc.look.id] ?? DESIGNS.studio;
    this.kit = { f, sc, lite };
    this.cam = { from: this.d.cams.wide, to: this.d.cams.wide, start: -9, shot: "wide" };
  }

  reset() {
    this.cam = { from: this.cam.to, to: this.cam.to, start: -9, shot: this.cam.shot };
    this.rises.clear();
    this.fmKey = "";
    this.fmPrev = null;
  }

  private camAt(shot: Shot, now: number): number[] {
    if (shot !== this.cam.shot) {
      const cur = this.camNow(now);
      this.cam = { from: cur, to: this.d.cams[shot], start: now, shot };
    }
    return this.camNow(now);
  }
  private camNow(now: number) {
    const e = camEase(clamp01((now - this.cam.start) / 1.5));
    return this.cam.from.map((v, i) => lerp(v, this.cam.to[i], e));
  }

  /** draw the studio for one frame; `now` is the picture clock in seconds */
  draw(g: CanvasRenderingContext2D, p: Plan, now: number) {
    const c = this.camAt(p.shot, now);
    let world = chain(T(0, 0, c[5]), RX(c[3]), RY(c[4]), T(-c[0], -c[1], -c[2]));
    if (!this.lite) {
      // the slow sway of a camera on a crane
      const ph = ((now % 16) / 16) * 2;
      const e = ph < 1 ? (1 - Math.cos(Math.PI * ph)) / 2 : (1 - Math.cos(Math.PI * (2 - ph))) / 2;
      world = chain(world, RY(lerp(-0.7, 0.7, e)), T(0, lerp(0, -6, e), 0));
    }
    setLamps(...this.d.lamps);
    this.room(g, world, p, now);
    if (!this.lite) {
      if (this.d.columns) this.pylons(g, world, now);
      if (this.d.beams) this.beams(g, world, p, now);
    }
    if (this.d.wall.kind === "swing") this.swingWall(g, world, p, now);
    else this.magicWall(g, world, p, now);
    this.floorMap(g, world, p, now);
    if (this.d.towers) this.towers(g, world, p, now);
    this.desk(g, world, p, now);
    // (over the map the camera would see only his legs, standing on it)
    if (this.d.stand && !(p.shot === "floor" && now - this.cam.start > 0.9)) this.theo(g, world, p, now);
    setLamps();
    if (p.alarm) {
      const a = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin((now / 0.8) * Math.PI));
      g.save();
      g.globalAlpha = a;
      g.fillStyle = rad(g, 960, 540, 1100, [[0.35, "rgba(255,0,0,0)"], [1, "rgba(255,0,0,0.5)"]]);
      g.fillRect(0, 0, 1920, 1080);
      g.restore();
    }
  }

  // ── the set ────────────────────────────────────────────────────────────────
  /** the wall, its reflection, and the floor over that */
  private room(g: CanvasRenderingContext2D, world: M, p: Plan, now: number) {
    const D = this.d;
    if (!this.floorTex) {
      const F = (this.floorTex = tex(1950, 950, Math.min(0.6, this.k)));
      D.floor(F.g, this.kit);
    }
    const [A, B] = leadPair(this.sc.night);
    const key = `${p.now.ev[A]}|${p.now.ev[B]}`;
    if (!this.bwTex) {
      this.bwTex = tex(2200, 750, Math.min(0.8, this.k));
      D.back(this.bwTex.g, this.kit);
    }
    if (!this.bwTextTex || key !== this.bwKey) {
      this.bwKey = key;
      this.bwTextTex = tex(2200, 750, Math.min(0.8, this.k), this.bwTextTex ?? undefined);
      this.bwTextTex.g.clearRect(0, 0, 2200, 750);
      D.count(this.bwTextTex.g, this.kit, p);
    }
    const wall = (m: M, mirrored: boolean) => {
      g.save();
      if (faceOn(g, VIEW, m, 2200, 750)) {
        g.drawImage(this.bwTex!.c, 0, 0, 2200, 750);
        if (!mirrored && D.motion) {
          g.save();
          g.beginPath();
          g.rect(0, 0, 2200, 750);
          g.clip();
          D.motion(g, this.kit, now, p);
          g.restore();
        }
        g.drawImage(this.bwTextTex!.c, 0, 0, 2200, 750);
      }
      g.restore();
    };
    const high = -300;
    if (!this.lite) wall(chain(world, T(300, 720 - high, -1800), S(2, -2, 2)), true);
    const m = chain(world, T(250, 360, -950), RX(90), S(2, 2, 2));
    plane(g, VIEW, m, 1950, 950, this.floorTex.c, this.floorTex.c.width, this.floorTex.c.height, 16, this.lite ? 1 : D.floorAlpha);
    // rings of light laid in the floor
    for (const [cx, cz, r0, c, lw] of D.rings ?? []) {
      g.beginPath();
      let on = false;
      for (let i = 0; i <= 90; i++) {
        const q = (i / 90) * Math.PI * 2;
        const v = project(VIEW, apply(world, cx + Math.cos(q) * r0, 359, cz + Math.sin(q) * r0));
        if (!v) {
          on = false;
          continue;
        }
        if (on) g.lineTo(...v);
        else g.moveTo(...v);
        on = true;
      }
      g.lineJoin = "round";
      if (!this.lite && lw > 5) {
        g.strokeStyle = alpha(c, 0.16);
        g.lineWidth = lw * 3.4;
        g.stroke();
      }
      g.strokeStyle = c;
      g.lineWidth = lw;
      g.stroke();
    }
    wall(chain(world, T(300, high, -1800), S(2, 2, 2)), false);
  }

  private pylons(g: CanvasRenderingContext2D, world: M, now: number) {
    for (const [x, ry] of [[-1450, 25], [2050, -25]] as const) {
      const m = chain(world, T(0, -190, 0), T(x, 0, -1300), RY(ry));
      const q = quad(VIEW, m, 84, 1100);
      if (!q) continue;
      g.save();
      g.beginPath();
      q.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
      g.closePath();
      g.lineJoin = "round";
      g.lineWidth = 40;
      g.strokeStyle = alpha(this.sc.accent, 0.08);
      g.stroke();
      g.fillStyle = "#070b17";
      g.fill();
      g.restore();
      const ch = (1100 - 24 - 13 * 10) / 14;
      for (let i = 0; i < 14; i++) {
        const ph = (((now + i * 0.37) % 1.8) / 1.8) * 2;
        const o = 0.15 + 0.85 * (ph < 1 ? (1 - Math.cos(Math.PI * ph)) / 2 : (1 - Math.cos(Math.PI * (2 - ph))) / 2);
        const cell = chain(m, T(0, -550 + 12 + ch / 2 + i * (ch + 10), 0));
        const cq = quad(VIEW, cell, 62, ch);
        if (!cq) continue;
        g.beginPath();
        cq.forEach(([a, b], k) => (k ? g.lineTo(a, b) : g.moveTo(a, b)));
        g.closePath();
        g.globalAlpha = o;
        g.fillStyle = lin(g, cq[0][0], cq[0][1], cq[1][0], cq[1][1], [[0, this.sc.accent], [0.5, "#ffffff"], [1, this.sc.accent]]);
        g.fill();
        g.globalAlpha = 1;
      }
    }
  }

  private beams(g: CanvasRenderingContext2D, world: M, p: Plan, now: number) {
    const durs = [6, 7.4, 5.2, 8.1, 6.6], delays = [0, -3, -1, -5, -2];
    [-1500, -700, 300, 1200, 2000].forEach((x, i) => {
      const cyc = (now - delays[i]) / durs[i];
      const ph = cyc % 2;
      const e = ph < 1 ? (1 - Math.cos(Math.PI * ph)) / 2 : (1 - Math.cos(Math.PI * (2 - ph))) / 2;
      const ang = lerp(-16, 16, e);
      const m = chain(world, T(0, -1140, 0), T(x, 0, -1500), RZ(ang), T(0, 750, 0));
      const q = quad(VIEW, m, 300, 1500);
      if (!q) return;
      const [tl, tr, br, bl] = q;
      const P = (a: [number, number], b: [number, number], f: number): [number, number] => [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];
      const t0 = P(tl, tr, 0.44), t1 = P(tl, tr, 0.56);
      const bc = p.winColor ?? (p.alarm ? "#ff2a2a" : i % 2 ? "rgba(120,170,255,0.55)" : "rgba(255,255,255,0.45)");
      g.save();
      g.globalAlpha = p.alarm ? 0.6 : 0.35;
      g.beginPath();
      g.moveTo(...t0);
      g.lineTo(...t1);
      g.lineTo(...br);
      g.lineTo(...bl);
      g.closePath();
      const top = P(t0, t1, 0.5), bot = P(bl, br, 0.5);
      g.fillStyle = lin(g, top[0], top[1], bot[0], bot[1], [[0, bc], [0.88, alpha(bc, 0)]]);
      g.fill();
      g.restore();
    });
  }

  // ── the map on the floor ───────────────────────────────────────────────────
  private floorMap(g: CanvasRenderingContext2D, world: M, p: Plan, now: number) {
    const { night, counties, settings } = this.sc;
    const key = `${p.minute}`;
    // a live picture redraws the map at most four times a second (it's the costly part); the new
    // map fades in over the old one
    if (key !== this.fmKey && (!this.live || now - this.fmLastDraw > 0.25 || !this.fm)) {
      this.fmKey = key;
      this.fmLastDraw = now;
      const k = Math.min(1.2, this.k * 1.1);
      const old = this.fmPrev;
      this.fmPrev = this.fm;
      this.fm = tex(MAP_W, MAP_H, k, old ?? undefined);
      this.fm.g.setTransform(1, 0, 0, 1, 0, 0);
      this.fm.g.clearRect(0, 0, this.fm.c.width, this.fm.c.height);
      drawNation(this.fm.g, this.fm.c.width, this.fm.c.height, night, p.now, counties, settings, this.d.map.kind === "ice" ? ICE_MAP : DARK_MAP, FOOT);
      this.fmAt = now;
    }
    const ice = this.d.map.kind === "ice";
    const m = chain(world, T(...this.d.map.at), RX(90), S(this.d.map.s, this.d.map.s, this.d.map.s));
    // the frame under the map
    const q = quad(VIEW, chain(m, T(0, 0, -2)), 1342, 812);
    if (q) {
      g.save();
      g.beginPath();
      q.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
      g.closePath();
      g.fillStyle = ice ? "#eef5ff" : "rgba(4,8,20,0.85)";
      g.fill();
      if (ice) this.rink(g, m, q);
      if (!this.lite && !ice) {
        g.lineJoin = "round";
        for (const [w2, a2] of [[40, 0.06], [22, 0.1], [10, 0.16]] as const) {
          g.lineWidth = w2;
          g.strokeStyle = alpha(this.sc.accent, a2);
          g.stroke();
        }
      }
      if (!ice) {
        g.lineWidth = 4;
        g.strokeStyle = alpha(this.sc.accent, 0.7);
        g.stroke();
      }
      g.restore();
    }
    const fade = clamp01((now - this.fmAt) / 0.35);
    if (this.fmPrev && fade < 1) plane(g, VIEW, m, MAP_W, MAP_H, this.fmPrev.c, this.fmPrev.c.width, this.fmPrev.c.height, this.lite ? 14 : 26);
    if (this.fm) plane(g, VIEW, m, MAP_W, MAP_H, this.fm.c, this.fm.c.width, this.fm.c.height, this.lite ? 14 : 26, this.fmPrev ? fade : 1);
    // states just projected stand up out of the map
    const recent = p.now.contests.filter((x) => x.c.major && x.c.callAt !== null && p.minute >= x.c.callAt && p.minute - x.c.callAt < 5 && mapped(x.c.place, settings));
    if (!recent.length) return;
    const { s, ox, oy } = nightFit(MAP_W, MAP_H, settings, FOOT);
    for (const x of recent) {
      const b = nightBox(x.c.place, settings);
      if (!b) continue;
      if (!this.rises.has(x.c.id)) this.rises.set(x.c.id, now);
      const age = now - this.rises.get(x.c.id)!;
      const col = pc(night.parties[x.c.winner]);
      const sk = `${x.c.place}|${col}`;
      let sil = this.sil.get(sk);
      if (!sil) {
        const raw = silhouette(x.c.place, col, 300, settings);
        if (!raw) continue;
        sil = document.createElement("canvas");
        sil.width = raw.width + 40;
        sil.height = raw.height + 40;
        const sg = sil.getContext("2d")!;
        sg.shadowColor = "#fff";
        sg.shadowBlur = 14;
        sg.drawImage(raw, 20, 20);
        this.sil.set(sk, sil);
      }
      const w = Math.max(8, (b[2] - b[0]) * s) + 8, h = Math.max(8, (b[3] - b[1]) * s) + 8;
      const left = ox + b[0] * s - 4, top = oy + b[1] * s - 4;
      // nb-rise: lift, grow, then stand up (overshoot easing)
      const u = clamp01(age / 1.3);
      const e = bezier(0.2, 1.4, 0.4, 1)(u);
      let z: number, sc: number, rx: number, op: number;
      if (e < 0.35) {
        const f = e / 0.35;
        z = 50 * f;
        sc = 1 + 0.15 * f;
        rx = 0;
        op = 0.3 + 0.7 * f;
      } else {
        const f = (e - 0.35) / 0.65;
        z = lerp(50, 24, f);
        sc = lerp(1.15, 1.5, f);
        rx = -78 * f;
        op = 1;
      }
      const mr = chain(m, T(left + w / 2 - MAP_W / 2, top + h / 2 - MAP_H / 2, 0), T(0, h / 2, 0), T(0, 0, z), RX(rx), S(sc, sc, sc), T(0, -h / 2, 0));
      // the glow canvas has a 20px margin around the drawing
      const mw = (w * sil.width) / (sil.width - 40), mh = (h * sil.height) / (sil.height - 40);
      plane(g, VIEW, mr, mw, mh, sil, sil.width, sil.height, 6, Math.min(1, op));
    }
    for (const id of [...this.rises.keys()]) if (!recent.some((x) => x.c.id === id)) this.rises.delete(id);
  }

  /** the ice: skate marks, a pale sheen, and a board round it */
  private rink(g: CanvasRenderingContext2D, m: M, q: [number, number][]) {
    g.save();
    g.clip();
    const at = (x: number, y: number) => project(VIEW, apply(m, x, y)) ?? [0, 0];
    g.strokeStyle = "rgba(120,160,220,0.2)";
    g.lineWidth = 1.4;
    let s = 5;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 34; i++) {
      const x = (r() - 0.5) * 1300, y = (r() - 0.5) * 780;
      const [a, b] = at(x, y), [c, d] = at(x + 90 + r() * 160, y + (r() - 0.5) * 90), [e, f] = at(x + 220 + r() * 160, y + (r() - 0.5) * 60);
      g.beginPath();
      g.moveTo(a, b);
      g.quadraticCurveTo(c, d, e, f);
      g.stroke();
    }
    g.fillStyle = lin(g, q[0][0], q[0][1], q[2][0], q[2][1], [[0, "rgba(255,255,255,0.75)"], [0.45, "rgba(200,222,255,0)"], [1, "rgba(140,180,240,0.4)"]]);
    g.fillRect(-200, -200, 2400, 1500);
    g.restore();
    g.beginPath();
    q.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
    g.closePath();
    g.lineJoin = "round";
    g.lineWidth = 13;
    g.strokeStyle = "#1c49b8";
    g.stroke();
    g.lineWidth = 4;
    g.strokeStyle = "#ffffff";
    g.stroke();
  }

  /** two towers of votes climbing to the line (the public broadcaster's floor) */
  private towers(g: CanvasRenderingContext2D, world: M, p: Plan, now: number) {
    const { night } = this.sc;
    const [A, B] = leadPair(night);
    const [cx, z] = this.d.towers!;
    // they come up out of the floor when the camera looks at it, and sink again after
    const want = this.cam.shot === "floor" ? 1 : 0;
    if (this.rise.to !== want) this.rise = { from: lerp(this.rise.from, this.rise.to, easeOut(clamp01((now - this.rise.at) / 1.4))), to: want, at: now };
    const rise = lerp(this.rise.from, this.rise.to, easeOut(clamp01((now - this.rise.at) / 1.4)));
    if (rise < 0.01) return;
    const top = 620 * rise; // the majority's height
    const face = (m: M, w: number, h: number, fill: string | CanvasGradient) => {
      const q = quad(VIEW, m, w, h);
      if (!q) return;
      g.beginPath();
      q.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
      g.closePath();
      g.fillStyle = fill;
      g.fill();
    };
    const d0 = 170;
    const tops: [number, number, number][] = [];
    [A, B].forEach((j, i) => {
      const v = this.climb[i];
      const goal = Math.min(1.25, p.now.ev[j] / night.majority);
      if (v.to !== goal) this.climb[i] = { from: lerp(v.from, v.to, easeOut(clamp01((now - v.at) / 1.1))), to: goal, at: now };
      const c = this.climb[i];
      const h = Math.max(6, top * lerp(c.from, c.to, easeOut(clamp01((now - c.at) / 1.1))));
      const x = cx + (i ? 1 : -1) * 190;
      const col = pc(night.parties[j]);
      const w = 210, d = d0;
      const side = i ? -1 : 1; // the side that faces the middle
      face(chain(world, T(x + (side * w) / 2, 360 - h / 2, z), RY(90 * side)), d, h, mix(col, "#000000", 0.42));
      const q = quad(VIEW, chain(world, T(x, 360 - h / 2, z + d / 2)), w, h);
      if (q) face(chain(world, T(x, 360 - h / 2, z + d / 2)), w, h, lin(g, q[0][0], q[0][1], q[3][0], q[3][1], [[0, mix(col, "#ffffff", 0.16)], [1, mix(col, "#000000", 0.24)]]));
      // storeys, so its height can be read
      g.strokeStyle = "rgba(0,0,0,0.22)";
      g.lineWidth = 1.5;
      for (let y = top / 9; y < h; y += top / 9) {
        const a = project(VIEW, apply(world, x - w / 2, 360 - y, z + d / 2)), b = project(VIEW, apply(world, x + w / 2, 360 - y, z + d / 2));
        if (!a || !b) continue;
        g.beginPath();
        g.moveTo(...a);
        g.lineTo(...b);
        g.stroke();
      }
      face(chain(world, T(x, 360 - h, z), RX(90)), w, d, mix(col, "#ffffff", 0.42));
      tops.push([x, h, p.now.ev[j]]);
    });
    // the line: a pane of light at the majority
    const l = quad(VIEW, chain(world, T(cx, 360 - top, z), RX(90)), 820, 260);
    if (l) {
      g.beginPath();
      l.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
      g.closePath();
      g.fillStyle = "rgba(255,255,255,0.13)";
      g.fill();
      g.strokeStyle = "#ffffff";
      g.lineWidth = 2.5;
      g.stroke();
    }
    g.save();
    if (faceOn(g, VIEW, chain(world, T(cx, 360 - top - 34, z + 130)), 820, 60)) {
      g.fillStyle = "#e1001a";
      g.fillRect(800, 0, 320, 56);
      text(g, this.f, t("nb.toWin", { n: night.majority }), 960, 41, { size: 34, weight: 700, head: true, align: "center", max: 300 });
    }
    g.restore();
    // each tower's count, over the line's label when they meet
    for (const [x, h, n] of tops) {
      g.save();
      if (faceOn(g, VIEW, chain(world, T(x, 360 - h - 62, z + d0 / 2 + 60)), 260, 110)) text(g, this.f, fmt(n), 130, 98, { size: 108, weight: 700, head: true, align: "center", shadow: { c: "rgba(0,0,0,0.6)", blur: 10 } });
      g.restore();
    }
  }
  private rise = { from: 0, to: 0, at: -9 };
  private climb = [{ from: 0, to: 0, at: -9 }, { from: 0, to: 0, at: -9 }];

  // ── the swingometer ────────────────────────────────────────────────────────
  /** Each place sits on the dial at the national lead that would tip it, so the needle's side of a tile
   *  is the side it falls to on an even swing. A tile lights up when its place is called. */
  private swingWall(g: CanvasRenderingContext2D, world: M, p: Plan, now: number) {
    const { night } = this.sc;
    const W = this.d.wall;
    const [A, B] = leadPair(night);
    const called = p.now.contests.filter((x) => x.status === "called").length;
    const key = `${called}`;
    if (!this.swingTex || key !== this.swingKey) {
      this.swingKey = key;
      this.swingTex = tex(1500, 860, Math.min(1, this.k), this.swingTex ?? undefined);
      this.paintSwing(this.swingTex.g, p);
    }
    const m = chain(world, T(...W.at), RY(W.ry), S(W.s, W.s, W.s));
    plane(g, VIEW, m, 1500, 860, this.swingTex.c, this.swingTex.c.width, this.swingTex.c.height, 30);
    // the needle
    const a = p.now.popular[A] ?? 0, b = p.now.popular[B] ?? 0;
    const lead = a + b > 0 ? (b - a) / (a + b) : 0;
    const goal = Math.max(-1, Math.min(1, lead / DIAL));
    const nd = this.needle;
    const cur = lerp(nd.from, nd.to, easeOut(clamp01((now - nd.at) / 1.6)));
    if (nd.to !== goal) this.needle = { from: cur, to: goal, at: now };
    const ang = (cur * 80 * Math.PI) / 180 + Math.sin(now * 2.1) * 0.004;
    const pt = (r: number, off: number) => project(VIEW, apply(m, Math.sin(ang) * r + Math.cos(ang) * off, 330 - Math.cos(ang) * r + Math.sin(ang) * off, 6));
    const tip = pt(690, 0), l = pt(40, -13), q = pt(40, 13), hub = pt(0, 0), edge = pt(0, 34);
    if (!tip || !l || !q || !hub || !edge) return;
    g.save();
    g.shadowColor = "rgba(0,0,0,0.5)";
    g.shadowBlur = this.lite ? 0 : 14;
    g.shadowOffsetX = 8;
    g.shadowOffsetY = 10;
    g.beginPath();
    g.moveTo(...tip);
    g.lineTo(...q);
    g.lineTo(...l);
    g.closePath();
    g.fillStyle = "#ffffff";
    g.fill();
    g.beginPath();
    g.arc(hub[0], hub[1], Math.hypot(edge[0] - hub[0], edge[1] - hub[1]) * 1.2, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  private paintSwing(x: CanvasRenderingContext2D, p: Plan) {
    const { night, names } = this.sc;
    const f = this.f;
    const [A, B] = leadPair(night);
    const cx = 750, cy = 760, R = 700, r0 = 236;
    x.clearRect(0, 0, 1500, 860);
    const ring = (from: number, to: number, ro: number, ri: number, c: string | CanvasGradient) => {
      x.beginPath();
      x.arc(cx, cy, ro, from, to);
      x.arc(cx, cy, ri, to, from, true);
      x.closePath();
      x.fillStyle = c;
      x.fill();
    };
    const up = -Math.PI / 2, half = (88 * Math.PI) / 180;
    // the rim, then the two halves of glass
    ring(up - half, up + half, R + 14, R, "#ffffff");
    const glass = (c: string) => rad(x, cx, cy, R, [[0.3, alpha(mix(c, "#000000", 0.55), 0.95)], [0.75, alpha(mix(c, "#000000", 0.28), 0.95)], [1, alpha(c, 0.98)]]);
    ring(up - half, up, R, r0, glass(pc(night.parties[A])));
    ring(up, up + half, R, r0, glass(pc(night.parties[B])));
    ring(up - half, up + half, r0, r0 - 10, "#ffffff");
    ring(up - half, up + half, r0 - 10, 0, "rgba(16,6,12,0.94)");
    // the scale: points of lead
    for (let d = -DIAL * 100; d <= DIAL * 100 + 0.01; d += 1) {
      const q = up + ((d / (DIAL * 100)) * 80 * Math.PI) / 180;
      const big = Math.round(d) % 5 === 0;
      x.strokeStyle = `rgba(255,255,255,${big ? 0.95 : 0.4})`;
      x.lineWidth = big ? 4 : 2;
      x.beginPath();
      x.moveTo(cx + Math.cos(q) * (R - (big ? 34 : 18)), cy + Math.sin(q) * (R - (big ? 34 : 18)));
      x.lineTo(cx + Math.cos(q) * R, cy + Math.sin(q) * R);
      x.stroke();
      if (big) {
        x.save();
        x.translate(cx + Math.cos(q) * (R - 58), cy + Math.sin(q) * (R - 58));
        x.rotate(q - up);
        text(x, f, d === 0 ? "0" : `+${fmt(Math.abs(Math.round(d)))}`, 0, 8, { size: 28, weight: 700, head: true, align: "center" });
        x.restore();
      }
    }
    // the places, a tile each, stacked inward from the scale where they'd tip
    const share = (c: number[]) => ((c[A] ?? 0) + (c[B] ?? 0) > 0 ? ((c[B] ?? 0) - (c[A] ?? 0)) / ((c[A] ?? 0) + (c[B] ?? 0)) : 0);
    const majors = p.now.contests.filter((c) => c.c.major);
    const votes = majors.reduce((q, c) => q + c.c.turnout, 0) || 1;
    const nat = majors.reduce((q, c) => q + share(c.c.base) * c.c.turnout, 0) / votes;
    const lanes = new Map<number, number>();
    const step = 3.4; // degrees a lane
    for (const c of [...majors].sort((a, b) => b.c.ev - a.c.ev)) {
      const tip = (nat - share(c.c.base)) / DIAL;
      if (Math.abs(tip) > 1) continue;
      const lane = Math.round((tip * 80) / step);
      const n = lanes.get(lane) ?? 0;
      lanes.set(lane, n + 1);
      const rr0 = R - 104 - n * 37;
      if (rr0 < r0 + 26) continue;
      const q = up + (lane * step * Math.PI) / 180;
      const on = c.status === "called" && c.c.winner >= 0;
      x.save();
      x.translate(cx + Math.cos(q) * rr0, cy + Math.sin(q) * rr0);
      x.rotate(q - up);
      x.fillStyle = on ? pc(night.parties[c.c.winner]) : "rgba(255,255,255,0.16)";
      rr(x, -20, -16, 40, 32, 3);
      x.fill();
      x.lineWidth = on ? 2.5 : 1;
      x.strokeStyle = on ? "#ffffff" : "rgba(255,255,255,0.4)";
      x.stroke();
      text(x, f, c.c.place.length > 3 ? c.c.place.slice(2) : c.c.place, 0, 7, { size: 19, weight: 700, head: true, align: "center", color: on ? "#ffffff" : "rgba(255,255,255,0.86)", max: 36 });
      x.restore();
    }
    // whose side is whose, and what this is
    text(x, f, names.screen(A), cx - 470, cy + 54, { size: 36, weight: 700, head: true, align: "center", max: 400 });
    text(x, f, names.screen(B), cx + 470, cy + 54, { size: 36, weight: 700, head: true, align: "center", max: 400 });
    text(x, f, t("nb.swing"), cx, cy - 96, { size: 38, weight: 700, head: true, align: "center", max: 340 });
    const a = p.now.popular[A] ?? 0, b = p.now.popular[B] ?? 0;
    void a;
    void b;
  }

  // ── the magic wall ─────────────────────────────────────────────────────────
  private magicWall(g: CanvasRenderingContext2D, world: M, p: Plan, now: number) {
    const race = p.race;
    const key = `${p.minute}|${race?.c.id ?? ""}`;
    if (!this.wallTex || key !== this.wallKey) {
      this.wallKey = key;
      this.wallTex = tex(1500, 860, Math.min(1, this.k), this.wallTex ?? undefined);
      if (this.d.wall.kind === "touch") this.paintTouch(this.wallTex.g, p, race);
      else this.paintWall(this.wallTex.g, p, race);
    }
    const W = this.d.wall;
    let m = chain(world, T(...W.at), RY(W.ry), S(W.s, W.s, W.s));
    if (p.glitch && p.moment) {
      const age = (p.minute - p.moment.start) * 60;
      void age;
      const st = Math.floor(now / 0.15) % 3;
      const tg = now % 2.25 < 2.25 ? st : 0;
      if (tg === 1) m = chain(m, T(-14, 6, 0));
      else if (tg === 2) m = chain(m, T(12, -4, 0));
    }
    plane(g, VIEW, m, 1500, 860, this.wallTex.c, this.wallTex.c.width, this.wallTex.c.height, 10);
    if (W.kind === "touch" && race && race.r > 0) this.scribble(g, m, race, now);
  }

  /** the marker on the touch wall: a ring round the leader's share, then an arrow from it to the map */
  private scribble(g: CanvasRenderingContext2D, m: M, race: ContestNow, now: number) {
    if (this.markKey !== race.c.id) {
      this.markKey = race.c.id;
      this.markAt = now;
    }
    const age = now - this.markAt;
    const u = clamp01((age - 1.1) / 0.75), v = clamp01((age - 2.1) / 0.6);
    if (u <= 0) return;
    const X = (this.marker = this.marker ?? tex(1500, 860, Math.min(0.8, this.k)));
    if (v < 1 || this.markDone !== race.c.id) {
      this.markDone = v >= 1 ? race.c.id : "";
      const x = X.g;
      x.clearRect(0, 0, 1500, 860);
      x.strokeStyle = "#ffe14a";
      x.lineCap = "round";
      x.lineJoin = "round";
      x.lineWidth = 9;
      const seed = [...race.c.id].reduce((q, c) => q + c.charCodeAt(0), 0);
      x.beginPath();
      const n = 60;
      for (let i = 0; i <= n * u; i++) {
        const q = -2.2 + (i / n) * Math.PI * 2.25;
        const w = 1 + 0.05 * Math.sin(q * 2 + seed) + 0.09 * (i / n);
        const px = 470 + Math.cos(q) * 116 * w, py = 222 + Math.sin(q) * 48 * w;
        if (i) x.lineTo(px, py);
        else x.moveTo(px, py);
      }
      x.stroke();
      if (v > 0) {
        // the arrow, thrown toward the map
        const bend = (seed % 5) * 12;
        const P = (q: number): [number, number] => [(1 - q) ** 2 * 590 + 2 * q * (1 - q) * 668 + q * q * 790, (1 - q) ** 2 * 238 + 2 * q * (1 - q) * (170 - bend) + q * q * (310 + bend)];
        x.beginPath();
        for (let q = 0; q <= v; q += 0.05) x.lineTo(...P(q));
        x.stroke();
        if (v >= 0.98) {
          const [ax, ay] = P(1), [bx, by] = P(0.9);
          const d = Math.atan2(ay - by, ax - bx);
          x.beginPath();
          x.moveTo(ax - Math.cos(d - 0.55) * 42, ay - Math.sin(d - 0.55) * 42);
          x.lineTo(ax, ay);
          x.lineTo(ax - Math.cos(d + 0.6) * 40, ay - Math.sin(d + 0.6) * 40);
          x.stroke();
        }
      }
    }
    plane(g, VIEW, m, 1500, 860, X.c, X.c.width, X.c.height, 6);
  }
  private markDone = "";

  /** the touch wall's own screen: a white name bar, the count down the left, a great county map, tools */
  private paintTouch(x: CanvasRenderingContext2D, p: Plan, race: ContestNow | null) {
    const { night, names, placeName, settings, counties } = this.sc;
    const f = this.f;
    x.clearRect(0, 0, 1500, 860);
    // a slim metal case
    rr(x, 0, 0, 1500, 860, 22);
    x.fillStyle = lin(x, 0, 0, 0, 860, [[0, "#f4f7fc"], [0.05, "#8f9cb8"], [0.5, "#cfd8ea"], [1, "#6f7c98"]]);
    x.fill();
    rr(x, 9, 9, 1482, 842, 15);
    x.fillStyle = lin(x, 0, 0, 1500, 860, [[0, "#12307e"], [0.5, "#0b2260"], [1, "#071640"]]);
    x.fill();
    x.save();
    rr(x, 9, 9, 1482, 842, 15);
    x.clip();
    x.fillStyle = "rgba(170,200,255,0.05)";
    for (let i = 9; i < 1500; i += 48) x.fillRect(i, 90, 1.5, 700);
    for (let i = 90; i < 790; i += 48) x.fillRect(9, i, 1482, 1.5);
    // the name bar
    x.fillStyle = "#ffffff";
    x.fillRect(9, 9, 1482, 88);
    x.fillStyle = "#1d4ec4";
    x.fillRect(9, 97, 1482, 5);
    const right = race ? t("n.ev", { n: race.c.ev }) : t("nb.toWin", { n: night.majority });
    const rw = text(x, f, right, 1462, 66, { size: 34, weight: 800, head: true, color: "#1d4ec4", align: "right" });
    text(x, f, race ? placeName(race.c) : this.sc.title, 36, 74, { size: 62, weight: 900, head: true, color: "#0a1a4a", upper: true, max: 1400 - rw });
    // the count: a big share each, a bar under it
    const [A, B] = leadPair(night);
    const rows: [number, number][] = race
      ? race.shares.map((v, j) => [v, j] as [number, number]).filter(([v]) => v > 0.004).sort((a, b) => b[0] - a[0]).slice(0, 3)
      : [A, B].map((j) => [p.now.counted ? p.now.popular[j] / p.now.counted : 0, j] as [number, number]);
    const called = race?.status === "called" ? race.c.winner : -1;
    if (race && !rows.length) text(x, f, t("nb.waitingFirst"), 40, 190, { size: 32, color: "#c6d4f5", max: 520 });
    rows.forEach(([v, j], i) => {
      const party = night.parties[j];
      const col = pc(party);
      const y = 130 + i * 178;
      x.fillStyle = "rgba(4,12,44,0.55)";
      x.fillRect(32, y, 556, 160);
      x.fillStyle = col;
      x.fillRect(32, y, 10, 160);
      avatar(x, f, 58, y + 20, 92, party, this.pics.name(j), this.pics.pic(j));
      text(x, f, names.screen(j), 166, y + 46, { size: 30, weight: 800, head: true, max: 416 });
      text(x, f, race ? fmt(v * race.votes) : `${t("n.ev", { n: p.now.ev[j] })}`, 166, y + 100, { size: 25, color: "#c6d4f5", max: 176 });
      const pw = text(x, f, "%", 572, y + 118, { size: 34, weight: 800, head: true, align: "right" });
      text(x, f, v > 0 ? num(v * 100, 1) : "—", 570 - pw, y + 118, { size: 74, weight: 900, head: true, align: "right", max: 200 });
      x.fillStyle = "rgba(255,255,255,0.14)";
      x.fillRect(58, y + 134, 514, 12);
      x.fillStyle = col;
      x.fillRect(58, y + 134, 514 * Math.min(1, v), 12);
      if (called === j) {
        x.beginPath();
        x.arc(140, y + 98, 24, 0, Math.PI * 2);
        x.fillStyle = "#1f9d55";
        x.fill();
        text(x, f, "✓", 140, y + 109, { size: 30, weight: 900, align: "center" });
      }
    });
    if (race) {
      const status = race.status === "called" ? t("nb.projected") : race.status === "close" ? t("nb.tooClose") : race.status === "open" ? t("nb.legendOpen") : t("nb.tooEarly");
      const y = 130 + Math.max(1, rows.length) * 178 + 34;
      const pct0 = t("nb.in", { p: pct(race.r * 100, 0) });
      text(x, f, pct0, 32, y, { size: 30, weight: 700, color: "#ffffff" });
      text(x, f, status, 588, y, { size: 26, weight: 800, upper: true, align: "right", color: race.status === "called" ? "#7dffa8" : "#ffe14a", max: 340 });
    }
    // the map, as large as it will go
    const mw = 860, mh = 676;
    if (race && mapped(race.c.place, settings)) {
      const skey = `${race.c.place}|${race.r}|${called}`;
      if (skey !== this.stateKey || !this.stateMap) {
        this.stateKey = skey;
        this.stateMap = tex(mw, mh, Math.min(1.1, this.k * 1.1), this.stateMap ?? undefined);
        const c = this.stateMap.c;
        drawState(this.stateMap.g, c.width, c.height, race.c.place, night, race.r, called, counties, settings);
      }
      x.save();
      x.shadowColor = "rgba(0,4,30,0.7)";
      x.shadowBlur = this.lite ? 0 : 26;
      x.shadowOffsetY = 12;
      x.drawImage(this.stateMap.c, 612, 110, mw, mh);
      x.restore();
    } else if (!race) {
      this.nation(p, mw, mh);
      if (this.mapTex) x.drawImage(this.mapTex.c, 612, 110, mw, mh);
    }
    // the tools along the bottom: a map, counties, a comparison, a pen, back
    x.fillStyle = "rgba(2,8,34,0.72)";
    x.fillRect(9, 790, 1482, 61);
    const icon = [
      () => { x.strokeRect(-13, -10, 26, 20); x.beginPath(); x.moveTo(-4, -10); x.lineTo(-4, 10); x.moveTo(5, -10); x.lineTo(5, 10); x.stroke(); },
      () => { for (const [a, b] of [[-12, -11], [1, -11], [-12, 2], [1, 2]]) x.strokeRect(a, b, 11, 9); },
      () => { x.beginPath(); x.moveTo(-12, 9); x.lineTo(-12, -2); x.moveTo(-3, 9); x.lineTo(-3, -11); x.moveTo(6, 9); x.lineTo(6, -6); x.moveTo(14, 9); x.lineTo(14, 1); x.stroke(); },
      () => { x.beginPath(); x.moveTo(-11, 11); x.lineTo(-7, 1); x.lineTo(7, -13); x.lineTo(13, -7); x.lineTo(-1, 7); x.closePath(); x.stroke(); },
      () => { x.beginPath(); x.arc(2, 1, 10, -2.4, 2); x.stroke(); x.beginPath(); x.moveTo(-10, -12); x.lineTo(-7, -4); x.lineTo(1, -7); x.stroke(); },
      () => { x.beginPath(); x.arc(-2, -2, 9, 0, Math.PI * 2); x.moveTo(5, 5); x.lineTo(13, 13); x.stroke(); },
    ];
    icon.forEach((draw, i) => {
      const on = i === 3;
      const bx = 36 + i * 96;
      rr(x, bx, 797, 84, 46, 8);
      x.fillStyle = on ? "#ffe14a" : "rgba(255,255,255,0.1)";
      x.fill();
      x.save();
      x.translate(bx + 42, 820);
      x.strokeStyle = on ? "#0a1a4a" : "#dce8ff";
      x.lineWidth = 3;
      x.lineJoin = "round";
      draw();
      x.restore();
    });
    // light falling across the glass
    x.fillStyle = lin(x, 0, 0, 1500, 800, [[0.28, "rgba(255,255,255,0)"], [0.36, "rgba(255,255,255,0.07)"], [0.42, "rgba(255,255,255,0.02)"], [0.5, "rgba(255,255,255,0.05)"], [0.54, "rgba(255,255,255,0)"]]);
    x.fillRect(0, 0, 1500, 860);
    x.restore();
  }
  /** the national map for the wall, kept until the minute changes */
  private nation(p: Plan, w: number, h: number) {
    if (this.mapTex && this.mapKey === `${p.minute}`) return;
    this.mapKey = `${p.minute}`;
    this.mapTex = tex(w, h, Math.min(1, this.k), this.mapTex ?? undefined);
    drawNation(this.mapTex.g, this.mapTex.c.width, this.mapTex.c.height, this.sc.night, p.now, this.sc.counties, this.sc.settings);
  }

  private paintWall(x: CanvasRenderingContext2D, p: Plan, race: ContestNow | null) {
    const { night, names, placeName, settings, counties } = this.sc;
    const f = this.f;
    x.clearRect(0, 0, 1500, 860);
    // the frame: an accent ring, a dark panel, a glow
    rr(x, 2, 2, 1496, 856, 20);
    x.fillStyle = this.sc.accent;
    x.fill();
    rr(x, 6, 6, 1488, 848, 18);
    x.fillStyle = "#1b2440";
    x.fill();
    rr(x, 12, 12, 1476, 836, 14);
    x.fillStyle = lin(x, 0, 0, 1500, 860, [[0, "rgba(16,26,56,0.98)"], [1, "rgba(4,8,20,0.98)"]]);
    x.fill();
    x.save();
    rr(x, 12, 12, 1476, 836, 14);
    x.clip();
    // the header
    const onBar = this.sc.look.onAccent;
    x.fillStyle = lin(x, 12, 0, 1488, 0, [[0, this.sc.accent], [1, mix(this.sc.accent, "#000000", 0.35)]]);
    x.fillRect(12, 12, 1476, 96);
    text(x, f, "★★★", 44, 74, { size: 30, color: onBar });
    const right = race ? t("n.ev", { n: race.c.ev }) : t("nb.toWin", { n: night.majority });
    const rw = text(x, f, right, 1456, 72, { size: 30, weight: 800, head: true, color: onBar, align: "right" });
    text(x, f, race ? placeName(race.c) : t("nb.show"), 160, 80, { size: 54, weight: 900, head: true, color: onBar, upper: true, max: 1456 - rw - 190 });
    // the left column: share counted and up to three candidates
    const [A, B] = leadPair(night);
    const panel = (j: number, y: number, share: number, sub: string, won: boolean) => {
      const party = night.parties[j];
      const col = pc(party);
      rr(x, 42, y, 590, 156, 8);
      x.fillStyle = lin(x, 42, 0, 632, 0, [[0, mix(col, "#0b1226", 0.58)], [0.78, "#0b1226"]]);
      x.fill();
      x.fillStyle = col;
      x.fillRect(42, y, 12, 156);
      if (won) {
        x.save();
        rr(x, 42, y, 590, 156, 8);
        x.lineWidth = 4;
        x.strokeStyle = "#fff";
        x.shadowColor = col;
        x.shadowBlur = 30;
        x.stroke();
        x.restore();
      }
      avatar(x, f, 72, y + 14, 128, party, this.pics.name(j), this.pics.pic(j));
      text(x, f, party.name, 218, y + 46, { size: 22, weight: 700, color: "#b9c3da", upper: true, max: 200 });
      text(x, f, names.screen(j), 218, y + 90, { size: 38, weight: 800, head: true, max: 176 });
      text(x, f, sub, 218, y + 126, { size: 24, color: "#cfd6e6", max: 176 });
      const pw = text(x, f, "%", 614, y + 104, { size: 36, weight: 800, head: true, align: "right" });
      text(x, f, share > 0 ? num(share * 100, 1) : "—", 614 - pw, y + 104, { size: 72, weight: 900, head: true, align: "right", max: 176 });
      if (won) {
        x.beginPath();
        x.arc(624, y + 12, 26, 0, Math.PI * 2);
        x.fillStyle = "#1f9d55";
        x.fill();
        text(x, f, "✓", 624, y + 23, { size: 32, weight: 900, align: "center" });
      }
    };
    if (race) {
      const status = race.status === "called" ? t("nb.projected") : race.status === "close" ? t("nb.tooClose") : race.status === "open" ? t("nb.legendOpen") : t("nb.tooEarly");
      text(x, f, t("nb.in", { p: pct(race.r * 100, 0) }), 42, 168, { size: 28, color: "#c9d2e6" });
      const bw = text(x, f, status, 0, -100, { size: 17, weight: 800, upper: true }) + 24;
      rr(x, 632 - bw, 144, bw, 32, 3);
      x.fillStyle = race.status === "called" ? "#1f9d55" : race.status === "close" ? "#ffd23f" : "#2a3350";
      x.fill();
      text(x, f, status, 632 - bw / 2, 167, { size: 17, weight: 800, upper: true, align: "center", color: race.status === "called" ? "#fff" : race.status === "close" ? "#111" : "#ffd23f" });
      const called = race.status === "called" ? race.c.winner : -1;
      const rows = race.shares.map((v, j) => [v, j]).filter(([v]) => v > 0.004).sort((a, b) => b[0] - a[0]).slice(0, 3);
      if (!rows.length) text(x, f, t("nb.waitingFirst"), 42, 240, { size: 32, color: "#c9d2e6", max: 590 });
      rows.forEach(([v, j], i) => panel(j, 196 + i * 174, v, fmt(v * race.votes), called === j));
      // the state map (redrawn only when its count changes)
      const place = race.c.place;
      const skey = `${place}|${race.r}|${called}`;
      if (mapped(place, settings)) {
        if (skey !== this.stateKey || !this.stateMap) {
          this.stateKey = skey;
          this.stateMap = tex(820, 700, Math.min(1, this.k), this.stateMap ?? undefined);
          this.stateMap.g.setTransform(1, 0, 0, 1, 0, 0);
          this.stateMap.g.clearRect(0, 0, this.stateMap.c.width, this.stateMap.c.height);
          drawState(this.stateMap.g, this.stateMap.c.width, this.stateMap.c.height, place, night, race.r, called, counties, settings);
        }
        x.drawImage(this.stateMap.c, 652, 134, 820, 700);
      }
    } else {
      [A, B].forEach((j, i) => panel(j, 140 + i * 174, p.now.counted ? p.now.popular[j] / p.now.counted : 0, `${t("n.ev", { n: p.now.ev[j] })} · ${fmt(p.now.popular[j])}`, p.now.won && night.winner === j));
      if (!this.mapTex || this.mapKey !== `${p.minute}`) {
        this.mapKey = `${p.minute}`;
        this.mapTex = tex(820, 700, Math.min(1, this.k), this.mapTex ?? undefined);
        this.mapTex.g.setTransform(1, 0, 0, 1, 0, 0);
        this.mapTex.g.clearRect(0, 0, this.mapTex.c.width, this.mapTex.c.height);
        drawNation(this.mapTex.g, this.mapTex.c.width, this.mapTex.c.height, night, p.now, counties, settings);
      }
      x.drawImage(this.mapTex.c, 652, 134, 820, 700);
    }
    // glass: a sheen and scan lines
    x.fillStyle = lin(x, 0, 0, 1500, 700, [[0.3, "rgba(255,255,255,0)"], [0.4, "rgba(255,255,255,0.08)"], [0.5, "rgba(255,255,255,0)"]]);
    x.fillRect(0, 0, 1500, 860);
    if (!this.lite) {
      x.fillStyle = "rgba(255,255,255,0.025)";
      for (let yy = 0; yy < 860; yy += 5) x.fillRect(0, yy, 1500, 2);
    }
    x.restore();
  }

  // ── people ─────────────────────────────────────────────────────────────────
  private faceFor(pose: Pose | "", talking: boolean, react: string, now: number): FaceState {
    const o = pose === "shock" || pose === "faint" || react === "r-gasp";
    const smile = pose === "cheer" || react === "r-cheer";
    const ph = (now % 0.34) / 0.17;
    const talk = talking && !o && !smile ? (ph < 1 ? ph : 2 - ph) : -1;
    const bp = now % 5.5;
    return {
      // syllables of different sizes, with a breath between phrases
      talk: talk < 0 ? -1 : (0.5 - 0.5 * Math.cos(Math.PI * talk)) * (0.45 + 0.55 * Math.abs(Math.sin(now * 2.3) * Math.sin(now * 0.9 + 1))) * (Math.sin(now * 0.8) > -0.93 ? 1 : 0.1),
      mouth: o ? "o" : smile ? "smile" : "talk",
      sweat: pose === "sweat" || pose === "shock" ? now : -1,
      brows: pose === "shock" || react === "r-gasp" ? 9 : 0,
      blink: bp > 5.2 && bp < 5.36 ? 0 : 1,
      look: Math.sin(now * 0.37) > 0.86 ? 0.5 : 0,
    };
  }

  private desk(g: CanvasRenderingContext2D, world: M, p: Plan, now: number) {
    const D = this.d.desk;
    // its top is 44 below its own origin, which puts its foot on the floor
    const d = chain(world, T(D.at[0], 316 - D.h, D.at[2]), RY(D.ry));
    // the presenters at the desk, the same size as anyone standing beside it; their arms go on after it
    const arms: (() => void)[] = [];
    D.seats.forEach(([who, sx], i) => {
      const talking = p.speaker === who;
      let ty = 0, rot = 0, tx = 0;
      if (p.deskReact === "r-cheer") {
        const ph = (now % 0.8) / 0.4;
        const e = ph < 1 ? (1 - Math.cos(Math.PI * ph)) / 2 : (1 - Math.cos(Math.PI * (2 - ph))) / 2;
        ty = -22 * e;
        rot = 2 * e;
      } else if (talking || p.deskReact === "r-nod") {
        const per = talking ? 1.4 : 0.6;
        const ph = (now % per) / per;
        const k = ph < 0.3 ? ph / 0.3 : ph < 0.7 ? 1 - ((ph - 0.3) / 0.4) * 2 : -1 + (ph - 0.7) / 0.3;
        ty = k > 0 ? 3 * k : 2 * k;
        rot = k > 0 ? -1.2 * k : -1 * k;
      } else if (p.deskReact === "r-gasp" && p.moment) {
        const age = this.ageOf(`gasp${p.moment.start}`, now);
        const f = age < 0.15 ? age / 0.15 : age < 0.5 ? 1 - (age - 0.15) / 0.35 : 0;
        tx = -10 * f;
        ty = -16 * f;
        rot = -4 * f;
      }
      // origin 50% 90% of the 300×350 picture
      // along the arc, a little behind the desk's inner edge, turned to the camera
      const m = chain(d, T(sx, -66, Math.sqrt(Math.max(0, (D.r - D.depth) ** 2 - sx * sx)) - D.r - 20), T(0, 140, 0), T(tx * 0.7, ty * 0.7, 0), RZ(rot), T(0, -140, 0), S(SEATED, SEATED, 1));
      // turned a little toward the middle of the desk
      const turn = sx < -20 ? 0.6 : sx > 20 ? -0.6 : 0;
      g.save();
      if (faceOn(g, VIEW, m, 300, 350)) {
        const fig = personPhoto(this.pics, who, "figure");
        if (fig) photoFigure(g, fig, 300, 350);
        else {
          g.scale(300 / 360, 350 / 420);
          g.translate(180, 110);
          bust(g, member(this.sc.look.id, who), { ...this.faceFor("", talking, p.deskReact, now + i * 1.7), turn }, personPhoto(this.pics, who, "head"));
          // the arms rest on the desk itself, so they don't nod along; a hand comes up on the strong words
          const still = chain(d, T(sx, -66, Math.sqrt(Math.max(0, (D.r - D.depth) ** 2 - sx * sx)) - D.r - 20), S(SEATED, SEATED, 1));
          const beat = talking ? clamp01(Math.sin(now * 1.15 + i * 2) * 1.6 - 0.35) * (0.8 + 0.2 * Math.sin(now * 5.3)) : 0;
          arms.push(() => {
            g.save();
            if (faceOn(g, VIEW, still, 300, 350)) {
              g.scale(300 / 360, 350 / 420);
              g.translate(180, 110);
              deskArms(g, member(this.sc.look.id, who), 291, beat);
            }
            g.restore();
          });
        }
      }
      g.restore();
    });
    // the top: from the inner arc to the outer one
    const half = ((D.sweep / 2) * Math.PI) / 180;
    const arc = (r: number, y: number, n = 18) => {
      const out: [number, number][] = [];
      for (let i = 0; i <= n; i++) {
        const q = lerp(-half, half, i / n);
        const v = project(VIEW, apply(d, Math.sin(q) * r, y, Math.cos(q) * r - D.r));
        if (v) out.push(v);
      }
      return out;
    };
    const outer = arc(D.r + 14, 44), inner = arc(D.r - D.depth, 44);
    if (outer.length > 2 && inner.length > 2) {
      g.beginPath();
      inner.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
      [...outer].reverse().forEach(([a, b]) => g.lineTo(a, b));
      g.closePath();
      const mid = outer[Math.floor(outer.length / 2)], back = inner[Math.floor(inner.length / 2)];
      g.fillStyle = lin(g, 0, back[1], 0, Math.max(mid[1], back[1] + 2), [[0, mix(D.top[0], "#000000", 0.24)], [0.4, D.top[0]], [1, D.top[1]]]);
      g.fill();
      this.clutter(g, d);
      for (const f of arms) f();
      g.beginPath();
      outer.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
      g.strokeStyle = D.edge;
      g.lineWidth = 3;
      g.stroke();
    }
    // the front, in flat panels round the arc
    const n = 12;
    const w = D.r * ((D.sweep * Math.PI) / 180);
    const logo = this.pics.logo ? picture(this.pics.logo) : null;
    const key = logo ? this.pics.logo! : "-";
    if (!this.deskFront || this.deskFront.key !== key) {
      const k = Math.min(0.9, this.k);
      // painted 240 high, then stretched evenly to the desk's height
      const fw = (w * 240) / D.h;
      const whole = tex(fw, 240, Math.min(1.4, (k * D.h) / 240));
      D.front(whole.g, this.kit, fw, logo);
      const parts: Tex[] = [];
      for (let i = 0; i < n; i++) {
        const c = tex(w / n, D.h, k);
        c.g.drawImage(whole.c, (i * whole.c.width) / n, 0, whole.c.width / n, whole.c.height, 0, 0, w / n, D.h);
        parts.push(c);
      }
      this.deskFront = { key, parts };
    }
    // plain colour under the panels, so no join between them shows the room behind
    const lip = arc(D.r, 46, 24), hem = arc(D.r, 42 + D.h, 24);
    if (lip.length > 2 && hem.length > 2) {
      g.beginPath();
      lip.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
      [...hem].reverse().forEach(([a, b]) => g.lineTo(a, b));
      g.closePath();
      g.fillStyle = D.under;
      g.fill();
    }
    const order = [...Array(n).keys()].sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2));
    for (const i of order) {
      const q = lerp(-half, half, (i + 0.5) / n);
      const deg = (q * 180) / Math.PI;
      const m = chain(d, T(Math.sin(q) * D.r, 44 + D.h / 2, Math.cos(q) * D.r - D.r), RY(deg));
      const c = this.deskFront.parts[i];
      plane(g, VIEW, m, 2 * D.r * Math.tan(half / n) + 1.5, D.h, c.c, c.c.width, c.c.height, 3);
    }
    // light under it, on the floor
    if (!this.lite) {
      const foot = arc(D.r + 6, 44 + D.h, 14);
      g.save();
      g.beginPath();
      foot.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
      g.lineJoin = "round";
      for (const [lw, o] of [[46, 0.07], [20, 0.14], [6, 0.4]] as const) {
        g.lineWidth = lw;
        g.strokeStyle = alpha(this.sc.look.id === "studio" ? "#b04bd8" : this.sc.look.id === "board" ? "#9cc4ff" : "#ff3a44", o);
        g.stroke();
      }
      g.restore();
    }
  }
  /** what's on the desk: papers, a tablet, a mug each */
  private clutter(g: CanvasRenderingContext2D, d: M) {
    const D = this.d.desk;
    const flat = (x: number, turn: number, w: number, h: number, off: number, c: string) => {
      const z = Math.sqrt(Math.max(0, (D.r - off) ** 2 - x * x)) - D.r;
      const q = quad(VIEW, chain(d, T(x, 43, z), RX(90), RZ(turn)), w, h);
      if (!q) return;
      g.beginPath();
      q.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
      g.closePath();
      g.fillStyle = c;
      g.fill();
    };
    for (const [who, sx] of D.seats) {
      flat(sx + 8, 5, 118, 84, 96, "rgba(0,0,0,0.2)");
      flat(sx + 4, 4, 112, 80, 98, "#e4e7ee");
      flat(sx - 2, -5, 112, 80, 98, "#f7f8fb");
      flat(sx + 128, -12, 78, 58, 104, "#14161c");
      flat(sx + 128, -12, 70, 50, 104, "#24365c");
      // the mug
      const z = Math.sqrt(Math.max(0, (D.r - 84) ** 2 - (sx - 118) ** 2)) - D.r;
      const a = project(VIEW, apply(d, sx - 118 - 17, 43, z)), b = project(VIEW, apply(d, sx - 118 + 17, 43, z)), top = project(VIEW, apply(d, sx - 118, 4, z));
      if (!a || !b || !top) continue;
      const w = (b[0] - a[0]) / 2, cx = (a[0] + b[0]) / 2, hh = a[1] - top[1];
      const c = who === 0 ? this.sc.look.live : "#e9ecf2";
      g.strokeStyle = c;
      g.lineWidth = Math.max(1, w * 0.26);
      g.beginPath();
      g.ellipse(cx + w, top[1] + hh * 0.5, w * 0.55, hh * 0.28, 0, -1.4, 1.4);
      g.stroke();
      g.fillStyle = lin(g, cx - w, 0, cx + w, 0, [[0, mix(c, "#ffffff", 0.18)], [0.5, c], [1, mix(c, "#000000", 0.4)]]);
      g.beginPath();
      g.ellipse(cx, a[1], w, w * 0.24, 0, 0, Math.PI);
      g.lineTo(cx - w, top[1]);
      g.ellipse(cx, top[1], w, w * 0.24, 0, Math.PI, 0, true);
      g.closePath();
      g.fill();
      g.fillStyle = "#1b0f08";
      g.beginPath();
      g.ellipse(cx, top[1], w * 0.86, w * 0.19, 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  private ages = new Map<string, number>();
  private ageOf(key: string, now: number) {
    if (!this.ages.has(key)) this.ages.set(key, now);
    return now - this.ages.get(key)!;
  }

  private theo(g: CanvasRenderingContext2D, world: M, p: Plan, now: number) {
    const pose = p.theoPose;
    const pkey = `${pose}|${p.moment?.start ?? ""}`;
    if (pkey !== this.pose.key) this.pose = { key: pkey, start: now };
    const age = now - this.pose.start;
    // the arms glide to the pose
    const goal = ARMS[pose];
    if (this.arm.to !== goal) {
      const u = armEase(clamp01((now - this.arm.start) / 0.55));
      this.arm = { from: this.arm.from.map((v, i) => lerp(v, this.arm.to[i], u)) as Arms, to: goal, start: now };
    }
    const u = armEase(clamp01((now - this.arm.start) / 0.55));
    const arms = this.arm.from.map((v, i) => lerp(v, goal[i], u)) as Arms;
    // breathing: a hair's movement in arms that are at rest
    const breath = Math.sin(now * 1.3);
    arms[0] += breath * 0.5;
    arms[2] += breath * 0.7;
    // whole-body moves: jumps, trembling, a spin, a faint
    let dy = 0, dx = 0, rz = 0;
    const jump = (per: number) => {
      const ph = (age % per) / per;
      return ph < 0.4 ? -22 * Math.sin((ph / 0.4) * (Math.PI / 2)) : -22 * Math.cos(((ph - 0.4) / 0.6) * (Math.PI / 2));
    };
    if (pose === "shock" && age < 1.4) dy = jump(0.35);
    else if (pose === "cheer") dy = jump(0.5);
    else if (pose === "sweat") dx = Math.floor(now / 0.03) % 4 === 1 ? -2 : Math.floor(now / 0.03) % 4 === 3 ? 2 : 0;
    else if (pose === "spin" && age < 1.2) dy = jump(0.6) * 0.4;
    else if (pose === "faint") {
      const u = clamp01(age / 1.8);
      const e = bezier(0.55, 0, 0.85, 0.35)(u);
      rz = e < 0.25 ? -7 * (e / 0.25) : e < 0.45 ? lerp(-7, 5, (e - 0.25) / 0.2) : lerp(5, 86, (e - 0.45) / 0.55);
    }
    const base = chain(world, T(this.d.stand![0] + dx, 360 + dy, this.d.stand![1]));
    // his shadow on the floor
    const sh = quad(VIEW, chain(base, RX(90)), 280, 60);
    if (sh) {
      g.save();
      const cxs = (sh[0][0] + sh[2][0]) / 2, cys = (sh[0][1] + sh[2][1]) / 2;
      g.translate(cxs, cys);
      g.scale(1, Math.max(0.05, Math.abs(sh[2][1] - sh[0][1]) / Math.max(1, Math.abs(sh[1][0] - sh[0][0]))));
      g.fillStyle = rad(g, 0, 0, Math.abs(sh[1][0] - sh[0][0]) / 2, [[0, "rgba(0,0,0,0.7)"], [0.7, "rgba(0,0,0,0)"]]);
      g.beginPath();
      g.arc(0, 0, Math.abs(sh[1][0] - sh[0][0]) / 2, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    const m = chain(base, RZ(rz), T(0, -359 * STANDING, 0), S(STANDING, STANDING, 1));
    g.save();
    if (faceOn(g, VIEW, m, 340, 718)) {
      const fig = personPhoto(this.pics, 1, "figure");
      if (fig) photoFigure(g, fig, 340, 718);
      else {
        g.scale(340 / 360, 718 / 760);
        theo(g, arms, { ...this.faceFor(pose, p.speaker === 1, "", now), turn: pose === "point" || pose === "tap" ? -0.75 : -0.25 }, personPhoto(this.pics, 1, "head"), member(this.sc.look.id, 1));
      }
    }
    g.restore();
  }
}
