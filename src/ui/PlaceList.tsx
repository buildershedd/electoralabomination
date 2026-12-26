// "Make your own" without a pointer: every country, with its states and provinces under it, in one list
// beside the globe. Type to narrow it. The list is one tab stop: up and down move, right and left open and
// close a country, Space puts a place on the map or takes it off (a country's row does all of it).
import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ENTITIES } from "../data/base.ts";
import { isoOf } from "../data/regions.ts";
import { fmt, lang, placeName, placeNameOwn, t } from "../i18n/core.ts";

/** the countries that are more than one place: the others are their one place, under its own name */
const COUNTRY: Record<string, string> = {
  USA: "United States", CAN: "Canada", MEX: "Mexico", GBR: "United Kingdom", ARG: "Argentina", AUS: "Australia", AUT: "Austria",
  BEL: "Belgium", BRA: "Brazil", CHN: "China", ETH: "Ethiopia", FRA: "France", DEU: "Germany", IND: "India", IDN: "Indonesia",
  ITA: "Italy", MYS: "Malaysia", NLD: "Netherlands", NGA: "Nigeria", PAK: "Pakistan", POL: "Poland", RUS: "Russia",
  ZAF: "South Africa", ESP: "Spain", CHE: "Switzerland", ARE: "United Arab Emirates",
};
interface Place { id: string; name: string; find: string }
interface Country extends Place { places: Place[] }
interface Row { key: string; name: string; ids: string[]; country?: Country; open?: boolean; level: 1 | 2 }

/** as it is searched: no capitals or accents, and Latin's V and I for U and J */
const plain = (s: string) => {
  const p = s.normalize("NFD").replace(/\p{M}/gu, "").replace(/[·\u200b\s]+/g, " ").toLowerCase().trim();
  return lang().id === "la" ? p.replace(/u/g, "v").replace(/j/g, "i") : p;
};

function countries(): Country[] {
  const by = new Map<string, { id: string; en: string }[]>();
  for (const e of ENTITIES) {
    if (e.kind !== "state" && e.kind !== "expanded") continue;
    const iso = isoOf(e.id);
    by.set(iso, [...(by.get(iso) ?? []), { id: e.id, en: e.name }]);
  }
  const order = new Intl.Collator([lang().locale, "en"]);
  const place = (id: string, en: string, name: string): Place => ({ id, name, find: `${plain(name)}|${plain(en)}` });
  const sorted = <T extends Place>(l: T[]) => l.sort((a, b) => order.compare(a.name, b.name));
  return sorted(
    [...by].map(([iso, list]) => {
      const places = sorted(list.map((p) => place(p.id, p.en, placeName(p.id, p.en))));
      const en = COUNTRY[iso];
      return places.length > 1 && en ? { ...place(iso, en, placeNameOwn(`*${iso}`, en)), places } : { ...places[0], places };
    }),
  );
}

export function PlaceList({ chosen, set }: { chosen: ReadonlySet<string>; set: (ids: string[], on: boolean) => void }) {
  const all = useMemo(countries, [lang().id, t("menu.findPlace")]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [at, setAt] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const uid = useId();

  const q = plain(query);
  const rows: Row[] = [];
  for (const c of all) {
    const split = c.places.length > 1;
    const whole = !q || c.find.includes(q);
    // a country found by one of its places shows only those
    const found = whole || !split ? c.places : c.places.filter((p) => p.find.includes(q));
    if (!whole && (!split || !found.length)) continue;
    const isOpen = split && (!whole || open.has(c.id));
    rows.push({ key: c.id, name: c.name, ids: c.places.map((p) => p.id), country: split ? c : undefined, open: isOpen, level: 1 });
    if (isOpen) for (const p of found) rows.push({ key: `${c.id}/${p.id}`, name: p.name, ids: [p.id], level: 2 });
  }
  const now = Math.max(0, rows.findIndex((r) => r.key === at));

  const focus = (i: number) => {
    const r = rows[Math.min(rows.length - 1, Math.max(0, i))];
    if (!r) return;
    setAt(r.key);
    document.getElementById(`${uid}${r.key}`)?.focus();
  };
  const fold = (r: Row, on: boolean) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (on) next.add(r.key);
      else next.delete(r.key);
      return next;
    });
  const toggle = (r: Row) => set(r.ids, !r.ids.every((id) => chosen.has(id)));
  const key = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const r = rows[now];
    if (!r) return;
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    if (e.key === "ArrowDown") focus(now + 1);
    else if (e.key === "ArrowUp") focus(now - 1);
    else if (e.key === "Home") focus(0);
    else if (e.key === "End") focus(rows.length - 1);
    else if (e.key === " " || e.key === "Enter") toggle(r);
    else if (e.key === (rtl ? "ArrowLeft" : "ArrowRight")) {
      if (r.open) focus(now + 1);
      else if (r.country) fold(r, true);
    } else if (e.key === (rtl ? "ArrowRight" : "ArrowLeft")) {
      if (r.level === 2) focus(rows.findIndex((x) => x.key === r.key.split("/")[0]));
      else if (r.open) fold(r, false);
    } else return;
    e.preventDefault();
  };

  return (
    <div className="pl">
      <input
        type="search"
        className="pl-find"
        value={query}
        placeholder={t("menu.findPlace")}
        aria-label={t("menu.findPlace")}
        aria-controls={`${uid}list`}
        onChange={(e) => {
          setQuery(e.target.value);
          setAt("");
          list.current?.scrollTo(0, 0);
        }}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" || !rows.length) return;
          e.preventDefault();
          focus(now);
        }}
      />
      <div id={`${uid}list`} ref={list} className="pl-list" role="tree" aria-label={t("menu.customD")} onKeyDown={key}>
        {rows.map((r, i) => {
          const n = r.ids.reduce((sum, id) => sum + (chosen.has(id) ? 1 : 0), 0);
          const on = n === r.ids.length;
          return (
            <div
              key={r.key}
              id={`${uid}${r.key}`}
              className="pl-row"
              role="treeitem"
              aria-level={r.level}
              aria-label={r.name}
              aria-expanded={r.country ? r.open : undefined}
              aria-checked={on ? true : n ? "mixed" : false}
              tabIndex={i === now ? 0 : -1}
              onFocus={() => setAt(r.key)}
              onClick={() => toggle(r)}
            >
              <input type="checkbox" tabIndex={-1} aria-hidden="true" readOnly checked={on} data-mixed={(!on && n > 0) || undefined} />
              <span className="pl-name">{r.name}</span>
              {r.country && (
                <>
                  <span className="pl-num">{n ? `${fmt(n)}/${fmt(r.ids.length)}` : fmt(r.ids.length)}</span>
                  <span
                    className="pl-fold"
                    aria-hidden="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      fold(r, !r.open);
                    }}
                  >
                    <svg viewBox="0 0 16 16" width="16" height="16"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
                  </span>
                </>
              )}
            </div>
          );
        })}
      </div>
      <p className="pl-none" role="status">{rows.length ? "" : t("menu.noPlace")}</p>
    </div>
  );
}
