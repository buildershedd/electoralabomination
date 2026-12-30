import type { Theme } from "../theme/themes.ts";
import { BALLOT_RULES, oneWinner, STV_SEATS } from "../engine/ballots.ts";
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { regionOf, type Region } from "../data/regions.ts";
import { chooseGov, govNote } from "./gov.ts";
import type { Chamber, Settings, System } from "../engine/types.ts";
import { carryPreset, sizePresets } from "../engine/defaults.ts";
import { DECADE_IDS, DECADES, dcVotesIn, decadeOf, houseTotal, senateSize, senatorElectors, type DecadeId } from "../data/decades.ts";
import Cli from "./Cli.tsx";
import ElectionGallery from "./ElectionGallery.tsx";
import { getState, update, undo, resetAll, shareHash, useApp } from "../state/store.ts";
import { eraParties, templateSettings } from "../data/eras.ts";
import { whenPicturesReady } from "../state/pictures.ts";
import { fmt, pct } from "./util.ts";
import { t, type Key } from "../i18n/core.ts";
import Parties from "./Parties.tsx";
import { sim } from "./context.ts";
import { MoodContest, TicketEditor, PrimaryEditor } from "./Tickets.tsx";
import { IssuesContest } from "./Issues.tsx";
import { useTheme, getPrefs, setPrefs, usePrefs } from "../state/prefs.ts";
import { closeSettings } from "../state/drawer.ts";
import { onScenarioFile, pickScenarioFile, saveScenarioFile, type FileResult } from "./scenarioFile.ts";
import { RIB_ICON, RibbonAppMenu, RibbonNight, RibbonScroll, RibbonView } from "./Ribbon.tsx";
import { contestName, ContestPick, PrimaryRules } from "./Primary.tsx";
import { Ico } from "./Ico.tsx";
import { WinSection } from "./PopWindow.tsx";
import { Noted, Tip } from "./Tip.tsx";

/** show one contest in tabbed layouts (the Redmond console tree picks them this way) */
export function openBallotTab(id: string) {
  ui.tab = id;
  bump();
}

/** How the settings are laid out: all contests stacked, one tab at a time, folding sections, or a ribbon. */
export type BallotMode = "stack" | "tabs" | "accordion" | "cli" | "ribbon";
const BallotCtx = createContext<{ mode: BallotMode; active: string; captions?: Record<string, string>; shows?: Set<string> }>({ mode: "stack", active: "" });
/** ribbon, tabs, or the stacked list: parties and tickets follow the layout, not the theme */
export const useBallotMode = () => useContext(BallotCtx).mode;

// open tab and folded sections survive re-renders and language changes
const ui = { tab: "chamber", open: new Set(["chamber", "system"]), v: 0 };
const uiSubs = new Set<() => void>();
/** The settings open on this tab (or section) the next time they are drawn: the main menu's ribbon tabs. */
export const openTab = (id: string) => void (ui.tab = id);
const bump = () => {
  ui.v++;
  uiSubs.forEach((f) => f());
};
const useBallotUi = () =>
  useSyncExternalStore(
    (f) => {
      uiSubs.add(f);
      return () => uiSubs.delete(f);
    },
    () => ui.v,
    () => ui.v,
  );

