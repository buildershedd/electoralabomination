// Projection graphics for the broadcast looks other than the studio's (which keeps its 3D card in
// hud.ts). Each look calls a race its own way:
//   board    the big reveal: a navy panel sweeps in, a white header follows, the portrait grows, the
//            state stands large in the winner's colour, the check pops
//   alert    the alert: a chrome-framed box drops from the top and bounces, flag stripes race behind,
//            a flashing red header, a lens flare across
//   public   the projection strap: a white panel rises from the bottom, the party block grows across
//            it; the winner takes the whole screen in their colour
//   central  the proclamation: a red and gold scroll unrolls from the centre, rays turn behind it,
//            the lines appear one by one
//   neon     the results page's pop-up: the page dims and a white dialog settles in
import { fmt, isLatin, t } from "../../../i18n/core.ts";
import type { Contest } from "../../../engine/night.ts";
import type { Card } from "../../nightScript.ts";
import { silhouette } from "../maps.ts";
import type { Scene } from "../plan.ts";
import { alpha, avatar, lin, measure, mix, pc, rad, rr, text, wrap, type Fonts } from "./draw.ts";
import type { Pictures } from "./studio.ts";
import { bezier, clamp01, easeOut, lerp } from "./three.ts";

const pop = bezier(0.2, 1.6, 0.4, 1);
const drop = bezier(0.2, 1.35, 0.35, 1);
const glide = bezier(0.16, 0.84, 0.3, 1);

interface Data {
  many: boolean;
  list: Contest[];
  groups: [number, Contest[]][];
  /** the winner (party index), or -1 */
  j: number;
  col: string;
  ev: number;
  head: string;
  where: string;
  flip: boolean;
  none: boolean;
}

export class CardPainter {
  private sil = new Map<string, HTMLCanvasElement | null>();
  constructor(private sc: Scene, private f: Fonts, private pics: Pictures, private lite: boolean, private reduced: boolean) {}

  private data(card: Card): Data {
    const { night, placeName, clockText } = this.sc;
    const list = card.ids.map((id) => night.contests.find((c) => c.id === id)!).filter(Boolean);
    const groups = new Map<number, Contest[]>();
    for (const c of list) groups.set(c.winner, [...(groups.get(c.winner) ?? []), c]);
    const many = card.kind === "calls" && list.length > 1;
    const none = card.kind === "nomajority" || (card.kind === "win" && night.winner < 0);
    const j = none ? -1 : card.kind === "win" ? night.winner : (list[0]?.winner ?? -1);
    return {
      many,
      list,
      groups: [...groups.entries()],
      j,
      col: j >= 0 ? pc(night.parties[j]) : "#8b1d24",
      ev: card.kind === "win" && j >= 0 ? night.finalEV[j] : list.reduce((s, c) => s + c.ev, 0),
      head: card.kind === "calls" ? t(many ? "nb.projWinners" : "nb.projWinner") : t(none ? "nb.sHouse" : "nb.sWin"),
      where: card.kind === "calls" ? (many ? t("nb.clock", { time: clockText(card.t) }) : placeName(list[0])) : t("nb.nation"),
      flip: card.kind === "calls" && !many && !!list[0] && this.sc.flipped(list[0]),
      none,
    };
  }
  private silOf(place: string, color: string) {
    const k = place + color;
    if (!this.sil.has(k)) this.sil.set(k, silhouette(place, color, 520));
    return this.sil.get(k);
  }
  private nameParts(j: number) {
    const name = this.sc.names.screen(j);
    const words = name.split(/[\s·​]+/).filter(Boolean);
    const last = words.length > 1 ? words[words.length - 1] : (words[0] ?? "");
    const first = words.length > 1 ? words.slice(0, -1).join(isLatin() ? "·" : " ") : "";
    return { name, first, last };
  }

  draw(g: CanvasRenderingContext2D, card: Card, age: number) {
    const a = this.reduced ? 99 : age;
    const d = this.data(card);
    switch (this.sc.look.id) {
      case "board": return this.board(g, card, d, a);
      case "alert": return this.alert(g, card, d, a);
      case "public": return this.publicCard(g, card, d, a);
      case "central": return this.central(g, card, d, a);
      case "neon": return this.neon(g, card, d, a);
    }
  }

