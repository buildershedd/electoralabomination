import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { RunCtx } from "./context.ts";
import { Symbol } from "./Symbol.tsx";
import { colorOf, fmt, ideologicalOrder, nationalBallots, pct } from "./util.ts";
import { t } from "../i18n/core.ts";
import { useTheme } from "../state/prefs.ts";
import { useTip } from "./Tip.tsx";
import { Ico } from "./Ico.tsx";

const MAX_DOTS = 2500;

/** Seat positions for an N-seat hemicycle, ordered left → right. */
function layoutSeats(N: number) {
  const r0 = 0.38;
  // rows R such that row spacing ≈ seat spacing
  let R = 1;
  while (R < 60) {
    const d = (1 - r0) / Math.max(1, R - 1 || 1);
    let cap = 0;
    for (let i = 0; i < R; i++) cap += Math.floor((Math.PI * (r0 + (R > 1 ? (i * (1 - r0)) / (R - 1) : 1 - r0))) / d);
    if (cap >= N) break;
    R++;
  }
  const radii = Array.from({ length: R }, (_, i) => (R > 1 ? r0 + (i * (1 - r0)) / (R - 1) : 1));
  const rsum = radii.reduce((a, b) => a + b, 0);
  const counts = radii.map((r) => Math.floor((N * r) / rsum));
  let left = N - counts.reduce((a, b) => a + b, 0);
  for (let i = R - 1; left > 0; i = (i - 1 + R) % R, left--) counts[i]++;
  const seats: { a: number; r: number }[] = [];
  radii.forEach((r, i) => {
    const n = counts[i];
    for (let k = 0; k < n; k++) seats.push({ a: n === 1 ? Math.PI / 2 : Math.PI - (Math.PI * k) / (n - 1), r });
  });
  seats.sort((p, q) => q.a - p.a || p.r - q.r);
  const spacing = (1 - r0) / Math.max(1, R - 1);
  return { seats, dot: Math.min(spacing, (Math.PI * r0) / Math.max(1, counts[0])) * 0.42 };
}

interface Geom {
  cx: number;
  cy: number;
  R: number;
  dots: { x: number; y: number; party: number; seat: number }[] | null;
  dotR: number;
  /** wedges: [start angle, end angle, party] */
  wedges: [number, number, number][];
}