/** `note` is a line under the question; `tip` is shown when the pointer rests on the question (Tip.tsx; on the ribbon both are the group's tooltip) */
export function Contest({ id, title, note, tip, children }: { id: string; title: string; note?: string; tip?: string; children: ReactNode }) {
  const { mode, active, captions, shows } = useContext(BallotCtx);
  useBallotUi();
  const tabbed = mode === "tabs" || mode === "ribbon";
  if (tabbed && !(shows ? shows.has(id) : active === id)) return null;
  if (mode === "accordion")
    return (
      <details
        className="contest acc"
        open={ui.open.has(id)}
        onToggle={(e: { currentTarget: HTMLDetailsElement }) => {
          const o = e.currentTarget.open;
          if (o !== ui.open.has(id)) {
            if (o) ui.open.add(id);
            else ui.open.delete(id);
            bump();
          }
        }}
      >
        <summary className="contest-head"><Tip text={tip}>{title}</Tip></summary>
        <div className="acc-body" role="group" aria-label={title}>
          {note && <p className="contest-note">{note}</p>}
          {children}
        </div>
      </details>
    );
  // a ribbon group: the controls, the tab's name underneath, the question and note as its tooltip
  if (mode === "ribbon")
    return (
      <fieldset className="contest rib-contest" id={`c-${id}`}>
        <legend className="sr-only">{title}</legend>
        <div className="rib-group" title={note || tip ? `${title}\n${note ?? tip}` : title}>
          <div className="rib-group-body">{children}</div>
          <div className="rib-caption">{captions?.[id] ?? title}</div>
        </div>
      </fieldset>
    );
  return (
    <fieldset className="contest" id={`c-${id}`} role={tabbed ? "tabpanel" : undefined} aria-labelledby={tabbed ? `tab-${id}` : undefined}>
      <legend className="contest-head">
        {captions?.[id] && (
          <span className="contest-eyebrow" aria-hidden="true">
            {captions[id]}
          </span>
        )}
        <Tip text={tip}>{title}</Tip>
      </legend>
      {note && <p className="contest-note">{note}</p>}
      {children}
    </fieldset>
  );
}

/** `ico`: the picture on its ribbon button in Aero, a name in public/icons/aero.css; `rb`: the one on the other themes'
 *  ribbon (public/icons/ribbon), where it goes by another name */
export function Oval({ name, checked, onChange, label, desc, tip, ico, rb, type = "radio" }: { name: string; ico?: string; rb?: string; checked: boolean; onChange: () => void; label: ReactNode; desc?: string; tip?: string; type?: "radio" | "checkbox" }) {
  // what the option means is its note; Aero's ribbon has it as the button's tooltip, and under a House size
  const ribbon = useContext(BallotCtx).mode === "ribbon";
  return (
    <Noted as="label" className="opt" style={ribbon && ico ? { ["--ico" as string]: `var(--ico-${ico})`, ["--rb" as string]: `var(--rb-${rb ?? ico})` } : undefined} title={ribbon ? (desc ?? tip) : undefined} tip={ribbon ? undefined : (desc ?? tip)}>
      <input type={type} name={name} checked={checked} onChange={onChange} />
      <span className="oval" aria-hidden="true" />
      <span className="opt-text">
        <span className="opt-label">{label}</span>
        {ribbon && desc && <span className="opt-desc">{desc}</span>}
      </span>
    </Noted>
  );
}

export const SYSTEMS: Record<Chamber, System[]> = {
  house: ["fptp", "pr", "mmp", "parallel", "stv", "wta"],
  senate: ["fptp", "pr", "mmp", "parallel", "stv"],
  president: ["wta", "fptp", "pr"],
};

/** Switch chamber, keeping the voting system when the new chamber offers it. */
export function chooseChamber(c: Chamber) {
  update((s) => ({ chamber: c, system: SYSTEMS[c].includes(s.system) ? s.system : SYSTEMS[c][0] }));
}

/** Populations of the places actually on the map, so the Wyoming rule follows the smallest one. */
function mapPops(s: Settings, region: Region = regionOf(s)): Record<string, number> {
  return Object.fromEntries(sim.inPlay({ ...s, region, expanded: region !== "usa" }).filter((e) => e.kind === "state" || e.kind === "expanded").map((e) => [e.id, e.pop]));
}

/** 3.6: switch the map's region, keeping the same kind of House size (Wyoming rule stays the Wyoming rule). */
export function chooseRegion(r: Region) {
  update((s) => {
    const from = regionOf(s);
    const houseSize = carryPreset(s.houseSize, from, r, s.decade, s.decade, mapPops(s), mapPops(s, r));
    return { region: r, expanded: r !== "usa", houseSize };
  });
}

