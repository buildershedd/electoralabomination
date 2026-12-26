// Neo: Election night's own layout, and any theme can have it. It is the app's logo at work: the result is an arch of
// places, each as wide as its seats, the safest at its feet and the majority at its top, with the headline and the
// map under it where the logo has its word. The settings are a row of buttons, each saying what is set now.
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { PartyDef, RunResult, Settings } from "../engine/types.ts";
import { leadIn, oneWinner } from "../engine/ballots.ts";
import { decadeOf } from "../data/decades.ts";
import { regionOf } from "../data/regions.ts";
import { placeShort, shownName, t, type Key } from "../i18n/core.ts";
import { select, useApp } from "../state/store.ts";
import { useTheme } from "../state/prefs.ts";
import type { Theme } from "../theme/themes.ts";
import { RunCtx } from "./context.ts";
import Ballot from "./Ballot.tsx";
import { sureShade } from "./GeoMap.tsx";
import { Ico } from "./Ico.tsx";
import type { Parts } from "./Layouts.tsx";
import { Logo } from "./Logo.tsx";
import { PrefsButton } from "./Preferences.tsx";
import { within } from "./selectPopup.ts";
import { chamberName, fmt, ideologicalOrder, num, pct } from "./util.ts";
import { openWizard } from "./Wizard.tsx";

// ── the arch ──
interface Block {
  /** the place it opens, and its name */
  id: string;
  name: string;
  label: string;
  /** party, -1 for seats not called yet */
  j: number;
  seats: number;
  /** how sure the win is, 0 to 1, and how it is told */
  sure: number;
  says: string;
}
/** more blocks than this are drawn together, a few seats at a time */
const MOST = 720;

/** The result as blocks from one foot to the other: parties from left to right, each one's safest seats outermost. */
export function archBlocks(run: RunResult): Block[] {
  const live = run.entities.filter((e) => e.total > 0);
  // a country of a few places (England alone has most of Britain's seats) goes by its districts
  const few = live.length < 14 && live.some((e) => (e.districts?.length ?? 0) > 20);
  const by = new Map<number, Block[]>();
  // places of one country say its code once too often (DE-NW): they go without it
  const code = live[0]?.id.slice(0, 2);
  const own = live.length > 1 && live.every((e) => e.id.length > 3 && e.id.startsWith(code));
  const short = (id: string) => (own ? placeShort(id).replace(code, "").replace(/^[-_ ]/, "") : placeShort(id));
  const add = (b: Block) => (by.get(b.j) ?? by.set(b.j, []).get(b.j)!).push(b);
  for (const e of live) {
    const left = e.seats.slice();
    if (few && e.districts)
      e.districts.forEach((d) => {
        if (d.winner < 0 || !(left[d.winner] > 0)) return;
        left[d.winner]--;
        add({ id: e.id, name: e.name, label: "", j: d.winner, seats: 1, sure: Math.min(1, d.margin / 0.2), says: "" });
      });
    const lead = leadIn(e);
    left.forEach((n, j) => {
      if (!(n > 0)) return;
      const all = n >= e.total;
      const next = Math.max(0, ...e.shares.map((v, k) => (k === j ? 0 : v)));
      const margin = all && lead.winner === j ? lead.margin : Math.max(0, (e.shares[j] - next) / 100);
      add({ id: e.id, name: e.name, label: few ? "" : short(e.id), j, seats: n, sure: Math.min(1, margin / 0.2), says: all && lead.winner === j ? ` +${num(margin * 100)}` : "" });
    });
  }
  const total = run.totalSeats || 1;
  const out: Block[] = [];
  let at = 0;
  const order = ideologicalOrder(run.parties).filter((j) => by.has(j));
  const uncalled = total - order.reduce((a, j) => a + run.totals[j], 0);
  const gap: Block | null = uncalled > 0.5 ? { id: "", name: "", label: "", j: -1, seats: uncalled, sure: 0, says: "" } : null;
  // seats still to be called stand between the two sides
  const [a, b] = order.slice().sort((x, y) => run.totals[y] - run.totals[x]);
  const split = b === undefined ? (run.parties[a]?.pos[0] > 0 ? 0 : order.length) : Math.max(order.indexOf(a), order.indexOf(b));
  order.forEach((j, i) => {
    if (gap && i === split) out.push(gap);
    const list = by.get(j)!;
    const right = (at + run.totals[j] / 2) / total > 0.5;
    at += run.totals[j];
    list.sort((x, y) => (right ? x.sure - y.sure : y.sure - x.sure) || y.seats - x.seats);
    out.push(...list);
  });
  if (gap && split >= order.length) out.push(gap);
  if (out.length <= MOST) return out;
  const per = total / MOST;
  const few2: Block[] = [];
  for (const x of out) {
    const last = few2[few2.length - 1];
    if (last && last.j === x.j && last.seats + x.seats <= per) {
      last.sure = (last.sure * last.seats + x.sure * x.seats) / (last.seats + x.seats);
      last.seats += x.seats;
    } else few2.push({ ...x, label: "", id: "" });
  }
  return few2;
}

