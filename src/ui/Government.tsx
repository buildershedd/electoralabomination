// Who governs a House nobody won: the government that forms by itself, and the talks the player can lead
// instead (engine/government.ts has the rules of both).
import { useContext, useId, useState, useSyncExternalStore } from "react";
import type { Vec3 } from "../engine/types.ts";
import { able as canGovern, answerTo, cabinetFrom, leaderPosts, openingOffer, POSTS, ROUNDS, sharePosts, type Answer, type Government, type Offer } from "../engine/government.ts";
import { t, ucfirst } from "../i18n/core.ts";
import { RunCtx } from "./context.ts";
import { cssColor, fmt, ideologicalOrder, num, plural } from "./util.ts";
import { agree, agreedOn, governmentChanges, governmentLine, governmentOf, shorts, watchGovernment } from "../state/government.ts";
import { AXES } from "./Parties.tsx";
import { Tip } from "./Tip.tsx";

/** the House's government; null for the other chambers, and while a count is still coming in */
export function useGovernment(): Government | null {
  const { run, settings, live } = useContext(RunCtx);
  useSyncExternalStore(watchGovernment, governmentChanges, governmentChanges);
  return settings.chamber === "house" && !live && run.totals.some((v) => v > 0) ? governmentOf(run) : null;
}

export default function GovernmentPanel() {
  const { run } = useContext(RunCtx);
  const g = useGovernment();
  const [talks, setTalks] = useState(false);
  // while the player leads the talks, only a government they agreed on is shown
  const shown = !talks || (g && agreedOn(run));
  if (!g) return null;
  return (
    <section className="coalition gov" aria-labelledby="gov-title">
      <h2 id="gov-title">{t("gov.title")}</h2>
      {g.kind === "alone" ? (
        <p className="co-verdict">{t("co.single", { party: ucfirst(plural(run.parties[g.lead])) })}</p>
      ) : (
        <>
          {shown && (
            <p className="co-verdict" aria-live="polite">
              <b>{governmentLine(run, g)}</b> {g.support.length > 0 && t("gov.support", { list: shorts(run, g.support) })}{" "}
              {g.kind !== "none" && g.failed.length > 0 && t("gov.failed", { list: shorts(run, g.failed) })}
            </p>
          )}
          {shown && g.members.length > 1 && (
            <ul className="gov-cabinet">
              {g.members.map((j, i) => (
                <li key={j}>
                  <span className="sw" style={{ background: cssColor(run.parties[j]) }} aria-hidden="true" />
                  {run.parties[j].name} <b>{t("gov.posts", { n: g.posts[i] })}</b>
                </li>
              ))}
            </ul>
          )}
          {!talks && (
            <button type="button" className="ib-btn" onClick={() => setTalks(true)}>
              <Tip text={t("neg.note", { n: POSTS, r: ROUNDS })}>{t("neg.button")}</Tip>
            </button>
          )}
        </>
      )}
      {talks && g.kind !== "alone" && <Talks key={run.totals.join()} close={() => setTalks(false)} />}
    </section>
  );
}

