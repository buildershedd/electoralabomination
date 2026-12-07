// Aero's setup wizard: a Windows 7 install-style window. Nothing is written to the
// election until Finish. Cancel, the close box and Escape leave it as it was.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Baseline, Chamber, PartyDef, PrFormula, Settings, System } from "../engine/types.ts";
import { nearestPreset, sizePresets } from "../engine/defaults.ts";
import { DECADE_IDS, decadeOf, senateSize, type DecadeId } from "../data/decades.ts";
import { eraParties, PRES_TEMPLATES, templateSettings } from "../data/eras.ts";
import { getState, update } from "../state/store.ts";
import { localParty, signed, t, type Key } from "../i18n/core.ts";
import { fmt, pct } from "./util.ts";

const SYSTEMS: Record<Chamber, System[]> = {
  house: ["fptp", "pr", "mmp", "parallel", "wta"],
  senate: ["fptp", "pr", "mmp", "parallel"],
  president: ["wta", "fptp", "pr"],
};

type Step = "welcome" | "chamber" | "decade" | "system" | "size" | "places" | "base" | "parties" | "review";

interface Draft {
  decade: DecadeId;
  year: number | null;
  chamber: Chamber;
  system: System;
  houseSize: number;
  prFormula: PrFormula;
  threshold: number;
  baseline: Baseline;
  majorEffect: number;
  expanded: boolean;
  splitMeNe: boolean;
  parties: PartyDef[];
  removed: string[];
  tweaks: Record<string, number>;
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
    houseSize: s.houseSize,
    prFormula: s.prFormula,
    threshold: s.threshold,
    baseline: s.baseline,
    majorEffect: s.majorEffect,
    expanded: s.expanded,
    splitMeNe: s.splitMeNe,
    parties: s.parties.map((p) => ({ ...p })),
    removed: [...s.removed],
    tweaks: { ...s.tweaks },
  };
}

function stepsOf(d: Draft): Step[] {
  return ["welcome", "chamber", "decade", "system", ...(d.chamber === "senate" ? [] : ["size" as const]), "places", "base", "parties", "review"];
}

const usesList = (s: System) => s === "pr" || s === "mmp" || s === "parallel";

function finish(d: Draft, s: Settings) {
  const decadeId = d.decade === "2020" ? undefined : d.decade;
  const eraChanged = decadeId !== s.decade || (d.year ?? undefined) !== s.year;
  const replaced = !!d.year || (eraChanged && !s.template);
  const tpl = d.year ? templateSettings(d.year) : null;
  const parties = d.parties;
  const ids = new Set(parties.map((p) => p.id));
  const systems = SYSTEMS[d.chamber];
  const tweaks: Record<string, number> = {};
  for (const [id, v] of Object.entries(d.tweaks)) {
    if (!ids.has(id) || d.removed.includes(id)) continue;
    const n = Math.max(-50, Math.min(50, v));
    if (n) tweaks[id] = n;
  }
  const tickets = d.year && tpl?.tickets
    ? Object.fromEntries(Object.entries(tpl.tickets).filter(([id]) => ids.has(id)))
    : Object.fromEntries(Object.entries(s.tickets).filter(([id, tk]) => ids.has(id) && (!eraChanged || !tk.baked)));
  update({
    chamber: d.chamber,
    system: systems.includes(d.system) ? d.system : systems[0],
    houseSize: nearestPreset(d.houseSize, d.expanded, d.decade),
    prFormula: d.prFormula,
    threshold: d.threshold,
    baseline: d.decade !== "2020" && d.baseline === "2026" ? "2024" : d.baseline,
    majorEffect: d.majorEffect,
    expanded: d.expanded,
    splitMeNe: d.splitMeNe,
    decade: decadeId,
    year: d.year ?? undefined,
    parties,
    removed: d.removed.filter((id) => ids.has(id)),
    majors: (replaced ? ["D", "R"] : s.majors).filter((id) => ids.has(id)),
    heirs: replaced ? undefined : s.heirs,
    template: d.year ? undefined : s.template,
    tweaks,
    tickets,
  });
}

