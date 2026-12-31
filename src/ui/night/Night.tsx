// Election night: a simulated broadcast of the count for the Electoral College, in a strict 16:9
// picture: a 3D studio with a magic wall, an anchor desk, reactions to the results, and an optional
// built-in voice reading the captions. Everything on screen is a function of the minute of the night,
// so it can be played, paused, scrubbed and replayed exactly.
import { useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { buildNight, NIGHT_END, type Contest, type Night } from "../../engine/night.ts";
import { withTickets } from "../../engine/tickets.ts";
import type { PartyDef, Settings } from "../../engine/types.ts";
import { ENTITIES } from "../../data/base.ts";
import { useTheme, usePrefs } from "../../state/prefs.ts";
import { chineseNumerals, fmt, isLatin, lang, num, pct, romanInt, romanNumerals, shownName, t, zhClock, type Key } from "../../i18n/core.ts";
import { regionOf } from "../../data/regions.ts";
import { RunCtx, sim } from "../context.ts";
import { buildScript, events, type Namer, talks } from "../nightScript.ts";
import { unlockAudio } from "../../tts/synth.ts";
import { onVoices } from "../../tts/device.ts";
import { neuralProgress, neuralState, onNeural } from "../../tts/neural.ts";
import { neuralLangs, prefetchLine, sayLine, stopAll, voiceFor, type VoicePref } from "../../tts/voice.ts";
import type { TtsLang } from "../../tts/words.ts";
import { cardText, lineString, listText } from "./hud.tsx";
import { useCounties } from "./maps.ts";
import { CAST, CREWS, crew, hostVars, member, roleOf, setHostEdits, speakerOf, speakersOf, type Gender, type HostEdits } from "./cast.ts";
import { planAt, type Scene } from "./plan.ts";
import { LivePicture, VideoPicture } from "./Picture.tsx";
import { frameAt, prerender, QUALITY, type Quality, type Rendered } from "./cv/prerender.ts";
import { loadPictures } from "./cv/draw.ts";
import { NB_LOGO, nbMode, nbPic, picKey, setPicture, shrinkFigure, usePictures } from "../../state/pictures.ts";
import { candidatePortrait } from "../../data/portraits.ts";
import { LOOK_BY_ID, LOOKS, resolveLook, type LookId } from "./looks.ts";
import { PasteImage } from "../PasteImage.tsx";
import { isRight } from "./meters.ts";
import { laugh, laughFor, warmLaughs } from "./laugh.ts";
import { loadMystery, revealMystery } from "../../state/mystery.ts";
import { loadLive } from "../live/live.ts";
import { registerResettable } from "../../state/store.ts";
import { seatName } from "../seatNames.ts";
import { Tip } from "../Tip.tsx";
import { Ico } from "../Ico.tsx";

const SPEEDS = [0.5, 1, 2, 4, 8, 16];

// ── open/closed, polling miss, night number and voice, kept in this browser ─────
interface Ui {
  open: boolean;
  /** the polling miss, in points of margin: negative toward the left-hand party, positive toward the right-hand one */
  miss: number;
  seed: number;
  voice: boolean;
  /** natural device voices when there are any, or always the built-in one */
  voicePref: VoicePref;
  /** lighter effects: null until chosen (then it switches on by itself if the picture can't keep up) */
  lite: boolean | null;
  quality: Quality;
  /** how the broadcast is dressed (looks.ts) */
  look: LookId;
  /** the owner's names and genders for each look's hosts */
  hosts: HostEdits;
}
const KEY = "ea-night";
/** saved host edits, kept only where they make sense */
function cleanHosts(raw: unknown): HostEdits {
  const out: HostEdits = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [look, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!LOOK_BY_ID.has(look as LookId) || !Array.isArray(list)) continue;
    out[look as LookId] = list.slice(0, 3).map((x) => ({
      name: typeof x?.name === "string" ? x.name.slice(0, 40) : undefined,
      gender: x?.gender === "f" || x?.gender === "m" ? x.gender : undefined,
    }));
  }
  return out;
}
const DEFAULT_NIGHT: Ui = { open: false, miss: 0, seed: 1, voice: false, voicePref: "auto", lite: null, quality: "standard", look: "studio", hosts: {} };
let ui: Ui = DEFAULT_NIGHT;
const subs = new Set<() => void>();
/** Read saved night settings after the page is in the browser. */
export function loadNightPrefs() {
  if (typeof localStorage === "undefined") return;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    ui = {
      open: false,
      // saved as pmiss since it became signed (an old unsigned miss isn't a direction)
      miss: Number.isFinite(s.pmiss) ? Math.max(-20, Math.min(20, s.pmiss)) : 0,
      seed: Number.isFinite(s.seed) ? s.seed : 1,
      voice: !!s.voice,
      voicePref: s.voicePref === "builtin" || s.voicePref === "neural" ? s.voicePref : "auto",
      lite: typeof s.lite === "boolean" ? s.lite : null,
      quality: s.quality in QUALITY ? s.quality : "standard",
      look: LOOK_BY_ID.has(s.look) ? s.look : "studio",
      hosts: cleanHosts(s.hosts),
    };
    setHostEdits(ui.hosts);
  } catch {
    ui = DEFAULT_NIGHT;
  }
  subs.forEach((f) => f());
  loadMystery();
  loadLive();
}
function setNight(p: Partial<Ui>) {
  ui = { ...ui, ...p };
  setHostEdits(ui.hosts);
  try {
    localStorage.setItem(KEY, JSON.stringify({ pmiss: ui.miss, seed: ui.seed, voice: ui.voice, voicePref: ui.voicePref, lite: ui.lite, quality: ui.quality, look: ui.look, hosts: ui.hosts }));
  } catch {
    /* storage unavailable */
  }
  subs.forEach((f) => f());
}
/** What a scenario file keeps of election night: the look, host edits, seed and polling miss, when changed. */
export function nightScenario(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (ui.look !== DEFAULT_NIGHT.look) out.look = ui.look;
  if (Object.keys(ui.hosts).length) out.hosts = ui.hosts;
  if (ui.seed !== DEFAULT_NIGHT.seed) out.seed = ui.seed;
  if (ui.miss !== DEFAULT_NIGHT.miss) out.pmiss = ui.miss;
  return out;
}
/** Take election night's setup from a scenario file (anything missing goes back to the default). */
export function applyNightScenario(raw: Record<string, unknown> | undefined) {
  const s = raw ?? {};
  setNight({
    look: LOOK_BY_ID.has(s.look as LookId) ? (s.look as LookId) : DEFAULT_NIGHT.look,
    hosts: cleanHosts(s.hosts),
    seed: typeof s.seed === "number" && Number.isFinite(s.seed) ? s.seed : DEFAULT_NIGHT.seed,
    miss: typeof s.pmiss === "number" && Number.isFinite(s.pmiss) ? Math.max(-20, Math.min(20, s.pmiss)) : DEFAULT_NIGHT.miss,
  });
}
registerResettable({
  snapshot: () => nightScenario(),
  clear: () => applyNightScenario(undefined),
  restore: (snap) => applyNightScenario(snap as Record<string, unknown>),
});
const useNightUi = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => ui,
    () => ui,
  );

