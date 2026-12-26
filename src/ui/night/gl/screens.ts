// What is on the studio's screens: the video wall behind the desk, the touch wall, the desk's own strip. Drawn on
// ordinary canvases in the look's colours and hung in the set as textures.
import { num, pct, t } from "../../../i18n/core.ts";
import type { ContestNow } from "../../../engine/night.ts";
import { leadPair } from "../../nightScript.ts";
import type { Plan, Scene } from "../plan.ts";
import { DARK_MAP, drawNation, drawState } from "../maps.ts";
import { alpha, avatar, lin, mix, pc, picture, measure, rad, rr, text, type Fonts, type TextOpt } from "../cv/draw.ts";
import type { Pictures } from "../cv/studio.ts";

export interface Palette {
  /** the set's two colours of light, the floor and walls */
  key: string;
  second: string;
  dark: string;
  deep: string;
  ink: string;
  light: boolean;
}

/** one line that always fits: as big as asked, or smaller */
function fit(g: CanvasRenderingContext2D, f: Fonts, s: string, x: number, y: number, o: TextOpt & { max: number }) {
  const w = measure(g, f, s, o);
  const k = Math.min(1, o.max / w);
  text(g, f, s, x, y - (o.size * (1 - k)) * 0.3, { ...o, size: o.size * k, max: undefined });
}

export class Screens {
  constructor(private sc: Scene, private f: Fonts, private pics: Pictures, private pal: Palette) {}

  /** the wall behind the desk: the two leaders at the sides, the show's name between them */
  back(g: CanvasRenderingContext2D, W: number, H: number, p: Plan) {
    const { night, names, look } = this.sc;
    const P = this.pal, f = this.f;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    const [A, B] = leadPair(night);
    const side = (j: number, right: boolean) => {
      const col = pc(night.parties[j]);
      const won = p.now.won && night.winner === j;
      const x0 = right ? W * 0.665 : W * 0.075, w = W * 0.26, y0 = H * 0.13, h = H * 0.7;
      g.save();
      g.beginPath();
      g.moveTo(x0 + (right ? 0 : 0), y0);
      g.lineTo(x0 + w, y0);
      g.lineTo(x0 + w - (right ? 0 : h * 0.18), y0 + h);
      g.lineTo(x0 + (right ? h * 0.18 : 0), y0 + h);
      g.closePath();
      g.clip();
      g.fillStyle = lin(g, x0, y0, x0 + w, y0 + h, [[0, mix(col, "#000000", 0.18)], [1, mix(col, "#000000", 0.66)]]);
      g.fillRect(x0, y0, w, h);
      g.fillStyle = "rgba(255,255,255,.07)";
      for (let i = -4; i < 14; i++) {
        g.beginPath();
        const q = x0 + i * 60;
        g.moveTo(q, y0 + h);
        g.lineTo(q + 150, y0);
        g.lineTo(q + 176, y0);
        g.lineTo(q + 26, y0 + h);
        g.fill();
      }
      const s = h * 0.92;
      const im = picture(this.pics.pic(j));
      const px = right ? x0 + w - s * 0.86 : x0 - s * 0.02;
      if (im) {
        const k = Math.max(s / im.naturalWidth, s / im.naturalHeight);
        g.save();
        const gr = g.createLinearGradient(px, 0, px + s, 0);
        void gr;
        g.beginPath();
        g.rect(px, y0 + h - s, s, s);
        g.clip();
        g.drawImage(im, px + s / 2 - (im.naturalWidth * k) / 2, y0 + h - s, im.naturalWidth * k, im.naturalHeight * k);
        g.fillStyle = right ? lin(g, px, 0, px + s * 0.4, 0, [[0, mix(col, "#000", 0.45)], [1, alpha(mix(col, "#000", 0.45), 0)]]) : lin(g, px + s, 0, px + s * 0.6, 0, [[0, mix(col, "#000", 0.45)], [1, alpha(mix(col, "#000", 0.45), 0)]]);
        g.fillRect(px, y0 + h - s, s, s);
        g.restore();
      } else avatar(g, f, px + s * 0.14, y0 + h * 0.14, h * 0.72, night.parties[j], this.pics.name(j));
      const tx = right ? x0 + w * 0.36 : x0 + w * 0.63;
      text(g, f, num(p.now.ev[j], 0), tx, y0 + h * 0.62, { size: h * 0.6, weight: 700, head: true, align: "center", color: "#fff", max: w * 0.5, shadow: { c: "rgba(0,0,0,.55)", blur: 18, y: 6 } });
      fit(g, f, names.screen(j).split(" ").pop() ?? "", tx, y0 + h * 0.85, { size: h * 0.15, weight: 700, head: true, upper: true, align: "center", color: "#fff", max: w * 0.5 });
      g.restore();
      g.fillStyle = won ? "#ffffff" : col;
      g.fillRect(x0, y0 + h + 6, w, won ? 16 : 9);
    };
    side(A, false);
    side(B, true);
    const logo = this.pics.logo ? picture(this.pics.logo) : null;
    const cx = W * 0.5;
    if (logo) {
      const k = Math.min((W * 0.26) / logo.naturalWidth, (H * 0.4) / logo.naturalHeight);
      g.drawImage(logo, cx - (logo.naturalWidth * k) / 2, H * 0.4 - (logo.naturalHeight * k) / 2, logo.naturalWidth * k, logo.naturalHeight * k);
    } else {
      fit(g, f, t("nb.show"), cx, H * 0.62, { size: H * 0.33, weight: 700, head: true, upper: true, italic: look.italic, align: "center", color: P.ink, max: W * 0.3, shadow: { c: P.key, blur: 34 } });
    }
  }

