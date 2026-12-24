// An encyclopedia-style election infobox made from the current results: the candidates (or parties)
// side by side with their pictures, electoral and popular votes, swing against the 2024 baseline, a
// results map, and who held the office before and after. It can be copied as {{Infobox election}}
// wikitext to paste into a wiki.
import { openingOf } from "../state/slate.ts";
import { INCUMBENT_BY_YEAR } from "../data/eras.ts";
import { useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { EntityResult, PartyDef, RunResult, Settings } from "../engine/types.ts";
import { ENTITIES } from "../data/base.ts";
import { geo, useGeo, getPlan, useWorldGeo } from "../state/geostore.ts";
import { MiniMap, tallness, type Split } from "./MiniMap.tsx";
import { seatLand } from "./seatLand.ts";
import { borderLines, holderLand } from "./WorldCanvas.tsx";
import { geoAlbersUsa, geoPath } from "d3-geo";
import { expandedOwner } from "../engine/borders.ts";
import { withTickets } from "../engine/tickets.ts";
import { useTheme } from "../state/prefs.ts";
import { FLAG_PIC, fitImage, setPicture, usePictures } from "../state/pictures.ts";
import { isoOf, regionOf } from "../data/regions.ts";
import { PasteImage } from "./PasteImage.tsx";
import { type Key, fmt, lang, localParty, num, pct, placeName, placeShort, shownName, t } from "../i18n/core.ts";
import { RunCtx, sim } from "./context.ts";
import { Avatar } from "./Tickets.tsx";
import { Symbol } from "./Symbol.tsx";
import { colorOf } from "./util.ts";
import { besideFigures, drawFigures, splitPlace, widest, type Figure } from "./infoMaps.ts";
import { akMove, hiMove, EXP_BY_ID, movePath } from "./GeoMap.tsx";
import { meshes, meshesWithoutAlaska } from "./mapdraw.ts";
import { fitFrame, onMap, placeBox, placeShape, plainPlace } from "./night/maps.ts";
import { decadeOf } from "../data/decades.ts";
import { openRings } from "./worldRef.ts";

/** who held the presidency going into each decade's election (the 2030s' isn't known) */
const INCUMBENT: Record<string, [string, string] | null> = {
  "1930": ["Herbert Hoover", "R"],
  "1940": ["Franklin D. Roosevelt", "D"],
  "1950": ["Harry S. Truman", "D"],
  "1960": ["Dwight D. Eisenhower", "R"],
  "1990": ["George H. W. Bush", "R"],
  "2000": ["George W. Bush", "R"],
  "2010": ["Barack Obama", "D"],
  "2020": ["Donald Trump", "R"],
  "2030": null,
};
/** the election year an infobox starts with: the decade's own, or the next one for the 2020s and 2030s */
const startYear = (s: { decade?: string; year?: number }) => {
  if (s.year) return s.year;
  const d = decadeOf(s.decade);
  return d.id === "2020" ? 2028 : d.id === "2030" ? 2032 : d.year;
};

// the infobox in the plain encyclopedia look, or in the page's theme
const THEMED_KEY = "ea-ib-themed";
let themed = (() => {
  try {
    return localStorage.getItem(THEMED_KEY) === "1";
  } catch {
    return false;
  }
})();

/** share of the population that votes (as on election night) */

// ── open / closed ──────────────────────────────────────────────────────────────
let open = false;
const subs = new Set<() => void>();
const setOpen = (v: boolean) => {
  open = v;
  subs.forEach((f) => f());
};
const useOpen = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => open,
    () => open,
  );

/** open the infobox maker (the Terminal theme's `infobox` command) */
export const openInfobox = () => setOpen(true);

export function InfoboxButton() {
  return (
    <button type="button" className="ib-btn" onClick={() => setOpen(true)}>
      {t("ib.button")}
    </button>
  );
}

export function InfoboxLayer() {
  const o = useOpen();
  return o ? <InfoboxDialog /> : null;
}

/** election day: the Tuesday after the first Monday of November */
function electionDay(year: number): Date {
  const d = new Date(Date.UTC(year, 10, 1));
  const toMonday = (8 - d.getUTCDay()) % 7;
  return new Date(Date.UTC(year, 10, 1 + toMonday + 1));
}
/** a swing or change with its arrow, or a dash when there's none */
const delta = (v: number, digits: number, f: (x: number) => string) => (Math.abs(v) < 0.5 * 10 ** -digits ? "—" : `${v > 0 ? "▲" : "▼"} ${f(Math.abs(v))}`);
const dateText = (d: Date, locale: string) => new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(d);

