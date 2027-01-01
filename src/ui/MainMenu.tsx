// 3.6: the main menu, its own page, shown when the app opens. Pick a ready-made map (a region,
// each with a picture of it) or make your own from the world map, import a saved scenario, or
// follow the links to the downloads (on the website) and the Discord.
//
// Each theme gets a menu of its own build, not just its own colours: a ballot to fill in (Ballot),
// cards (Version 1), a front page (the newspapers), a Mac window with a sidebar (Liquid Glass),
// a welcome carousel (Libadwaita), a phone's card list (Material), tabs (Holo), the office suites'
// start pages (Aero: 2010's File view; Metro: 2016's start screen; Fluent: today's Home), a command
// room (New Generation), the studio (Election Night), an engrossed
// sheet (Charter), a classroom (Civics), an encyclopedia's front page, a setup wizard (Redmond), an
// icon window (Aqua), Getting Started (View), a text menu (Terminal), drawing sheets (Blueprint) and a
// plain large list (Contrast).
// They share the same choices, labels and links.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ENTITIES } from "../data/base.ts";
import { REGIONS, isoOf, regionOf, setCustomPlaces, type Region } from "../data/regions.ts";
import { carryPreset } from "../engine/defaults.ts";
import { t, type Key } from "../i18n/core.ts";
import { useWorldGeo } from "../state/geostore.ts";
import { useTheme } from "../state/prefs.ts";
import { update } from "../state/store.ts";
import { chooseRegion } from "./Ballot.tsx";
import { chooseGov } from "./gov.ts";
import { onScenarioFile, pickScenarioFile } from "./scenarioFile.ts";
import { PlaceList } from "./PlaceList.tsx";
import WorldCanvas from "./WorldCanvas.tsx";
import { Logo } from "./Logo.tsx";
import { openDaily } from "../state/daily.ts";
import { getState, openWeekly } from "../state/weekly.ts";
import { STATES } from "../data/states.ts";
import { ARCH } from "../theme/themes.ts";
import { mix } from "./mapdraw.ts";
import { facesOf, type Face } from "./weekly/faces.ts";
import { phaseLine, phaseName } from "./weekly/phase.ts";
import { CharterMenu, ClassMenu, CommandMenu, ShowMenu, WikiMenu, CarbonMenu, AirMenu } from "./menus.tsx";
import { Backstage } from "./Backstage.tsx";
import { MiniMap } from "./MiniMap.tsx";
import { electionEntries, type ElectionEntry } from "./ElectionGallery.tsx";
import { hasBar, hasMenu, MoreMenu } from "./Display.tsx";
import { PrefsButton } from "./Preferences.tsx";
import { Noted } from "./Tip.tsx";

const ALL_IDS = ENTITIES.filter((e) => e.kind === "state" || e.kind === "expanded").map((e) => e.id);
export const DISCORD = "https://discord.gg/9rtue9q8xJ";
const RELEASES = "https://github.com/buildershedd/electoralabomination/releases";

// the two world governments are templates on the world map: one state (every seat drawn across
// the whole world) or every country a state
// Weekly Elections, which opens its own page, comes before the maps.
type Choice = Region | "custom" | "wgu" | "wgc" | "weekly";
const CHOICES: Choice[] = ["weekly", ...REGIONS, "wgu", "wgc", "custom"];
/** what a menu lists: the maps, or the template elections by their keys */
type Item = Choice | `e:${string}`;
const regionFor = (c: Choice): Region => (c === "wgu" || c === "wgc" ? "world" : c === "weekly" ? "usa" : c);
const mapName = (c: Choice) => (c === "weekly" ? t("wk.title") : c === "custom" ? t("menu.custom") : c === "wgu" ? t("gov.wu") : c === "wgc" ? t("gov.wc") : t(`region.${c}` as Key));
/** the weekly card's US: the logo's colours from the west coast to the east, so that it reads as neither the
 *  United States' own card nor a result */
const COLUMN = new Map(STATES.map((s) => [s.abbr, s.col / 10]));
const weeklyFill = (id: string) => {
  const x = COLUMN.get(id);
  return x === undefined ? undefined : x < 0.5 ? mix(ARCH.violet, ARCH.blue, x * 2) : mix(ARCH.red, ARCH.violet, x * 2 - 1);
};
const mapNote = (c: Exclude<Choice, "weekly">) => (c === "custom" ? t("menu.customD") : c === "wgu" ? t("gov.wu.d") : c === "wgc" ? t("gov.wc.d") : t(`region.${c}.d` as Key));

