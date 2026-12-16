import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { REGIONS, regionOf, type Region } from "../data/regions.ts";
import { chooseGov, govNote } from "./gov.ts";
import type { Chamber, Settings, System } from "../engine/types.ts";
import { carryPreset, sizePresets } from "../engine/defaults.ts";
import { DECADE_IDS, DECADES, decadeOf, senateSize, type DecadeId } from "../data/decades.ts";
import Cli from "./Cli.tsx";
import { getState, update, undo, resetAll, shareHash, useApp } from "../state/store.ts";
import { eraParties, PRES_TEMPLATES, templateSettings } from "../data/eras.ts";
import { whenPicturesReady } from "../state/pictures.ts";
import { fmt, pct } from "./util.ts";
import { t, type Key } from "../i18n/core.ts";
import Parties from "./Parties.tsx";
import { sim } from "./context.ts";
import { TicketEditor } from "./Tickets.tsx";
import { IssuesContest } from "./Issues.tsx";
import { useTheme, getPrefs, setPrefs, usePrefs } from "../state/prefs.ts";
import { onScenarioFile, pickScenarioFile, saveScenarioFile, type FileResult } from "./scenarioFile.ts";
import { RIB_ICON, RibbonAppMenu, RibbonView } from "./Ribbon.tsx";
import { WinSection } from "./PopWindow.tsx";

/** show one contest in tabbed layouts (the Redmond console tree picks them this way) */
export function openBallotTab(id: string) {
  ui.tab = id;
  bump();
}

/** How the settings are laid out: all contests stacked, one tab at a time, folding sections, or a ribbon. */
export type BallotMode = "stack" | "tabs" | "accordion" | "cli" | "ribbon";
const BallotCtx = createContext<{ mode: BallotMode; active: string; captions?: Record<string, string>; shows?: Set<string> }>({ mode: "stack", active: "" });

// open tab and folded sections survive re-renders and language changes
const ui = { tab: "chamber", open: new Set(["chamber", "system"]), v: 0 };
const uiSubs = new Set<() => void>();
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

export function Contest({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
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
        <summary className="contest-head">{title}</summary>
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
        <div className="rib-group" title={note ? `${title}\n${note}` : title}>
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
        {title}
      </legend>
      {note && <p className="contest-note">{note}</p>}
      {children}
    </fieldset>
  );
}

export function Oval({ name, checked, onChange, label, desc, type = "radio" }: { name: string; checked: boolean; onChange: () => void; label: ReactNode; desc?: ReactNode; type?: "radio" | "checkbox" }) {
  // on a ribbon the description is the button's tooltip
  const { mode } = useContext(BallotCtx);
  return (
    <label className="opt" title={mode === "ribbon" && typeof desc === "string" ? desc : undefined}>
      <input type={type} name={name} checked={checked} onChange={onChange} />
      <span className="oval" aria-hidden="true" />
      <span className="opt-text">
        <span className="opt-label">{label}</span>
        {desc && <span className="opt-desc">{desc}</span>}
      </span>
    </label>
  );
}

export const SYSTEMS: Record<Chamber, System[]> = {
  house: ["fptp", "pr", "mmp", "parallel", "wta"],
  senate: ["fptp", "pr", "mmp", "parallel"],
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
    const base = { decade: d === "2020" ? undefined : d, year: undefined, houseSize, baseline: d !== "2020" && s.baseline === "2026" ? ("2024" as const) : s.baseline };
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
  return (
    <div className="tpl-row past-row">
      <label htmlFor={id}>{t("pe.label")}</label>
      <select id={id} value={electionOf(s) ?? ""} onChange={(e) => chooseElection(e.target.value ? Number(e.target.value) : null)}>
        <option value="">{t("pe.none")}</option>
        {PRES_TEMPLATES.map((x) => (
          <option key={x.year} value={x.year}>
            {t("pe.option", { year: String(x.year), names: Object.values(x.tickets).slice(0, 3).map((k) => k.pres.name.split(" ").filter((w) => !/^(Jr\.|[A-Z]\.)$/.test(w)).pop()).join(", ") })}
          </option>
        ))}
      </select>
    </div>
  );
}

