// Presidential tickets: the editor in the settings, and the candidate cards above the map.
import { useContext, useMemo, useState } from "react";
import { PopWindow } from "./PopWindow.tsx";
import type { Candidate, PartyDef, Settings } from "../engine/types.ts";
import { ageOf, AVERAGE_AGE, MAX_AGE, MIN_AGE, TRAITS, traitsOf } from "../engine/candidates.ts";
import { renamed } from "../data/candidates.ts";
import { hasUS, regionOf } from "../data/regions.ts";
import { emptyTicket, HOME_LEADER, HOME_PRES, HOME_VP, IDENTITY_OPTIONS, MAX_DIV, MAX_IDIV, ticketLabel } from "../engine/tickets.ts";
import { ISSUES } from "../data/issues.ts";
import type { Key } from "../i18n/core.ts";
export { ticketLabel };
import { update, useApp } from "../state/store.ts";
import { picKey, setPicture, shrinkImage, usePictures } from "../state/pictures.ts";
import { candidatePortrait } from "../data/portraits.ts";
import { ENTITIES } from "../data/base.ts";
import { compareNames, localParty, placeName, shownName, t } from "../i18n/core.ts";
import { RunCtx } from "./context.ts";
import { PasteImage } from "./PasteImage.tsx";
import { newCandidate } from "../engine/primary.ts";
import { Contest, ElectionPick, Oval, useBallotMode } from "./Ballot.tsx";
import { Symbol } from "./Symbol.tsx";
import { cssColor, fmt, ideologicalOrder, nationalBallots, pct, signed } from "./util.ts";

type Role = "pres" | "vp" | "lead";

const initials = (name: string, fallback: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return fallback.slice(0, 3);
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
};

export function Avatar({ party, role, name, size = 44 }: { party: PartyDef; role: Role; name: string; size?: number }) {
  const pics = usePictures();
  const year = useApp((s) => s.settings.year);
  const src = pics[picKey(party.id, role)] || candidatePortrait(name, year);
  return (
    <span className={`avatar ${role}`} style={{ width: size, height: size, background: src ? undefined : cssColor(party), fontSize: size * 0.36 }} aria-hidden="true">
      {src ? <img src={src} alt="" /> : initials(name, party.short)}
    </span>
  );
}

const AXES = [
  { k: 0, name: "axis.economy", lo: "axis.left", hi: "axis.right" },
  { k: 1, name: "axis.foreign", lo: "axis.global", hi: "axis.national" },
  { k: 2, name: "axis.culture", lo: "axis.progressive", hi: "axis.traditional" },
] as const;

function places(s: Settings) {
  return ENTITIES.filter((e) => e.kind !== "expanded" || s.expanded)
    .map((e) => ({ id: e.id, name: placeName(e.id, e.name) }))
    .sort((a, b) => compareNames(a.name, b.name));
}

/** Advanced mode: how the candidate stands apart from the party on each issue, and who they are */
function AdvancedCandidate({ id, c, onChange }: { id: string; c: Candidate; onChange: (c: Candidate) => void }) {
  const setIdiv = (iss: string, v: number) => {
    const idiv = { ...(c.idiv ?? {}) };
    if (v) idiv[iss] = v;
    else delete idiv[iss];
    const { idiv: _old, ...rest } = c;
    onChange(Object.keys(idiv).length ? { ...rest, idiv } : rest);
  };
  // a candidate's race moves American voter groups only
  const american = useApp((st) => hasUS(regionOf(st.settings)));
  const setWho = (k: "race" | "sex", v: string) => {
    const next: Record<string, unknown> = { ...c };
    if (v) next[k] = v;
    else delete next[k];
    onChange(next as unknown as Candidate);
  };
  const label = (k: "race" | "sex", v: string) => (k === "sex" ? t(v === "women" ? "tk.woman" : "tk.man") : t(`ex.cat.${v}` as Key));
  return (
    <>
      <p className="ed-label cand-div">{t("tk.who")}</p>
      {(["race", "sex"] as const).filter((k) => k !== "race" || american).map((k) => (
        <div className="ed-row" key={k}>
          <label htmlFor={`${id}-${k}`}>{t(k === "sex" ? "tk.sex" : (`ex.dim.${k}` as Key))}</label>
          <select id={`${id}-${k}`} value={c[k] ?? ""} onChange={(e) => setWho(k, e.target.value)}>
            <option value="">{t("tk.unset")}</option>
            {IDENTITY_OPTIONS[k].map((v) => (
              <option key={v} value={v}>
                {label(k, v)}
              </option>
            ))}
          </select>
        </div>
      ))}
      <p className="ed-label cand-div">{t("tk.idiv")}</p>
      {ISSUES.map((iss) => {
        const v = c.idiv?.[iss] ?? 0;
        return (
          <div className="ed-row" key={iss}>
            <label htmlFor={`${id}-i-${iss}`}>{t(`iss.${iss}` as Key)}</label>
            <div className="axis">
              <div className="axis-line">
                <input id={`${id}-i-${iss}`} type="range" min={-MAX_IDIV} max={MAX_IDIV} step={0.1} value={v} onChange={(e) => setIdiv(iss, Math.round(Number(e.target.value) * 10) / 10)} />
                <output htmlFor={`${id}-i-${iss}`}>{signed(v, 1)}</output>
              </div>
              <span className="axis-ends" aria-hidden="true">
                <span>{t(`iss.${iss}.lo` as Key)}</span>
                <span>{t(`iss.${iss}.hi` as Key)}</span>
              </span>
            </div>
          </div>
        );
      })}
    </>
  );
}

