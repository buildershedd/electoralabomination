// The whole broadcast picture on one canvas: background, studio, vignette, graphics and effects.
// The same painter draws the live picture and every frame of a pre-rendered video.
import type { Plan, Scene } from "../plan.ts";
import { lin, rad, type Fonts } from "./draw.ts";
import { Graphics } from "./gfx.ts";
import { Particles } from "./particles.ts";
import { StudioPainter, type Pictures } from "./studio.ts";
import { NeonPainter } from "./neon.ts";
import { CentralPainter } from "./central.ts";
import type { Shot } from "../plan.ts";
import { crew } from "../cast.ts";
import type { Stage } from "../gl/stage.ts";

/** each look's camera habits: the shots it would rather take instead of the usual ones */
const SHOTS: Record<string, Partial<Record<Shot, Shot>>> = {
  alert: { floor: "desk" },
};

export interface PainterOpts {
  fonts: Fonts;
  pics: Pictures;
  /** texture pixels per picture pixel (about the output scale) */
  detail: number;
  lite: boolean;
  reduced: boolean;
  live: boolean;
}

export class Painter {
  private studio: StudioPainter | null = null;
  private neon: NeonPainter | null = null;
  private central: CentralPainter | null = null;
  private hud: Graphics;
  private fx: Particles;
  private bg: HTMLCanvasElement | null = null;
  private vig: HTMLCanvasElement | null = null;
  private fired = new Set<string>();
  private shakeAt = new Map<string, number>();
  /** `stage`: the studio in 3D (openStage below); without it the picture is the flat one */
  constructor(private sc: Scene, private o: PainterOpts, private stage: Stage | null = null) {
    this.hud = new Graphics(sc, o.fonts, o.pics, o.lite, o.reduced);
    this.fx = new Particles(o.lite ? 350 : 1200);
    if (!stage) this.flat();
  }
  get solid() {
    return !!this.stage;
  }
  /** draw the studio at fewer pixels (the graphics stay sharp); false once it can't go any lower */
  soften(): boolean {
    if (!this.stage || this.stage.scale < 0.7) return false;
    this.stage.scale = 0.6;
    return true;
  }
  /** go on without the 3D studio (the device can't keep up, or lost it) */
  flat() {
    const { sc, o } = this;
    this.release();
    this.studio = new StudioPainter(sc, o.fonts, o.pics, o.detail, o.lite, o.live);
    if (sc.look.id === "neon") this.neon = new NeonPainter(sc, o.fonts, o.pics, o.lite, o.live);
    if (sc.look.id === "central") this.central = new CentralPainter(sc, o.fonts, o.pics, o.lite, o.reduced);
  }
  release() {
    if (this.stage) putStage(this.stage);
    this.stage = null;
  }
  /** after a seek: forget what has been seen, so entrances play again */
  reset() {
    this.studio?.reset();
    this.stage?.reset();
    this.neon?.reset();
    this.central?.reset();
    this.hud.reset();
    this.fx.reset();
    this.fired.clear();
    this.shakeAt.clear();
  }

