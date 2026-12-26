// The graphics that make two of the networks themselves. Studio works like a US network's decision night: tilted
// panels with the race on tabs over a "projected winner" banner, and a camera of his own on the man at the wall.
// Alert Desk works like a cable channel's democracy night: a tote board down the side, chrome, flags and alerts.
// The rest of the package, which every network shares, is gfx.ts.
import { fmt, isLatin, pct, shownName, t, type Key } from "../../../i18n/core.ts";
import type { Contest } from "../../../engine/night.ts";
import { leadPair, type Card, type Moment } from "../../nightScript.ts";
import { member } from "../cast.ts";
import { BIG, type Plan, type Scene } from "../plan.ts";
import type { Stage } from "../gl/stage.ts";
import { lin, measure, mix, pc, picture, rad, text, type Fonts, type TextOpt } from "./draw.ts";
import { theoHead } from "./people.ts";
import { personPhoto, type Pictures } from "./studio.ts";

type G = CanvasRenderingContext2D;
export interface Kit {
  sc: Scene;
  f: Fonts;
  pics: Pictures;
  lite: boolean;
  reduced: boolean;
  X0: number;
  room: number;
  mid: number;
  age: (key: string, now: number) => number;
  roll: (key: string, v: number, now: number) => number;
  line: (g: G, s: string, x: number, y: number, o: TextOpt & { max: number }) => number;
  face: (g: G, j: number, x: number, y: number, s: number, square?: boolean) => void;
  check: (g: G, x: number, y: number, r: number, u?: number) => void;
  solid: (g: G, place: string, c: string, x: number, y: number, size: number, u: number) => void;
  stamp: (k: Moment["kind"]) => Key | null;
}
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const out = (u: number) => 1 - (1 - clamp(u)) ** 4;
const pop = (u: number) => ((u = clamp(u)), 1 + 2.3 * (u - 1) ** 3 + 1.3 * (u - 1) ** 2);

/** first name and last, for setting one small and one huge */
function parts(k: Kit, j: number): [string, string] {
  const n = k.sc.names.screen(j);
  const w = n.trim().split(/\s+/);
  return isLatin() || w.length < 2 ? ["", n] : [w.slice(0, -1).join(" "), w[w.length - 1]];
}
function star(g: G, x: number, y: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const q = i % 2 ? r * 0.45 : r, a = -Math.PI / 2 + (i * Math.PI) / 5;
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.closePath();
  g.fill();
}
/** the news a card carries besides who won: a flip, an upset, a landslide */
const hot = (k: Kit, p: Plan): string | null => {
  const key = p.moment && p.moment.kind !== "first" && p.moment.kind !== "win" ? k.stamp(p.moment.kind) : null;
  return key ? t(key) : null;
};
const evOf = (p: Plan, card: Card, list: Contest[], j: number) => (card.kind === "win" && j >= 0 ? p.now.ev[j] : list.reduce((a, c) => a + c.ev, 0));

