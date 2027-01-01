// The main menu's most dressed-up pages, one per theme: election night's studio, the command room, the
// charter, the civics classroom and the encyclopedia's front page. MainMenu.tsx has
// the choices and what they do, and the plainer pages.
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { ENTITIES } from "../data/base.ts";
import { hasUS, regionPlaces, type Region } from "../data/regions.ts";
import { t } from "../i18n/core.ts";
import type { ElectionEntry } from "./ElectionGallery.tsx";
import { Ico } from "./Ico.tsx";
import { ARCH } from "../theme/themes.ts";
import { Logo } from "./Logo.tsx";
import type { MiniMap } from "./MiniMap.tsx";
import { Noted } from "./Tip.tsx";

type Pic = Partial<Parameters<typeof MiniMap>[0]>;
export interface MenuParts<C extends string> {
  choices: readonly C[];
  sel: C;
  choose: (c: C) => () => void;
  go: (c: C) => void;
  nameOf: (c: C) => string;
  /** the name as a card has it (Weekly Elections with its phase under it) */
  label: (c: C) => ReactNode;
  descOf: (c: C) => string;
  regionOf: (c: C) => Region;
  /** how many places a template election has, where it isn't a whole region */
  placesOf: (c: C) => number | undefined;
  pic: (c: C, o?: Pic) => ReactNode;
  epic: (e: ElectionEntry, w: number, h: number) => ReactNode;
  elections: ElectionEntry[];
  startElection: (e: ElectionEntry) => void;
  prefs: ReactNode;
  links: ReactNode;
  note: ReactNode;
  /** what the page asks for: a map, or a template election */
  ask: string;
  /** turns the list over from the maps to the template elections and back */
  swap: ReactNode;
}

// ── what each place's vote leans to, for the pictures that show a result ──
const LEFT = new Set(ENTITIES.filter((e) => (e.r2024 ? e.r2024[0] > e.r2024[1] : (e.lean ?? 0) > 0.5)).map((e) => e.id));
/** a place's colour on a result map: its 2024 result, or the way it leans */
const leanFill = (blue: string, red: string) => (id: string) => (LEFT.has(id) ? blue : red);
/** how many places a map has */
const sizeOf = (r: Region) => regionPlaces(r).size + (hasUS(r) ? 50 : 0);
const two = (n: number) => String(n).padStart(2, "0");
const pad3 = (n: number) => String(n).padStart(3, "0");
const roman = (n: number) => "X".repeat(Math.floor(n / 10)) + ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"][n % 10];
/** a listbox's arrows are MainMenu's own; Enter opens the one in focus */
const onEnter = (f: () => void) => (e: KeyboardEvent) => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  f();
};