  /**
   * Draw a frame. `g` must already map 1920×1080 picture pixels onto the canvas; `now` is the picture
   * clock (seconds) and `dt` the time since the last frame.
   */
  frame(g: CanvasRenderingContext2D, p: Plan, now: number, dt: number, playing: boolean) {
    const neon = this.sc.look.id === "neon";
    if (!this.stage) this.background(g, now);
    // shake the studio on big moments
    let shook = false;
    // the stream has no effects of its own: no shake, no colour split, no confetti
    if (p.shake && p.moment && !this.o.reduced && !neon) {
      const key = `${p.moment.kind}${p.moment.start}`;
      if (!this.shakeAt.has(key)) this.shakeAt.set(key, now);
      const a = now - this.shakeAt.get(key)!;
      if (a < 1.1) {
        const ph = (a % 0.55) / 0.55;
        const keys: [number, number, number, number][] = [[0, 0, 0, 0], [0.15, -22, 10, -0.7], [0.3, 18, -12, 0.6], [0.45, -14, -6, -0.4], [0.6, 12, 8, 0.3], [0.8, -6, 2, 0], [1, 0, 0, 0]];
        let i = 1;
        while (i < keys.length - 1 && keys[i][0] < ph) i++;
        const [t0, x0, y0, r0] = keys[i - 1], [t1, x1, y1, r1] = keys[i];
        const f = (ph - t0) / (t1 - t0);
        const flip = this.shakeAt.size % 2 ? -1 : 1;
        g.save();
        g.translate(960, 540);
        g.rotate((((r0 + (r1 - r0) * f) * flip) * Math.PI) / 180);
        g.translate(-960 + (x0 + (x1 - x0) * f) * flip, -540 + (y0 + (y1 - y0) * f) * flip);
        shook = true;
      }
    }
    if (this.stage) {
      const c = g.canvas;
      const pic = this.stage.draw(p, now, c.width, c.height);
      // (a shaken picture is drawn a little large, so its edges stay out of view)
      if (shook) g.drawImage(pic, -40, -22.5, 2000, 1125);
      else g.drawImage(pic, 0, 0, 1920, 1080);
    } else if (this.neon) this.neon.draw(g, p, now);
    else if (this.central) this.central.draw(g, p, now, playing);
    else {
      // the card's own moment keeps the usual shot; otherwise the look's habits
      const bias = SHOTS[this.sc.look.id]?.[p.shot];
      this.studio?.draw(g, bias && !(p.card && p.minute - p.card.start < 2) ? { ...p, shot: bias } : p, now);
    }
    if (shook) g.restore();
    if (this.sc.look.id === "central") this.pillarbox(g, now);
    if (p.rgb && !neon && !this.o.lite && !this.o.reduced && Math.floor(now / 0.12) % 2 === 0) {
      // a colour split on shocks
      const c = g.canvas;
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 0.28;
      g.globalCompositeOperation = "screen";
      const k = c.width / 1920;
      g.drawImage(c, 12 * k, 0);
      g.drawImage(c, -12 * k, 3 * k);
      g.restore();
    }
    if (!this.o.lite && !neon && !this.central) this.vignette(g);
    this.hud.draw(g, p, now, playing, this.stage);
    // particles
    if (!this.o.reduced && !neon) {
      if (p.fresh) {
        const key = `${p.fresh.kind}${p.fresh.start}`;
        if (!this.fired.has(key)) {
          this.fired.add(key);
          this.fx.fire(p.fresh.kind, p.momentColor);
        }
      }
      this.fx.step(dt, p.moment?.kind === "win" ? p.momentColor : null);
      this.fx.draw(g);
    }
  }

  private background(g: CanvasRenderingContext2D, now: number) {
    if (!this.bg) {
      const c = (this.bg = document.createElement("canvas"));
      c.width = 960;
      c.height = 540;
      const x = c.getContext("2d")!;
      x.scale(0.5, 0.5);
      x.save();
      x.translate(960, 86);
      x.scale(1, 0.7 / 0.8);
      x.fillStyle = rad(x, 0, 0, 1536 * 1.2, [[0, this.sc.wall], [0.45, this.sc.wall], [1, "#020309"]]);
      x.fillRect(-2000, -2000, 4000, 4000);
      x.restore();
      x.fillStyle = "rgba(255,255,255,0.035)";
      for (let i = 0; i < 1920; i += 120) x.fillRect(i, 0, 2, 1080);
      x.fillStyle = "rgba(255,255,255,0.025)";
      for (let i = 0; i < 1080; i += 120) x.fillRect(0, i, 1920, 2);
    }
    g.drawImage(this.bg, 0, 0, 1920, 1080);
    if (!this.o.lite) {
      const s = ((now % 9) / 9) * 2 - 1;
      const x0 = -384 + s * 0.4 * 2688;
      g.fillStyle = lin(g, x0, 0, x0 + 2688, 2688 * Math.tan((15 * Math.PI) / 180), [[0.4, "rgba(255,255,255,0)"], [0.5, "rgba(255,255,255,0.06)"], [0.6, "rgba(255,255,255,0)"]]);
      g.fillRect(0, 0, 1920, 1080);
    }
  }

