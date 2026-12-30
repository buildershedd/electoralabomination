// Neo: Election night's own layout, and any theme can have it. It is set out as a news channel's results screen: the two
// leading sides head to head with the call between them, a bar of places filling toward the line, the map as the big
// wall and the closest races beside it. The settings are a row of buttons, each saying what is set now.
import { primaryParty } from "../engine/primary.ts";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { PartyDef, RunResult, Settings } from "../engine/types.ts";
import { leadIn, oneWinner } from "../engine/ballots.ts";
import { decadeOf } from "../data/decades.ts";
import { regionOf } from "../data/regions.ts";
import { placeShort, shownName, t, type Key } from "../i18n/core.ts";
import { select, useApp, resimulate } from "../state/store.ts";
import { useTheme } from "../state/prefs.ts";
import type { Theme } from "../theme/themes.ts";
import { RunCtx } from "./context.ts";
import Ballot from "./Ballot.tsx";
import Crawl from "./Crawl.tsx";
import { sureShade } from "./GeoMap.tsx";
import { Ico } from "./Ico.tsx";
import type { Parts } from "./Layouts.tsx";
import { Logo } from "./Logo.tsx";
import { PrefsButton } from "./Preferences.tsx";
import { within } from "./selectPopup.ts";
import { closestRaces } from "./StatePanel.tsx";
import { Symbol } from "./Symbol.tsx";
import { Avatar } from "./Tickets.tsx";
import { useLighter } from "./night/Night.tsx";
import { chamberName, colorOf, cssColor, fmt, ideologicalOrder, num, pct } from "./util.ts";
import { openWizard } from "./Wizard.tsx";

