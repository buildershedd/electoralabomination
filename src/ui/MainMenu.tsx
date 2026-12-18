// 3.6: the main menu, its own page, shown when the app opens. Pick a ready-made map (a region,
// each with a picture of it) or make your own from the world map, import a saved scenario, or
// follow the links to the downloads (on the website) and the Discord.
//
// Each theme gets a menu of its own build, not just its own colours: a ballot to fill in (Ballot),
// cards (Version 1), a front page (the newspapers), a Mac window with a sidebar (Liquid Glass),
// a welcome carousel (Libadwaita), a phone's card list (Material), tabs (Holo), the office suites'
// start pages (Aero: 2010's File view; Metro: 2016's start screen; Fluent: today's Home), a command
// room's status boards (New Generation), a setup wizard (Redmond), an icon window (Aqua), Getting
// Started (View), a text menu (Terminal), drawing sheets (Blueprint) and a plain large list (Contrast).
// They share the same choices, labels and links.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { geoArea, geoCentroid, geoMercator, geoPath } from "d3-geo";
import type { Feature, Geometry } from "geojson";
import { ENTITIES } from "../data/base.ts";
import { REGIONS, hasUS, isoOf, regionOf, regionPlaces, setCustomPlaces, type Region } from "../data/regions.ts";
import { carryPreset } from "../engine/defaults.ts";
import { t, type Key } from "../i18n/core.ts";
import { getWorldGeo, useGeo, type WorldGeoFeature } from "../state/geostore.ts";
import { useTheme } from "../state/prefs.ts";
import { seaColor } from "../theme/themes.ts";
import { update } from "../state/store.ts";
import { chooseRegion } from "./Ballot.tsx";
import { chooseGov } from "./gov.ts";
import { pickScenarioFile } from "./scenarioFile.ts";
import WorldCanvas from "./WorldCanvas.tsx";
import { openRings } from "./worldRef.ts";
import { electionEntries, type ElectionEntry } from "./ElectionGallery.tsx";
import { DarkToggle, LangPick, ThemePickSelect } from "./Display.tsx";

const ALL_IDS = ENTITIES.filter((e) => e.kind === "state" || e.kind === "expanded").map((e) => e.id);
const STATE_IDS = new Set(ENTITIES.filter((e) => e.kind === "state").map((e) => e.id));
export const DISCORD = "https://discord.gg/9rtue9q8xJ";
const RELEASES = "https://github.com/buildershedd/electoralabomination/releases";

// the two world governments are templates on the world map: one state (every seat drawn across
// the whole world) or every country a state
type Choice = Region | "custom" | "wgu" | "wgc";
const CHOICES: Choice[] = [...REGIONS, "wgu", "wgc", "custom"];
const regionFor = (c: Choice): Region => (c === "wgu" || c === "wgc" ? "world" : c);
const nameOf = (c: Choice) => (c === "custom" ? t("menu.custom") : c === "wgu" ? t("gov.wu") : c === "wgc" ? t("gov.wc") : t(`region.${c}` as Key));
const descOf = (c: Choice) => (c === "custom" ? t("menu.customD") : c === "wgu" ? t("gov.wu.d") : c === "wgc" ? t("gov.wc.d") : t(`region.${c}.d` as Key));

type Layout = "ballot" | "cards" | "paper" | "glass" | "m365" | "adwaita" | "kde" | "material" | "holo" | "start16" | "nerv" | "terminal" | "wizard" | "aqua" | "backstage" | "aero" | "blueprint" | "contrast";
function layoutOf(id: string): Layout {
  const base = id.replace(/-(dark|light)$/, "");
  const m: Record<string, Layout> = {
    glass: "glass", fluent: "m365", adwaita: "adwaita", breeze: "kde", material: "material", marshmallow: "material", holo: "holo", metro: "start16", newgen: "nerv",
    terminal: "terminal", redmond: "wizard", aqua: "aqua", aero: "backstage", view: "aero", v1: "cards", nyt: "paper", broadsheet: "paper", charter: "paper",
    civics: "paper", ddhq: "paper", encyclopedia: "paper", blueprint: "blueprint", contrast: "contrast",
  };
  return m[base] ?? "ballot";
}

/** running on the website (not in the desktop, Mac or Android app) */
function online(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as { eaWindow?: unknown; eaDesktop?: unknown; Capacitor?: { isNativePlatform?: () => boolean }; webkit?: { messageHandlers?: Record<string, unknown> } };
  return !w.eaWindow && !w.eaDesktop && !w.Capacitor?.isNativePlatform?.() && !w.webkit?.messageHandlers?.ea;
}

const rewoundOf = new WeakMap<object, Feature<Geometry>>();
/** A world place wound for d3 (kept, so the thumbnails' shapes below are worked out once a session). */
export function rewound(f: WorldGeoFeature): Feature<Geometry> {
  const hit = rewoundOf.get(f);
  if (hit) return hit;
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  const fixed = polys.map((poly) => (geoArea({ type: "Polygon", coordinates: poly }) > 2 * Math.PI ? poly.map((r) => r.slice().reverse()) : poly));
  const out: Feature<Geometry> = { type: "Feature", properties: { abbr: f.properties.abbr }, geometry: fixed.length === 1 ? { type: "Polygon", coordinates: fixed[0] } : { type: "MultiPolygon", coordinates: fixed } };
  rewoundOf.set(f, out);
  return out;
}