  // ── the big reveal ─────────────────────────────────────────────────────────
  private board(g: CanvasRenderingContext2D, card: Card, d: Data, a: number) {
    const { night, names, placeName } = this.sc;
    const f = this.f;
    g.save();
    g.globalAlpha = clamp01(a / 0.4);
    g.fillStyle = "rgba(2,8,28,0.55)";
    g.fillRect(0, 0, 1920, 1080);
    g.restore();
    const X = 150, Y = 210, W = 1620, H = 640;
    // the navy panel sweeps in with a slanted edge
    const u = glide(clamp01(a / 0.45));
    g.save();
    g.beginPath();
    g.moveTo(X, Y);
    g.lineTo(X + (W + 120) * u, Y);
    g.lineTo(X + (W + 120) * u - 120, Y + H);
    g.lineTo(X, Y + H);
    g.closePath();
    g.clip();
    g.fillStyle = lin(g, X, Y, X + W, Y + H, [[0, "#173a9e"], [0.55, "#0b2470"], [1, "#061642"]]);
    g.fillRect(X, Y, W, H);
    // light streaks
    g.globalAlpha = 0.12;
    g.fillStyle = "#ffffff";
    for (let i = 0; i < 5; i++) {
      const sx = X + ((a * 140 + i * 380) % (W + 400)) - 200;
      g.beginPath();
      g.moveTo(sx, Y);
      g.lineTo(sx + 60, Y);
      g.lineTo(sx - 120, Y + H);
      g.lineTo(sx - 180, Y + H);
      g.closePath();
      g.fill();
    }
    g.globalAlpha = 1;
    // the white header follows from the right
    const hu = glide(clamp01((a - 0.25) / 0.4));
    g.fillStyle = "#ffffff";
    g.fillRect(X + W * (1 - hu), Y, W * hu, 96);
    if (hu > 0.6) {
      text(g, f, d.head, X + 40, Y + 66, { size: 54, weight: 900, head: true, upper: true, color: "#0a1a4a", max: W - 420 });
      text(g, f, `${d.where}  ·  ${t("n.ev", { n: d.ev })}`, X + W - 40, Y + 62, { size: 30, weight: 700, head: true, upper: true, color: "#2a5bd7", align: "right", max: 560 });
    }
    if (!d.many) {
      // the state, large, in the winner's colour
      if (card.kind === "calls" && d.list[0]) {
        const mk = this.silOf(d.list[0].place, d.col);
        if (mk) {
          const su = glide(clamp01((a - 0.45) / 0.6));
          const s = Math.min(460 / mk.width, 460 / mk.height) * lerp(0.7, 1, su);
          g.save();
          g.globalAlpha = su;
          g.translate(X + W - 300, Y + 96 + (H - 96) / 2);
          g.drawImage(mk, (-mk.width * s) / 2, (-mk.height * s) / 2, mk.width * s, mk.height * s);
          g.restore();
        }
      }
      if (d.j >= 0) {
        const pu = pop(clamp01((a - 0.4) / 0.55));
        const R = 170;
        const cx = X + 60 + R, cy = Y + 96 + (H - 96) / 2;
        g.save();
        g.translate(cx, cy);
        g.scale(Math.max(0.01, pu), Math.max(0.01, pu));
        g.beginPath();
        g.arc(0, 0, R + 12, 0, Math.PI * 2);
        g.fillStyle = "#ffffff";
        g.fill();
        g.beginPath();
        g.arc(0, 0, R + 6, 0, Math.PI * 2);
        g.fillStyle = d.col;
        g.fill();
        avatar(g, f, -R, -R, R * 2, night.parties[d.j], this.pics.name(d.j), this.pics.pic(d.j));
        g.restore();
        // the check
        const cu = pop(clamp01((a - 0.9) / 0.45));
        if (cu > 0) {
          g.save();
          g.translate(cx + R * 0.72, cy + R * 0.72);
          g.scale(cu, cu);
          g.beginPath();
          g.arc(0, 0, 50, 0, Math.PI * 2);
          g.fillStyle = "#ffffff";
          g.fill();
          g.strokeStyle = "#0b2470";
          g.lineWidth = 12;
          g.lineCap = "round";
          g.lineJoin = "round";
          g.beginPath();
          g.moveTo(-22, 2);
          g.lineTo(-6, 18);
          g.lineTo(24, -16);
          g.stroke();
          g.restore();
        }
        const nu = glide(clamp01((a - 0.6) / 0.45));
        const { first, last } = this.nameParts(d.j);
        g.save();
        g.globalAlpha = nu;
        g.translate(60 * (1 - nu), 0);
        const tx = X + 2 * R + 130;
        if (first) text(g, f, first, tx, Y + 270, { size: 60, weight: 700, head: true, upper: true, max: 760 });
        text(g, f, last, tx, Y + 400, { size: 130, weight: 900, head: true, upper: true, max: 760 });
        text(g, f, night.parties[d.j].name, tx, Y + 470, { size: 34, weight: 600, color: "#c6d4f5", max: 760 });
        if (d.flip || card.kind === "win") {
          const s = card.kind === "win" ? t("nb.presWinSub", { x: night.finalEV[d.j] }) : t("nb.flipTag");
          const w = measure(g, f, s, { size: 28, weight: 800, head: true, upper: true }) + 40;
          rr(g, tx, Y + 500, w, 50, 25);
          g.fillStyle = "#ffffff";
          g.fill();
          text(g, f, s, tx + 20, Y + 535, { size: 28, weight: 800, head: true, upper: true, color: "#0a1a4a" });
        }
        g.restore();
      } else this.noneText(g, X + 60, Y + 220, W - 120, a);
    } else {
      // chips of states, a column per winner, rising in turn
      const cols = d.groups;
      const cw = (W - 80) / cols.length;
      cols.forEach(([j, cs], gi) => {
        const x0 = X + 40 + gi * cw;
        const hu2 = glide(clamp01((a - 0.5 - gi * 0.12) / 0.4));
        g.save();
        g.globalAlpha = hu2;
        avatar(g, f, x0, Y + 128, 90, night.parties[j], this.pics.name(j), this.pics.pic(j));
        text(g, f, names.screen(j), x0 + 110, Y + 172, { size: 40, weight: 900, head: true, upper: true, max: cw - 130 });
        text(g, f, t("n.ev", { n: cs.reduce((s, c) => s + c.ev, 0) }), x0 + 110, Y + 208, { size: 24, weight: 700, color: "#c6d4f5", max: cw - 130 });
        g.restore();
        cs.forEach((c, i) => {
          const per = cols.length === 1 ? 3 : 2;
          const iw = (cw - 30 - 16 * (per - 1)) / per;
          const cx = x0 + (i % per) * (iw + 16), cy = Y + 250 + Math.floor(i / per) * 60;
          const ci = glide(clamp01((a - 0.7 - gi * 0.12 - i * 0.05) / 0.35));
          g.save();
          g.globalAlpha = ci;
          g.translate(0, 30 * (1 - ci));
          rr(g, cx, cy, iw, 48, 24);
          g.fillStyle = "#ffffff";
          g.fill();
          g.beginPath();
          g.arc(cx + 24, cy + 24, 14, 0, Math.PI * 2);
          g.fillStyle = pc(night.parties[j]);
          g.fill();
          const ew = text(g, f, fmt(c.ev), cx + iw - 20, cy + 33, { size: 24, weight: 800, head: true, align: "right", color: "#2a5bd7" });
          text(g, f, placeName(c), cx + 48, cy + 33, { size: 24, weight: 800, head: true, upper: true, color: "#0a1a4a", max: iw - 70 - ew });
          g.restore();
        });
      });
    }
    g.restore();
    // a white edge under the panel
    g.fillStyle = "#ffffff";
    g.fillRect(X, Y + H, W * u, 6);
  }

