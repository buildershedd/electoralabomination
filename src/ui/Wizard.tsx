// Aero's setup wizard: a Windows 7 install-style window. Nothing is written to the
// election until Finish. Cancel, the close box and Escape leave it as it was.
import { BALLOT_RULES, oneWinner, STV_SEATS, type BallotRule } from "../engine/ballots.ts";
import { Logo } from "./Logo.tsx";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import type { Candidate, Chamber, PartyDef, PrFormula, Settings, System, Ticket } from "../engine/types.ts";
import { carryPreset, nearestPreset, sizePresets } from "../engine/defaults.ts";
import { DECADE_IDS, decadeOf, senateSize, type DecadeId } from "../data/decades.ts";
import { eraParties, GENERAL_ELECTIONS, PRES_TEMPLATES, isGeneralElection, slateKey, templateSettings } from "../data/eras.ts";
import { CATEGORIES, ISSUES, eraIssues, type IssueId } from "../data/issues.ts";
import { defaultStance, dimensionsOn, issueWeight, stancesOf } from "../engine/issues.ts";
import { emptyTicket, HOME_PRES, HOME_VP } from "../engine/tickets.ts";
import { ENTITIES } from "../data/base.ts";
import { TEMPLATES, templateLeaders } from "../data/templates.ts";
import { regionOf } from "../data/regions.ts";
import { renamed } from "../data/candidates.ts";
import { atHome, homeRules, ownTickets, slateSettings, startsFrom } from "../state/slate.ts";
import { getState, update } from "../state/store.ts";
import { useTheme } from "../state/prefs.ts";
import { compareNames, localParty, placeName, signed, t, type Key } from "../i18n/core.ts";
import { fmt, pct } from "./util.ts";
import { Noted } from "./Tip.tsx";

const SYSTEMS: Record<Chamber, System[]> = {
  house: ["fptp", "pr", "mmp", "parallel", "stv", "wta"],
  senate: ["fptp", "pr", "mmp", "parallel", "stv"],
  president: ["wta", "fptp", "pr"],
};

/** Which real setup flow the wizard imitates in the current theme. Each kind lays out the same
 *  parts (title bar, step list, pages, buttons) the way that system did; the "paper" kind is
 *  the editorial themes, each dressed in its own stylesheet. */
type WizKind = "aero" | "win97" | "metro" | "fluent" | "aqua" | "glass" | "adwaita" | "material" | "carbon" | "dos" | "paper";
const WIZ_KIND: Record<string, WizKind> = {
  aero: "aero", view: "aero", redmond: "win97", metro: "metro", fluent: "fluent", aqua: "aqua",
  glass: "glass", adwaita: "adwaita", breeze: "adwaita", material: "material", holo: "material", marshmallow: "material", carbon: "carbon", terminal: "dos",
};
export const wizKind = (id: string): WizKind => WIZ_KIND[id.replace(/-(dark|light)$/, "")] ?? "paper";

type Step = "welcome" | "chamber" | "decade" | "system" | "size" | "places" | "base" | "parties" | "issues" | "tickets" | "review";

interface Draft {
  decade: DecadeId;
  year: number | null;
  chamber: Chamber;
  system: System;
  ballot?: BallotRule;
  stvSeats?: number;
  houseSize: number;
  prFormula: PrFormula;
  threshold: number;
  majorEffect: number;
  expanded: boolean;
  splitMeNe: boolean;
  parties: PartyDef[];
  removed: string[];
  majors: string[];
  heirs?: Record<string, string>;
  template?: string;
  tweaks: Record<string, number>;
  advanced: boolean;
  issueWeight: Partial<Record<string, number>>;
  baseTurnout: Partial<Record<string, number>>;
  groupTurnout: Partial<Record<string, number>>;
  tickets: Record<string, Ticket>;
}

/** short names for the step list (the Mac installer's sidebar, the stepper in some themes) */
const STEP_NAME: Record<Step, Key> = {
  welcome: "wiz.stepIntro", chamber: "tab.chamber", decade: "tab.decade", system: "tab.system", size: "tab.size", places: "tab.places",
  base: "tab.baseline", parties: "tab.parties", issues: "tab.issues", tickets: "tab.tickets", review: "wiz.stepReview",
};

