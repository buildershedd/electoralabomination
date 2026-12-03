// Sparks, confetti, debris and fireworks, stepped by the picture's own clock (so a pre-rendered night
// gets the same effects as a live one), drawn onto the broadcast canvas.
import type { MomentKind } from "../../nightScript.ts";

type P = { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string; s: number; t: "spark" | "confetti" | "debris" | "rocket" | "glow"; a: number; va: number };
const W = 1920;
const H = 1080;

export class Particles {
  ps: P[] = [];
  private seed = 1;
  private nextRocket = 0;
  private clock = 0;
  constructor(public cap = 1200) {}
  private r() {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return this.seed / 0x7fffffff;
  }
  reset(seed = 1) {
    this.ps = [];
    this.seed = seed;
    this.clock = 0;
    this.nextRocket = 0;
  }
  fire(kind: MomentKind, color: string) {
    const col = [color];
    switch (kind) {
      case "win":
        this.confetti([...col, "#ffd23f", "#ffffff"], 260, true);
        for (let i = 0; i < 5; i++) this.rocket(col[0]);
        break;
      case "nomajority":
        this.debris(90, "#c0392b");
        break;
      case "landslide":
        this.debris(140, "#8a7f72");
        this.burst(960, 560, col, 120, 900);
        break;
      case "mega":
        this.burst(960, 520, [...col, "#ffffff"], 220, 1100);
        this.glow(960, 520, col[0], 500);
        break;
      case "shock":
      case "third":
        this.burst(960, 520, [...col, "#ff3b3b", "#ffffff"], 160, 900);
        this.confetti(col, 60, false);
        break;
      case "batch":
        for (let i = 0; i < 4; i++) this.burst(360 + i * 400, 400 + (i % 2) * 220, col, 70, 700);
        break;
      case "flip24":
      case "leadflip":
        this.burst(960, 520, col, 110, 800);
        break;
      case "nail":
        this.glow(960, 520, col[0], 300);
        break;
      case "first":
      case "countdown":
        this.burst(960, 470, ["#ffd23f", "#ffffff"], 90, 800);
        break;
      default:
        this.burst(960, 520, col, 80, 700);
    }
  }
  /** advance by dt seconds; fireworks keep going while `win` names the winner's colour */
  step(dt: number, win: string | null) {
    this.clock += dt;
    if (win && this.clock > this.nextRocket) {
      this.nextRocket = this.clock + 0.38 + this.r() * 0.3;
      this.rocket(win);
      if (this.r() < 0.6) this.confetti([win, "#ffd23f", "#ffffff"], 18, true);
    }
    const keep: P[] = [];
    for (const p of this.ps) {
      p.life += dt;
      if (p.life > p.max) {
        if (p.t === "rocket") this.burst(p.x, p.y, [p.c, "#ffffff", "#ffd23f"], 70, 520, keep);
        continue;
      }
      const drag = Math.pow(p.t === "confetti" ? 0.985 : p.t === "debris" ? 0.995 : 0.975, dt * 60);
      p.vx *= drag;
      p.vy = p.vy * drag + (p.t === "confetti" ? 140 : p.t === "debris" ? 900 : p.t === "rocket" ? 120 : 260) * dt;
      if (p.t === "confetti") p.vx += Math.sin(p.life * 6 + p.s) * 30 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.a += p.va * dt;
      keep.push(p);
    }
    this.ps = keep.length > this.cap ? keep.slice(keep.length - this.cap) : keep;
  }
  draw(g: CanvasRenderingContext2D) {
    if (!this.ps.length) return;
    g.save();
    g.globalCompositeOperation = "lighter";
    for (const p of this.ps) {
      const fade = 1 - p.life / p.max;
      g.globalAlpha = Math.max(0, Math.min(1, fade * 1.4));
      if (p.t === "confetti" || p.t === "debris") {
        g.globalCompositeOperation = "source-over";
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.a);
        g.scale(1, Math.abs(Math.cos(p.a * 1.7)) + 0.2);
        g.fillStyle = p.c;
        g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        g.restore();
        g.globalCompositeOperation = "lighter";
      } else if (p.t === "glow") {
        const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s);
        gr.addColorStop(0, p.c);
        gr.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gr;
        g.fillRect(p.x - p.s, p.y - p.s, p.s * 2, p.s * 2);
      } else {
        g.strokeStyle = p.c;
        g.lineWidth = p.t === "rocket" ? 4 : p.s;
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
        g.stroke();
      }
    }
    g.restore();
  }
  private burst(x: number, y: number, colors: string[], n: number, speed: number, into = this.ps) {
    for (let i = 0; i < n; i++) {
      const a = this.r() * Math.PI * 2;
      const v = speed * (0.25 + this.r() * 0.75);
      into.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.7 + this.r() * 0.9, c: colors[i % colors.length], s: 2 + this.r() * 3, t: "spark", a: 0, va: 0 });
    }
  }
  private glow(x: number, y: number, c: string, s: number) {
    this.ps.push({ x, y, vx: 0, vy: -20, life: 0, max: 0.9, c, s, t: "glow", a: 0, va: 0 });
  }
  private confetti(colors: string[], n: number, rain: boolean) {
    for (let i = 0; i < n; i++)
      this.ps.push({
        x: rain ? this.r() * W : 960 + (this.r() - 0.5) * 300,
        y: rain ? -20 - this.r() * 300 : 520,
        vx: rain ? (this.r() - 0.5) * 120 : (this.r() - 0.5) * 1400,
        vy: rain ? 80 + this.r() * 120 : -400 - this.r() * 700,
        life: 0,
        max: 3 + this.r() * 2.5,
        c: colors[i % colors.length],
        s: 10 + this.r() * 12,
        t: "confetti",
        a: this.r() * 6,
        va: (this.r() - 0.5) * 12,
      });
  }
  private debris(n: number, c: string) {
    for (let i = 0; i < n; i++) this.ps.push({ x: this.r() * W, y: -40 - this.r() * 400, vx: (this.r() - 0.5) * 200, vy: this.r() * 200, life: 0, max: 2.4, c: i % 3 ? c : "#3a3a3a", s: 10 + this.r() * 26, t: "debris", a: this.r() * 6, va: (this.r() - 0.5) * 9 });
  }
  private rocket(c: string) {
    this.ps.push({ x: 200 + this.r() * (W - 400), y: H, vx: (this.r() - 0.5) * 200, vy: -900 - this.r() * 300, life: 0, max: 0.8 + this.r() * 0.4, c, s: 3, t: "rocket", a: 0, va: 0 });
  }
}
