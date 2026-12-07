// @ts-nocheck
// The 3D studio (CSS 3D): a floor with the national map laid on it, the magic wall with Theo, the
// anchor desk, a giant LED back wall, light pylons and moving beams. The camera flies between shots.
import { useContext, useEffect, useMemo, useRef } from "react";
import type { ContestNow, Night, NightNow } from "../../engine/night.ts";
import type { PartyDef, Settings } from "../../engine/types.ts";
import { fmt, num, pct, t } from "../../i18n/core.ts";
import { Avatar } from "../Tickets.tsx";
import { colorOf } from "../util.ts";
import { leadPair } from "../nightScript.ts";
import { Bust, CAST, Theo, type Pose } from "./cast.tsx";
import { drawNation, drawState, fitFrame, ID_TO_FIPS, isExp, MAP_H, MAP_W, placeBox, silhouette, type Counties } from "./maps.ts";
import { StageScale } from "./stage.tsx";
import { geo } from "../../state/geostore.ts";

export type Shot = "wall" | "floor" | "desk" | "wide";
/** camera: look at (x, y, z), turn (rx, ry), then come forward by z0 */
const CAMS: Record<Shot, [number, number, number, number, number, number]> = {
  wall: [-80, -40, -760, 0, -8, -420],
  floor: [220, 370, -420, -50, 0, 20],
  desk: [1120, 40, -700, -3, 0, 220],
  wide: [300, 200, -800, -20, 2, -1150],
};
const camTransform = (s: Shot) => {
  const [x, y, z, rx, ry, z0] = CAMS[s];
  return `translateZ(${z0}px) rotateX(${rx}deg) rotateY(${ry}deg) translate3d(${-x}px, ${-y}px, ${-z}px)`;
};

export interface StudioProps {
  shot: Shot;
  lite: boolean;
  night: Night;
  now: NightNow;
  minute: number;
  counties: Counties;
  race: ContestNow | null;
  names: { screen: (j: number) => string };
  placeName: (c: ContestNow["c"]) => string;
  settings: Settings;
  theoPose: Pose;
  theoTalking: boolean;
  speaking: number;
  deskReact: string;
  glitch: boolean;
  alarm: boolean;
  winColor: string | null;
}

export function Studio(p: StudioProps) {
  return (
    <div className={`nb-world${p.alarm ? " alarm" : ""}`} aria-hidden="true">
      <div className={`nb-cam shot-${p.shot}`} style={{ transform: camTransform(p.shot) }}>
        <div className="nb-sway">
          <div className="nb-floor" />
          <BackWall {...p} />
          <div className="nb-pylon l">
            <Pylon />
          </div>
          <div className="nb-pylon r">
            <Pylon />
          </div>
          {[-1500, -700, 300, 1200, 2000].map((x, i) => (
            <div key={x} className={`nb-beam b${i}`} style={{ ["--x" as string]: `${x}px`, ["--bc" as string]: p.winColor ?? (p.alarm ? "#ff2a2a" : i % 2 ? "rgba(120,170,255,0.55)" : "rgba(255,255,255,0.45)") }} />
          ))}
          <FloorMap {...p} />
          <div className={`nb-wall3d${p.glitch ? " glitch" : ""}`}>
            <MagicWall {...p} />
          </div>
          <div className={`nb-theo pose-${p.theoPose}`}>
            <Theo pose={p.theoPose} talking={p.theoTalking} />
          </div>
          <div className="nb-desk3d">
            <div className="nb-desk-top" />
            {[0, 2].map((who, i) => (
              <svg key={who} className={`nb-deskp p${i}${p.speaking === who ? " talking" : ""} ${p.deskReact}`} viewBox="-180 -110 360 420">
                <Bust look={CAST[who]} />
              </svg>
            ))}
            <div className="nb-desk-front">
              <span>{t("nb.network")}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Pylon() {
  return (
    <div className="nb-pylon-in">
      {Array.from({ length: 14 }, (_, i) => (
        <i key={i} style={{ animationDelay: `${-i * 0.37}s` }} />
      ))}
    </div>
  );
}

function BackWall({ night, now, names }: StudioProps) {
  const [A, B] = leadPair(night);
  return (
    <div className="nb-backwall">
      <div className="nb-bw-glow" />
      <div className="nb-bw-race">
        {[A, B].map((j) => (
          <span key={j} style={{ ["--pc" as string]: colorOf(night.parties[j], true) }}>
            <b>{fmt(now.ev[j])}</b>
            <em>{names.screen(j)}</em>
          </span>
        ))}
      </div>
      <div className="nb-bw-title">{t("nb.show")}</div>
      <div className="nb-bw-maj">{t("nb.toWin", { n: night.majority })}</div>
    </div>
  );
}

/** the national map on the studio floor; states just projected rise out of it */
function FloorMap({ night, now, minute, counties, lite, settings }: StudioProps) {
  const expanded = !!settings.expanded;
  const ref = useRef<HTMLCanvasElement>(null);
  const k = useContext(StageScale);
  useEffect(() => {
    const c = ref.current;
    if (!c || !geo) return;
    const scale = Math.min(lite ? 1 : 1.5, (window.devicePixelRatio || 1) * k * (lite ? 0.8 : 1.2));
    const w = Math.round(MAP_W * scale);
    const h = Math.round(MAP_H * scale);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const g = c.getContext("2d");
    if (g) drawNation(g, w, h, night, now, counties, expanded);
  }, [now, k, counties, night, lite, expanded]);
  const recent = now.contests.filter((x) => x.c.major && x.c.callAt !== null && minute >= x.c.callAt && minute - x.c.callAt < 5 && (ID_TO_FIPS.has(x.c.place) || (expanded && isExp(x.c.place))));
  return (
    <div className="nb-floormap">
      <canvas ref={ref} style={{ width: MAP_W, height: MAP_H }} />
      {recent.map((x) => (
        <Rising key={x.c.id} place={x.c.place} color={colorOf(night.parties[x.c.winner], true)} expanded={expanded} />
      ))}
    </div>
  );
}

function Rising({ place, color, expanded }: { place: string; color: string; expanded: boolean }) {
  const box = useMemo(() => {
    const b = placeBox(place, expanded);
    if (!b) return null;
    const { s, ox, oy } = fitFrame(MAP_W, MAP_H, expanded);
    return { left: ox + b[0] * s, top: oy + b[1] * s, width: Math.max(8, (b[2] - b[0]) * s), height: Math.max(8, (b[3] - b[1]) * s) };
  }, [place, expanded]);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    const c = silhouette(place, color, 420);
    if (!el || !c) return;
    c.style.width = "100%";
    c.style.height = "100%";
    el.replaceChildren(c);
  }, [place, color]);
  if (!box) return null;
  return <div ref={ref} className="nb-rise" style={{ left: box.left - 4, top: box.top - 4, width: box.width + 8, height: box.height + 8 }} />;
}