/** Election Night: the logo as large as the screen, with the chosen map where its word is and the others under it. */
export function ShowMenu<C extends string>({ choices, sel, choose, go, label, descOf, pic, prefs, links, note, ask, swap }: MenuParts<C>) {
  const lit = leanFill(ARCH.blue, ARCH.red);
  return (
    <div className="mm-show">
      <header className="mm-show-bar">
        <Logo form="arch" size={48} />
        <div className="mm-show-titles">
          <h1>{t("menu.title")}</h1>
        </div>
        {swap}
        {prefs}
      </header>
      <section className="mm-show-stage" aria-live="polite">
        <svg className="mm-show-arch" viewBox="0 0 1200 600" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
          <defs>
            <linearGradient id="mmArch" x1="0" x2="1200" gradientUnits="userSpaceOnUse"><stop stopColor={ARCH.blue} /><stop offset="0.48" stopColor={ARCH.violet} /><stop offset="1" stopColor={ARCH.red} /></linearGradient>
          </defs>
          <path d="M0 600a600 600 0 0 1 1200 0h-104a496 496 0 0 0-992 0z" fill="url(#mmArch)" />
        </svg>
        <div className="mm-show-map" key={sel}>{pic(sel, { w: 760, h: 360, sea: "transparent", land: "transparent", fills: lit, lines: "#170033" })}</div>
        <div className="mm-show-cap">
          <h2>{label(sel)}</h2>
          <p>{descOf(sel)}</p>
          <button type="button" className="btn primary mm-go" onClick={() => go(sel)}>{t("menu.start")}</button>
        </div>
      </section>
      <div className="mm-show-wall" role="listbox" aria-label={ask}>
        {choices.map((c) => (
          <button key={c} type="button" role="option" aria-selected={sel === c} data-picked={sel === c} className={`mm-show-tile${sel === c ? " on" : ""}`} onClick={() => (sel === c ? go(c) : choose(c)())} onMouseEnter={choose(c)} onDoubleClick={() => go(c)}>
            {pic(c, { w: 168, h: 92, ink: sel === c ? "#170033" : "#b48af0", sea: "transparent", land: sel === c ? "rgba(23,0,51,0.12)" : "rgba(180,138,240,0.2)" })}
            <span className="mm-show-name">{label(c)}</span>
          </button>
        ))}
      </div>
      <footer className="mm-show-foot">
        {links}
        {note}
      </footer>
    </div>
  );
}

/** Alternative Network: the studio's arch with the chosen map under it, the others on a wall of screens. */
export function AirMenu<C extends string>({ choices, sel, choose, go, label, descOf, regionOf, placesOf, pic, prefs, links, note, ask, swap }: MenuParts<C>) {
  const lit = leanFill("#2a76dc", "#e2101f");
  const at = choices.indexOf(sel);
  return (
    <div className="mm-air">
      <header className="mm-air-bar">
        <Logo form="arch" size={56} />
        <div className="mm-air-titles">
          <h1>{t("menu.title")}</h1>
          {swap}
        </div>
        {prefs}
      </header>
      <section className="mm-air-stage" aria-live="polite">
        <svg className="mm-air-arch" viewBox="0 0 1200 560" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
          <defs>
            <linearGradient id="airArch" x1="60" x2="1140" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#2f46ff" /><stop offset="0.48" stopColor="#9a2ad4" /><stop offset="1" stopColor="#e10600" /></linearGradient>
            <radialGradient id="airGlow" cx="600" cy="560" r="560" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#3850d8" stopOpacity="0.42" /><stop offset="0.7" stopColor="#1a2360" stopOpacity="0.22" /><stop offset="1" stopColor="#0b1433" stopOpacity="0" /></radialGradient>
            <filter id="airBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="22" /></filter>
          </defs>
          <path d="M60 560a540 540 0 0 1 1080 0z" fill="url(#airGlow)" />
          <path className="halo" d="M82 560a518 518 0 0 1 1036 0" fill="none" stroke="url(#airArch)" strokeWidth="46" filter="url(#airBlur)" opacity="0.65" />
          <path d="M82 560a518 518 0 0 1 1036 0" fill="none" stroke="url(#airArch)" strokeWidth="44" />
          <path d="M106 560a494 494 0 0 1 988 0M58.500 560a541.500 541.5 0 0 1 1083 0" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.5" />
        </svg>
        <div className="mm-air-map" key={sel}>{pic(sel, { w: 760, h: 360, sea: "transparent", land: "transparent", fills: lit, lines: "rgba(8,14,40,0.85)" })}</div>
        <div className="mm-air-cap">
          <b className="mm-air-no" aria-hidden="true">{two(at + 1)}</b>
          <div>
            <h2>{label(sel)}</h2>
            <p>{descOf(sel)}</p>
          </div>
          <button type="button" className="btn primary mm-go" onClick={() => go(sel)}>{t("menu.start")}</button>
        </div>
      </section>
      <div className="mm-air-wall" role="listbox" aria-label={ask}>
        {choices.map((c) => (
          <button key={c} type="button" role="option" aria-selected={sel === c} data-picked={sel === c} className={`mm-air-tile${sel === c ? " on" : ""}`} onClick={() => (sel === c ? go(c) : choose(c)())} onMouseEnter={choose(c)} onDoubleClick={() => go(c)}>
            {pic(c, { w: 168, h: 92, ink: "#b7c6ff", sea: "transparent", land: "rgba(150,170,230,0.16)" })}
            <span className="mm-air-name"><span>{label(c)}</span>{c !== "custom" && <i aria-hidden="true">{placesOf(c) ?? sizeOf(regionOf(c))}</i>}</span>
          </button>
        ))}
      </div>
      <footer className="mm-air-foot">
        <span className="mm-air-live" aria-hidden="true" />
        {links}
        {note}
      </footer>
    </div>
  );
}