/** Switch decade: the same preset House size (its count differs by census), and no 2026 starting point before the 2020s. */
export function chooseDecade(d: DecadeId) {
  update((s) => {
    const houseSize = carryPreset(s.houseSize, regionOf(s), regionOf(s), s.decade, d, mapPops(s), mapPops({ ...s, decade: d }));
    const base = { decade: d === "2020" ? undefined : d, year: undefined, houseSize };
    // another country's slate stays; otherwise the decade brings its own parties (custom ones stay too)
    if (s.template) return base;
    const parties = [...eraParties(d), ...s.parties.filter((p) => p.custom)];
    const ids = new Set(parties.map((p) => p.id));
    const keep = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([id]) => ids.has(id)));
    return { ...base, parties, removed: s.removed.filter((id) => ids.has(id)), majors: ["D", "R"], heirs: undefined, tweaks: keep(s.tweaks), tickets: Object.fromEntries(Object.entries(s.tickets).filter(([id, tk]) => ids.has(id) && !tk.baked)) };
  });
}

/** Start from a past presidential election: its census, parties, tickets and state results. */
export function chooseElection(year: number | null) {
  if (year === null) {
    const s = getState().settings;
    return chooseDecade(decadeOf(s.decade).id);
  }
  const patch = templateSettings(year);
  if (patch) update(() => patch);
}

/** the past election the settings are set at, if any */
export const electionOf = (s: Settings) => s.year ?? null;

export function ElectionPick({ s, id = "past-election" }: { s: Settings; id?: string }) {
  return <ElectionGallery s={s} id={id} />;
}

function DecadePick({ s }: { s: Settings }) {
  const cur = decadeOf(s.decade).id;
  return (
    <Contest id="decade" title={t("dec.q")} tip={`${t("dec.note")}\n${t("pe.note")}`}>
      <div className="opts two">
        {DECADE_IDS.map((d) => {
          const x = DECADES[d];
          return (
            <Oval key={d} name="decade" ico="calendar" checked={cur === d} onChange={() => chooseDecade(d)} label={t("dec.label", { y: d })} desc={x.projected ? t("dec.projected", { year: String(x.year) }) : undefined} tip={x.projected ? undefined : t("dec.desc", { census: String(x.census), year: String(x.year) })} />
          );
        })}
      </div>
      <ElectionPick s={s} id="past-election-dec" />
    </Contest>
  );
}

function SeatSize({ s }: { s: Settings }) {
  const presets = sizePresets(regionOf(s), s.decade, mapPops(s), s.template);
  return (
    <Contest id="size" title={t("size.q")} note={s.chamber === "president" ? t(dcVotesIn(s) ? "size.noteElectors" : "size.noteElectorsNoDc", { n: houseTotal(s) + senatorElectors(s) + (dcVotesIn(s) ? 3 : 0) }) : undefined} tip={t("size.note")}>
      <div className="opts two">
        {presets.map((p) => (
          <Oval key={p.desc} name="size" ico="seats" checked={s.houseSize === p.n} onChange={() => update({ houseSize: p.n })} label={fmt(p.n)} desc={t(p.desc as Key)} />
        ))}
      </div>
    </Contest>
  );
}