/** the magic wall: the key race, or the national map when there isn't one */
function MagicWall({ night, now, counties, race, names, placeName, settings, lite }: StudioProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const k = useContext(StageScale);
  const place = race?.c.place ?? null;
  const called = race && race.status === "called" ? race.c.winner : -1;
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const scale = Math.min(lite ? 1 : 1.5, (window.devicePixelRatio || 1) * k * (lite ? 0.8 : 1.1));
    const w = Math.round(820 * scale);
    const h = Math.round(700 * scale);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const g = c.getContext("2d");
    if (!g) return;
    if (place && (ID_TO_FIPS.has(place) || (settings.expanded && isExp(place)))) drawState(g, w, h, place, night, race!.r, called, counties);
    else drawNation(g, w, h, night, now, counties, !!settings.expanded);
  // redraw only when what it shows changes: the state's count, or the nation's when there is no state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place, race?.r, called, k, counties, night, lite, settings.expanded, place ? null : now]);
  const rows = race
    ? race.shares
        .map((v, j) => [v, j])
        .filter(([v]) => v > 0.004)
        .sort((a, b) => b[0] - a[0])
        .slice(0, 3)
    : [];
  const [A, B] = leadPair(night);
  return (
    <div className="nb-mw">
      <div className="nb-mw-head">
        <span className="nb-mw-stars">★★★</span>
        <b>{race ? placeName(race.c) : t("nb.show")}</b>
        <span>{race ? t("n.ev", { n: race.c.ev }) : t("nb.toWin", { n: night.majority })}</span>
      </div>
      <div className="nb-mw-body">
        <div className="nb-mw-left">
          {race ? (
            <>
              <div className="nb-mw-in">
                <span>{t("nb.in", { p: pct(race.r * 100, 0) })}</span>
                <em className={`nb-badge ${race.status}`}>{race.status === "called" ? t("nb.projected") : race.status === "close" ? t("nb.tooClose") : race.status === "open" ? t("nb.legendOpen") : t("nb.tooEarly")}</em>
              </div>
              {rows.length ? (
                rows.map(([v, j]) => <Panel key={j} party={night.parties[j]} name={names.screen(j)} share={v} votes={v * race.votes} won={called === j} settings={settings} />)
              ) : (
                <p className="nb-mw-wait">{t("nb.waitingFirst")}</p>
              )}
            </>
          ) : (
            [A, B].map((j) => <Panel key={j} party={night.parties[j]} name={names.screen(j)} share={now.counted ? now.popular[j] / now.counted : 0} votes={now.popular[j]} won={now.won && night.winner === j} settings={settings} ev={now.ev[j]} />)
          )}
        </div>
        <div className="nb-mw-map">
          <canvas ref={ref} style={{ width: 820, height: 700 }} />
        </div>
      </div>
    </div>
  );
}

function Panel({ party, name, share, votes, won, settings, ev }: { party: PartyDef; name: string; share: number; votes: number; won: boolean; settings: Settings; ev?: number }) {
  return (
    <div className={`nb-mw-panel${won ? " won" : ""}`} style={{ ["--pc" as string]: colorOf(party, true) }}>
      <Avatar party={party} role="pres" name={settings.tickets[party.id]?.pres.name ?? ""} size={128} />
      <div className="nb-mw-who">
        <span>{party.name}</span>
        <b>{name}</b>
        <em>{ev !== undefined ? `${t("n.ev", { n: ev })} · ${fmt(votes)}` : fmt(votes)}</em>
      </div>
      <div className="nb-mw-pct">
        <b>{share > 0 ? num(share * 100, 1) : "—"}</b>
        <span>%</span>
      </div>
      {won && <i className="nb-mw-check">✓</i>}
    </div>
  );
}