// ── Studio ───────────────────────────────────────────────────────────────────
/** a call, on a panel hung at a tilt: tabs, banner, the winner, the network's strip */
export function decisionCard(g: G, k: Kit, p: Plan, card: Card, list: Contest[], j: number, u: number) {
  const { sc, f } = k;
  const { night, accent, names, placeName } = sc;
  const many = card.kind === "calls" && list.length > 1;
  const win = card.kind === "win" && j >= 0;
  const col = j >= 0 ? pc(night.parties[j]) : "#3a4256";
  const W = 1330, H = 372;
  g.save();
  g.translate(k.mid - (many ? 0 : 40), 538);
  // the whole panel leans, like a sheet hung in the studio
  const sway = k.reduced ? 0 : (1 - out(u * 0.8)) * 0.12;
  g.transform(1, -0.052 - sway, 0.03, 1, 0, 0);
  g.translate(-W / 2, -H / 2);
  /** each strip swings in from its own side */
  const strip = (i: number, y: number, h: number, draw: () => void) => {
    const q = k.reduced ? 1 : out((u - i * 0.09) * 1.7);
    if (q <= 0) return;
    g.save();
    g.globalAlpha *= clamp(q * 1.6);
    g.translate((1 - q) * (i % 2 ? 520 : -520), y + h / 2);
    g.scale(1, 0.25 + 0.75 * q);
    g.translate(0, -h / 2);
    draw();
    g.restore();
  };
  const shade = () => {
    if (k.lite) return;
    g.shadowColor = "rgba(0,0,0,.55)";
    g.shadowBlur = 34;
    g.shadowOffsetY = 16;
  };
  // the body
  strip(2, 0, H, () => {
    g.save();
    shade();
    g.fillStyle = mix(col, "#000000", 0.4);
    g.fillRect(0, 0, W, H);
    g.restore();
    const cols = many ? [...new Set(list.map((c) => c.winner))].filter((q) => q >= 0).sort((a, b) => list.filter((c) => c.winner === b).reduce((s, c) => s + c.ev, 0) - list.filter((c) => c.winner === a).reduce((s, c) => s + c.ev, 0)).slice(0, 3) : [j];
    const lanes = cols.map((q) => (many ? Math.max(1, Math.ceil(list.filter((c) => c.winner === q).length / 4)) : 1));
    const all = lanes.reduce((a, b) => a + b, 0);
    let x = 0;
    cols.forEach((q, n) => {
      const c = q >= 0 ? pc(night.parties[q]) : "#3a4256";
      const w = (W * lanes[n]) / all;
      g.save();
      g.beginPath();
      g.rect(x, 0, w, H);
      g.clip();
      g.fillStyle = lin(g, x, 0, x + w, H, [[0, mix(c, "#ffffff", 0.1)], [0.6, c], [1, mix(c, "#000000", 0.5)]]);
      g.fillRect(x, 0, w, H);
      g.fillStyle = "rgba(255,255,255,.05)";
      for (let i = -8; i < 40; i++) {
        g.beginPath();
        g.moveTo(x + i * 46, H);
        g.lineTo(x + i * 46 + 260, 0);
        g.lineTo(x + i * 46 + 280, 0);
        g.lineTo(x + i * 46 + 20, H);
        g.fill();
      }
      if (many) {
        const mine = list.filter((z) => z.winner === q);
        k.face(g, q, x + 22, 16, 96);
        k.line(g, names.screen(q), x + 136, 62, { size: 52, weight: 700, head: true, upper: true, max: w - 160 });
        k.line(g, t("n.ev", { n: mine.reduce((s, z) => s + z.ev, 0) }), x + 136, 102, { size: 32, weight: 600, max: w - 160 });
        const lw = (w - 32 - (lanes[n] - 1) * 10) / lanes[n];
        mine.slice(0, lanes[n] * 4).forEach((z, i) => {
          const v = k.reduced ? 1 : out((u - 0.35 - i * 0.04) * 2);
          const lx = x + 16 + Math.floor(i / 4) * (lw + 10), ly = 130 + (i % 4) * 58;
          g.save();
          g.globalAlpha *= v;
          g.fillStyle = "rgba(0,0,0,.42)";
          g.fillRect(lx, ly, lw, 50);
          g.fillStyle = "#ffffff";
          g.fillRect(lx, ly, 7, 50);
          k.line(g, placeName(z), lx + 24, ly + 38, { size: 36, weight: 700, head: true, upper: true, max: lw - 104, color: sc.flipped(z) ? "#ffd23f" : "#ffffff" });
          text(g, f, fmt(z.ev), lx + lw - 14, ly + 38, { size: 36, weight: 700, head: true, align: "right" });
          g.restore();
        });
        if (n) {
          g.fillStyle = "rgba(255,255,255,.75)";
          g.fillRect(x, 0, 4, H);
        }
      } else if (q >= 0) {
        // the state it's about, standing up behind the name
        if (list[0] && !win) {
          g.save();
          g.globalAlpha *= 0.55;
          k.solid(g, list[0].place, mix(c, "#ffffff", 0.28), W * 0.655, H * 0.52, 330, (u - 0.25) * 1.4);
          g.restore();
        }
        const [first, last] = parts(k, q);
        if (first) k.line(g, first, 44, 86, { size: 74, weight: 600, head: true, upper: true, max: W * 0.55 });
        k.line(g, last, 40, first ? 254 : 220, { size: 190, weight: 700, head: true, upper: true, max: W * 0.62, shadow: { c: "rgba(0,0,0,.45)", blur: k.lite ? 0 : 14, y: 6 } });
        const tag = win ? t("nb.presWinSub", { x: p.now.ev[q] }) : sc.flipped(list[0]) ? t("nb.flipTag") : night.parties[q].name;
        const tw = Math.min(W * 0.55, measure(g, f, tag, { size: 36, weight: 700, head: true, upper: true }) + 44);
        g.fillStyle = "rgba(4,8,22,.88)";
        g.fillRect(44, 290, tw, 56);
        k.line(g, tag, 44 + tw / 2, 332, { size: 36, weight: 700, head: true, upper: true, align: "center", max: tw - 24, color: sc.flipped(list[0] ?? ({ place: "" } as Contest)) && !win ? "#ffd23f" : "#ffffff" });
        const now = list[0] && p.now.contests.find((z) => z.c.id === list[0].id);
        if (now && now.r > 0 && !win) k.line(g, `${pct(now.shares[q] * 100, 1)}  ·  ${t("nb.in", { p: pct(now.r * 100, 0) })}`, 44 + tw + 26, 331, { size: 36, weight: 600, head: true, max: W * 0.62 - tw });
      } else {
        k.line(g, t("nb.noMajority", { m: night.majority }), 44, 180, { size: 130, weight: 700, head: true, upper: true, max: W - 90 });
        k.line(g, t("nb.noMajoritySub"), 46, 280, { size: 58, weight: 600, max: W - 90 });
      }
      g.restore();
      x += w;
    });
  });
  // the banner over it
  const news = hot(k, p);
  strip(1, -100, 100, () => {
    g.save();
    shade();
    g.fillStyle = lin(g, 0, 0, 0, 100, [[0, mix(accent, "#ffffff", 0.45)], [0.5, accent], [1, mix(accent, "#000000", 0.18)]]);
    g.fillRect(-18, 0, W + 36, 100);
    g.restore();
    // (the portrait stands in front of the right-hand end)
    const edge = many || j < 0 ? W + 18 : W - 418;
    const nw = news ? Math.min(480, measure(g, f, news, { size: 62, weight: 700, head: true, upper: true, italic: true }) + 80) : 0;
    k.line(g, card.kind === "calls" ? t(many ? "nb.projWinners" : "nb.projWinner") : t(win ? "nb.sWin" : "nb.sHouse"), 26, 78, { size: 82, weight: 700, head: true, upper: true, color: "#08132f", max: edge - nw - 60 });
    if (news) {
      g.fillStyle = "#e5252a";
      g.beginPath();
      g.moveTo(edge - nw + 26, 0);
      g.lineTo(edge + (edge > W ? 0 : 26), 0);
      g.lineTo(edge, 100);
      g.lineTo(edge - nw, 100);
      g.fill();
      k.line(g, news, edge + 10 - nw / 2, 74, { size: 62, weight: 700, head: true, upper: true, italic: true, align: "center", max: nw - 60 });
    }
  });
  // the tabs along the top: the office, the place, what it's worth
  strip(0, -170, 70, () => {
    let x = 0;
    const tab = (s: string, bg: [string, string], ink: string, size: number, max: number) => {
      const w = Math.min(max, measure(g, f, s, { size, weight: 700, head: true, upper: true }) + 52);
      g.fillStyle = lin(g, 0, 0, 0, 70, [[0, bg[0]], [1, bg[1]]]);
      g.fillRect(x, 0, w, 70);
      k.line(g, s, x + w / 2, 52, { size, weight: 700, head: true, upper: true, align: "center", color: ink, max: w - 30 });
      x += w;
    };
    tab(`★ ${t("nb.office")}`, ["#ffffff", "#dfe6f6"], "#0d1a3a", 46, 420);
    tab(card.kind !== "calls" ? sc.title : many ? sc.stamp(card.t) : placeName(list[0]), ["#2f5fd0", "#0f2a78"], "#ffffff", 50, 560);
    tab(t("n.ev", { n: evOf(p, card, list, j) }), ["#0b1d4f", "#071335"], "#bcd3ff", 36, 340);
  });
  // the network's strip along the foot
  strip(3, H, 60, () => {
    g.fillStyle = lin(g, 0, 0, 0, 60, [[0, "#ffffff"], [1, "#cfdaf3"]]);
    g.fillRect(-18, 0, W + 36, 60);
    g.save();
    g.beginPath();
    g.rect(-18, 0, W + 36, 60);
    g.clip();
    const a = t("nb.network"), b = t("nb.show");
    const o: TextOpt = { size: 34, weight: 700, head: true, upper: true, color: "#0d1a3a" };
    const wa = measure(g, f, a, o), wb = measure(g, f, b, { ...o, weight: 600 });
    const step = wa + wb + 130;
    for (let x = -((k.reduced ? 0 : u * 60) % step) - 20; x < W + 40; x += step) {
      g.fillStyle = "#e5252a";
      star(g, x + 20, 30, 14);
      text(g, f, a, x + 46, 43, o);
      text(g, f, b, x + 72 + wa, 43, { ...o, weight: 600, color: "#2a55c0" });
    }
    g.restore();
  });
  // the portrait, breaking out of the panel, with its tick
  if (!many && j >= 0) {
    const R = 218, x = W - 178, y = H * 0.4;
    const v = k.reduced ? 1 : pop((u - 0.22) * 2);
    if (u > 0.22 || k.reduced) {
      g.save();
      g.translate(x, y);
      g.scale(Math.max(0.01, v), Math.max(0.01, v));
      g.save();
      shade();
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(0, 0, R + 16, 0, 7);
      g.fill();
      g.restore();
      g.fillStyle = col;
      g.beginPath();
      g.arc(0, 0, R + 9, 0, 7);
      g.fill();
      g.fillStyle = rad(g, 0, -40, R * 1.3, [[0, "#ffffff"], [1, "#b9c7e6"]]);
      g.beginPath();
      g.arc(0, 0, R, 0, 7);
      g.fill();
      k.face(g, j, -R, -R, R * 2);
      g.restore();
      const c = k.reduced ? 1 : (u - 0.5) * 2.4;
      if (c > 0) {
        const q = Math.max(0.01, pop(c));
        g.save();
        g.translate(x - R * 0.72, y + R * 0.74);
        g.scale(q, q);
        g.fillStyle = "#ffffff";
        g.beginPath();
        g.arc(0, 0, 64, 0, 7);
        g.fill();
        g.fillStyle = lin(g, 0, -56, 0, 56, [[0, "#fff3a0"], [0.5, "#ffd23f"], [1, "#dba200"]]);
        g.beginPath();
        g.arc(0, 0, 56, 0, 7);
        g.fill();
        g.fillStyle = "#0d2a6e";
        k.check(g, 0, 2, 38, c);
        g.restore();
      }
    }
  }
  g.restore();
}

