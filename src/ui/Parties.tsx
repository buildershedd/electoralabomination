import { useContext, useState } from "react";
import { useTheme } from "../state/prefs.ts";
import { PopWindow, WinSection } from "./PopWindow.tsx";
import { RIB_ICON } from "./Ribbon.tsx";
import type { PartyDef, Vec3 } from "../engine/types.ts";
import { update, useApp } from "../state/store.ts";
import { RunCtx } from "./context.ts";
import { PasteImage } from "./PasteImage.tsx";
import { Contest } from "./Ballot.tsx";
import { fmt, nationalBallots, num, pct } from "./util.ts";
import { lang, localParty, placeName, plainParty, t, type Key } from "../i18n/core.ts";
import { ENTITIES } from "../data/base.ts";
import { emptyTicket } from "../engine/tickets.ts";
import { NATIVE, TEMPLATES } from "../data/templates.ts";
import { eraParties } from "../data/eras.ts";
import { decadeOf } from "../data/decades.ts";
import { commonsUrl, defaultLogo, LOGO_SOURCES } from "../data/logos.ts";
import { DEFAULT_SETTINGS } from "../engine/defaults.ts";
import { Symbol, useSymbol } from "./Symbol.tsx";
import { picKey, setPicture, symbolMask } from "../state/pictures.ts";

const CUSTOM_COLORS = ["#e0610e", "#5c6b78", "#7a8a00", "#22307a", "#b0157f", "#6b4a2b", "#0a6e4f", "#d14d72"];
const AXES = [
  { k: 0, name: "axis.economy", lo: "axis.left", hi: "axis.right" },
  { k: 1, name: "axis.foreign", lo: "axis.global", hi: "axis.national" },
  { k: 2, name: "axis.culture", lo: "axis.progressive", hi: "axis.traditional" },
] as const;

