// The streamer's night (the "neon" look): no studio. Between results, a synthwave holding screen
// (a starry dusk, a striped sun drifting, a neon grid rolling toward you, the channel's name in neon);
// once polls close, a screen-shared results page (white, a grey national map filling in, an
// electoral-vote bar, and a cursor that wanders to the race being watched with its tooltip).
import { fmt, pct, t } from "../../../i18n/core.ts";
import { keyRace, leadPair } from "../../nightScript.ts";
import { drawNation, fitFrame, LIGHT_MAP, placeBox } from "../maps.ts";
import type { Plan, Scene } from "../plan.ts";
import { alpha, avatar, lin, pc, picture, rr, text, type Fonts } from "./draw.ts";
import type { Pictures } from "./studio.ts";
import { bezier, clamp01, lerp } from "./three.ts";

const ease = bezier(0.45, 0, 0.2, 1);
const PINK = "#ff3d6e";
const CYAN = "#5ff2ff";

/** whether the stream is on its holding screen at this minute */
export const holding = (minute: number) => minute < 60 || minute % 45 >= 41;

export class NeonPainter {
  private stars: [number, number, number, number][] = [];
  private map: HTMLCanvasElement | null = null;
  private mapKey = "";
  private mapAt = -9;
  private cursor = { from: [960, 640], to: [960, 640], at: -9, key: "" };
  constructor(private sc: Scene, private f: Fonts, private pics: Pictures, private lite: boolean, private live: boolean) {
    // a fixed field of stars (a simple generator so every frame and every render agree)
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < (lite ? 140 : 320); i++) this.stars.push([rnd() * 1920, rnd() * 600, 0.6 + rnd() * 1.8, rnd() * 6.28]);
  }
  reset() {
    this.mapKey = "";
    this.cursor.at = -9;
  }

  draw(g: CanvasRenderingContext2D, p: Plan, now: number) {
    if (holding(p.minute)) this.holdingScreen(g, p, now);
    else this.page(g, p, now);
  }

  // ── the holding screen ─────────────────────────────────────────────────────
  private holdingScreen(g: CanvasRenderingContext2D, p: Plan, now: number) {
    const H0 = 640;
    g.fillStyle = lin(g, 0, 0, 0, H0, [[0, "#12061f"], [0.55, "#2c0b3a"], [0.85, "#5a1638"], [1, "#8a2a3a"]]);
    g.fillRect(0, 0, 1920, H0);
    // stars twinkle
    for (const [x, y, r, ph] of this.stars) {
      g.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now * 1.7 + ph));
      g.fillStyle = "#fff";
      g.fillRect(x, y, r, r);
    }
    g.globalAlpha = 1;
    // the sun drifts up and down behind the horizon, striped near its base
    const sy = H0 - 60 - 170 * (0.5 + 0.5 * Math.sin(now / 6));
    const R = 175;
    g.save();
    g.beginPath();
    g.rect(0, 0, 1920, H0);
    g.clip();
    g.shadowColor = PINK;
    g.shadowBlur = this.lite ? 0 : 80;
    g.fillStyle = lin(g, 0, sy - R, 0, sy + R, [[0, "#ff6a3d"], [0.55, "#ff3d6e"], [1, "#ff1fb4"]]);
    g.beginPath();
    g.arc(960, sy, R, 0, Math.PI * 2);
    g.fill();
    g.shadowBlur = 0;
    g.restore();
    // the stripes: bands of sky across the sun, thickening toward its base
    g.fillStyle = lin(g, 0, 0, 0, H0, [[0, "#12061f"], [0.55, "#2c0b3a"], [0.85, "#5a1638"], [1, "#8a2a3a"]]);
    for (let i = 0; i < 7; i++) {
      const y = sy + 20 + i * 24;
      if (y < H0) g.fillRect(960 - R - 4, y, R * 2 + 8, Math.min(2 + i * 1.6, H0 - y));
    }
    // the floor and its neon grid, rolling toward us
    g.fillStyle = lin(g, 0, H0, 0, 1080, [[0, "#0d0414"], [1, "#05010a"]]);
    g.fillRect(0, H0, 1920, 440);
    g.save();
    g.beginPath();
    g.rect(0, H0, 1920, 440);
    g.clip();
    g.strokeStyle = "rgba(170,250,255,0.85)";
    g.shadowColor = CYAN;
    g.shadowBlur = this.lite ? 0 : 12;
    g.lineWidth = 2;
    const vx = 960;
    for (let i = -22; i <= 22; i++) {
      g.beginPath();
      g.moveTo(vx + i * 14, H0);
      g.lineTo(vx + i * 210, 1080);
      g.stroke();
    }
    const roll = (now % 1.2) / 1.2;
    for (let k = 0; k < 14; k++) {
      const z = (k + 1 - roll) / 14; // 0 far .. 1 near
      const y = H0 + 440 * Math.pow(z, 2.2);
      g.globalAlpha = Math.min(1, z * 2.4);
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(1920, y);
      g.stroke();
    }
    g.restore();
    g.globalAlpha = 1;
    // the horizon glow
    g.fillStyle = lin(g, 0, H0 - 30, 0, H0 + 30, [[0, "rgba(255,61,110,0)"], [0.5, "rgba(255,61,110,0.55)"], [1, "rgba(255,61,110,0)"]]);
    g.fillRect(0, H0 - 30, 1920, 60);
    // the channel's name in neon
    const logo = this.pics.logo ? picture(this.pics.logo) : null;
    if (logo) {
      const k = Math.min(900 / logo.naturalWidth, 170 / logo.naturalHeight);
      g.save();
      g.shadowColor = PINK;
      g.shadowBlur = 40;
      g.drawImage(logo, 960 - (logo.naturalWidth * k) / 2, 780 - (logo.naturalHeight * k) / 2, logo.naturalWidth * k, logo.naturalHeight * k);
      g.restore();
    } else {
      const flick = this.lite || Math.floor(now * 7) % 37 !== 0;
      const name = t("nb.network");
      text(g, this.f, name, 960, 820, { size: 120, weight: 800, head: true, upper: true, align: "center", track: 0.04, color: flick ? "#ffd1dc" : "#7a2238", stroke: { c: PINK, w: 5 }, shadow: this.lite ? undefined : { c: PINK, blur: flick ? 50 : 8 }, max: 1260 });
    }
    // under the name: the show, or the last minutes before a poll closing
    const left = p.moment?.kind === "countdown" ? p.moment.end - 1 - p.minute : -1;
    const under = left > 0 ? `${t("nb.sCountdown")} ${fmt(left)}` : left === 0 ? t("nb.sClosed") : t("nb.show");
    text(g, this.f, under, 960, 896, { size: 40, weight: 700, head: true, upper: true, align: "center", track: 0.3, color: CYAN, shadow: this.lite ? undefined : { c: CYAN, blur: 20 }, max: 1200 });
  }

  // ── the screen-shared results page ─────────────────────────────────────────
  private page(g: CanvasRenderingContext2D, p: Plan, now: number) {
    const { night, names, placeName, counties, settings } = this.sc;
    const f = this.f;
    // the browser window
    g.fillStyle = "#dfe1e5";
    g.fillRect(0, 0, 1920, 1080);
    g.fillStyle = "#f1f3f4";
    g.fillRect(0, 0, 1920, 54);
    rr(g, 220, 10, 1480, 34, 17);
    g.fillStyle = "#ffffff";
    g.fill();
    text(g, f, "🔒  " + t("nb.neonUrl"), 248, 34, { size: 17, color: "#5f6368", max: 1420 });
    [["#ff5f57", 28], ["#febc2e", 56], ["#28c840", 84]].forEach(([c, x]) => {
      g.beginPath();
      g.arc(x as number, 27, 8, 0, Math.PI * 2);
      g.fillStyle = c as string;
      g.fill();
    });
    g.fillStyle = "#ffffff";
    g.fillRect(0, 54, 1920, 1026);
    // the page heading
    text(g, f, t("nb.neonTitle"), 160, 132, { size: 46, weight: 700, head: true, color: "#121212", max: 1600 });
    text(g, f, t("nb.neonSub", { time: this.sc.clockText(p.minute) }), 160, 170, { size: 20, color: "#5a5a5a", max: 1600 });
    // the electoral vote bar
    const [A, B] = leadPair(night);
    const bx = 160, bw = 1600, by = 236;
    const side = (j: number, right: boolean) => {
      const x = right ? bx + bw : bx;
      const al = right ? "right" : "left";
      avatar(g, f, right ? x - 64 : x, by - 30, 64, night.parties[j], this.pics.name(j), this.pics.pic(j));
      const nx = right ? x - 80 : x + 80;
      text(g, f, names.screen(j), nx, by - 2, { size: 22, weight: 700, color: "#121212", align: al, max: 420 });
      const won = p.now.won && night.winner === j;
      text(g, f, won && !right ? `${fmt(p.now.ev[j])} ✓` : won ? `✓ ${fmt(p.now.ev[j])}` : fmt(p.now.ev[j]), nx, by + 32, { size: 36, weight: 800, head: true, color: pc(night.parties[j]), align: al });
    };
    side(A, false);
    side(B, true);
    const yb = by + 62;
    g.fillStyle = "#e6e6e6";
    g.fillRect(bx, yb, bw, 22);
    const wA = (p.now.ev[A] / night.total) * bw, wB = (p.now.ev[B] / night.total) * bw;
    g.fillStyle = pc(night.parties[A]);
    g.fillRect(bx, yb, wA, 22);
    g.fillStyle = pc(night.parties[B]);
    g.fillRect(bx + bw - wB, yb, wB, 22);
    const mx = bx + ((night.majority - 0.5) / night.total) * bw;
    g.fillStyle = "#121212";
    g.fillRect(mx - 1, yb - 8, 2, 38);
    text(g, f, t("nb.toWin", { n: night.majority }), mx, yb + 50, { size: 17, weight: 600, color: "#121212", align: "center" });
    // the map (redrawn a few times a second at most while live)
    const MW = 1250, MH = 720, mx0 = 335, my0 = 342;
    const key = `${p.minute}|${settings.expanded}`;
    if (!this.map) {
      this.map = document.createElement("canvas");
      this.map.width = MW;
      this.map.height = MH;
    }
    if (key !== this.mapKey && (!this.live || now - this.mapAt > 0.4)) {
      this.mapKey = key;
      this.mapAt = now;
      drawNation(this.map.getContext("2d")!, MW, MH, night, p.now, counties, !!settings.expanded, LIGHT_MAP);
    }
    g.drawImage(this.map, mx0, my0, MW, MH);
    // the legend
    const lg: [string, string][] = [[pc(night.parties[A]), names.screen(A)], [pc(night.parties[B]), names.screen(B)], ["#dcdcdc", t("nb.neonCounting")]];
    lg.forEach(([c, s], i) => {
      g.fillStyle = c;
      g.fillRect(160, 420 + i * 34, 22, 22);
      text(g, f, s, 194, 438 + i * 34, { size: 17, color: "#333", max: 150 });
    });
    // the latest calls, in a plain list under the legend, the newest first
    const calls = p.now.contests.filter((q) => q.c.major && q.status === "called" && q.c.callAt !== null).sort((a, b) => b.c.callAt! - a.c.callAt!).slice(0, 9);
    if (calls.length) {
      text(g, f, t("live.stCalled"), 160, 562, { size: 18, weight: 700, head: true, color: "#121212", max: 180 });
      g.fillStyle = "#121212";
      g.fillRect(160, 572, 180, 2);
      calls.forEach((q, i) => {
        const y = 604 + i * 34;
        const col = pc(night.parties[q.c.winner]);
        const fresh = p.minute - q.c.callAt! < 4;
        if (fresh) {
          g.fillStyle = alpha(col, 0.14);
          g.fillRect(154, y - 24, 192, 32);
        }
        text(g, f, "✓", 160, y, { size: 17, weight: 900, color: col });
        const ew = text(g, f, fmt(q.c.ev), 340, y, { size: 17, weight: 700, color: "#121212", align: "right" });
        text(g, f, placeName(q.c), 182, y, { size: 17, weight: fresh ? 700 : 400, color: "#222", max: 150 - ew });
      });
    }
    // the cursor wanders to the race being watched, with its tooltip
    const x = keyRace(p.now, p.minute);
    let target: [number, number] = [mx0 + MW * 0.55, my0 + MH * 0.5];
    if (x) {
      const box = placeBox(x.c.place, !!settings.expanded);
      if (box) {
        const { s, ox, oy } = fitFrame(MW, MH, !!settings.expanded);
        target = [mx0 + ox + ((box[0] + box[2]) / 2) * s, my0 + oy + ((box[1] + box[3]) / 2) * s];
      }
    }
    const ck = x?.c.id ?? "none";
    if (ck !== this.cursor.key) {
      const cur = this.cursorAt(now);
      this.cursor = { from: cur, to: target, at: now, key: ck };
    } else this.cursor.to = target;
    const [cx, cy] = this.cursorAt(now);
    if (x && x.r > 0 && now - this.cursor.at > 0.9) {
      const rows = x.shares.map((v, j) => [v, j]).filter(([v]) => v > 0.004).sort((a, b) => b[0] - a[0]).slice(0, 3);
      const tw = 330, th = 64 + rows.length * 32;
      // beside the pointer, kept clear of the chat
      const tx = cx + 22 + tw > 1590 ? cx - 14 - tw : cx + 22, ty = Math.min(1060 - th, cy + 20);
      g.save();
      g.shadowColor = "rgba(0,0,0,0.25)";
      g.shadowBlur = 16;
      g.shadowOffsetY = 4;
      rr(g, tx, ty, tw, th, 4);
      g.fillStyle = "#fff";
      g.fill();
      g.restore();
      g.strokeStyle = "#d0d0d0";
      g.lineWidth = 1;
      rr(g, tx + 0.5, ty + 0.5, tw - 1, th - 1, 4);
      g.stroke();
      text(g, f, placeName(x.c), tx + 14, ty + 28, { size: 19, weight: 700, color: "#121212", max: tw - 110 });
      text(g, f, t("nb.in", { p: pct(x.r * 100, 0) }), tx + tw - 14, ty + 28, { size: 14, color: "#666", align: "right" });
      g.fillStyle = "#e6e6e6";
      g.fillRect(tx + 14, ty + 40, tw - 28, 1);
      rows.forEach(([v, j], i) => {
        const yy = ty + 66 + i * 32;
        g.fillStyle = pc(night.parties[j]);
        g.fillRect(tx + 14, yy - 14, 12, 12);
        text(g, f, names.screen(j), tx + 34, yy - 3, { size: 16, color: "#222", max: 130 });
        text(g, f, `${fmt(v * x.votes)}  ${pct(v * 100, 1)}`, tx + tw - 14, yy - 3, { size: 16, weight: 700, color: "#121212", align: "right" });
        if (x.status === "called" && j === x.c.winner) text(g, f, "✓", tx + 222, yy - 3, { size: 16, weight: 900, color: "#2e7d32" });
      });
    }
    // the pointer itself
    g.save();
    g.translate(cx, cy);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, 30);
    g.lineTo(8, 23);
    g.lineTo(14, 36);
    g.lineTo(19, 34);
    g.lineTo(13, 21);
    g.lineTo(23, 21);
    g.closePath();
    g.fillStyle = "#000";
    g.fill();
    g.strokeStyle = "#fff";
    g.lineWidth = 2;
    g.stroke();
    g.restore();
  }
  private cursorAt(now: number): [number, number] {
    const e = ease(clamp01((now - this.cursor.at) / 0.9));
    // a little hand-held wobble
    const w = this.lite ? 0 : 3;
    return [lerp(this.cursor.from[0], this.cursor.to[0], e) + w * Math.sin(now * 1.3), lerp(this.cursor.from[1], this.cursor.to[1], e) + w * Math.cos(now * 1.1)];
  }
}
