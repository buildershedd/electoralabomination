// The strip along the top of the page in real-time mode: live or final, the clock, the latest news,
// and the controls for the clock.
import { toPageTop } from "../pageScroll.ts";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { NIGHT_END, type Contest } from "../../engine/night.ts";
import { t } from "../../i18n/core.ts";
import { RunCtx } from "../context.ts";
import { LIVE_SPEEDS, liveClock, liveMinute, nextUpdateAt, restartLive, setLiveSpeed, skipLive, speedText, startLive, stopLive, toggleLivePause, updatesOf, updateText, useLive } from "./live.ts";
import { MissControl } from "../night/Night.tsx";
import { liveVoiceOn, onTheWeb, resetLiveVoice, sayLiveUpdate, setLiveVoice, stopLiveVoice } from "./voice.ts";
import { seatName } from "../seatNames.ts";
import { Tip } from "../Tip.tsx";
import { Ico } from "../Ico.tsx";

/** back up to the headline and map, where the count shows, when the button that started it is below them */
const toTheCount = () => {
  const top = document.querySelector(".finding");
  if (top && top.getBoundingClientRect().top < 0) toPageTop();
};

/** starts the count on this page, or leaves it */
export const toggleLive = (on: boolean) => (on ? stopLive() : (startLive(), toTheCount()));

/** the button beside Watch election night */
export function LiveButton() {
  const c = useLive();
  if (useContext(RunCtx).settings.primary) return null;
  return (
    <div className="live-entry">
      <button type="button" className="ib-btn live-btn" aria-pressed={c.on} onClick={() => toggleLive(c.on)}>
        <Ico n="clock" />
        <Tip text={t("live.openNote")}>{t(c.on ? "live.leave" : "live.open")}</Tip>
      </button>
    </div>
  );
}

export function LiveBar() {
  const { live, run, settings } = useContext(RunCtx);
  const c = useLive();
  const [web, setWeb] = useState(false);
  const [voice, setVoice] = useState(true);
  const heard = useRef<string | null>(null);
  const [, setTick] = useState(0);
  useEffect(() => {
    setWeb(onTheWeb());
    setVoice(liveVoiceOn());
  }, []);
  useEffect(() => {
    if (c.paused) return;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [c.paused]);
  const byId = useMemo(() => new Map(run.entities.map((e) => [e.id, e])), [run]);
  const night = live?.night;
  const minute = live ? liveMinute(c) : 0;
  const placeName = (x: Contest) => (x.district === null ? (byId.get(x.place)?.name ?? x.place) : (seatName(byId.get(x.place), x.district) ?? t("nb.district", { state: byId.get(x.place)?.name ?? x.place, n: x.district + 1 })));
  const ups = night ? updatesOf(night) : [];
  let last = -1;
  for (let i = 0; i < ups.length && ups[i].at <= minute; i++) last = i;
  let shown = last;
  for (let i = last; i >= 0 && minute - ups[i].at < 3; i--) if (ups[i].kind === "call") shown = i;
  const u = shown >= 0 ? ups[shown] : null;
  const line = u && night ? updateText(u, night, settings, placeName) : "";
  const lineId = u ? `${u.at}|${u.kind}|${u.c.place}|${u.c.district ?? ""}` : "";
  useEffect(() => {
    if (!web || !voice || c.paused) return;
    // nothing on the ticker yet: remember the blank, so the first line that arrives is read
    if (!u) {
      if (heard.current === null) heard.current = "";
      return;
    }
    // the line already on screen when real time opens is not read; the next change is
    if (heard.current === null) {
      heard.current = lineId;
      return;
    }
    if (heard.current === lineId) return;
    heard.current = lineId;
    sayLiveUpdate(lineId, line, u.kind, c.speed);
  }, [web, voice, c.paused, c.speed, lineId, line, u]);
  useEffect(() => () => stopLiveVoice(), []);
  if (!live || !night) return null;
  const done = minute >= NIGHT_END;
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
        <MissControl night={night} className="live-miss" />
        <button type="button" onClick={() => skipLive(night)} disabled={nextUpdateAt(night, minute) === null}>
          {t("live.skip")}
        </button>
        <button type="button" onClick={() => { heard.current = null; resetLiveVoice(); restartLive(); }}>{t("live.restart")}</button>
        {web && (
          <button
            type="button"
            className="live-voice"
            aria-pressed={voice}
            onClick={() => {
              const next = !voice;
              setVoice(next);
              setLiveVoice(next);
              if (!next) stopLiveVoice();
            }}
          >
            {t("live.voice")}
          </button>
        )}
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
