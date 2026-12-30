// Template elections: a button that opens a gallery of real elections (their candidates and
// parties), each pictured by a map of its result. Picking one sets the map, the chamber, the
// parties and (for an American one) the tickets and census of that year.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ENTITIES } from "../data/base.ts";
import { decadeOf } from "../data/decades.ts";
import { US_RESULTS } from "../data/usResults.ts";
import { eraParties, GENERAL_ELECTIONS, PRES_TEMPLATES, templateSettings } from "../data/eras.ts";
import { houseVote } from "../data/houseVotes.ts";
import { FOREIGN_ELECTIONS as FOREIGN } from "../data/foreignElections.ts";
import { isoOf, regionOf, setCustomPlaces, type Region } from "../data/regions.ts";
import { TEMPLATES } from "../data/templates.ts";
import { carryPreset } from "../engine/defaults.ts";
import type { Settings } from "../engine/types.ts";
import { t, type Key } from "../i18n/core.ts";
import { useWorldGeo } from "../state/geostore.ts";
import { useTheme } from "../state/prefs.ts";
import { update } from "../state/store.ts";
import { chooseElection, chooseRegion } from "./Ballot.tsx";
import { openPrimary } from "./Primary.tsx";
import { PRIMARY_FIELDS } from "../data/primaries.ts";
import { PRIMARY_RESULTS } from "../data/primaryResults.ts";
import { MiniMap } from "./MiniMap.tsx";
import { applyPartyTemplate } from "./Parties.tsx";
import { RIB_ICON } from "./Ribbon.tsx";
import { createPortal } from "react-dom";
import { Noted } from "./Tip.tsx";
import { Ico } from "./Ico.tsx";
import { usePopFocus } from "./popFocus.ts";

const ALL_IDS = ENTITIES.filter((e) => e.kind === "state" || e.kind === "expanded").map((e) => e.id);

export interface ElectionEntry {
  key: string;
  title: string;
  sub: string;
  year: number;
  region: Region | "custom";
  places?: ReadonlySet<string>;
  fills: (id: string) => string | undefined;
  apply: () => void;
  on: (s: Settings) => boolean;
}

const surname = (n: string) => n.split(" ").filter((w) => !/^(Jr\.|[A-Z]\.)$/.test(w)).pop() ?? n;

/** every template election, newest first */
export function electionEntries(): ElectionEntry[] {
  const out: ElectionEntry[] = [];
  for (const x of PRES_TEMPLATES) {
    const res = US_RESULTS[String(x.year)] ?? {};
    const parties = eraParties(decadeOf(x.decade).id, x.year);
    const color = (id: string) => parties.find((p) => p.id === id)?.color;
    const third = Object.keys(x.tickets).find((id) => id !== "D" && id !== "R");
    out.push({
      key: `us${x.year}`,
      title: t("eg.us", { year: String(x.year) }),
      sub: Object.values(x.tickets).slice(0, 3).map((k) => surname(k.pres.name)).join(", "),
      year: x.year,
      region: "usa",
      fills: (id) => {
        const r = res[id];
        if (!r) return undefined;
        const top = Object.keys(r).filter((id) => id !== "v").reduce((a, b) => (r[b] > r[a] ? b : a));
        return color(top) ?? (third ? color(third) : undefined);
      },
      apply: () => {
        chooseRegion("usa");
        chooseElection(x.year);
      },
      on: (s) => s.year === x.year,
    });
  }
  for (const f of PRIMARY_FIELDS) {
    // each state in the colour of who carried it
    const carried = (id: string) => {
      const sh = PRIMARY_RESULTS[f.id][id]?.sh;
      return sh ? f.candidates[sh.indexOf(Math.max(...sh))]?.color : undefined;
    };
    out.push({
      key: `pri${f.id}`,
      title: t("pri.title", { year: String(f.year), contest: t(f.party === "D" ? "pri.d" : "pri.r") }),
      sub: f.candidates.filter((c) => !c.others).slice(0, 3).map((c) => surname(c.name)).join(", "),
      year: f.year,
      region: "usa",
      fills: carried,
      apply: () => openPrimary(f.id),
      on: (s) => s.primary?.field === f.id,
    });
  }
  for (const year of GENERAL_ELECTIONS) {
    const parties = templateSettings(year)?.parties ?? eraParties("2020");
    const color = (id: string) => parties.find((p) => p.id === id)?.color;
    out.push({
      key: `us${year}`,
      title: t("eg.usg", { year: String(year) }),
      sub: t("chamber.house"),
      year,
      region: "usa",
      fills: (id) => {
        const h = houseVote(year, id);
        if (!h) return undefined;
        return h[0] >= h[1] ? color("D") : color("R");
      },
      apply: () => {
        chooseRegion("usa");
        chooseElection(year);
      },
      on: (s) => s.year === year,
    });
  }
  for (const tpl of TEMPLATES) {
    const f = FOREIGN[tpl.id];
    if (!f) continue;
    const places = new Set(ALL_IDS.filter((id) => isoOf(id) === f.iso));
    const win = tpl.parties.find((p) => p.id === f.winner)?.color ?? tpl.parties[0]?.color;
    const country = t(`tpl.${tpl.id}` as Key).replace(/\s*\(.*\)\s*$/, "");
    out.push({
      key: tpl.id,
      title: t("eg.tpl", { year: String(f.year), country }),
      sub: tpl.parties.slice(0, 3).map((p) => p.short).join(", "),
      year: f.year,
      region: f.region ?? "custom",
      places: f.region ? undefined : places,
      fills: () => win,
      apply: () => {
        if (f.region) chooseRegion(f.region);
        else {
          const ids = [...places];
          setCustomPlaces(ids);
          update((st) => ({ region: "custom", expanded: true, customPlaces: ids, houseSize: carryPreset(st.houseSize, regionOf(st), "custom", st.decade, st.decade) }));
        }
        update(() => ({ chamber: "house", year: undefined, decade: undefined, gov: undefined }));
        applyPartyTemplate(tpl.id);
      },
      on: (s) => s.template === tpl.id,
    });
  }
  return out.sort((a, b) => b.year - a.year);
}