// ── the thumbnails' shapes: each place on a Mercator map of scale 1 (x the longitude in radians),
// projected once; a thumbnail is a scale and a shift of these, so it draws in a few milliseconds
// instead of projecting the whole world again (the main menu has a dozen or more) ──
const RAW = geoMercator().scale(1).translate([0, 0]);
const rawPath = geoPath(RAW);
type Box = [[number, number], [number, number]];
type Raw = { p: Path2D; box: Box; c: [number, number]; mid?: [number, number]; parts?: { mid: [number, number]; box: Box }[] };
const raws = new WeakMap<object, Raw>();
function rawOf(f: Feature<Geometry>): Raw {
  let r = raws.get(f);
  if (!r) {
    const p = new Path2D();
    geoPath(RAW, openRings(p))(f);
    r = { p, box: rawPath.bounds(f) as Box, c: rawPath.centroid(f) as [number, number] };
    raws.set(f, r);
  }
  return r;
}
/** a place's middle in longitude and latitude */
function midOf(f: Feature<Geometry>): [number, number] {
  const r = rawOf(f);
  return (r.mid ??= geoCentroid(f) as [number, number]);
}
/** a place's polygons each with its middle and its box on the scale-1 map */
function partsOf(f: Feature<Geometry>): { mid: [number, number]; box: Box }[] {
  const r = rawOf(f);
  if (!r.parts) {
    const g = f.geometry;
    const polys = g.type === "MultiPolygon" ? g.coordinates : g.type === "Polygon" ? [g.coordinates] : [];
    r.parts = polys.map((c) => {
      const pf: Feature<Geometry> = { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: c } };
      return { mid: geoCentroid(pf) as [number, number], box: rawPath.bounds(pf) as Box };
    });
  }
  return r.parts;
}
/** the shapes as one path on the scale-1 map */
function joined(list: Feature<Geometry>[]): Path2D {
  const p = new Path2D();
  for (const f of list) p.addPath(rawOf(f).p);
  return p;
}

/** A picture of a region: its places in the theme's accent (or `ink`), framed on them, the rest of the land faint.
 *  `places` names the places itself (a country of the world map); `fills` colours each place (a result). */
export function MiniMap({ region, feats, w = 240, h = 130, ink, sea, land, outline, places, fills, lines, labels }: { region: Region; feats: Feature<Geometry>[]; w?: number; h?: number; ink?: string; sea?: string; land?: string; outline?: boolean; places?: ReadonlySet<string>; fills?: (id: string) => string | undefined; lines?: string; labels?: (id: string) => string | undefined }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const th = useTheme();
  useEffect(() => {
    const c = cv.current;
    if (!c || !feats.length) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = w * dpr;
    c.height = h * dpr;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const on = (id: string) => (places ? places.has(id) : region !== "custom" && ((hasUS(region) && STATE_IDS.has(id)) || regionPlaces(region).has(id)));
    const fixed = (region === "custom" && !places) || region === "world";
    // the scale and shift from the scale-1 map to the picture
    let k = w / (2 * Math.PI), tx = w / 2, ty = h * 0.62;
    if (!fixed) {
      let mine = feats.filter((f) => on(String(f.properties?.abbr)));
      // the EU and the US are framed on their main body, not their far-off islands and overseas regions
      if (region === "eu") mine = mine.filter((f) => !String(f.properties?.abbr).match(/^FR(GP|MQ|GF|RE|YT)$|^ESCN$/));
      if (region === "usa") mine = mine.filter((f) => !["AK", "HI"].includes(String(f.properties?.abbr)));
      let boxes: Box[] = (mine.length ? mine : feats).map((f) => rawOf(f).box);
      // frame the main body: places far from the middle of the rest (islands, overseas regions) are drawn, not framed
      if (mine.length > 3) {
        const cs = mine.map(midOf);
        const mx = cs.map((c) => c[0]).sort((a, b) => a - b)[cs.length >> 1];
        const my = cs.map((c) => c[1]).sort((a, b) => a - b)[cs.length >> 1];
        const near = mine.filter((_, i) => Math.hypot(cs[i][0] - mx, cs[i][1] - my) < 28);
        if (near.length >= mine.length * 0.6) mine = near;
        // a place's own far-off pieces (an overseas region inside a country's shape) aren't framed either
        const parts: Box[] = [];
        for (const f of mine) for (const pt of partsOf(f)) if (Math.hypot(pt.mid[0] - mx, pt.mid[1] - my) < 30) parts.push(pt.box);
        boxes = parts.length ? parts : mine.map((f) => rawOf(f).box);
      }
      // as d3's fitExtent: the framed shapes' box into the picture, 6 points in from its edges
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [[a, b], [cc, d]] of boxes) {
        if (a < x0) x0 = a;
        if (b < y0) y0 = b;
        if (cc > x1) x1 = cc;
        if (d > y1) y1 = d;
      }
      if (Number.isFinite(x0) && x1 > x0 && y1 > y0) {
        const W = w - 12, H = h - 12;
        k = Math.min(W / (x1 - x0), H / (y1 - y0));
        tx = 6 + (W - k * (x1 + x0)) / 2;
        ty = 6 + (H - k * (y1 + y0)) / 2;
      }
    }
    ctx.fillStyle = sea ?? seaColor(th);
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * tx, dpr * ty);
    ctx.fillStyle = land ?? th.map.fadedTile;
    ctx.fill(joined(feats.filter((f) => !on(String(f.properties?.abbr)))));
    if (fills) {
      for (const f of feats) {
        const id = String(f.properties?.abbr);
        if (!on(id)) continue;
        const p = rawOf(f).p;
        ctx.fillStyle = ctx.strokeStyle = fills(id) ?? th.map.fadedTile;
        ctx.lineWidth = 0.5 / k;
        ctx.fill(p);
        ctx.stroke(p);
      }
      // the lines between places, then each place's figure where it fits (an infobox's map)
      if (lines) {
        ctx.strokeStyle = lines;
        ctx.lineWidth = 0.7 / k;
        ctx.lineJoin = "round";
        ctx.stroke(joined(feats.filter((f) => on(String(f.properties?.abbr)))));
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (labels) {
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (const f of feats) {
          const id = String(f.properties?.abbr);
          const txt = on(id) ? labels(id) : undefined;
          if (!txt) continue;
          const r = rawOf(f);
          const [[x0, y0], [x1, y1]] = r.box;
          const room = Math.min(x1 - x0, y1 - y0) * k;
          if (room < 13) continue;
          const cx = r.c[0] * k + tx, cy = r.c[1] * k + ty;
          const fill = fills(id) ?? "#888";
          const hex = fill.replace("#", "");
          const n = Number.parseInt(hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex.slice(0, 6), 16);
          const light = Number.isFinite(n) && 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) > 160;
          ctx.font = `700 ${Math.min(11, Math.max(8, Math.floor(room * 0.32)))}px Helvetica, Arial, sans-serif`;
          ctx.fillStyle = light ? "#202122" : "#ffffff";
          ctx.fillText(txt, cx, cy);
        }
      }
      return;
    }
    const mineAll = joined(feats.filter((f) => on(String(f.properties?.abbr))));
    if (outline) {
      ctx.strokeStyle = ink ?? th.c.ink;
      ctx.lineWidth = 1 / k;
      ctx.stroke(mineAll);
    } else {
      ctx.fillStyle = ink ?? th.c.focus;
      ctx.fill(mineAll);
      // close the hairline seams between neighbouring places
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 0.7 / k;
      ctx.stroke(mineAll);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }, [feats, region, th, w, h, ink, sea, land, outline, places, fills, lines, labels]);
  return <canvas ref={cv} className="mm-pic" aria-hidden="true" style={{ "--w": `${w}px` } as CSSProperties} />;
}