/** the night's seed and polling miss (the real-time results page counts the same night) */
export function useNightPick() {
  const u = useNightUi();
  return { seed: u.seed, miss: u.miss };
}

/** set the polling miss, in points (below 0 toward the left-hand ticket), for the broadcast and real time alike */
export const setMiss = (n: number) => setNight({ miss: Math.max(-20, Math.min(20, n)) });

/** The polling miss: how far the night strays from the polls, and toward whom. The broadcast and the
 *  real-time page share it. The label follows the slider at once; the night is recounted when it rests. */
export function MissControl({ night, className, disabled }: { night: Night; className: string; disabled?: boolean }) {
  const { miss } = useNightUi();
  const [at, setAt] = useState(miss);
  useEffect(() => setAt(miss), [miss]);
  useEffect(() => {
    if (at === miss) return;
    const id = setTimeout(() => setMiss(at), 140);
    return () => clearTimeout(id);
  }, [at, miss]);
  const text = at === 0 ? t("nb.missNone") : t("nb.missToward", { p: night.parties[at < 0 ? night.pair[0] : night.pair[1]].short, n: num(Math.abs(at), 1) });
  return (
    <label className={className}>
      <span><Tip text={t("nb.randomNote")}>{t("nb.random")}</Tip></span>
      <input type="range" min={-20} max={20} step={0.5} value={at} disabled={disabled} onChange={(e) => setAt(Number(e.target.value))} aria-valuetext={text} />
      <output>{text}</output>
    </label>
  );
}

/** The button in President mode that opens the broadcast. */
/** open the election-night broadcast (the Terminal theme's `night` command) */
export const openNight = () => setNight({ open: true });
/** lighter effects, as Preferences has them */
export const useLighter = () => !!useNightUi().lite;
export const setLighter = (on: boolean) => setNight({ lite: on });

export function NightButton() {
  if (useContext(RunCtx).settings.primary) return null;
  return (
    <div className="night-entry">
      <button type="button" className="night-btn" onClick={() => setNight({ open: true })}>
        <span className="night-dot" aria-hidden="true" />
        <Ico n="tv" />
        <Tip text={t("nb.watchNote")}>{t("nb.watch")}</Tip>
      </button>
    </div>
  );
}

/** Rendered once at the root: the broadcast, when it's open. */
export function NightLayer() {
  const u = useNightUi();
  const { settings } = useContext(RunCtx);
  if (!u.open || settings.chamber !== "president") return null;
  return <NightView />;
}