/** The camera that never leaves the host at the wall, in its own frame: sleeves, screen glare and coffee. */
export function hostCam(g: G, k: Kit, p: Plan, now: number, stage: Stage | null) {
  const { sc, f } = k;
  const enter = k.age("camOn", now);
  const e = pop(enter / 0.5);
  const big = !!p.moment && BIG.has(p.moment.kind);
  const a = big ? k.age(`cam${p.moment!.start}`, now) : 9;
  const jolt = big && a < 1.2 && !k.reduced ? Math.sin(a * 26) * (1.2 - a) : 0;
  const W = 392, H = 392;
  g.save();
  g.globalAlpha = clamp(enter * 4);
  g.translate(1872 - W / 2, 186 + H / 2);
  g.rotate(((2.4 - 9 * (1 - e) + jolt * 4) * Math.PI) / 180);
  g.scale(Math.max(0.05, e), Math.max(0.05, e));
  g.translate(-W / 2, -H / 2);
  g.save();
  if (!k.lite) {
    g.shadowColor = "rgba(0,0,0,.6)";
    g.shadowBlur = 30;
    g.shadowOffsetY = 14;
  }
  g.fillStyle = lin(g, 0, 0, 0, H, [[0, mix(sc.accent, "#ffffff", 0.4)], [1, sc.accent]]);
  g.fillRect(0, 0, W, H);
  g.restore();
  k.line(g, `★ ${t("nv.cam", { name: shownName(member(sc.look.id, 1).name.split(" ")[0]) })} ★`, W / 2, 41, { size: 34, weight: 700, head: true, upper: true, align: "center", color: "#08132f", max: W - 30 });
  const view = stage?.hostCam(now, { shake: Math.abs(jolt) }) ?? null;
  g.save();
  g.beginPath();
  g.rect(10, 54, W - 20, 290);
  g.clip();
  if (view) g.drawImage(view.canvas, 0, view.canvas.height - view.h, view.w, view.h, 10, 54, W - 20, 290);
  else flatHost(g, k, p, now);
  // a hand-held camera's corners
  g.strokeStyle = "rgba(255,255,255,.75)";
  g.lineWidth = 3;
  for (const [x, y, sx, sy] of [[26, 70, 1, 1], [W - 26, 70, -1, 1], [26, 328, 1, -1], [W - 26, 328, -1, -1]]) {
    g.beginPath();
    g.moveTo(x, y + sy * 26);
    g.lineTo(x, y);
    g.lineTo(x + sx * 26, y);
    g.stroke();
  }
  g.restore();
  if (Math.floor(now) % 2 === 0 || k.reduced) text(g, f, "● REC", 40, 100, { size: 24, weight: 700, color: "#ff3b3b", shadow: { c: "#000", blur: 6 } });
  g.fillStyle = "#0a1024";
  g.fillRect(10, 344, W - 20, 38);
  k.line(g, `☕ ${t("nb.coffee", { n: 1 + Math.floor(p.minute / 50) })}`, 24, 372, { size: 26, weight: 600, color: "#ffe2a6", max: W - 60 });
  g.restore();
}
/** the same view without the 3D studio */
function flatHost(g: G, k: Kit, p: Plan, now: number) {
  g.save();
  g.fillStyle = rad(g, 196, 140, 260, [[0, "#2c3d6c"], [0.7, "#0b1020"]]);
  g.fillRect(10, 54, 372, 290);
  g.translate(196, 188);
  const talk = p.speaker === 1;
  const fig = personPhoto(k.pics, 1, "figure");
  if (fig) {
    const s = Math.max(372 / fig.naturalWidth, 290 / (fig.naturalHeight * 0.55));
    g.drawImage(fig, (-fig.naturalWidth * s) / 2, -140, fig.naturalWidth * s, fig.naturalHeight * s);
  } else {
    const shock = p.theoPose === "shock" || p.theoPose === "faint";
    g.scale(1.115, 1.115);
    theoHead(g, { talk: talk && !shock ? 0.5 - 0.5 * Math.cos(now * 18) : -1, mouth: shock ? "o" : p.theoPose === "cheer" ? "smile" : "talk", sweat: p.theoPose === "sweat" || shock ? now : -1, brows: shock ? 9 : 0, blink: now % 5.5 > 5.3 ? 0.12 : 1 }, () => {}, personPhoto(k.pics, 1, "head"), member(k.sc.look.id, 1));
  }
  g.restore();
}