  /**
   * The central broadcaster's picture: a 4:3 feed in the middle of the frame, red and gold panels at
   * the sides with a painted sunrise, a soft standard-definition grain over it all.
   */
  private side: HTMLCanvasElement | null = null;
  private pillarbox(g: CanvasRenderingContext2D, now: number) {
    if (!this.side) {
      const c = (this.side = document.createElement("canvas"));
      c.width = 240;
      c.height = 1080;
      const x = c.getContext("2d")!;
      x.fillStyle = lin(x, 0, 0, 0, 1080, [[0, "#7a0a0e"], [0.5, "#b3121a"], [1, "#5a0709"]]);
      x.fillRect(0, 0, 240, 1080);
      // a sunrise with rays at the top
      x.save();
      x.translate(120, 250);
      for (let d = 0; d < 360; d += 15) {
        x.rotate((15 * Math.PI) / 180);
        x.fillStyle = "rgba(255,210,110,0.16)";
        x.beginPath();
        x.moveTo(0, 0);
        x.lineTo(-18, -400);
        x.lineTo(18, -400);
        x.closePath();
        x.fill();
      }
      x.restore();
      x.fillStyle = rad(x, 120, 250, 90, [[0, "#ffe9a8"], [0.6, "#f2c14e"], [1, "rgba(242,193,78,0)"]]);
      x.fillRect(0, 140, 240, 220);
      // mountains below the sun
      x.fillStyle = "#3d0507";
      x.beginPath();
      x.moveTo(0, 420);
      x.lineTo(50, 340);
      x.lineTo(90, 380);
      x.lineTo(140, 300);
      x.lineTo(190, 370);
      x.lineTo(240, 330);
      x.lineTo(240, 440);
      x.lineTo(0, 440);
      x.closePath();
      x.fill();
      // a gold border and a lattice of stars down the panel
      x.strokeStyle = "#f2c14e";
      x.lineWidth = 6;
      x.strokeRect(10, 10, 220, 1060);
      x.lineWidth = 2;
      x.strokeRect(22, 22, 196, 1036);
      x.fillStyle = "rgba(242,193,78,0.55)";
      for (let y = 520; y < 1040; y += 70) {
        star(x, 120, y, 18);
      }
    }
    g.drawImage(this.side, 0, 0);
    g.save();
    g.translate(1920, 0);
    g.scale(-1, 1);
    g.drawImage(this.side, 0, 0);
    g.restore();
    // grain: a few faint scan lines that roll slowly
    if (!this.o.lite && !this.o.reduced) {
      g.fillStyle = "rgba(255,255,255,0.035)";
      const off = (now * 40) % 6;
      for (let y = off; y < 1080; y += 6) g.fillRect(240, y, 1440, 2);
    }
  }

  private vignette(g: CanvasRenderingContext2D) {
    if (!this.vig) {
      const c = (this.vig = document.createElement("canvas"));
      c.width = 480;
      c.height = 270;
      const x = c.getContext("2d")!;
      x.scale(0.25, 0.25);
      x.translate(960, 540);
      x.scale(1, (0.72 * 1080) / (0.78 * 1920));
      x.fillStyle = rad(x, 0, 0, 0.78 * 1920 * 0.75, [[0.55, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,0.6)"]]);
      x.fillRect(-3000, -3000, 6000, 6000);
    }
    g.drawImage(this.vig, 0, 0, 1920, 1080);
  }
}

function star(x: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  x.beginPath();
  for (let i = 0; i < 10; i++) {
    const q = i % 2 ? r * 0.45 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    if (i) x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
    else x.moveTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
  }
  x.closePath();
  x.fill();
}

// ── the 3D studio, kept between paintings ────────────────────────────────────
/** a studio just put away: a change of night, miss or language takes it up again instead of building anew */
let spare: { key: string; stage: Stage; timer: ReturnType<typeof setTimeout> } | null = null;
const keys = new WeakMap<Stage, string>();
function putStage(stage: Stage) {
  if (spare) {
    clearTimeout(spare.timer);
    spare.stage.dispose();
  }
  spare = {
    key: keys.get(stage) ?? "",
    stage,
    timer: setTimeout(() => {
      if (spare?.stage === stage) spare = null;
      stage.dispose();
    }, 8000),
  };
}
let blocked = false;
/** Build (or take up again) the 3D studio for a scene; null if this device can't draw it. */
export async function openStage(sc: Scene, o: PainterOpts, dead: () => boolean = () => false): Promise<Stage | null> {
  // (the stream is a shared page, not a studio)
  if (blocked || sc.look.id === "neon") return null;
  const key = JSON.stringify([sc.look.id, sc.accent, sc.wall, o.lite, crew(sc.look.id), [0, 1, 2].map((w) => { const p = o.pics.person(w); return p ? p.mode + p.src.length + p.src.slice(-32) : ""; })]);
  if (spare?.key === key && o.live) {
    const { stage } = spare;
    clearTimeout(spare.timer);
    spare = null;
    stage.setScene(sc, o);
    return stage;
  }
  try {
    // the opening titles get onto the screen before any of this holds the page up
    if (o.live) for (let i = 0; i < 2; i++) await new Promise<void>((r) => { const t = setTimeout(r, 150); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r, 0); }); });
    if (dead()) return null;
    const { Stage, canStage } = await import("../gl/stage.ts");
    if (dead()) return null;
    if (!canStage()) {
      blocked = true;
      return null;
    }
    const stage = new Stage(sc, o);
    await stage.build(dead);
    if (dead()) {
      stage.dispose();
      return null;
    }
    keys.set(stage, key);
    return stage;
  } catch (e) {
    console.warn("The 3D studio couldn't be built; the flat one is on air.", e);
    return null;
  }
}