interface Column {
  j: number;
  party: PartyDef;
  nominee: string;
  /** the name as stored, so a portrait can be found when the shown name is translated */
  rawName: string;
  mate: string;
  home: string;
  /** House and Senate: the party's leader, as shown and as stored, and their home place */
  leader: string;
  rawLeader: string;
  leaderHome: string;
  seats: number;
  seatsBefore: number | null;
  states: number;
  /** "31 + ME-02", once split districts are counted apart from whole states */
  carried: string;
  votes: number;
  share: number;
  swing: number | null;
}

/** "31 + ME-02": whole states, then districts won where the state itself went the other way. DC is named, not counted as a state. */
function carriedLine(entities: RunResult["entities"], j: number): string {
  let states = 0;
  const extra: string[] = [];
  for (const e of entities) {
    const ds = e.districts;
    const split = !!ds && ds.length > 1 && ds.some((d) => d.winner !== ds[0].winner);
    let statewide = e.plurality;
    if (split) {
      let top = -1;
      let tie = false;
      e.shares.forEach((v, i) => {
        if (v > top) {
          top = v;
          statewide = i;
          tie = false;
        } else if (v === top) tie = true;
      });
      if (tie) statewide = -1;
    }
    const wonState = statewide === j && (e.seats[j] ?? 0) > 0;
    if (wonState) {
      if (e.id === "DC") extra.push("DC");
      else states++;
    }
    if (!split || !ds) continue;
    ds.forEach((d, i) => {
      if (d.winner === j && d.winner !== statewide) extra.push(`${placeShort(e.id)}-${String(i + 1).padStart(2, "0")}`);
    });
  }
  const districts = extra.filter((x) => x.includes("-"));
  const named = extra.filter((x) => !x.includes("-"));
  // A couple of split districts (Maine, Nebraska) are named. A whole map of them is the map's job.
  const shown = districts.length <= 8 ? districts : [];
  return [states ? String(states) : "", ...named, ...shown].filter(Boolean).join(" + ") || "0";
}

function useInfobox(run: RunResult, s: Settings) {
  return useMemo(() => {
    const pres = s.chamber === "president";
    // the "before" picture: the same race before anything was changed
    const before = sim.run(openingOf(s), { count: false });
    const votes = run.parties.map((_, j) => run.entities.reduce((a, e) => a + (e.counted ? (e.counted[j] ?? 0) : ((e.shares[j] ?? 0) / 100) * (e.cast ?? 0)), 0));
    const total = votes.reduce((a, b) => a + b, 0) || 1;
    const order = run.parties.map((_, j) => j).filter((j) => !s.removed.includes(run.parties[j].id));
    order.sort((a, b) => run.totals[b] - run.totals[a] || votes[b] - votes[a]);
    const shown = order.filter((j, i) => i < 2 || (i < 3 && (run.totals[j] > 0 || votes[j] / total >= 0.05)));
    const cols: Column[] = shown.map((j) => {
      const party = run.parties[j];
      const tk = s.tickets[party.id];
      const ld = pres ? undefined : s.leaders?.[party.id];
      const ldHome = ld?.pres.home ? (ENTITIES.find((e) => e.id === ld.pres.home)?.name ?? ld.pres.home) : "";
      const bj = before.parties.findIndex((p) => p.id === party.id);
      const homeId = tk?.pres.home ?? null;
      const homeName = homeId ? (ENTITIES.find((e) => e.id === homeId)?.name ?? homeId) : "";
      return {
        j,
        party: localParty(party),
        nominee: shownName(tk?.pres.name.trim() ?? "") || t("tk.unnamed", { party: localParty(party).name }),
        rawName: tk?.pres.name.trim() ?? "",
        mate: shownName(tk?.vp.name.trim() ?? ""),
        leader: shownName(ld?.pres.name.trim() ?? ""),
        rawLeader: ld?.pres.name.trim() ?? "",
        leaderHome: ld?.pres.home ? placeName(ld.pres.home, ldHome) : "",
        home: homeId ? placeName(homeId, homeName) : "",
        seats: run.totals[j],
        seatsBefore: bj >= 0 ? before.totals[bj] : null,
        states: run.entities.filter((e) => e.plurality === j && (e.seats[j] ?? 0) > 0).length,
        carried: carriedLine(run.entities, j),
        votes: votes[j],
        share: votes[j] / total,
        swing: bj >= 0 ? (run.votes[j] - before.votes[bj]) / 100 : null,
      };
    });
    const winnerJ = run.totals.findIndex((v) => v >= run.majority);
    const beforeJ = before.totals.findIndex((v) => v >= before.majority);
    return { pres, cols, total, winnerJ, before, beforeJ };
  }, [run, s]);
}