// ── the bar of places ──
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
export function raceBlocks(run: RunResult): Block[] {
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
function inkOn(c: string, pale = 0.21): string {
  const m = c.startsWith("#") ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : (c.match(/[\d.]+/g) ?? ["0", "0", "0"]).slice(0, 3).map(Number);
  const [r, g, b] = m.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > pale ? "#000" : "#fff";
}
/** a party's colour as a ground, with writing that shows on it */
const ground = (p: PartyDef, dark: boolean) => ({ "--party": cssColor(p), "--on": inkOn(colorOf(p, dark), 0.32) }) as CSSProperties;
const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The bar: every place a block as wide as its seats, the line to cross marked over it. */
function RaceBar({ run, th, w, hidden }: { run: RunResult; th: Theme; w: number; hidden: boolean }) {
  const blocks = useMemo(() => raceBlocks(run), [run]);
  const [tip, setTip] = useState<{ b: Block; x: number } | null>(null);
  const total = run.totalSeats || 1;
  const under = (e: { target: EventTarget }): Block | null => {
    const i = (e.target as Element).closest?.("[data-i]")?.getAttribute("data-i");
    return i != null ? (blocks[Number(i)] ?? null) : null;
  };
  const list = run.parties.map((p, j) => (run.totals[j] ? `${p.name} ${fmt(run.totals[j])}` : "")).filter(Boolean).join(", ");
  return (
    <div className="neo-race" dir="ltr">
      <div
        className={`neo-bar${blocks.length > 260 ? " fine" : ""}`}
        role="img"
        aria-label={hidden ? t("mys.hiddenTitle") : t("seat.aria", { list, n: run.majority })}
        onPointerMove={(e) => {
          const b = under(e);
          setTip(b && b.j >= 0 && b.name ? { b, x: e.clientX - e.currentTarget.getBoundingClientRect().left } : null);
        }}
        onPointerLeave={() => setTip(null)}
        onClick={(e) => {
          const id = under(e)?.id;
          if (id) (setTip(null), select(id));
        }}
      >
        {!hidden && blocks.map((b, i) => {
          const px = (b.seats / total) * w;
          const fill = b.j < 0 ? th.c.tile : (sureShade(run.parties[b.j] as PartyDef, b.sure, th) as string);
          return (
            <span key={i} data-i={i} className={b.id ? "go" : undefined} style={{ flexGrow: b.seats, background: fill, color: inkOn(fill) }}>
              {b.label && px >= b.label.length * 10 + 4 && <b>{b.label}</b>}
              {b.label && px >= 40 && <i>{fmt(b.seats)}</i>}
            </span>
          );
        })}
      </div>
      <span className="neo-line" style={{ left: `${((run.majority - 0.5) / total) * 100}%` }} aria-hidden="true"><b>{t("seat.toWin", { n: run.majority })}</b></span>
      {tip && (
        <div className="tip" style={{ left: Math.max(4, Math.min(tip.x + 14, w - 200)), top: "100%" }}>
          <b>{tip.b.name}</b>
          <span>{run.parties[tip.b.j].short} {fmt(tip.b.seats)}{tip.b.says && <em>{tip.b.says}</em>}</span>
        </div>
      )}
    </div>
  );
}

// ── the board ──
/** the two biggest parties, left and right */
function sides(run: RunResult): number[] {
  return run.parties
    .map((_, j) => j)
    .sort((a, b) => run.totals[b] - run.totals[a] || run.votes[b] - run.votes[a])
    .slice(0, 2)
    .sort((a, b) => run.parties[a].pos[0] - run.parties[b].pos[0]);
}
/** a figure that runs up (or down) to its new value, as on television */
function Count({ n }: { n: number }) {
  const [at, setAt] = useState(n);
  const shown = useRef(n);
  useEffect(() => {
    const from = shown.current;
    if (from === n) return;
    let id = 0;
    const start = performance.now();
    const step = (now: number) => {
      const k = still() ? 1 : Math.min(1, (now - start) / 700);
      shown.current = k >= 1 ? n : Math.round(from + (n - from) * (1 - (1 - k) ** 4));
      setAt(shown.current);
      if (k < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [n]);
  return <>{fmt(at)}</>;
}
function Side({ j, side, run, s, hidden }: { j: number; side: "l" | "r"; run: RunResult; s: Settings; hidden: boolean }) {
  const p = run.parties[j];
  const { dark } = useTheme();
  const pres = s.chamber === "president";
  const name = (pres ? s.tickets[p.id] : s.leaders?.[p.id])?.pres.name.trim() ?? "";
  const won = !hidden && run.totals[j] >= run.majority;
  // a House of thousands has longer figures
  const digits = fmt(Math.max(...run.totals)).replace(/\D/g, "").length;
  return (
    <div className={`neo-side ${side}${won ? " won" : ""}`} aria-hidden="true" style={{ ...ground(p, dark), ["--fit" as string]: digits > 4 ? 0.6 : digits > 3 ? 0.76 : 1 }}>
      <span className="neo-face">{name ? <Avatar party={p} role={pres ? "pres" : "lead"} name={name} size={92} /> : <Symbol party={p} />}</span>
      <span className="neo-who">
        <b dir="auto">{name && pres ? shownName(name) : p.name}</b>
        {name && pres && <small>{p.name}</small>}
        {!hidden && <small dir="auto">{t("neo.vote", { p: pct(run.votes[j]) })}</small>}
        {won && <em>✓ {t("tk.winner")}</em>}
      </span>
      <strong>{hidden ? "?" : <Count n={run.totals[j]} />}</strong>
    </div>
  );
}
/** the closest races, as the cards beside a channel's wall */
function KeyRaces({ run, settings }: { run: RunResult; settings: Settings }) {
  const { dark } = useTheme();
  const races = useMemo(() => closestRaces(run, settings).slice(0, 6), [run, settings]);
  const pres = settings.chamber === "president";
  // an evening before its first votes
  if (!races.length) return null;
  return (
    <div className={settings.primary ? "neo-races named" : "neo-races"}>
      <h3>{t("sp.closest")}</h3>
      <ol>
        {races.map((r, k) => {
          const two = r.shares.map((v, j) => ({ v, j })).filter((x) => x.j !== r.w).sort((a, b) => b.v - a.v).slice(0, 1);
          const rows = [{ v: r.shares[r.w] ?? 0, j: r.w }, ...two];
          const most = Math.max(...rows.map((x) => x.v), 0.01);
          return (
            <li key={`${r.id}${r.label}`} style={{ ...ground(run.parties[r.w], dark), ["--i" as string]: k }}>
              <button type="button" onClick={() => select(r.id)}>
                <span className="nr-top"><b>{pres ? r.name : r.label === t("sp.statewide") ? r.name : `${r.name} · ${r.label}`}</b>{pres && <i>{fmt(r.n)}</i>}</span>
                {rows.map(({ v, j }) => (
                  <span key={j} className="nr-row" style={{ "--party": cssColor(run.parties[j]) } as CSSProperties}>
                    <span>{run.parties[j].short}</span>
                    <span className="nr-bar"><i style={{ width: `${(v / most) * 100}%` }} /></span>
                    <span>{pct(v * 100)}</span>
                  </span>
                ))}
                <span className="nr-by">{run.parties[r.w].short} +{num(r.m * 100)}{r.v !== null && <small>{t("sp.byVotes", { n: fmt(r.v) })}</small>}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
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
  if (s.primary) chips.splice(0, chips.length, ["chamber", t(primaryParty(s) === "D" ? "pri.d" : "pri.r"), ["chamber"]], ["voters", t("rib.voters"), ["issues"]], [people, t("pri.candidates"), ["tickets"]], ["foot", t("rib.file"), ["foot"]]);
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
          {/* a phone's header has no room for these two */}
          {small && open.id === "foot" && (
            <div className="neo-cmds">
              <button type="button" className="ib-btn" title={t("view.resimTitle")} onClick={resimulate}><Ico n="resim" />{t("view.resim")}</button>
              <button type="button" className="ib-btn" onClick={() => (setOpen(null), openWizard())}><Ico n="setup" />{t("wiz.open")}</button>
            </div>
          )}
          <Ballot mode="tabs" only={now[2]} />
        </div>
      )}
    </div>
  );
}

export function NeoLayout({ p, small }: { p: Parts; small: boolean }) {
  const { run, settings, live, sim } = useContext(RunCtx);
  const th = useTheme();
  const lighter = useLighter();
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
  const hidden = !p.say;
  // a presidency won needs no more words: the bar has the line and the slabs the figures
  const plain = settings.chamber === "president" && !live && !sim && run.totals.some((v) => v >= run.majority);
  const picked = useApp((s) => s.selected);
  // a place opened from further down the page: its map comes back into sight
  useEffect(() => {
    const el = stage.current?.querySelector(".mapsec");
    if (picked && el && el.getBoundingClientRect().top < -40) el.scrollIntoView({ block: "start", behavior: still() ? "auto" : "smooth" });
  }, [picked]);
  const rest = hidden ? [] : ideologicalOrder(run.parties).filter((j) => j !== l && j !== r && run.totals[j] > 0);
  return (
    <div className={`neo${lighter ? " calm" : ""}`}>
      <header className="neo-head">
        <div className="lay-title"><Logo form="arch" size={small ? 34 : 38} /><h1>{t("app.title")}</h1></div>
        <Chips small={small} />
        <div className="neo-acts">
          <button type="button" className="ib-btn" title={t("view.resimTitle")} onClick={resimulate}><Ico n="resim" />{t("view.resim")}</button>
          <button type="button" className="ib-btn" onClick={openWizard}><Ico n="setup" />{t("wiz.open")}</button>
          <PrefsButton className="ib-btn" />
        </div>
      </header>
      {p.live}
      <section className={`neo-stage${picked && !hidden ? " open" : ""}`} ref={stage}>
        {/* left and right are the parties' own, as on the bar, whichever way the language runs */}
        <div className="neo-board" dir="ltr">
          {l !== undefined && <Side j={l} side="l" run={run} s={settings} hidden={hidden} />}
          {/* a new call comes in with its own entrance */}
          <div className="neo-call" key={p.say?.title ?? ""} aria-live="polite" dir={document.documentElement.dir || "ltr"}>
            <h2>{p.say ? p.say.title : t("mys.hiddenTitle")}</h2>
            {p.say && !plain && <p>{p.say.sub}</p>}
          </div>
          {r !== undefined && <Side j={r} side="r" run={run} s={settings} hidden={hidden} />}
        </div>
        {w > 0 && <RaceBar run={run} th={th} w={w} hidden={hidden} />}
        {rest.length > 0 && (
          <div className="neo-rest">
            {rest.map((j) => <span key={j} style={ground(run.parties[j], th.dark)}>{run.parties[j].short} <b>{fmt(run.totals[j])}</b></span>)}
          </div>
        )}
        <div className="neo-wall">
          {p.map}
          <div className="neo-aside">
            <div className="neo-do">{p.extras}</div>
            {!hidden && !picked && <KeyRaces run={run} settings={settings} />}
          </div>
        </div>
      </section>
      <main className="lay-main">
        <div className="lay-a">{p.chamber}</div>
        <div className="lay-b">{p.about}{p.tools}</div>
      </main>
      {th.id === "night" && !hidden && <Crawl />}
    </div>
  );
}