  /** the strip round the front of the desk */
  desk(g: CanvasRenderingContext2D, W: number, H: number) {
    const P = this.pal, f = this.f;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = lin(g, 0, 0, 0, H, [[0, P.dark], [1, P.deep]]);
    g.fillRect(0, 0, W, H);
    const name = t("nb.network");
    if (this.sc.look.id === "alert") {
      // chevrons in red and white, pointing in from both ends
      for (const s of [-1, 1])
        for (let i = 0; i < 6; i++) {
          const w = 74, x = W / 2 + s * (W * 0.5 - i * w * 1.05), d = H * 0.42 * -s;
          g.fillStyle = i % 2 ? "#f4f6fb" : "#d71920";
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x - s * w, 0);
          g.lineTo(x - s * w + d, H / 2);
          g.lineTo(x - s * w, H);
          g.lineTo(x, H);
          g.lineTo(x + d, H / 2);
          g.fill();
        }
      fit(g, f, name, W / 2, H * 0.67, { size: H * 0.55, weight: 700, head: true, upper: true, italic: true, align: "center", color: "#fff", max: W * 0.46, shadow: { c: "#000", blur: 0, x: 5, y: 5 } });
      g.fillStyle = "#dfe5ee";
      g.fillRect(0, 0, W, H * 0.05);
      g.fillRect(0, H * 0.94, W, H * 0.06);
      return;
    }
    for (const [x, big] of [[W * 0.5, true], [W * 0.14, false], [W * 0.86, false]] as const)
      fit(g, f, big ? name : t("nb.show"), x, H * 0.66, { size: H * (big ? 0.5 : 0.3), weight: 700, head: true, upper: true, italic: this.sc.look.italic, align: "center", color: P.ink, max: W * (big ? 0.42 : 0.2), shadow: { c: P.key, blur: big ? 26 : 12 } });
    g.fillStyle = P.key;
    g.fillRect(0, H * 0.95, W, H * 0.05);
    g.fillStyle = P.second;
    g.fillRect(0, 0, W, H * 0.035);
  }

  /** the touch wall: one race, county by county */
  wall(g: CanvasRenderingContext2D, W: number, H: number, p: Plan, x: ContestNow | null, pen = 0) {
    const { night, names, placeName, counties, settings, look, flipped } = this.sc;
    const P = this.pal, f = this.f;
    const light = P.light;
    const ink = light ? "#14161c" : "#ffffff", soft = light ? "#5a6070" : "rgba(255,255,255,.72)";
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = light ? lin(g, 0, 0, W, H, [[0, "#ffffff"], [1, "#dfe5ef"]]) : lin(g, 0, 0, W, H, [[0, mix(P.dark, "#ffffff", 0.07)], [1, P.deep]]);
    g.fillRect(0, 0, W, H);
    g.fillStyle = rad(g, W * 0.68, H * 0.5, W * 0.45, [[0, alpha(this.sc.look.id === "alert" ? "#4a86ff" : P.key, light ? 0.12 : 0.26)], [1, alpha(P.key, 0)]]);
    g.fillRect(0, 0, W, H);
    g.strokeStyle = light ? "rgba(0,0,0,.05)" : "rgba(255,255,255,.045)";
    g.lineWidth = 2;
    for (let i = 0; i < W; i += 80) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i, H);
      g.stroke();
    }
    if (!x) {
      // nothing counted yet: the whole map, waiting
      this.state ??= document.createElement("canvas");
      this.state.width = Math.round(W * 0.8);
      this.state.height = Math.round(H * 0.76);
      drawNation(this.state.getContext("2d")!, this.state.width, this.state.height, night, p.now, counties, settings, { ...DARK_MAP, open: mix(this.sc.look.id === "alert" ? "#4a7dff" : P.key, P.deep, 0.62), line: alpha(ink, 0.55), line2: "rgba(0,0,0,0)" });
      g.fillStyle = P.key;
      g.fillRect(0, 0, W, 14);
      fit(g, f, t("nb.show"), 60, 124, { size: 92, weight: 700, head: true, upper: true, italic: look.italic, color: ink, max: W * 0.6 });
      g.drawImage(this.state, W * 0.1, H * 0.2);
      return;
    }
    const place = placeName(x.c);
    // the header
    g.fillStyle = P.key;
    g.fillRect(0, 0, W, 14);
    fit(g, f, place, 60, 138, { size: 112, weight: 700, head: true, upper: true, italic: look.italic, color: ink, max: W * 0.56 });
    text(g, f, t("n.ev", { n: x.c.ev }), 62, 196, { size: 40, weight: 600, head: true, color: soft });
    const called = x.status === "called" && x.c.winner >= 0;
    const status = called ? t("nb.projected") : x.status === "close" ? t("nb.tooClose") : x.status === "open" ? t("nb.legendOpen") : t("nb.tooEarly");
    // the count so far
    const share = t("nb.in", { p: pct(x.r * 100, 0) });
    text(g, f, share, W - 60, 118, { size: 70, weight: 700, head: true, align: "right", color: ink });
    g.fillStyle = light ? "rgba(0,0,0,.12)" : "rgba(255,255,255,.16)";
    rr(g, W - 460, 142, 400, 14, 7);
    g.fill();
    g.fillStyle = light ? "#14161c" : "#ffffff";
    rr(g, W - 460, 142, Math.max(14, 400 * x.r), 14, 7);
    g.fill();
    const chip = called ? pc(night.parties[x.c.winner]) : x.status === "close" ? "#ffd23f" : light ? "#e3e8f2" : "rgba(255,255,255,.14)";
    g.fillStyle = chip;
    rr(g, W - 460, 176, 400, 52, look.round ? 10 : 0);
    g.fill();
    fit(g, f, called && flipped(x.c) ? t("nb.flipTag") : status, W - 260, 213, { size: 32, weight: 700, head: true, upper: true, align: "center", max: 370, color: called ? "#fff" : x.status === "close" ? "#1a1400" : ink });
    // the candidates
    const order = x.shares.map((v, j) => ({ v, j })).filter((q) => q.v > 0 || x.r === 0).sort((a, b) => b.v - a.v).slice(0, x.r > 0 ? 4 : 0);
    const rowH = Math.min(176, (H - 330) / Math.max(1, order.length));
    order.forEach(({ v, j }, i) => {
      const y = 270 + i * rowH;
      const party = night.parties[j], col = pc(party);
      const h = rowH - 18, w = W * 0.47;
      const big = i < 2;
      g.fillStyle = light ? "rgba(255,255,255,.9)" : "rgba(0,0,0,.34)";
      rr(g, 60, y, w, h, look.round * 2);
      g.fill();
      g.save();
      rr(g, 60, y, w, h, look.round * 2);
      g.clip();
      g.fillStyle = lin(g, 60, 0, 60 + w, 0, [[0, col], [1, mix(col, "#000000", 0.35)]]);
      g.globalAlpha = i === 0 ? 1 : 0.62;
      g.fillRect(60, y, w * Math.max(0.02, v), h);
      g.restore();
      const s = h * 0.84;
      avatar(g, f, 76, y + (h - s) / 2, s, party, this.pics.name(j), this.pics.pic(j));
      text(g, f, names.screen(j), 96 + s, y + h * (big ? 0.52 : 0.6), { size: big ? 48 : 36, weight: 700, head: true, color: ink, max: w * 0.4, shadow: light ? { c: "rgba(255,255,255,.9)", blur: 10 } : { c: "rgba(0,0,0,.6)", blur: 8 } });
      if (big) text(g, f, num(Math.round(v * x.r * x.c.turnout), 0), 96 + s, y + h * 0.84, { size: 30, weight: 500, color: light ? "#30343e" : "rgba(255,255,255,.85)" });
      text(g, f, pct(v * 100, 1), 60 + w - 22, y + h * 0.66, { size: big ? 80 : 50, weight: 700, head: true, align: "right", color: ink });
    });
    if (!order.length) text(g, f, x.status === "open" ? t("nb.legendOpen") : t("nb.waitingFirst"), 62, 330, { size: 40, weight: 500, color: soft, max: W * 0.46 });
    // its map
    const mw = Math.round(W * 0.42), mh = H - 280;
    this.state ??= document.createElement("canvas");
    if (this.state.width !== mw || this.state.height !== mh) {
      this.state.width = mw;
      this.state.height = mh;
    }
    drawState(this.state.getContext("2d")!, mw, mh, x.c.place, night, x.r, called ? x.c.winner : -1, counties, settings);
    g.save();
    if (!light) {
      g.shadowColor = alpha(P.key, 0.8);
      g.shadowBlur = 40;
    } else {
      g.shadowColor = "rgba(10,20,50,.35)";
      g.shadowBlur = 22;
      g.shadowOffsetY = 10;
    }
    g.drawImage(this.state, W * 0.55, 250);
    g.restore();
    if (pen > 0 && order.length) {
      // drawn by hand on the glass: round the leader's share, then an arrow to the map
      g.save();
      g.strokeStyle = "#ffe03a";
      g.lineWidth = 9;
      g.lineCap = g.lineJoin = "round";
      g.shadowColor = "rgba(0,0,0,.5)";
      g.shadowBlur = 8;
      const cx = 60 + W * 0.47 - 110, cy = 270 + (rowH - 18) / 2;
      const loop = Math.min(1, pen / 0.6), arrow = Math.max(0, (pen - 0.6) / 0.4);
      g.beginPath();
      for (let i = 0; i <= 60 * loop; i++) {
        const q = (i / 60) * Math.PI * 2.25 - 2.4;
        const k = 1 + 0.07 * Math.sin(i * 0.21) + i * 0.0012;
        g.lineTo(cx + Math.cos(q) * 142 * k, cy + Math.sin(q) * 62 * k);
      }
      g.stroke();
      if (arrow > 0) {
        const x0 = cx + 165, y0 = cy + 14, x1 = W * 0.61, y1 = H * 0.5;
        const at = (u: number): [number, number] => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u - 90 * Math.sin(u * Math.PI)];
        g.beginPath();
        for (let i = 0; i <= 24 * arrow; i++) g.lineTo(...at(i / 24));
        g.stroke();
        if (arrow >= 1) {
          g.beginPath();
          g.moveTo(x1 - 44, y1 - 8);
          g.lineTo(x1, y1);
          g.lineTo(x1 - 4, y1 - 46);
          g.stroke();
        }
      }
      g.restore();
    }
  }
  private state: HTMLCanvasElement | null = null;
}
