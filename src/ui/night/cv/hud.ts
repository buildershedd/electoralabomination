// The graphics over the canvas picture: the top bar, lower thirds, the crawl, the Theo Cam, stamps,
// the countdown, the heart monitor and the projection cards. Same design as the DOM graphics.
import { fmt, isLatin, num, pct, shownName, t, type Key } from "../../../i18n/core.ts";
import type { Contest } from "../../../engine/night.ts";
import { keyRace, leadPair, type Card, type Moment } from "../../nightScript.ts";
import { member } from "../cast.tsx";
import { silhouette } from "../maps.ts";
import { lineString, listText } from "../hud.tsx";
import type { Plan, Scene } from "../plan.ts";
import { BIG } from "../plan.ts";
import { alpha, avatar, lin, measure, mix, pc, picture, rad, rgba, rr, text, wrap, type Fonts } from "./draw.ts";
import { holding } from "./neon.ts";
import { theoHead } from "./people.ts";
import { CardPainter } from "./cards.ts";
import { Streamers } from "./streamers.ts";
import { personPhoto, type Pictures } from "./studio.ts";
import { bezier, chain, clamp01, easeOut, lerp, plane, RX, RY, T, type View } from "./three.ts";

const STAMP: Partial<Record<Moment["kind"], Key>> = {
  first: "nb.sFirst", mega: "nb.sMega", landslide: "nb.sLandslide", nail: "nb.sNail", flip24: "nb.sFlip", shock: "nb.sShock", third: "nb.sThird", leadflip: "nb.sLead", batch: "nb.sBatch", nomajority: "nb.sHouse",
};
const ECG: [number, number][] = [[0, 100], [520, 100], [560, 100], [590, 30], [620, 170], [650, 100], [900, 100], [940, 100], [970, 20], [1000, 180], [1030, 100], [1300, 100], [1340, 100], [1370, 40], [1400, 160], [1430, 100], [1920, 100]];
const bounce = bezier(0.2, 1.3, 0.4, 1);
const projIn = bezier(0.16, 0.84, 0.3, 1.1);
const popIn = bezier(0.2, 1.6, 0.4, 1);
const CARD_VIEW: View = { d: 1500, cx: 960, cy: 540 };

/** a number that glides to new values (like the CSS transitions on the bars) */
class Tween {
  private from = 0;
  private to = 0;
  private at = -9;
  get(target: number, now: number, dur = 0.7) {
    if (target !== this.to) {
      this.from = this.value(now, dur);
      this.to = target;
      this.at = now;
    }
    return this.value(now, dur);
  }
  private value(now: number, dur: number) {
    return lerp(this.from, this.to, easeOut(clamp01((now - this.at) / dur)));
  }
}

export class HudPainter {
  private seen = new Map<string, number>();
  private ev = [new Tween(), new Tween(), new Tween(), new Tween()];
  private cardTex: HTMLCanvasElement | null = null;
  private marks = new Map<string, HTMLCanvasElement | null>();
  constructor(
    private sc: Scene,
    private f: Fonts,
    private pics: Pictures,
    private k: number,
    private lite: boolean,
    private reduced: boolean,
  ) {}
  reset() {
    this.seen.clear();
    this.crew?.reset();
  }
  /** seconds since `key` first appeared */
  age(key: string, now: number) {
    if (!this.seen.has(key)) this.seen.set(key, now);
    return now - this.seen.get(key)!;
  }
  private A = (n: number) => (this.reduced ? Math.max(n, 99) : n);
  private get L() {
    return this.sc.look;
  }
  /** dark text on a light ground */
  private inkOn(bg: string) {
    const [r, g, b] = rgba(bg);
    return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#111111" : "#ffffff";
  }
  private logo = () => (this.pics.logo ? picture(this.pics.logo) : null);

  draw(g: CanvasRenderingContext2D, p: Plan, now: number, playing: boolean) {
    if (this.L.id === "neon") {
      this.neonHud(g, p, now, playing);
      return;
    }
    // stacked like the DOM graphics: heart monitor, Theo Cam, countdown, card, bars, stamp, flash
    if (p.moment?.kind === "nail") this.ecg(g, now);
    if (this.L.id === "public" && !p.card && !p.showCam) this.swingometer(g, p, now);
    if (p.showCam && this.L.id !== "central") this.theoCam(g, p, now);
    else this.seen.delete("camOn");
    if (p.moment?.kind === "countdown") this.countdown(g, p.moment, p.minute, now);
    if (p.card) this.card(g, p.card, now);
    this.scoreboard(g, p, now);
    if (p.cap) this.caption(g, p, now);
    else this.keyRaceLower(g, p, now);
    if (this.L.id === "central") {
      // the crawl, shrunk into the 4:3 picture
      g.save();
      g.translate(240, 270);
      g.scale(0.75, 0.75);
      this.ticker(g, p, now);
      g.restore();
    } else if (this.L.id !== "board" && this.L.id !== "public") this.ticker(g, p, now);
    if (this.L.id === "alert" && !p.card && p.fresh && BIG.has(p.fresh.kind)) this.alertBanner(g, p, now);
    // the studio stamps its moments over its cards; the other looks' cards say it themselves
    if (p.moment && p.moment.kind !== "countdown" && p.minute - p.moment.start < 3 && (this.L.id === "studio" || !p.card)) this.stamp(g, p.moment, p.momentColor, now);
    if (p.fresh && BIG.has(p.fresh.kind) && !this.reduced) {
      const a = this.age(`flash${p.fresh.start}`, now);
      if (a < 0.7) {
        g.save();
        g.globalAlpha = 0.9 * (1 - a / 0.7);
        g.fillStyle = rad(g, 960, 540, 1100, [[0, "#fff"], [0.55, p.momentColor], [0.9, alpha(p.momentColor, 0)]]);
        g.fillRect(0, 0, 1920, 1080);
        g.restore();
      }
    }
    if (p.minute < 1 && !playing) {
      g.fillStyle = "rgba(0,0,0,0.5)";
      g.fillRect(0, 0, 1920, 1080);
      text(g, this.f, t("nb.standby"), 960, 562, { size: 64, weight: 800, head: true, align: "center", upper: true, track: 0.06 });
    }
  }

  // ── top bar ────────────────────────────────────────────────────────────────
  private topBar(g: CanvasRenderingContext2D, p: Plan, now: number) {
    const { night, names, accent } = this.sc;
    const f = this.f;
    g.fillStyle = lin(g, 0, 0, 0, 124, [[0, "rgba(0,0,0,0.75)"], [1, "rgba(0,0,0,0)"]]);
    g.fillRect(0, 0, 1920, 124);
    this.bug(g);
    // the race
    const [A, B] = leadPair(night);
    const x0 = 384, x1 = 1556;
    const side = (j: number, right: boolean) => {
      const party = night.parties[j];
      const col = pc(party);
      const won = p.now.won && night.winner === j;
      const fx = right ? x1 - 94 : x0;
      g.save();
      g.shadowColor = "rgba(0,0,0,0.5)";
      g.shadowBlur = 18;
      g.shadowOffsetY = 6;
      g.beginPath();
      g.arc(fx + 47, 62, 47, 0, Math.PI * 2);
      g.fillStyle = col;
      g.fill();
      g.restore();
      if (won) {
        g.beginPath();
        g.arc(fx + 47, 62, 50, 0, Math.PI * 2);
        g.lineWidth = 5;
        g.strokeStyle = accent;
        g.stroke();
      }
      avatar(g, f, fx + 4, 19, 86, party, this.pics.name(j), this.pics.pic(j));
      const v = Math.round(this.ev[right ? 1 : 0].get(p.now.ev[j], now));
      const tx = right ? fx - 14 : fx + 108;
      const al = right ? "right" : "left";
      const w1 = text(g, f, fmt(v), tx, 74, { size: 64, weight: 800, head: true, align: al });
      const w2 = text(g, f, names.screen(j), tx, 102, { size: 20, color: "#e2e7f2", align: al, max: 300 });
      return 108 + Math.max(w1, w2);
    };
    const wa = side(A, false);
    const wb = side(B, true);
    const bx0 = x0 + wa + 20, bx1 = x1 - wb - 20;
    const bw = Math.max(80, bx1 - bx0);
    rr(g, bx0, 42, bw, 30, 4);
    g.fillStyle = "rgba(255,255,255,0.13)";
    g.fill();
    g.save();
    rr(g, bx0, 42, bw, 30, 4);
    g.clip();
    const total = night.total;
    const wA = (this.ev[0].get(p.now.ev[A], now) / total) * bw;
    const wB = (this.ev[1].get(p.now.ev[B], now) / total) * bw;
    g.fillStyle = pc(night.parties[A]);
    g.fillRect(bx0, 42, wA, 30);
    let ox = bx0 + wA;
    night.parties.forEach((party, j) => {
      if (j === A || j === B || !p.now.ev[j]) return;
      const w = (p.now.ev[j] / total) * bw;
      g.fillStyle = pc(party);
      g.fillRect(ox, 42, w, 30);
      ox += w;
    });
    g.fillStyle = pc(night.parties[B]);
    g.fillRect(bx0 + bw - wB, 42, wB, 30);
    g.restore();
    const mx = bx0 + ((night.majority - 0.5) / total) * bw;
    g.save();
    g.shadowColor = "rgba(0,0,0,0.6)";
    g.shadowBlur = 8;
    g.fillStyle = "#fff";
    g.fillRect(mx - 2, 33, 4, 48);
    g.restore();
    text(g, f, t("nb.toWin", { n: night.majority }), bx0 + bw / 2, 102, { size: 18, weight: 600, color: "#e7ebf5", align: "center", upper: true, track: 0.08, max: bw });
    this.clock(g, p, 1884, 26);
  }
  /** the live badge and the clock under it, right-aligned at x */
  private clock(g: CanvasRenderingContext2D, p: Plan, x: number, y: number, color = "#ffffff") {
    const f = this.f;
    const lw = measure(g, f, t("nb.live"), { size: 18, weight: 800, upper: true, track: 0.1 }) + 24;
    rr(g, x - lw, y, lw, 28, this.L.round);
    g.fillStyle = this.L.live;
    g.fill();
    text(g, f, t("nb.live"), x - lw / 2, y + 21, { size: 18, weight: 800, upper: true, track: 0.1, align: "center" });
    text(g, f, t("nb.clock", { time: this.sc.clockText(p.minute) }), x, y + 70, { size: 34, weight: 700, head: true, align: "right", max: 300, color, shadow: color === "#ffffff" ? { c: "rgba(0,0,0,0.6)", blur: 8, x: 0, y: 2 } : undefined });
  }