// ── Alert Desk ───────────────────────────────────────────────────────────────
const RED: [number, string][] = [[0, "#ff4d55"], [0.5, "#d71920"], [1, "#8d0d12"]];
const RED2: [number, string][] = [[0, "#d8222a"], [0.5, "#a81118"], [1, "#64080b"]];
const CHROME: [number, string][] = [[0, "#ffffff"], [0.14, "#98a4bb"], [0.5, "#eef2f8"], [0.86, "#76829a"], [1, "#ffffff"]];
const NAVY: [number, string][] = [[0, "#2350c4"], [1, "#071a59"]];
function chrome(g: G, k: Kit, x: number, y: number, w: number, h: number, b = 10) {
  g.save();
  if (!k.lite) {
    g.shadowColor = "rgba(0,0,0,.6)";
    g.shadowBlur = 34;
    g.shadowOffsetY = 12;
  }
  g.fillStyle = lin(g, 0, y - b, 0, y + h + b, CHROME);
  g.fillRect(x - b, y - b, w + b * 2, h + b * 2);
  g.restore();
}

/** the two running totals, stacked down the side of the picture all night */
export function tote(g: G, k: Kit, p: Plan, now: number) {
  const { night } = k.sc;
  const x = 30, y = 30, w = 304, h = 972;
  chrome(g, k, x, y, w, h, 7);
  g.fillStyle = lin(g, x, y, x, y + h, NAVY);
  g.fillRect(x, y, w, h);
  const logo = k.pics.logo ? picture(k.pics.logo) : null;
  if (logo) {
    const s = Math.min((w - 40) / logo.naturalWidth, 72 / logo.naturalHeight);
    g.drawImage(logo, x + w / 2 - (logo.naturalWidth * s) / 2, y + 44 - (logo.naturalHeight * s) / 2, logo.naturalWidth * s, logo.naturalHeight * s);
  } else k.line(g, t("nb.network"), x + w / 2, y + 60, { size: 42, weight: 900, head: true, upper: true, italic: true, align: "center", max: w - 30 });
  g.fillStyle = lin(g, 0, y + 84, 0, y + 128, RED);
  g.fillRect(x, y + 84, w, 44);
  k.line(g, t("nb.show"), x + w / 2, y + 117, { size: 30, weight: 900, head: true, upper: true, italic: true, track: 0.05, align: "center", max: w - 30 });
  const [A, B] = leadPair(night);
  const top = y + 134, each = 384;
  [B, A].forEach((j, i) => {
    const col = pc(night.parties[j]);
    const yy = top + i * (each + 6);
    const gain = clamp(1 - k.age(`tote${j}:${p.now.ev[j]}`, now) / 1.2);
    g.fillStyle = lin(g, x, yy, x + w, yy + each, [[0, mix(col, "#ffffff", 0.1 + gain * 0.35)], [1, mix(col, "#000000", 0.5)]]);
    g.fillRect(x, yy, w, each);
    g.fillStyle = "rgba(255,255,255,.6)";
    g.fillRect(x, yy, w, 3);
    g.fillStyle = "#ffffff";
    g.fillRect(x + w / 2 - 74, yy + 16, 148, 148);
    k.face(g, j, x + w / 2 - 70, yy + 20, 140, true);
    text(g, k.f, fmt(k.roll(`toteV${j}`, p.now.ev[j], now)), x + w / 2 - 4, yy + 290, { size: 136, weight: 900, head: true, italic: true, align: "center", shadow: { c: "rgba(0,0,0,.6)", blur: 0, x: 6, y: 6 } });
    k.line(g, parts(k, j)[1], x + w / 2, yy + 338, { size: 42, weight: 900, head: true, upper: true, italic: true, align: "center", max: w - 30 });
    g.fillStyle = "rgba(0,0,0,.45)";
    g.fillRect(x + 20, yy + 354, w - 40, 14);
    g.fillStyle = "#ffffff";
    g.fillRect(x + 20, yy + 354, (w - 40) * Math.min(1, p.now.ev[j] / night.majority), 14);
    if (p.now.won && night.winner === j) {
      g.fillStyle = "#ffffff";
      star(g, x + w - 46, yy + 46, 36);
      g.fillStyle = "#d71920";
      star(g, x + w - 46, yy + 46, 28);
      g.fillStyle = "#ffffff";
      k.check(g, x + w - 46, yy + 47, 13);
    }
  });
  g.fillStyle = "#ffffff";
  g.fillRect(x, y + h - 58, w, 58);
  k.line(g, t("nb.toWin", { n: night.majority }), x + w / 2, y + h - 17, { size: 38, weight: 900, head: true, upper: true, italic: true, align: "center", color: "#0a1f5c", max: w - 30 });
}

