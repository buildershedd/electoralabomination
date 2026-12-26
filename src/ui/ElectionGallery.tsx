// Template elections: a button that opens a gallery of real elections (their candidates and
// parties), each pictured by a map of its result. Picking one sets the map, the chamber, the
// parties and (for an American one) the tickets and census of that year.
import { useEffect, useMemo, useRef, useState } from "react";
import { ENTITIES } from "../data/base.ts";
import { decadeOf } from "../data/decades.ts";
import { US_RESULTS } from "../data/usResults.ts";
import { eraParties, PRES_TEMPLATES } from "../data/eras.ts";
import { isoOf, regionOf, setCustomPlaces, type Region } from "../data/regions.ts";
import { TEMPLATES } from "../data/templates.ts";
import { carryPreset } from "../engine/defaults.ts";
import type { Settings } from "../engine/types.ts";
import { t, type Key } from "../i18n/core.ts";
import { useWorldGeo } from "../state/geostore.ts";
import { useTheme } from "../state/prefs.ts";
import { update } from "../state/store.ts";
import { chooseElection, chooseRegion } from "./Ballot.tsx";
import { MiniMap } from "./MiniMap.tsx";
import { applyPartyTemplate } from "./Parties.tsx";
import { RIB_ICON } from "./Ribbon.tsx";
import { Noted } from "./Tip.tsx";
import { Ico } from "./Ico.tsx";

const ALL_IDS = ENTITIES.filter((e) => e.kind === "state" || e.kind === "expanded").map((e) => e.id);

/** the elections behind the party templates: year, country, region (or the country's places), winner */
const FOREIGN: Record<string, { year: number; iso: string; region?: Region; winner: string }> = {
  uk: { year: 2024, iso: "GBR", region: "uk", winner: "uk-lab" },
  de: { year: 2025, iso: "DEU", region: "de", winner: "de-cdu" },
  jp: { year: 2024, iso: "JPN", winner: "jp-ldp" },
  kr: { year: 2024, iso: "KOR", winner: "kr-dpk" },
  il: { year: 2022, iso: "ISR", winner: "il-likud" },
  ru: { year: 2021, iso: "RUS", winner: "ru-ur" },
  au: { year: 2025, iso: "AUS", winner: "au-alp" },
  fr: { year: 2024, iso: "FRA", winner: "fr-nfp" },
  ca: { year: 2025, iso: "CAN", winner: "ca-lpc" },
  es26: { year: 2026, iso: "ESP", winner: "es-pp" },
  weimar: { year: 1932, iso: "DEU", region: "de", winner: "wm-nsdap" },
  it24: { year: 1924, iso: "ITA", winner: "it-ln" },
};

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
  const cur = list.find((e) => e.on(s));
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const aero = useTheme().id === "aero";
  return (
    <div className="tpl-row past-row eg" ref={box}>
      <button type="button" id={id} className={aero ? "rib-large eg-btn" : "btn eg-btn"} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)}>
        {aero ? RIB_ICON.elections(32) : <Ico n="elections" />}
        <span>{t("eg.button")}</span>
        {cur && <b>{cur.title}</b>}
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="eg-pop" role="dialog" aria-label={t("eg.button")}>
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
        </div>
      )}
    </div>
  );
}