  // ── the alert ──────────────────────────────────────────────────────────────
  private alert(g: CanvasRenderingContext2D, card: Card, d: Data, a: number) {
    const { night, names, placeName } = this.sc;
    const f = this.f;
    // flag stripes racing behind, then the stars
    g.save();
    g.globalAlpha = 0.55 * clamp01(a / 0.3);
    g.fillStyle = "#0a1f5c";
    g.fillRect(0, 0, 1920, 1080);
    const off = (a * 220) % 120;
    for (let i = -2; i < 22; i++) {
      g.fillStyle = i % 2 ? "rgba(215,25,32,0.55)" : "rgba(255,255,255,0.35)";
      g.beginPath();
      const x = i * 120 - off;
      g.moveTo(x, 1080);
      g.lineTo(x + 60, 1080);
      g.lineTo(x + 360, 0);
      g.lineTo(x + 300, 0);
      g.closePath();
      g.fill();
    }
    g.restore();
    // right of the tote board
    const W = 1470, H = 620, X = 380;
    const du = drop(clamp01(a / 0.6));
    const Y = lerp(-H - 80, 220, du);
    g.save();
    // chrome frame
    g.fillStyle = lin(g, 0, Y - 14, 0, Y + H + 14, [[0, "#ffffff"], [0.12, "#9aa6bd"], [0.5, "#e8edf5"], [0.88, "#7d889e"], [1, "#ffffff"]]);
    g.fillRect(X - 14, Y - 14, W + 28, H + 28);
    g.fillStyle = lin(g, X, Y, X, Y + H, [[0, "#1e4ab8"], [1, "#081d63"]]);
    g.fillRect(X, Y, W, H);
    // the flashing header
    const on = this.reduced || Math.floor(a / 0.35) % 2 === 0 || a > 2.1;
    g.fillStyle = lin(g, 0, Y, 0, Y + 92, on ? [[0, "#ff4d55"], [0.5, "#d71920"], [1, "#8d0d12"]] : [[0, "#c8141c"], [1, "#6d0a0d"]]);
    g.fillRect(X, Y, W, 92);
    text(g, f, `★ ${t("nb.alertBanner")} ★`, X + 30, Y + 64, { size: 44, weight: 900, head: true, upper: true, italic: true, max: 700 });
    text(g, f, d.head, X + W - 30, Y + 62, { size: 40, weight: 900, head: true, upper: true, italic: true, align: "right", color: "#ffe7e8", max: 700 });
    if (!d.many && d.j >= 0) {
      // the portrait in a red, white and blue box
      const bx = X + 50, by = Y + 140;
      g.fillStyle = "#ffffff";
      g.fillRect(bx - 8, by - 8, 316, 376);
      g.fillStyle = "#d71920";
      g.fillRect(bx, by, 300, 360);
      g.save();
      g.beginPath();
      g.rect(bx + 6, by + 6, 288, 348);
      g.clip();
      g.fillStyle = rad(g, bx + 150, by + 150, 260, [[0, "#3a64d8"], [1, "#0a1f5c"]]);
      g.fillRect(bx + 6, by + 6, 288, 348);
      avatar(g, f, bx + 20, by + 40, 260, night.parties[d.j], this.pics.name(d.j), this.pics.pic(d.j));
      g.restore();
      const { first, last } = this.nameParts(d.j);
      const su = easeOut(clamp01((a - 0.55) / 0.35));
      g.save();
      g.globalAlpha = su;
      g.translate(-80 * (1 - su), 0);
      if (first) text(g, f, first, X + 410, Y + 210, { size: 56, weight: 900, head: true, upper: true, italic: true, max: W - 450 });
      text(g, f, last, X + 410, Y + 340, { size: 140, weight: 900, head: true, upper: true, italic: true, max: W - 450, shadow: { c: "rgba(0,0,0,0.5)", blur: 0, x: 6, y: 6 } });
      g.fillStyle = "#ffffff";
      g.fillRect(X + 410, Y + 380, W - 460, 64);
      text(g, f, `${d.where.toLocaleUpperCase()}  ·  ${t("n.ev", { n: d.ev })}`, X + 430, Y + 425, { size: 36, weight: 900, head: true, upper: true, italic: true, color: "#0a1f5c", max: W - 500 });
      const tag = card.kind === "win" ? t("nb.presWinSub", { x: night.finalEV[d.j] }) : d.flip ? t("nb.flipTag") : night.parties[d.j].name;
      text(g, f, tag, X + 410, Y + 510, { size: 36, weight: 800, head: true, upper: true, italic: true, color: "#ffd4d6", max: W - 450 });
      g.restore();
      // the check: a red star stamp
      const cu = pop(clamp01((a - 0.95) / 0.4));
      if (cu > 0) {
        g.save();
        g.translate(bx + 290, by + 340);
        g.rotate(((1 - cu) * -60 * Math.PI) / 180);
        g.scale(cu, cu);
        g.fillStyle = "#ffffff";
        star(g, 0, 0, 70);
        g.fillStyle = "#d71920";
        star(g, 0, 0, 58);
        text(g, f, "✓", 0, 18, { size: 54, weight: 900, align: "center" });
        g.restore();
      }
    } else if (d.many) {
      d.list.slice(0, 12).forEach((c, i) => {
        const col = i % 2, row = Math.floor(i / 2);
        const li = easeOut(clamp01((a - 0.6 - i * 0.06) / 0.3));
        const x = X + 40 + col * ((W - 100) / 2 + 20), y = Y + 120 + row * 74;
        g.save();
        g.globalAlpha = li;
        g.translate(40 * (1 - li), 0);
        g.fillStyle = "#ffffff";
        g.fillRect(x, y, (W - 100) / 2, 60);
        g.fillStyle = pc(night.parties[c.winner]);
        g.fillRect(x, y, 16, 60);
        text(g, f, placeName(c), x + 34, y + 43, { size: 32, weight: 900, head: true, upper: true, italic: true, color: "#0a1f5c", max: (W - 100) / 2 - 260 });
        text(g, f, `${night.parties[c.winner].short} ✓  ${fmt(c.ev)}`, x + (W - 100) / 2 - 20, y + 43, { size: 30, weight: 900, head: true, italic: true, color: "#d71920", align: "right" });
        g.restore();
      });
      void names;
    } else this.noneText(g, X + 40, Y + 200, W - 80, a);
    // lens flare across
    if (!this.lite && a > 0.7 && a < 1.6) {
      const s = (a - 0.7) / 0.9;
      const fx = lerp(X - 200, X + W + 200, s);
      g.globalCompositeOperation = "lighter";
      g.fillStyle = rad(g, fx, Y + 46, 220, [[0, "rgba(255,255,255,0.9)"], [0.2, "rgba(255,220,220,0.35)"], [1, "rgba(255,255,255,0)"]]);
      g.fillRect(fx - 220, Y - 180, 440, 440);
      g.fillStyle = lin(g, fx - 600, 0, fx + 600, 0, [[0, "rgba(255,255,255,0)"], [0.5, "rgba(255,255,255,0.5)"], [1, "rgba(255,255,255,0)"]]);
      g.fillRect(fx - 600, Y + 44, 1200, 4);
      g.globalCompositeOperation = "source-over";
    }
    g.restore();
  }

