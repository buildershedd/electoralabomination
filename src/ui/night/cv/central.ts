// The central broadcaster's night (the "central" look): no LED studio. One announcer in pink sits at a
// polished desk in front of a painted dawn over a mountain lake, between red curtains, with a small picture
// of the map in the corner; for results the picture cuts to the map on a flat blue ground. Shots change
// with an iris wipe, the camera creeps in slowly, and the colours are a little washed out, like an old
// studio camera. Everything is drawn inside the 4:3 picture in the middle of the frame (the painter
// adds the red and gold panels at the sides).
import { keyRace, leadPair } from "../../nightScript.ts";
import { member } from "../cast.tsx";
import { drawNation, MAP_H, MAP_W, type MapPal } from "../maps.ts";
import { BIG, type Plan, type Scene } from "../plan.ts";
import { lin, rad, rr, text, type Fonts } from "./draw.ts";
import { bust, soft, type FaceState } from "./people.ts";
import type { Pictures } from "./studio.ts";
import { clamp01, easeInOut, easeOut, lerp } from "./three.ts";

const X0 = 240, W = 1440;
const GOLD = "#f2c14e";
const PAL: MapPal = { bg: "#173f78", grey: "#8597b6", open: "#4f6488", line: "rgba(255,255,255,0.85)", line2: "rgba(255,255,255,0.4)", close: GOLD };
type CShot = "desk" | "map" | "wide";

export class CentralPainter {
  private pano: HTMLCanvasElement | null = null;
  private map: HTMLCanvasElement | null = null;
  private mapKey = "";
  private shot = { now: "wide" as CShot, prev: "wide" as CShot, at: -9 };
  constructor(private sc: Scene, private f: Fonts, private pics: Pictures, private lite: boolean, private reduced: boolean) {}
  reset() {
    this.shot.at = -9;
  }

  private pick(p: Plan, playing: boolean): CShot {
    if (p.minute < 1 && !playing) return "wide";
    if (p.card) return "map";
    if (p.moment && p.moment.kind !== "countdown" && p.minute - p.moment.start < 2 && BIG.has(p.moment.kind)) return "map";
    if (p.cap) return "desk";
    return Math.floor(p.minute / 9) % 2 && p.minute >= 60 ? "map" : "desk";
  }

  draw(g: CanvasRenderingContext2D, p: Plan, now: number, playing = true) {
    const want = this.pick(p, playing);
    if (want !== this.shot.now) this.shot = { now: want, prev: this.shot.now, at: now };
    this.mapCanvas(p);
    g.save();
    g.beginPath();
    g.rect(X0, 0, W, 1080);
    g.clip();
    const a = this.reduced ? 1 : clamp01((now - this.shot.at) / 0.7);
    if (a < 1) {
      // the iris wipe: the new shot opens out from the middle in a circle with a gold ring
      this.drawShot(g, this.shot.prev, p, now);
      const r = easeInOut(a) * 1000;
      g.save();
      g.beginPath();
      g.arc(960, 540, Math.max(1, r), 0, Math.PI * 2);
      g.clip();
      this.drawShot(g, this.shot.now, p, now);
      g.restore();
      g.beginPath();
      g.arc(960, 540, Math.max(1, r), 0, Math.PI * 2);
      g.strokeStyle = GOLD;
      g.lineWidth = 10;
      g.stroke();
    } else this.drawShot(g, this.shot.now, p, now);
    // an old camera: colours a little washed out and warm
    g.fillStyle = "rgba(255,236,210,0.06)";
    g.fillRect(X0, 0, W, 1080);
    g.restore();
  }

  private drawShot(g: CanvasRenderingContext2D, s: CShot, p: Plan, now: number) {
    if (s === "map") this.mapShot(g, p, now);
    else this.deskShot(g, p, now, s === "wide");
  }