function DecadePick({ s }: { s: Settings }) {
  const cur = decadeOf(s.decade).id;
  return (
    <Contest id="decade" title={t("dec.q")} note={t("dec.note")}>
      <div className="opts two">
        {DECADE_IDS.map((d) => {
          const x = DECADES[d];
          return (
            <Oval key={d} name="decade" checked={cur === d} onChange={() => chooseDecade(d)} label={t("dec.label", { y: d })} desc={x.projected ? t("dec.projected", { year: String(x.year) }) : t("dec.desc", { census: String(x.census), year: String(x.year) })} />
          );
        })}
      </div>
      <ElectionPick s={s} id="past-election-dec" />
      <p className="sub-note">{t("pe.note")}</p>
    </Contest>
  );
}

function SeatSize({ s }: { s: Settings }) {
  const presets = sizePresets(regionOf(s), s.decade, mapPops(s));
  return (
    <Contest id="size" title={t("size.q")} note={s.chamber === "president" ? t(decadeOf(s.decade).dcVotes ? "size.noteElectors" : "size.noteElectorsNoDc", { n: s.houseSize + senateSize(s) + (decadeOf(s.decade).dcVotes ? 3 : 0) }) : t("size.note")}>
      <div className="opts two">
        {presets.map((p) => (
          <Oval key={p.desc} name="size" checked={s.houseSize === p.n} onChange={() => update({ houseSize: p.n })} label={fmt(p.n)} desc={t(p.desc as Key)} />
        ))}
      </div>
    </Contest>
  );
}

