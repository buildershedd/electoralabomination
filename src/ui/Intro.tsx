// The intro film, over the whole app the first time it opens (state/intro.ts says when). Its words are not in the
// film but laid over it here, so they are in the app's language.
import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "../i18n/core.ts";
import { INTRO_LINES, INTRO_PLAY, INTRO_SEAM, introDone, introShown, introWanted, type IntroKind } from "../state/intro.ts";

const Film = ({ name, at, onFail, ...rest }: { name: string; at: React.Ref<HTMLVideoElement>; onFail: () => void } & React.VideoHTMLAttributes<HTMLVideoElement>) => (
  <video ref={at} playsInline preload="auto" disablePictureInPicture tabIndex={-1} aria-hidden="true" {...rest}>
    <source src={`/intro/${name}.webm`} type='video/webm; codecs="vp9, opus"' />
    <source src={`/intro/${name}.mp4`} type="video/mp4" onError={onFail} />
  </video>
);

/** Desktop, Mac and Android. The rename film plays on the website only. */
function inApp(): boolean {
  if (typeof window === "undefined") return false;
  if (/\bEAApp\//.test(navigator.userAgent)) return true;
  const w = window as unknown as { eaWindow?: unknown; eaDesktop?: unknown; Capacitor?: { isNativePlatform?: () => boolean }; webkit?: { messageHandlers?: { ea?: unknown } } };
  return !!(w.eaWindow || w.eaDesktop || w.Capacitor?.isNativePlatform?.() || w.webkit?.messageHandlers?.ea);
}

export function Intro() {
  const [kind, setKind] = useState<IntroKind>(introWanted);
  const withRename = kind === "updated" && !inApp();
  const [leaving, setLeaving] = useState(false);
  // whether to start by itself: not for someone who asked for less motion, or to save data
  const [waits, setWaits] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches || !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData);
  const [main, setMain] = useState(false); // the trailer itself, once the rename is over
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(-1); // the line showing: 2i before line i, 2i + 1 during it
  const box = useRef<HTMLDivElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const trailer = useRef<HTMLVideoElement>(null);
  const rename = useRef<HTMLVideoElement>(null);
  const over = useRef(false);

  useEffect(() => {
    const again = () => {
      over.current = false;
      setTime(-1);
      setMain(false);
      setLeaving(false);
      setWaits(false); // they asked for it
      setKind("new");
    };
    window.addEventListener(INTRO_PLAY, again);
    return () => window.removeEventListener(INTRO_PLAY, again);
  }, []);

  /** fade to the app, then let what waited open */
  const leave = useCallback(() => {
    if (over.current) return;
    over.current = true;
    setLeaving(true);
    const v = [trailer.current, rename.current];
    const t0 = performance.now(), from = trailer.current?.volume ?? 1;
    const fade = () => {
      const k = Math.min(1, (performance.now() - t0) / 380);
      for (const x of v) if (x) x.volume = from * (1 - k);
      if (k < 1) return void setTimeout(fade, 30);
      setKind("none");
      introDone();
    };
    fade();
  }, []);

  /** no film to be had (offline, say): straight to the app, and it can play another time */
  const fail = useCallback(() => {
    over.current = true;
    setKind("none");
    introDone(false);
  }, []);

  /** with its sound where the browser allows it, without where it doesn't, and by a press where it allows neither */
  const start = useCallback(async (v: HTMLVideoElement) => {
    try {
      await v.play();
    } catch (e) {
      if ((e as Error).name !== "NotAllowedError") return;
      setMuted(true);
      for (const x of [trailer.current, rename.current]) if (x) x.muted = true;
      await v.play().catch((x) => (x as Error).name === "NotAllowedError" && setWaits(true));
    }
  }, []);

  const toTrailer = useCallback(() => {
    const v = trailer.current;
    if (!v) return;
    setMain(true);
    // its music comes in under the last of the rename's
    const t0 = performance.now();
    const rise = () => {
      if (over.current) return;
      v.volume = Math.min(1, (performance.now() - t0) / 260);
      if (v.volume < 1) setTimeout(rise, 20);
    };
    rise();
    void start(v);
  }, [start]);

  useEffect(() => {
    if (kind === "none") return;
    const before = document.activeElement as HTMLElement | null;
    const v = trailer.current;
    if (v) {
      v.volume = 1;
      const to = withRename ? INTRO_SEAM + 0.004 : 0;
      const seek = () => (v.currentTime = to);
      if (!to) seek();
      else if (v.readyState) seek();
      else v.addEventListener("loadedmetadata", seek, { once: true });
    }
    // the window behind keeps still, and gives the keyboard back
    const root = document.documentElement, scroll = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = scroll;
      if (before?.isConnected && before !== document.body) before.focus();
    };
  }, [kind, withRename]);

  useEffect(() => {
    if (kind === "none") return;
    skip.current?.focus({ focusVisible: false } as FocusOptions);
    if (waits) return introShown();
    const v = withRename ? rename.current : trailer.current;
    if (v) void start(v);
  }, [kind, withRename, waits, start]);

  useEffect(() => {
    if (kind === "none") return;
    let raf = 0;
    const tick = () => {
      const now = trailer.current?.currentTime ?? 0;
      let n = -1;
      INTRO_LINES.forEach(([a, b], i) => {
        if (now >= a) n = 2 * i + 1;
        if (now >= b) n = 2 * i + 2;
      });
      setTime(n);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const onKey = (e: KeyboardEvent) => {
      // nothing behind the film hears the keyboard
      e.stopPropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        leave();
      }
      if (e.key !== "Tab" || !box.current) return;
      const all = [...box.current.querySelectorAll<HTMLElement>("button")], i = all.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [kind, leave]);

  if (kind === "none") return null;
  const hush = () => {
    const m = !muted;
    setMuted(m);
    for (const x of [trailer.current, rename.current]) if (x) x.muted = m;
  };
  const first = withRename && !main;
  return (
    <div ref={box} className={leaving ? "intro out" : "intro"} role="dialog" aria-modal="true" aria-label={t("app.title")}>
      <div className="intro-film">
        <Film name="trailer" at={trailer} style={{ visibility: first ? "hidden" : undefined }} onEnded={leave} onPlaying={introShown} onFail={fail} />
        {withRename && <Film name="rename" at={rename} style={{ visibility: first ? undefined : "hidden" }} onEnded={toTrailer} onPlaying={introShown} onFail={toTrailer} />}
        {waits && <img src="/intro/poster.jpg" alt="" />}
        <div className="intro-says">
          {INTRO_LINES.map(([, , key], i) => (
            <p key={key} className={time < 2 * i + 1 ? "" : time === 2 * i + 1 ? "on" : "off"} aria-hidden={time !== 2 * i + 1}><span>{t(key)}</span></p>
          ))}
        </div>
      </div>
      <div className="intro-keys">
        {waits
          ? <button type="button" className="intro-key" onClick={() => setWaits(false)}>{t("nb.play")}</button>
          : (
            <button type="button" className="intro-key intro-sound" aria-label={t("disp.sound")} aria-pressed={!muted} onClick={hush}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.6L12.5 19V5L7.6 9.5z" fill="currentColor" /><path d={muted ? "m16 9.5 5 5m0-5-5 5" : "M15.8 9a4.3 4.3 0 0 1 0 6m2.4-8.4a7.6 7.6 0 0 1 0 10.8"} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
            </button>
          )}
        <button ref={skip} type="button" className="intro-key" onClick={leave}>{t("intro.skip")}</button>
      </div>
    </div>
  );
}