/** New Generation: a command room. A honeycomb of sectors, the chosen one in the sights, its readouts, and a launch plate. */
export function CommandMenu<C extends string>({ choices, sel, choose, go, nameOf, label, descOf, regionOf, placesOf, pic, prefs, links, note, ask, swap }: MenuParts<C>) {
  const at = choices.indexOf(sel);
  const n = placesOf(sel) ?? sizeOf(regionOf(sel));
  const words = t("menu.title").split(" ");
  const ticks = Array.from({ length: 72 }, (_, i) => {
    const a = (i * Math.PI) / 36, r = i % 6 ? 246 : 238;
    return `M${(260 + r * Math.cos(a)).toFixed(1)} ${(260 + r * Math.sin(a)).toFixed(1)}L${(260 + 254 * Math.cos(a)).toFixed(1)} ${(260 + 254 * Math.sin(a)).toFixed(1)}`;
  }).join("");
  // the readouts' waves: three signals, different for each map
  const wave = (k: number) => Array.from({ length: 61 }, (_, i) => `${i ? "L" : "M"}${i * 5} ${(22 + Math.sin(i * (0.21 + 0.05 * ((at + k) % 5)) + k * 2) * 11 * Math.cos(i * 0.11 + at + k) + Math.sin(i * 1.9 + at) * 2).toFixed(1)}`).join("");
  return (
    <div className="mm-cr">
      <header className="mm-cr-head">
        <Logo form="arch" size={92} />
        <h1 aria-label={t("menu.title")}>{words.map((w, i) => <span key={i}>{w}</span>)}</h1>
        <div className="mm-cr-sub">
          {swap}
          {prefs}
        </div>
      </header>
      <div className="mm-cr-body">
        <div className="mm-cr-hive" role="listbox" aria-label={ask}>
          {choices.map((c, i) => (
            <button key={c} type="button" role="option" aria-selected={sel === c} data-picked={sel === c} className={`mm-cr-cell${sel === c ? " on" : ""}`} onMouseEnter={choose(c)} onFocus={choose(c)} onClick={() => go(c)}>
              <span className="mm-cr-hex">
                <i aria-hidden="true">{two(i + 1)}</i>
                {pic(c, { w: 150, h: 84, ink: sel === c ? "#000000" : "#ff8a00", sea: "transparent", land: sel === c ? "rgba(0,0,0,0.22)" : "rgba(255,138,0,0.16)" })}
                <b className={nameOf(c).length > 24 ? "long" : undefined}>{label(c)}</b>
              </span>
            </button>
          ))}
        </div>
        <section className="mm-cr-scope" aria-live="polite">
          <svg viewBox="0 0 520 520" aria-hidden="true">
            <circle cx="260" cy="260" r="256" className="r1" />
            <path d={ticks} className="tk" />
            <circle cx="260" cy="260" r="206" className="r2" />
            <circle cx="260" cy="260" r="120" className="r3" />
            <path d="M260 0v118M260 402v118M0 260h118M402 260h118" className="cx" />
            <g className="sweep"><path d="M260 260L260 4A256 256 0 0 1 388 38.3z" /></g>
          </svg>
          <div className="mm-cr-map" key={sel}>{pic(sel, { w: 560, h: 340, ink: "#ff8a00", sea: "transparent", land: "transparent" })}</div>
          <span className="mm-cr-code" aria-hidden="true">{two(at + 1)}／{two(choices.length)}</span>
          <span className="mm-cr-corner" aria-hidden="true" />
        </section>
        <aside className="mm-cr-side">
          <h2>{label(sel)}</h2>
          <p>{descOf(sel)}</p>
          <div className="mm-cr-read" aria-hidden="true">
            <b>{pad3(n)}</b>
            <span className="mm-cr-bars">{Array.from({ length: 24 }, (_, i) => <i key={i} className={i < Math.max(1, Math.round(Math.log2(Math.max(2, n)) * 2.5)) ? "on" : ""} />)}</span>
          </div>
          <svg className="mm-cr-wave" viewBox="0 0 300 44" preserveAspectRatio="none" aria-hidden="true">
            <path d={wave(0)} className="g" /><path d={wave(1)} className="a" /><path d={wave(2)} className="r" />
          </svg>
          <button type="button" className="mm-cr-launch" onClick={() => go(sel)}><span>{t("menu.start")}</span></button>
          <div className="mm-cr-links">{links}{note}</div>
        </aside>
      </div>
    </div>
  );
}