/** what the candidate brings: five sliders and an age, each with what it does */
function Traits({ id, c, onChange }: { id: string; c: Candidate; onChange: (c: Candidate) => void }) {
  const v = traitsOf(c);
  const row = (k: string, value: number, min: number, max: number, set: (v: number) => void) => (
    <div className="ed-row" key={k}>
      <label htmlFor={`${id}-t-${k}`}>{t(`tr.${k}` as Key)}</label>
      <div className="axis">
        <div className="axis-line">
          <input id={`${id}-t-${k}`} type="range" min={min} max={max} step={1} value={value} aria-describedby={`${id}-t-${k}-d`} onChange={(e) => set(Number(e.target.value))} />
          <output htmlFor={`${id}-t-${k}`}>{fmt(value)}</output>
        </div>
        <span className="trait-d" id={`${id}-t-${k}-d`}>{t(`tr.${k}.d` as Key)}</span>
      </div>
    </div>
  );
  return (
    <>
      <p className="ed-label cand-div">{t("tk.traits")}</p>
      {TRAITS.map((k) => row(k, v[k], 0, 100, (n) => onChange({ ...c, traits: { ...v, [k]: n } })))}
      {row("age", ageOf(c), MIN_AGE, MAX_AGE, (n) => {
        const { age: _group, ...rest } = c;
        onChange({ ...rest, years: n === AVERAGE_AGE && c.years === undefined ? undefined : n });
      })}
    </>
  );
}

