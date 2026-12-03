// The broadcast picture: drawn live on one canvas, or played back from a pre-rendered video.
import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from "react";
import { t } from "../../i18n/core.ts";
import { planAt, type Plan, type Scene } from "./plan.ts";
import { Painter, type PainterOpts } from "./cv/painter.ts";
import type { Rendered } from "./cv/prerender.ts";

/** the largest 16:9 box that fits */
function useFit(box: MutableRefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState({ w: 640, h: 360 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const k = Math.max(0.05, Math.min(el.clientWidth / 1920, el.clientHeight / 1080));
      setSize({ w: Math.round(1920 * k), h: Math.round(1080 * k) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [box]);
  return size;
}

export interface LiveProps {
  scene: Scene;
  painter: Omit<PainterOpts, "detail" | "live">;
  /** the night's clock in minutes (moved by the player) */
  clock: MutableRefObject<number>;
  playing: boolean;
  /** frames per second the device managed, reported now and then */
  onFps?: (fps: number) => void;
}

/** the live picture: every frame drawn on the canvas */
export function LivePicture({ scene, painter, clock, playing, onFps }: LiveProps) {
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const size = useFit(box);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    // the canvas at the screen's resolution, but no more than 1080p (less on phones and tablets, and
    // less again with lighter effects: every pixel costs)
    const coarse = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
    const cap = painter.lite ? 1024 : coarse ? 1440 : 1920;
    const pw = Math.max(320, Math.min(cap, Math.round(size.w * dpr)));
    const ph = Math.round((pw * 9) / 16);
    c.width = pw;
    c.height = ph;
    const g = c.getContext("2d", { alpha: false });
    if (!g) return;
    const p = new Painter(scene, { ...painter, detail: Math.min(1, pw / 1920), live: true });
    let raf = 0;
    let last = performance.now();
    let pic = 0;
    let lastMinute = -1;
    let plan: Plan | null = null;
    let planPlaying = playingRef.current;
    let frames = 0;
    let since = last;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      pic += dt;
      const m = Math.floor(clock.current);
      // a jump (a seek) replays entrances from scratch
      if (lastMinute >= 0 && (m < lastMinute || m - lastMinute > 3)) p.reset();
      if (m !== lastMinute || !plan || planPlaying !== playingRef.current) {
        plan = planAt(scene, m, playingRef.current);
        planPlaying = playingRef.current;
        lastMinute = m;
      }
      g.setTransform(pw / 1920, 0, 0, ph / 1080, 0, 0);
      p.frame(g, plan, pic, playingRef.current ? dt : 0, playingRef.current);
      frames++;
      if (onFps && now - since > 2000) {
        onFps((frames * 1000) / (now - since));
        frames = 0;
        since = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, painter, size.w]);
  return (
    <div className="nb-box" ref={box}>
      <canvas ref={cv} className="nb-canvas" style={{ width: size.w, height: size.h }} role="img" aria-label={t("nb.stage")} />
    </div>
  );
}

export interface VideoProps {
  r: Rendered;
  video: MutableRefObject<HTMLVideoElement | null>;
  onTime: (minute: number, seconds: number) => void;
  onEnd: () => void;
}

/** the pre-rendered picture: a video, reporting the night's clock as it plays */
export function VideoPicture({ r, video, onTime, onEnd }: VideoProps) {
  const box = useRef<HTMLDivElement>(null);
  const size = useFit(box);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let raf = 0;
    const tick = () => {
      const i = Math.min(r.minutes.length - 1, Math.max(0, Math.floor(v.currentTime * r.fps)));
      onTime(r.minutes[i], v.currentTime);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r]);
  return (
    <div className="nb-box" ref={box}>
      <video ref={video} className="nb-video" src={r.url} style={{ width: size.w, height: size.h }} playsInline muted preload="auto" onEnded={onEnd} aria-label={t("nb.stage")} />
    </div>
  );
}
