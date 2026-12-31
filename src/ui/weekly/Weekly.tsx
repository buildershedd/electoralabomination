// Weekly Elections: this week's tickets, your vote and the polls. No count is ever on this page before the
// polls close: the server doesn't send one.
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { DISTRICTS, initials, STATE_IDS } from "../../engine/weekly.ts";
import { BUILTIN_PARTIES, ENTITIES } from "../../data/base.ts";
import { adminCall, castVote, closeWeekly, getMe, getState, reportCandidate, useWeeklyOpen, weeklyUrl, type PublicState, type VoteError, type Where } from "../../state/weekly.ts";
import { lang, localParty, placeName, t, type Key } from "../../i18n/core.ts";
import { useInertBehind } from "../inertBehind.ts";
import { Count } from "./Count.tsx";
import { Announce, Banners } from "./Campaign.tsx";

export function WeeklyLayer() {
  return useWeeklyOpen() ? <Weekly /> : null;
}

const NAMES = new Map(ENTITIES.map((e) => [e.id, e.name]));
export const place = (id: string) => placeName(id, NAMES.get(id) ?? id);
/** a built-in party's name in the player's language; any other as it was registered */
export const partyName = (id: string, name: string) => {
  const own = BUILTIN_PARTIES.find((p) => p.id === id);
  return own ? localParty({ ...own, name }).name : name;
};
/** a time, in the player's own zone and language */
const when = (at: number) => new Intl.DateTimeFormat(lang().locale, { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(at));
const REFUSED: Record<VoteError, Key> = { closed: "wk.errClosed", voted: "wk.voted", address: "wk.errAddress", bad: "wk.errOther", state: "wk.pickState", district: "wk.pickDistrict" };
/** how often the page looks again while open */
const AGAIN = 30_000;
type Me = Where & { voted: boolean; registered: boolean };

function Weekly() {
  const [state, setState] = useState<PublicState | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [failed, setFailed] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const load = useCallback(() => {
    Promise.all([getState(), getMe()]).then(
      ([s, m]) => (setState(s), setMe(m), setFailed(false)),
      () => setFailed(true),
    );
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(load, AGAIN);
    return () => clearInterval(timer);
  }, [load]);
  // (before the focus moves in: effects run in order, and undone in order, so the focus can go back)
  useInertBehind(page);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    back.current?.focus();
    // (the broadcast, open over this page, takes Escape first)
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && closeWeekly();
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("keydown", esc);
      from?.focus?.();
    };
  }, []);
  const line = !state
    ? ""
    : state.phase === "soon"
      ? t("wk.soon", { when: when(state.until) })
      : state.phase === "general"
        ? t("wk.closes", { when: when(state.until) })
        : state.phase === "announce"
          ? t("wk.announce", { when: when(state.until) })
          : state.phase === "primaries"
            ? t("wk.primaries", { when: when(state.until) })
            : t(state.phase === "primaryNight" ? "wk.primaryNight" : "wk.night");
  return (
    <div ref={page} className="daily weekly" role="dialog" aria-modal="true" aria-labelledby="weekly-title">
      <div className="daily-in">
        <header className="daily-head">
          <button ref={back} type="button" className="btn" onClick={closeWeekly}>{t("menu.back")}</button>
          <h1 id="weekly-title">{t("wk.title")}</h1>
          <p>{line}</p>
        </header>
        {state && <Banners week={state.week} candidates={state.phase === "announce" || state.phase === "primaries" ? state.candidates : []} />}
        {!state ? (
          <div role="status">
            <p>{t(failed ? "wk.offline" : "wk.loading")}</p>
            {failed && <button type="button" className="btn" onClick={load}>{t("wk.retry")}</button>}
          </div>
        ) : (
          <>
            {(state.phase === "generalNight" || state.phase === "announce" || state.phase === "primaries" || state.phase === "primaryNight") && <Count />}
            {state.phase === "announce" && me && <Announce registered={me.registered} done={load} />}
            <Ballot state={state} me={me} voted={() => setMe((m) => (m ? { ...m, voted: true } : m))} />
            {(state.phase === "general" || state.phase === "primaries") && <Polls state={state} />}
          </>
        )}
        {typeof location !== "undefined" && new URLSearchParams(location.search).get("weekly") === "admin" && <Admin changed={load} />}
      </div>
    </div>
  );
}