/** Charter: an engrossed sheet. The maps are its articles, the chosen one an engraving in a cartouche, sealed to begin. */
export function CharterMenu<C extends string>({ choices, sel, choose, go, label, descOf, pic, prefs, links, note, ask, swap }: MenuParts<C>) {
  const rose = Array.from({ length: 16 }, (_, i) => {
    const a = (i * Math.PI) / 8, r = i % 4 === 0 ? 46 : i % 2 === 0 ? 32 : 20, b = Math.PI / 16;
    const p = (q: number, z: number) => `${(50 + z * Math.sin(q)).toFixed(1)} ${(50 - z * Math.cos(q)).toFixed(1)}`;
    return { full: `M50 50L${p(a - b, 11)}L${p(a, r)}z`, line: `M50 50L${p(a + b, 11)}L${p(a, r)}z` };
  });
  return (
    <div className="mm-ch">
      <div className="mm-ch-prefs">{prefs}</div>
      <header className="mm-ch-head">
        <h1>{t("menu.title")}</h1>
        <svg className="mm-ch-flourish" viewBox="0 0 600 34" aria-hidden="true"><path d="M300 17C250 2 214 3 196 17s-44 14-58 0c-10-11 8-20 16-10 7 10-10 21-34 17C80 18 48 14 4 17M300 17c50-15 86-14 104 0s44 14 58 0c10-11-8-20-16-10-7 10 10 21 34 17 40-6 72-10 116-7" /><path d="M300 9l8 8-8 8-8-8z" className="f" /></svg>
        {swap}
      </header>
      <div className="mm-ch-body">
        <ol className="mm-ch-articles" role="listbox" aria-label={ask}>
          {choices.map((c, i) => (
            <li key={c}>
              <Noted tip={descOf(c)} role="option" aria-selected={sel === c} data-picked={sel === c} className={sel === c ? "on" : ""} onClick={choose(c)} onDoubleClick={() => go(c)} onKeyDown={onEnter(() => go(c))}>
                <i aria-hidden="true">{roman(i + 1)}.</i>
                <b>{label(c)}</b>
              </Noted>
            </li>
          ))}
        </ol>
        <section className="mm-ch-plate" aria-live="polite">
          <div className="mm-ch-frame">
            {pic(sel, { w: 600, h: 360, ink: "#3a2511", sea: "transparent", land: "rgba(90,55,20,0.12)", outline: true })}
            <svg className="mm-ch-rose" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="24" /><circle cx="50" cy="50" r="27" />{rose.map((x, i) => <g key={i}><path d={x.full} className="f" /><path d={x.line} /></g>)}</svg>
            <h2>{label(sel)}</h2>
          </div>
          <button type="button" className="mm-ch-seal" onClick={() => go(sel)}>
            <Logo form="square" size={132} theme="charter" />
            <span>{t("menu.start")}</span>
          </button>
        </section>
      </div>
      <footer className="mm-foot">{links}{note}</footer>
    </div>
  );
}