function Talks({ close }: { close: () => void }) {
  const { run } = useContext(RunCtx);
  const id = useId();
  const { parties, totals, majority } = run;
  const able = ideologicalOrder(parties).filter((j) => totals[j] > 0 && canGovern(parties[j]));
  const largest = able.reduce((a, j) => (totals[j] > totals[a] ? j : a), able[0]);
  const [offer, setOffer] = useState<Offer>(() => openingOffer(largest, parties, totals, majority));
  const [left, setLeft] = useState(ROUNDS);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [end, setEnd] = useState<"" | "done" | "short" | "fail">("");
  const over = end === "done" || end === "fail";
  const begin = (lead: number) => {
    agree(run, null);
    setOffer(openingOffer(lead, parties, totals, majority));
    setLeft(ROUNDS);
    setAnswers([]);
    setEnd("");
  };
  const change = (o: Partial<Offer>) => {
    setOffer({ ...offer, ...o });
    setEnd("");
  };
  /** a new list of partners shares the posts out afresh, by seats */
  const invite = (j: number) => {
    const partners = offer.posts.has(j) ? [...offer.posts.keys()].filter((k) => k !== j) : [...offer.posts.keys(), j];
    const share = sharePosts([offer.lead, ...partners].map((k) => totals[k]));
    setAnswers(answers.filter((a) => a.party !== j));
    change({ posts: new Map(partners.map((k, i) => [k, share[i + 1]])) });
  };
  const give = (j: number, d: number) => change({ posts: new Map(offer.posts).set(j, offer.posts.get(j)! + d) });
  const steer = (k: number, v: number) => change({ programme: offer.programme.map((x, i) => (i === k ? v : x)) as Vec3 });
  const send = () => {
    const said = [offer.lead, ...offer.posts.keys()].map((j) => answerTo(offer, j, parties, totals));
    const cabinet = said.every((a) => a.yes) ? cabinetFrom(offer, parties, totals, majority) : null;
    setAnswers(said);
    setLeft(left - 1);
    if (cabinet) {
      agree(run, cabinet);
      setEnd("done");
    } else if (left <= 1) setEnd("fail");
    else setEnd(said.every((a) => a.yes) ? "short" : "");
  };
  const says = (a: Answer) => {
    if (a.yes) return t("neg.yes");
    if (a.why === "with") return t("neg.with", { party: parties[a.other].name });
    if (a.why === "posts") return t("neg.more", { n: a.more });
    const x = AXES[a.axis];
    return t("neg.toward", { way: `${t(x.name)}, ${t(a.dir > 0 ? x.hi : x.lo)}` });
  };
  const spare = leaderPosts(offer);
  const seats = totals[offer.lead] + [...offer.posts.keys()].reduce((a, j) => a + totals[j], 0);
  const row = (j: number) => {
    const p = parties[j];
    const lead = j === offer.lead;
    const inn = lead || offer.posts.has(j);
    const posts = lead ? spare : offer.posts.get(j) ?? 0;
    const said = answers.find((a) => a.party === j);
    return (
      <li key={j} className={inn ? "in" : ""}>
        <button type="button" className="co-chip" aria-pressed={inn} disabled={lead || over} onClick={() => invite(j)}>
          <span className="sw" style={{ background: cssColor(p) }} aria-hidden="true" />
          {p.short} <b>{fmt(totals[j])}</b>
        </button>
        {inn && (
          <span className="neg-posts">
            {!lead && <button type="button" className="chip" aria-label={`${p.short} −1`} disabled={over || posts <= 1} onClick={() => give(j, -1)}>−</button>}
            <span>{t("gov.posts", { n: posts })}</span>
            {!lead && <button type="button" className="chip" aria-label={`${p.short} +1`} disabled={over || spare <= 1} onClick={() => give(j, 1)}>+</button>}
          </span>
        )}
        {inn && said && <span className={`neg-says${said.yes ? " yes" : ""}`}>{says(said)}</span>}
      </li>
    );
  };
  return (
    <div className="neg" role="group" aria-label={t("neg.button")}>
      <label className="neg-lead">
        <span>{t("neg.lead")}</span>
        <select value={offer.lead} onChange={(e) => begin(Number(e.target.value))}>
          {able.map((j) => (
            <option key={j} value={j}>{parties[j].name}</option>
          ))}
        </select>
      </label>
      <ul className="neg-parties">{[offer.lead, ...able.filter((j) => j !== offer.lead)].map(row)}</ul>
      <p className="co-verdict">
        <b>{t("co.seats", { n: seats })}</b>: {seats >= majority ? t("co.enough", { x: seats - majority }) : t("co.short", { x: majority - seats })}
      </p>
      <h3>{t("neg.programme")}</h3>
      {AXES.map((a) => (
        <div className="ed-row" key={a.k}>
          <label htmlFor={`${id}${a.k}`}>{t(a.name)}</label>
          <div className="axis">
            <input id={`${id}${a.k}`} type="range" min={-3} max={3} step={0.25} disabled={over} value={offer.programme[a.k]} aria-valuetext={t("axis.valuetext", { v: num(offer.programme[a.k], 2), lo: t(a.lo), hi: t(a.hi) })} onChange={(e) => steer(a.k, Number(e.target.value))} />
            <span className="axis-ends" aria-hidden="true">
              <span>{t(a.lo)}</span>
              <span>{t(a.hi)}</span>
            </span>
          </div>
        </div>
      ))}
      <div className="neg-go">
        {over ? (
          <button type="button" className="ib-btn" onClick={() => begin(offer.lead)}>{t("live.restart")}</button>
        ) : (
          <button type="button" className="ib-btn" onClick={send}>{t("neg.offer", { n: left })}</button>
        )}
        <button type="button" className="chip" onClick={close}>{t("ib.close")}</button>
        <span className="neg-end" aria-live="polite">{end && t(end === "done" ? "neg.done" : end === "short" ? "neg.short" : "neg.fail")}</span>
      </div>
    </div>
  );
}
