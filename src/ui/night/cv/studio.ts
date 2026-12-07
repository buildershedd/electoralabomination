// The studio for the canvas picture: the same set as the CSS studio (floor, LED back wall, pylons,
// beams, the map on the floor, the magic wall, Theo, the anchor desk), drawn with the 3D helpers.
import { fmt, num, pct, t } from "../../../i18n/core.ts";
import type { ContestNow } from "../../../engine/night.ts";
import { leadPair } from "../../nightScript.ts";
import { member, type Pose } from "../cast.tsx";
import { drawNation, drawState, fitFrame, ID_TO_FIPS, isExp, MAP_H, MAP_W, placeBox, silhouette } from "../maps.ts";
import type { Plan, Scene, Shot } from "../plan.ts";
import { alpha, avatar, lin, mix, pc, picture, rad, rr, text, type Fonts } from "./draw.ts";
import { ARMS, bust, photoFigure, theo, type FaceState } from "./people.ts";
import { bezier, chain, clamp01, faceOn, lerp, plane, quad, RX, RY, RZ, S, T, type M, type View } from "./three.ts";

const CAMS: Record<Shot, number[]> = {
  wall: [-80, -40, -760, 0, -8, -420],
  floor: [220, 370, -420, -50, 0, 20],
  desk: [1120, 40, -700, -3, 0, 220],
  wide: [300, 200, -800, -20, 2, -1150],
};
const camEase = bezier(0.65, 0, 0.25, 1);
const armEase = bezier(0.3, 1.4, 0.5, 1);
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
  private cam = { from: CAMS.wide, to: CAMS.wide, start: -9, shot: "wide" as Shot };
  private arm = { r: { from: 0, to: 0, start: -9 }, l: { from: 0, to: 0, start: -9 } };
  private pose: { key: string; start: number } = { key: "", start: 0 };
  private floorTex: Tex | null = null;
  private wallTex: Tex | null = null;
  private wallKey = "";
  private mapTex: Tex | null = null;
  private mapKey = "";
  private bwTex: Tex | null = null;
  private bwKey = "";
  private bwTextTex: Tex | null = null;
  private glowTex: Tex | null = null;
  private deskTex: Tex | null = null;
  private deskKey = "";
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
  ) {}

  reset() {
    this.cam = { from: this.cam.to, to: this.cam.to, start: -9, shot: this.cam.shot };
    this.rises.clear();
    this.fmKey = "";
    this.fmPrev = null;
  }

  private camAt(shot: Shot, now: number): number[] {
    if (shot !== this.cam.shot) {
      const cur = this.camNow(now);
      this.cam = { from: cur, to: CAMS[shot], start: now, shot };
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
    this.floor(g, world);
    this.backwall(g, world, p, now);
    if (!this.lite) {
      this.pylons(g, world, now);
      this.beams(g, world, p, now);
    }
    // a look recolours the set with a wash (before the maps and people, so their colours stay true)
    const tint = this.sc.look.tint;
    if (tint) {
      g.save();
      g.globalCompositeOperation = "color";
      g.globalAlpha = tint[1];
      g.fillStyle = tint[0];
      g.fillRect(-100, -100, 2120, 1280);
      g.restore();
    }
    this.magicWall(g, world, p, now);
    this.floorMap(g, world, p, now);
    this.desk(g, world, p, now);
    this.theo(g, world, p, now);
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
  private floor(g: CanvasRenderingContext2D, world: M) {
    if (!this.floorTex) {
      const T0 = (this.floorTex = tex(1950, 950, Math.min(0.6, this.k)));
      const x = T0.g;
      x.fillStyle = lin(x, 0, 0, 0, 950, [[0, "#03050c"], [0.7, "#0c1530"], [1, "#0a1124"]]);
      x.fillRect(0, 0, 1950, 950);
      x.fillStyle = "rgba(255,255,255,0.07)";
      for (let i = 0; i < 1950; i += 75) x.fillRect(i, 0, 1.5, 950);
      for (let i = 0; i < 950; i += 75) x.fillRect(0, i, 1950, 1.5);
      x.save();
      x.translate(0.38 * 1950, 0.72 * 950);
      x.scale(1, (0.4 * 950) / (0.3 * 1950));
      x.fillStyle = rad(x, 0, 0, 0.3 * 1950, [[0, "rgba(120,170,255,0.22)"], [0.7, "rgba(120,170,255,0)"]]);
      x.fillRect(-1950, -1950, 3900, 3900);
      x.restore();
      x.save();
      x.translate(0.74 * 1950, 0.6 * 950);
      x.scale(1, (0.3 * 950) / (0.2 * 1950));
      x.fillStyle = rad(x, 0, 0, 0.2 * 1950, [[0, alpha(this.sc.accent, 0.18)], [0.7, alpha(this.sc.accent, 0)]]);
      x.fillRect(-1950, -1950, 3900, 3900);
      x.restore();
    }
    const m = chain(world, T(250, 360, -950), RX(90), S(2, 2, 2));
    plane(g, VIEW, m, 1950, 950, this.floorTex.c, this.floorTex.c.width, this.floorTex.c.height, 16);
  }

  private backwall(g: CanvasRenderingContext2D, world: M, p: Plan, now: number) {
    const { night, names } = this.sc;
    const [A, B] = leadPair(night);
    const key = `${p.now.ev[A]}|${p.now.ev[B]}`;
    if (!this.bwTex || key !== this.bwKey) {
      this.bwKey = key;
      const T0 = (this.bwTex = tex(2200, 750, Math.min(0.5, this.k), this.bwTex ?? undefined));
      const x = T0.g;
      x.clearRect(0, 0, 2200, 750);
      x.save();
      x.translate(1100, 0.62 * 750);
      x.scale(1, (0.55 * 750) / (0.45 * 2200));
      x.fillStyle = rad(x, 0, 0, 0.45 * 2200 * 1.25, [[0, mix(this.sc.wall, "#ffffff", 0.2)], [0.44, this.sc.wall], [1, "#010208"]]);
      x.fillRect(-3000, -3000, 6000, 6000);
      x.restore();
      if (!this.lite) {
        x.fillStyle = "rgba(255,255,255,0.09)";
        for (let yy = 3.5; yy < 750; yy += 7) for (let xx = 3.5; xx < 2200; xx += 7) x.fillRect(xx - 0.7, yy - 0.7, 1.4, 1.4);
      }
      const X = (this.bwTextTex = tex(2200, 750, Math.min(0.5, this.k), this.bwTextTex ?? undefined));
      const y = X.g;
      y.clearRect(0, 0, 2200, 750);
      const base = 750 - 125;
      text(y, this.f, t("nb.toWin", { n: night.majority }), 1100, base - 4, { size: 28, weight: 700, head: true, color: "#c4cde0", align: "center", upper: true, track: 0.1 });
      text(y, this.f, t("nb.show"), 1100, base - 50, { size: 55, weight: 900, head: true, color: this.sc.accent, align: "center", upper: true, track: 0.14, shadow: this.lite ? undefined : { c: this.sc.accent, blur: 20 } });
      [A, B].forEach((j, i) => {
        const cx = 1100 + (i ? 1 : -1) * 450;
        const col = pc(night.parties[j]);
        text(y, this.f, names.screen(j), cx, base - 120, { size: 32, weight: 700, head: true, color: "#e4eaf7", align: "center", max: 550 });
        text(y, this.f, fmt(p.now.ev[j]), cx, base - 168, { size: 150, weight: 900, head: true, color: col, align: "center", shadow: this.lite ? undefined : { c: col, blur: 35 } });
      });
    }
    const m = chain(world, T(300, -300, -1800), S(2, 2, 2));
    // the spinning light behind the numbers
    g.save();
    if (faceOn(g, VIEW, m, 2200, 750)) {
      g.drawImage(this.bwTex.c, 0, 0, 2200, 750);
      g.beginPath();
      g.rect(0, 0, 2200, 750);
      g.clip();
      if (!this.lite) {
        if (!this.glowTex) {
          const G = (this.glowTex = tex(1600, 1600, 0.35));
          G.g.fillStyle = "rgba(255,255,255,0.06)";
          for (let a = 0; a < 360; a += 16) {
            G.g.beginPath();
            G.g.moveTo(800, 800);
            G.g.arc(800, 800, 800, ((a - 90) * Math.PI) / 180, ((a + 4 - 90) * Math.PI) / 180);
            G.g.closePath();
            G.g.fill();
          }
        }
        g.save();
        g.translate(1100, 0.7 * 750);
        g.rotate(((now % 60) / 60) * Math.PI * 2);
        g.drawImage(this.glowTex.c, -800, -800, 1600, 1600);
        g.restore();
      }
      // the race in giant numbers, the show's name, the line to win (baked with their glow)
      g.drawImage(this.bwTextTex!.c, 0, 0, 2200, 750);
    }
    g.restore();
  }

  private pylons(g: CanvasRenderingContext2D, world: M, now: number) {
    for (const [x, ry] of [[-1450, 25], [2050, -25]] as const) {
      const m = chain(world, T(0, -190, 0), T(x, 0, -1300), RY(ry));
      const q = quad(VIEW, m, 160, 1100);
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
        const cq = quad(VIEW, cell, 130, ch);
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
    const expanded = !!settings.expanded;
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
      drawNation(this.fm.g, this.fm.c.width, this.fm.c.height, night, p.now, counties, expanded);
      this.fmAt = now;
    }
    const m = chain(world, T(220, 358, -400), RX(90), S(1.05, 1.05, 1.05));
    // the frame under the map
    const q = quad(VIEW, chain(m, T(0, 0, -2)), 1342, 812);
    if (q) {
      g.save();
      g.beginPath();
      q.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
      g.closePath();
      g.fillStyle = "rgba(4,8,20,0.85)";
      g.fill();
      if (!this.lite) {
        g.lineJoin = "round";
        for (const [w2, a2] of [[40, 0.06], [22, 0.1], [10, 0.16]] as const) {
          g.lineWidth = w2;
          g.strokeStyle = alpha(this.sc.accent, a2);
          g.stroke();
        }
      }
      g.lineWidth = 4;
      g.strokeStyle = alpha(this.sc.accent, 0.7);
      g.stroke();
      g.restore();
    }
    const fade = clamp01((now - this.fmAt) / 0.35);
    if (this.fmPrev && fade < 1) plane(g, VIEW, m, MAP_W, MAP_H, this.fmPrev.c, this.fmPrev.c.width, this.fmPrev.c.height, 14);
    if (this.fm) plane(g, VIEW, m, MAP_W, MAP_H, this.fm.c, this.fm.c.width, this.fm.c.height, 14, this.fmPrev ? fade : 1);
    // states just projected stand up out of the map
    const recent = p.now.contests.filter((x) => x.c.major && x.c.callAt !== null && p.minute >= x.c.callAt && p.minute - x.c.callAt < 5 && (ID_TO_FIPS.has(x.c.place) || (expanded && isExp(x.c.place))));
    if (!recent.length) return;
    const { s, ox, oy } = fitFrame(MAP_W, MAP_H, expanded);
    for (const x of recent) {
      const b = placeBox(x.c.place, expanded);
      if (!b) continue;
      if (!this.rises.has(x.c.id)) this.rises.set(x.c.id, now);
      const age = now - this.rises.get(x.c.id)!;
      const col = pc(night.parties[x.c.winner]);
      const sk = `${x.c.place}|${col}`;
      let sil = this.sil.get(sk);
      if (!sil) {
        const raw = silhouette(x.c.place, col, 300);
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

  // ── the magic wall ─────────────────────────────────────────────────────────
  private magicWall(g: CanvasRenderingContext2D, world: M, p: Plan, now: number) {
    const race = p.race;
    const key = `${p.minute}|${race?.c.id ?? ""}`;
    if (!this.wallTex || key !== this.wallKey) {
      this.wallKey = key;
      this.wallTex = tex(1500, 860, Math.min(1, this.k), this.wallTex ?? undefined);
      this.paintWall(this.wallTex.g, p, race);
    }
    let m = chain(world, T(-560, -90, -820), RY(16));
    if (p.glitch && p.moment) {
      const age = (p.minute - p.moment.start) * 60;
      void age;
      const st = Math.floor(now / 0.15) % 3;
      const tg = now % 2.25 < 2.25 ? st : 0;
      if (tg === 1) m = chain(m, T(-14, 6, 0));
      else if (tg === 2) m = chain(m, T(12, -4, 0));
    }
    plane(g, VIEW, m, 1500, 860, this.wallTex.c, this.wallTex.c.width, this.wallTex.c.height, 10);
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
    x.fillStyle = lin(x, 12, 0, 1488, 0, [[0, this.sc.accent], [1, mix(this.sc.accent, "#000000", 0.35)]]);
    x.fillRect(12, 12, 1476, 96);
    text(x, f, "★★★", 44, 74, { size: 30, color: "#0b0f1a" });
    const right = race ? t("n.ev", { n: race.c.ev }) : t("nb.toWin", { n: night.majority });
    const rw = text(x, f, right, 1456, 72, { size: 30, weight: 800, head: true, color: "#0b0f1a", align: "right" });
    text(x, f, race ? placeName(race.c) : t("nb.show"), 160, 80, { size: 54, weight: 900, head: true, color: "#0b0f1a", upper: true, max: 1456 - rw - 190 });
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
      text(x, f, party.name, 218, y + 46, { size: 22, weight: 700, color: "#b9c3da", upper: true, max: 230 });
      text(x, f, names.screen(j), 218, y + 90, { size: 38, weight: 800, head: true, max: 230 });
      text(x, f, sub, 218, y + 126, { size: 24, color: "#cfd6e6", max: 230 });
      const pw = text(x, f, "%", 614, y + 104, { size: 36, weight: 800, head: true, align: "right" });
      text(x, f, share > 0 ? num(share * 100, 1) : "—", 614 - pw, y + 104, { size: 76, weight: 900, head: true, align: "right" });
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
      if (ID_TO_FIPS.has(place) || (settings.expanded && isExp(place))) {
        if (skey !== this.stateKey || !this.stateMap) {
          this.stateKey = skey;
          this.stateMap = tex(820, 700, Math.min(1, this.k), this.stateMap ?? undefined);
          this.stateMap.g.setTransform(1, 0, 0, 1, 0, 0);
          this.stateMap.g.clearRect(0, 0, this.stateMap.c.width, this.stateMap.c.height);
          drawState(this.stateMap.g, this.stateMap.c.width, this.stateMap.c.height, place, night, race.r, called, counties);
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
        drawNation(this.mapTex.g, this.mapTex.c.width, this.mapTex.c.height, night, p.now, counties, !!settings.expanded);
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
  private faceFor(pose: Pose | "", talking: boolean, react: string, now: number, blink = false): FaceState {
    const o = pose === "shock" || pose === "faint" || react === "r-gasp";
    const smile = pose === "cheer" || react === "r-cheer";
    const ph = (now % 0.34) / 0.17;
    const talk = talking && !o && !smile ? (ph < 1 ? ph : 2 - ph) : -1;
    const bp = now % 5.5;
    return {
      talk: talk < 0 ? -1 : 0.5 - 0.5 * Math.cos(Math.PI * talk),
      mouth: o ? "o" : smile ? "smile" : "talk",
      sweat: pose === "sweat" || pose === "shock" ? now : -1,
      brows: pose === "shock" || react === "r-gasp" ? 9 : 0,
      blink: blink && bp > 5.17 && bp < 5.39 ? 0.12 : 1,
    };
  }

  private desk(g: CanvasRenderingContext2D, world: M, p: Plan, now: number) {
    const d = chain(world, T(1150, 80, -700), RY(-14));
    // the desk top
    const top = quad(VIEW, chain(d, T(0, 50, -110), RX(90)), 1100, 220);
    if (top) {
      g.beginPath();
      top.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
      g.closePath();
      g.fillStyle = lin(g, top[0][0], top[0][1], top[3][0], top[3][1], [[0, "#202a4a"], [1, "#0d1222"]]);
      g.fill();
      g.strokeStyle = "rgba(255,255,255,0.16)";
      g.lineWidth = 2;
      g.stroke();
    }
    // the two presenters at the desk
    [0, 2].forEach((who, i) => {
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
      const m = chain(d, T(i ? 230 : -230, -75, -120), T(0, 140, 0), T(tx, ty, 0), RZ(rot), T(0, -140, 0));
      g.save();
      if (faceOn(g, VIEW, m, 300, 350)) {
        const fig = personPhoto(this.pics, who, "figure");
        if (fig) photoFigure(g, fig, 300, 350);
        else {
          g.scale(300 / 360, 350 / 420);
          g.translate(180, 110);
          bust(g, member(this.sc.look.id, who), this.faceFor("", talking, p.deskReact, now + i * 0.13), personPhoto(this.pics, who, "head"));
        }
      }
      g.restore();
    });
    // the front with the network's name
    const logo = this.pics.logo ? picture(this.pics.logo) : null;
    const deskKey = logo ? this.pics.logo! : "";
    if (!this.deskTex || this.deskKey !== deskKey) {
      this.deskKey = deskKey;
      const D = (this.deskTex = tex(1100, 240, Math.min(0.8, this.k)));
      const x = D.g;
      x.fillStyle = lin(x, 0, 0, 0, 240, [[0, "#141d38"], [1, "#060a16"]]);
      x.fillRect(0, 0, 1100, 240);
      x.fillStyle = lin(x, 0, 0, 1100, 240 * 0.36, [[0.35, "rgba(255,255,255,0)"], [0.5, "rgba(255,255,255,0.08)"], [0.65, "rgba(255,255,255,0)"]]);
      x.fillRect(0, 0, 1100, 240);
      x.fillStyle = this.sc.accent;
      x.fillRect(0, 0, 1100, 6);
      if (logo) {
        const k = Math.min(1000 / logo.naturalWidth, 170 / logo.naturalHeight);
        x.drawImage(logo, 550 - (logo.naturalWidth * k) / 2, 126 - (logo.naturalHeight * k) / 2, logo.naturalWidth * k, logo.naturalHeight * k);
      } else text(x, this.f, t("nb.network"), 550, 152, { size: 84, weight: 900, head: true, align: "center", upper: true, track: 0.1, max: 1040, shadow: { c: this.sc.accent, blur: 30 } });
    }
    const front = chain(d, T(0, 160, 0));
    if (!this.lite) {
      const q = quad(VIEW, front, 1100, 240);
      if (q) {
        g.save();
        g.beginPath();
        q.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
        g.closePath();
        g.lineJoin = "round";
        for (const [w2, a2] of [[50, 0.06], [24, 0.1]] as const) {
          g.lineWidth = w2;
          g.strokeStyle = `rgba(80,140,255,${a2})`;
          g.stroke();
        }
        g.restore();
      }
    }
    plane(g, VIEW, front, 1100, 240, this.deskTex.c, this.deskTex.c.width, this.deskTex.c.height, 8);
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
    // arm angles glide to the pose (with a little overshoot)
    const [tr, tl] = ARMS[pose];
    for (const [arm, target] of [[this.arm.r, tr], [this.arm.l, tl]] as const) {
      if (arm.to !== target) {
        const cur = lerp(arm.from, arm.to, armEase(clamp01((now - arm.start) / 0.45)));
        arm.from = cur;
        arm.to = target;
        arm.start = now;
      }
    }
    const aR = lerp(this.arm.r.from, this.arm.r.to, armEase(clamp01((now - this.arm.r.start) / 0.45)));
    const aL = lerp(this.arm.l.from, this.arm.l.to, armEase(clamp01((now - this.arm.l.start) / 0.45)));
    // whole-body moves: jumps, trembling, a spin, a faint
    let dy = 0, dx = 0, rz = 0, sx = 1;
    const jump = (per: number) => {
      const ph = (age % per) / per;
      return ph < 0.4 ? -46 * Math.sin((ph / 0.4) * (Math.PI / 2)) : -46 * Math.cos(((ph - 0.4) / 0.6) * (Math.PI / 2));
    };
    if (pose === "shock" && age < 1.4) dy = jump(0.35);
    else if (pose === "cheer") dy = jump(0.5);
    else if (pose === "sweat") dx = Math.floor(now / 0.03) % 4 === 1 ? -2 : Math.floor(now / 0.03) % 4 === 3 ? 2 : 0;
    else if (pose === "spin" && age < 2.2) sx = Math.cos(bezier(0.5, 0, 0.5, 1)((age % 1.1) / 1.1) * Math.PI * 2);
    else if (pose === "faint") {
      const u = clamp01(age / 1.8);
      const e = bezier(0.55, 0, 0.85, 0.35)(u);
      rz = e < 0.25 ? -7 * (e / 0.25) : e < 0.45 ? lerp(-7, 5, (e - 0.25) / 0.2) : lerp(5, 86, (e - 0.45) / 0.55);
    }
    const base = chain(world, T(250 + dx, 360 + dy, -560));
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
    const m = chain(base, RZ(rz), S(sx, 1, 1), T(0, -359, 0));
    g.save();
    if (faceOn(g, VIEW, m, 340, 718)) {
      const fig = personPhoto(this.pics, 1, "figure");
      if (fig) photoFigure(g, fig, 340, 718);
      else {
        g.scale(340 / 360, 718 / 760);
        theo(g, aR, aL, this.faceFor(pose, p.speaker === 1, "", now), personPhoto(this.pics, 1, "head"), member(this.sc.look.id, 1));
      }
    }
    g.restore();
  }
}