export default function ElectionGallery({ s, id = "past-election" }: { s: Settings; id?: string }) {
  const feats = useWorldGeo();
  const list = useMemo(electionEntries, []);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const cur = list.find((e) => e.on(s));
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      const t = e.target as Node;
      if (box.current?.contains(t) || pop.current?.contains(t)) return;
      setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  // the ribbon clips anything that hangs out of its band, so the gallery is drawn on the page
  useLayoutEffect(() => {
    if (!open) return;
    const el = pop.current;
    const anchor = box.current;
    if (!el || !anchor) return;
    const place = () => {
      const b = anchor.getBoundingClientRect();
      const w = Math.min(980, window.innerWidth - 16);
      el.style.top = `${Math.round(b.bottom + 2)}px`;
      el.style.left = `${Math.round(Math.max(8, Math.min(b.left, window.innerWidth - w - 8)))}px`;
      el.style.width = `${Math.round(w)}px`;
      el.style.maxHeight = `${Math.max(140, Math.round(window.innerHeight - b.bottom - 12))}px`;
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);
  const shut = useCallback(() => setOpen(false), []);
  usePopFocus(open, pop, box, shut, ".eg-card.on");
  const th = useTheme();
  const rib = th.ballot === "ribbon";
  return (
    <div className="tpl-row past-row eg" ref={box}>
      <button type="button" id={id} className={rib ? "rib-large eg-btn" : "btn eg-btn"} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)}>
        {rib ? RIB_ICON.elections(32) : <Ico n="elections" />}
        <span>{t("eg.button")}</span>
        {cur && <b>{cur.title}</b>}
        <span aria-hidden="true">▾</span>
      </button>
      {open && createPortal(
        <div className="eg-pop" ref={pop} role="dialog" aria-label={t("eg.button")} style={{ position: "fixed", zIndex: 80, right: "auto" }}>
          <div className="eg-grid">
            {list.map((e) => (
              <Noted
                key={e.key}
                tip={e.sub}
                className={`eg-card${cur === e ? " on" : ""}`}
                aria-pressed={cur === e}
                onClick={() => {
                  e.apply();
                  setOpen(false);
                }}
              >
                <MiniMap region={e.region} places={e.places} feats={feats} fills={e.fills} w={168} h={100} />
                <b>{e.title}</b>
              </Noted>
            ))}
          </div>
          {cur && (
            <button type="button" className="btn eg-none" onClick={() => { if (s.template) applyPartyTemplate("us"); else chooseElection(null); setOpen(false); }}>
              {t("pe.none")}
            </button>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