  // ── the scoreboard, laid out per look ─────────────────────────────────────
  private scoreboard(g: CanvasRenderingContext2D, p: Plan, now: number) {
    const id = this.L.id;
    if (id === "board") this.scoreBottom(g, p, now);
    else if (id === "alert") this.scoreSide(g, p, now);
    else if (id === "public") this.scoreTable(g, p, now);
    else if (id === "central") this.scoreCenter(g, p, now);
    else this.topBar(g, p, now);
  }
  /** an electoral-vote count that glides, per party slot */
  private evOf(p: Plan, j: number, slot: number, now: number) {
    return Math.round(this.ev[slot].get(p.now.ev[j], now));
  }
  /** the big board: a full-width scoreboard along the bottom, the two tickets in their colours at the ends */
  private scoreBottom(g: CanvasRenderingContext2D, p: Plan, now: number) {
    const { night, names } = this.sc;
    const f = this.f;
    const L = this.L;
    this.bug(g);
    this.clock(g, p, 1884, 26);
    const e = easeOut(clamp01(this.age("score", now) / this.A(0.6)));
    const y = 950 + 140 * (1 - e), h = 130;
    g.fillStyle = lin(g, 0, y, 0, y + h, [[0, L.bar[0]], [1, L.bar[1]]]);
    g.fillRect(0, y, 1920, h);
    g.fillStyle = "#ffffff";
    g.fillRect(0, y, 1920, 4);
    const [A, B] = leadPair(night);
    const BW = 500;
    [A, B].forEach((j, i) => {
      const right = i === 1;
      const party = night.parties[j];
      const col = pc(party);
      const x = right ? 1920 - BW : 0;
      g.fillStyle = lin(g, x, 0, x + BW, 0, right ? [[0, alpha(col, 0.55)], [0.25, col], [1, col]] : [[0, col], [0.75, col], [1, alpha(col, 0.55)]]);
      g.fillRect(x, y + 4, BW, h - 4);
      const ax = right ? 1920 - 130 : 26;
      g.beginPath();
      g.arc(ax + 52, y + 67, 54, 0, Math.PI * 2);
      g.fillStyle = "#ffffff";
      g.fill();
      avatar(g, f, ax + 2, y + 17, 100, party, this.pics.name(j), this.pics.pic(j));
      const won = p.now.won && night.winner === j;
      const nx = right ? 1920 - 156 : 156;
      const al = right ? "right" : "left";
      text(g, f, fmt(this.evOf(p, j, i, now)), nx, y + 92, { size: 84, weight: 900, head: true, align: al });
      text(g, f, (won ? "✓ " : "") + names.screen(j), right ? nx - 190 : nx + 190, y + 60, { size: 26, weight: 800, head: true, upper: true, align: al, max: 150 });
      text(g, f, party.short, right ? nx - 190 : nx + 190, y + 96, { size: 20, weight: 600, align: al, color: "rgba(255,255,255,0.8)", max: 150 });
    });
    // the bar between, with the majority mark
    const bx0 = BW + 40, bx1 = 1920 - BW - 40, bw = bx1 - bx0;
    rr(g, bx0, y + 34, bw, 36, 18);
    g.fillStyle = "rgba(255,255,255,0.14)";
    g.fill();
    g.save();
    rr(g, bx0, y + 34, bw, 36, 18);
    g.clip();
    const tot = night.total;
    g.fillStyle = pc(night.parties[A]);
    g.fillRect(bx0, y + 34, (this.ev[0].get(p.now.ev[A], now) / tot) * bw, 36);
    const wb = (this.ev[1].get(p.now.ev[B], now) / tot) * bw;
    g.fillStyle = pc(night.parties[B]);
    g.fillRect(bx1 - wb, y + 34, wb, 36);
    g.restore();
    const mx = bx0 + ((night.majority - 0.5) / tot) * bw;
    g.fillStyle = "#ffffff";
    g.fillRect(mx - 2, y + 24, 4, 56);
    text(g, f, t("nb.toWin", { n: night.majority }), mx, y + 108, { size: 22, weight: 800, head: true, upper: true, align: "center", track: 0.06, max: bw });
  }
  /** the alert desk: a tote board down the left edge, each ticket's count stacked in a chrome frame */
  private scoreSide(g: CanvasRenderingContext2D, p: Plan, now: number) {
    const { night, names } = this.sc;
    const f = this.f;
    this.bug(g);
    this.clock(g, p, 1884, 26);
    const e = easeOut(clamp01(this.age("score", now) / this.A(0.6)));
    const x = 20 - 340 * (1 - e), y = 128, w = 300, h = 862;
    g.fillStyle = lin(g, 0, y - 6, 0, y + h + 6, [[0, "#ffffff"], [0.1, "#9aa6bd"], [0.5, "#e8edf5"], [0.9, "#7d889e"], [1, "#ffffff"]]);
    g.fillRect(x - 6, y - 6, w + 12, h + 12);
    g.fillStyle = lin(g, 0, y, 0, y + h, [[0, "#163a9c"], [1, "#071a55"]]);
    g.fillRect(x, y, w, h);
    g.fillStyle = "#d71920";
    g.fillRect(x, y, w, 56);
    text(g, f, t("nb.toWin", { n: night.majority }), x + w / 2, y + 39, { size: 26, weight: 900, head: true, upper: true, italic: true, align: "center", max: w - 20 });
    const [A, B] = leadPair(night);
    [B, A].forEach((j, i) => {
      const party = night.parties[j];
      const col = pc(party);
      const by = y + 76 + i * 390;
      const won = p.now.won && night.winner === j;
      g.fillStyle = col;
      g.fillRect(x, by, w, 14);
      avatar(g, f, x + w / 2 - 80, by + 30, 160, party, this.pics.name(j), this.pics.pic(j));
      if (won) {
        g.beginPath();
        g.arc(x + w / 2 + 64, by + 170, 26, 0, Math.PI * 2);
        g.fillStyle = "#ffffff";
        g.fill();
        text(g, f, "✓", x + w / 2 + 64, by + 181, { size: 30, weight: 900, align: "center", color: "#d71920" });
      }
      const v = this.evOf(p, j, j === A ? 0 : 1, now);
      text(g, f, fmt(v), x + w / 2, by + 290, { size: 104, weight: 900, head: true, italic: true, align: "center", shadow: { c: "rgba(0,0,0,0.45)", blur: 0, x: 4, y: 4 } });
      text(g, f, names.screen(j), x + w / 2, by + 330, { size: 26, weight: 800, head: true, upper: true, italic: true, align: "center", max: w - 24 });
      // how far to the majority
      g.fillStyle = "rgba(255,255,255,0.15)";
      g.fillRect(x + 20, by + 348, w - 40, 12);
      g.fillStyle = col;
      g.fillRect(x + 20, by + 348, (w - 40) * Math.min(1, this.ev[j === A ? 0 : 1].get(p.now.ev[j], now) / night.majority), 12);
    });
  }
  /** the public broadcaster: a plain results table under the corner block */
  private scoreTable(g: CanvasRenderingContext2D, p: Plan, now: number) {
    const { night, names } = this.sc;
    const f = this.f;
    this.bug(g);
    this.clock(g, p, 1884, 26);
    const [A, B] = leadPair(night);
    const others = night.parties.map((_, j) => j).filter((j) => j !== A && j !== B && p.now.ev[j] > 0);
    const rows = [A, B, ...others].slice(0, 4);
    const x = 36, y = 140, w = 540, rh = 58;
    const e = clamp01(this.age("score", now) / this.A(0.3));
    g.save();
    g.beginPath();
    g.rect(x, y, w * easeOut(e), 60 + rows.length * rh + 14);
    g.clip();
    g.fillStyle = "rgba(255,255,255,0.97)";
    g.fillRect(x, y, w, 60 + rows.length * rh + 14);
    text(g, f, t("nv.evTitle"), x + 18, y + 38, { size: 22, weight: 700, head: true, color: "#111", max: 300 });
    text(g, f, t("nb.toWin", { n: night.majority }), x + w - 18, y + 38, { size: 18, color: "#555", align: "right", max: 200 });
    g.fillStyle = "#dddddd";
    g.fillRect(x + 18, y + 54, w - 36, 2);
    rows.forEach((j, i) => {
      const party = night.parties[j];
      const ry = y + 62 + i * rh;
      const v = i < 2 ? this.evOf(p, j, i, now) : p.now.ev[j];
      g.fillStyle = pc(party);
      g.fillRect(x + 18, ry + 8, 12, rh - 16);
      text(g, f, party.short, x + 44, ry + 26, { size: 22, weight: 700, head: true, color: "#111", max: 120 });
      text(g, f, names.screen(j), x + 44, ry + 48, { size: 16, color: "#555", max: 260 });
      // a thin bar of the count, out of the majority
      g.fillStyle = "#eeeeee";
      g.fillRect(x + 320, ry + 24, 120, 10);
      g.fillStyle = pc(party);
      g.fillRect(x + 320, ry + 24, 120 * Math.min(1, v / night.majority), 10);
      text(g, f, fmt(v), x + w - 18, ry + 38, { size: 32, weight: 700, head: true, color: "#111", align: "right" });
    });
    g.restore();
  }
  /** the central broadcaster: a gold-framed red banner at the top of the 4:3 picture */
  private scoreCenter(g: CanvasRenderingContext2D, p: Plan, now: number) {
    const { night, names } = this.sc;
    const f = this.f;
    g.save();
    g.translate(232, 0);
    this.bug(g);
    g.restore();
    this.clock(g, p, 1660, 24, "#fff3cf");
    const e = easeOut(clamp01(this.age("score", now) / this.A(0.8)));
    const cx = 960, w = 640 * e, y = 22, h = 112;
    if (w < 4) return;
    g.fillStyle = "#f2c14e";
    g.fillRect(cx - w / 2 - 6, y - 6, w + 12, h + 12);
    g.fillStyle = lin(g, 0, y, 0, y + h, [[0, "#c4161f"], [1, "#7a0a0e"]]);
    g.fillRect(cx - w / 2, y, w, h);
    if (e < 0.98) return;
    const [A, B] = leadPair(night);
    [A, B].forEach((j, i) => {
      const party = night.parties[j];
      const right = i === 1;
      const nx = right ? cx + 284 : cx - 284;
      const al = right ? "right" : "left";
      g.fillStyle = pc(party);
      g.fillRect(right ? cx + 300 : cx - 312, y + 10, 12, h - 20);
      text(g, f, fmt(this.evOf(p, j, i, now)), nx, y + 66, { size: 56, weight: 900, head: true, align: al, color: "#fff3cf" });
      text(g, f, names.screen(j), nx, y + 98, { size: 18, weight: 700, align: al, color: "#ffe2a6", max: 190 });
    });
    g.fillStyle = "#f2c14e";
    star(g, cx, y + 44, 22);
    text(g, f, t("nb.toWin", { n: night.majority }), cx, y + 98, { size: 18, weight: 700, head: true, align: "center", color: "#f2c14e", max: 150 });
  }