/** the welcome and page art for the themes that show one (Windows 11, Windows 2000): a ballot card and bars */
function WizArt() {
  return (
    <svg viewBox="0 0 160 128" aria-hidden="true" focusable="false">
      <rect className="wa-card" x="26" y="14" width="92" height="104" rx="8" />
      <rect className="wa-line" x="40" y="32" width="52" height="6" rx="3" />
      <rect className="wa-line" x="40" y="46" width="64" height="6" rx="3" />
      <circle className="wa-oval" cx="46" cy="70" r="6" />
      <rect className="wa-line" x="58" y="67" width="40" height="6" rx="3" />
      <circle className="wa-oval on" cx="46" cy="90" r="6" />
      <rect className="wa-line" x="58" y="87" width="34" height="6" rx="3" />
      <rect className="wa-bar b1" x="106" y="70" width="12" height="40" rx="3" />
      <rect className="wa-bar b2" x="122" y="54" width="12" height="56" rx="3" />
      <rect className="wa-bar b3" x="138" y="84" width="12" height="26" rx="3" />
      <circle className="wa-tick" cx="118" cy="26" r="14" />
      <path className="wa-tick-mark" d="M111 26.5l5 5 9-10" />
    </svg>
  );
}

const listeners = new Set<() => void>();
let open = false;
const bump = () => listeners.forEach((f) => f());

export function openWizard() {
  open = true;
  bump();
}
export function closeWizard() {
  open = false;
  bump();
}
function useWizardOpen() {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => open,
    () => false,
  );
}

function withCustoms(base: PartyDef[], s: Settings): PartyDef[] {
  const customs = s.parties.filter((p) => p.custom && !base.some((b) => b.id === p.id));
  return [...base, ...customs];
}

function fromSettings(s: Settings): Draft {
  return {
    decade: decadeOf(s.decade).id,
    year: s.year ?? null,
    chamber: s.chamber,
    system: s.system,
    ballot: s.ballot,
    stvSeats: s.stvSeats,
    houseSize: s.houseSize,
    prFormula: s.prFormula,
    threshold: s.threshold,
    majorEffect: s.majorEffect,
    expanded: s.expanded,
    splitMeNe: s.splitMeNe,
    parties: s.parties.map((p) => ({ ...p, pos: [...p.pos] as PartyDef["pos"], imp: [...p.imp] as PartyDef["imp"], stances: p.stances ? { ...p.stances } : undefined })),
    removed: [...s.removed],
    majors: [...s.majors],
    heirs: s.heirs ? { ...s.heirs } : undefined,
    template: s.template,
    tweaks: { ...s.tweaks },
    advanced: !!s.advanced,
    issueWeight: { ...(s.issueWeight ?? {}) },
    baseTurnout: { ...(s.baseTurnout ?? {}) },
    groupTurnout: { ...(s.groupTurnout ?? {}) },
    tickets: Object.fromEntries(Object.entries(s.tickets).map(([id, tk]) => [id, { ...tk, pres: { ...tk.pres }, vp: { ...tk.vp } }])),
  };
}

function stepsOf(d: Draft): Step[] {
  return ["welcome", "chamber", "decade", "system", ...(d.chamber === "senate" ? [] : ["size" as const]), "places", "base", "parties", "issues", ...(d.chamber === "president" ? ["tickets" as const] : []), "review"];
}

/** the map the draft is on: the scenario's own, unless the window switched between the 50 states and Expanded */
const mapOf = (d: Draft, s: Settings) => (d.expanded === s.expanded ? regionOf(s) : d.expanded);
const usesList = (s: System) => s === "pr" || s === "mmp" || s === "parallel";

function finish(d: Draft, _s: Settings) {
  const decadeId = d.decade === "2020" ? undefined : d.decade;
  const parties = d.parties;
  const ids = new Set(parties.map((p) => p.id));
  const systems = SYSTEMS[d.chamber];
  const tweaks: Record<string, number> = {};
  for (const [id, v] of Object.entries(d.tweaks)) {
    if (!ids.has(id) || d.removed.includes(id)) continue;
    const n = Math.max(-50, Math.min(50, v));
    if (n) tweaks[id] = n;
  }
  const tickets = Object.fromEntries(Object.entries(d.tickets).filter(([id]) => ids.has(id) && !d.removed.includes(id)));
  update({
    chamber: d.chamber,
    system: systems.includes(d.system) ? d.system : systems[0],
    ballot: d.ballot,
    stvSeats: d.stvSeats,
    houseSize: nearestPreset(d.houseSize, mapOf(d, _s), d.decade, d.template),
    prFormula: d.prFormula,
    threshold: d.threshold,
    majorEffect: d.majorEffect,
    expanded: d.expanded,
    splitMeNe: d.splitMeNe,
    decade: decadeId,
    year: d.year ?? undefined,
    parties,
    removed: d.removed.filter((id) => ids.has(id)),
    majors: d.majors.filter((id) => ids.has(id)),
    heirs: d.heirs,
    template: d.year ? undefined : d.template,
    // another slate brings its leaders, and at home its government template
    ...(d.template !== _s.template || d.year ? { leaders: d.template && !d.year ? templateLeaders(d.template) : undefined } : {}),
    ...(d.template && d.template !== _s.template && atHome(_s, TEMPLATES.find((x) => x.id === d.template)!) ? { gov: homeRules(TEMPLATES.find((x) => x.id === d.template)!).gov } : {}),
    tweaks,
    tickets,
    advanced: d.advanced || undefined,
    issueWeight: d.advanced && Object.keys(d.issueWeight).length ? d.issueWeight : undefined,
    baseTurnout: d.advanced && Object.keys(d.baseTurnout).length ? d.baseTurnout : undefined,
    groupTurnout: d.advanced && Object.keys(d.groupTurnout).length ? d.groupTurnout : undefined,
  });
}