function Ballot({ state, me, voted }: { state: PublicState; me: Me | null; voted: () => void }) {
  const [choice, setChoice] = useState("");
  const [picked, setPicked] = useState("");
  const [district, setDistrict] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Key | null>(null);
  const [reported, setReported] = useState<ReadonlySet<string>>(new Set());
  const primary = state.phase === "primaries";
  const voting = state.phase === "general" || primary;
  const open = voting && !!me && !me.voted;
  // (a primary counts someone abroad as abroad; the general has them choose a state)
  const away = primary && !!me?.abroad;
  const mine = me?.state ?? (away ? "abroad" : picked);
  const seats = primary ? 0 : (DISTRICTS[mine] ?? 0);
  // the primaries are read party by party
  const parties = [...new Set(state.candidates.map((c) => c.party))];
  const groups = primary || state.phase === "announce" ? parties.map((p) => state.candidates.filter((c) => c.party === p)) : [state.candidates];
  const cast = (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    castVote(choice, away ? null : mine || null, seats ? Number(district) : null)
      .then((r) => (r.ok || r.error === "voted" ? voted() : setError(REFUSED[r.error ?? "bad"])), () => setError("wk.errOther"))
      .finally(() => setBusy(false));
  };
  // (once the polls have closed the count is the page)
  if (!state.candidates.length || state.phase === "generalNight") return null;
  return (
    <form onSubmit={cast}>
      <h2 id="weekly-tickets">{t(primary || state.phase === "announce" ? "wk.candidates" : "wk.tickets")}</h2>
      <div role={open ? "radiogroup" : undefined} aria-labelledby={open ? "weekly-tickets" : undefined}>
      {groups.map((group) => (
      <div key={group[0].party}>
      {groups.length > 1 && <h3>{partyName(group[0].party, group[0].partyName)}</h3>}
      <ul className="wk-list">
        {group.map((c) => (
          <li key={c.id} className={choice === c.id ? "on" : ""} style={{ ["--party" as string]: c.color }}>
            <label className="wk-row">
              {open && <input type="radio" name="weekly-choice" value={c.id} checked={choice === c.id} onChange={() => setChoice(c.id)} />}
              <span className="wk-faces">
                {c.pic ? <img src={weeklyUrl(c.pic)} alt="" width={56} height={56} /> : <i className="wk-blank" aria-hidden="true">{initials(c.name, c.partyShort)}</i>}
                {c.mate?.pic && <img className="wk-mate" src={weeklyUrl(c.mate.pic)} alt="" width={36} height={36} />}
              </span>
              <span className="wk-who">
                <strong>{c.name}</strong>
                {c.mate && <span>{t("wk.with", { name: c.mate.name })}</span>}
                <span className="wk-party">
                  {c.symbol && <i className="wk-sym" aria-hidden="true" style={{ WebkitMaskImage: `url("${weeklyUrl(c.symbol)}")`, maskImage: `url("${weeklyUrl(c.symbol)}")` }} />}
                  {partyName(c.party, c.partyName)}
                </span>
                <span>{place(c.home)}</span>
              </span>
            </label>
            {(c.bio || c.policies) && (
              <details>
                <summary>{t("wk.about")}</summary>
                {c.bio && <p>{c.bio}</p>}
                {c.policies && <p>{c.policies}</p>}
              </details>
            )}
            <button type="button" className="wk-report" disabled={reported.has(c.id)} aria-label={`${t("wk.report")}: ${c.name}`} onClick={() => void reportCandidate(c.id).then((r) => r.ok && setReported((s) => new Set(s).add(c.id)), () => setError("wk.offline"))}>
              {t(reported.has(c.id) ? "wk.reported" : "wk.report")}
            </button>
          </li>
        ))}
      </ul>
      </div>
      ))}
      </div>
      {voting && me?.voted && <p className="daily-done" role="status">{t(primary ? "wk.votedPrimary" : "wk.voted")}</p>}
      {open && (
        <div className="daily-picks">
          {me.state || away ? (
            <p>{t("wk.from", { place: away ? t("wk.abroad") : place(me.state!) })}</p>
          ) : (
            <label>
              {t("wk.pickState")}
              <select value={picked} onChange={(e) => (setPicked(e.target.value), setDistrict(""))} required>
                <option value="">—</option>
                {[...STATE_IDS].sort((a, b) => place(a).localeCompare(place(b), lang().locale)).map((id) => (
                  <option key={id} value={id}>{place(id)}</option>
                ))}
              </select>
            </label>
          )}
          {seats > 0 && (
            <label>
              {t("wk.pickDistrict")}
              <select value={district} onChange={(e) => setDistrict(e.target.value)} required>
                <option value="">—</option>
                {Array.from({ length: seats }, (_, i) => (
                  <option key={i} value={i + 1}>{t("sp.districtOf", { n: i + 1, m: seats })}</option>
                ))}
              </select>
            </label>
          )}
          <p>{t("wk.once")}</p>
          <div className="ed-actions">
            <button type="submit" className="btn primary" disabled={busy || !choice || !mine || (seats > 0 && !district)}>{t("wk.vote")}</button>
          </div>
        </div>
      )}
      {error && <p role="alert">{t(error)}</p>}
    </form>
  );
}