  // ── the projection strap ───────────────────────────────────────────────────
  private publicCard(g: CanvasRenderingContext2D, card: Card, d: Data, a: number) {
    const { night, placeName } = this.sc;
    const f = this.f;
    if (card.kind === "win" && d.j >= 0) {
      // the winner takes the screen in their colour, rising from the bottom
      const u = glide(clamp01(a / 0.6));
      g.fillStyle = d.col;
      g.fillRect(0, 1080 * (1 - u), 1920, 1080 * u);
      if (u > 0.9) {
        const tu = easeOut(clamp01((a - 0.6) / 0.4));
        g.save();
        g.globalAlpha = tu;
        g.fillStyle = "#e1001a";
        g.fillRect(160, 300, 300, 56);
        text(g, f, d.head, 176, 340, { size: 30, weight: 700, head: true, max: 270 });
        avatar(g, f, 160, 400, 220, night.parties[d.j], this.pics.name(d.j), this.pics.pic(d.j));
        text(g, f, this.sc.names.screen(d.j), 420, 500, { size: 96, weight: 700, head: true, max: 1340 });
        text(g, f, night.parties[d.j].name, 420, 570, { size: 40, color: "rgba(255,255,255,0.85)", max: 1340 });
        text(g, f, t("nb.presWinSub", { x: night.finalEV[d.j] }), 420, 660, { size: 48, weight: 700, head: true, max: 1340 });
        g.restore();
      }
      return;
    }
    const W = 1600, X = 160;
    const rows = d.many ? Math.min(6, d.list.length) : 1;
    const H = d.many ? 120 + rows * 64 : 260;
    const u = glide(clamp01(a / 0.4));
    const Y = 900 - H + (1 - u) * (H + 300);
    g.save();
    g.fillStyle = "#ffffff";
    g.fillRect(X, Y, W, H);
    g.fillStyle = "#e1001a";
    g.fillRect(X, Y - 54, measure(g, f, d.head, { size: 30, weight: 700, head: true }) + 40, 54);
    text(g, f, d.head, X + 20, Y - 16, { size: 30, weight: 700, head: true });
    if (!d.many && d.j >= 0) {
      // the party block grows across, then the words
      const bu = glide(clamp01((a - 0.3) / 0.4));
      g.fillStyle = d.col;
      g.fillRect(X, Y, 360 * bu, H);
      if (bu > 0.95) {
        avatar(g, f, X + 40, Y + 40, 180, night.parties[d.j], this.pics.name(d.j), this.pics.pic(d.j));
        text(g, f, night.parties[d.j].short, X + 240, Y + 140, { size: 56, weight: 700, head: true, max: 110 });
      }
      const tu = clamp01((a - 0.6) / 0.3);
      g.globalAlpha = tu;
      text(g, f, this.sc.names.screen(d.j), X + 400, Y + 100, { size: 72, weight: 700, head: true, color: "#111", max: W - 440 });
      text(g, f, `${d.where} · ${t("n.ev", { n: d.ev })}`, X + 400, Y + 160, { size: 36, color: "#444", max: W - 760 });
      if (d.flip) {
        const s = t("nb.flipTag");
        const w = measure(g, f, s, { size: 30, weight: 700, head: true }) + 36;
        g.fillStyle = d.col;
        g.fillRect(X + 400, Y + 186, w, 48);
        text(g, f, s, X + 418, Y + 220, { size: 30, weight: 700, head: true });
      }
      g.globalAlpha = 1;
    } else if (d.many) {
      text(g, f, d.where, X + 32, Y + 60, { size: 32, weight: 700, head: true, color: "#111" });
      d.list.slice(0, rows).forEach((c, i) => {
        const li = clamp01((a - 0.4 - i * 0.07) / 0.25);
        const y = Y + 90 + i * 64;
        g.save();
        g.globalAlpha = li;
        g.fillStyle = "#f2f2f2";
        g.fillRect(X + 32, y, W - 64, 54);
        g.fillStyle = pc(night.parties[c.winner]);
        g.fillRect(X + 32, y, 280 * li, 54);
        text(g, f, night.parties[c.winner].short, X + 50, y + 38, { size: 28, weight: 700, head: true, max: 250 });
        text(g, f, placeName(c), X + 340, y + 38, { size: 30, weight: 700, head: true, color: "#111", max: W - 600 });
        text(g, f, t("n.ev", { n: c.ev }), X + W - 56, y + 38, { size: 28, color: "#444", align: "right" });
        g.restore();
      });
    } else this.noneText(g, X + 40, Y + 90, W - 80, a, "#111");
    g.restore();
  }