function Wizard({ onClose }: { onClose: () => void }) {
  const kind = wizKind(useTheme().id);
  const origin = useRef(getState().settings);
  const [d, setD] = useState<Draft>(() => fromSettings(origin.current));
  const [step, setStep] = useState<Step>("welcome");
  const [issPid, setIssPid] = useState("");
  const nextBtn = useRef<HTMLButtonElement>(null);
  const steps = stepsOf(d);
  const at = Math.max(0, steps.indexOf(step));
  // which way the last step change went, so a theme can animate the new page in from that side
  const nav = useRef({ at, dir: "none" });
  if (nav.current.at !== at) nav.current = { at, dir: at > nav.current.at ? "next" : "back" };
  const dir = nav.current.dir;
  const last = at === steps.length - 1;
  const s0 = origin.current;

  useEffect(() => {
    nextBtn.current?.focus();
  }, [step]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      // the text-mode setup screen: F3 goes back, as its status line says
      if (e.key === "F3" && kindRef.current === "dos") {
        e.preventDefault();
        goRef.current(-1);
        return;
      }
      if (e.key !== "Escape") return;
      e.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const go = (delta: number) => {
    const i = steps.indexOf(step);
    setStep(steps[Math.min(steps.length - 1, Math.max(0, (i < 0 ? 0 : i) + delta))]);
  };
  const goRef = useRef(go);
  goRef.current = go;
  const kindRef = useRef(kind);
  kindRef.current = kind;

  const setDecade = (id: DecadeId) => {
    setD((cur) => {
      const houseSize = carryPreset(cur.houseSize, cur.expanded, cur.expanded, cur.decade, id);
      const next: Draft = {
        ...cur,
        decade: id,
        year: null,
        tickets: ownTickets(cur.tickets),
        houseSize,
      };
      if (!s0.template) {
        next.parties = withCustoms(eraParties(id), s0);
        next.removed = [];
        next.tweaks = {};
      }
      return next;
    });
  };

  const setYear = (year: number | null) => {
    setD((cur) => {
      if (year == null) {
        const next: Draft = { ...cur, year: null };
        if (!s0.template) {
          next.parties = withCustoms(eraParties(cur.decade), s0);
          next.removed = [];
          next.tweaks = {};
          next.tickets = Object.fromEntries(Object.entries(ownTickets(s0.tickets)).map(([id, tk]) => [id, { ...tk, pres: { ...tk.pres }, vp: { ...tk.vp } }]));
        }
        return next;
      }
      if (isGeneralElection(year)) {
        const patch = templateSettings(year)!;
        return {
          ...cur,
          year,
          decade: (patch.decade ?? "2020") as DecadeId,
          chamber: "house",
          system: "fptp",
          houseSize: 435,
          parties: withCustoms(patch.parties ?? [], s0),
          removed: [],
          tweaks: {},
          tickets: {},
          template: undefined,
        };
      }
      const tpl = PRES_TEMPLATES.find((x) => x.year === year);
      if (!tpl) return cur;
      return {
        ...cur,
        year,
        decade: tpl.decade,
        houseSize: 435,
        parties: withCustoms(eraParties(tpl.decade, year), s0),
        removed: [],
        tweaks: {},
        tickets: Object.fromEntries(Object.entries(tpl.tickets ?? {}).map(([id, tk]) => [id, { ...tk, pres: { ...tk.pres }, vp: { ...tk.vp } }])),
        template: undefined,
      };
    });
  };

  const buried = new Set(
    !d.year && d.decade === decadeOf(s0.decade).id && s0.template
      ? s0.parties.filter((p) => !p.custom && s0.removed.includes(p.id)).map((p) => p.id)
      : [],
  );
  const shown = d.parties.filter((p) => !buried.has(p.id));
  const on = (id: string) => !d.removed.includes(id);

  const head: Record<Step, [string, string]> = {
    welcome: [t("wiz.welcomeHead"), ""],
    chamber: [t("wiz.chamberHead"), t("wiz.chamberSub")],
    decade: [t("wiz.decadeHead"), t("wiz.decadeSub")],
    system: [t("wiz.systemHead"), t("wiz.systemSub")],
    size: [t("wiz.sizeHead"), t("wiz.sizeSub")],
    places: [t("wiz.placesHead"), t("wiz.placesSub")],
    base: [t("wiz.baseHead"), t("wiz.baseSub")],
    parties: [t("wiz.partiesHead"), t("wiz.partiesSub")],
    issues: [t("iss.q"), t("iss.note")],
    tickets: [t("tk.q"), t(d.advanced ? "tk.noteAdv" : "tk.note", { p: HOME_PRES, v: HOME_VP })],
    review: [t("wiz.reviewHead"), t("wiz.reviewBody")],
  };

  let body = null;
  if (step === "welcome")
    body = (
      <>
        <h2>{t("wiz.welcomeHead")}</h2>
        <p>{t("wiz.welcomeBody")}</p>
      </>
    );
  else if (step === "chamber")
    body = (
      <div className="wiz-choices" role="radiogroup" aria-label={t("wiz.chamberHead")}>
        {(["house", "senate", "president"] as const).map((c) => (
          <Noted as="label" key={c} className="wiz-choice" tip={c === "senate" ? t("chamber.senateDesc", { n: senateSize({ decade: d.decade === "2020" ? undefined : d.decade, expanded: d.expanded }) }) : undefined}>
            <input type="radio" name="wiz-chamber" checked={d.chamber === c} onChange={() => setD((cur) => ({ ...cur, chamber: c, system: SYSTEMS[c].includes(cur.system) ? cur.system : SYSTEMS[c][0] }))} />
            <span>
              {t(`chamber.${c}`)}
            </span>
          </Noted>
        ))}
      </div>
    );
  else if (step === "decade")
    body = (
      <>
        <div className="wiz-choices" role="radiogroup" aria-label={t("wiz.decadeHead")}>
          {DECADE_IDS.map((id) => (
            <label key={id} className="wiz-choice">
              <input type="radio" name="wiz-decade" checked={d.decade === id} onChange={() => setDecade(id)} />
              <span>{t("dec.label", { y: id })}</span>
            </label>
          ))}
        </div>
        <label className="wiz-field">
          <span>{t("pe.label")}</span>
          <select value={d.year ?? ""} onChange={(e) => setYear(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t("pe.none")}</option>
            {PRES_TEMPLATES.map((x) => (
              <option key={x.year} value={x.year}>
                {t("pe.option", { year: String(x.year), names: Object.values(x.tickets).slice(0, 3).map((k) => k.pres.name.split(" ").filter((w) => !/^(Jr\.|[A-Z]\.)$/.test(w)).pop()).join(", ") })}
              </option>
            ))}
            {GENERAL_ELECTIONS.map((year) => (
              <option key={year} value={year}>{t("eg.usg", { year: String(year) })}</option>
            ))}
          </select>
        </label>
      </>
    );
  else if (step === "system")
    body = (
      <>
        <div className="wiz-choices" role="radiogroup" aria-label={t("wiz.systemHead")}>
          {SYSTEMS[d.chamber].map((x) => (
            <Noted as="label" key={x} className="wiz-choice" tip={t(`sys.${d.chamber}.${x}.d` as Key)}>
              <input type="radio" name="wiz-system" checked={d.system === x} onChange={() => setD((cur) => ({ ...cur, system: x }))} />
              <span>
                {t(`sys.${d.chamber}.${x}` as Key)}
              </span>
            </Noted>
          ))}
        </div>
        {d.chamber === "president" && d.system === "wta" && (
          <label className="wiz-choice">
            <input type="checkbox" checked={d.splitMeNe} onChange={() => setD((cur) => ({ ...cur, splitMeNe: !cur.splitMeNe }))} />
            <span>{t("sys.mene")}</span>
          </label>
        )}
        {oneWinner(d) && (
          <label className="wiz-field">
            <span>{t("rb.q")}</span>
            <select value={d.ballot ?? ""} onChange={(e) => setD((cur) => ({ ...cur, ballot: (e.target.value || undefined) as BallotRule | undefined }))}>
              <option value="">{t("rb.one")}</option>
              {BALLOT_RULES.map((x) => (
                <option key={x} value={x}>{t(`rb.${x}` as Key)}</option>
              ))}
            </select>
          </label>
        )}
        {d.system === "stv" && d.chamber === "house" && (
          <label className="wiz-field">
            <span>{t("rb.seats")}</span>
            <input type="range" min={3} max={9} step={1} value={d.stvSeats ?? STV_SEATS} onChange={(e) => setD((cur) => ({ ...cur, stvSeats: Number(e.target.value) }))} />
            <b>{fmt(d.stvSeats ?? STV_SEATS)}</b>
          </label>
        )}
        {usesList(d.system) && (
          <div className="wiz-sub">
            <div className="wiz-field">
              <span>{t("sys.formula")}</span>
              <span className="wiz-seg" role="radiogroup" aria-label={t("sys.formulaAria")}>
                {(["dhondt", "sainte-lague", "hare"] as const).map((f) => (
                  <button key={f} type="button" role="radio" aria-checked={d.prFormula === f} onClick={() => setD((cur) => ({ ...cur, prFormula: f }))}>
                    {t(f === "dhondt" ? "sys.dhondt" : f === "sainte-lague" ? "sys.sl" : "sys.hare")}
                  </button>
                ))}
              </span>
            </div>
            <label className="wiz-field">
              <span>{t("sys.threshold")}</span>
              <input type="range" min={0} max={10} step={0.5} value={d.threshold} onChange={(e) => setD((cur) => ({ ...cur, threshold: Number(e.target.value) }))} />
              <b>{d.threshold ? pct(d.threshold, d.threshold % 1 ? 1 : 0) : t("sys.none")}</b>
            </label>
          </div>
        )}
      </>
    );
  else if (step === "size")
    body = (
      <div className="wiz-choices" role="radiogroup" aria-label={t("wiz.sizeHead")}>
        {sizePresets(mapOf(d, s0), d.decade, null, d.template).map((p) => (
          <Noted as="label" key={p.desc} className="wiz-choice" tip={t(p.desc as Key)}>
            <input type="radio" name="wiz-size" checked={d.houseSize === p.n} onChange={() => setD((cur) => ({ ...cur, houseSize: p.n }))} />
            <span>
              {fmt(p.n)}
            </span>
          </Noted>
        ))}
      </div>
    );
  else if (step === "places")
    body = (
      <div className="wiz-choices" role="radiogroup" aria-label={t("wiz.placesHead")}>
        <label className="wiz-choice">
          <input type="radio" name="wiz-places" checked={!d.expanded} onChange={() => {
            setD((cur) => ({ ...cur, expanded: false, houseSize: carryPreset(cur.houseSize, cur.expanded, false, cur.decade, cur.decade) }));
          }} />
          <span>{t("wiz.places50")}</span>
        </label>
        <Noted as="label" className="wiz-choice" tip={t("places.expanded.d")}>
          <input type="radio" name="wiz-places" checked={d.expanded} onChange={() => {
            setD((cur) => ({ ...cur, expanded: true, houseSize: carryPreset(cur.houseSize, cur.expanded, true, cur.decade, cur.decade) }));
          }} />
          <span>
            {t("wiz.placesExp")}
          </span>
        </Noted>
      </div>
    );
  else if (step === "base")
    body = (
      <>
        <p className="wiz-note">{t(startsFrom({ year: d.year ?? undefined, template: d.template, decade: d.decade }) === "ideology" ? "base.ideology.d" : "base.real")}</p>
        <label className="wiz-field">
          <span>{t("base.squeeze")}</span>
          <input type="range" min={0} max={2} step={0.05} value={d.majorEffect} onChange={(e) => setD((cur) => ({ ...cur, majorEffect: Number(e.target.value) }))} />
          <b>{pct(d.majorEffect * 100, 0)}</b>
        </label>
      </>
    );
  else if (step === "parties")
    body = (
      <>
        <label className="wiz-field">
          <span>{t("tpl.label")}</span>
          <select value={d.template ?? "us"} onChange={(e) => {
            const id = e.target.value;
            setD((cur) => {
              const next = slateSettings(id, { ...s0, ...cur, decade: cur.decade === "2020" ? undefined : cur.decade, year: cur.year ?? undefined } as Settings);
              if (!next) return cur;
              const { leaders: _l, gov: _g, year: _y, ...rest } = next;
              return { ...cur, ...rest, year: id === "us" ? cur.year : null } as Draft;
            });
          }}>
            {TEMPLATES.map((x) => (
              <option key={x.id} value={x.id}>{t(`tpl.${x.id}` as Key)}</option>
            ))}
          </select>
        </label>
        <ul className="wiz-parties">
          {shown.map((raw) => {
            const p = localParty(raw);
            const live = on(p.id);
            const swing = d.tweaks[p.id] ?? 0;
            const major = d.majors.includes(p.id);
            return (
              <li key={p.id} className={live ? "wiz-party" : "wiz-party off"}>
                <label>
                  <input type="checkbox" checked={live} onChange={() => setD((cur) => ({ ...cur, removed: live ? [...cur.removed, p.id] : cur.removed.filter((id) => id !== p.id) }))} />
                  <span>{p.name}</span>
                </label>
                <label className="wiz-major">
                  <input type="checkbox" checked={major} onChange={() => setD((cur) => ({ ...cur, majors: major ? cur.majors.filter((id) => id !== p.id) : [...cur.majors, p.id] }))} />
                  <span>{t("win.major")}</span>
                </label>
                {live && (
                  <span className="wiz-swing">
                    <input type="range" min={-50} max={50} step={0.5} value={swing} aria-label={t("parties.swingAria", { name: p.name })} onChange={(e) => setD((cur) => ({ ...cur, tweaks: { ...cur.tweaks, [p.id]: Number(e.target.value) } }))} />
                    <b>{signed(swing, 1)}</b>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <button type="button" className="wiz-btn" onClick={() => setD((cur) => {
          const id = `U${Date.now().toString(36)}`;
          const used = new Set(cur.parties.map((p) => p.color));
          const colors = ["#e0610e", "#5c6b78", "#7a8a00", "#22307a", "#b0157f", "#6b4a2b", "#0a6e4f", "#d14d72"];
          const p: PartyDef = { id, name: t("parties.newName"), short: t("parties.newShort"), color: colors.find((c) => !used.has(c)) ?? colors[0], pos: [0, 0, 0], imp: [2, 2, 2], custom: true };
          return { ...cur, parties: [...cur.parties, p] };
        })}>{t("parties.add")}</button>
      </>
    );
  else if (step === "issues") {
    const liveParties = shown.filter((p) => on(p.id));
    const party = liveParties.find((p) => p.id === issPid) ?? liveParties[0];
    const era = eraIssues(slateKey(d.decade, d.year ?? undefined));
    const setMul = (key: "baseTurnout" | "groupTurnout", id: string, v: number) => setD((cur) => {
      const next = { ...cur[key] };
      const n = Math.max(0, Math.min(2, Math.round(v * 10) / 10));
      if (n === 1) delete next[id];
      else next[id] = n;
      return { ...cur, [key]: next };
    });
    body = (
      <>
        <div className="wiz-choices" role="radiogroup" aria-label={t("iss.q")}>
          <Noted as="label" className="wiz-choice" tip={t("iss.simpleD")}>
            <input type="radio" name="wiz-model" checked={!d.advanced} onChange={() => setD((cur) => ({ ...cur, advanced: false }))} />
            <span>{t("iss.simple")}</span>
          </Noted>
          <Noted as="label" className="wiz-choice" tip={t("iss.advancedD")}>
            <input type="radio" name="wiz-model" checked={d.advanced} onChange={() => setD((cur) => ({ ...cur, advanced: true }))} />
            <span>{t("iss.advanced")}</span>
          </Noted>
        </div>
        {d.advanced && (
          <>
            <h3 className="wiz-subhead">{t("iss.weightQ")}</h3>
            <ul className="wiz-parties">
              {ISSUES.map((iss) => {
                const w = issueWeight(d, iss);
                return (
                  <li key={iss} className="wiz-party">
                    <span>{t(`iss.${iss}` as Key)}</span>
                    <span className="wiz-swing">
                      <input type="range" min={0} max={3} step={0.1} value={w} aria-label={t(`iss.${iss}` as Key)} onChange={(e) => setD((cur) => ({ ...cur, issueWeight: { ...cur.issueWeight, [iss]: Math.round(Number(e.target.value) * 10) / 10 } }))} />
                      <b>×{w.toFixed(1)}</b>
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="wiz-note">{t("iss.era", { p: pct((era.salience.economy ?? 1) * 100, 0) })}</p>
            <h3 className="wiz-subhead">{t("iss.turnQ")}</h3>
            <ul className="wiz-parties">
              {liveParties.map((p) => {
                const v = d.baseTurnout[p.id] ?? 1;
                return (
                  <li key={p.id} className="wiz-party">
                    <span>{localParty(p).name}</span>
                    <span className="wiz-swing">
                      <input type="range" min={0} max={2} step={0.1} value={v} onChange={(e) => setMul("baseTurnout", p.id, Number(e.target.value))} />
                      <b>×{v.toFixed(1)}</b>
                    </span>
                  </li>
                );
              })}
            </ul>
            {dimensionsOn(s0).map((dim) => (
              <div key={dim}>
                <h3 className="wiz-subhead">{t(`ex.dim.${dim}` as Key)}</h3>
                <ul className="wiz-parties">
                  {CATEGORIES.filter(([, dd]) => dd === dim).map(([cat]) => {
                    const v = d.groupTurnout[cat] ?? 1;
                    return (
                      <li key={cat} className="wiz-party">
                        <span>{t(`ex.cat.${cat}` as Key)}</span>
                        <span className="wiz-swing">
                          <input type="range" min={0} max={2} step={0.1} value={v} onChange={(e) => setMul("groupTurnout", cat, Number(e.target.value))} />
                          <b>×{v.toFixed(1)}</b>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            {party && (
              <>
                <h3 className="wiz-subhead">{t("iss.stanceQ")}</h3>
                <label className="wiz-field">
                  <span>{t("iss.party")}</span>
                  <select value={party.id} onChange={(e) => setIssPid(e.target.value)}>
                    {liveParties.map((p) => <option key={p.id} value={p.id}>{localParty(p).name}</option>)}
                  </select>
                </label>
                <ul className="wiz-parties">
                  {ISSUES.map((iss, i) => {
                    const v = stancesOf(party)[i];
                    return (
                      <li key={iss} className="wiz-party">
                        <span>{t(`iss.${iss}` as Key)}</span>
                        <span className="wiz-swing">
                          <input type="range" min={-3} max={3} step={0.1} value={v} onChange={(e) => {
                            const n = Math.round(Number(e.target.value) * 10) / 10;
                            const def = defaultStance(party, iss as IssueId);
                            setD((cur) => ({ ...cur, parties: cur.parties.map((x) => {
                              if (x.id !== party.id) return x;
                              const stances = { ...(x.stances ?? {}) };
                              if (n === Math.round(def * 10) / 10) delete stances[iss];
                              else stances[iss] = n;
                              const { stances: _s, ...rest } = x;
                              return Object.keys(stances).length ? { ...rest, stances } : rest;
                            }) }));
                          }} />
                          <b>{signed(v, 1)}</b>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </>
        )}
      </>
    );
  }
  else if (step === "tickets") {
    const homes = ENTITIES.filter((e) => e.kind !== "expanded" || d.expanded).map((e) => ({ id: e.id, name: placeName(e.id, e.name) })).sort((a, b) => compareNames(a.name, b.name));
    const setCand = (pid: string, role: "pres" | "vp", c: Candidate) => setD((cur) => {
      const tk = cur.tickets[pid] ?? emptyTicket();
      // (the home-state lift of a past ticket is already in its votes, until a home state changes)
      const baked = tk.baked && c.home === tk[role].home;
      return { ...cur, tickets: { ...cur.tickets, [pid]: { ...tk, [role]: c, baked: baked || undefined } } };
    });
    body = (
      <ul className="wiz-parties">
        {shown.filter((p) => on(p.id)).map((raw) => {
          const p = localParty(raw);
          const tk = d.tickets[p.id] ?? emptyTicket();
          return (
            <li key={p.id} className="wiz-ticket">
              <b>{p.name}</b>
              {(["pres", "vp"] as const).map((role) => (
                <label key={role} className="wiz-field">
                  <span>{t(role === "pres" ? "tk.pres" : "tk.vp")}</span>
                  <input value={tk[role].name} maxLength={48} onChange={(e) => setCand(p.id, role, renamed(tk[role], e.target.value, d.year ?? undefined))} />
                  <select value={tk[role].home ?? ""} aria-label={t("tk.home")} onChange={(e) => setCand(p.id, role, { ...tk[role], home: e.target.value || null })}>
                    <option value="">{t("tk.noHome")}</option>
                    {homes.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                  </select>
                </label>
              ))}
            </li>
          );
        })}
      </ul>
    );
  }
  else
    body = (
      <>
        <h2>{t("wiz.reviewHead")}</h2>
        <p>{t("wiz.reviewBody")}</p>
        <dl className="wiz-rev">
          <dt>{t("tab.chamber")}</dt>
          <dd>{t(`chamber.${d.chamber}` as Key)}</dd>
          <dt>{t("tab.decade")}</dt>
          <dd>{d.year ? String(d.year) : t("dec.label", { y: d.decade })}</dd>
          <dt>{t("tab.system")}</dt>
          <dd>{t(`sys.${d.chamber}.${SYSTEMS[d.chamber].includes(d.system) ? d.system : SYSTEMS[d.chamber][0]}` as Key)}{d.ballot && oneWinner(d) ? `, ${t(`rb.${d.ballot}` as Key)}` : ""}</dd>
          {d.chamber !== "senate" && (
            <>
              <dt>{t("tab.size")}</dt>
              <dd>{fmt(d.houseSize)}</dd>
            </>
          )}
          <dt>{t("tab.places")}</dt>
          <dd>{d.expanded ? t("wiz.placesExp") : t("wiz.places50")}</dd>
          <dt>{t("tab.baseline")}</dt>
          <dd>{t(startsFrom({ year: d.year ?? undefined, template: d.template, decade: d.decade }) === "ideology" ? "base.ideology" : "base.realName")}</dd>
          <dt>{t("tab.parties")}</dt>
          <dd>
            {shown.map((raw) => {
              const p = localParty(raw);
              const swing = d.tweaks[p.id] ?? 0;
              return on(p.id) ? `${p.short}${swing ? " " + signed(swing, 1) : ""}` : `${p.short} (${t("parties.off")})`;
            }).join(", ")}
          </dd>
          <dt>{t("tab.issues")}</dt>
          <dd>{d.advanced ? t("iss.advanced") : t("iss.simple")}</dd>
        </dl>
        <p className="wiz-note">{t("wiz.more")}</p>
      </>
    );

  const pages = steps.length - 1;
  const vars = { "--wiz-at": at, "--wiz-n": pages, "--wiz-i": at + 1, "--wiz-len": steps.length } as CSSProperties;
  return (
    <div className={`wiz-back wk-${kind}`}>
      <div className={`wiz wk-${kind}`} role="dialog" aria-modal="true" aria-labelledby="wiz-title" data-step={step} style={vars}>
        <div className="wiz-titlebar">
          <button type="button" className="wiz-up" aria-label={t("wiz.back")} disabled={at === 0} onClick={() => go(-1)} />
          <Logo size={16} className="wiz-mark" />
          <span id="wiz-title">{t("wiz.title")}</span>
          <span className="wiz-lights" aria-hidden="true">
            <i />
            <i />
          </span>
          <button type="button" className="wiz-x" aria-label={t("chrome.close")} onClick={onClose} />
        </div>
        <div className="wiz-progress" aria-hidden="true">
          <span />
        </div>
        <div className="wiz-frame">
          <ol className="wiz-steps">
            {steps.map((x, i) => (
              <li key={x} className={i < at ? "done" : i === at ? "now" : undefined} aria-current={i === at ? "step" : undefined}>
                {t(STEP_NAME[x])}
              </li>
            ))}
          </ol>
          <div className="wiz-art" aria-hidden="true">
            <WizArt />
          </div>
          <div className="wiz-page" key={step} data-dir={dir}>
            {step === "welcome" ? (
              <div className="wiz-welcome">
                <div className="wiz-side" aria-hidden="true">
                  <WizArt />
                </div>
                <div className="wiz-welcome-body">{body}</div>
              </div>
            ) : (
              <>
                <header className="wiz-head">
                  <span className="wiz-count">{t("wiz.step", { n: at, m: pages })}</span>
                  <h2>{head[step][0]}</h2>
                  {head[step][1] && <p>{head[step][1]}</p>}
                  <span className="wiz-icon" aria-hidden="true">
                    <WizArt />
                  </span>
                </header>
                <div className="wiz-body">{body}</div>
              </>
            )}
          </div>
        </div>
        <div className="wiz-cmd">
          <button type="button" className="wiz-btn wiz-prev" disabled={at === 0} onClick={() => go(-1)}>
            {t("wiz.back")}
          </button>
          <button
            type="button"
            className={`wiz-btn default wiz-next${last ? " last" : ""}`}
            ref={nextBtn}
            onClick={() => {
              if (last) {
                finish(d, s0);
                onClose();
              } else go(1);
            }}
          >
            {t(last ? "wiz.finish" : "wiz.next")}
          </button>
          <button type="button" className="wiz-btn wiz-cancel" onClick={onClose}>
            {t("wiz.cancel")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function WizardHost() {
  const shown = useWizardOpen();
  if (!shown) return null;
  return <Wizard onClose={closeWizard} />;
}