const FLAG_BY_TEMPLATE: Record<string, string> = { uk: "gb", de: "de", weimar: "de", jp: "jp", kr: "kr", il: "il", ru: "ru", es26: "es", it24: "it" };
const FLAG_BY_ISO: Record<string, string> = { USA: "us", GBR: "gb", DEU: "de", JPN: "jp", KOR: "kr", ISR: "il", RUS: "ru", ESP: "es", ITA: "it", CHN: "cn", CAN: "ca", MEX: "mx" };
const FLAG_BY_REGION: Record<string, string> = { usa: "us", uk: "gb", de: "de", eu: "eu", cn: "cn" };
/** The flag the infobox opens with: the template's country, else the map's (a map of several countries gets a world flag). */
function defaultFlag(s: Settings): string {
  const r = regionOf(s);
  let f = (s.template && FLAG_BY_TEMPLATE[s.template]) || FLAG_BY_REGION[r];
  if (!f && r === "custom") {
    const isos = new Set((s.customPlaces ?? []).map((id) => isoOf(id)));
    if (isos.size === 1) f = FLAG_BY_ISO[[...isos][0]];
  }
  return `/flags/${f ?? "world"}.svg`;
}

/** The flag's own controls: a picture of the user's (file or paste), or back to the map's flag. */
function FlagControls() {
  const pics = usePictures();
  const [err, setErr] = useState(false);
  const take = async (f: File) => {
    try {
      setPicture(FLAG_PIC, await fitImage(f));
      setErr(false);
    } catch {
      setErr(true);
    }
  };
  return (
    <span className="ib-flag-ctl">
      <label className="chip file-chip">
        {t("ib.flag")}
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
      <PasteImage onFile={(f) => void take(f)} label={t("ib.flag")} />
      {pics[FLAG_PIC] && (
        <button type="button" className="chip" onClick={() => setPicture(FLAG_PIC, null)}>
          {t("ib.flagReset")}
        </button>
      )}
      {err && <span className="sub-note">{t("tk.badPic")}</span>}
    </span>
  );
}