  // ── the proclamation ───────────────────────────────────────────────────────
  private central(g: CanvasRenderingContext2D, card: Card, d: Data, a: number) {
    const { night, placeName } = this.sc;
    const f = this.f;
    const G = "#f2c14e";
    // rays turn behind
    g.save();
    g.globalAlpha = clamp01(a / 0.5);
    g.fillStyle = "rgba(90,5,8,0.6)";
    g.fillRect(0, 0, 1920, 1080);
    if (!this.lite) {
      g.translate(960, 520);
      g.rotate(((a % 30) / 30) * Math.PI * 2);
      for (let k = 0; k < 24; k++) {
        g.rotate(Math.PI / 12);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(-60, -1100);
        g.lineTo(60, -1100);
        g.closePath();
        g.fillStyle = "rgba(255,214,120,0.12)";
        g.fill();
      }
    }
    g.restore();
    // the scroll unrolls from its centre line
    const X = 380, W = 1160, Y = 160, H = 760;
    const u = glide(clamp01(a / 0.8));
    const h = H * u;
    const y0 = Y + (H - h) / 2;
    g.save();
    g.beginPath();
    g.rect(X - 30, y0, W + 60, h);
    g.clip();
    g.fillStyle = lin(g, 0, Y, 0, Y + H, [[0, "#b3121a"], [0.5, "#8a0c12"], [1, "#5a0709"]]);
    g.fillRect(X, Y, W, H);
    g.strokeStyle = G;
    g.lineWidth = 8;
    g.strokeRect(X + 14, Y + 14, W - 28, H - 28);
    g.lineWidth = 2;
    g.strokeRect(X + 30, Y + 30, W - 60, H - 60);
    g.fillStyle = G;
    for (const [cx, cy] of [[X + 30, Y + 30], [X + W - 30, Y + 30], [X + 30, Y + H - 30], [X + W - 30, Y + H - 30]]) star(g, cx, cy, 22);
    // the lines appear one by one
    const line = (i: number) => easeOut(clamp01((a - 0.8 - i * 0.35) / 0.4));
    g.globalAlpha = line(0);
    text(g, f, d.head, 960, Y + 120, { size: 64, weight: 900, head: true, align: "center", color: G, track: 0.1, max: W - 120, shadow: { c: "#3d0507", blur: 0, x: 3, y: 3 } });
    g.globalAlpha = 1;
    if (!d.many && d.j >= 0) {
      const pu = line(1);
      g.save();
      g.globalAlpha = pu;
      g.translate(960, Y + 300);
      g.scale(lerp(0.6, 1, pu), lerp(0.6, 1, pu));
      g.beginPath();
      g.ellipse(0, 0, 118, 138, 0, 0, Math.PI * 2);
      g.fillStyle = G;
      g.fill();
      g.beginPath();
      g.ellipse(0, 0, 106, 126, 0, 0, Math.PI * 2);
      g.fillStyle = d.col;
      g.fill();
      avatar(g, f, -100, -100, 200, night.parties[d.j], this.pics.name(d.j), this.pics.pic(d.j));
      g.restore();
      g.globalAlpha = line(2);
      text(g, f, this.sc.names.screen(d.j), 960, Y + 540, { size: 96, weight: 900, head: true, align: "center", color: "#fff3cf", max: W - 140, shadow: { c: "#3d0507", blur: 0, x: 4, y: 4 } });
      g.globalAlpha = line(3);
      text(g, f, `${d.where} · ${t("n.ev", { n: d.ev })}`, 960, Y + 610, { size: 40, weight: 700, head: true, align: "center", color: G, max: W - 140 });
      g.globalAlpha = line(4);
      text(g, f, `★ ${t(card.kind === "win" ? "nb.slogan4" : "nb.slogan3")} ★`, 960, Y + 680, { size: 34, weight: 700, head: true, align: "center", color: "#ffe2a6", max: W - 140 });
      g.globalAlpha = 1;
    } else if (d.many) {
      d.list.slice(0, 10).forEach((c, i) => {
        const li = line(1 + i * 0.4);
        const col = i % 2, row = Math.floor(i / 2);
        const x = X + 70 + col * ((W - 140) / 2 + 0), y = Y + 200 + row * 96;
        g.save();
        g.globalAlpha = li;
        g.fillStyle = "rgba(242,193,78,0.14)";
        g.fillRect(x, y, (W - 180) / 2, 76);
        g.fillStyle = pc(night.parties[c.winner]);
        g.fillRect(x, y, 12, 76);
        text(g, f, placeName(c), x + 30, y + 50, { size: 34, weight: 800, head: true, color: "#fff3cf", max: (W - 180) / 2 - 150 });
        text(g, f, fmt(c.ev), x + (W - 180) / 2 - 20, y + 50, { size: 34, weight: 800, head: true, color: G, align: "right" });
        g.restore();
      });
    } else this.noneText(g, X + 70, Y + 260, W - 140, a, "#fff3cf");
    g.restore();
    // the rollers at either end of the scroll
    for (const yy of [y0 - 14, y0 + h - 14]) {
      g.fillStyle = lin(g, 0, yy, 0, yy + 28, [[0, "#ffe7a3"], [0.5, "#b7861d"], [1, "#6a4a0c"]]);
      rr(g, X - 40, yy, W + 80, 28, 14);
      g.fill();
    }
  }