  // ── the network bug, dressed per look ─────────────────────────────────────
  private bug(g: CanvasRenderingContext2D) {
    const f = this.f;
    const L = this.L;
    const logo = this.logo();
    const net = t("nb.network"), show = t("nb.show");
    const drawLogo = (x: number, y: number, w: number, h: number) => {
      if (!logo) return false;
      const k = Math.min(w / logo.naturalWidth, h / logo.naturalHeight);
      g.drawImage(logo, x, y + h / 2 - (logo.naturalHeight * k) / 2, logo.naturalWidth * k, logo.naturalHeight * k);
      return true;
    };
    if (L.id === "alert") {
      // a bevelled box: the channel on flag-blue with a red shelf under it
      g.fillStyle = lin(g, 0, 22, 0, 82, [[0, "#2a55c8"], [0.5, "#0e2f8f"], [1, "#081d63"]]);
      g.fillRect(36, 22, 300, 60);
      g.fillStyle = lin(g, 0, 22, 0, 30, [[0, "rgba(255,255,255,0.5)"], [1, "rgba(255,255,255,0)"]]);
      g.fillRect(36, 22, 300, 8);
      g.fillStyle = L.accent;
      g.fillRect(36, 82, 300, 22);
      if (!drawLogo(48, 26, 276, 52)) text(g, f, net, 186, 66, { size: 34, weight: 900, head: true, upper: true, align: "center", italic: true, max: 276 });
      text(g, f, show, 186, 99, { size: 16, weight: 800, head: true, upper: true, align: "center", track: 0.1, italic: true, max: 280 });
      return;
    }
    if (L.id === "public") {
      // a plain red block with the channel in white
      g.fillStyle = L.accent;
      g.fillRect(36, 28, 270, 66);
      if (!drawLogo(48, 32, 246, 58)) text(g, f, net, 54, 72, { size: 32, weight: 700, head: true, max: 236 });
      text(g, f, show, 36, 116, { size: 18, weight: 700, head: true, color: "#ffffff", max: 300 });
      return;
    }
    if (L.id === "central") {
      // gold lettering with a red star, as on the state channel's corner
      g.save();
      g.fillStyle = "#c8102e";
      star(g, 62, 58, 22);
      g.restore();
      if (!drawLogo(96, 26, 260, 64)) text(g, f, net, 96, 70, { size: 36, weight: 900, head: true, color: "#f2c14e", max: 300, shadow: { c: "#5a0a0a", blur: 0, x: 2, y: 2 } });
      text(g, f, show, 96, 98, { size: 18, weight: 700, head: true, color: "#ffe2a6", max: 300 });
      return;
    }
    // the studio and the big board: a bar and the channel's name
    g.fillStyle = L.accent;
    g.fillRect(36, 26, 8, 72);
    if (!drawLogo(62, 26, 290, 72)) {
      text(g, f, net, 62, 58, { size: 32, weight: 800, head: true, upper: true, track: 0.02, max: 290 });
      text(g, f, show, 62, 88, { size: 21, weight: 600, head: true, upper: true, track: 0.08, color: L.id === "board" ? "#9fc0ff" : L.accent, max: 290 });
    }
  }