  private mapCanvas(p: Plan) {
    const { night, counties, settings } = this.sc;
    if (!this.map) {
      this.map = document.createElement("canvas");
      this.map.width = MAP_W;
      this.map.height = MAP_H;
    }
    const key = `${p.minute}|${settings.expanded}`;
    if (key === this.mapKey) return;
    this.mapKey = key;
    drawNation(this.map.getContext("2d")!, MAP_W, MAP_H, night, p.now, counties, settings, PAL);
  }

  /** The painted backdrop: dawn over a crater lake. Ridges of rock in rows, each hazier than the one in
   *  front, snow on the high ones, mist in the valleys, a wind-bent pine at either side. */
  private panorama() {
    if (this.pano) return this.pano;
    const c = (this.pano = document.createElement("canvas"));
    c.width = 1440;
    c.height = 760;
    const x = c.getContext("2d")!;
    let seed = 7;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    x.fillStyle = lin(x, 0, 0, 0, 470, [[0, "#4a78b8"], [0.38, "#9ab9d8"], [0.66, "#f0d6b4"], [1, "#f7b98a"]]);
    x.fillRect(0, 0, 1440, 760);
    const SX = 860, SY = 344;
    x.fillStyle = rad(x, SX, SY, 620, [[0, "rgba(255,246,214,0.95)"], [0.16, "rgba(255,222,150,0.6)"], [0.5, "rgba(255,190,130,0.2)"], [1, "rgba(255,190,130,0)"]]);
    x.fillRect(0, 0, 1440, 760);
    // broad brushed rays
    x.save();
    x.translate(SX, SY);
    for (let k = 0; k < 26; k++) {
      const q = -Math.PI + (k / 26) * Math.PI + r() * 0.04;
      const w = 0.02 + r() * 0.035;
      x.fillStyle = rad(x, 0, 0, 900, [[0, "rgba(255,244,208,0.3)"], [1, "rgba(255,236,190,0)"]]);
      x.beginPath();
      x.moveTo(0, 0);
      x.lineTo(Math.cos(q - w) * 1200, Math.sin(q - w) * 1200);
      x.lineTo(Math.cos(q + w) * 1200, Math.sin(q + w) * 1200);
      x.closePath();
      x.fill();
    }
    x.restore();
    // long clouds, lit from below
    for (let k = 0; k < 26; k++) {
      const cx = r() * 1440, cy = 50 + r() * 220, w = 90 + r() * 240, h = 5 + r() * 12;
      const e = new Path2D();
      e.ellipse(cx, cy, w, h, -0.03, 0, Math.PI * 2);
      soft(x, e, 9, `rgba(255,${214 + Math.round(r() * 30)},${190 + Math.round(r() * 40)},${0.16 + r() * 0.24})`);
      const u = new Path2D();
      u.ellipse(cx + 8, cy - h * 0.7, w * 0.8, h * 0.6, -0.03, 0, Math.PI * 2);
      soft(x, u, 8, "rgba(110,120,160,0.16)");
    }
    x.fillStyle = "#fffbe6";
    x.beginPath();
    x.arc(SX, SY, 34, 0, Math.PI * 2);
    x.fill();
    /** a ridge line by halving: from y0 to y1 with a given roughness */
    const ridge = (ys: number[], rough: number) => {
      let p = ys;
      for (let k = 0; k < 6; k++) {
        const q: number[] = [];
        for (let i2 = 0; i2 < p.length - 1; i2++) q.push(p[i2], (p[i2] + p[i2 + 1]) / 2 + (r() - 0.5) * rough);
        q.push(p[p.length - 1]);
        p = q;
        rough *= 0.54;
      }
      return p;
    };
    const range = (ys: number[], rough: number, base: number, lit: string, dark: string, haze: string, snow: number) => {
      const p = ridge(ys, rough);
      const dx = 1440 / (p.length - 1);
      const shape = new Path2D();
      shape.moveTo(0, base);
      p.forEach((y, k) => shape.lineTo(k * dx, y));
      shape.lineTo(1440, base);
      shape.closePath();
      x.save();
      x.clip(shape);
      x.fillStyle = dark;
      x.fillRect(0, 0, 1440, base);
      // faces of rock, wide and slanting downhill, each lit or turned from the light by its slope
      for (let k = 0; k < p.length - 1; k += 1 + Math.floor(r() * 4)) {
        const wide2 = 3 + Math.floor(r() * 6);
        const e = Math.min(p.length - 1, k + wide2);
        const slope = (p[e] - p[k]) / ((e - k) * dx || 1);
        const facing = Math.max(0, Math.min(1, 0.45 + (k * dx < SX ? 1 : -1) * slope * -0.9 + (r() - 0.5) * 0.4));
        const deep = 60 + r() * 130;
        const run = (slope > 0 ? 1 : -1) * (30 + r() * 70);
        x.globalAlpha = 0.75;
        const y0 = Math.min(p[k], p[e]);
        x.fillStyle = lin(x, 0, y0, 0, y0 + deep, [[0, facing > 0.5 ? lit : dark], [1, "rgba(120,120,140,0)"]]);
        x.beginPath();
        x.moveTo(k * dx, p[k]);
        x.lineTo(e * dx, p[e]);
        x.lineTo(e * dx + run, y0 + deep);
        x.lineTo((k + e) * 0.5 * dx + run * 0.7, y0 + deep * (0.8 + r() * 0.3));
        x.closePath();
        x.fill();
      }
      x.globalAlpha = 1;
      for (let k = 0; k < p.length - 1; k++) {
        const facing = Math.max(0, Math.min(1, 0.5 + (k * dx < SX ? 1 : -1) * ((p[k + 1] - p[k]) / dx) * -0.9 + (r() - 0.5) * 0.35));
        if (snow && p[k] < snow) {
          x.globalAlpha = 0.35 + 0.6 * facing;
          x.fillStyle = facing > 0.45 ? "#fff6ec" : "#b4c4de";
          const deep = Math.min(80, (snow - p[k]) * (0.5 + r() * 0.8));
          x.beginPath();
          x.moveTo(k * dx, p[k] - 1);
          x.lineTo((k + 1) * dx, p[k + 1] - 1);
          x.lineTo((k + 0.7) * dx, p[k] + deep);
          x.lineTo((k + 0.2) * dx, p[k] + deep * 0.5);
          x.closePath();
          x.fill();
        }
      }
      x.globalAlpha = 1;
      const top = Math.min(...p);
      x.fillStyle = lin(x, 0, top, 0, base, [[0, "rgba(255,255,255,0)"], [0.45, "rgba(255,255,255,0)"], [1, haze]]);
      x.fillRect(0, 0, 1440, base);
      x.restore();
    };
    range([350, 262, 330, 236, 318, 288, 350, 300, 268, 336, 300], 90, 470, "#d3b7b4", "#7f8db2", "rgba(248,214,186,0.95)", 312);
    range([330, 372, 300, 398, 410, 432, 440, 424, 390, 330, 350], 84, 540, "#a99aa6", "#51648c", "rgba(214,206,214,0.85)", 356);
    // the lake, holding the sky
    x.fillStyle = lin(x, 0, 486, 0, 660, [[0, "#f3cda8"], [0.18, "#a9bfd6"], [0.6, "#3f74ad"], [1, "#1d4a82"]]);
    x.fillRect(0, 486, 1440, 280);
    for (let k = 0; k < 150; k++) {
      const y = 490 + r() * r() * 170;
      const near = (y - 486) / 170;
      const wide = 12 + near * 90 * r();
      x.fillStyle = Math.abs(r() - 0.5) < 0.3 ? `rgba(255,232,186,${0.5 * (1 - near)})` : `rgba(255,255,255,${0.1 + 0.1 * r()})`;
      const at2 = r() < 0.55 ? SX + (r() - 0.5) * (80 + near * 260) : r() * 1440;
      x.fillRect(at2 - wide / 2, y, wide, 1 + near * 3);
    }
    // the near shore: bare crags with the light behind them
    range([470, 520, 590, 640, 668, 676, 664, 650, 596, 540, 480], 56, 760, "#7c6d62", "#2f3b40", "rgba(40,52,54,0.4)", 0);
    for (let k = 0; k < 6; k++) {
      const e = new Path2D();
      e.ellipse(r() * 1440, 470 + r() * 30, 160 + r() * 200, 9 + r() * 9, 0, 0, Math.PI * 2);
      soft(x, e, 14, "rgba(255,240,226,0.55)");
    }
    // pines, bent by the wind
    const pine = (px: number, py: number, h: number, lean: number) => {
      x.strokeStyle = "#2a211c";
      x.lineCap = "round";
      x.lineWidth = h * 0.05;
      x.beginPath();
      x.moveTo(px, py);
      x.bezierCurveTo(px + lean * 0.1, py - h * 0.4, px + lean * 1.1, py - h * 0.5, px + lean, py - h);
      x.stroke();
      // boughs reach out to one side or the other, each carrying flat pads of needles
      for (let k = 0; k < 8; k++) {
        const u = 0.36 + (k / 8) * 0.66 + r() * 0.04;
        const bx = px + lean * u, by = py - h * u;
        const side = k % 2 ? 1 : -1;
        const len = h * (0.5 - 0.34 * u) * (0.6 + r() * 0.7);
        const tipY = by - h * 0.05 + r() * h * 0.05;
        x.lineWidth = h * 0.018;
        x.beginPath();
        x.moveTo(bx, by);
        x.quadraticCurveTo(bx + side * len * 0.5, by + h * 0.03, bx + side * len, tipY);
        x.stroke();
        for (let q = 0; q < 4; q++) {
          const v = 0.3 + q * 0.26;
          const cx = bx + side * len * v, cy = lerp(by, tipY, v) - h * 0.03;
          const pw = h * (0.11 + r() * 0.05), ph = h * 0.034;
          for (let n = 0; n < 150; n++) {
            const a2 = Math.PI * (1 + r()), d = Math.sqrt(r());
            const nx = cx + Math.cos(a2) * pw * d, ny = cy + Math.sin(a2) * ph * d + r() * 5;
            const up = (cy - ny) / ph;
            x.strokeStyle = r() < 0.25 + 0.4 * up ? "rgba(116,142,92,0.9)" : r() < 0.5 ? "rgba(24,42,34,0.95)" : "rgba(50,78,56,0.92)";
            x.lineWidth = 1.4;
            x.beginPath();
            x.moveTo(nx, ny);
            x.lineTo(nx + (r() - 0.5) * 9, ny - 3 - r() * 7);
            x.stroke();
          }
        }
      }
    };
    pine(96, 640, 330, 62);
    pine(1370, 650, 380, -80);
    // it's a painting: strokes of the brush over everything, and a little dirt
    for (let k = 0; k < 2600; k++) {
      x.strokeStyle = r() < 0.5 ? "rgba(255,250,236,0.05)" : "rgba(30,24,40,0.05)";
      x.lineWidth = 1 + r() * 3;
      const bx = r() * 1440, by = r() * 760;
      x.beginPath();
      x.moveTo(bx, by);
      x.lineTo(bx + 14 + r() * 40, by + (r() - 0.5) * 10);
      x.stroke();
    }
    return c;
  }

