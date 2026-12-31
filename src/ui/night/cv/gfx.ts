// The broadcast's graphics: scoreboard, captions, results, projections, countdowns and the crawl, drawn over the
// studio. One package, cut to each network's own shapes and colours (looks.ts).
import { fmt, isLatin, num, pct, shownName, t, type Key } from "../../../i18n/core.ts";
import type { Contest, ContestNow } from "../../../engine/night.ts";
import { leadPair, type Card, type Moment } from "../../nightScript.ts";
import { lineString } from "../hud.tsx";
import { member, roleOf } from "../cast.ts";
import { silhouette } from "../maps.ts";
import { BIG, type Plan, type Scene } from "../plan.ts";
import { alpha, avatar, lin, measure, mix, pc, picture, rad, rgba, rr, text, wrap, type Fonts, type TextOpt } from "./draw.ts";
import { Streamers } from "./streamers.ts";
import { holding } from "./neon.ts";
import { alertBanner, alertCard, decisionCard, hostCam, tote, type Kit } from "./packages.ts";
import type { Stage } from "../gl/stage.ts";
import type { Pictures } from "./studio.ts";

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const out = (u: number) => 1 - (1 - clamp(u)) ** 4;
const inOut = (u: number) => ((u = clamp(u)), u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
const pop = (u: number) => ((u = clamp(u)), 1 + 2.3 * (u - 1) ** 3 + 1.3 * (u - 1) ** 2);

const STAMP: Partial<Record<Moment["kind"], Key>> = {
  first: "nb.sFirst", mega: "nb.sMega", landslide: "nb.sLandslide", nail: "nb.sNail", flip24: "nb.sFlip", shock: "nb.sShock", third: "nb.sThird", leadflip: "nb.sLead", batch: "nb.sBatch", nomajority: "nb.sHouse", hold: "nb.tooEarly", close: "nb.tooClose", dump: "nb.sVotes", recount: "nb.sRecount", miscall: "nb.projected", retract: "nb.sRetract",
};
type Box = [number, number, number, number];
type G = CanvasRenderingContext2D;

export class Graphics {
  private seen = new Map<string, number>();
  private shown = new Map<string, number>();
  private crew: Streamers | null = null;
  private sil = new Map<string, HTMLCanvasElement | null>();
  /** the left and right edges graphics keep to, and how far shapes lean */
  private X0 = 48;
  private X1 = 1872;
  private lean: number;
  /** the middle of the picture, and how wide a card can be (the alert desk's tote board keeps the left) */
  private mid: number;
  private room: number;
  private round: number;
  private ink: string;
  private panel: [string, string];
  private accent: string;
  constructor(private sc: Scene, private f: Fonts, private pics: Pictures, private lite: boolean, private reduced: boolean) {
    const id = sc.look.id;
    if (id === "central") [this.X0, this.X1] = [272, 1648];
    if (id === "alert") this.X0 = 372;
    this.room = this.X1 - this.X0;
    this.mid = this.X0 + this.room / 2;
    this.lean = id === "studio" ? 0.24 : id === "alert" ? 0.36 : 0;
    this.round = id === "board" ? 16 : 0;
    this.ink = id === "public" ? "#111111" : "#ffffff";
    this.panel = id === "public" ? ["#ffffff", "#eef0f3"] : id === "central" ? ["#8a0d12", "#5a0709"] : id === "board" ? ["#0f2a72", "#081a4c"] : id === "alert" ? ["#0c2468", "#061238"] : [mix(sc.wall, "#ffffff", 0.05), mix(sc.wall, "#000000", 0.45)];
    this.accent = id === "board" ? "#4d86ff" : sc.accent;
  }
  reset() {
    this.seen.clear();
    this.shown.clear();
  }
  private age(key: string, now: number) {
    if (this.reduced) return 99;
    if (!this.seen.has(key)) this.seen.set(key, now);
    return now - this.seen.get(key)!;
  }
  /** a number that runs up to its value */
  private roll(key: string, target: number, now: number): number {
    const was = this.shown.get(key);
    if (was === undefined || this.reduced) {
      this.shown.set(key, target);
      return target;
    }
    const at = this.age(`${key}=${target}`, now);
    const v = at > 0.9 ? target : was + (target - was) * 0.14;
    this.shown.set(key, v);
    return Math.round(v);
  }

  // ── shapes ─────────────────────────────────────────────────────────────────
  /** a panel in the look's shape: leaning, rounded or square */
  private shape(g: G, [x, y, w, h]: Box, lean = this.lean, r = this.round) {
    if (lean) {
      const d = h * lean;
      g.beginPath();
      g.moveTo(x + d, y);
      g.lineTo(x + w + d, y);
      g.lineTo(x + w, y + h);
      g.lineTo(x, y + h);
      g.closePath();
    } else rr(g, x, y, w, h, Math.min(r, h / 2));
  }
  private plate(g: G, b: Box, o: { fill?: string | CanvasGradient; edge?: string; shadow?: boolean; lean?: number; r?: number } = {}) {
    const [x, y, w, h] = b;
    g.save();
    if (o.shadow !== false && !this.lite) {
      g.shadowColor = "rgba(0,0,0,.5)";
      g.shadowBlur = 26;
      g.shadowOffsetY = 10;
    }
    this.shape(g, b, o.lean, o.r);
    g.fillStyle = o.fill ?? lin(g, x, y, x, y + h, [[0, this.panel[0]], [1, this.panel[1]]]);
    g.fill();
    g.restore();
    if (this.sc.look.id === "central") {
      g.strokeStyle = "#f2c14e";
      g.lineWidth = 3;
      g.strokeRect(x + 5, y + 5, w - 10, h - 10);
    } else if (this.sc.look.id !== "public") {
      // light along the top edge
      g.save();
      this.shape(g, b, o.lean, o.r);
      g.clip();
      g.fillStyle = "rgba(255,255,255,.16)";
      g.fillRect(x, y, w + h, 2);
      g.restore();
    }
  }
  /** a line shrunk to fit */
  private line(g: G, s: string, x: number, y: number, o: TextOpt & { max: number }) {
    const w = measure(g, this.f, s, o);
    const k = Math.min(1, o.max / Math.max(1, w));
    return text(g, this.f, s, x, y - o.size * (1 - k) * 0.32, { ...o, size: o.size * k, max: undefined });
  }
  private onColor(bg: string) {
    const [r, gg, b] = rgba(bg);
    return 0.299 * r + 0.587 * gg + 0.114 * b > 165 ? "#111111" : "#ffffff";
  }
  private face(g: G, j: number, x: number, y: number, s: number, square = false) {
    const party = this.sc.night.parties[j];
    if (!square) return avatar(g, this.f, x, y, s, party, this.pics.name(j), this.pics.pic(j));
    const im = picture(this.pics.pic(j));
    if (!im) return avatar(g, this.f, x + s * 0.08, y + s * 0.1, s * 0.84, party, this.pics.name(j));
    const k = Math.max(s / im.naturalWidth, s / im.naturalHeight);
    g.save();
    g.beginPath();
    g.rect(x, y, s, s);
    g.clip();
    g.drawImage(im, x + s / 2 - (im.naturalWidth * k) / 2, y, im.naturalWidth * k, im.naturalHeight * k);
    g.restore();
  }
  private last(j: number) {
    const n = this.sc.names.screen(j);
    const w = n.trim().split(/\s+/);
    return isLatin() || w.length < 2 ? n : (w.pop() ?? n);
  }

  private get kit(): Kit {
    return {
      sc: this.sc, f: this.f, pics: this.pics, lite: this.lite, reduced: this.reduced, X0: this.X0, room: this.room, mid: this.mid,
      age: (k, now) => this.age(k, now),
      roll: (k, v, now) => this.roll(k, v, now),
      line: (g, s, x, y, o) => this.line(g, s, x, y, o),
      face: (g, j, x, y, s, square) => this.face(g, j, x, y, s, square),
      check: (g, x, y, r, u) => this.check(g, x, y, r, u),
      solid: (g, place, c, x, y, size, u) => this.solid(g, place, c, x, y, size, u),
      stamp: (k) => STAMP[k] ?? null,
    };
  }

  // ── the frame ──────────────────────────────────────────────────────────────
  draw(g: G, p: Plan, now: number, playing: boolean, stage: Stage | null = null) {
    const id = this.sc.look.id;
    if (id === "neon") {
      this.stream(g, p, playing);
      return;
    }
    const { X0, X1 } = this;
    g.save();
    if (id === "central") {
      g.beginPath();
      g.rect(240, 0, 1440, 1080);
      g.clip();
    }
    g.fillStyle = lin(g, 0, 0, 0, 200, [[0, "rgba(0,0,0,.55)"], [1, "rgba(0,0,0,0)"]]);
    g.fillRect(0, 0, 1920, 200);
    g.fillStyle = lin(g, 0, 780, 0, 1080, [[0, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,.6)"]]);
    g.fillRect(0, 780, 1920, 300);
    const full = p.card && p.minute - p.card.start < 99;
    const kit = this.kit;
    if (id === "studio" || id === "board") {
      if (p.showCam && !p.card) hostCam(g, kit, p, now, stage);
      else this.seen.delete("camOn");
    }
    if (p.card) this.card(g, p.card, p, now);
    if (id === "alert") tote(g, kit, p, now);
    else this.score(g, p, now);
    this.bug(g, p);
    if (!full && p.moment?.kind !== "countdown" && p.shot !== "wall" && p.minute > 62 && id !== "central") this.rail(g, p, now);
    if (p.moment?.kind === "countdown") this.countdown(g, p.moment, p.minute, now);
    if (p.cap) this.caption(g, p, now);
    else if (p.race && !full) this.lower(g, p.race, now);
    this.crawl(g, p, now);
    if (id === "alert" && p.moment && !p.card && BIG.has(p.moment.kind)) alertBanner(g, kit, p, now);
    else if (p.moment && !p.card) this.stamp(g, p.moment, p.momentColor, now);
    if (p.fresh && BIG.has(p.fresh.kind) && !this.reduced && !this.lite) {
      const a = this.age(`flash${p.fresh.start}`, now);
      if (a < 0.45) {
        g.fillStyle = rad(g, 960, 540, 1100, [[0, alpha(p.momentColor, 0.5 * (1 - a / 0.45))], [1, alpha(p.momentColor, 0)]]);
        g.fillRect(0, 0, 1920, 1080);
      }
    }
    if (p.minute < 1 && !playing) {
      g.fillStyle = "rgba(0,0,0,0.5)";
      g.fillRect(0, 0, 1920, 1080);
      this.line(g, t("nb.standby"), 960, 562, { size: 68, weight: 700, head: true, align: "center", upper: true, max: X1 - X0 });
    }
    g.restore();
  }

  /** the network's name (or the owner's logo), LIVE and the time */
  private bug(g: G, p: Plan) {
    const { X0, X1 } = this;
    const id = this.sc.look.id;
    const logo = this.pics.logo ? picture(this.pics.logo) : null;
    if (id === "alert") {
      // (the tote board carries the name)
    } else if (logo) {
      const k = Math.min(250 / logo.naturalWidth, 84 / logo.naturalHeight);
      g.drawImage(logo, X0, 30 + (84 - logo.naturalHeight * k) / 2, logo.naturalWidth * k, logo.naturalHeight * k);
    } else {
      this.line(g, t("nb.network"), X0, 72, { size: 40, weight: 700, head: true, upper: true, italic: this.sc.look.italic, max: 262, color: "#fff", shadow: { c: "rgba(0,0,0,.6)", blur: 10 } });
      this.line(g, t("nb.show"), X0, 102, { size: 23, weight: 600, head: true, upper: true, track: 0.08, max: 262, color: this.sc.look.id === "central" ? "#f2c14e" : id === "public" ? "#ff8089" : mix(this.accent, "#ffffff", 0.35) });
    }
    const live = t("nb.live");
    const w = measure(g, this.f, live, { size: 24, weight: 700, head: true, upper: true, track: 0.05 }) + 44;
    g.fillStyle = this.sc.look.live;
    rr(g, X1 - w, 32, w, 36, Math.min(this.round, 6));
    g.fill();
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(X1 - w + 18, 50, 6, 0, 7);
    g.fill();
    text(g, this.f, live, X1 - w + 31, 59, { size: 24, weight: 700, head: true, upper: true, track: 0.05 });
    this.line(g, this.sc.stamp(p.minute), X1, 106, { size: 34, weight: 700, head: true, align: "right", max: 230, color: "#fff", shadow: { c: "rgba(0,0,0,.6)", blur: 10 } });
  }

  /** the race for the majority */
  private score(g: G, p: Plan, now: number) {
    const { night } = this.sc;
    const [A, B] = leadPair(night);
    const id = this.sc.look.id;
    const mid = 960, half = id === "central" ? 400 : 590, y = 26, h = 74;
    const total = p.now.ev.reduce((a, b) => a + b, 0) + p.now.contests.filter((x) => x.status !== "called").reduce((a, x) => a + x.c.ev, 0) || 1;
    // each side: portrait, name, votes
    const side = (j: number, s: -1 | 1) => {
      const col = pc(night.parties[j]);
      const won = p.now.won && night.winner === j;
      const ev = this.roll(`ev${j}`, p.now.ev[j], now);
      const w = half - 6;
      const b: Box = [s < 0 ? mid - half : mid + 6, y, w, h];
      const flash = clamp(1 - this.age(`gain${j}:${p.now.ev[j]}`, now) / 1.1);
      this.plate(g, b, { fill: lin(g, b[0], 0, b[0] + w, 0, s < 0 ? [[0, mix(col, "#000000", 0.42)], [1, mix(col, "#ffffff", 0.12 * flash)]] : [[0, mix(col, "#ffffff", 0.12 * flash)], [1, mix(col, "#000000", 0.42)]]), lean: this.lean * -s, edge: col });
      const outer = s < 0 ? mid - half : mid + half;
      this.face(g, j, s < 0 ? outer + 12 : outer - 12 - 58, y + 8, 58);
      this.line(g, this.last(j), s < 0 ? outer + 88 : outer - 88, y + 50, { size: 38, weight: 700, head: true, upper: true, align: s < 0 ? "left" : "right", max: w - 278 - (won ? 24 : 0) });
      text(g, this.f, fmt(ev), s < 0 ? mid - 40 : mid + 40, y + 64, { size: 76, weight: 700, head: true, align: s < 0 ? "right" : "left", shadow: { c: "rgba(0,0,0,.35)", blur: 8, y: 3 } });
      if (won) {
        g.fillStyle = "#fff";
        this.check(g, s < 0 ? mid - 194 : mid + 194, y + h / 2, 17);
      }
    };
    side(A, -1);
    side(B, 1);
    // the bar under them, with the line to cross
    const by = y + h + 8, bw = half * 2, bx = mid - half;
    g.fillStyle = id === "public" ? "rgba(255,255,255,.9)" : "rgba(255,255,255,.2)";
    rr(g, bx, by, bw, 12, this.round ? 6 : 0);
    g.fill();
    g.save();
    rr(g, bx, by, bw, 12, this.round ? 6 : 0);
    g.clip();
    let l = bx, r = bx + bw;
    night.parties.forEach((q, j) => {
      const w = (this.roll(`bar${j}`, p.now.ev[j], now) / total) * bw;
      g.fillStyle = pc(q);
      if (j === B) g.fillRect((r -= w), by, w, 12);
      else if (j !== A && w) g.fillRect(l + (p.now.ev[A] / total) * bw, by, w, 12);
    });
    g.fillStyle = pc(night.parties[A]);
    g.fillRect(l, by, (this.roll(`bar${A}`, p.now.ev[A], now) / total) * bw, 12);
    g.restore();
    l = bx + (night.majority / total) * bw;
    for (const x of night.majority * 2 > total + 2 || true ? [l, bx + bw - (night.majority / total) * bw] : [l]) {
      g.fillStyle = "#ffffff";
      g.fillRect(x - 1.5, by - 5, 3, 22);
    }
    const goal = t("nb.toWin", { n: night.majority });
    text(g, this.f, goal, mid, by + 38, { size: 22, weight: 600, head: true, upper: true, align: "center", track: 0.05, color: "#fff", shadow: { c: "#000", blur: 8 } });
  }
  private check(g: G, x: number, y: number, r: number, u = 1) {
    g.save();
    g.lineWidth = r * 0.42;
    g.lineCap = g.lineJoin = "round";
    g.strokeStyle = g.fillStyle;
    g.beginPath();
    const pts: [number, number][] = [[-0.62, 0.05], [-0.15, 0.5], [0.7, -0.5]];
    g.moveTo(x + pts[0][0] * r, y + pts[0][1] * r);
    const a = clamp(u * 2.4), b = clamp((u * 2.4 - 1) / 1.4);
    g.lineTo(x + (pts[0][0] + (pts[1][0] - pts[0][0]) * a) * r, y + (pts[0][1] + (pts[1][1] - pts[0][1]) * a) * r);
    if (b > 0) g.lineTo(x + (pts[1][0] + (pts[2][0] - pts[1][0]) * b) * r, y + (pts[1][1] + (pts[2][1] - pts[1][1]) * b) * r);
    g.stroke();
    g.restore();
  }

  // ── lower third ────────────────────────────────────────────────────────────
  private readonly low = 1012;
  private caption(g: G, p: Plan, now: number) {
    const line = p.cap!.line;
    const who = member(this.sc.look.id, line.who);
    const { X0, X1 } = this;
    const id = this.sc.look.id;
    const right = X1;
    const a = out(this.age(`who${line.who}`, now) / 0.4);
    const s = lineString(line);
    const o: TextOpt = { size: 43, weight: 500, color: this.ink };
    const tagW = Math.min(330, Math.max(210, measure(g, this.f, shownName(who.name), { size: 34, weight: 700, head: true, upper: true }) + 56));
    const x = X0 + tagW + (this.lean ? 30 : 8);
    const room = right - x - 90;
    let lines = wrap(g, this.f, s, room, o);
    if (lines.length > 2) {
      o.size = 36;
      lines = wrap(g, this.f, s, room, o).slice(0, 3);
    }
    const h = lines.length > 1 ? (lines.length > 2 ? 148 : 128) : 96;
    const y = this.low - h - (1 - a) * 26;
    g.save();
    g.globalAlpha = a;
    this.plate(g, [x - (this.lean ? 0 : 8), y, right - x - (this.lean ? h * this.lean : -8), h]);
    // whose words these are
    const col = who.accent === "#ffffff" ? "#d0131f" : who.accent;
    const tag = this.sc.look.id === "public" ? "#111111" : col;
    this.plate(g, [X0, y, tagW, h], { fill: lin(g, 0, y, 0, y + h, [[0, mix(tag, "#ffffff", 0.08)], [1, mix(tag, "#000000", 0.22)]]), edge: tag });
    const tx = X0 + 22 + (this.lean ? h * this.lean * 0.5 : 0);
    const ti = this.onColor(tag);
    this.line(g, shownName(who.name), tx, y + h / 2 + 4, { size: 34, weight: 700, head: true, upper: true, max: tagW - 38, color: ti });
    this.line(g, roleOf(who), tx, y + h / 2 + 32, { size: 21, weight: 500, max: tagW - 38, color: ti === "#ffffff" ? "rgba(255,255,255,.88)" : "#333" });
    g.restore();
    // the words come up as they are said
    const la = this.age(`say${p.capKey}`, now);
    const lh = o.size * 1.2;
    const top = y + h / 2 - (lines.length * lh) / 2 + o.size * 0.86;
    g.save();
    g.beginPath();
    g.rect(x, y, right - x, h);
    g.clip();
    lines.forEach((q, i) => {
      const u = out((la - i * 0.09) / 0.35);
      g.globalAlpha = u;
      text(g, this.f, q, x + 26 + (this.lean ? h * this.lean * 0.6 : 0), top + i * lh + (1 - u) * 18, o);
    });
    g.restore();
  }

  private status(x: ContestNow): { s: string; bg: string; ink: string } {
    if (x.status === "called" && x.c.winner >= 0) return { s: t("nb.projected"), bg: pc(this.sc.night.parties[x.c.winner]), ink: "#fff" };
    if (x.status === "close") return { s: t("nb.tooClose"), bg: "#ffd23f", ink: "#1a1400" };
    return { s: t("nb.tooEarly"), bg: this.ink === "#ffffff" ? "rgba(255,255,255,.18)" : "#d9dce2", ink: this.ink };
  }
  /** the race to watch, when nobody is talking */
  private lower(g: G, x: ContestNow, now: number) {
    if (x.status === "open") return;
    const { X0 } = this;
    const right = this.X1;
    const { night, names, placeName } = this.sc;
    const u = out(this.age(`low${x.c.id}`, now) / 0.5);
    const h = 128, y = this.low - h;
    g.save();
    g.globalAlpha = u;
    g.translate(0, (1 - u) * 30);
    const w0 = 430;
    this.plate(g, [X0, y, w0, h]);
    const ix = X0 + 26 + h * this.lean * 0.5;
    this.line(g, placeName(x.c), ix, y + 56, { size: 50, weight: 700, head: true, upper: true, color: this.ink, max: w0 - 50 });
    const st = this.status(x);
    const sw = Math.min(w0 - 190, measure(g, this.f, st.s, { size: 23, weight: 700, head: true, upper: true }) + 28);
    g.fillStyle = st.bg;
    rr(g, ix, y + 74, sw, 36, Math.min(this.round, 6));
    g.fill();
    this.line(g, st.s, ix + sw / 2, y + 100, { size: 23, weight: 700, head: true, upper: true, align: "center", color: st.ink, max: sw - 16 });
    this.line(g, t("nb.in", { p: pct(x.r * 100, 0) }), ix + sw + 16, y + 101, { size: 25, weight: 600, head: true, color: this.ink, max: 130 });
    const top = x.r > 0 ? x.shares.map((v, j) => ({ v, j })).sort((a, b) => b.v - a.v).slice(0, 2) : [];
    const gap = 10, w = (right - X0 - w0 - gap * 2) / 2 - h * this.lean * 0.5;
    if (!top.length) {
      this.plate(g, [X0 + w0 + gap, y, w * 2 + gap, h]);
      this.line(g, t("nb.waitingFirst"), X0 + w0 + gap + 50, y + 76, { size: 38, weight: 500, color: this.ink, max: w * 2 - 90 });
    }
    top.forEach(({ v, j }, i) => {
      const col = pc(night.parties[j]);
      const bx = X0 + w0 + gap + i * (w + gap);
      const won = x.status === "called" && x.c.winner === j;
      this.plate(g, [bx, y, w, h], { fill: lin(g, bx, y, bx + w, y + h, [[0, mix(col, "#ffffff", 0.05)], [1, mix(col, "#000000", 0.45)]]), edge: col });
      const q = bx + 20 + h * this.lean * 0.55;
      this.face(g, j, q, y + 16, h - 32);
      const pw = 190;
      this.line(g, names.screen(j), q + h - 14, y + 60, { size: 38, weight: 700, head: true, max: w - h - pw - 44 });
      text(g, this.f, num(Math.round(v * x.votes), 0), q + h - 14, y + 98, { size: 28, weight: 500, color: "rgba(255,255,255,.88)" });
      text(g, this.f, pct(this.reduced ? v * 100 : v * 100 * Math.min(1, 0.6 + u * 0.4), 1), bx + w - 18, y + 88, { size: 66, weight: 700, head: true, align: "right" });
      if (won) {
        g.fillStyle = "#fff";
        this.check(g, bx + w - pw - 40, y + 74, 20, u);
      }
    });
    g.restore();
  }

  /** the closest races, down the right */
  private rail(g: G, p: Plan, now: number) {
    const { night, placeName } = this.sc;
    const list = p.now.contests.filter((x) => x.c.major && x.r > 0.02 && x.status !== "called" && x.status !== "open").sort((a, b) => a.margin / Math.sqrt(a.c.ev) - b.margin / Math.sqrt(b.c.ev)).slice(0, 4);
    if (list.length < 2) {
      this.seen.delete("rail");
      return;
    }
    const u = out(this.age("rail", now) / 0.6);
    const w = 372, h = 92, x = this.X1 - w, y0 = 196;
    g.save();
    g.translate((1 - u) * (w + 60), 0);
    this.plate(g, [x, y0, w, 44], { fill: this.sc.look.id === "public" ? "#e1001a" : lin(g, x, 0, x + w, 0, [[0, this.accent], [1, mix(this.accent, "#000000", 0.35)]]), lean: 0 });
    this.line(g, t("nb.watchList"), x + 18, y0 + 32, { size: 27, weight: 700, head: true, upper: true, max: w - 36, color: this.onColor(this.sc.look.id === "public" ? "#e1001a" : this.accent) });
    list.forEach((c, i) => {
      const v = out((this.age("rail", now) - 0.12 * i) / 0.5);
      const y = y0 + 50 + i * (h + 6);
      g.save();
      g.globalAlpha = v;
      this.plate(g, [x, y, w, h], { lean: 0 });
      const [a, b] = c.shares.map((s, j) => ({ s, j })).sort((m, n) => n.s - m.s);
      this.line(g, placeName(c.c), x + 18, y + 38, { size: 31, weight: 700, head: true, upper: true, color: this.ink, max: w - 130 });
      text(g, this.f, t("nb.in", { p: pct(c.r * 100, 0) }), x + w - 18, y + 36, { size: 23, weight: 500, align: "right", color: this.ink === "#ffffff" ? "rgba(255,255,255,.8)" : "#444" });
      const bw = w - 36;
      const both = a.s + b.s || 1;
      const la = (a.s / both) * bw;
      g.fillStyle = pc(night.parties[a.j]);
      g.fillRect(x + 18, y + 52, la - 2, 28);
      g.fillStyle = pc(night.parties[b.j]);
      g.fillRect(x + 18 + la, y + 52, bw - la, 28);
      text(g, this.f, pct(a.s * 100, 1), x + 26, y + 74, { size: 24, weight: 700, head: true });
      text(g, this.f, pct(b.s * 100, 1), x + w - 26, y + 74, { size: 24, weight: 700, head: true, align: "right" });
      g.restore();
    });
    g.restore();
  }

  // ── the crawl ──────────────────────────────────────────────────────────────
  private bits: { minute: number; items: { w: number; parts: { s: string; o: TextOpt; w: number }[] }[]; total: number } | null = null;
  private crawl(g: G, p: Plan, now: number) {
    const id = this.sc.look.id;
    const y = 1024, h = 56;
    const bg = id === "public" ? "#ffffff" : id === "central" ? "#6d0a0d" : id === "alert" ? "#ffffff" : "rgba(5,6,14,.94)";
    const ink = this.onColor(id === "public" || id === "alert" ? "#ffffff" : "#000000");
    g.fillStyle = bg;
    g.fillRect(0, y, 1920, h);
    if (this.bits?.minute !== p.minute) this.layCrawl(g, p, ink);
    const { items, total } = this.bits!;
    const label = t(id === "central" ? "nb.newsLabel" : "nb.results");
    const lw = measure(g, this.f, label, { size: 28, weight: 700, head: true, upper: true }) + 56;
    const x0 = (id === "central" ? 240 : 0) + lw;
    const off = this.reduced ? 0 : (now * 105) % total;
    g.save();
    g.beginPath();
    g.rect(x0, y, 1920 - x0, h);
    g.clip();
    let x = x0 - off;
    while (x < 1920)
      for (const it of items) {
        if (x + it.w > x0 && x < 1920) {
          let q = x + 24;
          for (const b of it.parts) {
            text(g, this.f, b.s, q, y + 38, b.o);
            q += b.w + 13;
          }
        }
        x += it.w;
      }
    g.restore();
    const lb = id === "public" || id === "alert" ? this.sc.accent : id === "central" ? "#f2c14e" : this.accent;
    g.fillStyle = lb;
    g.fillRect(0, y, x0 - (this.lean ? h * this.lean : 0), h);
    if (this.lean) {
      g.beginPath();
      g.moveTo(x0 - h * this.lean - 1, y);
      g.lineTo(x0 + 2, y);
      g.lineTo(x0 - h * this.lean - 1, y + h);
      g.fill();
    }
    text(g, this.f, label, x0 - lw / 2 - (this.lean ? 6 : 0), y + 39, { size: 28, weight: 700, head: true, upper: true, align: "center", color: this.onColor(lb), italic: this.sc.look.italic });
  }
  private layCrawl(g: G, p: Plan, ink: string) {
    const { night, placeName, clockText } = this.sc;
    const raw: { s: string; o: TextOpt }[][] = p.now.contests
      // (a place in a real count where nobody voted has nothing to list)
      .filter((x) => x.c.major && x.r > 0 && (!x.c.track || x.c.turnout > 0))
      .sort((a, b) => placeName(a.c).localeCompare(placeName(b.c)))
      .map((x) => {
        const top = x.shares.map((v, j) => ({ v, j })).sort((a, b) => b.v - a.v).slice(0, 2);
        const won = x.status === "called";
        return [
          { s: placeName(x.c), o: { size: 28, weight: 700, head: true, upper: true, color: ink } },
          ...top.map(({ v, j }, i) => ({ s: `${won && i === 0 ? "✓ " : ""}${night.parties[j].short} ${pct(v * 100, 1)}`, o: { size: 27, weight: 700, color: ink === "#ffffff" ? mix(pc(night.parties[j]), "#ffffff", 0.35) : mix(pc(night.parties[j]), "#000000", 0.12) } })),
          { s: t("nb.in", { p: pct(x.r * 100, 0) }), o: { size: 21, color: ink === "#ffffff" ? "rgba(255,255,255,.7)" : "#555" } },
        ];
      });
    if (!raw.length) raw.push([{ s: t("nb.firstClose", { time: clockText(Math.min(...night.contests.filter((c) => c.major).map((c) => c.close))) }), o: { size: 27, weight: 500, color: ink } }]);
    if (this.sc.look.id === "central") for (let i = raw.length, k = 0; i >= 0; i -= 3, k++) raw.splice(i, 0, [{ s: `★ ${t((["nb.slogan1", "nb.slogan2", "nb.slogan3", "nb.slogan4"] as const)[k % 4])}`, o: { size: 28, weight: 700, head: true, color: "#f2c14e" } }]);
    const items = raw.map((parts) => {
      const q = parts.map((b) => ({ ...b, w: measure(g, this.f, b.s, b.o) }));
      return { parts: q, w: 58 + q.reduce((a, b) => a + b.w + 13, -13) };
    });
    this.bits = { minute: p.minute, items, total: Math.max(1, items.reduce((a, b) => a + b.w, 0)) };
  }

  // ── projections ────────────────────────────────────────────────────────────
  /** a state standing up as a solid block, turned a little */
  private solid(g: G, place: string, color: string, cx: number, cy: number, size: number, u: number) {
    const key = place + color;
    if (!this.sil.has(key)) this.sil.set(key, silhouette(place, "#ffffff", 560, this.sc.settings));
    const im = this.sil.get(key);
    if (!im) return;
    const tint = (c: string, k: string) => {
      const kk = key + k;
      let q = this.sil.get(kk);
      if (!q) {
        q = document.createElement("canvas");
        q.width = im.width;
        q.height = im.height;
        const x = q.getContext("2d")!;
        x.drawImage(im, 0, 0);
        x.globalCompositeOperation = "source-in";
        x.fillStyle = c;
        x.fillRect(0, 0, q.width, q.height);
        this.sil.set(kk, q);
      }
      return q;
    };
    const k = (size / Math.max(im.width, im.height)) * pop(u);
    const depth = this.lite ? 10 : 26;
    g.save();
    g.translate(cx, cy);
    g.transform(1, -0.05, 0.02, 0.97, 0, 0);
    g.scale(Math.max(0.01, k), Math.max(0.01, k));
    if (!this.lite) {
      g.shadowColor = "rgba(0,0,0,.6)";
      g.shadowBlur = 40;
      g.shadowOffsetY = 34;
    }
    const wall = tint(mix(color, "#000000", 0.55), "s");
    for (let i = depth; i > 0; i -= this.lite ? 3 : 1.5) {
      g.drawImage(wall, -im.width / 2 + i * 0.75, -im.height / 2 + i * 1.1);
      g.shadowColor = "transparent";
    }
    g.drawImage(tint(color, "f"), -im.width / 2, -im.height / 2);
    g.globalAlpha = 0.5;
    g.drawImage(tint(lin(g, 0, 0, im.width, im.height, [[0, "rgba(255,255,255,.75)"], [0.5, "rgba(255,255,255,0)"], [1, "rgba(0,0,0,.35)"]]) as unknown as string, "l"), -im.width / 2, -im.height / 2);
    g.restore();
  }

  private card(g: G, card: Card, p: Plan, now: number) {
    const a = this.age(`card${card.start}${card.kind}${card.ids[0] ?? ""}`, now);
    const { night } = this.sc;
    const list = card.ids.map((id) => night.contests.find((c) => c.id === id)).filter((c): c is Contest => !!c);
    const none = card.kind === "nomajority" || (card.kind === "win" && night.winner < 0);
    const j = none ? -1 : card.kind === "win" ? night.winner : list[0]?.winner ?? -1;
    const col = j >= 0 ? pc(night.parties[j]) : "#3a4256";
    const lead = card.kind === "calls" && new Set(list.map((c) => c.winner)).size > 1 ? this.accent : col;
    if (this.sc.look.id === "alert") {
      alertCard(g, this.kit, p, card, list, j, a);
      return;
    }
    // blades of colour cross the picture; the card is there when they have passed
    const T = this.reduced ? 1 : a / 0.62;
    const showCard = T > 0.42;
    if (showCard) {
      g.fillStyle = `rgba(2,3,10,${0.5 * clamp((T - 0.42) * 3)})`;
      g.fillRect(0, 0, 1920, 1080);
      const u = this.reduced ? 1 : (a - 0.26) / 0.9;
      if (this.sc.look.id === "studio") decisionCard(g, this.kit, p, card, list, j, u);
      else if (card.kind === "calls" && list.length > 1) this.many(g, list, card, u, p);
      else if (card.kind === "calls" && list[0]) this.single(g, list[0], p, u, now);
      else this.final(g, j, p, u, none);
    }
    if (T < 1.5 && !this.reduced) {
      const sk = 0.35;
      for (const [d, c, w] of [[0, mix(lead, "#000000", 0.35), 1500], [0.12, lead, 1250], [0.24, this.sc.look.id === "public" ? "#ffffff" : mix(this.accent, "#ffffff", 0.25), 420], [0.3, "#ffffff", 90]] as const) {
        const q = inOut((T - d) / 1.1);
        const x = -w - 500 + q * (1920 + w + 1000);
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(x + 1080 * sk, 0);
        g.lineTo(x + w + 1080 * sk, 0);
        g.lineTo(x + w, 1080);
        g.lineTo(x, 1080);
        g.fill();
      }
    }
  }
  /** the strap over a card: what kind of news it is */
  private strap(g: G, x: number, y: number, w: number, p: Plan, fallback: Key, u: number, col: string) {
    const m = p.moment;
    const hot = m && STAMP[m.kind] && m.kind !== "first" ? STAMP[m.kind]! : null;
    const h = 72;
    const bg = hot ? (this.sc.look.id === "central" ? "#f2c14e" : "#ffd23f") : this.sc.look.id === "public" ? "#111111" : this.sc.look.id === "central" ? "#f2c14e" : "#ffffff";
    const s = t(hot ?? fallback);
    const o: TextOpt = { size: 50, weight: 700, head: true, upper: true, italic: this.sc.look.italic };
    const tw = Math.min(w, measure(g, this.f, s, o) + 70);
    const q = out(u * 1.6);
    g.save();
    g.beginPath();
    g.rect(x - 20, y - 20, (tw + 120) * q, h + 40);
    g.clip();
    this.plate(g, [x, y, tw, h], { fill: bg, edge: bg });
    this.line(g, s, x + tw / 2 + h * this.lean * 0.5, y + 54, { ...o, align: "center", color: bg === "#111111" ? "#fff" : hot ? "#17120a" : mix(col, "#000000", 0.35), max: tw - 40 });
    g.restore();
  }
  private single(g: G, c: Contest, p: Plan, u: number, now: number) {
    const { night, names, placeName, flipped } = this.sc;
    const j = c.winner;
    if (j < 0) return;
    const col = pc(night.parties[j]);
    const W = Math.min(1500, this.room), x = this.mid - W / 2, y = 270, H = 500;
    const s = out(u);
    g.save();
    g.translate(0, (1 - s) * 60);
    this.plate(g, [x, y, W, H], { fill: lin(g, x, y, x + W, y + H, [[0, mix(col, "#ffffff", 0.06)], [0.55, mix(col, "#000000", 0.3)], [1, mix(col, "#000000", 0.68)]]), lean: this.lean * 0.4, edge: col });
    g.save();
    this.shape(g, [x, y, W, H], this.lean * 0.4);
    g.clip();
    if (!this.lite) {
      // light rolls over the face of the card
      const gx = x - 400 + ((now * 260) % (W + 1400));
      g.fillStyle = lin(g, gx, 0, gx + 340, 120, [[0, "rgba(255,255,255,0)"], [0.5, "rgba(255,255,255,.13)"], [1, "rgba(255,255,255,0)"]]);
      g.fillRect(x, y, W + 200, H);
      g.fillStyle = "rgba(255,255,255,.035)";
      for (let i = 0; i < 26; i++) g.fillRect(x + i * 64, y, 26, H);
    }
    const f = H * 0.94;
    const im = picture(this.pics.pic(j));
    const px = x - 20 + (1 - out(u * 0.8)) * -160;
    if (im) {
      this.face(g, j, px + 40, y + H - f, f, true);
      g.fillStyle = lin(g, px + 40 + f * 0.6, 0, px + 42 + f, 0, [[0, alpha(mix(col, "#000000", 0.2), 0)], [1, mix(col, "#000000", 0.2)]]);
      g.fillRect(px + 40 + f * 0.6, y, f * 0.4 + 3, H);
    } else this.face(g, j, x + 96, y + 90, H - 180);
    this.solid(g, c.place, mix(col, "#ffffff", 0.18), x + W - 250, y + H * 0.44, 380, (u - 0.12) * 1.3);
    g.restore();
    const tx = x + H * 0.92 + 40, tw = W - H * 0.92 - 520;
    this.line(g, names.screen(j), tx, y + 168, { size: 84, weight: 700, head: true, upper: true, max: tw + 90, shadow: { c: "rgba(0,0,0,.45)", blur: 14, y: 4 } });
    const wins = out((u - 0.15) * 1.4);
    g.globalAlpha = wins;
    this.line(g, placeName(c), tx, y + 262, { size: 88, weight: 700, head: true, upper: true, italic: this.sc.look.italic, color: "#fff", max: tw + 90, shadow: { c: "rgba(0,0,0,.45)", blur: 14, y: 4 } });
    text(g, this.f, `+${fmt(c.ev)}`, tx, y + 398, { size: 118, weight: 700, head: true, color: "#ffd23f", shadow: { c: "rgba(0,0,0,.5)", blur: 12, y: 4 } });
    const ew = measure(g, this.f, `+${fmt(c.ev)}`, { size: 118, weight: 700, head: true });
    this.line(g, t("n.ev", { n: c.ev }), tx + ew + 22, y + 356, { size: 36, weight: 600, head: true, max: tw + 60 - ew });
    if (flipped(c)) this.line(g, t("nb.flipTag"), tx + ew + 22, y + 396, { size: 32, weight: 700, head: true, upper: true, max: tw + 60 - ew, color: "#ffd23f" });
    // how it stands
    const x0 = p.now.contests.find((q) => q.c.id === c.id);
    if (x0 && x0.r > 0) {
      const top = x0.shares.map((v, k) => ({ v, k })).sort((m, n) => n.v - m.v).slice(0, 2);
      const bx = tx, bw = Math.min(tw + 60, 560), by = y + H - 62;
      const both = top[0].v + (top[1]?.v ?? 0) || 1;
      let q = bx;
      for (const { v, k } of top) {
        const w = (v / both) * bw * out((u - 0.2) * 1.2);
        g.fillStyle = k === j ? "#ffffff" : mix(pc(night.parties[k]), "#000000", 0.15);
        g.fillRect(q, by, Math.max(0, w - 3), 34);
        if (w > 100) text(g, this.f, pct(v * 100, 1), q + 12, by + 27, { size: 28, weight: 700, head: true, color: k === j ? "#111" : "#fff" });
        q += w;
      }
      this.line(g, t("nb.in", { p: pct(x0.r * 100, 0) }), bx + bw + 14, by + 27, { size: 26, weight: 500, max: 130 });
    }
    g.globalAlpha = 1;
    // the tick
    const cu = clamp((u - 0.35) * 1.7);
    if (cu > 0) {
      const R = 58 * pop(cu * 1.2);
      const cx = x + W - 84, cy = y + H - 84;
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(cx, cy, Math.max(0, R), 0, 7);
      g.fill();
      g.fillStyle = mix(col, "#000000", 0.1);
      this.check(g, cx, cy, 34, cu * 1.1);
    }
    this.strap(g, x + (this.lean ? 20 : 0), y - 84, W * 0.7, p, "nb.projWinner", u, col);
    g.restore();
  }
  private many(g: G, list: Contest[], card: Card, u: number, p: Plan) {
    const { night, names, placeName, flipped } = this.sc;
    const W = this.room - (this.room > 1700 ? 120 : 20), x = this.mid - W / 2;
    const by = new Map<number, Contest[]>();
    for (const c of list) by.set(c.winner, [...(by.get(c.winner) ?? []), c]);
    const cols = [...by].filter(([j]) => j >= 0).sort((m, n) => n[1].reduce((a, c) => a + c.ev, 0) - m[1].reduce((a, c) => a + c.ev, 0)).slice(0, 3);
    const total = cols.reduce((a, [, l]) => a + Math.max(2, Math.ceil(l.length / 6) * 2), 0);
    // as tall as its longest list, and sat a little above the middle; a short one has a state standing beside it
    const rows = Math.max(...cols.map(([, l]) => Math.min(6, l.length)));
    const alone = cols.length === 1 && list.length <= 6;
    const H = Math.max(alone ? 400 : 0, 142 + rows * 61), gap = 14;
    const y = 268 + (510 - H) * 0.35;
    let cx = x;
    cols.forEach(([j, l], k) => {
      const w = ((W - gap * (cols.length - 1)) * Math.max(2, Math.ceil(l.length / 6) * 2)) / total;
      const col = pc(night.parties[j]);
      const v = out((u - k * 0.12) * 1.2);
      g.save();
      g.globalAlpha = v;
      g.translate((1 - v) * (k % 2 ? 90 : -90), 0);
      this.plate(g, [cx, y, w, H], { fill: lin(g, cx, y, cx, y + H, [[0, col], [1, mix(col, "#000000", 0.6)]]), lean: 0, edge: col });
      this.face(g, j, cx + 22, y + 18, 92);
      this.line(g, names.screen(j), cx + 132, y + 66, { size: 50, weight: 700, head: true, upper: true, max: w - 300 });
      this.line(g, t("n.ev", { n: l.reduce((a, c) => a + c.ev, 0) }), cx + 132, y + 104, { size: 29, weight: 500, max: w - 300 });
      text(g, this.f, `+${fmt(l.reduce((a, c) => a + c.ev, 0))}`, cx + w - 24, y + 96, { size: 84, weight: 700, head: true, align: "right", color: "#ffd23f" });
      const lanes = Math.ceil(l.length / 6);
      const lw = ((alone ? w * 0.58 : w) - 44 - (lanes - 1) * 12) / lanes;
      if (alone) this.solid(g, l[0].place, mix(col, "#ffffff", 0.2), cx + w * 0.79, y + H * 0.62, H * 0.62, (u - 0.15) * 1.3);
      l.forEach((c, i) => {
        const q = out((u - 0.2 - i * 0.05) * 1.6);
        const lx = cx + 22 + Math.floor(i / 6) * (lw + 12), ly = y + 130 + (i % 6) * 61;
        g.globalAlpha = v * q;
        g.fillStyle = "rgba(0,0,0,.32)";
        rr(g, lx, ly + (1 - q) * 20, lw, 54, Math.min(8, this.round));
        g.fill();
        g.fillStyle = "#ffffff";
        this.check(g, lx + 28, ly + 28 + (1 - q) * 20, 14, q);
        const fl = flipped(c);
        this.line(g, placeName(c), lx + 56, ly + 39 + (1 - q) * 20, { size: 35, weight: 700, head: true, upper: true, max: lw - 134, color: fl ? "#ffd23f" : "#fff" });
        text(g, this.f, fmt(c.ev), lx + lw - 14, ly + 40 + (1 - q) * 20, { size: 36, weight: 700, head: true, align: "right" });
      });
      g.restore();
      cx += w + gap;
    });
    this.strap(g, x, y - 84, W * 0.6, p, "nb.projWinners", u, cols[0] ? pc(night.parties[cols[0][0]]) : this.accent);
    const at = this.sc.stamp(card.t);
    this.line(g, at, x + W, y - 28, { size: 40, weight: 700, head: true, align: "right", max: 340, shadow: { c: "#000", blur: 12 } });
  }
  /** the presidency, or nobody's */
  private final(g: G, j: number, p: Plan, u: number, none: boolean) {
    const { night, names } = this.sc;
    const X0 = this.X0, X1 = X0 + this.room;
    const col = none ? "#39415a" : pc(night.parties[j]);
    const y = 168, H = 676;
    const s = out(u);
    g.save();
    g.translate(0, (1 - s) * 80);
    this.plate(g, [X0, y, X1 - X0, H], { fill: lin(g, X0, y, X1, y + H, [[0, mix(col, "#ffffff", 0.08)], [0.5, mix(col, "#000000", 0.3)], [1, mix(col, "#000000", 0.75)]]), lean: 0, edge: col });
    g.save();
    this.shape(g, [X0, y, X1 - X0, H], 0);
    g.clip();
    if (!this.lite) {
      g.save();
      g.translate(X0 + (X1 - X0) * 0.27, y + H * 0.55);
      g.fillStyle = "rgba(255,255,255,.055)";
      for (let i = 0; i < 24; i++) {
        g.rotate(Math.PI / 12);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(1500, -80);
        g.lineTo(1500, 80);
        g.fill();
      }
      g.restore();
    }
    const f = H * 0.96;
    if (!none) {
      const im = picture(this.pics.pic(j));
      if (im) {
        this.face(g, j, X0 + 20 - (1 - out(u * 0.7)) * 200, y + H - f, f, true);
        g.fillStyle = lin(g, X0 + f * 0.62, 0, X0 + 24 + f, 0, [[0, alpha(mix(col, "#000000", 0.16), 0)], [1, mix(col, "#000000", 0.16)]]);
        g.fillRect(X0 + f * 0.62, y, f * 0.38 + 26, H);
      } else this.face(g, j, X0 + 80, y + 120, H - 240);
    }
    g.restore();
    const tx = none ? X0 + 80 : X0 + f + 60, tw = X1 - 60 - tx;
    if (none) {
      this.line(g, t("nb.noMajority", { m: night.majority }), tx, y + 260, { size: 120, weight: 700, head: true, upper: true, max: tw });
      this.line(g, t("nb.noMajoritySub"), tx, y + 345, { size: 56, weight: 500, max: tw });
      const [A, B] = leadPair(night);
      [A, B].forEach((q, i) => {
        const x = tx + i * (tw / 2);
        this.face(g, q, x, y + 430, 130);
        text(g, this.f, fmt(p.now.ev[q]), x + 156, y + 530, { size: 116, weight: 700, head: true });
        this.line(g, names.screen(q), x + 156, y + 568, { size: 30, weight: 500, max: tw / 2 - 190 });
      });
    } else {
      const parts = isLatin() ? [names.screen(j)] : names.screen(j).split(" ");
      const lastN = parts.length > 1 ? parts.pop()! : null;
      if (lastN) this.line(g, parts.join(" "), tx, y + 168, { size: 76, weight: 500, head: true, upper: true, max: tw });
      const big = out((u - 0.12) * 1.3);
      g.globalAlpha = big;
      this.line(g, lastN ?? parts[0], tx - (1 - big) * 40, y + 344, { size: 190, weight: 700, head: true, upper: true, max: tw, shadow: { c: "rgba(0,0,0,.5)", blur: 26, y: 8 } });
      const run = Math.round(p.now.ev[j] * out((u - 0.2) * 0.8));
      const bw = Math.min(tw, 1000), bx = tx, by = y + 430;
      const total = night.contests.reduce((a, c) => a + c.ev, 0);
      g.fillStyle = "rgba(0,0,0,.4)";
      g.fillRect(bx, by, bw, 30);
      g.fillStyle = "#ffffff";
      g.fillRect(bx, by, (bw * run) / total, 30);
      g.fillStyle = "#ffd23f";
      g.fillRect(bx + (bw * night.majority) / total - 3, by - 14, 6, 58);
      text(g, this.f, fmt(run), bx, y + 604, { size: 150, weight: 700, head: true, color: "#ffd23f", shadow: { c: "rgba(0,0,0,.5)", blur: 16, y: 5 } });
      const ew = measure(g, this.f, fmt(p.now.ev[j]), { size: 150, weight: 700, head: true });
      this.line(g, t("n.ev", { n: p.now.ev[j] }), bx + ew + 30, y + 552, { size: 46, weight: 600, head: true, max: tw - ew - 30 });
      const share = p.now.counted ? p.now.popular[j] / p.now.counted : 0;
      if (share > 0) this.line(g, `${t("nb.popular")} ${pct(share * 100, 1)}`, bx + ew + 30, y + 602, { size: 36, weight: 500, max: tw - ew - 30 });
      g.globalAlpha = 1;
    }
    const lab = none ? null : t("nb.sWin");
    if (lab) {
      const o: TextOpt = { size: 58, weight: 700, head: true, upper: true, italic: this.sc.look.italic };
      const w = Math.min(tw, measure(g, this.f, lab, o) + 80);
      this.plate(g, [tx, y + 24, w * out(u * 1.5), 80], { fill: this.sc.look.id === "central" ? "#f2c14e" : "#ffffff", lean: this.lean });
      if (u > 0.3) this.line(g, lab, tx + w / 2 + 40 * this.lean, y + 84, { ...o, align: "center", max: w - 40, color: mix(col, "#000000", 0.3) });
    }
    g.restore();
  }

  // ── moments ────────────────────────────────────────────────────────────────
  /** what has just happened, slammed across the picture on a band */
  private stamp(g: G, m: Moment, color: string, now: number) {
    const key = STAMP[m.kind];
    if (!key || m.kind === "countdown") return;
    const a = this.age(`stamp${m.start}${m.kind}`, now);
    const calm = m.kind === "hold" || m.kind === "close" || m.kind === "dump" || m.kind === "recount" || m.kind === "first";
    const dur = calm ? 2.6 : 2.4;
    if (a > dur && !this.reduced) return;
    if (this.reduced && m.end < m.start) return;
    const u = this.reduced ? 0.5 : a / dur;
    const s = t(key);
    const place = m.ids[0] ? this.sc.night.contests.find((c) => c.id === m.ids[0]) : undefined;
    const where = place && m.kind !== "batch" ? this.sc.placeName(place) : "";
    const inn = out(a / 0.28), off = clamp((u - 0.88) / 0.12);
    const col = m.kind === "close" || m.kind === "hold" ? "#ffd23f" : calm ? this.accent : color;
    const ink = this.onColor(col);
    const { X0, X1 } = this;
    g.save();
    g.globalAlpha = 1 - off;
    if (calm) {
      // a flag on the left: news, not an earthquake
      const h = 74, y = 730;
      const o: TextOpt = { size: 46, weight: 700, head: true, upper: true, italic: this.sc.look.italic };
      const w1 = measure(g, this.f, s, o) + 64, w2 = where ? Math.min(620, measure(g, this.f, where, o) + 60) : 0;
      g.beginPath();
      g.rect(X0 - 30, y - 20, (w1 + w2 + 120) * inn, h + 50);
      g.clip();
      if (where) {
        this.plate(g, [X0 + w1 + 6, y, w2, h]);
        this.line(g, where, X0 + w1 + 6 + w2 / 2 + h * this.lean * 0.5, y + 54, { ...o, align: "center", color: this.ink, max: w2 - 30 });
      }
      this.plate(g, [X0, y, w1, h], { fill: col, edge: col });
      this.line(g, s, X0 + w1 / 2 + h * this.lean * 0.5, y + 54, { ...o, align: "center", color: ink, max: w1 - 30 });
      g.restore();
      return;
    }
    const y = 590, h = 196;
    g.beginPath();
    g.rect(X0 < 100 ? 0 : 240, 0, X0 < 100 ? 1920 : 1440, 1080);
    g.clip();
    // the band
    g.save();
    g.translate(960, y);
    g.transform(1, -0.035, 0, 1, 0, 0);
    const bw = 2100 * inn;
    g.fillStyle = "rgba(0,0,0,.45)";
    g.fillRect(-bw / 2, -h / 2 + 14, bw, h);
    g.fillStyle = lin(g, -960, 0, 960, 0, [[0, mix(col, "#000000", 0.45)], [0.5, col], [1, mix(col, "#000000", 0.45)]]);
    g.fillRect(-bw / 2, -h / 2, bw, h);
    g.fillStyle = "#ffffff";
    g.fillRect(-bw / 2, -h / 2, bw, 6);
    g.fillRect(-bw / 2, h / 2 - 6, bw, 6);
    if (!this.lite) {
      g.fillStyle = "rgba(255,255,255,.12)";
      const mv = (now * 900) % 480;
      for (let x = -1500 + mv; x < 1500; x += 480) {
        g.beginPath();
        g.moveTo(x, h / 2);
        g.lineTo(x + 90, -h / 2);
        g.lineTo(x + 190, -h / 2);
        g.lineTo(x + 100, h / 2);
        g.fill();
      }
    }
    // the word
    const hit = this.reduced ? 1 : a < 0.1 ? 0 : 1 + 1.4 * (1 - out((a - 0.1) / 0.26));
    if (hit) {
      const shake = !this.reduced && a > 0.3 && a < 0.6 ? Math.sin(a * 90) * 7 * (0.6 - a) * 3 : 0;
      g.scale(hit, hit);
      this.line(g, s, shake, where ? 32 : 52, { size: 150, weight: 700, head: true, upper: true, italic: true, align: "center", max: (X1 - X0) * 0.94, color: ink, shadow: { c: "rgba(0,0,0,.5)", blur: 0, x: 7, y: 7 } });
      if (where) this.line(g, where, 0, 82, { size: 40, weight: 600, head: true, upper: true, track: 0.12, align: "center", max: (X1 - X0) * 0.8, color: ink });
    }
    g.restore();
    g.restore();
  }

  private countdown(g: G, m: Moment, minute: number, now: number) {
    const left = m.end - 1 - minute;
    const a = this.age(`cd${m.start}|${left}`, now);
    const n = m.ids.length;
    const names = m.ids.slice(0, 8).map((id) => this.sc.night.contests.find((c) => c.id === id)).filter((c): c is Contest => !!c).map((c) => this.sc.placeName(c));
    const cy = 500;
    g.save();
    g.fillStyle = rad(g, this.mid, cy, 820, [[0, "rgba(0,0,0,.72)"], [0.6, "rgba(0,0,0,.45)"], [1, "rgba(0,0,0,0)"]]);
    g.fillRect(0, 0, 1920, 1080);
    const shut = left <= 0;
    // a clock face that runs round once a second
    const R = 214;
    g.lineWidth = 20;
    g.strokeStyle = "rgba(255,255,255,.16)";
    g.beginPath();
    g.arc(this.mid, cy, R, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = shut ? "#ffffff" : this.accent;
    g.lineCap = "butt";
    g.beginPath();
    g.arc(this.mid, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (shut || this.reduced ? 1 : clamp(1 - a)));
    g.stroke();
    for (let i = 0; i < 60; i++) {
      const q = (i / 60) * Math.PI * 2;
      g.fillStyle = i % 5 ? "rgba(255,255,255,.4)" : "#ffffff";
      g.save();
      g.translate(this.mid, cy);
      g.rotate(q);
      g.fillRect(-1.5, -R - 34, 3, i % 5 ? 10 : 18);
      g.restore();
    }
    const k = this.reduced ? 1 : 1 + 0.7 * (1 - out(a / 0.3));
    g.save();
    g.translate(this.mid, cy);
    g.scale(k, k);
    if (shut) this.line(g, t("nb.sClosed"), 0, 30, { size: 96, weight: 700, head: true, upper: true, align: "center", max: 370 });
    else text(g, this.f, fmt(left), 0, 108, { size: 300, weight: 700, head: true, align: "center", shadow: this.lite ? undefined : { c: this.accent, blur: 40 } });
    g.restore();
    this.line(g, t("nb.sCountdown"), this.mid, 226, { size: 48, weight: 700, head: true, upper: true, track: 0.12, align: "center", max: 1000, shadow: { c: "#000", blur: 14 } });
    this.line(g, names.join("  ·  ") + (n > names.length ? "  …" : ""), this.mid, 806, { size: 42, weight: 700, head: true, upper: true, align: "center", max: this.room - 60, shadow: { c: "#000", blur: 14 } });
    g.restore();
  }

  /** Neon Stream: no graphics of its own over the page it shares, only the chat, a badge and subtitles */
  private stream(g: G, p: Plan, playing: boolean) {
    const f = this.f;
    const hold = holding(p.minute);
    (this.crew ??= new Streamers(this.sc, f)).draw(g, p);
    // live badge and the channel's corner mark
    const lw = measure(g, f, t("nb.live"), { size: 18, weight: 800, upper: true, track: 0.06 }) + 34;
    rr(g, 36, 1010, lw, 30, 4);
    g.fillStyle = this.sc.look.live;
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
      const s = `${shownName(member(this.sc.look.id, line.who).name)}: ${lineString(line)}`;
      const lines = wrap(g, f, s, 1180, { size: 34 });
      const shown = lines.slice(-2);
      const lh = 46;
      const top = (hold ? 1050 : 930) - shown.length * lh;
      shown.forEach((l, i) => {
        const w = measure(g, f, l, { size: 34 });
        g.fillStyle = "rgba(8,8,8,0.75)";
        g.fillRect(960 - w / 2 - 12, top + i * lh, w + 24, lh);
        text(g, f, l, 960, top + i * lh + 34, { size: 34, align: "center", color: "#fff" });
      });
    }
    if (p.minute < 1 && !playing) {
      g.fillStyle = "rgba(0,0,0,0.5)";
      g.fillRect(0, 0, 1920, 1080);
      text(g, f, t("nb.standby"), 960, 562, { size: 64, weight: 800, head: true, align: "center", upper: true, track: 0.06 });
    }
  }
}

/** the opening titles, while the studio is being built */
export function opening(g: G, sc: Scene, o: { fonts: Fonts; pics: Pictures }, now: number) {
  const { fonts: f } = o;
  g.fillStyle = rad(g, 960, 500, 1300, [[0, mix(sc.wall, "#ffffff", 0.08)], [1, mix(sc.wall, "#000000", 0.75)]]);
  g.fillRect(0, 0, 1920, 1080);
  for (let i = 0; i < 7; i++) {
    const x = ((now * (90 + i * 37) + i * 420) % 2900) - 600;
    g.fillStyle = alpha(i % 2 ? sc.accent : "#ffffff", 0.05 + (i % 3) * 0.03);
    g.beginPath();
    g.moveTo(x + 380, 0);
    g.lineTo(x + 440 + i * 26, 0);
    g.lineTo(x + 60 + i * 26, 1080);
    g.lineTo(x, 1080);
    g.fill();
  }
  const fit = (s: string, y: number, size: number, color: string) => {
    const w = measure(g, f, s, { size, weight: 700, head: true, upper: true });
    text(g, f, s, 960, y, { size: size * Math.min(1, 1500 / w), weight: 700, head: true, upper: true, align: "center", color });
  };
  const logo = o.pics.logo ? picture(o.pics.logo) : null;
  if (logo) {
    const k = Math.min(700 / logo.naturalWidth, 260 / logo.naturalHeight);
    g.drawImage(logo, 960 - (logo.naturalWidth * k) / 2, 500 - (logo.naturalHeight * k) / 2 - 60, logo.naturalWidth * k, logo.naturalHeight * k);
  } else fit(t("nb.network"), 540, 170, "#ffffff");
  fit(t("nb.show"), 650, 74, sc.accent === "#ffffff" ? "#9fc0ff" : sc.accent);
}