/** black or white, whichever reads better on a colour */
function inkOn(c: string): string {
  const m = c.startsWith("#") ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : (c.match(/[\d.]+/g) ?? ["0", "0", "0"]).slice(0, 3).map(Number);
  const [r, g, b] = m.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.21 ? "#000" : "#fff";
}

function Arch({ run, th, w, small, hidden }: { run: RunResult; th: Theme; w: number; small: boolean; hidden: boolean }) {
  const blocks = useMemo(() => archBlocks(run), [run]);
  const [tip, setTip] = useState<{ b: Block; x: number; y: number } | null>(null);
  const total = run.totalSeats || 1;
  const top = 14;
  const R = w / 2 - 1;
  const r = R * (small ? 0.77 : 0.885);
  const [cx, cy] = [w / 2, R + top];
  const at = (a: number, q: number) => `${(cx - q * Math.cos(a)).toFixed(1)} ${(cy - q * Math.sin(a)).toFixed(1)}`;
  const mid = (R + r) / 2;
  const space = blocks.length > 260 ? 0 : small ? 1.4 : 2.6;
  let a = 0;
  const parts = hidden ? [] : blocks.map((b, i) => {
    const d = (b.seats / total) * Math.PI;
    const g = Math.min(space / mid / 2, d * 0.2);
    const [a0, a1] = [a + g, a + d - g];
    a += d;
    const fill = b.j < 0 ? th.c.tile : (sureShade(run.parties[b.j] as PartyDef, b.sure, th) as string);
    const arc = mid * d;
    const big = !small && arc >= 46;
    const m = (a0 + a1) / 2;
    const path = <path d={`M${at(a0, R)}A${R} ${R} 0 0 1 ${at(a1, R)}L${at(a1, r)}A${r} ${r} 0 0 0 ${at(a0, r)}z`} fill={fill} stroke={space ? undefined : fill} strokeWidth={space ? undefined : 0.6} />;
    return (
      <g key={i} data-i={i} className={b.id ? "go" : undefined}>
        {path}
        {b.label && arc >= Math.max(small ? 21 : 27, b.label.length * (small ? 8 : 10)) && (
          <g transform={`translate(${at(m, mid)}) rotate(${((m * 180) / Math.PI - 90).toFixed(1)})`} fill={inkOn(fill)} textAnchor="middle">
            <text className="neo-id" y={big ? -2 : 5}>{b.label}</text>
            {big && <text className="neo-n" y={16}>{fmt(b.seats)}</text>}
          </g>
        )}
      </g>
    );
  });
  const maj = (run.majority / total) * Math.PI;
  const under = (e: { target: EventTarget }): Block | null => {
    const i = (e.target as Element).closest?.("[data-i]")?.getAttribute("data-i");
    return i != null ? (blocks[Number(i)] ?? null) : null;
  };
  const over = (e: { target: EventTarget; clientX: number; clientY: number; currentTarget: Element }) => {
    const box = e.currentTarget.getBoundingClientRect();
    const b = under(e);
    setTip(b && b.j >= 0 && b.name ? { b, x: e.clientX - box.left, y: e.clientY - box.top } : null);
  };
  const list = run.parties.map((p, j) => (run.totals[j] ? `${p.name} ${fmt(run.totals[j])}` : "")).filter(Boolean).join(", ");
  return (
    <>
      <svg className="neo-arch" width={w} height={cy + 2} viewBox={`0 0 ${w} ${cy + 2}`} role="img" aria-label={hidden ? t("mys.hiddenTitle") : t("seat.aria", { list, n: run.majority })} onPointerMove={over} onPointerLeave={() => setTip(null)} onClick={(e) => {
        const id = under(e)?.id;
        if (id) (setTip(null), select(id));
      }}>
        {hidden && <path d={`M${at(0, R)}A${R} ${R} 0 0 1 ${at(Math.PI, R)}L${at(Math.PI, r)}A${r} ${r} 0 0 0 ${at(0, r)}z`} fill={th.c.tile} />}
        {parts}
        {!hidden && <path className="neo-maj" d={`M${at(maj, R + top - 3)}L${at(maj, r - 12)}`} />}
      </svg>
      {tip && (
        <div className="tip" style={{ left: Math.max(4, Math.min(tip.x + 14, w - 200)), top: tip.y + 18 }}>
          <b>{tip.b.name}</b>
          <span>{run.parties[tip.b.j].short} {fmt(tip.b.seats)}{tip.b.says && <em>{tip.b.says}</em>}</span>
        </div>
      )}
    </>
  );
}

