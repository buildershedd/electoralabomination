import { useEffect, useRef, useState } from "react";
import type { DistrictResult, PartyDef } from "../engine/types.ts";
import { colorOf, fmt } from "./util.ts";
import { t } from "../i18n/core.ts";
import { useTheme } from "../state/prefs.ts";
import { DistrictTip } from "./GeoMap.tsx";

const LIM = 3.5;

/** Each district placed by its own ideology: economic (x) against cultural (y). */
export default function IdeologyChart({ districts, parties, removed }: { districts: DistrictResult[]; parties: PartyDef[]; removed: string[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const th = useTheme();
  const dark = th.dark;
  const [tip, setTip] = useState<{ x: number; y: number; i: number } | null>(null);
  const geom = useRef({ W: 300, H: 240, ox: 0, oy: 0, s: 1 });
  const pts = districts.map((d, i) => ({ d, i })).filter((p) => p.d.pos);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const draw = () => {
      const W = c.parentElement!.clientWidth;
      const H = Math.min(320, Math.round(W * 0.78));
      const padL = 30;
      const padR = 12;
      const padT = 8;
      const padB = 26;
      const s = Math.min((W - padL - padR) / (2 * LIM), (H - padT - padB) / (2 * LIM));
      const ox = padL + (W - padL - padR) / 2;
      const oy = padT + (H - padT - padB) / 2;
      geom.current = { W, H, ox, oy, s };
      const dpr = window.devicePixelRatio || 1;
      c.width = W * dpr;
      c.height = H * dpr;
      c.style.width = `${W}px`;
      c.style.height = `${H}px`;
      const g = c.getContext("2d")!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      const ink = getComputedStyle(c).color;
      const X = (v: number) => ox + v * s;
      const Y = (v: number) => oy - v * s; // traditional up
      // frame and centre lines
      g.strokeStyle = th.map.grid;
      g.lineWidth = 1;
      g.strokeRect(X(-LIM), Y(LIM), 2 * LIM * s, 2 * LIM * s);
      g.beginPath();
      g.moveTo(X(0), Y(LIM));
      g.lineTo(X(0), Y(-LIM));
      g.moveTo(X(-LIM), Y(0));
      g.lineTo(X(LIM), Y(0));
      g.stroke();
      // districts
      const r = pts.length <= 60 ? 4.5 : pts.length <= 600 ? 3 : 1.6;
      g.globalAlpha = pts.length > 2000 ? 0.5 : 0.9;
      for (const { d } of pts) {
        if (d.winner < 0) continue;
        g.fillStyle = colorOf(parties[d.winner], dark);
        g.beginPath();
        g.arc(X(d.pos![0]), Y(d.pos![2]), r, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
      // parties: outlined diamonds with names
      g.font = `600 ${Math.round((12.5 * th.size) / 16)}px ${th.font}`;
      g.textBaseline = "middle";
      for (const p of parties) {
        if (removed.includes(p.id)) continue;
        const x = X(p.pos[0]);
        const y = Y(p.pos[2]);
        g.fillStyle = colorOf(p, dark);
        g.strokeStyle = th.map.halo;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x, y - 7);
        g.lineTo(x + 7, y);
        g.lineTo(x, y + 7);
        g.lineTo(x - 7, y);
        g.closePath();
        g.fill();
        g.stroke();
        g.fillStyle = ink;
        g.textAlign = p.pos[0] > 2 ? "right" : "left";
        g.lineWidth = 3;
        g.strokeStyle = th.map.halo;
        const tx = p.pos[0] > 2 ? x - 10 : x + 10;
        g.strokeText(p.short, tx, y);
        g.fillText(p.short, tx, y);
      }
      // axis words
      g.fillStyle = th.c.ink2;
      g.font = `400 ${Math.round((13 * th.size) / 16)}px ${th.font}`;
      g.textAlign = "left";
      g.fillText(t("axis.left"), X(-LIM), H - 10);
      g.textAlign = "right";
      g.fillText(t("axis.right"), X(LIM), H - 10);
      g.textAlign = "center";
      g.fillText(t("axis.economy"), X(0), H - 10);
      g.textAlign = "left";
      g.fillText(t("axis.traditional"), X(-LIM) + 6, Y(LIM) + 12);
      g.fillText(t("axis.progressive"), X(-LIM) + 6, Y(-LIM) - 9);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(c.parentElement!);
    return () => ro.disconnect();
  }, [pts, parties, th, removed]);

  const hover = (e: React.MouseEvent) => {
    if (pts.length > 3000) return;
    const b = ref.current!.getBoundingClientRect();
    const mx = e.clientX - b.left;
    const my = e.clientY - b.top;
    const { ox, oy, s } = geom.current;
    let best = -1;
    let bd = 64;
    for (const { d, i } of pts) {
      const dx = ox + d.pos![0] * s - mx;
      const dy = oy - d.pos![2] * s - my;
      const dd = dx * dx + dy * dy;
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    }
    setTip(best >= 0 ? { x: mx, y: my, i: best } : null);
  };

  return (
    <div className="ideo" dir="ltr">
      <canvas ref={ref} onMouseMove={hover} onMouseLeave={() => setTip(null)} role="img" aria-label={t("ideo.aria")} />
      {tip && (
        <div className="tip" style={{ left: Math.min(tip.x + 12, geom.current.W - 210), top: tip.y + 12 }}>
          <DistrictTip name={fmt(tip.i + 1)} dr={districts[tip.i]} parties={parties} />
        </div>
      )}
    </div>
  );
}