  // ── the page's pop-up ──────────────────────────────────────────────────────
  private neon(g: CanvasRenderingContext2D, card: Card, d: Data, a: number) {
    const { night, placeName } = this.sc;
    const f = this.f;
    const u = easeOut(clamp01(a / 0.3));
    g.save();
    g.globalAlpha = u;
    g.fillStyle = "rgba(0,0,0,0.4)";
    g.fillRect(0, 0, 1920, 1080);
    const W = 920, rows = d.many ? Math.min(8, d.list.length) : 0;
    const H = d.many ? 170 + rows * 56 : 380;
    g.translate(960, 540);
    g.scale(lerp(0.96, 1, u), lerp(0.96, 1, u));
    g.translate(-W / 2, -H / 2);
    g.shadowColor = "rgba(0,0,0,0.3)";
    g.shadowBlur = 40;
    g.shadowOffsetY = 12;
    rr(g, 0, 0, W, H, 12);
    g.fillStyle = "#ffffff";
    g.fill();
    g.shadowColor = "transparent";
    // header: a green pill and a close mark
    const pw = measure(g, f, `✓ ${d.head}`, { size: 18, weight: 700 }) + 30;
    rr(g, 32, 30, pw, 34, 17);
    g.fillStyle = d.none ? "#9e9e9e" : "#2e7d32";
    g.fill();
    text(g, f, `✓ ${d.head}`, 47, 53, { size: 18, weight: 700 });
    text(g, f, "×", W - 34, 58, { size: 34, color: "#888", align: "right" });
    g.fillStyle = "#e6e6e6";
    g.fillRect(32, 86, W - 64, 1);
    if (!d.many && d.j >= 0) {
      avatar(g, f, 32, 120, 150, night.parties[d.j], this.pics.name(d.j), this.pics.pic(d.j));
      text(g, f, this.sc.names.screen(d.j), 210, 180, { size: 50, weight: 700, head: true, color: "#121212", max: W - 250 });
      text(g, f, night.parties[d.j].name, 210, 220, { size: 22, color: "#5a5a5a", max: W - 250 });
      text(g, f, `${d.where} · ${t("n.ev", { n: d.ev })}`, 210, 262, { size: 22, weight: 700, color: pc(night.parties[d.j]), max: W - 250 });
      if (card.kind === "win") text(g, f, t("nb.presWinSub", { x: night.finalEV[d.j] }), 32, 330, { size: 24, weight: 700, color: "#121212", max: W - 64 });
      else if (d.flip) text(g, f, t("nb.flipTag"), 32, 330, { size: 22, weight: 700, color: "#c62828", max: W - 64 });
    } else if (d.many) {
      text(g, f, d.where, 32, 130, { size: 22, weight: 700, color: "#121212" });
      d.list.slice(0, rows).forEach((c, i) => {
        const y = 150 + i * 56;
        g.fillStyle = i % 2 ? "#ffffff" : "#f7f7f7";
        g.fillRect(32, y, W - 64, 52);
        g.fillStyle = pc(night.parties[c.winner]);
        g.fillRect(46, y + 18, 16, 16);
        text(g, f, placeName(c), 76, y + 34, { size: 20, weight: 700, color: "#121212", max: W - 360 });
        text(g, f, `${this.sc.names.screen(c.winner)} ✓`, W - 160, y + 34, { size: 18, color: "#2e7d32", align: "right", max: 300 });
        text(g, f, fmt(c.ev), W - 48, y + 34, { size: 20, weight: 700, color: "#121212", align: "right" });
      });
    } else this.noneText(g, 32, 150, W - 64, 99, "#121212");
    g.restore();
  }

  private noneText(g: CanvasRenderingContext2D, x: number, y: number, w: number, a: number, color = "#ffffff") {
    const f = this.f;
    const { night } = this.sc;
    g.save();
    g.globalAlpha = easeOut(clamp01((a - 0.5) / 0.4));
    const ls = wrap(g, f, t("nb.noMajority", { m: night.majority }), w, { size: 70, weight: 900, head: true });
    ls.slice(0, 2).forEach((l, i) => text(g, f, l, x, y + 70 + i * 78, { size: 70, weight: 900, head: true, color }));
    text(g, f, t("nb.noMajoritySub"), x, y + 70 + Math.min(2, ls.length) * 78 + 20, { size: 32, color: color === "#ffffff" ? "#f0f2f8" : alpha(color, 0.8), max: w });
    g.restore();
    void mix;
  }
}

function star(g: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const q = i % 2 ? r * 0.45 : r;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    if (i) g.lineTo(cx + Math.cos(ang) * q, cy + Math.sin(ang) * q);
    else g.moveTo(cx + Math.cos(ang) * q, cy + Math.sin(ang) * q);
  }
  g.closePath();
  g.fill();
}