// ── the score ──
/** the two biggest parties, left and right */
function sides(run: RunResult): number[] {
  return run.parties
    .map((_, j) => j)
    .sort((a, b) => run.totals[b] - run.totals[a] || run.votes[b] - run.votes[a])
    .slice(0, 2)
    .sort((a, b) => run.parties[a].pos[0] - run.parties[b].pos[0]);
}
function Score({ j, side, run, s }: { j: number; side: "l" | "r"; run: RunResult; s: Settings }) {
  const p = run.parties[j];
  const who = s.chamber === "president" ? shownName(s.tickets[p.id]?.pres.name.trim() ?? "") : "";
  // a House of thousands has longer figures: smaller, so that they keep clear of the arch
  const digits = fmt(Math.max(...run.totals)).replace(/\D/g, "").length;
  return (
    <div className={`neo-score ${side}`} aria-hidden="true" style={digits > 3 ? ({ "--fit": digits > 4 ? 0.54 : 0.68 } as CSSProperties) : undefined}>
      <span dir="auto">{who || p.name}</span>
      <b>{fmt(run.totals[j])}</b>
      <small>{t("neo.vote", { p: pct(run.votes[j]) })}</small>
    </div>
  );
}
/** the place that carried the winner over the line, counting from the safest */
function decider(run: RunResult, s: Settings): string | null {
  if (s.chamber !== "president") return null;
  const w = run.totals.findIndex((v) => v >= run.majority);
  if (w < 0) return null;
  let n = 0;
  for (const e of run.entities.filter((x) => x.seats[w] > 0).sort((a, b) => leadIn(b).margin - leadIn(a).margin)) {
    n += e.seats[w];
    if (n >= run.majority) return e.name;
  }
  return null;
}