function CandidateEditor({ party, role, c, onChange, list }: { party: PartyDef; role: Role; c: Candidate; onChange: (c: Candidate) => void; list: { id: string; name: string }[] }) {
  const advanced = useApp((st) => !!st.settings.advanced);
  const year = useApp((st) => st.settings.year);
  const pics = usePictures();
  const key = picKey(party.id, role);
  const [err, setErr] = useState(false);
  const id = `${party.id}-${role}`;
  const take = async (f: File) => {
    try {
      setPicture(key, await shrinkImage(f));
      setErr(false);
    } catch {
      setErr(true);
    }
  };
  return (
    <div className="cand">
      <div className="cand-head">
        <Avatar party={party} role={role} name={c.name} size={56} />
        <div className="cand-pic">
          <span className="ed-label">{t(role === "lead" ? "ld.leader" : role === "pres" ? "tk.pres" : "tk.vp")}</span>
          <label className="chip file-chip">
            {t("tk.upload")}
            <input
              type="file"
              accept="image/*"
              onChange={(ev) => {
                const f = ev.target.files?.[0];
                ev.target.value = "";
                if (f) void take(f);
              }}
            />
          </label>
          <PasteImage onFile={(f) => void take(f)} label={t(role === "lead" ? "ld.leader" : role === "pres" ? "tk.pres" : "tk.vp")} search={c.name.trim() || `${party.name} ${t(role === "lead" ? "ld.leader" : role === "pres" ? "tk.pres" : "tk.vp")}`} />
          {pics[key] && (
            <button type="button" className="chip" onClick={() => setPicture(key, null)}>
              {t("tk.removePic")}
            </button>
          )}
          {err && <span className="sub-note">{t("tk.badPic")}</span>}
        </div>
      </div>
      <div className="ed-row">
        <label htmlFor={`${id}-n`}>{t("ed.name")}</label>
        <input id={`${id}-n`} type="text" value={c.name} maxLength={40} placeholder={t(role === "lead" ? "ld.ph" : role === "pres" ? "tk.presPh" : "tk.vpPh")} onChange={(e) => onChange({ ...renamed(c, e.target.value, year), name: e.target.value })} />
      </div>
      <div className="ed-row">
        <label htmlFor={`${id}-h`}>{t("tk.home")}</label>
        <select id={`${id}-h`} value={c.home ?? ""} onChange={(e) => onChange({ ...c, home: e.target.value || null })}>
          <option value="">{t("tk.noHome")}</option>
          {list.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <Traits id={id} c={c} onChange={onChange} />
      {advanced && <AdvancedCandidate id={id} c={c} onChange={onChange} />}
      {!advanced && <p className="ed-label cand-div">{t("tk.div")}</p>}
      {!advanced && AXES.map((a) => (
        <div className="ed-row" key={a.k}>
          <label htmlFor={`${id}-a${a.k}`}>{t(a.name)}</label>
          <div className="axis">
            <div className="axis-line">
              <input id={`${id}-a${a.k}`} type="range" min={-MAX_DIV} max={MAX_DIV} step={0.05} value={c.div[a.k]} onChange={(e) => onChange({ ...c, div: c.div.map((v, k) => (k === a.k ? Number(e.target.value) : v)) as Candidate["div"] })} />
              <output htmlFor={`${id}-a${a.k}`}>{signed(c.div[a.k], 2)}</output>
            </div>
            <span className="axis-ends" aria-hidden="true">
              <span>{t(a.lo)}</span>
              <span>{t(a.hi)}</span>
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Settings: one ticket per party on the ballot; or, for the House and Senate (`leaders`), one leader. */
export function TicketEditor({ leaders = false }: { leaders?: boolean }) {
  const s = useApp((st) => st.settings);
  const book = (leaders ? s.leaders : s.tickets) ?? {};
  const role1: Role = leaders ? "lead" : "pres";
  const [open, setOpen] = useState<string | null>(null);
  const ribbon = useBallotMode() === "ribbon";
  const list = useMemo(() => places(s), [s.expanded]);
  const removed = new Set(s.removed);
  const set = (pid: string, role: Role, c: Candidate, field: string) =>
    update((st) => {
      const all = (leaders ? st.leaders : st.tickets) ?? {};
      const cur = all[pid] ?? emptyTicket();
      // a new home state is a real change: its bonus counts from now on (the old one stays in the results)
      const baked = cur.baked && field !== "home";
      const { baked: _b, ...rest } = cur;
      const next = { ...all, [pid]: { ...rest, [role === "lead" ? "pres" : role]: c, ...(baked ? { baked: true } : {}) } };
      return leaders ? { leaders: next } : { tickets: next };
    }, `ticket:${pid}:${role}:${field}`);
  return (
    <Contest id={leaders ? "leaders" : "tickets"} title={t(leaders ? "ld.q" : "tk.q")} tip={leaders ? t("ld.note", { p: HOME_LEADER }) : t(s.advanced ? "tk.noteAdv" : "tk.note", { p: HOME_PRES, v: HOME_VP })}>
      {!leaders && <ElectionPick s={s} />}
      {(s.year || (leaders && s.template)) && <p className="sub-note">{t("tk.preset")}</p>}
      <ul className="tickets">
        {s.parties
          .filter((p) => !removed.has(p.id) && !p.lump)
          .map((raw) => {
            const p = localParty(raw);
            const tk = book[p.id] ?? emptyTicket();
            const named = shownName((leaders ? tk.pres.name.trim() : ticketLabel(tk)) ?? "");
            const label = shownName((leaders ? tk.pres.name.trim() : ticketLabel(tk)) ?? "") || t(leaders ? "ld.unnamed" : "tk.unnamed", { party: p.name });
            const title = t(leaders ? "ld.win" : "win.ticket", { name: p.name });
            const editors = (
              <>
                <CandidateEditor party={p} role={role1} c={tk.pres} list={list} onChange={(c) => set(p.id, role1, c, diffField(tk.pres, c))} />
                {!leaders && <CandidateEditor party={p} role="vp" c={tk.vp} list={list} onChange={(c) => set(p.id, "vp", c, diffField(tk.vp, c))} />}
              </>
            );
            // the ribbon, in every theme: each ticket is one large button; the window holds the rest
            if (ribbon)
              return (
                <li key={p.id} className="ticket rib-ticket">
                  <button type="button" className="rib-party-btn" aria-expanded={open === p.id} aria-label={title} onClick={() => setOpen(open === p.id ? null : p.id)}>
                    <span className="rib-ticket-faces">
                      <Avatar party={p} role={role1} name={tk.pres.name} size={34} />
                      {!leaders && (tk.vp.name.trim() || tk.pres.name.trim()) && <Avatar party={p} role="vp" name={tk.vp.name || "?"} size={22} />}
                    </span>
                    <span className="rib-party-name">{label}</span>
                    <span className="rib-party-figs">
                      <span>{p.name}</span>
                    </span>
                  </button>
                  {open === p.id && (
                    <PopWindow title={title} onClose={() => setOpen(null)}>
                      <div className="editor ticket-ed">
                        {editors}
                        <p className="sub-note">{t("tk.picNote")}</p>
                        <div className="ed-actions">
                          <button type="button" onClick={() => setOpen(null)}>
                            {t("ed.done")}
                          </button>
                        </div>
                      </div>
                    </PopWindow>
                  )}
                </li>
              );
            return (
              <li key={p.id} className="ticket">
                <button type="button" className="ticket-line row-open" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)}>
                  <span className="ticket-faces">
                    <Avatar party={p} role={role1} name={tk.pres.name} size={34} />
                    {!leaders && (tk.vp.name.trim() || tk.pres.name.trim()) && <Avatar party={p} role="vp" name={tk.vp.name || "?"} size={34} />}
                  </span>
                  <span className="ticket-names">
                    <b>{named || p.name}</b>
                    {named && <span>{p.name}</span>}
                  </span>
                  <span className="row-go" aria-hidden="true" />
                </button>
                {open === p.id && (
                  <PopWindow title={title} onClose={() => setOpen(null)}>
                  <div className="editor ticket-ed">
                    {editors}
                    <p className="sub-note">{t("tk.picNote")}</p>
                    <div className="ed-actions">
                      <button type="button" onClick={() => setOpen(null)}>
                        {t("ed.done")}
                      </button>
                    </div>
                  </div>
                  </PopWindow>
                )}
              </li>
            );
          })}
      </ul>
    </Contest>
  );
}
const diffField = (a: Candidate, b: Candidate) => {
  if (a.name !== b.name) return "name";
  if (a.home !== b.home) return "home";
  const k = b.div.findIndex((v, i) => v !== a.div[i]);
  if (k >= 0) return `div${k}`;
  const iss = ISSUES.find((x) => (a.idiv?.[x] ?? 0) !== (b.idiv?.[x] ?? 0));
  if (iss) return `idiv:${iss}`;
  const tr = TRAITS.find((x) => traitsOf(a)[x] !== traitsOf(b)[x]);
  if (tr) return `t:${tr}`;
  return (["years", "race", "sex"] as const).find((x) => a[x] !== b[x]) ?? "other";
};

/** Settings: the national mood, and the party it falls on. */
export function MoodContest() {
  const s = useApp((st) => st.settings);
  const removed = new Set(s.removed);
  const mood = s.mood ?? 0;
  const power = s.incumbent && !removed.has(s.incumbent) ? s.incumbent : "";
  return (
    <Contest id="mood" title={t("mood.q")} tip={t("mood.note")}>
      <div className="sub mood">
        <div className="sub-row">
          <label className="sub-label" htmlFor="mood-power">{t("mood.power")}</label>
          <select id="mood-power" value={power} onChange={(e) => update({ incumbent: e.target.value, ...(e.target.value ? {} : { running: undefined }) })}>
            <option value="">{t("mood.none")}</option>
            {s.parties.filter((p) => !removed.has(p.id) && !p.lump).map((raw) => {
              const p = localParty(raw);
              return (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              );
            })}
          </select>
        </div>
        {power && (
          <>
            <Oval type="checkbox" name="running" checked={!!s.running} onChange={() => update({ running: s.running ? undefined : true })} label={t("mood.run")} />
            <div className="sub-row mood-row">
              <label className="sub-label" htmlFor="mood">{t("tab.mood")}</label>
              <div className="axis">
                <input id="mood" type="range" min={-100} max={100} step={5} value={mood} onChange={(e) => update({ mood: Number(e.target.value) || undefined }, "mood")} />
                <span className="axis-ends" aria-hidden="true">
                  <span>{t("mood.lo")}</span>
                  <span>{t("mood.hi")}</span>
                </span>
              </div>
              <output htmlFor="mood">{signed(mood, 0)}</output>
            </div>
          </>
        )}
      </div>
    </Contest>
  );
}

/** Results: a card per ticket that won electoral votes (at least the top two). */
export default function TicketCards() {
  const { run, settings } = useContext(RunCtx);
  const shown = run.parties
    .map((p, j) => ({ p, j }))
    .filter(({ p, j }) => !settings.removed.includes(p.id) && (run.totals[j] > 0 || run.votes[j] >= 1))
    .sort((a, b) => run.totals[b.j] - run.totals[a.j] || run.votes[b.j] - run.votes[a.j])
    .slice(0, 4);
  const ballots = nationalBallots(run);
  // each ticket's place from left to right, as in the seat bar (a head-to-head puts the cards over their ends of it)
  const place = ideologicalOrder(run.parties).filter((j) => shown.some((s) => s.j === j));
  return (
    <section className={shown.length === 2 ? "tcards duel" : "tcards"} aria-label={t("tk.cards")}>
      {shown.map(({ p, j }) => {
        const tk = settings.tickets[p.id];
        const won = run.totals[j] >= run.majority;
        return (
          <article key={p.id} className={`tcard${won ? " won" : ""}${place.indexOf(j) ? " far" : ""}`} style={{ ["--party" as string]: cssColor(p), ["--place" as string]: place.indexOf(j) }}>
            <div className="tcard-in">
              <span className="tcard-faces">
                <Avatar party={p} role="pres" name={tk?.pres.name ?? ""} size={64} />
                {tk?.vp.name && <Avatar party={p} role="vp" name={tk.vp.name} size={34} />}
              </span>
              <span className="tcard-who">
                <b title={tk?.pres.name.trim() || undefined}>{shownName(tk?.pres.name.trim() ?? "") || t("tk.unnamed", { party: p.name })}</b>
                {tk?.vp.name.trim() && <span>{t("tk.with", { vp: tk.vp.name.trim() })}</span>}
                <span className="tcard-party" title={p.name}>
                  <Symbol party={p} />
                  <span>{p.name}</span>
                </span>
              </span>
              <span className="tcard-num">
                <b>{fmt(run.totals[j])}</b>
                <span>{t("tk.evLabel")}</span>
                <span>{t("hemi.ofVote", { p: pct(run.votes[j]) })}{ballots ? ` · ${fmt(ballots[j])}` : ""}</span>
              </span>
            </div>
            {won && <span className="tcard-win"><i aria-hidden="true">✓</i> <span>{t("tk.winner")}</span></span>}
          </article>
        );
      })}
    </section>
  );
}

/** A primary's candidates: who is in, who has dropped out, and what each brings. */
export function PrimaryEditor() {
  const s = useApp((st) => st.settings);
  const list = useMemo(() => places(s), [s.expanded]);
  const out = new Set(s.removed);
  const running = s.parties.filter((p) => !p.lump);
  const change = (id: string, c: Candidate, field: string) =>
    update((st) => ({
      tickets: { ...st.tickets, [id]: { ...(st.tickets[id] ?? emptyTicket()), pres: c } },
      ...(field === "name" ? { parties: st.parties.map((p) => (p.id === id && c.name.trim() ? { ...p, name: c.name, plural: c.name, short: c.name.trim().split(/\s+/).pop()! } : p)) } : {}),
    }), `ticket:${id}:${field}`);
  const toggle = (id: string) => update((st) => ({ removed: st.removed.includes(id) ? st.removed.filter((x) => x !== id) : [...st.removed, id] }));
  const add = () =>
    update((st) => {
      const p = newCandidate(st, t("pri.add"));
      const named = { ...p, name: `${t("tk.pres")} ${st.parties.length}`, plural: `${t("tk.pres")} ${st.parties.length}`, short: `${st.parties.length}` };
      return { parties: [...st.parties, named], tickets: { ...st.tickets, [named.id]: { ...emptyTicket(), pres: { ...emptyTicket().pres, name: named.name } } } };
    });
  return (
    <Contest id="tickets" title={t("pri.candidates")}>
      <ul className="tickets">
        {running.map((p) => {
          const c = s.tickets[p.id]?.pres ?? emptyTicket().pres;
          const gone = out.has(p.id);
          return (
            <li key={p.id} className={gone ? "ticket pri-out" : "ticket"}>
              <details>
                <summary>
                  <span className="sw" style={{ background: cssColor(p) }} />
                  <span>{shownName(p.name)}</span>
                </summary>
                <CandidateEditor party={p} role="pres" c={c} list={list} onChange={(next) => change(p.id, next, diffField(c, next))} />
              </details>
              <button type="button" className="chip" disabled={!gone && running.filter((x) => !out.has(x.id)).length < 2} onClick={() => toggle(p.id)}>
                {t(gone ? "pri.back" : "pri.drop")}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="ed-actions">
        <button type="button" onClick={add} disabled={s.parties.length >= 27}>{t("pri.add")}</button>
      </div>
    </Contest>
  );
}
