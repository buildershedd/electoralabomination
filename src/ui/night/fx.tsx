// Effects on the broadcast picture: sparks, confetti, debris and fireworks on one canvas.
import { useContext, useEffect, useRef } from "react";
import type { MomentKind } from "../nightScript.ts";
import { StageScale } from "./stage.tsx";

type P = { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string; s: number; t: "spark" | "confetti" | "debris" | "rocket" | "glow"; a: number; va: number };
const W = 1920;
const H = 1080;

export interface Fire {
  id: string;
  kind: MomentKind | "call";
  colors: string[];
}

export function Particles({ fire, party, reduced, lite }: { fire: Fire | null; party: string | null; reduced: boolean; lite?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const k = useContext(StageScale);
  const parts = useRef<P[]>([]);
  const loop = useRef(0);
  const winColor = useRef<string | null>(null);
  winColor.current = reduced ? null : party;

  const run = () => {
    if (loop.current) return;
    let last = performance.now();
    let nextRocket = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const c = ref.current;
      const g = c?.getContext("2d");
      if (!c || !g) {
        loop.current = 0;
        return;
      }
      // the winner's fireworks keep going while the moment lasts
      if (winColor.current && now > nextRocket) {
        nextRocket = now + 380 + Math.random() * 300;
        rocket(parts.current, winColor.current);
        if (Math.random() < 0.6) confetti(parts.current, [winColor.current, "#ffd23f", "#ffffff"], 18, true);
      }
      const sx = c.width / W;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.setTransform(sx, 0, 0, sx, 0, 0);
      g.globalCompositeOperation = "lighter";
      const keep: P[] = [];
      for (const p of parts.current) {
        p.life += dt;
        if (p.life > p.max) {
          if (p.t === "rocket") burst(keep, p.x, p.y, [p.c, "#ffffff", "#ffd23f"], 70, 520);
          continue;
        }
        const drag = p.t === "confetti" ? 0.985 : p.t === "debris" ? 0.995 : 0.975;
        p.vx *= drag;
        p.vy = p.vy * drag + (p.t === "confetti" ? 140 : p.t === "debris" ? 900 : p.t === "rocket" ? 120 : 260) * dt;
        if (p.t === "confetti") p.vx += Math.sin(p.life * 6 + p.s) * 30 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.a += p.va * dt;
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
        keep.push(p);
      }
      g.globalAlpha = 1;
      parts.current = lite && keep.length > 350 ? keep.slice(keep.length - 350) : keep;
      if (keep.length || winColor.current) loop.current = requestAnimationFrame(tick);
      else {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, c.width, c.height);
        loop.current = 0;
      }
    };
    loop.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const scale = Math.min(lite ? 0.75 : 1.1, (window.devicePixelRatio || 1) * k);
    const w = Math.round(W * scale);
    const h = Math.round(H * scale);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
  }, [k, lite]);

  useEffect(() => {
    if (!fire || reduced) return;
    const ps = parts.current;
    const col = fire.colors.length ? fire.colors : ["#ffd23f"];
    switch (fire.kind) {
      case "win":
        confetti(ps, [...col, "#ffd23f", "#ffffff"], 260, true);
        for (let i = 0; i < 5; i++) rocket(ps, col[0]);
        break;
      case "nomajority":
        debris(ps, 90, "#c0392b");
        break;
      case "landslide":
        debris(ps, 140, "#8a7f72");
        burst(ps, 960, 560, col, 120, 900);
        break;
      case "mega":
        burst(ps, 960, 520, [...col, "#ffffff"], 220, 1100);
        glow(ps, 960, 520, col[0], 500);
        break;
      case "shock":
      case "third":
        burst(ps, 960, 520, [...col, "#ff3b3b", "#ffffff"], 160, 900);
        confetti(ps, col, 60, false);
        break;
      case "batch":
        for (let i = 0; i < 4; i++) burst(ps, 360 + i * 400, 400 + (i % 2) * 220, col, 70, 700);
        break;
      case "flip24":
      case "leadflip":
        burst(ps, 960, 520, col, 110, 800);
        break;
      case "nail":
        glow(ps, 960, 520, col[0], 300);
        break;
      case "first":
      case "countdown":
        burst(ps, 960, 470, ["#ffd23f", "#ffffff"], 90, 800);
        break;
      default:
        burst(ps, 960, 520, col, 80, 700);
    }
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fire?.id]);

  useEffect(() => {
    if (winColor.current) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [party]);
  useEffect(() => () => cancelAnimationFrame(loop.current), []);
  return <canvas ref={ref} className="nb-particles" style={{ width: W, height: H }} aria-hidden="true" />;
}

function burst(ps: P[], x: number, y: number, colors: string[], n: number, speed: number) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.25 + Math.random() * 0.75);
    ps.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.7 + Math.random() * 0.9, c: colors[i % colors.length], s: 2 + Math.random() * 3, t: "spark", a: 0, va: 0 });
  }
}
function glow(ps: P[], x: number, y: number, c: string, s: number) {
  ps.push({ x, y, vx: 0, vy: -20, life: 0, max: 0.9, c, s, t: "glow", a: 0, va: 0 });
}
function confetti(ps: P[], colors: string[], n: number, rain: boolean) {
  for (let i = 0; i < n; i++) {
    ps.push({
      x: rain ? Math.random() * W : 960 + (Math.random() - 0.5) * 300,
      y: rain ? -20 - Math.random() * 300 : 520,
      vx: rain ? (Math.random() - 0.5) * 120 : (Math.random() - 0.5) * 1400,
      vy: rain ? 80 + Math.random() * 120 : -400 - Math.random() * 700,
      life: 0,
      max: 3 + Math.random() * 2.5,
      c: colors[i % colors.length],
      s: 10 + Math.random() * 12,
      t: "confetti",
      a: Math.random() * 6,
      va: (Math.random() - 0.5) * 12,
    });
  }
}
function debris(ps: P[], n: number, c: string) {
  for (let i = 0; i < n; i++) ps.push({ x: Math.random() * W, y: -40 - Math.random() * 400, vx: (Math.random() - 0.5) * 200, vy: Math.random() * 200, life: 0, max: 2.4, c: i % 3 ? c : "#3a3a3a", s: 10 + Math.random() * 26, t: "debris", a: Math.random() * 6, va: (Math.random() - 0.5) * 9 });
}
function rocket(ps: P[], c: string) {
  ps.push({ x: 200 + Math.random() * (W - 400), y: H, vx: (Math.random() - 0.5) * 200, vy: -900 - Math.random() * 300, life: 0, max: 0.8 + Math.random() * 0.4, c, s: 3, t: "rocket", a: 0, va: 0 });
}