// ── the settings, as a row of buttons ──
function Chips({ small }: { small: boolean }) {
  const s = useApp((st) => st.settings);
  const [open, setOpen] = useState<{ id: string; x: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!within(box.current, e.target)) setOpen(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      setOpen(null);
      box.current?.querySelector<HTMLElement>(`[data-chip="${open.id}"]`)?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const region = regionOf(s);
  const people = s.chamber === "president" ? "tickets" : "leaders";
  const chips: [string, string, string[]][] = [
    ["chamber", chamberName(s), ["chamber"]],
    ["decade", s.year ? String(s.year) : t("dec.label", { y: decadeOf(s.decade).id }), ["decade"]],
    ["places", region === "custom" ? t("menu.custom") : t(`region.${region}` as Key), ["places", "gov"]],
    ...(s.chamber === "senate" ? [] : [["size", t("n.seats", { n: s.houseSize }), ["size"]] as [string, string, string[]]]),
    ["system", t(`sys.${s.chamber}.${s.system}` as Key), ["system"]],
    ...(oneWinner(s) ? [["ballot", t(`rb.${s.ballot ?? "one"}` as Key), ["ballot"]] as [string, string, string[]]] : []),
    ["parties", t("tab.parties"), ["parties"]],
    ["voters", t("rib.voters"), ["baseline", "issues"]],
    [people, t(people === "tickets" ? "tab.tickets" : "ld.leader"), [people, "mood"]],
    ["foot", t("rib.file"), ["foot"]],
  ];
  const now = chips.find((c) => c[0] === open?.id);
  return (
    <div className="neo-set" ref={box}>
      <div className="neo-chips" role="group" aria-label={t("ballot.label")}>
        {chips.map(([id, label]) => (
          <button
            key={id}
            type="button"
            data-chip={id}
            aria-expanded={open?.id === id}
            aria-haspopup="dialog"
            onClick={(e) => setOpen(open?.id === id ? null : { id, x: e.currentTarget.getBoundingClientRect().left - (box.current?.getBoundingClientRect().left ?? 0) })}
          >
            {label}
          </button>
        ))}
      </div>
      {open && now && (
        <div className={`neo-pop${["parties", "voters", people].includes(open.id) ? " wide" : ""}`} role="dialog" aria-label={now[1]} style={small ? undefined : ({ "--x": `${open.x}px` } as CSSProperties)}>
          {small && <button type="button" className="ib-btn neo-shut" onClick={() => setOpen(null)}>{t("ib.close")}</button>}
          <Ballot mode="tabs" only={now[2]} />
        </div>
      )}
    </div>
  );
}

export function NeoLayout({ p, small }: { p: Parts; small: boolean }) {
  const { run, settings } = useContext(RunCtx);
  const th = useTheme();
  const stage = useRef<HTMLElement>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const look = () => setW(Math.floor(el.clientWidth));
    look();
    const ro = new ResizeObserver(look);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [l, r] = sides(run);
  const by = p.say && decider(run, settings);
  const picked = useApp((s) => s.selected);
  // a place opened from further down the page: its map comes back into sight
  useEffect(() => {
    const el = stage.current;
    if (picked && el && el.getBoundingClientRect().top < -40) el.scrollIntoView({ block: small ? "start" : "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [picked]);
  const say: ReactNode = p.say && (
    <div className="neo-say" aria-live="polite">
      <h2>{p.say.title}</h2>
      <p>{by ? <><b>{t("seat.toWin", { n: run.majority })}.</b> {t("neo.by", { place: by })}</> : p.say.sub}</p>
    </div>
  );
  return (
    <>
      <header className="neo-head">
        <div className="lay-title"><Logo size={small ? 34 : 38} /><h1>{t("app.title")}</h1></div>
        <Chips small={small} />
        <div className="neo-acts">
          <button type="button" className="ib-btn" onClick={openWizard}><Ico n="setup" />{t("wiz.open")}</button>
          <PrefsButton className="ib-btn" />
        </div>
      </header>
      {p.live}
      <section className={`neo-stage${picked ? " open" : ""}${p.say ? "" : " veiled"}`} ref={stage} style={{ "--w": `${w}px` } as CSSProperties}>
        {w > 0 && <Arch run={run} th={th} w={w} small={small} hidden={!p.say} />}
        {p.say && l !== undefined && <Score j={l} side="l" run={run} s={settings} />}
        {p.say && r !== undefined && <Score j={r} side="r" run={run} s={settings} />}
        {say}
        <div className="neo-do">{p.extras}</div>
        {p.map}
      </section>
      <main className="lay-main">
        <div className="lay-a">{p.tickets}{p.chamber}</div>
        <div className="lay-b">{p.about}{p.tools}</div>
      </main>
    </>
  );
}