function Editor({ p, onDone }: { p: PartyDef; onDone: () => void }) {
  const shown = plainParty(p);
  const sym = useSymbol(p.id);
  const advanced = useApp((st) => !!st.settings.advanced);
  const [symErr, setSymErr] = useState(false);
  const patch = (q: Partial<PartyDef>) => update((s) => ({ parties: s.parties.map((x) => (x.id === p.id ? { ...x, ...q } : x)) }), `party:${p.id}:${Object.keys(q).join(",")}`);
  const takeSym = async (f: File) => {
    try {
      setPicture(picKey(p.id, "sym"), await symbolMask(f));
      setSymErr(false);
    } catch {
      setSymErr(true);
    }
  };
  const setAxis = (k: number, v: number) => {
    const pos = [...p.pos] as Vec3;
    pos[k] = v;
    patch({ pos });
  };
  const del = () => {
    update((s) => {
      const tweaks = { ...s.tweaks };
      delete tweaks[p.id];
      const tickets = { ...s.tickets };
      delete tickets[p.id];
      const ballotOff = { ...(s.ballotOff ?? {}) };
      delete ballotOff[p.id];
      const dropParty = (rows: Record<string, Record<string, number>> | undefined) => {
        if (!rows) return rows;
        const next: Record<string, Record<string, number>> = {};
        for (const [idx, row] of Object.entries(rows)) {
          const kept = { ...row };
          delete kept[p.id];
          if (Object.keys(kept).length) next[idx] = kept;
        }
        return Object.keys(next).length ? next : undefined;
      };
      const precinctDiv = Object.fromEntries(Object.entries(s.precinctDiv ?? {}).map(([place, rows]) => [place, dropParty(rows)]).filter(([, rows]) => rows));
      return {
        parties: s.parties.filter((x) => x.id !== p.id),
        removed: s.removed.filter((x) => x !== p.id),
        majors: s.majors.filter((x) => x !== p.id),
        tweaks,
        tickets,
        ballotOff: Object.keys(ballotOff).length ? ballotOff : undefined,
        precinctDiv: Object.keys(precinctDiv).length ? (precinctDiv as NonNullable<typeof s.precinctDiv>) : undefined,
      };
    });
    onDone();
  };
  const expanded = useApp((st) => st.settings.expanded);
  const ballotOff = useApp((st) => st.settings.ballotOff?.[p.id] ?? []);
  const places = ENTITIES.filter((e) => e.kind === "state" || e.kind === "district" || (expanded && e.kind === "expanded"));
  const setOnly = (id: string) =>
    update((s) => {
      const ballotOff = { ...(s.ballotOff ?? {}) };
      if (id) delete ballotOff[p.id];
      return {
        parties: s.parties.map((x) => {
          if (x.id !== p.id) return x;
          const next = { ...x };
          if (id) next.onlyIn = id;
          else delete next.onlyIn;
          return next;
        }),
        ballotOff: Object.keys(ballotOff).length ? ballotOff : undefined,
      };
    }, `only:${p.id}`);
  const togglePlace = (id: string) =>
    update((s) => {
      const cur = s.ballotOff?.[p.id] ?? [];
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      const ballot = { ...(s.ballotOff ?? {}) };
      if (next.length) ballot[p.id] = next;
      else delete ballot[p.id];
      return { ballotOff: Object.keys(ballot).length ? ballot : undefined };
    }, `ballot:${p.id}`);
  return (
    <div className="editor">
      <div className="ed-row">
        <label htmlFor={`n-${p.id}`}>{t("ed.name")}</label>
        <input id={`n-${p.id}`} value={shown.name} maxLength={40} onChange={(e) => patch({ name: e.target.value, plural: undefined })} />
      </div>
      <div className="ed-row">
        <label htmlFor={`s-${p.id}`}>{t("ed.short")}</label>
        <input id={`s-${p.id}`} value={shown.short} maxLength={8} onChange={(e) => patch({ short: e.target.value })} />
      </div>
      <div className="ed-row">
        <span className="ed-label">{t("ed.colour")}</span>
        <div className="swatches">
          {[p.color, ...CUSTOM_COLORS.filter((c) => c !== p.color)].slice(0, 9).map((c) => (
            <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={t("ed.colourN", { c })} aria-pressed={p.color === c} onClick={() => patch({ color: c, colorDark: undefined })} />
          ))}
          <input type="color" aria-label={t("ed.custom")} value={p.color.startsWith("#") ? p.color : "#888888"} onChange={(e) => patch({ color: e.target.value, colorDark: undefined })} />
        </div>
      </div>
      <div className="ed-row">
        <span className="ed-label">{t("ed.symbol")}</span>
        <div className="sym-row">
          <span className="sym-preview">
            <Symbol party={p} className="" />
          </span>
          <label className="chip file-chip">
            {t("ed.symbolUpload")}
            <input
              type="file"
              accept="image/*"
              onChange={(ev) => {
                const f = ev.target.files?.[0];
                ev.target.value = "";
                if (f) void takeSym(f);
              }}
            />
          </label>
          <PasteImage onFile={(f) => void takeSym(f)} label={t("ed.symbol")} />
          {sym && (
            <button type="button" className="chip" onClick={() => setPicture(picKey(p.id, "sym"), null)}>
              {t("ed.symbolRemove")}
            </button>
          )}
        </div>
      </div>
      <p className="sub-note">{symErr ? t("tk.badPic") : t("ed.symbolNote")}</p>
      {advanced && <p className="sub-note">{t("ed.advNote")}</p>}
      {!advanced && AXES.map((a) => (
        <div className="ed-row" key={a.k}>
          <label htmlFor={`a${a.k}-${p.id}`}>{t(a.name)}</label>
          <div className="axis">
            <input id={`a${a.k}-${p.id}`} type="range" min={-3} max={3} step={0.25} value={p.pos[a.k]} aria-valuetext={t("axis.valuetext", { v: num(p.pos[a.k], 2), lo: t(a.lo), hi: t(a.hi) })} onChange={(e) => setAxis(a.k, Number(e.target.value))} />
            <span className="axis-ends" aria-hidden="true">
              <span>{t(a.lo)}</span>
              <span>{t(a.hi)}</span>
            </span>
          </div>
        </div>
      ))}
      {!advanced && <p className="sub-note">{t("ed.note")}</p>}
      {p.independent && <p className="sub-note">{t("ed.indNote")}</p>}
      <div className="ed-row">
        <label htmlFor={`only-${p.id}`}>{t("ed.onlyIn")}</label>
        <select id={`only-${p.id}`} value={p.onlyIn ?? ""} onChange={(e) => setOnly(e.target.value)}>
          <option value="">{t("ed.every")}</option>
          {places.map((e) => (
            <option key={e.id} value={e.id}>
              {t("ed.only", { name: placeName(e.id, e.name) })}
            </option>
          ))}
        </select>
      </div>
      {!p.onlyIn && (
        <>
          <p className="ed-label">{t("ed.ballot")}</p>
          <div className="ballot-grid">
            {places.map((e) => (
              <label key={e.id}>
                <input type="checkbox" checked={!ballotOff.includes(e.id)} onChange={() => togglePlace(e.id)} />
                {placeName(e.id, e.name)}
              </label>
            ))}
          </div>
        </>
      )}
      <div className="ed-actions">
        {p.custom && <button type="button" className="danger" onClick={del}>{t("ed.delete")}</button>}
        <button type="button" onClick={onDone}>{t("ed.done")}</button>
      </div>
    </div>
  );
}