export function clockText(tm: number): string {
  const h24 = (18 + Math.floor(tm / 60)) % 24;
  const m = Math.floor(tm % 60);
  if (isLatin()) return `${fmt(((h24 + 11) % 12) + 1)}:${romanNumerals() ? romanInt(m) : String(m).padStart(2, "0")} ${h24 >= 12 ? "P.M." : "A.M."}`;
  if (chineseNumerals()) return zhClock(h24, m);
  return new Intl.DateTimeFormat(lang().locale, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date(Date.UTC(2000, 0, 1, h24, m)));
}

/** the time with its zone: Eastern, or (a map without the US) the map's own time */
const stampText = (night: Night, tm: number) => (night.local ? clockText(tm) : t("nb.clock", { time: clockText(tm) }));
/** the map's name for the titles: the country or region counted, or just "Election Night" */
function nightTitle(settings: Settings): string {
  const r = regionOf(settings);
  return r === "usa" ? t("nb.nation") : r === "custom" || r === "legacy" ? t("nb.show") : t(`region.${r}` as Key);
}

export function useNames(settings: Settings, parties: PartyDef[]) {
  return useMemo(() => {
    const pres = (j: number) => settings.tickets[parties[j]?.id]?.pres.name.trim() ?? "";
    return {
      screen: (j: number) => shownName(pres(j)) || t("tk.unnamed", { party: parties[j]?.name ?? "" }),
      spoken: (j: number) => shownName(pres(j)) || t("nd.who", { party: parties[j]?.name ?? "" }),
    };
  }, [settings, parties]);
}

const ACCENT: Record<string, string> = { encyclopedia: "#ffcc33", ddhq: "#f5c400", night: "#7fd3ff", nyt: "#ffffff", terminal: "#55ffff", broadsheet: "#efe2b8", charter: "#e0bd73", civics: "#ffe066", blueprint: "#9fd3ff", contrast: "#ffff00" };
const WALL: Record<string, string> = { encyclopedia: "#132a5c", blueprint: "#0d2f63", terminal: "#00006e", night: "#08112e", ddhq: "#0b0b0e", charter: "#2a1b0c", broadsheet: "#16130e", civics: "#13203a", contrast: "#000000" };

/** the last pre-rendered night, kept while the page is open (it's big: one at a time) */
let kept: Rendered | null = null;

/** A night that is really happening (Weekly Elections): its count so far and its clock are given, and
 *  there is nothing to pause, skip or reroll. */
export interface Feed {
  night: Night;
  pics: Record<string, string>;
  /** the night's minute now */
  minute: () => number;
  close: () => void;
}