function Wizard({ onClose }: { onClose: () => void }) {
  const origin = useRef(getState().settings);
  const [d, setD] = useState<Draft>(() => fromSettings(origin.current));
  const [step, setStep] = useState<Step>("welcome");
  const nextBtn = useRef<HTMLButtonElement>(null);
  const steps = stepsOf(d);
  const at = Math.max(0, steps.indexOf(step));
  const last = at === steps.length - 1;
  const s0 = origin.current;

  useEffect(() => {
    nextBtn.current?.focus();
  }, [step]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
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

  const setDecade = (id: DecadeId) => {
    setD((cur) => {
      const i = Math.max(0, sizePresets(cur.expanded, cur.decade).findIndex((p) => p.n === cur.houseSize));
      const next: Draft = {
        ...cur,
        decade: id,
        year: null,
        houseSize: sizePresets(cur.expanded, id)[i].n,
        baseline: id !== "2020" && cur.baseline === "2026" ? "2024" : cur.baseline,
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
        }
        return next;
      }
      const tpl = PRES_TEMPLATES.find((x) => x.year === year);
      if (!tpl) return cur;
      const i = Math.max(0, sizePresets(cur.expanded, cur.decade).findIndex((p) => p.n === cur.houseSize));
      return {
        ...cur,
        year,
        decade: tpl.decade,
        houseSize: sizePresets(cur.expanded, tpl.decade)[i].n,
        baseline: tpl.decade !== "2020" && cur.baseline === "2026" ? "2024" : cur.baseline,
        parties: withCustoms(eraParties(tpl.decade, year), s0),
        removed: [],
        tweaks: {},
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
          <label key={c} className="wiz-choice">
            <input type="radio" name="wiz-chamber" checked={d.chamber === c} onChange={() => setD((cur) => ({ ...cur, chamber: c, system: SYSTEMS[c].includes(cur.system) ? cur.system : SYSTEMS[c][0] }))} />
            <span>
              {t(`chamber.${c}`)}
              {c === "senate" && <small>{t("chamber.senateDesc", { n: senateSize({ decade: d.decade === "2020" ? undefined : d.decade, expanded: d.expanded }) })}</small>}
            </span>
          </label>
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
          </select>
        </label>
      </>
    );
  else if (step === "system")
    body = (
      <>
        <div className="wiz-choices" role="radiogroup" aria-label={t("wiz.systemHead")}>
          {SYSTEMS[d.chamber].map((x) => (
            <label key={x} className="wiz-choice">
              <input type="radio" name="wiz-system" checked={d.system === x} onChange={() => setD((cur) => ({ ...cur, system: x }))} />
              <span>
                {t(`sys.${d.chamber}.${x}` as Key)}
                <small>{t(`sys.${d.chamber}.${x}.d` as Key)}</small>
              </span>
            </label>
          ))}
        </div>
        {d.chamber === "president" && d.system === "wta" && (
          <label className="wiz-choice">
            <input type="checkbox" checked={d.splitMeNe} onChange={() => setD((cur) => ({ ...cur, splitMeNe: !cur.splitMeNe }))} />
            <span>{t("sys.mene")}</span>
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
        {sizePresets(d.expanded, d.decade).map((p) => (
          <label key={p.desc} className="wiz-choice">
            <input type="radio" name="wiz-size" checked={d.houseSize === p.n} onChange={() => setD((cur) => ({ ...cur, houseSize: p.n }))} />
            <span>
              {fmt(p.n)}
              <small>{t(p.desc as Key)}</small>
            </span>
          </label>
        ))}
      </div>
    );
  else if (step === "places")
    body = (
      <div className="wiz-choices" role="radiogroup" aria-label={t("wiz.placesHead")}>
        <label className="wiz-choice">
          <input type="radio" name="wiz-places" checked={!d.expanded} onChange={() => {
            const i = Math.max(0, sizePresets(d.expanded, d.decade).findIndex((p) => p.n === d.houseSize));
            setD((cur) => ({ ...cur, expanded: false, houseSize: sizePresets(false, cur.decade)[i].n }));
          }} />
          <span>{t("wiz.places50")}</span>
        </label>
        <label className="wiz-choice">
          <input type="radio" name="wiz-places" checked={d.expanded} onChange={() => {
            const i = Math.max(0, sizePresets(d.expanded, d.decade).findIndex((p) => p.n === d.houseSize));
            setD((cur) => ({ ...cur, expanded: true, houseSize: sizePresets(true, cur.decade)[i].n }));
          }} />
          <span>
            {t("wiz.placesExp")}
            <small>{t("places.expanded.d")}</small>
          </span>
        </label>
      </div>
    );
  else if (step === "base")
    body = (
      <>
        <div className="wiz-choices" role="radiogroup" aria-label={t("wiz.baseHead")}>
          {(["2024", "2026", "ideology"] as const).filter((b) => b !== "2026" || d.decade === "2020").map((b) => (
            <label key={b} className="wiz-choice">
              <input type="radio" name="wiz-base" checked={d.baseline === b} onChange={() => setD((cur) => ({ ...cur, baseline: b }))} />
              <span>
                {t(`base.${b}` as Key)}
                <small>{t(`base.${b}.d` as Key)}</small>
              </span>
            </label>
          ))}
        </div>
        <label className="wiz-field">
          <span>{t("base.squeeze")}</span>
          <input type="range" min={0} max={2} step={0.05} value={d.majorEffect} onChange={(e) => setD((cur) => ({ ...cur, majorEffect: Number(e.target.value) }))} />
          <b>{pct(d.majorEffect * 100, 0)}</b>
        </label>
      </>
    );
  else if (step === "parties")
    body = (
      <ul className="wiz-parties">
        {shown.map((raw) => {
          const p = localParty(raw);
          const live = on(p.id);
          const swing = d.tweaks[p.id] ?? 0;
          return (
            <li key={p.id} className={live ? "wiz-party" : "wiz-party off"}>
              <label>
                <input type="checkbox" checked={live} onChange={() => setD((cur) => ({ ...cur, removed: live ? [...cur.removed, p.id] : cur.removed.filter((id) => id !== p.id) }))} />
                <span>{p.name}</span>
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
    );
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
          <dd>{t(`sys.${d.chamber}.${SYSTEMS[d.chamber].includes(d.system) ? d.system : SYSTEMS[d.chamber][0]}` as Key)}</dd>
          {d.chamber !== "senate" && (
            <>
              <dt>{t("tab.size")}</dt>
              <dd>{fmt(d.houseSize)}</dd>
            </>
          )}
          <dt>{t("tab.places")}</dt>
          <dd>{d.expanded ? t("wiz.placesExp") : t("wiz.places50")}</dd>
          <dt>{t("tab.baseline")}</dt>
          <dd>{t(`base.${d.baseline}` as Key)}</dd>
          <dt>{t("tab.parties")}</dt>
          <dd>
            {shown.map((raw) => {
              const p = localParty(raw);
              const swing = d.tweaks[p.id] ?? 0;
              return on(p.id) ? `${p.short}${swing ? " " + signed(swing, 1) : ""}` : `${p.short} (${t("parties.off")})`;
            }).join(", ")}
          </dd>
        </dl>
        <p className="wiz-note">{t("wiz.more")}</p>
      </>
    );

  return (
    <div className="wiz-back">
      <div className="wiz" role="dialog" aria-modal="true" aria-labelledby="wiz-title">
        <div className="wiz-titlebar">
          <span className="wiz-mark" aria-hidden="true" />
          <span id="wiz-title">{t("wiz.title")}</span>
          <span className="wiz-step">{t("wiz.step", { n: at + 1, m: steps.length })}</span>
          <button type="button" className="wiz-x" aria-label={t("wiz.cancel")} onClick={onClose} />
        </div>
        {step === "welcome" || step === "review" ? (
          <div className="wiz-welcome">
            <div className="wiz-side" aria-hidden="true" />
            <div className="wiz-welcome-body">{body}</div>
          </div>
        ) : (
          <>
            <header className="wiz-head">
              <h2>{head[step][0]}</h2>
              {head[step][1] && <p>{head[step][1]}</p>}
            </header>
            <div className="wiz-body">{body}</div>
          </>
        )}
        <div className="wiz-cmd">
          <button type="button" className="wiz-btn wiz-back" disabled={at === 0} onClick={() => go(-1)}>{t("wiz.back")}</button>
          <button
            type="button"
            className="wiz-btn default wiz-next"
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
          <button type="button" className="wiz-btn wiz-cancel" onClick={onClose}>{t("wiz.cancel")}</button>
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