/** `mode`: laid out this way, whatever the theme says (a layout's phone version) */
/** `only`: just these sections, without the tabs and the foot ("foot" is a section here) */
export default function Ballot({ mode: forced, only }: { mode?: Theme["ballot"]; only?: string[] } = {}) {
  const s = useApp((st) => st.settings);
  const theme = useTheme();
  const mode = forced ?? theme.ballot;
  const moved = new Set(theme.moved ?? []);
  const panelOpen = usePrefs().panel;
  useBallotUi();
  const canUndo = useApp((st) => st.past.length > 0);
  const tabs: { id: string; label: Key }[] = [
    { id: "decade", label: "tab.decade" },
    ...(moved.has("chamber") ? [] : [{ id: "chamber", label: "tab.chamber" as Key }]),
    ...(s.chamber !== "senate" ? [{ id: "size", label: "tab.size" as Key }] : []),
    { id: "system", label: "tab.system" },
    { id: "baseline", label: "tab.baseline" },
    { id: "places", label: "tab.places" },
    { id: "parties", label: "tab.parties" },
    { id: "issues", label: "tab.issues" },
    s.chamber === "president" ? { id: "tickets", label: "tab.tickets" as Key } : { id: "leaders", label: "ld.leader" as Key },
    ...(mode === "ribbon" ? [{ id: "view", label: "rib.view" as Key }] : []),
  ];
  // each section's own name (a ribbon group's caption, Version 1's eyebrow)
  const captions = { ...Object.fromEntries(tabs.map((x) => [x.id, t(x.label)])), mood: t("tab.mood"), ballot: t("rb.tab") };
  // sections that share another's tab
  const people = s.chamber === "president" ? "tickets" : "leaders";
  const together: Record<string, string[]> = { system: ["system", "ballot", "gov"], [people]: [people, "mood"] };
  // the ribbon puts several sections on one tab, as groups side by side
  const ribbonTabs: { id: string; label: Key; shows: string[] }[] = [
    { id: "home", label: "rib.home", shows: ["decade", "chamber", "places"] },
    { id: "rules", label: "rib.rules", shows: ["size", "system", "ballot", "gov"] },
    { id: "voters", label: "rib.voters", shows: ["baseline", "issues"] },
    { id: "parties", label: "tab.parties", shows: ["parties"] },
    { id: people, label: s.chamber === "president" ? "tab.tickets" : "ld.leader", shows: [people, "mood"] },
    { id: "view", label: "rib.view", shows: [] },
  ];
  if (mode === "ribbon") tabs.splice(0, tabs.length, ...ribbonTabs);
  // a primary is run by its party's rules, on one map, among candidates: the other sections don't apply
  if (s.primary) tabs.splice(0, tabs.length, ...tabs.filter((x) => (mode === "ribbon" ? ["home", "voters", "tickets", "view"] : ["chamber", "issues", "tickets"]).includes(x.id)));
  const active = tabs.some((x) => x.id === ui.tab) ? ui.tab : tabs[0].id;
  const pick = (id: string) => {
    // a Windows ribbon: the open tab collapses it, a closed one opens on that tab
    if (mode === "ribbon") {
      if (getPrefs().panel && id === active) {
        setPrefs({ panel: false });
        return;
      }
      if (!getPrefs().panel) setPrefs({ panel: true });
    }
    ui.tab = id;
    bump();
  };
  const [copied, setCopied] = useState<"" | "ok" | "fail">("");
  const [fileMsg, setFileMsg] = useState<FileResult | null>(null);
  const showFile = (r: FileResult | null) => {
    if (!r || !r.msg) return;
    setFileMsg(r);
    setTimeout(() => setFileMsg((m) => (m === r ? null : m)), 4000);
  };
  useEffect(() => onScenarioFile(showFile), []);
  const systems = SYSTEMS[s.chamber];
  const usesList = s.system === "pr" || s.system === "mmp" || s.system === "parallel";

  const usesDistricts = (s.chamber === "house" && (s.system === "fptp" || s.system === "mmp" || s.system === "parallel" || s.system === "stv")) || (s.chamber === "president" && (s.system === "fptp" || (s.system === "wta" && s.splitMeNe)));

  const setChamber = chooseChamber;
  const link = () => {
    void whenPicturesReady().then(() => {
      const hash = shareHash();
      const url = location.href.split("#")[0] + (hash ? "#" + hash : "");
      navigator.clipboard?.writeText(url).then(() => setCopied("ok"), () => setCopied("fail")) ?? setCopied("fail");
      setTimeout(() => setCopied(""), 2500);
    });
  };

  // the Terminal theme takes its settings as typed commands
  if (mode === "cli") return <Cli />;

  return (
    <form id="ballot" className={`ballot mode-${mode}${mode === "ribbon" && !panelOpen ? " collapsed" : ""}${only ? " only" : ""}`} aria-label={t("ballot.label")} onSubmit={(e) => e.preventDefault()}>
      <BallotCtx.Provider value={{ mode, active, captions, shows: only ? new Set(only) : mode === "ribbon" ? new Set(ribbonTabs.find((x) => x.id === active)?.shows ?? []) : together[active] ? new Set(together[active]) : undefined }}>
      {!only && <div className="ballot-top">
        {/* Windows 8's settings: the ringed arrow puts them away; an iPhone's sheet has its ✕ */}
        {(theme.id === "metro" || theme.id.startsWith("glass")) && (
          <button type="button" className="bt-back" aria-label={t("view.hide")} title={t("view.hide")} onClick={closeSettings}><Ico n={theme.id === "metro" ? "back" : "close"} /></button>
        )}
        <span>{t("ballot.top")}</span>
        {/* the paper themes are ballots; anywhere else there is no oval to fill in */}
        {theme.id.startsWith("ballot") && <span className="ballot-hint">{t("ballot.hint")}</span>}
      </div>}
      {mode === "ribbon" && (
        <RibbonAppMenu
          items={[
            { id: "open", label: t("file.open"), icon: RIB_ICON.open(32), run: () => void pickScenarioFile().then(showFile) },
            { id: "save", label: t("file.save"), icon: RIB_ICON.save(32), run: () => void whenPicturesReady().catch(() => {}).then(saveScenarioFile).then(showFile) },
            { id: "link", label: t(copied === "ok" ? "foot.copied" : copied === "fail" ? "foot.copyFail" : "foot.copy"), icon: RIB_ICON.link(32), run: link },
            { id: "undo", label: t("foot.undo"), icon: RIB_ICON.undo(32), run: undo, disabled: !canUndo },
            { id: "reset", label: t("foot.reset"), icon: RIB_ICON.reset(32), run: resetAll },
          ]}
        />
      )}
      {!only && (mode === "tabs" || mode === "ribbon") && (
        <div
          className="ballot-tabs"
          role="tablist"
          aria-label={t("ballot.label")}
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            const rtl = document.documentElement.dir === "rtl";
            const step = (e.key === "ArrowRight") !== rtl ? 1 : -1;
            const i = tabs.findIndex((x) => x.id === active);
            const next = tabs[(i + step + tabs.length) % tabs.length].id;
            pick(next);
            requestAnimationFrame(() => document.getElementById(`tab-${next}`)?.focus());
          }}
        >
          {tabs.map((x) => (
            <button key={x.id} id={`tab-${x.id}`} type="button" role="tab" aria-selected={active === x.id} aria-controls={`c-${x.id}`} tabIndex={active === x.id ? 0 : -1} onClick={() => pick(x.id)}>
              {t(x.label)}
            </button>
          ))}
        </div>
      )}
      {mode === "ribbon" && (
        <button type="button" className="ribbon-collapse" aria-expanded={panelOpen} aria-label={t(panelOpen ? "view.hide" : "view.show")} onClick={() => setPrefs({ panel: !panelOpen })} />
      )}

      <div className={mode === "ribbon" ? "rib-band" : "ballot-contests"} role={mode === "ribbon" ? "tabpanel" : undefined} aria-labelledby={mode === "ribbon" ? `tab-${active}` : undefined}>
      {mode === "ribbon" && active === "view" && <RibbonView />}

      {!s.primary && <DecadePick s={s} />}

      {!moved.has("chamber") && <Contest id="chamber" title={t("chamber.q")}>
        <div className="opts">
          <Oval name="chamber" ico="house" checked={s.chamber === "house"} onChange={() => setChamber("house")} label={t("chamber.house")} />
          <Oval name="chamber" ico="senate" checked={s.chamber === "senate"} onChange={() => setChamber("senate")} label={t("chamber.senate")} desc={t("chamber.senateDesc", { n: senateSize(s) })} />
          <Oval name="chamber" ico="president" checked={s.chamber === "president"} onChange={() => setChamber("president")} label={t("chamber.president")} />
        </div>
        {s.chamber === "president" && <div className="sub"><ContestPick s={s} /></div>}
      </Contest>}

      {!s.primary && s.chamber !== "senate" && <SeatSize s={s} />}

      {!s.primary && <>
      <Contest id="system" title={t("sys.q")} tip={usesDistricts ? t(s.houseSize === 435 && !s.expanded && (s.system === "fptp" || s.chamber === "president") ? "sys.noteReal" : "sys.noteMaps") : undefined}>
        <div className="opts">
          {systems.map((x) => (
            <Oval key={x} name="system" ico={x === "stv" ? "people" : x} rb={x} checked={s.system === x} onChange={() => update({ system: x })} label={t(`sys.${s.chamber}.${x}` as Key)} desc={t(`sys.${s.chamber}.${x}.d` as Key)} />
          ))}
        </div>
        {s.chamber === "president" && s.system === "wta" && (
          <div className="sub">
            <Oval type="checkbox" name="mene" checked={s.splitMeNe} onChange={() => update({ splitMeNe: !s.splitMeNe })} label={t("sys.mene")} desc={t("sys.mene.d")} />
          </div>
        )}
        {s.system === "stv" && s.chamber === "house" && (
          <div className="sub">
            <WinSection label={t("rb.seats")} icon={RIB_ICON.sliders(32)}>
              <div className="sub-row">
                <label className="sub-label" htmlFor="stv-seats">{t("rb.seats")}</label>
                <input id="stv-seats" type="range" min={3} max={9} step={1} value={s.stvSeats ?? STV_SEATS} onChange={(e) => update({ stvSeats: Number(e.target.value) })} />
                <output htmlFor="stv-seats">{fmt(s.stvSeats ?? STV_SEATS)}</output>
              </div>
            </WinSection>
          </div>
        )}
        {usesList && (
          <div className="sub">
            <div className="sub-row">
              <span className="sub-label">{t("sys.formula")}</span>
              <div className="seg" role="radiogroup" aria-label={t("sys.formulaAria")}>
                {(["dhondt", "sainte-lague", "hare"] as const).map((f) => (
                  <button key={f} type="button" role="radio" aria-checked={s.prFormula === f} onClick={() => update({ prFormula: f })}>
                    {t(f === "dhondt" ? "sys.dhondt" : f === "sainte-lague" ? "sys.sl" : "sys.hare")}
                  </button>
                ))}
              </div>
            </div>
            <WinSection label={t("sys.threshold")} icon={RIB_ICON.sliders(32)}>
              <div className="sub-row">
                <label className="sub-label" htmlFor="threshold">{t("sys.threshold")}</label>
                <input id="threshold" type="range" min={0} max={10} step={0.5} value={s.threshold} onChange={(e) => update({ threshold: Number(e.target.value) })} />
                <output htmlFor="threshold">{s.threshold ? pct(s.threshold, s.threshold % 1 ? 1 : 0) : t("sys.none")}</output>
              </div>
            </WinSection>
          </div>
        )}
      </Contest>

      {oneWinner(s) && (
        <Contest id="ballot" title={t("rb.q")} tip={t("rb.note")}>
          <div className="opts">
            <Oval name="ballot" ico="ballotbox" rb="one" checked={!s.ballot} onChange={() => update({ ballot: undefined })} label={t("rb.one")} desc={t("rb.one.d")} />
            {BALLOT_RULES.map((x) => (
              <Oval key={x} name="ballot" ico="ballotbox" rb={x} checked={s.ballot === x} onChange={() => update({ ballot: x })} label={t(`rb.${x}` as Key)} desc={t(`rb.${x}.d` as Key)} />
            ))}
          </div>
        </Contest>
      )}

      <Contest id="baseline" title={t(mode === "ribbon" ? "base.q" : "base.squeeze")} tip={`${t("base.squeezeNote")}\n${t(s.baseline === "ideology" ? "base.ideology.d" : "base.real")}`}>
        <div className="sub">
          <div className="sub-row">
            <label className={mode === "ribbon" ? "sub-label" : "sr-only"} htmlFor="squeeze">{t("base.squeeze")}</label>
            <input id="squeeze" type="range" min={0} max={2} step={0.05} value={s.majorEffect} onChange={(e) => update({ majorEffect: Number(e.target.value) })} />
            <output htmlFor="squeeze">{pct(s.majorEffect * 100, 0)}</output>
          </div>
        </div>
      </Contest>

      <Contest id="places" title={t("places.q")} tip={regionOf(s) === "custom" ? undefined : t(`region.${regionOf(s)}.d` as Key)}>
        <div className="sub-row region-row">
          <b>{regionOf(s) === "custom" ? t("menu.custom") : t(`region.${regionOf(s)}` as Key)}</b>
          <button type="button" className={mode === "ribbon" ? "rib-large" : "btn"} onClick={() => window.dispatchEvent(new Event("ea:mainmenu"))}>
            {mode === "ribbon" && RIB_ICON.map(32)}
            <span>{t("menu.choose")}</span>
          </button>
        </div>
      </Contest>

      {s.chamber === "house" && (
        <Contest id="gov" title={t("gov.q")}>
          <div className="opts">
            {(["us", "uk", "de", "wc", "wu"] as const).map((g) => (
              <Oval key={g} name="gov" ico={g} checked={(s.gov ?? "us") === g} onChange={() => chooseGov(g)} label={t(`gov.${g}` as Key)} desc={t(`gov.${g}.d` as Key)} />
            ))}
          </div>
          {govNote(s) && <p className="sub-note">{govNote(s)}</p>}
        </Contest>
      )}

      <Parties />

      </>}
      <IssuesContest />
      {s.primary ? (
        <>
          <Contest id="tickets" title={contestName(s)}>
            {moved.has("chamber") && <ContestPick s={s} />}
            <PrimaryRules s={s} />
          </Contest>
          <PrimaryEditor />
        </>
      ) : (
        <>
          {s.chamber === "president" ? <TicketEditor /> : <TicketEditor leaders />}
          {moved.has("chamber") && s.chamber === "president" && <Contest id="tickets" title={t("pri.general")}><ContestPick s={s} /></Contest>}
          <MoodContest />
        </>
      )}

      {mode === "ribbon" && active === "home" && s.chamber === "president" && !s.primary && <RibbonNight />}
      </div>
      {mode === "ribbon" && panelOpen && <RibbonScroll tab={`${active} ${s.chamber}`} />}
      {(!only || only.includes("foot")) && <div className="ribbon-tools">
      <div className="ballot-foot">
        <button type="button" onClick={undo} disabled={!canUndo}>{t("foot.undo")}</button>
        <button type="button" onClick={resetAll}>{t("foot.reset")}</button>
        <button type="button" className="primary" onClick={link}>{t(copied === "ok" ? "foot.copied" : copied === "fail" ? "foot.copyFail" : "foot.copy")}</button>
      </div>
      <div className="ballot-foot ballot-file">
        <button type="button" onClick={() => void whenPicturesReady().catch(() => {}).then(saveScenarioFile).then(showFile)}>{t("file.save")}</button>
        <button type="button" title={t("file.drop")} onClick={() => void pickScenarioFile().then(showFile)}>{t("file.open")}</button>
        <span className={`file-msg${fileMsg && !fileMsg.ok ? " bad" : ""}`} role="status" aria-live="polite">{fileMsg?.msg ?? ""}</span>
      </div>
      </div>}
      <div className="timing" aria-hidden="true" />
      </BallotCtx.Provider>
    </form>
  );
}