  // ── the alert banner (the cable look) ─────────────────────────────────────
  private alertBanner(g: CanvasRenderingContext2D, p: Plan, now: number) {
    const key = `alert${p.card ? p.card.start : p.fresh?.start}`;
    const a = this.age(key, now);
    if (a > 5) return;
    const f = this.f;
    const e = easeOut(clamp01(a / this.A(0.35)));
    const y = 130;
    const w = 1920 * e;
    g.save();
    g.beginPath();
    g.rect(0, y, w, 78);
    g.clip();
    const on = this.reduced || Math.floor(a / 0.4) % 2 === 0;
    g.fillStyle = lin(g, 0, y, 0, y + 78, on ? [[0, "#ff4d55"], [0.5, "#d71920"], [1, "#8d0d12"]] : [[0, "#e23a42"], [0.5, "#b8141a"], [1, "#6d0a0d"]]);
    g.fillRect(0, y, 1920, 78);
    g.fillStyle = lin(g, 0, y, 0, y + 6, [[0, "#ffffff"], [1, "#c9d1df"]]);
    g.fillRect(0, y, 1920, 5);
    g.fillRect(0, y + 73, 1920, 5);
    // diagonal hatching at the start
    g.fillStyle = "rgba(255,255,255,0.18)";
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.moveTo(40 + i * 26, y + 73);
      g.lineTo(56 + i * 26, y + 5);
      g.lineTo(66 + i * 26, y + 5);
      g.lineTo(50 + i * 26, y + 73);
      g.closePath();
      g.fill();
    }
    text(g, f, t("nb.alertBanner"), 230, y + 54, { size: 44, weight: 900, head: true, upper: true, italic: true, track: 0.04, max: 900 });
    const sub = p.card ? (p.card.kind === "win" ? t("nb.sWin") : t("nb.projWinner")) : t("nb.results");
    text(g, f, sub, 1880, y + 52, { size: 30, weight: 800, head: true, upper: true, italic: true, align: "right", color: "#ffe7e8", max: 760 });
    g.restore();
  }

  // ── the swingometer (the public broadcaster's look) ───────────────────────
  private swing = new Tween();
  private swingometer(g: CanvasRenderingContext2D, p: Plan, now: number) {
    const { night, names } = this.sc;
    const f = this.f;
    const [A, B] = leadPair(night);
    const a = p.now.popular[A] ?? 0, b = p.now.popular[B] ?? 0;
    const m = a + b > 0 ? (a - b) / (a + b) : 0;
    // ±15 points fills the dial; the needle leans toward whoever leads
    const v = this.swing.get(Math.max(-1, Math.min(1, m / 0.15)), now, 1.6);
    const cx = 1740, cy = 330, R = 130;
    g.save();
    g.fillStyle = "rgba(255,255,255,0.96)";
    g.fillRect(cx - 160, 150, 320, 230);
    g.fillStyle = this.L.accent;
    g.fillRect(cx - 160, 150, 320, 6);
    text(g, f, t("nb.swing"), cx - 144, 186, { size: 20, weight: 700, head: true, color: "#111" });
    // the two halves of the dial
    const half = (from: number, to: number, c: string) => {
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, R, from, to);
      g.closePath();
      g.fillStyle = c;
      g.fill();
    };
    half(Math.PI, Math.PI * 1.5, pc(night.parties[A]));
    half(Math.PI * 1.5, Math.PI * 2, pc(night.parties[B]));
    // graduations
    g.strokeStyle = "rgba(255,255,255,0.8)";
    g.lineWidth = 2;
    for (let i = 1; i < 12; i++) {
      const ang = Math.PI + (i / 12) * Math.PI;
      g.beginPath();
      g.moveTo(cx + Math.cos(ang) * (R - 18), cy + Math.sin(ang) * (R - 18));
      g.lineTo(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R);
      g.stroke();
    }
    g.beginPath();
    g.arc(cx, cy, R * 0.42, Math.PI, Math.PI * 2);
    g.fillStyle = "#ffffff";
    g.fill();
    // the needle
    const ang = -Math.PI / 2 - v * (Math.PI / 2) * 0.92;
    g.strokeStyle = "#111";
    g.lineWidth = 6;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(ang) * (R + 6), cy + Math.sin(ang) * (R + 6));
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, 10, 0, Math.PI * 2);
    g.fillStyle = "#111";
    g.fill();
    const lead = m >= 0 ? A : B;
    text(g, f, `${night.parties[lead].short} +${pct(Math.abs(m) * 100, 1)}`, cx, cy + 36, { size: 24, weight: 800, head: true, align: "center", color: "#111", max: 300 });
    text(g, f, names.screen(A), cx - R, cy + 36, { size: 13, color: "#444", align: "left", max: 90 });
    text(g, f, names.screen(B), cx + R, cy + 36, { size: 13, color: "#444", align: "right", max: 90 });
    g.restore();
  }

  private crew: Streamers | null = null;
  // ── the stream: captions as subtitles, a corner bug, cards as page pop-ups ─
  private neonHud(g: CanvasRenderingContext2D, p: Plan, now: number, playing: boolean) {
    const f = this.f;
    const hold = holding(p.minute);
    if (p.card) this.card(g, p.card, now);
    (this.crew ??= new Streamers(this.sc, f, this.lite, this.reduced)).draw(g, p);
    // live badge and the channel's corner mark
    const lw = measure(g, f, t("nb.live"), { size: 18, weight: 800, upper: true, track: 0.06 }) + 34;
    rr(g, 36, 1010, lw, 30, 4);
    g.fillStyle = this.L.live;
    g.fill();
    g.beginPath();
    g.arc(52, 1025, 5, 0, Math.PI * 2);
    g.fillStyle = "#fff";
    g.fill();
    text(g, f, t("nb.live"), 64, 1032, { size: 18, weight: 800, upper: true, track: 0.06 });
    if (!hold) text(g, f, t("nb.network"), 1584, 1040, { size: 24, weight: 800, head: true, upper: true, align: "right", color: "rgba(0,0,0,0.35)", max: 500 });
    // subtitles
    if (p.cap) {
      const line = p.cap.line;
      const s = `${shownName(member(this.L.id, line.who).name)}: ${lineString(line)}`;
      const lines = wrap(g, f, s, 1180, { size: 34 });
      const shown = lines.slice(-2);
      const lh = 46;
      const top = 1000 - 70 - shown.length * lh;
      shown.forEach((l, i) => {
        const w = measure(g, f, l, { size: 34 });
        g.fillStyle = "rgba(8,8,8,0.75)";
        g.fillRect(960 - w / 2 - 12, top + i * lh, w + 24, lh);
        text(g, f, l, 960, top + i * lh + 34, { size: 34, align: "center", color: "#fff" });
      });
    }
    if (p.moment && p.moment.kind !== "countdown" && p.minute - p.moment.start < 3 && hold) this.stamp(g, p.moment, p.momentColor, now);
    if (p.moment?.kind === "countdown") this.countdown(g, p.moment, p.minute, now);
    if (p.minute < 1 && !playing) {
      g.fillStyle = "rgba(0,0,0,0.5)";
      g.fillRect(0, 0, 1920, 1080);
      text(g, f, t("nb.standby"), 960, 562, { size: 64, weight: 800, head: true, align: "center", upper: true, track: 0.06 });
    }
  }

  // ── lower thirds ───────────────────────────────────────────────────────────
  private lowerBox(g: CanvasRenderingContext2D, key: string, h: number, now: number): number {
    const id = this.L.id;
    // where the look puts its lower thirds (the box is drawn from x 36 to 1884, bottom at 998)
    const place: Record<string, [number, number, number]> = { board: [0, -58, 1], alert: [350, 998, 0.83], public: [60, 1030, 0.78], central: [240, 1022, 0.75] };
    const pl = place[id];
    if (pl) {
      const [px, py, k] = pl;
      if (id === "board") g.translate(0, py);
      else {
        g.translate(id === "central" ? px : px - 36 * k, py - 998 * k);
        g.scale(k, k);
      }
    }
    const age = this.age(key, now);
    const yy = 1080 - 82 - h;
    if (id === "board") {
      // wiped on from the left, behind a white edge
      const a = easeOut(clamp01(age / this.A(0.45)));
      g.beginPath();
      g.rect(36, yy - 14, 1848 * a, h + 50);
      g.clip();
      if (a < 1) {
        g.fillStyle = "#ffffff";
        g.fillRect(36 + 1848 * a - 10, yy - 4, 10, h + 4);
      }
    } else if (id === "alert") {
      // flips down from its top edge with a bounce
      const a = clamp01(age / this.A(0.5));
      const k = bounce(a);
      g.translate(0, yy);
      g.scale(1, Math.max(0.02, k));
      g.translate(0, -yy);
    } else if (id === "public") {
      // a quick, plain wipe and fade
      const a = clamp01(age / this.A(0.25));
      g.globalAlpha = a;
      g.beginPath();
      g.rect(36, yy - 14, 1848 * easeOut(a), h + 50);
      g.clip();
    } else if (id === "central") {
      // grows from the middle
      const a = easeOut(clamp01(age / this.A(0.6)));
      g.translate(960, yy + h / 2);
      g.scale(Math.max(0.02, a), 1);
      g.translate(-960, -(yy + h / 2));
    }
    const a = clamp01(age / this.A(0.4));
    const e = id === "studio" || id === "neon" ? easeOut(a) : 1;
    const y = yy + 24 * (1 - e);
    if (id === "studio" || id === "neon") g.globalAlpha = e;
    // a soft shadow under the bar (a gradient: blurred shadows are costly to draw every frame)
    g.fillStyle = lin(g, 0, y + h, 0, y + h + 30, [[0, "rgba(0,0,0,0.45)"], [1, "rgba(0,0,0,0)"]]);
    g.fillRect(36, y + h, 1848, 30);
    g.fillStyle = lin(g, 36, 0, 1884, 0, [[0, this.L.bar[0]], [1, this.L.bar[1]]]);
    g.fillRect(36, y, 1848, h);
    g.fillStyle = this.sc.accent;
    g.fillRect(36, y - 4, 1848, 4);
    if (this.L.id === "alert") {
      // a chrome edge, and a white flash as it lands
      g.fillStyle = lin(g, 0, y - 10, 0, y - 4, [[0, "#ffffff"], [1, "#9aa6bd"]]);
      g.fillRect(36, y - 10, 1848, 6);
      const fl = 1 - clamp01((age - 0.35) / 0.35);
      if (fl > 0 && age > 0.3 && !this.reduced) {
        g.fillStyle = `rgba(255,255,255,${0.7 * fl})`;
        g.fillRect(36, y, 1848, h);
      }
    } else if (this.L.id === "central") {
      g.fillStyle = "#f2c14e";
      g.fillRect(36, y + h - 4, 1848, 4);
      // gold sparkles at the ends as it opens
      if (age < 1.1 && !this.reduced) {
        const k = 1 - age / 1.1;
        g.save();
        g.globalAlpha = k;
        g.fillStyle = "#fff2b0";
        for (const sx of [36, 1884]) star(g, sx, y + h / 2, 30 * k + 8);
        g.restore();
      }
    }
    return y;
  }
  private tag(g: CanvasRenderingContext2D, y: number, h: number, big: string, small: string | null, bg: string, ink: string): number {
    const f = this.f;
    const w = Math.max(300, Math.min(420, Math.max(measure(g, f, big, { size: 30, weight: 800, head: true, upper: true }), small ? measure(g, f, small, { size: 18, weight: 600 }) : 0) + 48));
    g.fillStyle = bg;
    g.fillRect(36, y, w, h);
    const mid = y + h / 2;
    text(g, f, big, 60, small ? mid - 2 : mid + 11, { size: 30, weight: 800, head: true, upper: true, color: ink, max: w - 48, italic: this.L.italic });
    if (small) text(g, f, small, 60, mid + 24, { size: 18, weight: 600, color: ink, max: w - 48 });
    return w;
  }
  private caption(g: CanvasRenderingContext2D, p: Plan, now: number) {
    const line = p.cap!.line;
    const c = member(this.L.id, line.who);
    const s = lineString(line);
    const name = shownName(c.name);
    const role = t(c.role);
    const tw = Math.max(300, Math.min(420, Math.max(measure(g, this.f, name, { size: 30, weight: 800, head: true, upper: true }), measure(g, this.f, role, { size: 18, weight: 600 })) + 48));
    const lines = wrap(g, this.f, s, 1848 - tw - 56, { size: 29, color: this.L.barText });
    const h = Math.max(112, lines.length * 37.7 + 28);
    g.save();
    const y = this.lowerBox(g, `cap${p.capKey}`, h, now);
    this.tag(g, y, h, name, role, c.accent, "#fff");
    const ty = y + h / 2 - ((lines.length - 1) * 37.7) / 2 + 10;
    lines.forEach((l, i) => text(g, this.f, l, 36 + tw + 28, ty + i * 37.7, { size: 29, color: this.L.barText }));
    g.restore();
  }
  private keyRaceLower(g: CanvasRenderingContext2D, p: Plan, now: number) {
    const { night, names, placeName, accent, clockText } = this.sc;
    const f = this.f;
    const x = keyRace(p.now, p.minute);
    g.save();
    if (!x && p.minute >= 60) {
      // nothing left to watch: the national popular vote
      const y = this.lowerBox(g, "popular", 112, now);
      const w = this.tag(g, y, 112, t("nb.popular"), null, accent, this.L.onAccent);
      const [A, B] = leadPair(night);
      const status = t("nb.counted", { p: pct(p.now.share * 100, 0) });
      text(g, f, status, 1860, y + 66, { size: 20, color: this.L.soft, align: "right", max: 360 });
      const sw = Math.min(360, measure(g, f, status, { size: 20 }));
      let cx = 36 + w + 24;
      const each = Math.min(520, (1860 - sw - 40 - cx - 30) / 2);
      [A, B].forEach((j) => {
        const party = night.parties[j];
        const v = p.now.counted ? p.now.popular[j] / p.now.counted : 0;
        g.fillStyle = pc(party);
        g.fillRect(cx, y + 91, each, 5);
        avatar(g, f, cx + 4, y + 25, 58, party, this.pics.name(j), this.pics.pic(j));
        const pw = text(g, f, pct(v * 100, 1), cx + each - 12, y + 72, { size: 38, weight: 800, head: true, align: "right", color: this.L.barText });
        text(g, f, names.screen(j), cx + 74, y + 54, { size: 22, weight: 600, max: each - 74 - pw - 20, color: this.L.barText });
        text(g, f, fmt(p.now.popular[j]), cx + 74, y + 80, { size: 17, color: this.L.soft, max: each - 74 - pw - 20 });
        cx += each + 30;
      });
      g.restore();
      return;
    }
    if (!x) {
      const first = night.contests.filter((c) => c.major && c.close === 60).sort((a, b) => b.ev - a.ev).slice(0, 6);
      const y = this.lowerBox(g, "pre", 112, now);
      const w = this.tag(g, y, 112, t("nb.firstClose", { time: clockText(60) }), null, accent, this.L.onAccent);
      text(g, f, listText(first.map(placeName)), 36 + w + 28, y + 66, { size: 29, max: 1848 - w - 56, color: this.L.barText });
      g.restore();
      return;
    }
    const y = this.lowerBox(g, `kr${x.c.id}`, 112, now);
    const w = this.tag(g, y, 112, placeName(x.c), t("n.ev", { n: x.c.ev }), accent, this.L.onAccent);
    if (x.r <= 0) {
      text(g, f, t("nb.waitingFirst"), 36 + w + 28, y + 66, { size: 29, max: 1848 - w - 56, color: this.L.barText });
      g.restore();
      return;
    }
    const called = x.status === "called";
    const rows = x.shares.map((v, j) => [v, j]).filter(([v]) => v > 0.004).sort((a, b) => b[0] - a[0]).slice(0, 3);
    // status on the right
    const status = called ? t("nb.projected") : x.status === "close" ? t("nb.tooClose") : t("nb.tooEarly");
    const sw = measure(g, f, status, { size: 17, weight: 800, upper: true, track: 0.05 }) + 24;
    rr(g, 1860 - sw, y + 26, sw, 28, this.L.round);
    g.fillStyle = called ? "#1f9d55" : x.status === "close" ? "#ffd23f" : "#2a3350";
    g.fill();
    text(g, f, status, 1860 - sw / 2, y + 47, { size: 17, weight: 800, upper: true, track: 0.05, align: "center", color: called ? "#fff" : x.status === "close" ? "#111" : "#ffd23f" });
    text(g, f, t("nb.in", { p: pct(x.r * 100, 0) }), 1860, y + 86, { size: 18, color: this.L.soft, align: "right" });
    let cx = 36 + w + 24;
    const room = 1860 - Math.max(sw, 120) - 30 - cx;
    const each = Math.min(470, (room - 30 * (rows.length - 1)) / Math.max(1, rows.length));
    rows.forEach(([v, j]) => {
      const party = night.parties[j];
      const col = pc(party);
      const won = called && j === x.c.winner;
      if (won) {
        g.fillStyle = alpha(col, 0.22);
        g.fillRect(cx, y + 16, each, 80);
      }
      g.fillStyle = col;
      g.fillRect(cx, y + 91, each, 5);
      avatar(g, f, cx + 4, y + 25, 58, party, this.pics.name(j), this.pics.pic(j));
      const pw = text(g, f, pct(v * 100, 1), cx + each - 12, y + 72, { size: 38, weight: 800, head: true, align: "right", color: this.L.barText });
      text(g, f, names.screen(j), cx + 74, y + 54, { size: 22, weight: 600, max: each - 74 - pw - 20, color: this.L.barText });
      text(g, f, fmt(v * x.votes), cx + 74, y + 80, { size: 17, color: this.L.soft, max: each - 74 - pw - 20 });
      if (won) {
        g.beginPath();
        g.arc(cx + 4, y + 26, 14, 0, Math.PI * 2);
        g.fillStyle = "#1f9d55";
        g.fill();
        text(g, f, "✓", cx + 4, y + 32, { size: 17, weight: 900, align: "center" });
      }
      cx += each + 30;
    });
    g.restore();
  }

  // ── the crawl ──────────────────────────────────────────────────────────────
  private ticker(g: CanvasRenderingContext2D, p: Plan, now: number) {
    const f = this.f;
    const L = this.L;
    const sep = this.inkOn(L.ticker) === "#111111" ? "rgba(0,0,0,0.16)" : "rgba(255,255,255,0.16)";
    g.fillStyle = L.ticker;
    g.fillRect(0, 1014, 1920, 66);
    g.fillStyle = sep;
    g.fillRect(0, 1014, 1920, 2);
    const lw = measure(g, f, t(this.L.id === "central" ? "nb.newsLabel" : "nb.results"), { size: 25, weight: 800, head: true, upper: true, track: 0.06 }) + 48;
    type Bit = { s: string; o: Parameters<typeof text>[5]; w: number };
    if (this.tick?.minute !== p.minute) this.tick = { minute: p.minute, ...this.tickLayout(g, p) };
    const { pieces, widths, one } = this.tick;
    const dur = Math.max(30, pieces.length * 5);
    const off = this.reduced ? 0 : ((now / dur) % 1) * one;
    g.save();
    g.beginPath();
    g.rect(lw, 1016, 1920 - lw, 64);
    g.clip();
    let x = lw - off;
    for (let rep = 0; rep < 3 && x < 1920; rep++) {
      pieces.forEach((bits: Bit[], i: number) => {
        if (x + widths[i] > lw && x < 1920) {
          let bx = x + 28;
          bits.forEach((b) => {
            text(g, f, b.s, bx, 1056, b.o);
            bx += b.w + 12;
          });
          g.fillStyle = sep;
          g.fillRect(x + widths[i] - 2, 1028, 2, 40);
        }
        x += widths[i];
      });
    }
    g.restore();
    g.fillStyle = L.tickerLabel;
    g.fillRect(0, 1016, lw, 64);
    text(g, f, t(L.id === "central" ? "nb.newsLabel" : "nb.results"), lw / 2, 1057, { size: 25, weight: 800, head: true, upper: true, track: 0.06, align: "center", color: L.tickerLabelInk, italic: L.italic });
  }
  private tick: { minute: number; pieces: { s: string; o: Parameters<typeof text>[5]; w: number }[][]; widths: number[]; one: number } | null = null;
  private tickLayout(g: CanvasRenderingContext2D, p: Plan) {
    const { night, placeName, clockText } = this.sc;
    const f = this.f;
    type Bit = { s: string; o: Parameters<typeof text>[5]; w: number };
    const items = p.now.contests.filter((x) => x.c.major && x.r > 0).sort((a, b) => placeName(a.c).localeCompare(placeName(b.c)));
    const ink = this.inkOn(this.L.ticker);
    const raw: Omit<Bit, "w">[][] = items.map((x) => {
      const top = x.shares.map((v, j) => [v, j]).sort((a, b) => b[0] - a[0]).slice(0, 2);
      return [
        { s: placeName(x.c), o: { size: 25, weight: 700, head: true, upper: true, color: ink, italic: this.L.italic } },
        ...top.map(([v, j]) => ({ s: `${night.parties[j].short} ${pct(v * 100, 1)}`, o: { size: 24, weight: 700, color: pc(night.parties[j]) } })),
        { s: x.status === "called" ? "✓" : t("nb.in", { p: pct(x.r * 100, 0) }), o: { size: 18, color: ink === "#111111" ? "#5a6478" : "#9aa6c3" } },
      ];
    });
    if (!raw.length) raw.push([{ s: t("nb.firstClose", { time: clockText(60) }), o: { size: 24, color: ink } }]);
    if (this.L.id === "central") {
      // the announcements run between the results
      const sl = (["nb.slogan1", "nb.slogan2", "nb.slogan3", "nb.slogan4"] as const).map((k) => [{ s: `★ ${t(k)}`, o: { size: 25, weight: 700, head: true, color: "#f2c14e" } }]);
      const mixed: typeof raw = [];
      raw.forEach((r, i) => {
        if (i % 3 === 0) mixed.push(sl[(i / 3) % sl.length]);
        mixed.push(r);
      });
      raw.length = 0;
      raw.push(...mixed);
    }
    const pieces: Bit[][] = raw.map((bits) => bits.map((b) => ({ ...b, w: measure(g, f, b.s, b.o) })));
    const widths = pieces.map((bits) => 56 + bits.reduce((a, b) => a + b.w + 12, -12) + 2);
    const one = widths.reduce((a, b) => a + b, 0);
    return { pieces, widths, one };
  }

  // ── the Theo Cam ───────────────────────────────────────────────────────────
  private theoCam(g: CanvasRenderingContext2D, p: Plan, now: number) {
    const f = this.f;
    const a = this.age(`cam${p.moment && BIG.has(p.moment.kind) ? p.moment.start : "x"}`, now);
    const enter = this.age("camOn", now);
    const e = bounce(clamp01(enter / this.A(0.45)));
    let rot = lerp(-12, -2, e), sc = lerp(0.3, 1, e), dx = 0, dy = 0;
    if (p.moment && BIG.has(p.moment.kind) && a > 0.45 && a < 1.65) {
      const ph = ((a - 0.45) % 0.4) / 0.4;
      const k = ph < 0.25 ? ph / 0.25 : ph < 0.75 ? 1 - ((ph - 0.25) / 0.5) * 2 : -1 + (ph - 0.75) / 0.25;
      rot += k > 0 ? 5 * k : 4 * k;
      dx = k > 0 ? -8 * k : -8 * k;
      dy = k > 0 ? 4 * k : 4 * k;
    }
    const W = 380, H = 4 + 40 + 290 + 36 + 4;
    g.save();
    g.globalAlpha = Math.min(1, e * 1.5);
    g.translate(1884 - W / 2 + dx, 150 + H / 2 + dy);
    g.rotate((rot * Math.PI) / 180);
    g.scale(sc, sc);
    g.translate(-W / 2, -H / 2);
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.fillRect(8, 18, W, H);
    g.fillStyle = this.sc.accent;
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#05070f";
    g.fillRect(4, 4, W - 8, H - 8);
    g.fillStyle = this.sc.accent;
    g.fillRect(4, 4, W - 8, 40);
    text(g, f, `★  ${this.L.id === "studio" ? t("nb.cam") : t("nv.cam", { name: shownName(member(this.L.id, 1).name.split(" ")[0]) })}  ★`, W / 2, 34, { size: 26, weight: 900, head: true, upper: true, track: 0.06, align: "center", color: "#0b0f1a", max: W - 30 });
    // the view: Theo's face, hand-held
    g.save();
    g.beginPath();
    g.rect(4, 44, W - 8, 290);
    g.clip();
    g.fillStyle = rad(g, W / 2, 44 + 87, 260, [[0, "#2c3d6c"], [0.7, "#0b1020"]]);
    g.fillRect(4, 44, W - 8, 290);
    const hh = Math.sin((now / 3.2) * Math.PI * 2);
    const pose = p.theoPose;
    const pa = this.age(`tc${pose}${p.moment?.start ?? ""}`, now);
    g.translate(W / 2 + 3 * hh, 44 + 290 * (120 / 260) - 2 * hh);
    g.rotate((0.6 * hh * Math.PI) / 180);
    if (pose === "spin") g.rotate(((8 * Math.sin((now / 0.6) * Math.PI * 2)) * Math.PI) / 180);
    const s = 290 / 260;
    g.scale(s, s);
    const fig = personPhoto(this.pics, 1, "figure");
    const ph = (now % 0.34) / 0.17;
    const talking = p.speaker === 1 && pose !== "shock" && pose !== "faint" && pose !== "cheer";
    if (fig) {
      // a whole-figure picture: the top of it, filling the frame
      g.scale(260 / 290, 260 / 290);
      const k = Math.max(372 / fig.naturalWidth, 290 / (fig.naturalHeight * 0.55));
      const bob = talking ? -3 * (ph < 1 ? ph : 2 - ph) : 0;
      g.drawImage(fig, (-fig.naturalWidth * k) / 2, -140 + bob, fig.naturalWidth * k, fig.naturalHeight * k);
    } else {
    const bp = now % 5.5;
    theoHead(
      g,
      {
        talk: talking ? 0.5 - 0.5 * Math.cos(Math.PI * (ph < 1 ? ph : 2 - ph)) : -1,
        mouth: pose === "shock" || pose === "faint" ? "o" : pose === "cheer" ? "smile" : "talk",
        sweat: pose === "sweat" || pose === "shock" ? now : -1,
        brows: pose === "shock" ? 9 : 0,
        blink: bp > 5.17 && bp < 5.39 ? 0.12 : 1,
      },
      (h) => {
        if (pose === "shock" && pa < 1.2) {
          const q = (pa % 0.3) / 0.3;
          const k = q < 0.3 ? q / 0.3 : 1 - (q - 0.3) / 0.7;
          h.translate(0, -18 * k);
          h.scale(1 + 0.08 * k, 1 + 0.08 * k);
        } else if (pose === "cheer") {
          const q = (now % 0.7) / 0.35;
          const k = q < 1 ? q : 2 - q;
          h.translate(0, -22 * k);
          h.rotate((2 * k * Math.PI) / 180);
        } else if (pose === "sweat") h.translate(Math.floor(now / 0.025) % 2 ? 2 : -2, 0);
        else if (pose === "faint") {
          const k = easeOut(clamp01(pa / 1.2));
          h.rotate((24 * k * Math.PI) / 180);
          h.translate(0, 30 * k);
        }
      },
      personPhoto(this.pics, 1, "head"),
      member(this.L.id, 1),
    );
    }
    g.restore();
    if (Math.floor(now) % 2 === 0) text(g, f, "● REC", 16, 70, { size: 20, weight: 800, color: "#ff3b3b" });
    g.fillStyle = "#1d1407";
    g.fillRect(4, 334, W - 8, 36);
    text(g, f, `☕ ${t("nb.coffee", { n: 1 + Math.floor(p.minute / 50) })}`, 16, 360, { size: 21, weight: 700, color: "#ffe2a6", max: W - 30 });
    g.restore();
  }

  // ── stamps, countdown, heart monitor ───────────────────────────────────────
  private stamp(g: CanvasRenderingContext2D, m: Moment, color: string, now: number) {
    const key = STAMP[m.kind];
    if (!key) return;
    const a = this.age(`stamp${m.kind}${m.start}`, now) / this.A(2.8);
    if (a > 1) return;
    const e = (u: number) => bounce(u);
    let sc = 1, rot = -8, op = 1, dy = 0;
    if (a < 0.12) {
      const u = e(a / 0.12);
      sc = lerp(4, 1, u);
      op = clamp01(u);
    } else if (a < 0.17) {
      const u = (a - 0.12) / 0.05;
      sc = lerp(1, 1.08, u);
      rot = lerp(-8, -6, u);
    } else if (a < 0.24) {
      const u = (a - 0.17) / 0.07;
      sc = lerp(1.08, 1, u);
      rot = lerp(-6, -8, u);
    } else if (a > 0.82) {
      const u = (a - 0.82) / 0.18;
      op = 1 - u;
      sc = lerp(1, 0.9, u);
      dy = -0.3 * u;
    }
    const f = this.f;
    const s = t(key);
    const tw = measure(g, f, s, { size: 140, weight: 900, head: true, upper: true });
    const W = tw + 96 + 24, H = 140 + 32 + 24;
    g.save();
    g.globalAlpha = op;
    g.translate(960, 432 + dy * H);
    g.rotate((rot * Math.PI) / 180);
    g.scale(sc, sc);
    if ((m.kind === "shock" || m.kind === "third") && !this.reduced) g.translate(Math.floor(now / 0.035) % 2 ? 2 : -2, 0);
    rr(g, -W / 2, -H / 2, W, H, 16);
    g.fillStyle = "rgba(0,0,0,0.4)";
    g.fill();
    g.lineWidth = 12;
    g.strokeStyle = color;
    if (m.kind === "nail") g.setLineDash([36, 18]);
    rr(g, -W / 2 + 6, -H / 2 + 6, W - 12, H - 12, 12);
    g.stroke();
    g.setLineDash([]);
    text(g, f, s, 7, 52 + 7, { size: 140, weight: 900, head: true, upper: true, align: "center", color: "#000" });
    text(g, f, s, 0, 52, { size: 140, weight: 900, head: true, upper: true, align: "center", color: "#fff", stroke: { c: color, w: 6 }, shadow: this.lite ? undefined : { c: color, blur: 40 } });
    g.restore();
  }
  private countdown(g: CanvasRenderingContext2D, m: Moment, minute: number, now: number) {
    const f = this.f;
    const left = m.end - 1 - minute;
    const a = this.age(`cd${m.start}|${left}`, now);
    const u = clamp01(a / this.A(left > 0 ? 0.9 : 0.6));
    const k = u < 0.45 ? easeOut(u / 0.45) : 1;
    g.save();
    g.translate(960, 508);
    if (left > 0) {
      text(g, f, t("nb.sCountdown"), 0, -170, { size: 40, weight: 800, head: true, color: this.sc.accent, upper: true, track: 0.2, align: "center", shadow: { c: "#000", blur: 20 } });
      g.globalAlpha = k;
      g.scale(lerp(2.4, 1, k), lerp(2.4, 1, k) * lerp(0.35, 1, k));
      text(g, f, fmt(left), 0, 130, { size: 380, weight: 900, head: true, align: "center", shadow: this.lite ? undefined : { c: this.sc.accent, blur: 30 } });
    } else {
      g.globalAlpha = k;
      g.scale(lerp(2.4, 1, k), lerp(2.4, 1, k) * lerp(0.35, 1, k));
      text(g, f, t("nb.sClosed"), 0, 52, { size: 150, weight: 900, head: true, align: "center", upper: true, shadow: { c: "#e5252a", blur: 50 }, max: 1800 });
    }
    g.restore();
  }
  private ecg(g: CanvasRenderingContext2D, now: number) {
    const lens: number[] = [0];
    for (let i = 1; i < ECG.length; i++) lens.push(lens[i - 1] + Math.hypot(ECG[i][0] - ECG[i - 1][0], ECG[i][1] - ECG[i - 1][1]));
    const L = lens[lens.length - 1];
    const start = (-1.3 + 1.3 * ((now % 1.5) / 1.5)) * L;
    const a = Math.max(0, start), b = Math.min(L, start + 0.3 * L);
    if (b <= a) return;
    const at = (d: number): [number, number] => {
      let i = 1;
      while (i < lens.length - 1 && lens[i] < d) i++;
      const f = (d - lens[i - 1]) / Math.max(1e-6, lens[i] - lens[i - 1]);
      return [lerp(ECG[i - 1][0], ECG[i][0], f), 400 + lerp(ECG[i - 1][1], ECG[i][1], f)];
    };
    g.save();
    g.beginPath();
    g.moveTo(...at(a));
    for (let i = 0; i < ECG.length; i++) if (lens[i] > a && lens[i] < b) g.lineTo(ECG[i][0], 400 + ECG[i][1]);
    g.lineTo(...at(b));
    g.strokeStyle = "#4dff88";
    g.lineWidth = 6;
    g.lineJoin = "round";
    g.shadowColor = "#4dff88";
    g.shadowBlur = 10;
    g.stroke();
    g.restore();
  }

  // ── projection cards ───────────────────────────────────────────────────────
  private cardsOf: CardPainter | null = null;
  private card(g: CanvasRenderingContext2D, card: Card, now: number) {
    const { night } = this.sc;
    const age = this.age(`card${card.kind}${card.start}`, now);
    if (this.L.id !== "studio") {
      // every other look calls races its own way (cards.ts)
      (this.cardsOf ??= new CardPainter(this.sc, this.f, this.pics, this.lite, this.reduced)).draw(g, card, age);
      return;
    }
    const a = this.reduced ? 99 : age;
    // dim the studio behind
    g.save();
    g.globalAlpha = clamp01(a / 0.5);
    g.fillStyle = rad(g, 960, 486, 1150, [[0, "rgba(0,0,0,0.2)"], [1, "rgba(0,0,0,0.62)"]]);
    g.fillRect(0, 0, 1920, 1080);
    g.restore();
    const win = card.kind === "win" && night.winner >= 0;
    const many = card.kind === "calls" && card.ids.length > 1;
    const W = card.kind !== "calls" ? 1340 : many ? 1400 : 1240;
    // the card is painted flat, then set in 3D: it flies in, turns to its resting tilt, and floats
    const M = 90;
    const H = this.paintCard(card, a, W, M);
    const tex = this.cardTex!;
    // the rays behind the winner
    if (win && !this.lite) {
      const col = pc(night.parties[night.winner]);
      g.save();
      g.translate(960, 505);
      g.rotate(((now % 14) / 14) * Math.PI * 2);
      const R = 1500;
      for (let d = 0; d < 360; d += 18) {
        g.beginPath();
        g.moveTo(0, 0);
        g.arc(0, 0, R, (d * Math.PI) / 180, ((d + 6) * Math.PI) / 180);
        g.closePath();
        g.fillStyle = rad(g, 0, 0, R, [[0, alpha(col, 0.55)], [0.16, alpha(col, 0.55)], [0.56, alpha(col, 0)]]);
        g.fill();
      }
      g.restore();
    }
    let tr = chain();
    const u = clamp01(a / 1.15);
    if (u < 0.78) {
      const e = projIn(u / 0.78);
      tr = chain(T(lerp(-500, 16, e), lerp(90, -6, e), lerp(-2400, 70, e)), RY(lerp(-80, 5, e)), RX(lerp(14, 0, e)));
    } else if (u < 1) {
      const e = projIn((u - 0.78) / 0.22);
      tr = chain(T(lerp(16, 0, e), lerp(-6, 0, e), lerp(70, 0, e)), RY(lerp(5, 0, e)));
    }
    const op = clamp01(u / 0.5);
    let ry = 11, rx = 4, fy = 0;
    if (a > 1.2 && !this.reduced) {
      const ph = (((a - 1.2) % 6) / 6) * 2;
      const e = ph < 1 ? (1 - Math.cos(Math.PI * ph)) / 2 : (1 - Math.cos(Math.PI * (2 - ph))) / 2;
      ry = lerp(11, 8, e);
      rx = lerp(4, 2.5, e);
      fy = -12 * e;
    }
    const shiftX = many ? 0 : -55;
    const m = chain(T(shiftX, -35, 0), tr, RY(ry), RX(rx), T(0, fy, 0));
    plane(g, CARD_VIEW, m, W + M * 2, H + M * 2, tex, tex.width, tex.height, 12, op);
  }

  /** paint the card flat (with its own entrance animations); returns its height */
  private paintCard(card: Card, a: number, W: number, M: number): number {
    const { night, names, placeName, clockText, accent } = this.sc;
    const f = this.f;
    const win = card.kind === "win" && night.winner >= 0;
    const many = card.kind === "calls" && card.ids.length > 1;
    const list = card.ids.map((id) => night.contests.find((c) => c.id === id)!).filter(Boolean);
    const groups = new Map<number, Contest[]>();
    for (const c of list) groups.set(c.winner, [...(groups.get(c.winner) ?? []), c]);
    // layout
    const tabH = 76, bannerY = tabH + 10, bannerH = 96, bodyY = bannerY + bannerH;
    let bodyH = card.kind === "calls" ? 330 : 360;
    if (many) {
      const cols = groups.size;
      const per = cols === 1 ? 3 : 2;
      const most = Math.max(...[...groups.values()].map((cs) => Math.ceil(cs.length / per)));
      bodyH = 22 + 112 + 16 + most * 45 + 24;
    }
    const H = bodyY + bodyH + 8 + 52;
    const k = Math.min(1, this.k * 1.05);
    const pw = Math.round((W + M * 2) * k), ph = Math.round((H + M * 2) * k);
    if (!this.cardTex) this.cardTex = document.createElement("canvas");
    const c = this.cardTex;
    if (c.width !== pw || c.height !== ph) {
      c.width = pw;
      c.height = ph;
    }
    const x = c.getContext("2d")!;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, pw, ph);
    x.setTransform(k, 0, 0, k, M * k, M * k);
    const party = card.kind === "calls" ? (many ? null : night.parties[list[0]?.winner ?? 0]) : win ? night.parties[night.winner] : null;
    const col = party ? pc(party) : "#8b1d24";
    // the tab: office, place, electoral votes (slides in)
    {
      const u = clamp01((a - 0.35) / 0.5);
      const e = bounce(u);
      x.save();
      x.globalAlpha = clamp01(e * 1.2);
      x.translate(34 - 80 * (1 - e), 0);
      const office = t("nb.office");
      const mid = card.kind === "calls" ? (many ? t("nb.clock", { time: clockText(card.t) }) : placeName(list[0])) : t("nb.nation");
      const right = card.kind === "win" && win ? t("n.ev", { n: night.finalEV[night.winner] }) : card.kind === "nomajority" ? t("nb.toWin", { n: night.majority }) : t("n.ev", { n: list.reduce((s, c) => s + c.ev, 0) });
      const ow = measure(x, f, office, { size: 40, weight: 900, head: true, upper: true }) + 48 + 42;
      const rw = measure(x, f, right, { size: 28, weight: 800, head: true, upper: true }) + 40;
      const mw = Math.min(W - 34 - ow - rw - 20, measure(x, f, mid, { size: 48, weight: 900, head: true, upper: true, track: 0.02 }) + 56);
      const L = this.L;
      x.fillStyle = lin(x, 0, 0, 0, tabH, [[0, L.tabLight[0]], [1, L.tabLight[1]]]);
      x.fillRect(0, 0, ow, tabH);
      text(x, f, "★", 24, 50, { size: 30, color: many ? "#c8102e" : col });
      text(x, f, office, 66, 54, { size: 40, weight: 900, head: true, upper: true, color: L.tabInk, italic: L.italic });
      x.fillStyle = lin(x, 0, 0, 0, tabH, [[0, L.tabMid[0]], [1, L.tabMid[1]]]);
      x.fillRect(ow, 0, mw, tabH);
      if (L.ornate) {
        x.fillStyle = rad(x, ow + mw * 0.2, 0, mw * 0.7, [[0, alpha(mix(L.tabMid[0], "#ffffff", 0.25), 1)], [1, alpha(L.tabMid[0], 0)]]);
        x.fillRect(ow, 0, mw, tabH);
      }
      text(x, f, mid, ow + 28, 56, { size: 48, weight: 900, head: true, upper: true, track: 0.02, max: mw - 56, color: this.inkOn(L.tabMid[0]), italic: L.italic });
      x.fillStyle = L.tabDark;
      x.fillRect(ow + mw, 0, rw, tabH);
      text(x, f, right, ow + mw + 20, 50, { size: 28, weight: 800, head: true, upper: true, color: this.inkOn(L.tabDark) === "#111111" ? L.tabInk : accent });
      x.strokeStyle = L.id === "neon" ? "#d0d0d0" : "#fff";
      x.lineWidth = 3;
      x.strokeRect(1.5, 1.5, ow + mw + rw - 3, tabH - 3);
      x.fillStyle = L.id === "neon" ? "#d0d0d0" : "#fff";
      x.fillRect(ow - 1.5, 0, 3, tabH);
      x.fillRect(ow + mw - 1.5, 0, 3, tabH);
      x.restore();
    }
    // the banner (wipes in, then a sheen runs across it)
    {
      const u = bezier(0.2, 0.9, 0.3, 1)(clamp01((a - 0.5) / 0.45));
      const bw = W * 0.8;
      x.save();
      x.beginPath();
      x.moveTo(0, bannerY);
      x.lineTo(bw * u, bannerY);
      x.lineTo(Math.max(0, bw * u - 50), bannerY + bannerH);
      x.lineTo(0, bannerY + bannerH);
      x.closePath();
      x.clip();
      const nm = card.kind === "nomajority";
      const bn = this.L.banner ?? [mix(accent, "#ffffff", 0.4), accent, mix(accent, "#000000", 0.2)];
      x.fillStyle = nm ? lin(x, 0, bannerY, 0, bannerY + bannerH, [[0, "#ff6b6b"], [0.46, "#e5252a"], [1, "#9b1218"]]) : lin(x, 0, bannerY, 0, bannerY + bannerH, [[0, bn[0]], [0.46, bn[1]], [1, bn[2]]]);
      x.fillRect(0, bannerY, bw, bannerH);
      if (this.L.id === "public") {
        x.fillStyle = this.L.accent;
        x.fillRect(0, bannerY, 14, bannerH);
      }
      text(x, f, card.kind === "calls" ? t(many ? "nb.projWinners" : "nb.projWinner") : t(win ? "nb.sWin" : "nb.sHouse"), 46, bannerY + 70, { size: 64, weight: 900, head: true, upper: true, track: 0.02, color: nm ? "#fff" : this.L.bannerInk, max: bw - 110, italic: this.L.italic });
      if (a > 1 && this.L.ornate) {
        const s = ((a - 1) % 2.6) / 2.6;
        const sx = lerp(-bw, bw, s);
        x.fillStyle = lin(x, sx, 0, sx + bw, bannerH * 0.36, [[0.35, "rgba(255,255,255,0)"], [0.5, "rgba(255,255,255,0.6)"], [0.65, "rgba(255,255,255,0)"]]);
        x.fillRect(0, bannerY, bw, bannerH);
      }
      x.restore();
    }
    // the body
    const stars = (x0: number, y0: number, w: number, h: number) => {
      if (this.lite) return;
      const off = ((a % 40) / 40) * 280;
      x.save();
      x.beginPath();
      x.rect(x0, y0, w, h);
      x.clip();
      x.fillStyle = "rgba(255,255,255,0.14)";
      for (let yy = y0 - 140 - ((off * 0.5) % 140); yy < y0 + h + 140; yy += 140)
        for (let xx = x0 - 140 + (off % 140); xx < x0 + w + 140; xx += 140) {
          star(x, xx + 32, yy + 30, 17);
          x.globalAlpha = 0.7;
          star(x, xx + 104, yy + 92, 11);
          x.globalAlpha = 1;
        }
      x.restore();
    };
    const bodyBg = (x0: number, y0: number, w: number, h: number, c0: string) => {
      if (!this.L.ornate) {
        x.fillStyle = this.L.id === "neon" ? c0 : lin(x, x0, y0, x0, y0 + h, [[0, c0], [1, mix(c0, "#000000", 0.25)]]);
        x.fillRect(x0, y0, w, h);
        return;
      }
      x.fillStyle = lin(x, x0, y0, x0 + w, y0 + h, [[0, mix(c0, "#ffffff", 0.1)], [1, mix(c0, "#000000", 0.52)]]);
      x.fillRect(x0, y0, w, h);
      x.save();
      x.beginPath();
      x.rect(x0, y0, w, h);
      x.clip();
      x.strokeStyle = "rgba(255,255,255,0.06)";
      x.lineWidth = 16;
      for (let d = -h; d < w + h; d += 44) {
        x.beginPath();
        x.moveTo(x0 + d, y0 + h);
        x.lineTo(x0 + d + h * Math.tan((25 * Math.PI) / 180), y0);
        x.stroke();
      }
      x.fillStyle = rad(x, x0 + w * 0.15, y0 + h * 0.2, w * 0.6, [[0, "rgba(255,255,255,0.2)"], [0.6, "rgba(255,255,255,0)"]]);
      x.fillRect(x0, y0, w, h);
      x.restore();
      stars(x0, y0, w, h);
    };
    if (!many) {
      x.fillStyle = "rgba(0,0,0,0.35)";
      x.fillRect(14, bodyY + 30, W, bodyH + 40);
      bodyBg(0, bodyY, W, bodyH, col);
      x.save();
      x.beginPath();
      x.rect(0, bodyY, W, bodyH);
      x.clip();
      const padR = card.kind === "calls" ? 380 : 420;
      if (card.kind === "calls" && list[0]) {
        // the state's outline, faint, behind the name
        const pl = list[0].place;
        if (!this.marks.has(pl)) this.marks.set(pl, silhouette(pl, "#ffffff", 340));
        const mk = this.marks.get(pl);
        if (mk) {
          x.save();
          x.globalAlpha = 0.2;
          x.translate(W - 330 - 170, bodyY + bodyH / 2);
          x.rotate((-7 * Math.PI) / 180);
          const s = Math.min(340 / mk.width, 340 / mk.height);
          x.drawImage(mk, (-mk.width * s) / 2, (-mk.height * s) / 2, mk.width * s, mk.height * s);
          x.restore();
        }
      }
      const slam = bounce(clamp01((a - 0.65) / 0.55));
      x.save();
      x.globalAlpha = clamp01(slam * 1.3);
      x.translate(46 + 60 * (1 - slam), bodyY + 30);
      x.scale(lerp(1.7, 1, slam), lerp(1.7, 1, slam));
      if (card.kind === "nomajority" || !party) {
        const ls = wrap(x, f, t("nb.noMajority", { m: night.majority }), W - 92, { size: 76, weight: 900, head: true, upper: true });
        ls.slice(0, 2).forEach((l, i) => text(x, f, l, 0, 70 + i * 78, { size: 76, weight: 900, head: true, upper: true, shadow: { c: "rgba(0,0,0,0.4)", blur: 0, y: 6 } }));
        text(x, f, t("nb.noMajoritySub"), 0, 70 + Math.min(2, ls.length) * 78 + 20, { size: 32, color: "#f0f2f8", max: W - 92 });
      } else {
        const j = card.kind === "calls" ? list[0].winner : night.winner;
        const name = names.screen(j);
        const words = name.split(/[\s·​]+/).filter(Boolean);
        const last = words.length > 1 ? words[words.length - 1] : (words[0] ?? "");
        const first = words.length > 1 ? words.slice(0, -1).join(isLatin() ? "·" : " ") : "";
        const size = Math.round(Math.max(70, Math.min(176, 1180 / Math.max(4, [...last].length))));
        let yy = 0;
        if (first) {
          text(x, f, first, 0, 58, { size: 64, weight: 800, head: true, upper: true, max: W - 46 - padR, shadow: { c: "rgba(0,0,0,0.35)", blur: 0, y: 4 } });
          yy = 64;
        }
        text(x, f, last, 0, yy + size * 0.84, { size, weight: 900, head: true, upper: true, max: W - 46 - padR, shadow: { c: "rgba(0,0,0,0.4)", blur: 0, y: 7 } });
      }
      x.restore();
      if (party && card.kind !== "nomajority") {
        const tg = clamp01((a - 0.95) / 0.4);
        x.save();
        x.globalAlpha = easeOut(tg);
        x.translate(46, bodyY + bodyH - 32 - 46 + 24 * (1 - easeOut(tg)));
        const tags: [string, boolean][] = [[party.name, false]];
        if (card.kind === "win") tags.push([t("nb.presWinSub", { x: night.finalEV[night.winner] }), true]);
        else if (list[0] && this.sc.flipped(list[0])) tags.push([t("nb.flipTag"), true]);
        let tx = 0;
        for (const [s, hi] of tags) {
          const w = Math.min(W - padR - 46 - tx, measure(x, f, s, { size: 28, weight: 800, head: true, upper: true, track: 0.04 }) + 40);
          if (w < 60) break;
          x.fillStyle = hi ? accent : "rgba(8,14,40,0.86)";
          if (hi && this.L.id === "neon") x.fillStyle = "#121212";
          x.fillRect(tx, 0, w, 46);
          if (!hi) {
            x.strokeStyle = "rgba(255,255,255,0.55)";
            x.lineWidth = 2;
            x.strokeRect(tx + 1, 1, w - 2, 44);
          }
          text(x, f, s, tx + 20, 33, { size: 28, weight: 800, head: true, upper: true, track: 0.04, color: hi ? (this.L.id === "neon" ? "#fff" : this.L.onAccent) : "#fff", max: w - 40, italic: this.L.italic });
          tx += w + 14;
        }
        x.restore();
      }
      x.restore();
      x.strokeStyle = "rgba(255,255,255,0.9)";
      x.lineWidth = 4;
      x.strokeRect(2, bodyY + 2, W - 4, bodyH - 4);
    } else {
      // several calls: a column per winner
      const cols = [...groups.entries()];
      const cw = W / cols.length;
      x.fillStyle = "rgba(0,0,0,0.35)";
      x.fillRect(14, bodyY + 30, W, bodyH + 40);
      cols.forEach(([j, cs], gi) => {
        const pty = night.parties[j];
        const cc = pc(pty);
        const u = bounce(clamp01((a - 0.55 - gi * 0.18) / 0.5));
        const x0 = gi * cw;
        x.save();
        x.globalAlpha = clamp01(u * 1.3);
        x.translate(0, 50 * (1 - u));
        bodyBg(x0, bodyY, cw, bodyH, cc);
        this.portrait(x, x0 + 26, bodyY + 22, 112, j, true, a - 0.55 - gi * 0.18);
        text(x, f, names.screen(j), x0 + 26 + 112 + 30, bodyY + 22 + 60, { size: 50, weight: 900, head: true, upper: true, max: cw - 26 - 142 - 26, shadow: { c: "rgba(0,0,0,0.35)", blur: 0, y: 5 } });
        text(x, f, t("n.ev", { n: cs.reduce((s, c) => s + c.ev, 0) }), x0 + 26 + 142, bodyY + 22 + 96, { size: 24, weight: 700, max: cw - 26 - 142 - 26 });
        const per = cols.length === 1 ? 3 : 2;
        const iw = (cw - 52 - 18 * (per - 1)) / per;
        const rowsN = Math.ceil(cs.length / per);
        cs.forEach((c, i) => {
          const col = Math.floor(i / rowsN), row = i % rowsN;
          const li = clamp01((a - 0.8 - gi * 0.18 - i * 0.05) / 0.35);
          const lx = x0 + 26 + col * (iw + 18) - 24 * (1 - easeOut(li)), ly = bodyY + 22 + 112 + 16 + row * 45;
          x.save();
          x.globalAlpha *= easeOut(li);
          x.fillStyle = "rgba(6,12,34,0.62)";
          x.fillRect(lx, ly, iw, 38);
          x.fillStyle = "#fff";
          x.fillRect(lx, ly, 6, 38);
          const ew = text(x, f, fmt(c.ev), lx + iw - 14, ly + 28, { size: 26, weight: 800, head: true, align: "right", color: accent });
          text(x, f, placeName(c), lx + 20, ly + 28, { size: 26, weight: 800, head: true, upper: true, max: iw - 34 - ew - 10 });
          x.restore();
        });
        x.restore();
        if (gi) {
          x.fillStyle = "rgba(255,255,255,0.9)";
          x.fillRect(x0 - 2, bodyY, 4, bodyH);
        }
      });
      x.strokeStyle = "rgba(255,255,255,0.9)";
      x.lineWidth = 4;
      x.strokeRect(2, bodyY + 2, W - 4, bodyH - 4);
    }
    // the network strip along the bottom
    {
      const y = bodyY + bodyH;
      x.fillStyle = lin(x, 0, y, 0, y + 52, [[0, this.L.strip[0]], [1, this.L.strip[1]]]);
      x.fillRect(0, y, W, 52);
      x.save();
      x.beginPath();
      x.rect(0, y, W, 52);
      x.clip();
      const b = `★ ${t("nb.network")}`, s = t("nb.show");
      const logo = this.logo();
      const lk = logo ? Math.min(220 / logo.naturalWidth, 38 / logo.naturalHeight) : 0;
      const bw = logo ? logo.naturalWidth * lk + 36 : measure(x, f, b, { size: 28, weight: 900, head: true, upper: true }) + 36;
      const sw = measure(x, f, s, { size: 23, weight: 700, upper: true, track: 0.06 }) + 26;
      const unit = bw + sw;
      const off = ((a % 18) / 18) * unit * 3;
      for (let xx = -off; xx < W; xx += unit) {
        if (logo) x.drawImage(logo, xx + 18, y + 26 - (logo.naturalHeight * lk) / 2, logo.naturalWidth * lk, logo.naturalHeight * lk);
        else text(x, f, b, xx + 18, y + 36, { size: 28, weight: 900, head: true, upper: true, color: this.L.stripInk, italic: this.L.italic });
        text(x, f, s, xx + bw + 4, y + 35, { size: 23, weight: 700, upper: true, track: 0.06, color: this.L.stripInk2 });
      }
      x.restore();
      x.strokeStyle = "rgba(255,255,255,0.9)";
      x.lineWidth = 4;
      x.strokeRect(2, y, W - 4, 50);
    }
    // the portrait with its check mark
    if (!many && party && card.kind !== "nomajority") {
      const size = card.kind === "calls" ? 290 : 330;
      const j = card.kind === "calls" ? list[0].winner : night.winner;
      this.portrait(x, W + 46 - size - 24, card.kind === "calls" ? 128 : 118, size, j, false, a - 0.75);
    }
    // a glint across the whole card
    if (a > 1.35 && a < 2.45 && !this.lite) {
      const s = easeOut((a - 1.35) / 1.1);
      const gx = lerp(W * 1.5, -W * 0.6, s);
      x.fillStyle = lin(x, gx - W * 0.4, 0, gx + W * 0.4, H * 0.3, [[0.42, "rgba(255,255,255,0)"], [0.5, "rgba(255,255,255,0.32)"], [0.58, "rgba(255,255,255,0)"]]);
      x.fillRect(0, 0, W, H);
    }
    return H;
  }

  /** a round portrait in a party ring, with the yellow check badge */
  private portrait(x: CanvasRenderingContext2D, px: number, py: number, size: number, j: number, small: boolean, a: number) {
    const party = this.sc.night.parties[j];
    const col = pc(party);
    const pad = small ? 5 : 12;
    const R = size / 2 + pad;
    const cx = px + R, cy = py + R;
    const u = small ? 1 : popIn(clamp01(a / 0.6));
    x.save();
    x.translate(cx, cy);
    x.rotate(((small ? 0 : -90 * (1 - Math.min(1, u))) * Math.PI) / 180);
    x.scale(Math.max(0.001, u), Math.max(0.001, u));
    x.beginPath();
    x.arc(0, small ? 6 : 16, R + (small ? 6 : 16), 0, Math.PI * 2);
    x.fillStyle = "rgba(0,0,0,0.3)";
    x.fill();
    x.beginPath();
    x.arc(0, 0, R + (small ? 5 : 13), 0, Math.PI * 2);
    x.fillStyle = "rgba(255,255,255,0.9)";
    x.fill();
    if (!small) {
      x.beginPath();
      x.arc(0, 0, R + 9, 0, Math.PI * 2);
      x.fillStyle = col;
      x.fill();
    }
    x.beginPath();
    x.arc(0, 0, R, 0, Math.PI * 2);
    x.fillStyle = rad(x, 0, 0, R, [[0, "#ffffff"], [1, "#cdd8ef"]], -R * 0.3, -R * 0.4);
    x.fill();
    avatar(x, this.f, -size / 2, -size / 2, size, party, this.pics.name(j), this.pics.pic(j));
    x.restore();
    // the check: pops in, then its tick draws itself
    const cs = small ? 52 : 124;
    const cu = popIn(clamp01((a - (small ? 0.65 : 0.3)) / 0.55));
    if (cu <= 0) return;
    const bx = cx - R - (small ? 10 : 16) + cs / 2, by = cy + R + (small ? 6 : 8) - cs / 2;
    x.save();
    x.translate(bx, by);
    x.rotate((-45 * (1 - Math.min(1, cu)) * Math.PI) / 180);
    x.scale(cu, cu);
    x.beginPath();
    x.arc(0, 0, cs / 2, 0, Math.PI * 2);
    x.fillStyle = this.L.checkInk;
    x.fill();
    x.beginPath();
    x.arc(0, 0, cs / 2 - (small ? 4 : 8), 0, Math.PI * 2);
    x.fillStyle = rad(x, 0, 0, cs / 2, [[0, this.L.check[0]], [0.55, this.L.check[1]], [1, this.L.check[2]]], -cs * 0.15, -cs * 0.2);
    x.fill();
    const d = clamp01((a - (small ? 0.85 : 0.55)) / 0.45);
    if (d > 0) {
      const s = (cs * 0.72) / 64;
      x.scale(s, s);
      x.translate(-32, -32);
      x.beginPath();
      x.moveTo(14, 34);
      x.lineTo(27, 47);
      x.lineTo(51, 18);
      x.setLineDash([60, 60]);
      x.lineDashOffset = 60 * (1 - easeOut(d));
      x.strokeStyle = this.L.id === "neon" ? "#ffffff" : this.L.checkInk;
      x.lineWidth = small ? 11 : 9;
      x.lineCap = "round";
      x.lineJoin = "round";
      x.stroke();
    }
    x.restore();
  }
}

function star(x: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  x.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr2 = i % 2 ? r * 0.45 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(a) * rr2, py = cy + Math.sin(a) * rr2;
    if (i) x.lineTo(px, py);
    else x.moveTo(px, py);
  }
  x.closePath();
  x.fill();
}
void num;