function InfoboxDialog() {
  const { run, settings } = useContext(RunCtx);
  const ib = useInfobox(run, settings);
  const pics = usePictures();
  const flag = pics[FLAG_PIC] || defaultFlag(settings);
  const leaders = !ib.pres && ib.cols.some((c) => c.leader);
  const leaderSeats = leaders && ib.cols.some((c) => c.leaderHome);
  const locale = lang().locale;
  const flagId = /\/flags\/(\w+)\.svg$/.exec(defaultFlag(settings))?.[1] ?? "us";
  const defaultTitle =
    ib.pres || flagId === "us"
      ? t(ib.pres ? "ib.titlePres" : settings.chamber === "senate" ? "ib.titleSenate" : "ib.titleHouse", { year: String(startYear(settings)) })
      : t("ib.titleGeneral", { year: String(startYear(settings)), country: t(`ib.country.${flagId}` as Key) });
  const [isThemed, setThemed] = useState(themed);
  const flipThemed = () => {
    themed = !isThemed;
    setThemed(themed);
    try {
      localStorage.setItem(THEMED_KEY, themed ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
  };
  const [title, setTitle] = useState(defaultTitle);
  const [copied, setCopied] = useState(false);
  const year = Number(/\b(\d{4})\b/.exec(title)?.[1] ?? startYear(settings));
  const step = ib.pres ? 4 : 2;
  const close = () => setOpen(false);
  const closeBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeBtn.current?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  const winner = ib.winnerJ >= 0 ? ib.cols.find((c) => c.j === ib.winnerJ) : undefined;
  const inc = settings.year ? INCUMBENT_BY_YEAR[settings.year] ?? null : INCUMBENT[decadeOf(settings.decade).id];
  // the "before" figures come from the American starting map: another country's has none
  const foreign = flagId !== "us";
  const beforeName = foreign ? "—" : ib.pres ? (inc ? inc[0] : "—") : ib.beforeJ >= 0 ? localParty(ib.before.parties[ib.beforeJ]).name : t("ib.none");
  const incParty = inc ? run.parties.find((p) => p.id === inc[1]) : undefined;
  const beforeParty = foreign ? null : ib.pres ? (incParty ? localParty(incParty) : null) : ib.beforeJ >= 0 ? localParty(ib.before.parties[ib.beforeJ]) : null;

  const wikitext = () => {
    const L = ["{{Infobox election", `| election_name = ${title}`, "| country = United States", `| type = ${ib.pres ? "presidential" : "legislative"}`, "| ongoing = no"];
    L.push(`| previous_election = ${year - step}`, `| next_election = ${year + step}`, `| election_date = ${dateText(electionDay(year), "en-US")}`);
    if (ib.pres) L.push(`| votes_for_election = ${run.totalSeats} members of the Electoral College`, `| needed_votes = ${run.majority} electoral`);
    else L.push(`| seats_for_election = All ${run.totalSeats} seats`, `| majority_seats = ${run.majority}`);
    ib.cols.forEach((c, i) => {
      const n = i + 1;
      const en = (x: number) => Math.round(x).toLocaleString("en-US");
      if (ib.pres) {
        L.push(`| nominee${n} = ${c.nominee}`, `| party${n} = ${c.party.name}`, `| home_state${n} = ${c.home}`, `| running_mate${n} = ${c.mate}`, `| electoral_vote${n} = ${c.seats}`, `| states_carried${n} = ${c.carried}`);
      } else {
        if (c.leader) L.push(`| leader${n} = ${c.leader}`, ...(c.leaderHome ? [`| leaders_seat${n} = ${c.leaderHome}`] : []));
        L.push(`| party${n} = ${c.party.name}`, `| last_election${n} = ${c.seatsBefore ?? ""}`, `| seats${n} = ${c.seats}`, `| seat_change${n} = ${c.seatsBefore === null ? "" : (c.seats - c.seatsBefore >= 0 ? "{{increase}} " : "{{decrease}} ") + Math.abs(c.seats - c.seatsBefore)}`);
      }
      L.push(`| popular_vote${n} = ${en(c.votes)}`, `| percentage${n} = ${(c.share * 100).toFixed(1)}%`);
      if (c.swing !== null) L.push(`| swing${n} = ${c.swing >= 0 ? "{{increase}}" : "{{decrease}}"} ${Math.abs(c.swing * 100).toFixed(1)} [[percentage point|pp]]`);
    });
    L.push(`| map_caption = ${t("ib.mapCap")}`);
    L.push(`| title = ${ib.pres ? "President" : "Majority"}`, `| before_election = ${beforeName}`, `| before_party = ${beforeParty?.name ?? ""}`);
    L.push(`| after_election = ${winner ? (ib.pres ? winner.nominee : winner.leader || winner.party.name) : ""}`, `| after_party = ${winner?.party.name ?? ""}`, "}}");
    return L.join("\n");
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(wikitext());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const rows: { label: string; cell: (c: Column) => string; cls?: string; bold?: boolean }[] = ib.pres
    ? [
        { label: t("ib.nominee"), cell: (c) => c.nominee, cls: "link", bold: true },
        { label: t("ib.party"), cell: (c) => c.party.name, cls: "link" },
        { label: t("ib.home"), cell: (c) => c.home, cls: "link" },
        { label: t("ib.mate"), cell: (c) => c.mate, cls: "link", bold: true },
        { label: t("ib.ev"), cell: (c) => fmt(c.seats), cls: "ev", bold: true },
        { label: t("ib.states"), cell: (c) => c.carried },
        { label: t("ib.popular"), cell: (c) => fmt(Math.round(c.votes)), bold: true },
        { label: t("ib.pct"), cell: (c) => pct(c.share * 100, 1), bold: true },
        { label: t("ib.swing"), cell: (c) => (c.swing === null ? "" : delta(c.swing * 100, 1, (x) => num(x, 1))) },
      ]
    : [
        ...(leaders ? [{ label: t("ib.leader"), cell: (c: Column) => c.leader, cls: "link", bold: true }] : []),
        ...(leaderSeats ? [{ label: t("ib.leaderSeat"), cell: (c: Column) => c.leaderHome, cls: "link" }] : []),
        { label: t("ib.party"), cell: (c) => c.party.name, cls: "link" },
        { label: t("ib.seatsBefore"), cell: (c) => (c.seatsBefore === null ? "" : fmt(c.seatsBefore)) },
        { label: t("ib.seatsWon"), cell: (c) => fmt(c.seats), cls: "ev" },
        { label: t("ib.change"), cell: (c) => (c.seatsBefore === null ? "" : delta(c.seats - c.seatsBefore, 0, (x) => fmt(x))) },
        { label: t("ib.popular"), cell: (c) => fmt(Math.round(c.votes)) },
        { label: t("ib.pct"), cell: (c) => pct(c.share * 100, 1) },
        { label: t("ib.swing"), cell: (c) => (c.swing === null ? "" : delta(c.swing * 100, 1, (x) => num(x, 1))) },
      ];

  const pop = run.entities.reduce((a, e) => a + ((sim.defFor(e.id) ?? ENTITIES.find((d) => d.id === e.id))?.pop ?? 0), 0);
  const turnout = pop ? ib.total / pop : 0;
  const legend = (c: Column) => (ib.pres ? (c.nominee.trim().split(/\s+/).pop() ?? c.party.short) : c.party.short);

  return (
    <div className="ib-root" role="dialog" aria-modal="true" aria-label={t("ib.dialog")} onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="ib-panel">
        <div className="ib-titlebar" aria-hidden="true">
          <span>{t("ib.dialog")}</span>
          <button type="button" tabIndex={-1} className="pw-close" onClick={close}>
            <svg width="10" height="10" viewBox="0 0 10 10"><path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="#fff" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        </div>
        <div className="ib-tools">
          <label className="ib-title-edit">
            <span>{t("ib.titleLabel")}</span>
            <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="ib-themed">
            <input type="checkbox" checked={isThemed} onChange={flipThemed} />
            <span>{t("ib.themed")}</span>
          </label>
          <FlagControls />
          <button type="button" className="chip" onClick={copy}>{copied ? t("ib.copied") : t("ib.copy")}</button>
          <button type="button" className="chip" ref={closeBtn} onClick={close}>{t("ib.close")}</button>
        </div>
        <p className="ib-note">{t("ib.note")}</p>
        <div className={`wb-wrap${isThemed ? " themed" : ""}`}>
        <div className="wb-title" aria-hidden="true">{title}</div>
        <table className="wikibox">
          <caption className="wb-sr">{title}</caption>
          <colgroup>
            <col className="wb-lab" />
            {ib.cols.map((c) => (
              <col key={c.j} />
            ))}
          </colgroup>
          <tbody>
            <tr className="wb-flag">
              <td colSpan={ib.cols.length + 1}>
                <img src={flag} alt="" />
              </td>
            </tr>
            <tr className="wb-nav">
              <td colSpan={ib.cols.length + 1}>
                <div>
                  <span>← {year - step}</span>
                  <span>{dateText(electionDay(year), locale)}</span>
                  <i>{year + step} →</i>
                </div>
              </td>
            </tr>
            <tr className="wb-sum">
              <td colSpan={ib.cols.length + 1}>
                {ib.pres ? t("ib.ecLine", { n: run.totalSeats }) : t("ib.seatsLine", { n: run.totalSeats })}
                <br />
                {ib.pres ? t("ib.needEv", { m: run.majority }) : t("ib.needSeats", { m: run.majority })}
                <span className="wb-polls">{t("ib.polls")}</span>
              </td>
            </tr>
            <tr className="wb-turn">
              <th scope="row">{t("ib.turnout")}</th>
              <td colSpan={ib.cols.length}>{pct(turnout * 100, 1)}</td>
            </tr>
            <tr className="wb-pics">
              <td />
              {ib.cols.map((c) => (
                <td key={c.j}>
                  <span className="wb-pic">{ib.pres ? <Avatar party={c.party} role="pres" name={c.rawName || c.nominee} size={160} /> : c.leader ? <Avatar party={c.party} role="lead" name={c.rawLeader || c.leader} size={160} /> : <span className="wb-symframe"><Symbol party={c.party} className="wb-sym" /></span>}</span>
                  <i className="wb-bar" style={{ background: colorOf(c.party, false) }} />
                </td>
              ))}
            </tr>
            {rows.map((r) => (
              <tr key={r.label} className={r.cls}>
                <th scope="row">{r.label}</th>
                {ib.cols.map((c) => (
                  <td key={c.j} className={r.bold && c.j === ib.winnerJ ? "win" : undefined}>{r.cell(c)}</td>
                ))}
              </tr>
            ))}
            <tr className="wb-map">
              <td colSpan={ib.cols.length + 1}>
                <div className="wb-mapbox">
                  {regionOf(settings) === "usa" || regionOf(settings) === "legacy" ? (
                    editedUS(settings) ? <EditedInfoMap run={run} s={settings} themed={isThemed} /> : <InfoboxMap run={run} expanded={!!settings.expanded} themed={isThemed} />
                  ) : (
                    <WorldInfoMap run={run} s={settings} />
                  )}
                  <div className="wb-legend">
                    {ib.cols.map((c) => (
                      <span key={c.j}>
                        <i style={{ background: colorOf(c.party, false) }} />
                        {legend(c)}
                      </span>
                    ))}
                  </div>
                </div>
                <p>
                  {ib.pres
                    ? t("ib.mapCapPres", { list: ib.cols.map((c) => (c.mate ? `${legend(c)}/${c.mate.trim().split(/\s+/).pop()}` : legend(c))).join(", ") })
                    : t("ib.mapCap")}
                </p>
              </td>
            </tr>
            <tr className="wb-after">
              <td colSpan={ib.cols.length + 1}>
                <div className="wb-ba">
                  <div>
                    <span>{t(ib.pres ? "ib.beforePres" : "ib.before")}</span>
                    <b>{beforeName}</b>
                    {beforeParty && <small>{beforeParty.name}</small>}
                  </div>
                  <div>
                    <span>{t(ib.pres ? "ib.afterPres" : "ib.after")}</span>
                    <b>{winner ? (ib.pres ? winner.nominee : winner.leader || winner.party.name) : t(ib.pres ? "ib.toHouse" : "ib.none")}</b>
                    {winner && <small>{winner.party.name}</small>}
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );
}

/** The results on the world map (any map but the plain 50 states): each place in the colour of
 *  whoever carried it; land joined into another place (an edited map, a government template) takes
 *  that place's colour. */
function WorldInfoMap({ run, s }: { run: RunResult; s: Settings }) {
  const feats = useWorldGeo();
  const g = useGeo();
  /** the place of the results a place of the map is in */
  const holder = useMemo(() => {
    const byId = new Map(run.entities.map((e) => [e.id, e]));
    const bm = sim.borderMapFor(withTickets(s));
    const owner = new Map<string, string>();
    if (bm) for (const [holder, donors] of bm.donors) for (const d of donors) if (!byId.has(d)) owner.set(d, holder);
    // (another country's place joined into one: Cornwall into England)
    const eff = sim.effectiveBorders(withTickets(s));
    return (id: string) => byId.get(id) ?? byId.get(owner.get(id) ?? "") ?? (eff ? byId.get(expandedOwner(eff, id, "*") ?? "") : undefined);
  }, [run, s]);
  const fills = useMemo(
    () => (id: string) => {
      const e = holder(id);
      return e && e.plurality >= 0 ? colorOf(run.parties[e.plurality], false) : undefined;
    },
    [holder, run],
  );
  // Britain, Germany, Japan and South Korea by constituency, as the states are by district
  const split = useMemo(() => {
    const made = new Map<string, Split>();
    for (const e of run.entities) {
      const l = seatLand(e);
      if (l) made.set(e.id, { feats: l.feats, lines: l.lines, colours: e.districts!.map((d) => winColour(run, d.winner)) });
    }
    return made.size ? (id: string) => made.get(holder(id)?.id ?? "") : undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, holder, g.version]);
  const r = regionOf(s);
  const places = useMemo(() => (r === "custom" ? new Set(s.customPlaces ?? []) : undefined), [r, s.customPlaces]);
  const labels = useMemo(() => {
    const byId = new Map(run.entities.map((e) => [e.id, e]));
    return (id: string) => {
      const e = byId.get(id);
      return e && e.total > 0 && !split?.(id) ? String(e.total) : undefined;
    };
  }, [run, split]);
  // a country taller than it's wide gets a taller picture
  const h = useMemo(() => (feats && r !== "world" ? Math.round(Math.max(220, Math.min(380, 340 * tallness(r, feats, places)))) : 220), [feats, r, places]);
  return <MiniMap region={r} places={places} feats={feats} fills={fills} split={split} lines="#ffffff" labels={labels} w={340} h={h} sea="#ffffff" land="#e4e4e4" />;
}

/** an American map whose states were redrawn (by hand or by a template) */
function editedUS(s: Settings): boolean {
  const bm = sim.borderMapFor(withTickets(s));
  return !!bm && bm.changed.size > 0;
}

/** the plan a place's districts are drawn from, when they are the map's and each elects somebody */
function planOf(e: EntityResult) {
  if (!e.districts || !e.drawn || !e.planKey) return undefined;
  return getPlan(e.planKey) ?? sim.planByKey(e.planKey)?.plan;
}
/** a winner's colour on the infobox's maps, or grey */
const winColour = (run: RunResult, j: number | undefined) => (j !== undefined && j >= 0 ? colorOf(run.parties[j], false) : "#d5d5d5");
/** how wide the white lines are, in the picture's pixels: between districts, and between states */
const lineWidths = (run: RunResult): [number, number] => [run.entities.reduce((a, e) => a + (planOf(e) ? e.districts!.length : 0), 0) > 60 ? 0.5 : 0.8, 1.2];

/**
 * An edited American map in the infobox: each state as its counties and precincts now lie (the
 * flat map's land), in its winner's colour or its districts', white lines where two states meet
 * (traced on the drawn picture, so they follow precincts too), the electoral votes or seats on each
 * and called out at the side where a state is too small, Alaska and Hawaii inset.
 */
function EditedInfoMap({ run, s, themed: inTheme }: { run: RunResult; s: Settings; themed: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const th = useTheme();
  const g = useGeo();
  useEffect(() => {
    const c = ref.current;
    const eff = withTickets(s);
    const bm = sim.borderMapFor(eff);
    const data = geo;
    if (!c || !data || !bm) return;
    const land = holderLand(data, bm);
    if (!land.feats.length) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = 340, H = 220, padR = 26;
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    const x = c.getContext("2d");
    if (!x) return;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, W, H);
    const proj = geoAlbersUsa().fitExtent([[4, 4], [W - padR - 4, H - 4]], { type: "FeatureCollection", features: land.feats });
    // the map's own units are the same projection at 1300, centred on 487.5, 305
    const k = proj.scale() / 1300;
    const tx = proj.translate()[0] - 487.5 * k, ty = proj.translate()[1] - 305 * k;
    const [thin, thick] = lineWidths(run);
    const byId = new Map(run.entities.map((e) => [e.id, e]));
    const figures: Figure[] = [];
    const lines: { path: Path2D; within?: Path2D }[] = [];
    land.ids.forEach((id, i) => {
      const e = byId.get(id);
      const shape = new Path2D();
      geoPath(proj, openRings(shape))(land.feats[i]);
      let fill = winColour(run, e?.plurality);
      x.fillStyle = fill;
      x.fill(shape);
      const plan = e && planOf(e);
      const split = plan ? splitPlace(data, plan, (d) => winColour(run, e!.districts![d]?.winner)) : null;
      // a county shared with another state is in the plan whole: only this state's part of it is painted
      const within = split && bm.partial.get(id)?.length ? shape : undefined;
      const spot = e && e.total > 0 ? widest(flatBox(geoPath(proj).bounds(land.feats[i])), (m) => m.fill(shape)) : null;
      if (split) {
        x.save();
        if (within) x.clip(within);
        x.transform(k, 0, 0, k, tx, ty);
        for (const [colour, path] of split.fills) {
          x.fillStyle = colour;
          x.fill(path);
          if (spot && x.isPointInPath(path, spot.x * dpr, spot.y * dpr)) fill = colour;
        }
        x.restore();
        lines.push({ path: split.lines, within });
      }
      if (spot) figures.push({ n: e!.total, ...spot, fill });
    });
    x.strokeStyle = "#ffffff";
    x.lineJoin = "round";
    x.save();
    x.clip(besideFigures(W, H, figures), "evenodd");
    x.lineWidth = thin / k;
    for (const l of lines) {
      x.save();
      if (l.within) x.clip(l.within);
      x.transform(k, 0, 0, k, tx, ty);
      x.stroke(l.path);
      x.restore();
    }
    x.restore();
    // the lines between states, traced where their colours meet
    x.lineWidth = thick;
    x.beginPath();
    for (const line of borderLines(land.feats, proj, W, H, 2)) {
      for (let j = 0; j < line.length; j += 2) (j ? x.lineTo(line[j], line[j + 1]) : x.moveTo(line[j], line[j + 1]));
    }
    x.stroke();
    drawFigures(x, W, H, figures);
  }, [run, s, g, inTheme, th]);
  return <canvas ref={ref} className="wb-canvas" aria-hidden="true" />;
}
const flatBox = ([[x0, y0], [x1, y1]]: [[number, number], [number, number]]): [number, number, number, number] => [x0, y0, x1, y1];

/** The results as a real map: each place filled with the colour of whoever carried it, or of its
 *  districts' winners where each district elects somebody. */
function InfoboxMap({ run, expanded, themed: inTheme }: { run: RunResult; expanded: boolean; themed: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const th = useTheme();
  const g = useGeo();
  useEffect(() => {
    const c = ref.current;
    const data = geo;
    if (!c || !data) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = 340;
    const H = expanded ? 230 : 210;
    const padR = 26;
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    const x = c.getContext("2d");
    if (!x) return;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, W, H);
    const { s, ox, oy } = fitFrame(W - padR, H, expanded);
    x.setTransform(s * dpr, 0, 0, s * dpr, ox * dpr, oy * dpr);
    const [thin, thick] = lineWidths(run);
    const figures: Figure[] = [];
    const ak = expanded ? akMove(data) : null;
    const hi = expanded ? hiMove(data) : null;
    // Alaska and Hawaii move into their boxes on the expanded map (unless an edit changed them)
    const placed = (id: string, p: Path2D) => (id === "AK" && ak && plainPlace("AK") ? movePath(p, ak) : id === "HI" && hi && plainPlace("HI") ? movePath(p, hi) : p);
    const extra = (id: string) => (expanded ? EXP_BY_ID.get(id) : undefined);
    const lines: Path2D[] = [];
    for (const e of run.entities) {
      const shape = extra(e.id)?.path ?? placeShape(e.id, expanded);
      if (!shape) continue;
      let fill = winColour(run, e.plurality);
      x.fillStyle = fill;
      x.fill(shape);
      const box = placeBox(e.id, expanded);
      const at = box && e.total > 0 ? ([ox + box[0] * s, oy + box[1] * s, ox + box[2] * s, oy + box[3] * s] as const) : null;
      const spot = at && (widest(at, (m) => {
        m.transform(s, 0, 0, s, ox, oy);
        m.fill(shape);
      }) ?? { x: (at[0] + at[2]) / 2, y: (at[1] + at[3]) / 2, d: 0 });
      const plan = onMap(e.id) ? planOf(e) : undefined;
      const split = plan ? splitPlace(data, plan, (d) => winColour(run, e.districts![d]?.winner)) : null;
      if (split) {
        for (const [colour, path] of split.fills) {
          const p = placed(e.id, path);
          x.fillStyle = colour;
          x.fill(p);
          if (spot && x.isPointInPath(p, spot.x * dpr, spot.y * dpr)) fill = colour;
        }
        lines.push(placed(e.id, split.lines));
      }
      if (spot) figures.push({ n: e.total, ...spot, fill });
    }
    x.strokeStyle = "#ffffff";
    x.lineJoin = "round";
    x.save();
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clip(besideFigures(W, H, figures), "evenodd");
    x.transform(s, 0, 0, s, ox, oy);
    x.lineWidth = thin / s;
    for (const l of lines) x.stroke(l);
    x.restore();
    // where two states meet, not round the coast: a white line there wore the small islands away
    x.lineWidth = thick / s;
    x.stroke((expanded ? meshesWithoutAlaska(data) : meshes(data)).states);
    if (expanded) for (const e of run.entities) if (extra(e.id)) x.stroke(extra(e.id)!.path);
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawFigures(x, W, H, figures);
  }, [run, expanded, g, inTheme, th]);
  return <canvas ref={ref} className="wb-canvas" aria-hidden="true" />;
}