type Layout = "ballot" | "cards" | "paper" | "glass" | "m365" | "adwaita" | "kde" | "material" | "holo" | "start16" | "nerv" | "terminal" | "wizard" | "aqua" | "backstage" | "aero" | "blueprint" | "contrast" | "show" | "air" | "charter" | "class" | "wiki" | "carbon";
function layoutOf(id: string): Layout {
  const base = id.replace(/-(dark|light)$/, "");
  const m: Record<string, Layout> = {
    glass: "glass", fluent: "m365", adwaita: "adwaita", breeze: "kde", material: "material", marshmallow: "material", holo: "holo", metro: "start16", newgen: "nerv",
    terminal: "terminal", redmond: "wizard", aqua: "aqua", aero: "backstage", view: "aero", v1: "cards", nyt: "paper", broadsheet: "paper", charter: "charter",
    civics: "class", ddhq: "paper", encyclopedia: "wiki", night: "show", altnet: "air", blueprint: "blueprint", contrast: "contrast", carbon: "carbon",
  };
  return m[base] ?? "ballot";
}

/** running on the website (not in the desktop, Mac or Android app) */
function online(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as { eaWindow?: unknown; eaDesktop?: unknown; Capacitor?: { isNativePlatform?: () => boolean }; webkit?: { messageHandlers?: Record<string, unknown> } };
  return !w.eaWindow && !w.eaDesktop && !w.Capacitor?.isNativePlatform?.() && !w.webkit?.messageHandlers?.ea;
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

/** the chosen map's button on the page (or its radio button), where the layout shows one as chosen */
const pickedEl = () => document.querySelector<HTMLElement>('.main-menu [data-picked="true"]');

export default function MainMenu({ onClose }: { onClose: () => void }) {
  const th = useTheme();
  const layout = layoutOf(th.id);
  const feats = useWorldGeo();
  const [picking, setPicking] = useState(false);
  const [sel, setSel] = useState<Item>(CHOICES[0]);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<string | null>(null);
  // the office-style pages' panes: the maps, or the display choices
  const [pane, setPane] = useState<"home" | "new" | "options">("home");
  const [query, setQuery] = useState("");
  /** the menus with room for one list at a time turn it over to the template elections (`swap`) */
  const [turned, setList] = useState<"maps" | "elections">("maps");
  const [tab, setTab] = useState<"maps" | "elections">("maps");

  const go = (c: Item) => {
    const e = entryOf(c);
    if (e) return startElection(e);
    openMap(c as Choice);
  };
  // what Weekly Elections has on now (nothing until the server answers, and offline), and who is standing
  const [weekly, setWeekly] = useState<{ phase: string; note: string } | null>(null);
  const [faces, setFaces] = useState<readonly Face[]>();
  useEffect(() => {
    let live = true;
    getState().then(
      (s) => {
        if (!live) return;
        // (before the first vote its phase already is the time it opens)
        setWeekly({ phase: phaseName(s), note: s.phase === "soon" ? "" : phaseLine(s) });
        void facesOf(s.candidates).then((f) => live && setFaces(f));
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  const openMap = (c: Choice) => {
    // (over the menu, which is there again when its page closes)
    if (c === "weekly") return openWeekly();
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
  const setPlaces = (ids: string[], on: boolean) =>
    setChosen((cur) => {
      const next = new Set(cur);
      for (const x of ids) if (on) next.add(x);
      else next.delete(x);
      return next;
    });
  // the button that led to or from the picker is gone with its page: the new page's heading or the
  // chosen map takes the focus
  const wasPicking = useRef(false);
  useEffect(() => {
    if (picking) document.querySelector<HTMLElement>(".mm-picking h1")?.focus();
    else if (wasPicking.current) pickedEl()?.focus();
    wasPicking.current = picking;
  }, [picking]);
  // a file dropped on the page, or one the system asked the app to open
  useEffect(() => onScenarioFile((r) => (r.ok ? onClose() : setMsg(r.msg))), [onClose]);
  const importFile = () =>
    void pickScenarioFile().then((r) => {
      if (!r) return;
      if (r.ok) onClose();
      else setMsg(r.msg);
    });
  /** the office pages show maps as pale pages, as the suites show templates, whatever the theme's mode */
  const office = layout === "backstage" || layout === "start16" || layout === "m365" || layout === "kde";
  const page = office ? { sea: "#f4f7fb", land: "#e3e8ee", ink: th.c.focus } : th.id === "broadsheet" ? { sea: "#e3dfd4", land: "#d2cdbf", ink: "#27231d" } : {};
  // the template elections, offered as the suites offer their online templates
  const past = office || layout === "wiki" || layout === "carbon";
  const list = past ? "maps" : turned;
  const elections = useMemo(() => (past || list === "elections" ? electionEntries() : []), [past, list]);
  const items: Item[] = list === "elections" ? elections.map((e): Item => `e:${e.key}`) : CHOICES;
  const entryOf = (c: Item) => (c.startsWith("e:") ? elections.find((e) => `e:${e.key}` === c) : undefined);
  const nameOf = (c: Item) => entryOf(c)?.title ?? mapName(c as Choice);
  /** the name as a card has it: Weekly Elections with its phase under it */
  const label = (c: Item): ReactNode => (c === "weekly" && weekly ? <>{nameOf(c)} <small className="mm-phase">{weekly.phase}</small></> : nameOf(c));
  const descOf = (c: Item) => entryOf(c)?.sub ?? (c === "weekly" ? (weekly?.note ?? "") : mapNote(c as Exclude<Choice, "weekly">));
  const ask = t(list === "maps" ? "menu.choose" : "eg.button");
  const swap = (
    <div className="seg mm-swap" role="radiogroup" aria-label={t("ms.new")}>
      {(["maps", "elections"] as const).map((x) => (
        <button
          key={x}
          type="button"
          role="radio"
          aria-checked={list === x}
          onClick={() => {
            if (list === x) return;
            setList(x);
            setSel(x === "maps" ? CHOICES[0] : `e:${electionEntries()[0].key}`);
          }}
        >
          {t(x === "maps" ? "ms.maps" : "eg.button")}
        </button>
      ))}
    </div>
  );
  const match = (e: ElectionEntry, q: string) => !q || `${e.title} ${e.sub}`.toLowerCase().includes(q.toLowerCase());
  const startElection = (e: ElectionEntry) => {
    e.apply();
    onClose();
  };
  const epic = (e: ElectionEntry, w: number, h: number) => <MiniMap region={e.region} places={e.places} feats={feats} fills={e.fills} {...page} w={w} h={h} />;
  const pic = (c: Item, o?: Parameters<typeof MiniMap>[0] extends infer P ? Partial<P> : never) => {
    const e = entryOf(c);
    return e ? <MiniMap feats={feats} {...page} {...o} region={e.region} places={e.places} fills={e.fills} /> : <MiniMap region={regionFor(c as Choice)} feats={feats} {...page} {...o} {...(c === "weekly" ? { fills: weeklyFill, faces } : {})} />;
  };

  // the keyboard: arrows move the choice, Enter takes it, a number picks one (the terminal's way, and everyone's)
  useEffect(() => {
    if (picking) return;
    const key = (e: KeyboardEvent) => {
      // Alt+Left, Ctrl+3 and the like are the browser's; an open window has the keyboard to itself
      if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('[aria-modal="true"]')) return;
      const at = e.target as HTMLElement;
      const radio = at instanceof HTMLInputElement && at.type === "radio";
      if (!radio && /^(SELECT|INPUT|TEXTAREA)$/.test(at.tagName)) return;
      // a page that marks no map as chosen (cards that start at once) leaves the keys to scrolling
      const now = pickedEl();
      if (!now) return;
      const i = items.indexOf(sel);
      let to: Item;
      if (/^[1-9]$/.test(e.key)) to = items[Number(e.key) - 1];
      else if (e.key === "Enter" && (at === document.body || (radio && !at.closest("form")))) {
        e.preventDefault();
        return go(sel);
      } else if (radio) return; // the browser moves between radio buttons itself
      else if (e.key === "ArrowDown" || e.key === "ArrowRight") to = items[(i + 1) % items.length];
      else if (e.key === "ArrowUp" || e.key === "ArrowLeft") to = items[(i + items.length - 1) % items.length];
      else return;
      e.preventDefault();
      const follow = at === now || now instanceof HTMLInputElement;
      flushSync(() => setSel(to));
      const el = pickedEl();
      if (follow) el?.focus({ preventScroll: true });
      (el?.closest("label") ?? el)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const prefs = (hasBar(th.id) || hasMenu(th.id)) && th.id !== "aqua" ? <MoreMenu /> : (
    <div className="mm-prefs">
      <PrefsButton className="chip prefs-btn" />
    </div>
  );
  const links = (
    <>
      <button type="button" className="btn mm-import mm-file" onClick={importFile}>{t("menu.import")}</button>
      <button type="button" className="btn mm-import" onClick={openDaily}>{t("daily.title")}</button>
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
            <h1 tabIndex={-1}>{t("menu.custom")}</h1>
            <p className="mm-lead">{t("menu.customD")}</p>
          </div>
          {prefs}
        </header>
        <div className="mm-picker">
          <PlaceList chosen={chosen} set={setPlaces} />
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
  const choose = (c: Item) => () => setSel(c);

  const regionOfItem = (c: Item) => entryOf(c)?.region ?? regionFor(c as Choice);
  const parts = { choices: items, sel, choose, go, nameOf, label, descOf, regionOf: regionOfItem, placesOf: (c: Item) => entryOf(c)?.places?.size, pic, epic, elections, startElection, prefs, links, note, ask, swap };

  switch (layout) {
    // ── the most dressed-up pages (menus.tsx) ──
    case "air":
      return shell(<AirMenu {...parts} />);
    case "show":
      return shell(<ShowMenu {...parts} />);
    case "nerv":
      return shell(<CommandMenu {...parts} />);
    case "charter":
      return shell(<CharterMenu {...parts} />);
    case "class":
      return shell(<ClassMenu {...parts} />);
    case "wiki":
      return shell(<WikiMenu {...parts} />);
    case "carbon":
      return shell(<CarbonMenu {...parts} />);

    // ── Ballot: a paper ballot; fill in one oval, then cast it ──
    case "ballot":
      return shell(
        <>
          <header className="mm-head">
            <div className="mm-titles mm-titles-logo">
              <Logo form="arch" size={84} />
              <div>
                <h1>{t("menu.title")}</h1>
              </div>
            </div>
            {prefs}
          </header>
          {swap}
          <form className="mm-paper" onSubmit={(e) => { e.preventDefault(); go(sel); }}>
            <div className="mm-paper-top">
              <b>{t("ballot.top")}</b>
              <span>{t("ballot.hint")}</span>
            </div>
            <div className="mm-contest-q">{ask}</div>
            <div className="mm-rows" role="radiogroup" aria-label={ask}>
              {items.map((c) => (
                <Noted as="label" tip={descOf(c)} key={c} className={`mm-row${sel === c ? " on" : ""}`}>
                  <input type="radio" name="mm-map" data-picked={sel === c} checked={sel === c} onChange={choose(c)} />
                  <span className="oval" aria-hidden="true" />
                  {pic(c, { w: 150, h: 80 })}
                  <span className="mm-row-text">
                    <b>{label(c)}</b>
                  </span>
                </Noted>
              ))}
            </div>
            <div className="mm-paper-foot">
              <button type="submit" className="btn primary mm-go">{t("menu.cast")}</button>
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
            <div className="mm-titles mm-titles-logo">
              <Logo form="arch" size={84} />
              <div>
                <h1>{t("menu.title")}</h1>
                {swap}
              </div>
            </div>
            {prefs}
          </header>
          <div className="mm-cardgrid">
            {items.map((c) => (
              <Noted tip={descOf(c)} key={c} className="mm-card" onClick={() => go(c)}>
                {pic(c, { w: 300, h: 160 })}
                <b>{label(c)}</b>
              </Noted>
            ))}
          </div>
          <footer className="mm-foot">{links}{note}</footer>
        </>,
      );

    // ── the newspapers: a front page; the first on the list is the lead story ──
    case "paper": {
      const lead: Item = items[0];
      const date = new Date().toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
      return shell(
        <>
          <header className="mm-masthead">
            <div className="mm-ears"><span>{date}</span>{prefs}</div>
            <h1><Logo form="arch" size={92} /><span>{t("menu.title")}</span></h1>
            {swap}
          </header>
          <div className="mm-front">
            <Noted tip={descOf(lead)} className="mm-story mm-lead-story" onClick={() => go(lead)}>
              {pic(lead, { w: 640, h: 330 })}
              <b>{label(lead)}</b>
            </Noted>
            <div className="mm-briefs">
              {items.filter((c) => c !== lead).map((c) => (
                <Noted tip={descOf(c)} key={c} className="mm-story" onClick={() => go(c)}>
                  {pic(c, { w: 200, h: 110 })}
                  <span className="mm-story-text">
                    <b>{label(c)}</b>
                  </span>
                </Noted>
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
            <div className="mm-side-title"><Logo form="arch" size={34} />{t("menu.title")}</div>
            <nav className="mm-nav" aria-label={ask}>
              {items.map((c) => (
                <button key={c} type="button" data-picked={sel === c} className={`mm-nav-item${sel === c ? " on" : ""}`} aria-current={sel === c} onClick={choose(c)} onDoubleClick={() => go(c)}>
                  {pic(c, { w: 44, h: 28 })}
                  <span>{label(c)}</span>
                </button>
              ))}
            </nav>
            <div className="mm-side-foot">{links}</div>
          </aside>
          <section className="mm-detail">
            <div className="mm-toolbar">{swap}{prefs}</div>
            <div className="mm-hero">
              {pic(sel, { w: 720, h: 400 })}
              <h1>{label(sel)}</h1>
              <p>{descOf(sel)}</p>
              <button type="button" className="btn primary mm-go" onClick={() => go(sel)}>{t("menu.start")}</button>
              {note}
            </div>
          </section>
        </div>,
      );

    // ── Aero: the 2010 office suite's File view, in an Aero window (Backstage.tsx) ──
    case "backstage":
      return shell(<Backstage {...parts} importFile={importFile} onClose={onClose} links={links} />);

    // ── Metro: the 2016 office suite's start screen: a coloured pane with the title and every map as a
    // recent file; on the right a search, suggested searches, the maps as templates ──
    case "start16": {
      const shownC = CHOICES.filter((c) => !query || nameOf(c).toLowerCase().includes(query.toLowerCase()));
      const anyE = elections.some((e) => match(e, query));
      return shell(
        <div className="mm-s16">
          <aside className="mm-s16-side">
            <Logo form="square" size={72} />
            <h1 className="sr-only">{t("menu.title")}</h1>
            <h2>{t("ms.maps")}</h2>
            <ul className="mm-s16-recent">
              {CHOICES.map((c) => (
                <li key={c}>
                  <Noted tip={descOf(c)} onClick={() => go(c)}>
                    <span className="mm-s16-ico">{ICON.page}</span>
                    <b>{label(c)}</b>
                  </Noted>
                </li>
              ))}
            </ul>
            <button type="button" className="mm-s16-open" onClick={importFile}>{ICON.folder}{t("menu.import")}</button>
            <button type="button" className="mm-s16-open" onClick={openDaily}>{ICON.page}{t("daily.title")}</button>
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
              {CHOICES.slice(1, 7).map((c) => (
                <button key={c} type="button" onClick={() => setQuery(nameOf(c))}>{nameOf(c)}</button>
              ))}
            </p>
            <div className="mm-s16-grid">
              {shownC.map((c) => (
                <button key={c} type="button" data-picked={sel === c} className={`mm-s16-tpl${sel === c ? " on" : ""}`} onClick={() => go(c)} onMouseEnter={() => setSel(c)}>
                  <span className="mm-s16-thumb">{pic(c, { w: 116, h: 150 })}</span>
                  <span className="mm-s16-cap">{label(c)}</span>
                </button>
              ))}
            </div>
            <h2 className="mm-s16-h">{t("eg.button")}</h2>
            <div className="mm-s16-grid">
              {elections.filter((e) => match(e, query)).map((e) => (
                <Noted tip={e.sub} key={e.key} className="mm-s16-tpl" onClick={() => startElection(e)}>
                  <span className="mm-s16-thumb">{epic(e, 116, 150)}</span>
                  <span className="mm-s16-cap">{e.title}</span>
                </Noted>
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
        <button key={c} type="button" data-picked={sel === c} className={`mm-365-card${sel === c ? " on" : ""}`} onClick={() => go(c)} onFocus={() => setSel(c)}>
          <span className="mm-365-thumb">{pic(c, { w: 150, h: 96 })}</span>
          <span className="mm-365-cap">{label(c)}</span>
        </button>
      );
      const listed = CHOICES.filter((c) => !query || nameOf(c).toLowerCase().includes(query.toLowerCase()));
      return shell(
        <div className="mm-365">
          <header className="mm-365-bar">
            <Logo form="arch" size={20} />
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
              <button type="button" onClick={openDaily}>{t("daily.title")}</button>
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
                    <Noted tip={e.sub} key={e.key} className="mm-365-card" onClick={() => startElection(e)}>
                      <span className="mm-365-thumb">{epic(e, 150, 96)}</span>
                      <span className="mm-365-cap">{e.title}</span>
                    </Noted>
                  ))}
                </div>
              </>
            ) : (
              <>
                <h1>{greet}</h1>
                <details className="mm-365-new" open>
                  <summary>{t("ms.new")}</summary>
                  <div className="mm-365-row">{CHOICES.slice(0, 7).map(card)}</div>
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
                        <td>{label(c)}</td>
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
            <Logo form="arch" size={26} />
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
              <button key={c} type="button" data-picked={sel === c} className={sel === c ? "on" : ""} aria-current={sel === c} onClick={choose(c)} onDoubleClick={() => go(c)}>
                {pic(c, { w: 32, h: 22 })}
                <span>{label(c)}</span>
              </button>
            ))}
            <span className="mm-kde-sep" />
            <button type="button" onClick={importFile}>{ICON.open}<span>{t("menu.import")}</span></button>
            <button type="button" onClick={openDaily}>{ICON.open}<span>{t("daily.title")}</span></button>
            <div className="mm-kde-links">
              {online() && <a className="mm-link" href={RELEASES} target="_blank" rel="noopener noreferrer">{t("dl.releases")}</a>}
              <a className="mm-link" href={DISCORD} target="_blank" rel="noopener noreferrer">{t("menu.discord")}</a>
            </div>
          </nav>
          <main className="mm-kde-main">
            <section className="mm-kde-hero">
              {pic(sel, { w: 300, h: 170 })}
              <div>
                <h1>{label(sel)}</h1>
                <p>{descOf(sel)}</p>
                <button type="button" className="btn primary mm-go" onClick={() => go(sel)}>{t("menu.start")}</button>
              </div>
            </section>
            <h2>{t("ms.maps")}</h2>
            <div className="mm-kde-cards">
              {shownC.map((c) => (
                <Noted tip={descOf(c)} key={c} className={`mm-kde-card${sel === c ? " on" : ""}`} onClick={() => go(c)}>
                  {pic(c, { w: 240, h: 130 })}
                  <b>{label(c)}</b>
                </Noted>
              ))}
            </div>
            <h2>{t("eg.button")}</h2>
            <div className="mm-kde-cards">
              {shownE.map((e) => (
                <Noted tip={e.sub} key={e.key} className="mm-kde-card" onClick={() => startElection(e)}>
                  {epic(e, 240, 130)}
                  <b>{e.title}</b>
                </Noted>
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
      const i = items.indexOf(sel);
      const step = (d: number) => () => setSel(items[(i + d + items.length) % items.length]);
      return shell(
        <>
          <header className="mm-headerbar">
            <Logo form="arch" size={24} />
            <b className="sr-only">{t("menu.title")}</b>
            {swap}
            {prefs}
          </header>
          <div className="mm-carousel">
            <button type="button" className="btn mm-arrow" onClick={step(-1)} aria-label={t("menu.back")}>‹</button>
            <div className="mm-status">
              {pic(sel, { w: 520, h: 290 })}
              <h1>{label(sel)}</h1>
              <p>{descOf(sel)}</p>
              <button type="button" className="btn mm-go suggested" onClick={() => go(sel)}>{t("menu.start")}</button>
            </div>
            <button type="button" className="btn mm-arrow" onClick={step(1)} aria-label={t("wiz.next")}>›</button>
          </div>
          <div className="mm-dots" role="tablist">
            {items.map((c) => (
              <button key={c} type="button" role="tab" aria-selected={sel === c} aria-label={nameOf(c)} data-picked={sel === c} className={sel === c ? "on" : ""} onClick={choose(c)} />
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
            <Logo form="arch" size={38} />
            <h1>{t("menu.title")}</h1>
            {prefs}
          </header>
          {swap}
          <div className="mm-cards">
            {items.map((c) => (
              <Noted tip={descOf(c)} key={c} className="mm-mcard" onClick={() => go(c)}>
                {pic(c, { w: 520, h: 220 })}
                <div className="mm-mcard-text">
                  <b>{label(c)}</b>
                </div>
              </Noted>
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
            <Logo form="arch" size={34} />
            <h1>{t("menu.title")}</h1>
            {swap}
            {prefs}
          </header>
          <div className="mm-tabs" role="tablist">
            {items.map((c) => (
              <button key={c} type="button" role="tab" aria-selected={sel === c} data-picked={sel === c} className={sel === c ? "on" : ""} onClick={choose(c)}>{label(c)}</button>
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

    // ── Terminal: a text menu, numbered; arrows and Enter, or a number ──
    case "terminal":
      return shell(
        <>
          <Logo form="arch" size={108} className="mm-boot-logo" />
          <pre className="mm-boot" aria-hidden="true">{`${t("menu.title").toUpperCase()}\n${"=".repeat(Math.min(60, t("menu.title").length))}`}</pre>
          {swap}
          <ol className="mm-textmenu" role="listbox" aria-label={ask}>
            {items.map((c, i) => (
              <Noted as="li" tip={descOf(c)} key={c} role="option" aria-selected={sel === c} data-picked={sel === c} className={sel === c ? "on" : ""} onMouseEnter={choose(c)} onClick={() => go(c)}>
                <span className="mm-key">[{i + 1}]</span> <b>{label(c)}</b>
              </Noted>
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
          <div className="mm-titlebar"><Logo size={16} /><span>{t("menu.title")}</span><span className="mm-tb-btns" aria-hidden="true"><i>_</i><i>□</i><i>×</i></span></div>
          <div className="mm-dlg-body">
            <div className="mm-wiz-art">{pic(sel, { w: 180, h: 300 })}</div>
            <div className="mm-wiz-main">
              <h1>{ask}</h1>
              {swap}
              <fieldset className="mm-group">
                <legend>{t(list === "maps" ? "region.label" : "eg.button")}</legend>
                {items.map((c) => (
                  <label key={c} className="mm-wiz-opt">
                    <input type="radio" name="mm-wiz" data-picked={sel === c} checked={sel === c} onChange={choose(c)} />
                    <span>{label(c)}</span>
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
            <b><Logo size={16} />{t("menu.title")}</b>
          </div>
          <div className="mm-aqua-tools">{swap}{prefs}</div>
          <div className="mm-icons" role="listbox" aria-label={ask}>
            {items.map((c) => (
              <button key={c} type="button" role="option" aria-selected={sel === c} data-picked={sel === c} className={`mm-icon${sel === c ? " on" : ""}`} onClick={choose(c)} onDoubleClick={() => go(c)}>
                {pic(c, { w: 128, h: 80 })}
                <span>{label(c)}</span>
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
            <h1><Logo form="arch" size={24} />{t("menu.title")}</h1>
            {prefs}
          </header>
          <div className="mm-gs-body">
            {swap}
            <div className="mm-gs-grid">
              {items.map((c) => (
                <button key={c} type="button" data-picked={sel === c} className={`mm-gs-item${sel === c ? " on" : ""}`} onClick={choose(c)} onDoubleClick={() => go(c)}>
                  {pic(c, { w: 64, h: 40 })}
                  <span>{label(c)}</span>
                </button>
              ))}
            </div>
            <div className="mm-gs-detail">
              {pic(sel, { w: 260, h: 150 })}
              <div>
                <b>{label(sel)}</b>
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
            <div className="mm-titles mm-titles-logo">
              <Logo form="arch" size={84} />
              <div>
                <h1>{t("menu.title")}</h1>
                {swap}
              </div>
            </div>
            {prefs}
          </header>
          <div className="mm-sheets">
            {items.map((c, i) => (
              <Noted tip={descOf(c)} key={c} className="mm-sheet" onClick={() => go(c)}>
                {pic(c, { w: 260, h: 150, ink: th.c.ink, sea: "transparent", land: "rgba(255,255,255,0.07)", outline: true })}
                <span className="mm-titleblock">
                  <b>{label(c)}</b>
                  <i>{String(i + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}</i>
                </span>
              </Noted>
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
            <div className="mm-titles mm-titles-logo">
              <Logo form="arch" size={84} />
              <div>
                <h1>{t("menu.title")}</h1>
                {swap}
              </div>
            </div>
            {prefs}
          </header>
          <ul className="mm-biglist">
            {items.map((c) => (
              <li key={c}>
                <Noted tip={descOf(c)} onClick={() => go(c)}>
                  <b>{label(c)}</b>
                </Noted>
              </li>
            ))}
          </ul>
          <footer className="mm-foot">{links}{note}</footer>
        </>,
      );
  }
}
