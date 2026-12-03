// The central broadcaster's night (the "central" look): no LED studio. One announcer in pink sits at a
// plain desk in front of a painted panorama of mountains, a lake and a rising sun, with a small picture
// of the map in the corner; for results the picture cuts to the map on a flat blue ground. Shots change
// with an iris wipe, the camera creeps in slowly, and the colours are a little washed out, like an old
// studio camera. Everything is drawn inside the 4:3 picture in the middle of the frame (the painter
// adds the red and gold panels at the sides).
import { t } from "../../../i18n/core.ts";
import { keyRace, leadPair } from "../../nightScript.ts";
import { member } from "../cast.tsx";
import { drawNation, MAP_H, MAP_W, type MapPal } from "../maps.ts";
import { BIG, type Plan, type Scene } from "../plan.ts";
import { lin, rad, rr, text, type Fonts } from "./draw.ts";
import { bust, type FaceState } from "./people.ts";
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
    drawNation(this.map.getContext("2d")!, MAP_W, MAP_H, night, p.now, counties, !!settings.expanded, PAL);
  }

  /** the painted backdrop: sky, a sun with rays, snow-capped mountains and a lake */
  private panorama() {
    if (this.pano) return this.pano;
    const c = (this.pano = document.createElement("canvas"));
    c.width = 1440;
    c.height = 800;
    const x = c.getContext("2d")!;
    x.fillStyle = lin(x, 0, 0, 0, 520, [[0, "#3f7fc4"], [0.6, "#9cc6e6"], [1, "#f6d9a8"]]);
    x.fillRect(0, 0, 1440, 800);
    x.save();
    x.translate(720, 430);
    for (let i = 0; i < 18; i++) {
      x.rotate(Math.PI / 9);
      x.fillStyle = "rgba(255,240,200,0.18)";
      x.beginPath();
      x.moveTo(0, 0);
      x.lineTo(-40, -900);
      x.lineTo(40, -900);
      x.closePath();
      x.fill();
    }
    x.restore();
    x.fillStyle = rad(x, 720, 430, 130, [[0, "#fff6d0"], [0.5, "#ffd56b"], [1, "rgba(255,200,90,0)"]]);
    x.fillRect(560, 280, 320, 300);
    const range = (pts: number[], fill: string) => {
      x.beginPath();
      x.moveTo(0, 800);
      for (let i = 0; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]);
      x.lineTo(1440, 800);
      x.closePath();
      x.fillStyle = fill;
      x.fill();
    };
    range([0, 470, 160, 380, 300, 440, 470, 300, 620, 420, 760, 350, 900, 430, 1080, 290, 1240, 410, 1440, 360], "#6f86a6");
    // snow on the far peaks
    x.fillStyle = "#f4f7fb";
    for (const [px, py] of [[470, 300], [1080, 290], [160, 380]]) {
      x.beginPath();
      x.moveTo(px, py);
      x.lineTo(px - 46, py + 40);
      x.lineTo(px - 16, py + 30);
      x.lineTo(px, py + 46);
      x.lineTo(px + 18, py + 30);
      x.lineTo(px + 48, py + 40);
      x.closePath();
      x.fill();
    }
    range([0, 560, 200, 470, 380, 540, 560, 480, 760, 560, 980, 470, 1200, 540, 1440, 480], "#3f5f4e");
    // the lake, with the sun's reflection
    x.fillStyle = lin(x, 0, 590, 0, 800, [[0, "#6aa3cf"], [1, "#2c5d8f"]]);
    x.fillRect(0, 590, 1440, 210);
    x.fillStyle = "rgba(255,230,160,0.35)";
    for (let i = 0; i < 9; i++) x.fillRect(720 - 90 + i * 4, 600 + i * 20, 180 - i * 8, 6);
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
    // the wall: blue panels, then the painting in a gold frame
    g.fillStyle = lin(g, 0, 0, 0, 1080, [[0, "#1d4f8c"], [1, "#0b2a55"]]);
    g.fillRect(X0 - 100, -60, W + 200, 1200);
    g.fillStyle = "rgba(255,255,255,0.05)";
    for (let x = X0; x < X0 + W; x += 180) g.fillRect(x, -60, 3, 1200);
    const px = 340, py = 60, pw = 1240, ph = 640;
    g.fillStyle = "#8a6a1e";
    g.fillRect(px - 18, py - 18, pw + 36, ph + 36);
    g.fillStyle = GOLD;
    g.fillRect(px - 10, py - 10, pw + 20, ph + 20);
    g.drawImage(this.panorama(), px, py, pw, ph);
    // the announcer, centred, a little left
    const m = member("central", 0);
    const breathe = Math.sin(now * 1.6) * 2;
    // her manner: still between lines; a nod on the beat and a forward lean on the strong words
    const talking = !!p.cap;
    const beat = talking ? Math.sin(now * 5.2) : 0;
    const lean = talking && Math.sin(now * 0.9) > 0.7 ? 1 : 0;
    g.save();
    g.translate(900, 470 + breathe);
    g.scale(1.55 + lean * 0.04, 1.55 + lean * 0.04);
    g.rotate(((beat * 1.6 + lean * -2) * Math.PI) / 180);
    bust(g, m, this.face(p, now));
    g.restore();
    // the desk: blue with a gold edge, and a microphone
    g.fillStyle = lin(g, 0, 840, 0, 1080, [[0, "#2a5fa8"], [1, "#123a73"]]);
    g.fillRect(X0 - 100, 860, W + 200, 260);
    g.fillStyle = GOLD;
    g.fillRect(X0 - 100, 850, W + 200, 12);
    g.fillStyle = "#222";
    g.fillRect(1160, 760, 8, 100);
    rr(g, 1148, 740, 32, 44, 14);
    g.fill();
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
    text(g, f, x ? `${t("nb.nation")} · ${placeName(x.c)}` : t("nb.nation"), 960, 214, { size: 44, weight: 900, head: true, align: "center", color: "#fff3cf", max: W - 80 });
    void night;
    void this.pics;
  }
}