const CLASSROOM = ["#f4a6b4", "#f8d27a", "#a8d8a0", "#a9c8ef", "#cdb4e6", "#f7b98c"];
/** each place in one of the classroom map's colours */
const schoolFill = (id: string) => CLASSROOM[[...id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % CLASSROOM.length];
/** Civics class: a quiz on ruled paper beside the classroom's pull-down map. */
export function ClassMenu<C extends string>({ choices, sel, choose, go, label, descOf, pic, prefs, links, note, ask, swap }: MenuParts<C>) {
  return (
    <div className="mm-cl">
      <header className="mm-cl-head">
        <Logo form="arch" size={84} />
        <div>
          <h1>{t("menu.title")}</h1>
          {swap}
        </div>
        {prefs}
      </header>
      <div className="mm-cl-body">
        <section className="mm-cl-quiz">
          <h2><span aria-hidden="true">1.</span> {ask}</h2>
          <div className="mm-cl-opts" role="radiogroup" aria-label={ask}>
            {choices.map((c, i) => (
              <label key={c} className={sel === c ? "on" : ""}>
                <input type="radio" name="mm-quiz" data-picked={sel === c} checked={sel === c} onChange={choose(c)} />
                <i aria-hidden="true">{String.fromCharCode(65 + i)}</i>
                <span>{label(c)}</span>
              </label>
            ))}
          </div>
          <div className="mm-cl-note" aria-live="polite">
            <p>{descOf(sel)}</p>
            <button type="button" className="btn primary mm-go" onClick={() => go(sel)}>{t("menu.start")}</button>
          </div>
        </section>
        <section className="mm-cl-wall">
          <div className="mm-cl-roller" aria-hidden="true" />
          <div className="mm-cl-map">
            <h2>{label(sel)}</h2>
            {pic(sel, { w: 720, h: 420, sea: "#cfe6f5", land: "#f3eedd", fills: schoolFill, lines: "#5b5a55" })}
          </div>
          <div className="mm-cl-rod" aria-hidden="true" />
        </section>
      </div>
      <footer className="mm-foot">{links}{note}</footer>
    </div>
  );
}

/** Encyclopedia: its front page. The sidebar, the tabs, a featured map, the past elections, and every map in a table. */
export function WikiMenu<C extends string>({ choices, sel, choose, go, label, descOf, pic, epic, elections, startElection, prefs, links, note }: MenuParts<C>) {
  return (
    <div className="mm-wk">
      <aside className="mm-wk-side">
        <Logo form="square" size={118} />
        <b className="mm-wk-name sr-only">{t("menu.title")}</b>
        <h3>{t("ms.maps")}</h3>
        <ul>{choices.map((c) => <li key={c}><button type="button" className="mm-link" onClick={() => go(c)}>{label(c)}</button></li>)}</ul>
        <div className="mm-wk-links">{links}</div>
      </aside>
      <main className="mm-wk-main">
        <div className="mm-wk-top">{prefs}</div>
        <div className="mm-wk-tabs" aria-hidden="true"><span className="on">{t("ms.home")}</span></div>
        <article>
          <header className="mm-wk-hello">
            <h1>{t("menu.title")}</h1>
            <p className="mm-lead">{t("menu.choose")}</p>
          </header>
          {note}
          <div className="mm-wk-cols">
            <section className="mm-wk-box a" aria-live="polite">
              <h2>{label(sel)}</h2>
              <div>
                {pic(sel, { w: 420, h: 230, ink: "#3366cc", sea: "#d6e6f5", land: "#f6f6ee" })}
                <p>{descOf(sel)}</p>
                <button type="button" className="btn primary mm-go" onClick={() => go(sel)}>{t("menu.start")}</button>
              </div>
            </section>
            <section className="mm-wk-box b">
              <h2>{t("eg.button")}</h2>
              <ul>
                {elections.map((e) => (
                  <li key={e.key}>
                    <Noted tip={e.sub} onClick={() => startElection(e)}>
                      {epic(e, 54, 34)}
                      <span className="mm-link">{e.title}</span>
                    </Noted>
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <table className="mm-wk-table">
            <caption>{t("ms.all")}</caption>
            <thead><tr><th scope="col" aria-hidden="true" /><th scope="col">{t("ms.name")}</th><th scope="col">{t("ms.about")}</th></tr></thead>
            <tbody>
              {choices.map((c) => (
                <tr key={c} data-picked={sel === c} className={sel === c ? "on" : ""} onMouseEnter={choose(c)} onClick={() => go(c)}>
                  <td>{pic(c, { w: 72, h: 42, ink: "#3366cc", sea: "#d6e6f5", land: "#f6f6ee" })}</td>
                  <th scope="row"><button type="button" className="mm-link" onFocus={choose(c)} onClick={(e) => (e.stopPropagation(), go(c))}>{label(c)}</button></th>
                  <td>{descOf(c)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>
      </main>
    </div>
  );
}

/** Carbon: IBM's UI shell (header and side navigation), its big light type, a grid of clickable tiles, and
 *  the past elections as a data table with a search in its toolbar. */
export function CarbonMenu<C extends string>({ choices, sel, choose, go, nameOf, label, descOf, pic, epic, elections, startElection, prefs, links, note }: MenuParts<C>) {
  const [q, setQ] = useState("");
  const rows = elections.filter((e) => `${e.title} ${e.sub}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="mm-cb">
      <header className="mm-cb-head">
        <Logo form="arch" size={24} />
        <h1>{t("menu.title")}</h1>
        {prefs}
      </header>
      <nav className="mm-cb-side" aria-label={t("ms.maps")}>
        <h2>{t("ms.maps")}</h2>
        {choices.map((c) => (
          <button type="button" key={c} data-picked={sel === c} className={sel === c ? "on" : undefined} onFocus={choose(c)} onClick={() => go(c)}>{nameOf(c)}</button>
        ))}
        <div className="mm-cb-links">{links}</div>
      </nav>
      <div className="mm-cb-main">
        <p className="mm-cb-lead">{t("menu.choose")}</p>
        <div className="mm-cb-grid">
          {choices.map((c) => (
            <Noted tip={descOf(c)} key={c} className={`mm-cb-tile is-${c}`} onFocus={choose(c)} onClick={() => go(c)}>
              <b>{label(c)}</b>
              {pic(c, c === "weekly" ? { w: 520, h: 300 } : { w: 240, h: 130 })}
              <Ico n="arrow" />
            </Noted>
          ))}
        </div>
        {note}
        <section className="mm-cb-table" aria-labelledby="mm-cb-past">
          <h2 id="mm-cb-past">{t("eg.button")}</h2>
          <label className="mm-cb-search">
            <Ico n="search" />
            <input type="search" value={q} placeholder={t("ms.searchShort")} aria-label={t("ms.searchShort")} onChange={(e) => setQ(e.target.value)} />
          </label>
          <table>
            <thead><tr><th scope="col" /><th scope="col">{t("ms.name")}</th><th scope="col">{t("ms.about")}</th></tr></thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.key} onClick={() => startElection(e)}>
                  <td>{epic(e, 54, 32)}</td>
                  <th scope="row"><button type="button">{e.title}</button></th>
                  <td>{e.sub}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