export default function Parties() {
  const s = useApp((st) => st.settings);
  const { run } = useContext(RunCtx);
  const ballots = nationalBallots(run);
  const [editing, setEditing] = useState<string | null>(null);
  // Aero keeps the ribbon to one line per party: the swing slider lives in the party's window
  const aero = useTheme().id === "aero";
  const swingCtl = (p: PartyDef, swing: number) => (
    <>
      <button type="button" className="step" aria-label={t("parties.down", { name: p.name })} onClick={() => setSwing(p.id, swing - 0.5)}>−</button>
      <input type="range" min={-50} max={50} step={0.5} value={swing} aria-label={t("parties.swingAria", { name: p.name })} onChange={(e) => setSwing(p.id, Number(e.target.value))} />
      <button type="button" className="step" aria-label={t("parties.up", { name: p.name })} onClick={() => setSwing(p.id, swing + 0.5)}>+</button>
      <output className="swing">{swing > 0 ? "+" : swing < 0 ? "−" : "±"}{num(Math.abs(swing))}</output>
    </>
  );
  const removed = new Set(s.removed);
  const majors = new Set(s.majors);

  const toggleBallot = (id: string) => update((st) => ({ removed: st.removed.includes(id) ? st.removed.filter((x) => x !== id) : [...st.removed, id] }));
  const toggleMajor = (id: string) => update((st) => ({ majors: st.majors.includes(id) ? st.majors.filter((x) => x !== id) : [...st.majors, id] }));
  const setSwing = (id: string, v: number) => update((st) => ({ tweaks: { ...st.tweaks, [id]: Math.max(-50, Math.min(50, Math.round(v * 10) / 10)) } }), `swing:${id}`);
  /** swap in another country's slate; the American parties stay in the list, off the ballot, so the
   *  template's two big parties can take over their places in each state (Undo brings back the old slate) */
  /** in the slate's own language, its parties go by their own names */
  const localName = (p: PartyDef, id: string): PartyDef => {
    const nat = NATIVE[id];
    const n = nat && nat.lang === lang().id ? nat.names[p.id] : undefined;
    if (!n) return p;
    const { plural: _plural, ...rest } = p;
    return { ...rest, name: n[0], short: n[1] };
  };
  const applyTemplate = (id: string) => {
    const tpl = TEMPLATES.find((x) => x.id === id);
    if (!tpl) return;
    const us = DEFAULT_SETTINGS.parties.map((p) => ({ ...p, pos: [...p.pos] as Vec3, imp: [...p.imp] as Vec3 }));
    // back to American parties: the ones of the scenario's own era
    if (id === "us") update((st) => ({ parties: eraParties(decadeOf(st.decade).id, st.year), removed: [], majors: ["D", "R"], heirs: undefined, template: undefined, tweaks: {}, baseline: "2024" }));
    else
      update(() => ({
        parties: [...us, ...tpl.parties.map((p) => localName({ ...p, pos: [...p.pos] as Vec3, imp: [...p.imp] as Vec3 }, id))],
        removed: us.map((p) => p.id),
        majors: ["D", "R"],
        heirs: { ...tpl.heirs },
        template: id,
        tweaks: {},
        // each state's own American party strengths only fit American parties: a foreign slate runs on
        // ideology, with each state placed between its two big parties by its 2024 vote
        baseline: "ideology",
      }));
    setEditing(null);
  };
  const add = () => {
    const used = new Set(s.parties.map((p) => p.color));
    const id = `U${Date.now().toString(36)}`;
    const color = CUSTOM_COLORS.find((c) => !used.has(c)) ?? CUSTOM_COLORS[0];
    const p: PartyDef = { id, name: t("parties.newName"), short: t("parties.newShort"), color, pos: [0, 0, 0], imp: [2, 2, 2], custom: true };
    update((st) => ({ parties: [...st.parties, p] }));
    setEditing(id);
  };
  const addInd = () => {
    const used = new Set(s.parties.map((p) => p.color));
    const id = `I${Date.now().toString(36)}`;
    const color = CUSTOM_COLORS.find((c) => !used.has(c)) ?? CUSTOM_COLORS[0];
    const p: PartyDef = { id, name: t("ind.newName"), short: t("ind.newShort"), color, pos: [0, 0, 0], imp: [2, 2, 2], custom: true, independent: true };
    update((st) => ({ parties: [...st.parties, p], tickets: { ...st.tickets, [id]: emptyTicket() } }));
    setEditing(id);
  };

  return (
    <Contest id="parties" title={t("parties.q")} note={t("parties.note")}>
      <div className="tpl-stack">
      <div className="tpl-row">
        <label htmlFor="party-template">{t("tpl.label")}</label>
        <select id="party-template" value={s.template ?? "us"} onChange={(e) => applyTemplate(e.target.value)}>
          {TEMPLATES.map((x) => (
            <option key={x.id} value={x.id}>
              {t(`tpl.${x.id}` as Key)}
            </option>
          ))}
        </select>
      </div>
      <p className="sub-note">{t("tpl.note")}</p>
      <LogoCredits ids={s.parties.filter((x) => !x.emblem && !(s.template && !x.custom && removed.has(x.id))).map((x) => x.id)} />
      </div>
      <ul className="parties">
        {s.parties.map((raw, j) => {
          // with a template on, the American parties it replaced stay hidden
          if (s.template && !raw.custom && removed.has(raw.id)) return null;
          const p = localParty(raw);
          const on = !removed.has(p.id);
          const swing = s.tweaks[p.id] ?? 0;
          const presOnly = !!raw.independent && s.chamber !== "president";
          // Aero: each party is one large ribbon button (logo over name over figures); the window holds the rest
          if (aero)
            return (
              <li key={p.id} className={`party rib-party${on ? "" : " off"}${majors.has(p.id) ? " major" : ""}`}>
                <button type="button" className="rib-party-btn" aria-expanded={editing === p.id} aria-label={t("win.party", { name: p.name })} onClick={() => setEditing(editing === p.id ? null : p.id)}>
                  <span className="rib-party-logo">
                    <Symbol party={p} className="" />
                  </span>
                  <span className="rib-party-name">{p.name}</span>
                  <span className="rib-party-figs">
                    {on ? (
                      <>
                        <span title={ballots ? fmt(ballots[j]) : undefined}>{ballots ? `${fmt(ballots[j])} · ` : ""}{pct(run.votes[j] ?? 0)}</span>
                        <b>{fmt(run.totals[j] ?? 0)}</b>
                        <span>{swing > 0 ? "+" : swing < 0 ? "−" : "±"}{num(Math.abs(swing))}</span>
                      </>
                    ) : (
                      <span>{t("parties.off")}</span>
                    )}
                  </span>
                </button>
                {editing === p.id && (
                  <PopWindow title={t("win.party", { name: p.name })} onClose={() => setEditing(null)}>
                    <div className="win-party-top">
                      <label className="win-check">
                        <input type="checkbox" checked={on} onChange={() => toggleBallot(p.id)} />
                        {t("win.onBallot")}
                      </label>
                      <label className="win-check" title={t("parties.majorTitle")}>
                        <input type="checkbox" checked={majors.has(p.id)} disabled={!!raw.independent} onChange={() => toggleMajor(p.id)} />
                        {raw.independent ? t("ind.tag") : t("win.major")}
                      </label>
                    </div>
                    {on && (
                      <div className="party-ctl win-swing">
                        <span className="win-swing-label" aria-hidden="true">{t("parties.swingAria", { name: p.name })}</span>
                        {swingCtl(p, swing)}
                      </div>
                    )}
                    <Editor p={raw} onDone={() => setEditing(null)} />
                  </PopWindow>
                )}
              </li>
            );
          return (
            <li key={p.id} className={on ? "party" : "party off"}>
              <div className="party-line">
                <label className="opt party-on">
                  <input type="checkbox" checked={on} onChange={() => toggleBallot(p.id)} />
                  <span className="oval" aria-hidden="true" />
                  <Symbol party={p} />
                  <span className="party-name">{p.name}</span>
                </label>
                <span className="party-fig" title={ballots ? fmt(ballots[j]) : undefined}>{on ? (presOnly ? t("ind.presOnly") : ballots ? `${fmt(ballots[j])} · ${pct(run.votes[j] ?? 0)}` : pct(run.votes[j] ?? 0)) : t("parties.off")}</span>
                <span className="party-fig seats">{on ? fmt(run.totals[j] ?? 0) : ""}</span>
              </div>
              {on && (
                <div className="party-ctl">
                  {swingCtl(p, swing)}
                  <button type="button" className="chip" aria-pressed={majors.has(p.id)} disabled={!!raw.independent} onClick={() => toggleMajor(p.id)} title={raw.independent ? t("ed.indNote") : t("parties.majorTitle")}>
                    {raw.independent ? t("ind.tag") : t("parties.major")}
                  </button>
                  <button type="button" className="chip" aria-expanded={editing === p.id} onClick={() => setEditing(editing === p.id ? null : p.id)}>
                    {t("parties.edit")}
                  </button>
                </div>
              )}
              {editing === p.id && (
                <PopWindow title={t("win.party", { name: p.name })} onClose={() => setEditing(null)}>
                  <Editor p={raw} onDone={() => setEditing(null)} />
                </PopWindow>
              )}
            </li>
          );
        })}
      </ul>
      {s.parties.length < 27 && (
        <button type="button" className="add-party" onClick={add}>
          {t("parties.add")}
        </button>
      )}
      {s.parties.length < 27 && (
        <button type="button" className="add-party" onClick={addInd}>
          {t("parties.addInd")}
        </button>
      )}
      <p className="sub-note">{t("parties.seatsTotal", { n: run.totalSeats })}</p>
    </Contest>
  );
}

/** where the default logos on show come from (Wikimedia Commons), with their licences */
function LogoCredits({ ids }: { ids: string[] }) {
  const shown = ids.filter((id) => defaultLogo(id) && LOGO_SOURCES[id]);
  if (!shown.length) return null;
  const list = (
      <ul>
        {shown.map((id) => {
          const c = LOGO_SOURCES[id];
          const named = /\.(svg|png|jpe?g)$/i.test(c.file);
          return (
            <li key={id}>
              {named ? (
                <a href={commonsUrl(c.file)} target="_blank" rel="noreferrer">
                  {c.file}
                </a>
              ) : (
                c.file
              )}
              {c.author ? ` · ${c.author}` : ""} · {c.license}
            </li>
          );
        })}
      </ul>
  );
  // Aero: a button that opens the credits in their own window
  return (
    <WinSection label={t("tpl.credits")} icon={RIB_ICON.credits(16)} small fallback={
      <details className="logo-credits">
        <summary>{t("tpl.credits")}</summary>
        {list}
      </details>
    }>
      <div className="logo-credits">{list}</div>
    </WinSection>
  );
}
