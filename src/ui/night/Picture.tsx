// The broadcast picture: drawn live on one canvas, or played back from a pre-rendered video.
import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from "react";
import { t } from "../../i18n/core.ts";
import { planAt, type Plan, type Scene } from "./plan.ts";
import { openStage, Painter, type PainterOpts } from "./cv/painter.ts";
import { opening } from "./cv/gfx.ts";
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
  const sizeRef = useRef(size);
  sizeRef.current = size;
  /** the show has been on this canvas: its last picture stays up while a studio is rebuilt */
  const aired = useRef(false);
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const g = c.getContext("2d", { alpha: false });
    if (!g) return;
    // the canvas at the screen's resolution, but no more than 1080p (less on phones and tablets, and
    // less again with lighter effects: every pixel costs)
    const coarse = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
    const cap = painter.lite ? 1024 : coarse ? 1280 : 1920;
    const fit = () => {
      const pw = Math.max(320, Math.min(cap, Math.round(sizeRef.current.w * (window.devicePixelRatio || 1))));
      if (c.width !== pw) {
        c.width = pw;
        c.height = Math.round((pw * 9) / 16);
      }
      return pw;
    };
    const pw0 = aired.current ? c.width : fit();
    const opts: PainterOpts = { ...painter, detail: Math.min(1, pw0 / 1920), live: true };
    let p: Painter | null = null;
    let raf = 0;
    let gone = false;
    let last = performance.now();
    let pic = 0;
    let lastMinute = -1;
    let plan: Plan | null = null;
    let planPlaying = playingRef.current;
    let frames = 0;
    let since = last;
    let poor = 0;
    void openStage(scene, opts, () => gone).then((stage) => {
      if (gone) {
        if (stage) new Painter(scene, opts, stage).release();
        return;
      }
      p = new Painter(scene, opts, stage);
      since = performance.now();
      frames = 0;
    });
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      pic += dt;
      if (!p && aired.current) return;
      const pw = fit();
      g.setTransform(pw / 1920, 0, 0, pw / 1920, 0, 0);
      if (!p) {
        opening(g, scene, opts, pic);
        return;
      }
      const m = Math.floor(clock.current);
      // a jump (a seek) replays entrances from scratch
      if (lastMinute >= 0 && (m < lastMinute || m - lastMinute > 3)) p.reset();
      if (m !== lastMinute || !plan || planPlaying !== playingRef.current) {
        plan = planAt(scene, m, playingRef.current);
        planPlaying = playingRef.current;
        lastMinute = m;
      }
      aired.current = true;
      p.frame(g, plan, pic, playingRef.current ? dt : 0, playingRef.current);
      frames++;
      if (now - since > 2000) {
        const fps = (frames * 1000) / (now - since);
        onFps?.(fps);
        // even the lighter 3D is too slow here: fewer pixels first, then the flat studio
        poor = painter.lite && p.solid && fps < 7 ? poor + 1 : 0;
        if (poor >= 2) {
          if (!p.soften()) p.flat();
          poor = 0;
        }
        frames = 0;
        since = now;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      p?.release();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, painter]);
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