/** Line icons for the office-style pages (drawn here; no product's own artwork). */
const svg = (d: ReactNode, vb = "0 0 24 24") => (
  <svg className="mm-ico" viewBox={vb} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
    {d}
  </svg>
);
const ICON = {
  home: svg(<path d="M4 11.5 12 4l8 7.5M6.5 9.5V20h4.5v-5.5h2V20h4.5V9.5" />),
  page: svg(<path d="M6.5 3.5h7l4 4v13h-11zM13.5 3.5v4h4" />),
  folder: svg(<path d="M3.5 6.5h6l2 2h9v10h-17zM3.5 10.5h17" />),
  open: svg(<path d="M3.5 6.5h6l2 2h7v2M3.5 6.5v12h14l3-8h-14l-3 8" />),
  gear: svg(<><circle cx="12" cy="12" r="3" /><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6" /></>),
};

export default function MainMenu({ onClose }: { onClose: () => void }) {
  useGeo();
  const th = useTheme();
  const layout = layoutOf(th.id);
  const src = getWorldGeo();
  const feats = useMemo(() => (src ? src.map(rewound) : []), [src]);
  const [picking, setPicking] = useState(false);
  const [sel, setSel] = useState<Choice>("usa");
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<string | null>(null);
  // the office-style pages' panes: the maps, or the display choices
  const [pane, setPane] = useState<"home" | "new" | "options">("home");
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"maps" | "elections">("maps");
  const [eq, setEq] = useState("");

  const go = (c: Choice) => {
    if (c === "custom") return setPicking(true);
    chooseRegion(regionFor(c));
    // a world government is the House drawn by its rule; any other map drops one
    if (c === "wgu" || c === "wgc") {
      update({ chamber: "house" });
      chooseGov(c === "wgu" ? "wu" : "wc");
    } else
      update((st) => (st.gov === "wu" || st.gov === "wc" ? { gov: undefined } : {}));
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
  const importFile = () =>
    void pickScenarioFile().then((r) => {
      if (!r) return;
      if (r.ok) onClose();
      else setMsg(r.msg);
    });
  /** the office pages show maps as pale pages, as the suites show templates, whatever the theme's mode */
  const office = layout === "backstage" || layout === "start16" || layout === "m365" || layout === "kde";
  const page = office ? { sea: "#f4f7fb", land: "#e3e8ee", ink: th.c.focus } : {};
  // the template elections, offered as the suites offer their online templates
  const elections = useMemo(() => (office ? electionEntries() : []), [office]);
  const match = (e: ElectionEntry, q: string) => !q || `${e.title} ${e.sub}`.toLowerCase().includes(q.toLowerCase());
  const startElection = (e: ElectionEntry) => {
    e.apply();
    onClose();
  };
  const epic = (e: ElectionEntry, w: number, h: number) => <MiniMap region={e.region} places={e.places} feats={feats} fills={e.fills} {...page} w={w} h={h} />;
  const pic = (c: Choice, o?: Parameters<typeof MiniMap>[0] extends infer P ? Partial<P> : never) => <MiniMap region={regionFor(c)} feats={feats} {...page} {...o} />;

  // the keyboard: arrows move the choice, Enter takes it, a number picks one (the terminal's way, and everyone's)
  useEffect(() => {
    if (picking) return;
    const key = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") return;
      const i = CHOICES.indexOf(sel);
      if (e.key === "ArrowDown" || e.key === "ArrowRight") setSel(CHOICES[(i + 1) % CHOICES.length]);
      else if (e.key === "ArrowUp" || e.key === "ArrowLeft") setSel(CHOICES[(i + CHOICES.length - 1) % CHOICES.length]);
      else if (/^[1-8]$/.test(e.key)) setSel(CHOICES[Number(e.key) - 1]);
      else if (e.key === "Enter" && layout === "terminal") go(sel);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const prefs = (
    <div className="mm-prefs">
      <LangPick />
      <ThemePickSelect />
      <DarkToggle />
    </div>
  );
  const links = (
    <>
      <button type="button" className="btn mm-import" onClick={importFile}>{t("menu.import")}</button>
      {online() && (
        <a className="mm-link" href={RELEASES} target="_blank" rel="noopener noreferrer">{t("dl.releases")}</a>
      )}
      <a className="mm-link" href={DISCORD} target="_blank" rel="noopener noreferrer">{t("menu.discord")}</a>
    </>
  );
  const note = msg && <p className="mm-msg" role="alert">{msg}</p>;

  if (picking)
    return (
      <div className={`main-menu mm-l-${layout} mm-picking`} role="main" aria-label={t("menu.title")}>
        <header className="mm-head">
          <div className="mm-titles">
            <h1>{t("menu.custom")}</h1>
            <p className="mm-lead">{t("menu.customD")}</p>
          </div>
          {prefs}
        </header>
        <div className="mm-picker">
          <WorldCanvas mode="globe" pickMode={{ chosen, toggle }} />
          <div className="mm-actions">
            <button type="button" className="btn" onClick={() => setPicking(false)}>{t("menu.back")}</button>
            <button
              type="button"
              className="btn primary mm-go"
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
      </div>
    );

  const shell = (body: ReactNode, extra = "") => (
    <div className={`main-menu mm-l-${layout} ${extra}`} role="main" aria-label={t("menu.title")}>
      {body}
    </div>
  );
  const choose = (c: Choice) => () => setSel(c);

  switch (layout) {
    // ── Ballot: a paper ballot; fill in one oval, then cast it ──
    case "ballot":
      return shell(
        <>
          <header className="mm-head">
            <div className="mm-titles">
              <h1>{t("menu.title")}</h1>
              <p className="mm-lead">{t("menu.lead")}</p>
            </div>
            {prefs}
          </header>
          <form className="mm-paper" onSubmit={(e) => { e.preventDefault(); go(sel); }}>
            <div className="mm-paper-top">
              <b>{t("ballot.top")}</b>
              <span>{t("ballot.hint")}</span>
            </div>
            <div className="mm-contest-q">{t("menu.choose")}</div>
            <div className="mm-rows" role="radiogroup" aria-label={t("menu.choose")}>
              {CHOICES.map((c) => (
                <label key={c} className={`mm-row${sel === c ? " on" : ""}`}>
                  <input type="radio" name="mm-map" checked={sel === c} onChange={choose(c)} />
                  <span className="oval" aria-hidden="true" />
                  {pic(c, { w: 150, h: 80 })}
                  <span className="mm-row-text">
                    <b>{nameOf(c)}</b>
                    <span>{descOf(c)}</span>
                  </span>
                </label>
              ))}
            </div>
            <div className="mm-paper-foot">
              <button type="submit" className="btn mm-go">{t("menu.cast")}</button>
            </div>
          </form>
          <footer className="mm-foot">{links}{note}</footer>
        </>,
      );

    // ── Version 1: a grid of cards ──
    case "cards":
      return shell(
        <>
          <header className="mm-head">
            <div className="mm-titles">
              <h1>{t("menu.title")}</h1>
              <p className="mm-lead">{t("menu.lead")}</p>
            </div>
            {prefs}
          </header>
          <div className="mm-cardgrid">
            {CHOICES.map((c) => (
              <button key={c} type="button" className="mm-card" onClick={() => go(c)}>
                {pic(c, { w: 300, h: 160 })}
                <b>{nameOf(c)}</b>
                <span>{descOf(c)}</span>
              </button>
            ))}
          </div>
          <footer className="mm-foot">{links}{note}</footer>
        </>,
      );

    // ── the newspapers: a front page; the world is the lead story ──
    case "paper": {
      const lead: Choice = "world";
      const date = new Date().toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
      return shell(
        <>
          <header className="mm-masthead">
            <div className="mm-ears"><span>{date}</span>{prefs}</div>
            <h1>{t("menu.title")}</h1>
            <p className="mm-lead">{t("menu.lead")}</p>
          </header>
          <div className="mm-front">
            <button type="button" className="mm-story mm-lead-story" onClick={() => go(lead)}>
              {pic(lead, { w: 640, h: 330 })}
              <b>{nameOf(lead)}</b>
              <span>{descOf(lead)}</span>
            </button>
            <div className="mm-briefs">
              {CHOICES.filter((c) => c !== lead).map((c) => (
                <button key={c} type="button" className="mm-story" onClick={() => go(c)}>
                  {pic(c, { w: 200, h: 110 })}
                  <span className="mm-story-text">
                    <b>{nameOf(c)}</b>
                    <span>{descOf(c)}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
          <footer className="mm-foot">{links}{note}</footer>
        </>,
      );
    }

    // ── Liquid Glass: a Mac window; a sidebar of maps, the chosen one large ──
    case "glass":
      return shell(
        <div className="mm-window">
          <aside className="mm-side">
            <div className="mm-side-title">{t("menu.title")}</div>
            <nav className="mm-nav" aria-label={t("menu.choose")}>
              {CHOICES.map((c) => (
                <button key={c} type="button" className={`mm-nav-item${sel === c ? " on" : ""}`} aria-current={sel === c} onClick={choose(c)} onDoubleClick={() => go(c)}>
                  {pic(c, { w: 44, h: 28 })}
                  <span>{nameOf(c)}</span>
                </button>
              ))}
            </nav>
            <div className="mm-side-foot">{links}</div>
          </aside>
          <section className="mm-detail">
            <div className="mm-toolbar">{prefs}</div>
            <div className="mm-hero">
              {pic(sel, { w: 720, h: 400 })}
              <h1>{nameOf(sel)}</h1>
              <p>{descOf(sel)}</p>
              <button type="button" className="btn primary mm-go" onClick={() => go(sel)}>{t("menu.start")}</button>
              {note}
            </div>
          </section>
        </div>,
      );

    // ── Aero: the 2010 office suite's File view, in an Aero window: the File tab, a pane of commands
    // (Open, New, Options), a path bar, the maps as templates under a section bar, a preview with a
    // Create tile ──
    case "backstage":
      return shell(
        <div className="mm-bs-win">
          <div className="mm-bs-title">{t("menu.title")}</div>
          <div className="mm-bs-tabs" aria-hidden="true">
            <span className="mm-bs-file">{t("ms.file")}</span>
            <span>{t("ms.home")}</span>
          </div>
          <div className="mm-bs-body">
            <nav className="mm-bs-nav" aria-label={t("menu.title")}>
              <button type="button" className="mm-bs-cmd" onClick={importFile}>{ICON.open}{t("ms.open")}</button>
              <button type="button" className={pane !== "options" ? "on" : ""} aria-current={pane !== "options"} onClick={() => setPane("new")}>{t("ms.new")}</button>
              <button type="button" className={`mm-bs-cmd${pane === "options" ? " on" : ""}`} aria-current={pane === "options"} onClick={() => setPane("options")}>{ICON.gear}{t("ms.options")}</button>
              <div className="mm-bs-links">{online() && <a className="mm-link" href={RELEASES} target="_blank" rel="noopener noreferrer">{t("dl.releases")}</a>}<a className="mm-link" href={DISCORD} target="_blank" rel="noopener noreferrer">{t("menu.discord")}</a></div>
            </nav>
            {pane === "options" ? (
              <section className="mm-bs-main mm-bs-options">
                <h2 className="mm-bs-head">{t("ms.options")}</h2>
                {prefs}
              </section>
            ) : (
              <>
                <section className="mm-bs-main">
                  <h2 className="mm-bs-head">{t("ms.available")}</h2>
                  <div className="mm-bs-path" aria-hidden="true">
                    <span className="mm-bs-arrows">‹ ›</span>
                    {ICON.home}
                    <span>{t("ms.home")}</span>
                  </div>
                  <div className="mm-bs-grid" role="listbox" aria-label={t("menu.choose")}>
                    {CHOICES.filter((c) => c !== "custom").map((c) => (
                      <button key={c} type="button" role="option" aria-selected={sel === c} className={`mm-bs-tpl${sel === c ? " on" : ""}`} onClick={choose(c)} onDoubleClick={() => go(c)}>
                        {pic(c, { w: 104, h: 68 })}
                        <span>{nameOf(c)}</span>
                      </button>
                    ))}
                  </div>
                  <div className="mm-bs-section">
                    <span>{t("ms.yourOwn")}</span>
                  </div>
                  <div className="mm-bs-grid" role="listbox" aria-label={t("ms.yourOwn")}>
                    <button type="button" role="option" aria-selected={sel === "custom"} className={`mm-bs-tpl${sel === "custom" ? " on" : ""}`} onClick={choose("custom")} onDoubleClick={() => go("custom")}>
                      {pic("custom", { w: 104, h: 68 })}
                      <span>{nameOf("custom")}</span>
                    </button>
                    <button type="button" className="mm-bs-tpl" onClick={importFile}>
                      <span className="mm-bs-folder">{ICON.folder}</span>
                      <span>{t("menu.import")}</span>
                    </button>
                  </div>
                  <div className="mm-bs-section mm-bs-search">
                    <span>{t("eg.button")}</span>
                    <input type="search" value={eq} placeholder={t("ms.searchShort")} aria-label={t("eg.button")} onChange={(e) => setEq(e.target.value)} />
                  </div>
                  <div className="mm-bs-grid mm-bs-elections">
                    {elections.filter((e) => match(e, eq)).map((e) => (
                      <button key={e.key} type="button" className="mm-bs-tpl" title={e.sub} onClick={() => startElection(e)}>
                        {epic(e, 104, 68)}
                        <span>{e.title}</span>
                      </button>
                    ))}
                  </div>
                </section>
                <aside className="mm-bs-preview">
                  <h2>{nameOf(sel)}</h2>
                  <div className="mm-bs-page">{pic(sel, { w: 250, h: 170 })}</div>
                  <p>{descOf(sel)}</p>
                  <button type="button" className="mm-bs-create" onClick={() => go(sel)}>
                    {ICON.page}
                    <span>{t("ms.create")}</span>
                  </button>
                </aside>
              </>
            )}
          </div>
          {note}
        </div>,
      );

    // ── Metro: the 2016 office suite's start screen: a coloured pane with the title and every map as a
    // recent file; on the right a search, suggested searches, the maps as templates ──
    case "start16": {
      const shownC = CHOICES.filter((c) => !query || nameOf(c).toLowerCase().includes(query.toLowerCase()));
      const anyE = elections.some((e) => match(e, query));
      return shell(
        <div className="mm-s16">
          <aside className="mm-s16-side">
            <h1>{t("menu.title")}</h1>
            <h2>{t("ms.maps")}</h2>
            <ul className="mm-s16-recent">
              {CHOICES.map((c) => (
                <li key={c}>
                  <button type="button" onClick={() => go(c)}>
                    <span className="mm-s16-ico">{ICON.page}</span>
                    <b>{nameOf(c)}</b>
                    <span>{descOf(c)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="mm-s16-open" onClick={importFile}>{ICON.folder}{t("menu.import")}</button>
            <div className="mm-s16-prefs">{prefs}</div>
          </aside>
          <main className="mm-s16-main">
            <div className="mm-s16-top">
              <label className="mm-s16-search">
                <input type="search" value={query} placeholder={t("ms.search")} aria-label={t("ms.search")} onChange={(e) => setQuery(e.target.value)} />
                <span aria-hidden="true">⌕</span>
              </label>
            </div>
            <p className="mm-s16-sugg">
              <span>{t("ms.suggested")}</span>
              {CHOICES.slice(0, 6).map((c) => (
                <button key={c} type="button" onClick={() => setQuery(nameOf(c))}>{nameOf(c)}</button>
              ))}
            </p>
            <div className="mm-s16-grid">
              {shownC.map((c) => (
                <button key={c} type="button" className={`mm-s16-tpl${sel === c ? " on" : ""}`} onClick={() => go(c)} onMouseEnter={() => setSel(c)}>
                  <span className="mm-s16-thumb">{pic(c, { w: 116, h: 150 })}</span>
                  <span className="mm-s16-cap">{nameOf(c)}</span>
                </button>
              ))}
            </div>
            <h2 className="mm-s16-h">{t("eg.button")}</h2>
            <div className="mm-s16-grid">
              {elections.filter((e) => match(e, query)).map((e) => (
                <button key={e.key} type="button" className="mm-s16-tpl" title={e.sub} onClick={() => startElection(e)}>
                  <span className="mm-s16-thumb">{epic(e, 116, 150)}</span>
                  <span className="mm-s16-cap">{e.title}</span>
                </button>
              ))}
            </div>
            {!shownC.length && !anyE && (
              <div className="mm-s16-none">
                <b>{t("ms.noneTitle")}</b>
                <span>{t("ms.noneHint")}</span>
              </div>
            )}
            <footer className="mm-s16-links">
              {online() && <a className="mm-link" href={RELEASES} target="_blank" rel="noopener noreferrer">{t("dl.releases")}</a>}
              <a className="mm-link" href={DISCORD} target="_blank" rel="noopener noreferrer">{t("menu.discord")}</a>
            </footer>
            {note}
          </main>
        </div>,
      );
    }

    // ── Fluent: the current office suite's Home: a title bar, a rail of icons over words (Home, New,
    // Open; Options at the foot), a greeting, the New row with More maps, a search and tabs ──
    case "m365": {
      const hour = new Date().getHours();
      const greet = t(hour < 12 ? "ms.morning" : hour < 18 ? "ms.afternoon" : "ms.evening");
      const nav = (id: "home" | "new" | "options", label: string, icon: ReactNode) => (
        <button type="button" className={pane === id ? "on" : ""} aria-current={pane === id} onClick={() => setPane(id)}>
          {icon}
          <span>{label}</span>
        </button>
      );
      const card = (c: Choice) => (
        <button key={c} type="button" className={`mm-365-card${sel === c ? " on" : ""}`} onClick={() => go(c)} onFocus={() => setSel(c)}>
          <span className="mm-365-thumb">{pic(c, { w: 150, h: 96 })}</span>
          <span className="mm-365-cap">{nameOf(c)}</span>
        </button>
      );
      const listed = CHOICES.filter((c) => !query || nameOf(c).toLowerCase().includes(query.toLowerCase()));
      return shell(
        <div className="mm-365">
          <header className="mm-365-bar">
            <span className="mm-365-logo" aria-hidden="true" />
            <span>{t("menu.title")}</span>
            <span className="mm-365-barprefs">{prefs}</span>
          </header>
          <nav className="mm-365-rail" aria-label={t("menu.title")}>
            {nav("home", t("ms.home"), ICON.home)}
            {nav("new", t("ms.new"), ICON.page)}
            <button type="button" onClick={importFile}>
              {ICON.folder}
              <span>{t("ms.open")}</span>
            </button>
            <div className="mm-365-foot">
              {online() && <a href={RELEASES} target="_blank" rel="noopener noreferrer">{t("dl.releases")}</a>}
              <a href={DISCORD} target="_blank" rel="noopener noreferrer">{t("menu.discord")}</a>
              <button type="button" className={pane === "options" ? "on" : ""} onClick={() => setPane("options")}>{t("ms.options")}</button>
            </div>
          </nav>
          <main className="mm-365-main">
            {pane === "options" ? (
              <>
                <h1>{t("ms.options")}</h1>
                <div className="mm-365-options">{prefs}</div>
              </>
            ) : pane === "new" ? (
              <>
                <h1>{t("ms.new")}</h1>
                <div className="mm-365-grid">{CHOICES.map(card)}</div>
                <h2 className="mm-365-h">{t("eg.button")}</h2>
                <div className="mm-365-grid">
                  {elections.map((e) => (
                    <button key={e.key} type="button" className="mm-365-card" title={e.sub} onClick={() => startElection(e)}>
                      <span className="mm-365-thumb">{epic(e, 150, 96)}</span>
                      <span className="mm-365-cap">{e.title}</span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <h1>{greet}</h1>
                <details className="mm-365-new" open>
                  <summary>{t("ms.new")}</summary>
                  <div className="mm-365-row">{CHOICES.slice(0, 6).map(card)}</div>
                </details>
                <div className="mm-365-morerow">
                  <button type="button" className="mm-365-more" onClick={() => setPane("new")}>{t("ms.more")} <span aria-hidden="true">→</span></button>
                </div>
                <label className="mm-365-search">
                  <span aria-hidden="true">⌕</span>
                  <input type="search" value={query} placeholder={t("ms.searchShort")} aria-label={t("ms.search")} onChange={(e) => setQuery(e.target.value)} />
                </label>
                <div className="mm-365-tabs" role="tablist">
                  <button type="button" role="tab" aria-selected={tab === "maps"} onClick={() => setTab("maps")}>{t("ms.all")}</button>
                  <button type="button" role="tab" aria-selected={tab === "elections"} onClick={() => setTab("elections")}>{t("eg.button")}</button>
                </div>
                {tab === "elections" ? (
                  <table className="mm-365-list">
                    <thead>
                      <tr>
                        <th scope="col" />
                        <th scope="col">{t("ms.name")}</th>
                        <th scope="col">{t("ms.about")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {elections.filter((e) => match(e, query)).map((e) => (
                        <tr key={e.key} tabIndex={0} onClick={() => startElection(e)} onKeyDown={(ev) => ev.key === "Enter" && startElection(e)}>
                          <td>{epic(e, 36, 24)}</td>
                          <td>{e.title}</td>
                          <td>{e.sub}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (<>
                <table className="mm-365-list">
                  <thead>
                    <tr>
                      <th scope="col" />
                      <th scope="col">{t("ms.name")}</th>
                      <th scope="col">{t("ms.about")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {listed.map((c) => (
                      <tr key={c} tabIndex={0} onClick={() => go(c)} onKeyDown={(e) => e.key === "Enter" && go(c)}>
                        <td>{pic(c, { w: 36, h: 24 })}</td>
                        <td>{nameOf(c)}</td>
                        <td>{descOf(c)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!listed.length && <p className="mm-365-empty">{t("ms.noneHint")}</p>}
                </>)}
              </>
            )}
            {note}
          </main>
        </div>,
      );
    }

    // ── Breeze: a Kirigami app as KDE builds them: a toolbar with the search, a sidebar of maps (the
    // chosen one highlighted), cards with a picture, a heading, a line and an Open button ──
    case "kde": {
      const shownC = CHOICES.filter((c) => !query || nameOf(c).toLowerCase().includes(query.toLowerCase()));
      const shownE = elections.filter((e) => match(e, query));
      return shell(
        <div className="mm-kde">
          <header className="mm-kde-tool">
            <span className="mm-kde-app" aria-hidden="true" />
            <b>{t("menu.title")}</b>
            <label className="mm-kde-search">
              <span aria-hidden="true">⌕</span>
              <input type="search" value={query} placeholder={t("ms.searchShort")} aria-label={t("ms.search")} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <span className="mm-kde-prefs">{prefs}</span>
          </header>
          <nav className="mm-kde-side" aria-label={t("ms.maps")}>
            <span className="mm-kde-sidehead">{t("ms.maps")}</span>
            {CHOICES.map((c) => (
              <button key={c} type="button" className={sel === c ? "on" : ""} aria-current={sel === c} onClick={choose(c)} onDoubleClick={() => go(c)}>
                {pic(c, { w: 32, h: 22 })}
                <span>{nameOf(c)}</span>
              </button>
            ))}
            <span className="mm-kde-sep" />
            <button type="button" onClick={importFile}>{ICON.open}<span>{t("menu.import")}</span></button>
            <div className="mm-kde-links">
              {online() && <a className="mm-link" href={RELEASES} target="_blank" rel="noopener noreferrer">{t("dl.releases")}</a>}
              <a className="mm-link" href={DISCORD} target="_blank" rel="noopener noreferrer">{t("menu.discord")}</a>
            </div>
          </nav>
          <main className="mm-kde-main">
            <section className="mm-kde-hero">
              {pic(sel, { w: 300, h: 170 })}
              <div>
                <h1>{nameOf(sel)}</h1>
                <p>{descOf(sel)}</p>
                <button type="button" className="btn primary mm-go" onClick={() => go(sel)}>{t("menu.start")}</button>
              </div>
            </section>
            <h2>{t("ms.maps")}</h2>
            <div className="mm-kde-cards">
              {shownC.map((c) => (
                <article key={c} className={`mm-kde-card${sel === c ? " on" : ""}`}>
                  {pic(c, { w: 240, h: 130 })}
                  <b>{nameOf(c)}</b>
                  <span>{descOf(c)}</span>
                  <button type="button" className="btn" onClick={() => go(c)}>{t("ms.create")}</button>
                </article>
              ))}
            </div>
            <h2>{t("eg.button")}</h2>
            <div className="mm-kde-cards">
              {shownE.map((e) => (
                <article key={e.key} className="mm-kde-card">
                  {epic(e, 240, 130)}
                  <b>{e.title}</b>
                  <span>{e.sub}</span>
                  <button type="button" className="btn" onClick={() => startElection(e)}>{t("ms.create")}</button>
                </article>
              ))}
            </div>
            {!shownC.length && !shownE.length && <p className="mm-kde-none">{t("ms.noneHint")}</p>}
            {note}
          </main>
        </div>,
      );
    }

    // ── Libadwaita: a welcome window; one map at a time in a carousel ──
    case "adwaita": {
      const i = CHOICES.indexOf(sel);
      const step = (d: number) => () => setSel(CHOICES[(i + d + CHOICES.length) % CHOICES.length]);
      return shell(
        <>
          <header className="mm-headerbar">
            <span />
            <b>{t("menu.title")}</b>
            {prefs}
          </header>
          <div className="mm-carousel">
            <button type="button" className="btn mm-arrow" onClick={step(-1)} aria-label={t("menu.back")}>‹</button>
            <div className="mm-status">
              {pic(sel, { w: 520, h: 290 })}
              <h1>{nameOf(sel)}</h1>
              <p>{descOf(sel)}</p>
              <button type="button" className="btn mm-go suggested" onClick={() => go(sel)}>{t("menu.start")}</button>
            </div>
            <button type="button" className="btn mm-arrow" onClick={step(1)} aria-label={t("menu.start")}>›</button>
          </div>
          <div className="mm-dots" role="tablist">
            {CHOICES.map((c) => (
              <button key={c} type="button" role="tab" aria-selected={sel === c} aria-label={nameOf(c)} className={sel === c ? "on" : ""} onClick={choose(c)} />
            ))}
          </div>
          <footer className="mm-foot">{links}{note}</footer>
        </>,
      );
    }

    // ── Material You: a phone; a top app bar, a column of cards, a floating Import button ──
    case "material":
      return shell(
        <>
          <header className="mm-appbar">
            <h1>{t("menu.title")}</h1>
            {prefs}
          </header>
          <p className="mm-lead">{t("menu.lead")}</p>
          <div className="mm-cards">
            {CHOICES.map((c) => (
              <article key={c} className="mm-mcard">
                {pic(c, { w: 520, h: 220 })}
                <div className="mm-mcard-text">
                  <b>{nameOf(c)}</b>
                  <span>{descOf(c)}</span>
                </div>
                <div className="mm-mcard-actions">
                  <button type="button" className="btn mm-go" onClick={() => go(c)}>{t("menu.start")}</button>
                </div>
              </article>
            ))}
          </div>
          <footer className="mm-foot">{links}{note}</footer>
          <button type="button" className="mm-fab" onClick={importFile} aria-label={t("menu.import")}>＋ {t("menu.import")}</button>
        </>,
      );

    // ── Holo: an action bar and tabs, the chosen map under them ──
    case "holo":
      return shell(
        <>
          <header className="mm-actionbar">
            <h1>{t("menu.title")}</h1>
            {prefs}
          </header>
          <div className="mm-tabs" role="tablist">
            {CHOICES.map((c) => (
              <button key={c} type="button" role="tab" aria-selected={sel === c} className={sel === c ? "on" : ""} onClick={choose(c)}>{nameOf(c)}</button>
            ))}
          </div>
          <div className="mm-tabpage">
            {pic(sel, { w: 720, h: 360 })}
            <p>{descOf(sel)}</p>
            <button type="button" className="btn mm-go" onClick={() => go(sel)}>{t("menu.start")}</button>
          </div>
          <footer className="mm-foot">{links}{note}</footer>
        </>,
      );

    // ── New Generation: a command room's status boards, in orange on black ──
    case "nerv":
      return shell(
        <>
          <header className="mm-nv-head">
            <div className="mm-titles">
              <h1>{t("menu.title")}</h1>
              <p className="mm-lead">{t("menu.lead")}</p>
            </div>
            {prefs}
          </header>
          <div className="mm-nv-grid">
            {CHOICES.map((c, i) => (
              <button key={c} type="button" className={`mm-nv-panel${sel === c ? " on" : ""}`} onMouseEnter={choose(c)} onFocus={choose(c)} onClick={() => go(c)}>
                <span className="mm-nv-code">{String(i + 1).padStart(2, "0")}</span>
                {pic(c, { w: 260, h: 140, ink: th.c.rule, sea: "transparent", land: th.c.line })}
                <b>{nameOf(c)}</b>
              </button>
            ))}
          </div>
          <div className="mm-nv-status" aria-live="polite">
            <b>{nameOf(sel)}</b>
            <span>{descOf(sel)}</span>
          </div>
          <footer className="mm-foot">{links}{note}</footer>
        </>,
      );

    // ── Terminal: a text menu, numbered; arrows and Enter, or a number ──
    case "terminal":
      return shell(
        <>
          <pre className="mm-boot" aria-hidden="true">{`${t("menu.title").toUpperCase()}\n${"=".repeat(Math.min(60, t("menu.title").length))}`}</pre>
          <p className="mm-lead">{t("menu.lead")}</p>
          <ol className="mm-textmenu" role="listbox" aria-label={t("menu.choose")}>
            {CHOICES.map((c, i) => (
              <li key={c} role="option" aria-selected={sel === c} className={sel === c ? "on" : ""} onMouseEnter={choose(c)} onClick={() => go(c)}>
                <span className="mm-key">[{i + 1}]</span> <b>{nameOf(c)}</b> <span className="mm-dim">— {descOf(c)}</span>
              </li>
            ))}
          </ol>
          <div className="mm-term-pic">{pic(sel, { w: 360, h: 190, ink: th.c.ink, sea: th.c.bg, land: th.c.line })}</div>
          <div className="mm-term-row">{prefs}</div>
          <footer className="mm-foot">{links}{note}</footer>
        </>,
      );

    // ── Redmond: a setup wizard; a list, a picture, Back and Next ──
    case "wizard":
      return shell(
        <div className="mm-dialog">
          <div className="mm-titlebar"><span>{t("menu.title")}</span><span className="mm-tb-btns" aria-hidden="true"><i>_</i><i>□</i><i>×</i></span></div>
          <div className="mm-dlg-body">
            <div className="mm-wiz-art">{pic(sel, { w: 180, h: 300 })}</div>
            <div className="mm-wiz-main">
              <h1>{t("menu.choose")}</h1>
              <p>{t("menu.lead")}</p>
              <fieldset className="mm-group">
                <legend>{t("region.label")}</legend>
                {CHOICES.map((c) => (
                  <label key={c} className="mm-wiz-opt">
                    <input type="radio" name="mm-wiz" checked={sel === c} onChange={choose(c)} />
                    <span>{nameOf(c)}</span>
                  </label>
                ))}
              </fieldset>
              <p className="mm-wiz-desc">{descOf(sel)}</p>
              {prefs}
            </div>
          </div>
          <div className="mm-dlg-buttons">
            <span className="mm-dlg-links">{links}</span>
            <button type="button" className="btn" disabled>{t("menu.back")}</button>
            <button type="button" className="btn mm-go" onClick={() => go(sel)}>{t("menu.start")}</button>
          </div>
          {note}
        </div>,
      );

    // ── Aqua: a Mac OS X window of icons; double-click one, or Open ──
    case "aqua":
      return shell(
        <div className="mm-aqua-win">
          <div className="mm-aqua-bar">
            <span className="mm-lights" aria-hidden="true"><i /><i /><i /></span>
            <b>{t("menu.title")}</b>
          </div>
          <div className="mm-aqua-tools">{prefs}</div>
          <div className="mm-icons" role="listbox" aria-label={t("menu.choose")}>
            {CHOICES.map((c) => (
              <button key={c} type="button" role="option" aria-selected={sel === c} className={`mm-icon${sel === c ? " on" : ""}`} onClick={choose(c)} onDoubleClick={() => go(c)}>
                {pic(c, { w: 128, h: 80 })}
                <span>{nameOf(c)}</span>
              </button>
            ))}
          </div>
          <div className="mm-aqua-status">
            <span>{descOf(sel)}</span>
            <button type="button" className="btn mm-go" onClick={() => go(sel)}>{t("menu.start")}</button>
          </div>
          <footer className="mm-foot">{links}{note}</footer>
        </div>,
      );

    // ── Aero: Getting Started; task links above, the chosen one's details below ──
    case "aero":
      return shell(
        <div className="mm-gs">
          <header className="mm-gs-head">
            <h1>{t("menu.title")}</h1>
            {prefs}
          </header>
          <div className="mm-gs-body">
            <p className="mm-lead">{t("menu.lead")}</p>
            <div className="mm-gs-grid">
              {CHOICES.map((c) => (
                <button key={c} type="button" className={`mm-gs-item${sel === c ? " on" : ""}`} onClick={choose(c)} onDoubleClick={() => go(c)}>
                  {pic(c, { w: 64, h: 40 })}
                  <span>{nameOf(c)}</span>
                </button>
              ))}
            </div>
            <div className="mm-gs-detail">
              {pic(sel, { w: 260, h: 150 })}
              <div>
                <b>{nameOf(sel)}</b>
                <p>{descOf(sel)}</p>
                <button type="button" className="btn mm-go" onClick={() => go(sel)}>{t("menu.start")}</button>
              </div>
            </div>
          </div>
          <footer className="mm-foot">{links}{note}</footer>
        </div>,
      );

    // ── Blueprint: drawing sheets ──
    case "blueprint":
      return shell(
        <>
          <header className="mm-head">
            <div className="mm-titles">
              <h1>{t("menu.title")}</h1>
              <p className="mm-lead">{t("menu.lead")}</p>
            </div>
            {prefs}
          </header>
          <div className="mm-sheets">
            {CHOICES.map((c, i) => (
              <button key={c} type="button" className="mm-sheet" onClick={() => go(c)}>
                {pic(c, { w: 260, h: 150, ink: th.c.ink, sea: "transparent", land: "rgba(255,255,255,0.07)", outline: true })}
                <span className="mm-titleblock">
                  <b>{nameOf(c)}</b>
                  <span>{descOf(c)}</span>
                  <i>{String(i + 1).padStart(2, "0")} / {String(CHOICES.length).padStart(2, "0")}</i>
                </span>
              </button>
            ))}
          </div>
          <footer className="mm-foot">{links}{note}</footer>
        </>,
      );

    // ── Contrast: one large, plain list ──
    case "contrast":
    default:
      return shell(
        <>
          <header className="mm-head">
            <div className="mm-titles">
              <h1>{t("menu.title")}</h1>
              <p className="mm-lead">{t("menu.lead")}</p>
            </div>
            {prefs}
          </header>
          <ul className="mm-biglist">
            {CHOICES.map((c) => (
              <li key={c}>
                <button type="button" onClick={() => go(c)}>
                  <b>{nameOf(c)}</b>
                  <span>{descOf(c)}</span>
                </button>
              </li>
            ))}
          </ul>
          <footer className="mm-foot">{links}{note}</footer>
        </>,
      );
  }
}