  private face(p: Plan, now: number): FaceState {
    const talking = !!p.cap;
    const big = !!p.moment && BIG.has(p.moment.kind) && p.minute - p.moment.start < 3;
    const ph = (now % 0.4) / 0.2;
    const bp = now % 6.2;
    return {
      talk: talking ? 0.5 - 0.5 * Math.cos(Math.PI * (ph < 1 ? ph : 2 - ph)) * (big ? 1.3 : 1) : -1,
      mouth: "talk",
      sweat: -1,
      brows: big ? 7 : talking ? 3 : 0,
      blink: bp > 5.9 && bp < 6.08 ? 0.12 : 1,
    };
  }

  private deskShot(g: CanvasRenderingContext2D, p: Plan, now: number, wide: boolean) {
    const f = this.f;
    const { night } = this.sc;
    // the camera creeps in over each shot
    const push = wide ? 0.9 : lerp(1, 1.06, easeOut(clamp01((now - this.shot.at) / 14)));
    g.save();
    g.translate(960, 540);
    g.scale(push, push);
    g.translate(-960, -540);
    // the painting fills the wall, between curtains
    g.drawImage(this.panorama(), X0 - 40, -70, W + 80, (W + 80) * (760 / 1440));
    g.fillStyle = lin(g, 0, 640, 0, 900, [[0, "rgba(20,16,30,0)"], [1, "rgba(20,16,30,0.6)"]]);
    g.fillRect(X0 - 100, 640, W + 200, 300);
    this.drape(g, X0 - 90, 210, 1);
    this.drape(g, X0 + W + 90, 210, -1);
    // the announcer, centred, a little left
    const m = member("central", 0);
    const breathe = Math.sin(now * 1.6) * 2;
    // her manner: still between lines; a nod on the beat and a forward lean on the strong words
    const talking = !!p.cap;
    const beat = talking ? Math.sin(now * 5.2) : 0;
    const lean = talking && Math.sin(now * 0.9) > 0.7 ? 1 : 0;
    g.save();
    g.translate(880, 440 + breathe);
    g.scale(1.55 + lean * 0.04, 1.55 + lean * 0.04);
    g.rotate(((beat * 1.6 + lean * -2) * Math.PI) / 180);
    bust(g, m, this.face(p, now));
    g.restore();
    this.table(g);
    g.restore();
    // a small picture of the map in the upper corner, with the race underneath it
    if (!wide && p.minute >= 60 && this.map) {
      const ix = 1300, iy = 200, iw = 340, ih = 196;
      g.fillStyle = GOLD;
      g.fillRect(ix - 6, iy - 6, iw + 12, ih + 12 + 44);
      g.drawImage(this.map, ix, iy, iw, ih);
      g.fillStyle = "#8a0c12";
      g.fillRect(ix, iy + ih, iw, 44);
      const [A, B] = leadPair(night);
      text(g, f, `${night.parties[A].short} ${p.now.ev[A]} · ${p.now.ev[B]} ${night.parties[B].short}`, ix + iw / 2, iy + ih + 32, { size: 26, weight: 800, head: true, align: "center", color: "#fff3cf", max: iw - 20 });
    }
  }