/** the last few polls; in the primaries, each party's latest */
function newest(state: PublicState) {
  if (state.phase !== "primaries") return state.polls.slice(0, 4);
  const seen = new Set<string>();
  return state.polls.filter((p) => {
    const party = state.candidates.find((c) => c.id in p.shares)?.party ?? "";
    return party && !seen.has(party) && !!seen.add(party);
  });
}

function Polls({ state }: { state: PublicState }) {
  const by = new Map(state.candidates.map((c) => [c.id, c]));
  return (
    <section>
      <h2>{t("wk.polls")}</h2>
      {!state.polls.length && <p>{t("wk.noPolls")}</p>}
      {newest(state).map((p) => (
        <div key={`${p.at}|${Object.keys(p.shares).join()}`} className="wk-poll">
          <h3>{p.pollster}</h3>
          <p>{when(p.at)}<br />{t("wk.moe", { n: p.sample, m: p.moe })}</p>
          <ul>
            {Object.entries(p.shares)
              .filter(([id]) => by.has(id))
              .sort((a, b) => b[1] - a[1])
              .map(([id, share]) => (
                <li key={id} style={{ ["--party" as string]: by.get(id)!.color }}>
                  <span>{by.get(id)!.name}</span>
                  <b>{share}%</b>
                  <span className="daily-bar" aria-hidden="true"><i style={{ width: `${share}%`, background: "var(--party)" }} /></span>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** the owner's: opened with ?weekly=admin, in English like the server's own logs */
function Admin({ changed }: { changed: () => void }) {
  const [password, setPassword] = useState("");
  const [list, setList] = useState<Awaited<ReturnType<typeof adminCall>>["candidates"] | null>(null);
  const [message, setMessage] = useState("");
  const send = (action: "list" | "remove" | "restore", id?: string) =>
    void adminCall(password, action, id).then(
      (r) => (setList(r.candidates), setMessage(""), changed()),
      () => setMessage("Wrong password, or the server can't be reached."),
    );
  return (
    <section lang="en">
      <h2>Manage candidates</h2>
      <form className="daily-picks" onSubmit={(e) => (e.preventDefault(), send("list"))}>
        <label>
          Password <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <div className="ed-actions"><button type="submit" className="btn">Show this week's candidates</button></div>
      </form>
      {message && <p role="alert">{message}</p>}
      <ul className="wk-admin">
        {list?.map((c) => (
          <li key={c.id}>
            {c.name} ({c.party}), reports: {c.reports}{" "}
            <button type="button" className="btn" onClick={() => send(c.removed ? "restore" : "remove", c.id)}>{c.removed ? "Restore" : "Remove"}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
