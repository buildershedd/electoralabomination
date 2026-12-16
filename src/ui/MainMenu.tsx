// 3.6: the main menu, its own page, shown when the app opens. Pick a ready-made map (a region,
// each with a picture of it) or make your own from the world map, import a saved scenario, or
// follow the links to the downloads (on the website) and the Discord.
import { useEffect, useMemo, useRef, useState } from "react";
import { geoArea, geoMercator, geoPath } from "d3-geo";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { ENTITIES } from "../data/base.ts";
import { REGIONS, hasUS, isoOf, regionOf, regionPlaces, setCustomPlaces, type Region } from "../data/regions.ts";
import { carryPreset } from "../engine/defaults.ts";
import { t, type Key } from "../i18n/core.ts";
import { getWorldGeo, useGeo, type WorldGeoFeature } from "../state/geostore.ts";
import { useTheme } from "../state/prefs.ts";
import { seaColor } from "../theme/themes.ts";
import { update } from "../state/store.ts";
import { chooseRegion } from "./Ballot.tsx";
import { pickScenarioFile } from "./scenarioFile.ts";
import WorldCanvas from "./WorldCanvas.tsx";
import { DarkToggle, LangPick, ThemePickSelect } from "./Display.tsx";

const ALL_IDS = ENTITIES.filter((e) => e.kind === "state" || e.kind === "expanded").map((e) => e.id);
const STATE_IDS = new Set(ENTITIES.filter((e) => e.kind === "state").map((e) => e.id));
export const DISCORD = "https://discord.gg/9rtue9q8xJ";
const RELEASES = "https://github.com/buildershedd/electoralabomination/releases";

/** running on the website (not in the desktop, Mac or Android app) */
function online(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as { eaWindow?: unknown; eaDesktop?: unknown; Capacitor?: { isNativePlatform?: () => boolean }; webkit?: { messageHandlers?: Record<string, unknown> } };
  return !w.eaWindow && !w.eaDesktop && !w.Capacitor?.isNativePlatform?.() && !w.webkit?.messageHandlers?.ea;
}

function rewound(f: WorldGeoFeature): Feature<Geometry> {
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  const fixed = polys.map((poly) => (geoArea({ type: "Polygon", coordinates: poly }) > 2 * Math.PI ? poly.map((r) => r.slice().reverse()) : poly));
  return { type: "Feature", properties: { abbr: f.properties.abbr }, geometry: fixed.length === 1 ? { type: "Polygon", coordinates: fixed[0] } : { type: "MultiPolygon", coordinates: fixed } };
}

/** A small picture of a region: its places in the theme's accent, framed on them, the rest of the land faint. */
function MiniMap({ region, feats }: { region: Region | "custom"; feats: Feature<Geometry>[] }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const th = useTheme();
  useEffect(() => {
    const c = cv.current;
    if (!c || !feats.length) return;
    const W = 240, H = 130, dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = W * dpr;
    c.height = H * dpr;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const on = (id: string) => region !== "custom" && ((hasUS(region) && STATE_IDS.has(id)) || regionPlaces(region).has(id));
    let mine = feats.filter((f) => on(String(f.properties?.abbr)));
    // the EU and the US are framed on their main body, not their far-off islands and overseas regions
    if (region === "eu") mine = mine.filter((f) => !String(f.properties?.abbr).match(/^FR(GP|MQ|GF|RE|YT)$|^ESCN$/));
    if (region === "usa") mine = mine.filter((f) => !["AK", "HI"].includes(String(f.properties?.abbr)));
    const fc: FeatureCollection = { type: "FeatureCollection", features: mine.length ? mine : feats };
    const p = geoMercator();
    if (region === "custom" || region === "world") p.scale(W / (2 * Math.PI)).translate([W / 2, H * 0.62]);
    else p.fitExtent([[6, 6], [W - 6, H - 6]], fc);
    const path = geoPath(p, ctx);
    ctx.fillStyle = seaColor(th);
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = th.map.fadedTile;
    ctx.beginPath();
    for (const f of feats) if (!on(String(f.properties?.abbr))) path(f);
    ctx.fill();
    ctx.fillStyle = th.c.focus;
    ctx.beginPath();
    for (const f of feats) if (on(String(f.properties?.abbr))) path(f);
    ctx.fill();
  }, [feats, region, th]);
  return <canvas ref={cv} className="mm-pic" aria-hidden="true" />;
}

export default function MainMenu({ onClose }: { onClose: () => void }) {
  useGeo();
  const src = getWorldGeo();
  const feats = useMemo(() => (src ? src.map(rewound) : []), [src]);
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<string | null>(null);
  const go = (r: Region) => {
    chooseRegion(r);
    onClose();
  };
  const toggle = (id: string, whole: boolean) =>
    setChosen((cur) => {
      const next = new Set(cur);
      const ids = whole ? ALL_IDS.filter((x) => isoOf(x) === isoOf(id)) : [id];
      const add = !cur.has(id);
      for (const x of ids) if (add) next.add(x);
      else next.delete(x);
      return next;
    });
  return (
    <div className="main-menu" role="main" aria-label={t("menu.title")}>
      <header className="mm-head">
        <div className="mm-titles">
          <h1>{t("menu.title")}</h1>
          <p className="mm-lead">{picking ? t("menu.customD") : t("menu.lead")}</p>
        </div>
        <div className="mm-prefs">
          <LangPick />
          <ThemePickSelect />
          <DarkToggle />
        </div>
      </header>
      {!picking ? (
        <div className="mm-grid">
          {REGIONS.map((r) => (
            <button key={r} type="button" className="mm-opt" onClick={() => go(r)}>
              <MiniMap region={r} feats={feats} />
              <b>{t(`region.${r}` as Key)}</b>
              <span>{t(`region.${r}.d` as Key)}</span>
            </button>
          ))}
          <button type="button" className="mm-opt mm-own" onClick={() => setPicking(true)}>
            <MiniMap region="custom" feats={feats} />
            <b>{t("menu.custom")}</b>
            <span>{t("menu.customD")}</span>
          </button>
        </div>
      ) : (
        <div className="mm-picker">
          <WorldCanvas mode="globe" pickMode={{ chosen, toggle }} />
          <div className="mm-actions">
            <button type="button" onClick={() => setPicking(false)}>{t("menu.back")}</button>
            <button
              type="button"
              className="primary"
              disabled={!chosen.size}
              onClick={() => {
                setCustomPlaces([...chosen]);
                update((st) => ({ region: "custom", expanded: true, customPlaces: [...chosen], houseSize: carryPreset(st.houseSize, regionOf(st), "custom", st.decade, st.decade) }));
                onClose();
              }}
            >
              {t("menu.start")} ({chosen.size})
            </button>
          </div>
        </div>
      )}
      <footer className="mm-foot">
        <button
          type="button"
          onClick={() =>
            void pickScenarioFile().then((r) => {
              if (!r) return;
              if (r.ok) onClose();
              else setMsg(r.msg);
            })
          }
        >
          {t("menu.import")}
        </button>
        {online() && (
          <a href={RELEASES} target="_blank" rel="noopener noreferrer">{t("dl.releases")}</a>
        )}
        <a href={DISCORD} target="_blank" rel="noopener noreferrer">{t("menu.discord")}</a>
        {msg && <p className="mm-msg" role="alert">{msg}</p>}
      </footer>
    </div>
  );
}