  /** a heavy red curtain hanging from off the top, gathered toward the side it's on */
  private drape(g: CanvasRenderingContext2D, x: number, w: number, side: 1 | -1) {
    g.save();
    g.translate(x, -70);
    g.scale(side, 1);
    g.beginPath();
    g.moveTo(-20, 0);
    g.lineTo(w, 0);
    g.bezierCurveTo(w - 10, 300, w - 60, 560, w - 90, 1000);
    g.lineTo(-20, 1000);
    g.closePath();
    g.save();
    g.clip();
    g.fillStyle = "#8f1018";
    g.fillRect(-20, 0, w + 40, 1000);
    for (let i = 0; i < 9; i++) {
      const fx = i * (w / 8);
      g.fillStyle = lin(g, fx - 16, 0, fx + 16, 0, [[0, "rgba(40,0,6,0.65)"], [0.45, "rgba(255,120,110,0.28)"], [1, "rgba(40,0,6,0.6)"]]);
      g.beginPath();
      g.moveTo(fx - 16, 0);
      g.lineTo(fx + 16, 0);
      g.lineTo(fx * 0.62 + 12, 1000);
      g.lineTo(fx * 0.62 - 12, 1000);
      g.closePath();
      g.fill();
    }
    g.restore();
    g.lineWidth = 7;
    g.strokeStyle = GOLD;
    g.beginPath();
    g.moveTo(w, 0);
    g.bezierCurveTo(w - 10, 300, w - 60, 560, w - 90, 1000);
    g.stroke();
    g.restore();
  }
  private desk: HTMLCanvasElement | null = null;
  /** the desk: polished wood with a gilt moulding, the script squared on it, two microphones, a vase */
  private table(g: CanvasRenderingContext2D) {
    if (!this.desk) {
      const c = (this.desk = document.createElement("canvas"));
      c.width = 1640;
      c.height = 480;
      const x = c.getContext("2d")!;
      x.translate(0, 220);
      let seed = 31;
      const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      // the top, seen edge on, with the light along it
      x.fillStyle = lin(x, 0, 0, 0, 46, [[0, "#a86a3a"], [0.5, "#8a4f28"], [1, "#6e3b1c"]]);
      x.fillRect(0, 0, 1640, 46);
      x.fillStyle = lin(x, 400, 0, 1200, 0, [[0, "rgba(255,236,200,0)"], [0.5, "rgba(255,236,200,0.34)"], [1, "rgba(255,236,200,0)"]]);
      x.fillRect(0, 0, 1640, 46);
      x.fillStyle = lin(x, 0, 46, 0, 60, [[0, "#fbe39c"], [0.5, "#c7952f"], [1, "#7a5312"]]);
      x.fillRect(0, 46, 1640, 13);
      x.fillStyle = lin(x, 0, 59, 0, 260, [[0, "#5d2f17"], [0.2, "#7b4423"], [1, "#3c1d0e"]]);
      x.fillRect(0, 59, 1640, 201);
      // the grain
      for (let i = 0; i < 520; i++) {
        const y = 4 + r() * 256;
        const px = r() * 1640, w = 60 + r() * 280;
        x.strokeStyle = r() < 0.5 ? "rgba(30,10,2,0.16)" : "rgba(255,200,140,0.09)";
        x.lineWidth = 0.8 + r() * 1.4;
        x.beginPath();
        x.moveTo(px, y);
        x.bezierCurveTo(px + w * 0.3, y + (r() - 0.5) * 6, px + w * 0.6, y + (r() - 0.5) * 6, px + w, y + (r() - 0.5) * 5);
        x.stroke();
      }
      // the script
      for (let i = 5; i >= 0; i--) {
        x.fillStyle = i ? "#d9d2c2" : "#fbf8ef";
        x.beginPath();
        x.moveTo(566 + i * 0.6, 6 - i * 1.6 + 8);
        x.lineTo(836 + i * 0.6, 6 - i * 1.6 + 8);
        x.lineTo(862 + i * 0.6, 40 - i * 1.6);
        x.lineTo(540 + i * 0.6, 40 - i * 1.6);
        x.closePath();
        x.fill();
      }
      x.fillStyle = "rgba(60,50,60,0.45)";
      for (let i = 0; i < 6; i++) x.fillRect(572 - i * 3, 12 + i * 3.6, 250 + i * 6 - (i % 3) * 30, 1.2);
      // two microphones on bent stalks
      for (const [mx, tilt] of [[930, -22], [1000, -34]] as const) {
        x.strokeStyle = "#1b1b20";
        x.lineWidth = 9;
        x.lineCap = "round";
        x.beginPath();
        x.moveTo(mx, 22);
        x.bezierCurveTo(mx, -40, mx + tilt * 0.4, -80, mx + tilt, -120);
        x.stroke();
        x.strokeStyle = "rgba(255,255,255,0.28)";
        x.lineWidth = 2;
        x.beginPath();
        x.moveTo(mx - 2, 20);
        x.bezierCurveTo(mx - 2, -40, mx + tilt * 0.4 - 2, -80, mx + tilt - 2, -118);
        x.stroke();
        x.save();
        x.translate(mx + tilt, -138);
        x.rotate((tilt * Math.PI) / 260);
        rr(x, -17, -34, 34, 62, 16);
        x.fillStyle = lin(x, -17, 0, 17, 0, [[0, "#5a5d66"], [0.35, "#aab0bc"], [1, "#2c2e35"]]);
        x.fill();
        x.fillStyle = "rgba(0,0,0,0.4)";
        for (let gy = -28; gy < 12; gy += 5) for (let gx = -12; gx < 13; gx += 5) x.fillRect(gx, gy, 2.4, 2.4);
        x.fillStyle = GOLD;
        x.fillRect(-17, 14, 34, 5);
        x.restore();
        x.fillStyle = "#141418";
        x.beginPath();
        x.ellipse(mx, 24, 34, 9, 0, 0, Math.PI * 2);
        x.fill();
      }
      // a vase of azaleas
      x.save();
      x.translate(1260, 30);
      for (let i = 0; i < 130; i++) {
        const q = -Math.PI * (0.06 + 0.88 * r()), d = 40 + r() * 120;
        const fx = Math.cos(q) * d * 1.05, fy = -70 + Math.sin(q) * d;
        if (i < 46) {
          x.fillStyle = r() < 0.5 ? "#2f5a34" : "#46763f";
          x.beginPath();
          x.ellipse(fx, fy, 15, 6, r() * 3, 0, Math.PI * 2);
          x.fill();
          continue;
        }
        const c0 = ["#e4568f", "#f28ab2", "#c93a78", "#f7b1cb"][Math.floor(r() * 4)];
        for (let k = 0; k < 5; k++) {
          const w = (k / 5) * Math.PI * 2 + r();
          x.fillStyle = c0;
          x.beginPath();
          x.ellipse(fx + Math.cos(w) * 6, fy + Math.sin(w) * 5, 6.4, 4.6, w, 0, Math.PI * 2);
          x.fill();
        }
        x.fillStyle = "#fff0b8";
        x.fillRect(fx - 1.5, fy - 1.5, 3, 3);
      }
      x.beginPath();
      x.moveTo(-26, -74);
      x.bezierCurveTo(-20, -56, -50, -44, -46, -14);
      x.bezierCurveTo(-44, 0, 44, 0, 46, -14);
      x.bezierCurveTo(50, -44, 20, -56, 26, -74);
      x.closePath();
      x.fillStyle = lin(x, -48, 0, 48, 0, [[0, "#cfe0dc"], [0.3, "#f4fbf8"], [0.7, "#a9c4bf"], [1, "#6f8f8a"]]);
      x.fill();
      x.restore();
    }
    g.drawImage(this.desk, X0 - 100, 640, 1640, 480);
  }

  private mapShot(g: CanvasRenderingContext2D, p: Plan, now: number) {
    const f = this.f;
    const { night, placeName } = this.sc;
    g.fillStyle = lin(g, 0, 0, 0, 1080, [[0, "#1d4f8c"], [1, "#0b2a55"]]);
    g.fillRect(X0, 0, W, 1080);
    // a slow drift across the map
    const k = this.lite ? 0 : Math.sin(now * 0.12) * 10;
    const mw = W - 300;
    if (this.map) g.drawImage(this.map, 960 - mw / 2 + k, 260, mw, (mw * MAP_H) / MAP_W);
    // a title on a red strip
    g.fillStyle = "#8a0c12";
    g.fillRect(X0, 160, W, 76);
    g.fillStyle = GOLD;
    g.fillRect(X0, 232, W, 4);
    const x = keyRace(p.now, p.minute);
    text(g, f, x ? `${this.sc.title} · ${placeName(x.c)}` : this.sc.title, 960, 214, { size: 44, weight: 900, head: true, align: "center", color: "#fff3cf", max: W - 80 });
    void night;
    void this.pics;
  }
}
