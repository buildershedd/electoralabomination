// The primary's settings: which contest, whose candidates, how delegates are handed out, and on to November.
import { primaryField, PRIMARY_FIELDS } from "../data/primaries.ts";
import { templateSettings } from "../data/eras.ts";
import { primaryParty, primarySettings, primaryYear } from "../engine/primary.ts";
import type { Settings } from "../engine/types.ts";
import { shownName, t, type Key } from "../i18n/core.ts";
import { getState, update } from "../state/store.ts";
import { sim } from "./context.ts";

/** the newest real field of a party, which its primary opens with */
const latest = (party: "D" | "R") => PRIMARY_FIELDS.find((f) => f.party === party)!.id;

export function openPrimary(field: string) {
  const patch = primarySettings(field);
  if (patch) update(() => patch);
}
export function leavePrimary() {
  const s = getState().settings;
  if (!s.primary) return;
  const patch = templateSettings(primaryField(s.primary.field)?.year ?? 2024);
  if (patch) update(() => ({ ...patch, primary: undefined }));
}

/** the nominee takes their party's ticket in that year's November election */
export function toNovember(party: string) {
  const s = getState().settings;
  const side = primaryParty(s);
  const nominee = s.tickets[party]?.pres;
  const patch = templateSettings(primaryYear(s));
  if (!patch || !nominee) return;
  const was = patch.tickets?.[side];
  const same = was?.pres.name === nominee.name;
  update(() => ({ ...patch, primary: undefined, tickets: { ...patch.tickets, [side]: same ? was! : { vp: was?.vp ?? { name: "", home: null, div: [0, 0, 0] }, pres: nominee } } }));
}

/** the candidate with the most delegates */
export function leading(s: Settings): { id: string; name: string } | null {
  if (!s.primary) return null;
  const run = sim.run(s, { count: false });
  let best = -1;
  run.totals.forEach((v, j) => (best < 0 || v > run.totals[best] ? (best = j) : 0));
  const p = run.parties[best];
  return p && run.totals[best] > 0 && !p.lump ? { id: p.id, name: shownName(p.name) } : null;
}

export function ContestPick({ s }: { s: Settings }) {
  const side = s.primary ? primaryParty(s) : null;
  return (
    <div className="sub-row">
      <select
        aria-label={t("pri.general")}
        value={side ?? ""}
        onChange={(e) => (e.target.value ? openPrimary(latest(e.target.value as "D" | "R")) : leavePrimary())}
      >
        <option value="">{t("pri.general")}</option>
        <option value="D">{t("pri.d")}</option>
        <option value="R">{t("pri.r")}</option>
      </select>
    </div>
  );
}

export const contestName = (s: Settings) => t(primaryParty(s) === "D" ? "pri.d" : "pri.r");

export function PrimaryRules({ s }: { s: Settings }) {
  const side = primaryParty(s);
  const fields = PRIMARY_FIELDS.filter((f) => f.party === side);
  const lead = leading(s);
  return (
    <div className="sub">
      <div className="sub-row">
        <label className="sub-label" htmlFor="pri-field">{t("pri.field")}</label>
        <select id="pri-field" value={s.primary!.field} onChange={(e) => openPrimary(e.target.value)}>
          {fields.map((f) => (
            <option key={f.id} value={f.id}>{f.year}</option>
          ))}
          <option value={`custom${side}`}>{t("pri.own")}</option>
        </select>
      </div>
      <div className="sub-row">
        <label className="sub-label" htmlFor="pri-rules">{t("pri.rules")}</label>
        <select id="pri-rules" value={s.primary!.rules} onChange={(e) => update((st) => ({ primary: { ...st.primary!, rules: e.target.value as NonNullable<Settings["primary"]>["rules"] } }))}>
          {(["real", "pr", "wta", "district"] as const).map((r) => (
            <option key={r} value={r}>{t(`pri.rule.${r}` as Key)}</option>
          ))}
        </select>
      </div>
      {lead && (
        <div className="ed-actions">
          <button type="button" onClick={() => toNovember(lead.id)}>{t("pri.nov", { name: lead.name })}</button>
        </div>
      )}
    </div>
  );
}