export default function Hemicycle() {
  const { run, settings } = useContext(RunCtx);
  const ref = useRef<HTMLCanvasElement>(null);
  const fig = useRef<HTMLElement>(null);
  const th = useTheme();
  const dark = th.dark;
  const geom = useRef<Geom | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number; party: number; seat: number | null } | null>(null);
  const [full, setFull] = useState(false);

  const draw = useCallback(() => {
    const c = ref.current;
    if (!c) return;
    const box = c.parentElement!;
    let W = box.clientWidth;
    const top = 28;
    let H = Math.round(W / 2) + top + 6;
    if (full) {
      // fill the screen, leaving room for the caption
      const maxH = window.innerHeight - 120;
      if (H > maxH) {
        H = maxH;
        W = Math.min(W, (H - top - 6) * 2);
      }
    }
    const dpr = window.devicePixelRatio || 1;
    c.width = W * dpr;
    c.height = H * dpr;
    c.style.width = `${W}px`;
    c.style.height = `${H}px`;
    const g = c.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const N = run.totalSeats;
    const dotFrac = N <= MAX_DOTS ? layoutSeats(Math.max(1, N)).dot : 0;
    const R0 = Math.min(W / 2 - 4, H - top - 6);
    const R = R0 / (1 + 2 * dotFrac); // keep the outer and bottom dots inside the canvas
    const cx = W / 2;
    const cy = H - 4 - dotFrac * R;
    const order = ideologicalOrder(run.parties).filter((j) => run.totals[j] > 0);
    // Aero and View draw each seat as a glass bead: the party colour, a bright highlight, a darker rim
    const gloss = th.id === "aero" || th.id === "view";
    const ink = getComputedStyle(c).color;
    const G: Geom = { cx, cy, R, dots: null, dotR: 0, wedges: [] };
    geom.current = G;
    if (N === 0) return;
    let majAngle: number;
    if (N <= MAX_DOTS) {
      const { seats, dot } = layoutSeats(N);
      const r = Math.max(1.2, dot * R);
      G.dots = [];
      G.dotR = r;
      let k = 0;
      for (const j of order) {
        g.fillStyle = colorOf(run.parties[j], dark);
        for (let s = 0; s < run.totals[j]; s++, k++) {
          const p = seats[k];
          const x = cx + Math.cos(p.a) * p.r * R;
          const y = cy - Math.sin(p.a) * p.r * R;
          G.dots.push({ x, y, party: j, seat: k + 1 });
          g.beginPath();
          g.arc(x, y, r, 0, Math.PI * 2);
          g.fill();
          if (gloss && r >= 2.5) {
            const hl = g.createRadialGradient(x - r * 0.3, y - r * 0.45, r * 0.05, x, y, r);
            hl.addColorStop(0, "rgba(255,255,255,0.85)");
            hl.addColorStop(0.45, "rgba(255,255,255,0.18)");
            hl.addColorStop(1, "rgba(0,0,0,0.22)");
            g.fillStyle = hl;
            g.fill();
            g.lineWidth = Math.max(0.6, r * 0.12);
            g.strokeStyle = "rgba(0,0,0,0.28)";
            g.stroke();
            g.fillStyle = colorOf(run.parties[j], dark);
          }
        }
      }
      majAngle = seats[Math.min(N - 1, run.majority - 1)].a;
    } else {
      // Too many seats for dots: proportional wedges.
      let a0 = Math.PI;
      for (const j of order) {
        const a1 = a0 - (Math.PI * run.totals[j]) / N;
        G.wedges.push([a1, a0, j]);
        g.fillStyle = colorOf(run.parties[j], dark);
        g.beginPath();
        g.arc(cx, cy, R, -a0, -a1);
        g.arc(cx, cy, R * 0.38, -a1, -a0, true);
        g.closePath();
        g.fill();
        if (gloss) {
          const sh = g.createRadialGradient(cx, cy, R * 0.38, cx, cy, R);
          sh.addColorStop(0, "rgba(0,0,0,0.12)");
          sh.addColorStop(0.55, "rgba(255,255,255,0.32)");
          sh.addColorStop(1, "rgba(255,255,255,0.05)");
          g.fillStyle = sh;
          g.fill();
          g.strokeStyle = "rgba(0,0,0,0.25)";
          g.lineWidth = 1;
          g.stroke();
        }
        a0 = a1 - 0.004;
      }
      majAngle = Math.PI - (Math.PI * run.majority) / N;
    }
    // majority marker with its label kept inside the canvas
    g.strokeStyle = gloss ? "#1e5fb4" : ink;
    g.lineWidth = 1.5;
    g.setLineDash([3, 3]);
    g.beginPath();
    g.moveTo(cx + Math.cos(majAngle) * R * 0.3, cy - Math.sin(majAngle) * R * 0.3);
    g.lineTo(cx + Math.cos(majAngle) * (R * (1 + dotFrac) + 6), cy - Math.sin(majAngle) * (R * (1 + dotFrac) + 6));
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = ink;
    g.font = `600 ${Math.round(((full ? 15 : 13) * th.size) / 16)}px ${th.font}`;
    const off = R * (1 + dotFrac) + 12;
    const lx = cx + Math.cos(majAngle) * off;
    const ly = Math.max(14, cy - Math.sin(majAngle) * off);
    g.textAlign = lx < cx - 20 ? "right" : lx > cx + 20 ? "left" : "center";
    g.fillText(t(settings.chamber === "president" ? "hemi.toWin" : "hemi.forMajority", { n: run.majority }), lx, ly);
    g.textAlign = "center";
    g.font = `${th.id === "ballot" || th.id === "ballot-dark" ? 800 : gloss ? 300 : 700} ${full ? 40 : 26}px ${th.fig}`;
    if (gloss) {
      // the count glows like a Windows 7 title
      g.shadowColor = "rgba(255,255,255,0.95)";
      g.shadowBlur = 10;
      g.fillStyle = "#1e395b";
    }
    g.fillText(fmt(N), cx, cy - 12);
    g.shadowBlur = 0;
  }, [run, th, settings.chamber, full]);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(c.parentElement!);
    window.addEventListener("resize", draw);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", draw);
    };
  }, [draw]);

  // leave full screen with Escape (in-page mode) or when the browser exits it
  useEffect(() => {
    if (!full) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && exitFull();
    const fs = () => !document.fullscreenElement && setFull(false);
    window.addEventListener("keydown", key);
    document.addEventListener("fullscreenchange", fs);
    return () => {
      window.removeEventListener("keydown", key);
      document.removeEventListener("fullscreenchange", fs);
    };
  });
  const enterFull = async () => {
    setFull(true);
    try {
      await fig.current?.requestFullscreen?.();
    } catch {
      /* the frame refused: the in-page overlay stays */
    }
  };
  const exitFull = () => {
    setFull(false);
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  };

  const hit = (e: React.MouseEvent) => {
    const G = geom.current;
    if (!G) return;
    const b = ref.current!.getBoundingClientRect();
    const x = e.clientX - b.left;
    const y = e.clientY - b.top;
    if (G.dots) {
      let best = -1;
      let bd = (G.dotR * 2.2) ** 2;
      for (let i = 0; i < G.dots.length; i++) {
        const d = (G.dots[i].x - x) ** 2 + (G.dots[i].y - y) ** 2;
        if (d < bd) [best, bd] = [i, d];
      }
      if (best < 0) return setTip(null);
      const dot = G.dots[best];
      return setTip({ x, y, party: dot.party, seat: dot.seat });
    }
    const dx = x - G.cx;
    const dy = G.cy - y;
    const r = Math.hypot(dx, dy);
    if (r > G.R || r < G.R * 0.38 || dy < 0) return setTip(null);
    const a = Math.atan2(dy, dx);
    const w = G.wedges.find(([a1, a0]) => a >= a1 && a <= a0 + 0.004);
    setTip(w ? { x, y, party: w[2], seat: null } : null);
  };

  const p = tip ? run.parties[tip.party] : null;
  const ballots = nationalBallots(run);
  // resting on the picture, off the seats (a seat has its own card)
  const order = useTip(tip ? undefined : t("hemi.caption"));
  return (
    <figure className={full ? "hemi full" : "hemi"} ref={fig}>
      <div className="hemi-tools">
        <button type="button" onClick={full ? exitFull : enterFull} aria-pressed={full}>
          <Ico n={full ? "close" : "full"} />{t(full ? "hemi.exit" : "hemi.full")}
        </button>
      </div>
      <div className="hemi-box noted" dir="ltr" {...order.props}>
        {order.note}
        <canvas ref={ref} role="img" onMouseMove={hit} onMouseLeave={() => setTip(null)} aria-label={t("hemi.aria", { list: run.parties.map((q, j) => (run.totals[j] ? `${q.name} ${fmt(run.totals[j])}` : "")).filter(Boolean).join(", ") })} />
        {tip && p && (
          <div className="tip" style={{ left: Math.max(4, Math.min(tip.x + 14, (ref.current?.clientWidth ?? 400) - 230)), top: Math.max(4, tip.y - 96) }}>
            <b>
              <Symbol party={p} />
              {p.name}
            </b>
            <span>
              {t(settings.chamber === "president" ? "n.ev" : "n.seats", { n: run.totals[tip.party] })} ({pct((run.totals[tip.party] / (run.totalSeats || 1)) * 100)})
            </span>
            <span>{t("hemi.ofVote", { p: pct(run.votes[tip.party]) })}{ballots ? ` · ${fmt(ballots[tip.party])}` : ""}</span>
            {tip.seat !== null && <span className="tip-hint">{t("hemi.seat", { n: tip.seat })}</span>}
          </div>
        )}
      </div>
      {run.totalSeats > MAX_DOTS && <figcaption>{t("hemi.captionShares", { n: MAX_DOTS })}</figcaption>}
    </figure>
  );
}