/** stripes and stars tearing across behind a card */
function flags(g: G, a: number, reduced: boolean) {
  g.save();
  g.globalAlpha = 0.72 * clamp(a / 0.25);
  g.fillStyle = "#071a59";
  g.fillRect(0, 0, 1920, 1080);
  const off = reduced ? 0 : (a * 240) % 180;
  for (let i = -4; i < 16; i++) {
    g.fillStyle = i % 2 ? "rgba(215,25,32,.75)" : "rgba(255,255,255,.4)";
    const x = i * 180 - off * 2;
    g.beginPath();
    g.moveTo(x, 1080);
    g.lineTo(x + 90, 1080);
    g.lineTo(x + 470, 0);
    g.lineTo(x + 380, 0);
    g.fill();
  }
  g.restore();
}
const flash = (a: number, reduced: boolean) => reduced || a > 2.4 || Math.floor(a / 0.3) % 2 === 0;

/** a call: a chrome frame dropped onto the picture under a flashing alert */
export function alertCard(g: G, k: Kit, p: Plan, card: Card, list: Contest[], j: number, a: number) {
  const { sc } = k;
  const { night, placeName, flipped } = sc;
  const many = card.kind === "calls" && list.length > 1;
  flags(g, a, k.reduced);
  const rows = Math.min(6, Math.ceil(list.length / 2));
  const X = k.X0 + 14, W = k.room - 28;
  const H = many ? 128 + rows * 86 + 20 : 610;
  const u = k.reduced ? 1 : clamp(a / 0.55);
  const land = u < 0.62 ? (u / 0.62) ** 2 : 1 - 0.09 * Math.sin(((u - 0.62) / 0.38) * Math.PI);
  const rest = 190 + (640 - H) * 0.4;
  const Y = -H - 60 + (rest + H + 60) * land;
  chrome(g, k, X, Y, W, H, 14);
  g.fillStyle = lin(g, X, Y, X, Y + H, NAVY);
  g.fillRect(X, Y, W, H);
  g.fillStyle = lin(g, 0, Y, 0, Y + 104, flash(a, k.reduced) ? RED : RED2);
  g.fillRect(X, Y, W, 104);
  g.fillStyle = "rgba(255,255,255,.28)";
  g.fillRect(X, Y, W, 34);
  const news = hot(k, p);
  k.line(g, `★ ${t("nb.alertBanner")} ★`, X + 30, Y + 74, { size: 58, weight: 900, head: true, upper: true, italic: true, max: W * 0.46, shadow: { c: "rgba(0,0,0,.45)", blur: 0, x: 4, y: 4 } });
  const head = card.kind === "calls" ? t(many ? "nb.projWinners" : "nb.projWinner") : t(j >= 0 ? "nb.sWin" : "nb.sHouse");
  k.line(g, news ?? head, X + W - 30, Y + 73, { size: 54, weight: 900, head: true, upper: true, italic: true, align: "right", color: news ? "#ffe03a" : "#ffffff", max: W * 0.46 });
  if (many) {
    list.slice(0, 12).forEach((c, i) => {
      const v = k.reduced ? 1 : out((a - 0.5 - i * 0.05) / 0.3);
      const w = (W - 60) / 2, x = X + 20 + (i % 2) * (w + 20), y = Y + 128 + Math.floor(i / 2) * 86;
      const col = pc(night.parties[c.winner]);
      g.save();
      g.globalAlpha = v;
      g.translate((1 - v) * 60, 0);
      g.fillStyle = lin(g, 0, y, 0, y + 74, [[0, "#ffffff"], [1, "#d5dceb"]]);
      g.fillRect(x, y, w, 74);
      g.fillStyle = col;
      g.fillRect(x, y, 86, 74);
      k.face(g, c.winner, x + 6, y, 74, true);
      k.line(g, placeName(c), x + 104, y + 53, { size: 46, weight: 900, head: true, upper: true, italic: true, color: "#0a1f5c", max: w - 400 });
      if (flipped(c)) k.line(g, t("nb.sFlip"), x + w - 270, y + 48, { size: 30, weight: 900, head: true, upper: true, italic: true, color: "#d71920", max: 130 });
      g.fillStyle = col;
      g.fillRect(x + w - 128, y, 128, 74);
      text(g, k.f, fmt(c.ev), x + w - 64, y + 56, { size: 54, weight: 900, head: true, italic: true, align: "center" });
      g.restore();
    });
  } else if (j >= 0) {
    const col = pc(night.parties[j]);
    const c = list[0];
    // the winner in a box of red, white and blue
    const px = X + 44, py = Y + 140, pw = 400, ph = 430;
    g.fillStyle = "#d71920";
    g.fillRect(px - 16, py - 16, pw + 32, ph + 32);
    g.fillStyle = "#ffffff";
    g.fillRect(px - 8, py - 8, pw + 16, ph + 16);
    g.save();
    g.beginPath();
    g.rect(px, py, pw, ph);
    g.clip();
    g.fillStyle = lin(g, px, py, px, py + ph, [[0, mix(col, "#ffffff", 0.3)], [1, mix(col, "#000000", 0.4)]]);
    g.fillRect(px, py, pw, ph);
    k.face(g, j, px + (pw - ph) / 2, py, ph, true);
    g.restore();
    const v = k.reduced ? 1 : out((a - 0.5) / 0.4);
    const tx = px + pw + 56, tw = X + W - 40 - tx;
    g.save();
    g.globalAlpha = v;
    g.translate((1 - v) * -90, 0);
    const [first, last] = parts(k, j);
    if (first) k.line(g, first, tx, Y + 200, { size: 76, weight: 900, head: true, upper: true, italic: true, max: tw });
    k.line(g, last, tx - 4, Y + 354, { size: 176, weight: 900, head: true, upper: true, italic: true, max: tw, shadow: { c: "rgba(0,0,0,.6)", blur: 0, x: 8, y: 8 } });
    g.fillStyle = lin(g, 0, Y + 384, 0, Y + 470, [[0, "#ffffff"], [1, "#cdd6e8"]]);
    g.fillRect(tx, Y + 384, tw, 86);
    k.line(g, card.kind === "win" ? t("nb.presWinSub", { x: p.now.ev[j] }) : `${placeName(c)}  ·  ${t("n.ev", { n: c.ev })}`, tx + 24, Y + 446, { size: 58, weight: 900, head: true, upper: true, italic: true, color: "#0a1f5c", max: tw - 48 });
    const x = c && card.kind === "calls" ? p.now.contests.find((z) => z.c.id === c.id) : null;
    if (x && x.r > 0) {
      const best = x.shares.map((s, q) => ({ s, q })).sort((m, n) => n.s - m.s).slice(0, 2);
      best.forEach(({ s, q }, i) => {
        const bw = (tw - 14) / 2, bx = tx + i * (bw + 14);
        g.fillStyle = lin(g, 0, Y + 486, 0, Y + 570, [[0, pc(night.parties[q])], [1, mix(pc(night.parties[q]), "#000000", 0.45)]]);
        g.fillRect(bx, Y + 486, bw, 84);
        k.line(g, parts(k, q)[1], bx + 18, Y + 542, { size: 40, weight: 900, head: true, upper: true, italic: true, max: bw - 200 });
        text(g, k.f, pct(s * 100, 1), bx + bw - 16, Y + 547, { size: 56, weight: 900, head: true, italic: true, align: "right" });
      });
    } else k.line(g, c && flipped(c) ? t("nb.flipTag") : night.parties[j].name, tx, Y + 545, { size: 50, weight: 900, head: true, upper: true, italic: true, color: "#ffd9db", max: tw });
    g.restore();
    const q = k.reduced ? 1 : pop((a - 0.95) / 0.4);
    if (a > 0.95 || k.reduced) {
      g.save();
      g.translate(px + 26, py + ph - 24);
      g.rotate((1 - q) * -1);
      g.scale(Math.max(0.01, q), Math.max(0.01, q));
      g.fillStyle = "#ffffff";
      star(g, 0, 0, 96);
      g.fillStyle = "#d71920";
      star(g, 0, 0, 80);
      g.fillStyle = "#ffffff";
      k.check(g, 0, 4, 34);
      g.restore();
    }
  } else {
    k.line(g, t("nb.noMajority", { m: night.majority }), X + 50, Y + 330, { size: 150, weight: 900, head: true, upper: true, italic: true, max: W - 100, shadow: { c: "rgba(0,0,0,.6)", blur: 0, x: 7, y: 7 } });
    k.line(g, t("nb.noMajoritySub"), X + 52, Y + 440, { size: 64, weight: 700, head: true, italic: true, max: W - 100 });
  }
  // a flare runs along the chrome
  if (!k.lite && !k.reduced && a > 0.6 && a < 1.7) {
    const fx = X - 200 + (W + 400) * ((a - 0.6) / 1.1);
    g.save();
    g.globalCompositeOperation = "lighter";
    g.fillStyle = rad(g, fx, Y, 240, [[0, "rgba(255,255,255,.95)"], [0.18, "rgba(255,225,225,.4)"], [1, "rgba(255,255,255,0)"]]);
    g.fillRect(fx - 240, Y - 240, 480, 480);
    g.fillStyle = lin(g, fx - 620, 0, fx + 620, 0, [[0, "rgba(255,255,255,0)"], [0.5, "rgba(255,255,255,.6)"], [1, "rgba(255,255,255,0)"]]);
    g.fillRect(fx - 620, Y - 3, 1240, 5);
    g.restore();
  }
}