export function NightView({ feed }: { feed?: Feed }) {
  const { run: latest, settings, key: resultKey } = useContext(RunCtx);
  const u = useNightUi();
  const th = useTheme();
  const prefs = usePrefs();
  // a map of the world is still being counted, place by place, long after it opens, and each new count
  // changes the results a little: the show keeps the ones it started with (starting over takes the latest)
  const clock = useRef(0);
  const holding = [resultKey, lang().id, prefs.pinyin, prefs.inscription].join("|");
  const heldRun = useRef({ run: latest, holding });
  if (heldRun.current.holding !== holding || clock.current === 0) heldRun.current = { run: latest, holding };
  const run = heldRun.current.run;
  const own = usePictures();
  const pics = feed?.pics ?? own;
  const eff = useMemo(() => withTickets(settings), [settings]);
  const night = useMemo(() => feed?.night ?? buildNight({ run, settings: eff, entities: sim.nightEntities(settings), homeOf: (id) => sim.homeOf(id), seed: u.seed, miss: u.miss, errors: talks(u.look) }), [feed?.night, run, eff, u.seed, u.miss, u.look]);
  const names = useNames(settings, run.parties);
  const placeName = useMemo(() => {
    const byId = new Map(run.entities.map((e) => [e.id, e]));
    return (c: Contest) => {
      const e = byId.get(c.place);
      const name = e?.name ?? c.place;
      return c.district === null ? name : (seatName(e, c.district) ?? t("nb.district", { state: name, n: c.district + 1 }));
    };
  }, [run]);
  const prior = useMemo(() => {
    const iD = run.parties.findIndex((p) => p.id === "D");
    const iR = run.parties.findIndex((p) => p.id === "R");
    return (c: Contest) => {
      const e = sim.defFor(c.place) ?? ENTITIES.find((x) => x.id === c.place);
      if (!e?.r2024 || c.district !== null) return -1;
      return e.r2024[0] > e.r2024[1] ? iD : iR;
    };
  }, [run]);
  const flipped = useMemo(() => (c: Contest) => {
    const p = prior(c);
    return p >= 0 && p !== c.winner;
  }, [prior]);
  const namer: Namer = useMemo(
    () => ({ place: placeName, who: names.spoken, anchor: shownName(member(u.look, 0).name), clock: clockText, pct: (f: number) => pct(f * 100, 0), pts: (f: number) => num(f * 100, 1), list: listText, prior, look: u.look, hosts: hostVars(u.look, shownName) }),
    [placeName, names, prior, u.look, u.hosts, prefs.pinyin, prefs.zhNum, prefs.inscription, prefs.roman],
  );
  const script = useMemo(() => buildScript(night, namer), [night, namer]);
  const marks = useMemo(() => events(script), [script]);
  const counties = useCounties(night);
  const look = useMemo(() => resolveLook(u.look, ACCENT[th.id] ?? "#ffd23f", WALL[th.id] ?? "#0a1430"), [u.look, th.id]);
  const accent = look.accent;
  const wall = look.wall;
  const scene: Scene = useMemo(
    () => ({ night, script, marks, names, placeName, flipped, settings, counties, clockText, stamp: (tm: number) => stampText(night, tm), title: nightTitle(settings), accent, wall, look }),
    [night, script, marks, names, placeName, flipped, settings, counties, accent, wall, look],
  );
  const reduced = useMemo(() => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const langId = lang().id;
  const painterOpts = useMemo(
    () => ({
      fonts: { head: look.head ? `${look.head}, ${th.head}` : th.head, body: look.body ? `${look.body}, ${th.font}` : th.font, locale: lang().locale, rtl: langId === "he" },
      pics: {
        pic: (j: number) => {
          const id = night.parties[j]?.id ?? "";
          return pics[picKey(id, "pres")] || candidatePortrait(settings.tickets[id]?.pres.name ?? "", settings.year);
        },
        name: (j: number) => settings.tickets[night.parties[j]?.id]?.pres.name ?? "",
        logo: pics[NB_LOGO],
        person: (who: number) => (look.id === "studio" && pics[nbPic(who)] ? { src: pics[nbPic(who)], mode: pics[nbMode(who)] === "figure" ? ("figure" as const) : ("head" as const) } : null),
      },
      lite: !!u.lite,
      reduced,
      hosts: u.hosts,
    }),
    [th.head, th.font, look, langId, pics, night, settings, u.lite, reduced, u.hosts],
  );

  // ── the voice ──────────────────────────────────────────────────────────────
  const [, setVoicesTick] = useState(0);
  useEffect(() => {
    const stop = onVoices(() => setVoicesTick((n) => n + 1));
    const stopN = onNeural(() => setVoicesTick((n) => n + 1));
    return () => {
      stop();
      stopN();
    };
  }, []);
  const voiceKind = voiceFor(langId, u.voicePref);

  // ── pre-rendered video ─────────────────────────────────────────────────────
  const renderKey = useMemo(() => JSON.stringify([settings, u.seed, u.miss, langId, prefs.pinyin, prefs.zhNum, prefs.inscription, prefs.roman, th.id, u.look, u.hosts, u.quality, u.voice ? voiceKind : null, !!u.lite, Object.entries(pics).map(([k, v]) => k + v.length + v.slice(-24))]), [settings, u.seed, u.miss, langId, prefs.pinyin, prefs.zhNum, prefs.inscription, prefs.roman, th.id, u.look, u.hosts, u.quality, u.voice, voiceKind, u.lite, pics]);
  const [rendered, setRendered] = useState<Rendered | null>(kept);
  const [mode, setMode] = useState<"live" | "video">(kept && kept.key === renderKey ? "video" : "live");
  const [job, setJob] = useState<{ done: number; total: number; started: number; ctl: AbortController } | null>(null);
  const [renderError, setRenderError] = useState("");
  const stale = !!rendered && rendered.key !== renderKey;
  const useVideo = !feed && mode === "video" && !!rendered;
  const video = useRef<HTMLVideoElement | null>(null);

  const [minute, setMinute] = useState(0);
  const [playing, setPlaying] = useState(!reduced);
  const [speed, setSpeed] = useState(1);
  const hold = useRef(false);
  const holdSince = useRef(0);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const [slow, setSlow] = useState(false);
  const [custom, setCustom] = useState(false);

  // a real night keeps real time
  const minuteOf = feed?.minute;
  useEffect(() => {
    if (!minuteOf) return;
    const step = () => {
      clock.current = minuteOf();
      setMinute(Math.floor(clock.current));
    };
    step();
    setPlaying(true);
    const id = setInterval(step, 500);
    return () => clearInterval(id);
  }, [minuteOf]);

  // the live clock: a minute of night per second, waiting while a line is read
  useEffect(() => {
    if (!playing || useVideo || minuteOf) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      const waiting = hold.current && speedRef.current <= 2 && now - holdSince.current < 12000;
      if (!waiting) clock.current = Math.min(NIGHT_END, clock.current + dt * speedRef.current);
      const m = Math.floor(clock.current);
      setMinute((old) => (old === m ? old : m));
      if (clock.current >= NIGHT_END) {
        setPlaying(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, useVideo, minuteOf]);

  // the video plays, pauses and changes speed with the controls
  useEffect(() => {
    const v = video.current;
    if (!useVideo || !v || !rendered) return;
    v.playbackRate = speed * rendered.rate;
    if (playing) void v.play().catch(() => setPlaying(false));
    else v.pause();
  }, [useVideo, playing, speed, rendered]);
  const lastVideoT = useRef(0);
  const onVideoTime = (m: number, secs: number) => {
    clock.current = m;
    const mm = Math.floor(m);
    setMinute((old) => (old === mm ? old : mm));
    // lines are read at their times (not when skipping around, nor fast)
    const r = rendered!;
    if (u.voice && voiceKind && playing && speedRef.current <= 2 && secs > lastVideoT.current && secs - lastVideoT.current < 0.5) {
      const line = r.lines.find((l) => l.t > lastVideoT.current && l.t <= secs);
      if (line) void sayLine(line.text, langId as TtsLang, speakerOf(u.look, line.who), speakersOf(u.look), r.voice ?? voiceKind, line.buffer);
    }
    lastVideoT.current = secs;
  };

  const seek = (m: number) => {
    const x = Math.max(0, Math.min(NIGHT_END, Math.round(m)));
    clock.current = x;
    stopAll();
    setMinute(x);
    if (useVideo && video.current && rendered) {
      const secs = frameAt(rendered, x) / rendered.fps;
      video.current.currentTime = secs;
      lastVideoT.current = secs;
    }
  };
  // Mystery: the results show once the night is over
  useEffect(() => {
    if (minute >= NIGHT_END) revealMystery(resultKey);
  }, [minute, resultKey]);
  const next = () => seek(marks.find((m) => m > minute) ?? NIGHT_END);
  const prev = () => seek([...marks].reverse().find((m) => m < minute) ?? 0);

  // the plan for this minute (captions for the voice in live mode, and the screen reader's text)
  const plan = useMemo(() => planAt(scene, minute, playing), [scene, minute, playing]);
  const capText = plan.cap ? lineString(plan.cap.line) : "";
  useEffect(() => {
    if (useVideo || !u.voice || !voiceKind || !playing || speed > 4 || !plan.cap) return;
    hold.current = true;
    holdSince.current = performance.now();
    let live = true;
    sayLine(capText, langId as TtsLang, speakerOf(u.look, plan.cap.line.who), speakersOf(u.look), voiceKind).then(() => {
      if (live) hold.current = false;
    });
    return () => {
      live = false;
      hold.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.capKey, u.voice, playing, useVideo]);
  // neural voices take a moment to make a line, so the next few are made ahead while this one plays
  const ahead = useRef(new Set<string>());
  useEffect(() => ahead.current.clear(), [scene]);
  useEffect(() => {
    if (useVideo || !u.voice || voiceKind !== "neural") return;
    let found = 0;
    const seen = new Set<string>();
    for (let m = minute; m <= Math.min(NIGHT_END, minute + 40) && found < 3; m++) {
      const p = planAt(scene, m, true);
      if (!p.cap || !p.capKey || p.capKey === plan.capKey || seen.has(p.capKey)) continue;
      seen.add(p.capKey);
      if (ahead.current.has(p.capKey)) {
        found++;
        continue;
      }
      ahead.current.add(p.capKey);
      if (ahead.current.size > 400) ahead.current.clear();
      prefetchLine(lineString(p.cap.line), speakerOf(u.look, p.cap.line.who), voiceKind);
      found++;
    }
  }, [minute, scene, u.voice, voiceKind, useVideo, u.look, plan.capKey]);
  useEffect(() => {
    if (!playing || !u.voice) stopAll();
  }, [playing, u.voice]);
  useEffect(() => () => stopAll(), []);

  // Neon Stream laughs when a call goes its way. One laugh per minute, and only while the night is actually playing.
  const laughedAt = useRef(-1);
  useEffect(() => {
    if (u.look !== "neon" || !playing || speed > 2) return;
    if (minute < laughedAt.current) laughedAt.current = -1;
    const m = plan.moment;
    if (!m || m.start !== minute || laughedAt.current === minute) return;
    const theirs = m.party >= 0 && isRight(night.parties[m.party]);
    const kind = laughFor(m.kind, theirs);
    if (!kind) return;
    laughedAt.current = minute;
    laugh(kind);
  }, [minute, playing, speed, u.look, plan.moment, night.parties]);

  const startRender = async () => {
    stopAll();
    setPlaying(false);
    setRenderError("");
    const ctl = new AbortController();
    setJob({ done: 0, total: 1, started: performance.now(), ctl });
    try {
      await loadPictures([...night.parties.map((p) => pics[picKey(p.id, "pres")] || candidatePortrait(settings.tickets[p.id]?.pres.name ?? "", settings.year)), pics[NB_LOGO], pics[nbPic(0)], pics[nbPic(1)], pics[nbPic(2)]]);
      const r = await prerender(scene, {
        quality: u.quality,
        painter: painterOpts,
        voice: u.voice && voiceKind ? { kind: voiceKind, lang: langId as TtsLang } : null,
        key: renderKey,
        signal: ctl.signal,
        onProgress: (done, total) => setJob((j) => (j && j.ctl === ctl ? { ...j, done, total } : j)),
      });
      if (kept) URL.revokeObjectURL(kept.url);
      kept = r;
      setRendered(r);
      setMode("video");
      lastVideoT.current = 0;
      clock.current = 0;
      setMinute(0);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setRenderError((e as Error).message || String(e));
    }
    setJob(null);
  };

  // full screen and keys
  const root = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const f = () => setFull(document.fullscreenElement === root.current);
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else root.current?.requestFullscreen?.().catch(() => {});
  };
  const close = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    job?.ctl.abort();
    stopAll();
    if (feed) feed.close();
    else setNight({ open: false });
  };
  const playBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    playBtn.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);
  const onKey = (e: { key: string; shiftKey: boolean; target: EventTarget; preventDefault: () => void }) => {
    const tag = (e.target as HTMLElement).tagName;
    const typing = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA";
    if (e.key === "Escape" && !document.fullscreenElement) {
      e.preventDefault();
      close();
    } else if (feed) return;
    else if (!typing && e.key === " " && tag !== "BUTTON") {
      e.preventDefault();
      setPlaying((p) => !p);
    } else if (!typing && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
      e.preventDefault();
      seek(minute + (e.key === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 10 : 1));
    } else if (!typing && e.key === "n") next();
    else if (!typing && e.key === "p") prev();
  };
  // the live picture reports how smoothly it runs: lighter effects first, then a hint to pre-render
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const onFps = (fps: number) => {
    if (!playingRef.current) return;
    if (fps < 24 && ui.lite === null) setNight({ lite: true });
    else if (fps < 20) setSlow(true);
  };

  const eta = job && job.done > 30 ? ((performance.now() - job.started) / job.done) * (job.total - job.done) : 0;
  return (
    <div className={`nb-root${full ? " full" : ""}${u.lite ? " lite" : ""}`} ref={root} role="dialog" aria-modal="true" aria-label={t("nb.dialog")} onKeyDown={onKey} style={{ ["--nb-accent" as string]: accent, ["--nb-wall" as string]: wall }}>
      {useVideo ? (
        <VideoPicture r={rendered!} video={video} onTime={onVideoTime} onEnd={() => setPlaying(false)} />
      ) : (
        <LivePicture scene={scene} painter={painterOpts} clock={clock} playing={playing} onFps={onFps} />
      )}
      <span className="sr-only" aria-live="polite">
        {plan.card ? cardText(plan.card, night, names, placeName) : capText}
      </span>
      <div className="nb-controls">
        <div className="nb-row">
          {feed ? (
            <output className="nb-time">{stampText(night, minute)}</output>
          ) : (
          <>
          <button
            type="button"
            ref={playBtn}
            className="nb-play"
            disabled={!!job}
            onClick={() => {
              unlockAudio();
              if (u.look === "neon") void warmLaughs();
              if (minute >= NIGHT_END) {
                seek(0);
                setPlaying(true);
              } else setPlaying((p) => !p);
            }}
            aria-pressed={playing}
          >
            {t(playing ? "nb.pause" : "nb.play")}
          </button>
          <button type="button" onClick={prev} aria-label={t("nb.prev")} title={t("nb.prev")}>
            ⏮
          </button>
          <button type="button" onClick={next} aria-label={t("nb.next")} title={t("nb.next")}>
            ⏭
          </button>
          <button type="button" onClick={() => (seek(0), setPlaying(!reduced))}>{t("nb.restart")}</button>
          <label className="nb-time">
            <span className="sr-only">{t("nb.time")}</span>
            <input type="range" min={0} max={NIGHT_END} step={1} value={minute} aria-valuetext={stampText(night, minute)} onChange={(e) => seek(Number(e.target.value))} />
            <output>{stampText(night, minute)}</output>
          </label>
          <label className="nb-speed">
            <span>{t("nb.speed")}</span>
            <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
              {SPEEDS.map((s) => (
                <option key={s} value={s}>
                  {romanNumerals() ? `×${s === 0.5 ? "S" : romanInt(s)}` : `${num(s, s % 1 ? 1 : 0)}×`}
                </option>
              ))}
            </select>
          </label>
          </>
          )}
          <button type="button" onClick={toggleFull}>{t(full ? "nb.exitFull" : "nb.full")}</button>
          <button type="button" className="nb-close" ref={feed ? playBtn : undefined} onClick={close}>{t("nb.close")}</button>
        </div>
        <div className="nb-row nb-row2">
          {!feed && (
          <>
          <MissControl night={night} className="nb-random" disabled={!!job} />
          <span className="nb-seed">
            {t("nb.seed")} <b>{fmt(u.seed)}</b>
          </span>
          <button type="button" disabled={!!job} onClick={() => setNight({ seed: 1 + Math.floor(Math.random() * 9998) })}>{t("nb.reroll")}</button>
          </>
          )}
          <label className="nb-voice">
            <input type="checkbox" checked={!!u.lite} onChange={(e) => setNight({ lite: e.target.checked })} />
            <span>{t("nb.lite")}</span>
          </label>
          {voiceKind ? (
            <>
              <label className="nb-voice">
                <input
                  type="checkbox"
                  checked={u.voice}
                  onChange={(e) => {
                    unlockAudio();
                    setNight({ voice: e.target.checked });
                  }}
                />
                <span>{t("nb.voice")}</span>
              </label>
              <label className="nb-speed">
                <span className="sr-only">{t("nb.voiceKind")}</span>
                <select value={u.voicePref} onChange={(e) => setNight({ voicePref: e.target.value as VoicePref })} aria-label={t("nb.voiceKind")}>
                  <option value="auto">{voiceFor(langId, "auto") === "device" ? t("nb.voiceDevice") : t("nb.voiceBuiltin")}</option>
                  <option value="builtin">{t("nb.voiceBuiltin")}</option>
                  {neuralLangs(langId) && <option value="neural">{t("nb.voiceNeural")}</option>}
                </select>
              </label>
              {u.voicePref === "neural" && neuralLangs(langId) && neuralState() === "loading" && <span className="nb-miss">{t("nb.neuralLoading", { p: pct(neuralProgress() * 100, 0) })}</span>}
              {u.voicePref === "neural" && neuralLangs(langId) && neuralState() === "failed" && <span className="nb-miss">{t("nb.neuralFail")}</span>}
            </>
          ) : (
            <span className="nb-voice-off">{t("nb.voiceOff")}</span>
          )}
        </div>
        <div className="nb-row nb-row3">
          {job ? (
            <>
              <progress className="nb-progress" max={job.total} value={job.done} />
              <span className="nb-render-status">
                {t("nb.rendering", { p: pct((job.done / Math.max(1, job.total)) * 100, 0) })}
                {eta > 0 ? ` · ${t("nb.eta", { n: Math.max(1, Math.round(eta / 60000)) })}` : ""}
              </span>
              <button type="button" onClick={() => job.ctl.abort()}>{t("nb.cancel")}</button>
            </>
          ) : (
            <>
              {!feed && (
              <button type="button" className="nb-prerender" onClick={startRender}>
                <Tip text={t("nb.prerenderNote")}>{t("nb.prerender")}</Tip>
              </button>
              )}
              <label className="nb-speed nb-look">
                <span>{t("nb.look")}</span>
                <select value={u.look} onChange={(e) => setNight({ look: e.target.value as LookId })}>
                  {LOOKS.map((l) => (
                    <option key={l.id} value={l.id}>{t(l.label)}</option>
                  ))}
                </select>
              </label>
              <label className="nb-speed">
                <span>{t("nb.quality")}</span>
                <select value={u.quality} onChange={(e) => setNight({ quality: e.target.value as Quality })}>
                  <option value="fast">{t("nb.qFast")}</option>
                  <option value="standard">{t("nb.qStandard")}</option>
                  <option value="sharp">{t("nb.qSharp")}</option>
                </select>
              </label>
              {rendered && (
                <span className="nb-mode" role="group" aria-label={t("nb.picture")}>
                  <button type="button" aria-pressed={mode === "live"} onClick={() => (stopAll(), setMode("live"))}>
                    {t("nb.modeLive")}
                  </button>
                  <button
                    type="button"
                    aria-pressed={mode === "video"}
                    onClick={() => {
                      stopAll();
                      setMode("video");
                      lastVideoT.current = 0;
                      requestAnimationFrame(() => seek(minute));
                    }}
                  >
                    {t("nb.modeVideo")}
                  </button>
                </span>
              )}
              <button type="button" aria-expanded={custom} aria-controls="nb-custom" onClick={() => setCustom((c) => !c)}>
                {t("nb.customize")}
              </button>
              {rendered && (
                <a className="nb-save" href={rendered.url} download={`elabs-night.${rendered.ext}`}>
                  {t("nb.saveVideo")}
                </a>
              )}
              {stale && <span className="nb-note-inline">{t("nb.renderStale")}</span>}
              {renderError && <span className="nb-note-inline err">{t("nb.renderFail", { why: renderError })}</span>}
              {slow && !rendered && <span className="nb-note-inline">{t("nb.slowHint")}</span>}
            </>
          )}
        </div>
        {custom && <Customize pics={pics} look={u.look} hosts={u.hosts} />}
        {reduced && <p className="nb-note">{t("nb.reduced")}</p>}
      </div>
    </div>
  );
}

/** the broadcast's own pictures: a network logo, and a picture for each presenter (head or whole figure) */
function Customize({ pics, look, hosts }: { pics: Record<string, string>; look: LookId; hosts: HostEdits }) {
  const [bad, setBad] = useState("");
  const upload = (key: string, max: number) => async (ev: { target: HTMLInputElement }) => {
    const f = ev.target.files?.[0];
    ev.target.value = "";
    if (f) await take(key, max, f);
  };
  const take = async (key: string, max: number, f: File) => {
    try {
      setPicture(key, await shrinkFigure(f, max));
      setBad("");
    } catch {
      setBad(key);
    }
  };
  const row = (key: string, label: string, sub: string, max: number, mode?: string) => (
    <div className="nb-custom-row" key={key}>
      <span className="nb-custom-pic" aria-hidden="true">{pics[key] ? <img src={pics[key]} alt="" /> : null}</span>
      <span className="nb-custom-name">
        <b><Tip text={key === NB_LOGO ? t("nb.customNote") : undefined}>{label}</Tip></b>
        {sub && <small>{sub}</small>}
      </span>
      <label className="chip file-chip">
        {t("tk.upload")}
        <input type="file" accept="image/*" onChange={upload(key, max)} aria-label={`${t("tk.upload")}: ${label}`} />
      </label>
      <PasteImage onFile={(f) => void take(key, max, f)} label={label} search={key === NB_LOGO ? "election night logo" : sub || label} />
      {mode && pics[key] && (
        <select value={pics[mode] === "figure" ? "figure" : "head"} onChange={(e) => setPicture(mode, e.target.value)} aria-label={`${label}: ${t("nb.useAs")}`}>
          <option value="head">{t("nb.head")}</option>
          <option value="figure">{t("nb.figure")}</option>
        </select>
      )}
      {pics[key] && (
        <button type="button" className="chip" onClick={() => (setPicture(key, null), mode && setPicture(mode, null))}>
          {t("tk.removePic")}
        </button>
      )}
      {bad === key && <span className="nb-note-inline err">{t("tk.badPic")}</span>}
    </div>
  );
  return (
    <div className="nb-custom" id="nb-custom">
      {row(NB_LOGO, t("nb.logo"), "", 400)}
      {[0, 1, 2].map((who) => row(nbPic(who), shownName(member("studio", who).name), roleOf(member("studio", who)), 320, nbMode(who)))}
      <Hosts look={look} hosts={hosts} />
    </div>
  );
}

/** the hosts of the look on air: a name and a gender for each, saved in this browser */
function Hosts({ look, hosts }: { look: LookId; hosts: HostEdits }) {
  const base = CREWS[look] ?? CAST;
  const now = crew(look);
  const edit = (i: number, p: { name?: string; gender?: Gender }) => {
    const list = base.map((_, j) => ({ ...(hosts[look]?.[j] ?? {}) }));
    list[i] = { ...list[i], ...p };
    setNight({ hosts: { ...hosts, [look]: list } });
  };
  const changed = (hosts[look] ?? []).some((x) => x && (x.name || x.gender));
  return (
    <fieldset className="nb-hosts">
      <legend>{t("nv.hosts")}</legend>
      {base.map((m, i) => (
        <div className="nb-custom-row" key={`${look}${i}`}>
          <span className="nb-custom-name">
            <b>{shownName(now[i].name)}</b>
            <small>{roleOf(now[i])}</small>
          </span>
          <label className="nb-host-field">
            <span className="sr-only">{t("nv.hostName")}</span>
            <input type="text" maxLength={40} value={hosts[look]?.[i]?.name ?? ""} placeholder={m.name} onChange={(e) => edit(i, { name: e.target.value })} aria-label={`${t("nv.hostName")}: ${m.name}`} />
          </label>
          <label className="nb-host-field">
            <span className="sr-only">{t("nv.gender")}</span>
            <select value={now[i].gender} onChange={(e) => edit(i, { gender: e.target.value === m.gender ? undefined : (e.target.value as Gender) })} aria-label={`${t("nv.gender")}: ${m.name}`}>
              <option value="f">{t("nv.woman")}</option>
              <option value="m">{t("nv.man")}</option>
            </select>
          </label>
        </div>
      ))}
      {changed && (
        <button type="button" className="chip" onClick={() => setNight({ hosts: { ...hosts, [look]: [] } })}>
          {t("nv.hostsReset")}
        </button>
      )}
      <p className="nb-note">{t("nv.hostsNote")}</p>
    </fieldset>
  );
}
