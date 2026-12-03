// The strip along the top of the page in real-time mode: live or final, the clock, the latest news,
// and the controls for the clock.
import { useContext, useEffect, useMemo, useState } from "react";
import { NIGHT_END, type Contest } from "../../engine/night.ts";
import { t } from "../../i18n/core.ts";
import { RunCtx } from "../context.ts";
import { LIVE_SPEEDS, liveClock, liveMinute, nextUpdateAt, restartLive, setLiveSpeed, skipLive, speedText, startLive, stopLive, toggleLivePause, updatesOf, updateText, useLive } from "./live.ts";

/** the button beside Watch election night */
export function LiveButton() {
  const c = useLive();
  return (
    <div className="live-entry">
      <button type="button" className="ib-btn live-btn" aria-pressed={c.on} onClick={() => (c.on ? stopLive() : startLive())}>
        {t(c.on ? "live.leave" : "live.open")}
      </button>
      <span className="night-note">{t("live.openNote")}</span>
    </div>
  );
}

export function LiveBar() {
  const { live, run, settings } = useContext(RunCtx);
  const c = useLive();
  const [, setTick] = useState(0);
  useEffect(() => {
    if (c.paused) return;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [c.paused]);
  const byId = useMemo(() => new Map(run.entities.map((e) => [e.id, e.name])), [run]);
  if (!live) return null;
  const { night } = live;
  const minute = liveMinute(c);
  const done = minute >= NIGHT_END;
  const placeName = (x: Contest) => (x.district === null ? (byId.get(x.place) ?? x.place) : t("nb.district", { state: byId.get(x.place) ?? x.place, n: x.district + 1 }));
  const ups = updatesOf(night);
  let last = -1;
  for (let i = 0; i < ups.length && ups[i].at <= minute; i++) last = i;
  // the latest call stays up a while; otherwise the latest batch
  let shown = last;
  for (let i = last; i >= 0 && minute - ups[i].at < 3; i--) if (ups[i].kind === "call") shown = i;
  const u = shown >= 0 ? ups[shown] : null;
  return (
    <div className="live-bar" role="region" aria-label={t("live.title")}>
      <span className={`lv-badge${done ? " final" : ""}`}>{done ? t("live.final") : t("live.live")}</span>
      <span className="live-clock">{t("live.updated", { time: liveClock(minute) })}</span>
      <span className={`live-news${u?.kind === "call" ? " call" : ""}`} aria-live="polite">
        {u ? `${liveClock(u.at, false)} · ${updateText(u, night, settings, placeName)}` : t("live.noUpdates")}
      </span>
      <span className="live-ctl">
        <button type="button" onClick={toggleLivePause} aria-pressed={c.paused} disabled={done}>
          {t(c.paused ? "live.resume" : "live.pause")}
        </button>
        <label>
          <span>{t("live.speed")}</span>
          <select value={c.speed} onChange={(e) => setLiveSpeed(Number(e.target.value))}>
            {LIVE_SPEEDS.map((s) => (
              <option key={s} value={s}>
                {speedText(s)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => skipLive(night)} disabled={nextUpdateAt(night, minute) === null}>
          {t("live.skip")}
        </button>
        <button type="button" onClick={restartLive}>{t("live.restart")}</button>
        <button type="button" onClick={stopLive}>{t("live.leave")}</button>
      </span>
    </div>
  );
}

/** the Terminal theme's status line: live or final and the clock, in plain text */
export function TtyLiveClock() {
  const { live } = useContext(RunCtx);
  const c = useLive();
  const [, setTick] = useState(0);
  useEffect(() => {
    if (c.paused) return;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [c.paused]);
  if (!live) return null;
  const m = liveMinute(c);
  return <span className="tty-live">{`[${m >= NIGHT_END ? t("live.final") : t("live.live")}] ${liveClock(m)} ${speedText(c.speed).replace("×", "x")}`}</span>;
}