/** big news without a card: the alert across the picture */
export function alertBanner(g: G, k: Kit, p: Plan, now: number) {
  const m = p.moment!;
  const a = k.age(`alert${m.start}`, now);
  if (a > 5.5 && !k.reduced) return;
  const key = k.stamp(m.kind);
  const c = m.ids[0] ? k.sc.night.contests.find((q) => q.id === m.ids[0]) : undefined;
  const e = k.reduced ? 1 : out(a / 0.35) * (1 - out((a - 5.1) / 0.4));
  const x = k.X0, w = k.room, y = 716, h = 96;
  g.save();
  g.beginPath();
  g.rect(x - 14, y - 30, (w + 28) * e, h + 60);
  g.clip();
  chrome(g, k, x, y, w, h, 7);
  g.fillStyle = lin(g, 0, y, 0, y + h, flash(a, k.reduced) ? RED : RED2);
  g.fillRect(x, y, w, h);
  g.fillStyle = "rgba(255,255,255,.2)";
  for (let i = 0; i < 7; i++) {
    g.beginPath();
    g.moveTo(x + 16 + i * 26, y + h);
    g.lineTo(x + 46 + i * 26, y);
    g.lineTo(x + 58 + i * 26, y);
    g.lineTo(x + 28 + i * 26, y + h);
    g.fill();
  }
  k.line(g, t("nb.alertBanner"), x + 236, y + 70, { size: 60, weight: 900, head: true, upper: true, italic: true, max: w * 0.4, shadow: { c: "rgba(0,0,0,.45)", blur: 0, x: 4, y: 4 } });
  const s = [key ? t(key) : "", c ? k.sc.placeName(c) : ""].filter(Boolean).join("  ");
  k.line(g, s, x + w - 26, y + 68, { size: 54, weight: 900, head: true, upper: true, italic: true, align: "right", color: "#ffe03a", max: w * 0.42 });
  g.restore();
}