export default function Ballot() {
  const s = useApp((st) => st.settings);
  const theme = useTheme();
  const mode = theme.ballot;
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
    ...(s.chamber === "president" ? [{ id: "tickets", label: "tab.tickets" as Key }] : []),
    ...(mode === "ribbon" ? [{ id: "view", label: "rib.view" as Key }] : []),
  ];
  // each section's own name (a ribbon group's caption, Version 1's eyebrow)
  const captions = Object.fromEntries(tabs.map((x) => [x.id, t(x.label)]));
  // the ribbon puts several sections on one tab, as groups side by side
  const ribbonTabs: { id: string; label: Key; shows: string[] }[] = [
    { id: "home", label: "rib.home", shows: ["decade", "chamber", "places"] },
    { id: "rules", label: "rib.rules", shows: ["size", "system"] },
    { id: "voters", label: "rib.voters", shows: ["baseline", "issues"] },
    { id: "parties", label: "tab.parties", shows: ["parties"] },
    ...(s.chamber === "president" ? [{ id: "tickets", label: "tab.tickets" as Key, shows: ["tickets"] }] : []),
    { id: "view", label: "rib.view", shows: [] },
  ];
  if (mode === "ribbon") tabs.splice(0, tabs.length, ...ribbonTabs);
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
  const usesDistricts = (s.chamber === "house" && (s.system === "fptp" || s.system === "mmp" || s.system === "parallel")) || (s.chamber === "president" && (s.system === "fptp" || (s.system === "wta" && s.splitMeNe)));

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
    <form id="ballot" className={`ballot mode-${mode}${mode === "ribbon" && !panelOpen ? " collapsed" : ""}`} aria-label={t("ballot.label")} onSubmit={(e) => e.preventDefault()}>
      <BallotCtx.Provider value={{ mode, active, captions, shows: mode === "ribbon" ? new Set(ribbonTabs.find((x) => x.id === active)?.shows ?? []) : undefined }}>
      <div className="ballot-top">
        <span>{t("ballot.top")}</span>
        <span className="ballot-hint">{t("ballot.hint")}</span>
      </div>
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
      {(mode === "tabs" || mode === "ribbon") && (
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

      <DecadePick s={s} />

      {!moved.has("chamber") && <Contest id="chamber" title={t("chamber.q")}>
        <div className="opts">
          <Oval name="chamber" checked={s.chamber === "house"} onChange={() => setChamber("house")} label={t("chamber.house")} />
          <Oval name="chamber" checked={s.chamber === "senate"} onChange={() => setChamber("senate")} label={t("chamber.senate")} desc={t("chamber.senateDesc", { n: senateSize(s) })} />
          <Oval name="chamber" checked={s.chamber === "president"} onChange={() => setChamber("president")} label={t("chamber.president")} />
        </div>
      </Contest>}

      {s.chamber !== "senate" && <SeatSize s={s} />}

      <Contest id="system" title={t("sys.q")}>
        <div className="opts">
          {systems.map((x) => (
            <Oval key={x} name="system" checked={s.system === x} onChange={() => update({ system: x })} label={t(`sys.${s.chamber}.${x}` as Key)} desc={t(`sys.${s.chamber}.${x}.d` as Key)} />
          ))}
        </div>
        {s.chamber === "president" && s.system === "wta" && (
          <div className="sub">
            <Oval type="checkbox" name="mene" checked={s.splitMeNe} onChange={() => update({ splitMeNe: !s.splitMeNe })} label={t("sys.mene")} desc={t("sys.mene.d")} />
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
        {usesDistricts && (
          <div className="sub">
            <p className="sub-note">
              {s.houseSize === 435 && !s.expanded && (s.system === "fptp" || s.chamber === "president")
                ? t("sys.noteReal")
                : t("sys.noteMaps")}
            </p>
          </div>
        )}
      </Contest>

      <Contest id="baseline" title={t("base.q")}>
        <div className="opts">
          <Oval name="baseline" checked={s.baseline === "2024"} onChange={() => update({ baseline: "2024" })} label={t("base.2024")} desc={t("base.2024.d")} />
          <Oval name="baseline" checked={s.baseline === "2026"} onChange={() => update({ baseline: "2026" })} label={t("base.2026")} desc={t("base.2026.d")} />
          <Oval name="baseline" checked={s.baseline === "ideology"} onChange={() => update({ baseline: "ideology" })} label={t("base.ideology")} desc={t("base.ideology.d")} />
        </div>
        <div className="sub">
          <div className="sub-row">
            <label className="sub-label" htmlFor="squeeze">{t("base.squeeze")}</label>
            <input id="squeeze" type="range" min={0} max={2} step={0.05} value={s.majorEffect} onChange={(e) => update({ majorEffect: Number(e.target.value) })} />
            <output htmlFor="squeeze">{pct(s.majorEffect * 100, 0)}</output>
          </div>
          <p className="sub-note">{t("base.squeezeNote")}</p>
        </div>
      </Contest>

      <Contest id="places" title={t("places.q")}>
        <div className="sub-row region-row">
          <label className="sub-label" htmlFor="region">{t("region.label")}</label>
          <select id="region" value={regionOf(s)} onChange={(e) => chooseRegion(e.target.value as Region)}>
            {[...REGIONS, ...(regionOf(s) === "legacy" ? (["legacy"] as const) : [])].map((r) => (
              <option key={r} value={r}>{t(`region.${r}` as Key)}</option>
            ))}
          </select>
        </div>
        <p className="sub-note">{t(`region.${regionOf(s)}.d` as Key)}</p>
      </Contest>

      {s.chamber === "house" && (
        <Contest id="gov" title={t("gov.q")}>
          <div className="opts">
            {(["us", "uk", "de"] as const).map((g) => (
              <Oval key={g} name="gov" checked={(s.gov ?? "us") === g} onChange={() => chooseGov(g)} label={t(`gov.${g}` as Key)} desc={t(`gov.${g}.d` as Key)} />
            ))}
          </div>
          {govNote(s) && <p className="sub-note">{govNote(s)}</p>}
        </Contest>
      )}

      <Parties />

      <IssuesContest />
      {s.chamber === "president" && <TicketEditor />}

      </div>
      <div className="ribbon-tools">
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
      </div>
      <div className="timing" aria-hidden="true" />
      </BallotCtx.Provider>
    </form>
  );
}
