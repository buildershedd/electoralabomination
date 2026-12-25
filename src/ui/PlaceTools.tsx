// An open place's controls over the flat map and the globe: back out, what it shows of itself (its
// districts, counties or precincts) and picking one of them to edit.
import { useContext, useMemo } from "react";
import { regionOf } from "../data/regions.ts";
import { placeName, t } from "../i18n/core.ts";
import { getUnits } from "../state/geostore.ts";
import { setUi, useUi, type MapFocus, type MapUi } from "../state/hover.ts";
import { select, useApp } from "../state/store.ts";
import { RunCtx } from "./context.ts";
import { joinedPlaces } from "./joinedLand.ts";
import { isState, shownParts } from "./openPlace.ts";
import { Ico } from "./Ico.tsx";

const KIND: Record<MapUi["view"], MapFocus["kind"]> = { districts: "district", counties: "county", precincts: "precinct" };

/** `back`: the way back out (a place's own page has one of its own) */
export function PlaceTools({ back = true }: { back?: boolean }) {
  const { run, settings } = useContext(RunCtx);
  const id = useApp((s) => s.selected);
  const view = useUi((u) => u.view);
  const zoomed = useUi((u) => u.zoomed);
  const selecting = useUi((u) => u.selecting);
  const e = run.entities.find((x) => x.id === id);
  const joined = useMemo(() => !!id && !!joinedPlaces(id, settings), [id, settings, run]);
  if (!e) return null;
  const now = joined ? "districts" : shownParts(e, view, settings);
  const kind = KIND[now];
  const units = getUnits(e.id);
  const views: MapUi["view"][] = joined ? [] : [
    ...(shownParts(e, "districts", settings) === "districts" ? (["districts"] as const) : []),
    "counties",
    ...(!units || units.precinct || !isState(e.id) ? (["precincts"] as const) : []),
  ];
  return (
    <div className="map-mode">
      {back && (
        <button type="button" className="back" onClick={() => (zoomed !== null ? setUi({ zoomed: null }) : select(null))}>
          {zoomed !== null ? t("gm.backTo", { name: placeName(e.id, e.name) }) : t(regionOf(settings) === "usa" ? "gm.backUS" : "gm.backWhole")}
        </button>
      )}
      {views.length > 1 && (
        <div className="seg" role="radiogroup" aria-label={t("gm.colourBy")}>
          {views.map((v) => (
            <button key={v} type="button" role="radio" aria-checked={now === v} onClick={() => setUi({ view: v, ...(v === "districts" ? {} : { zoomed: null }) })}>
              <Ico n={v} />{t(v === "districts" ? "map.districts" : v === "counties" ? "gm.countyResults" : "gm.precincts")}
            </button>
          ))}
        </div>
      )}
      <button type="button" className={selecting === kind ? "chip px-select on" : "chip px-select"} aria-pressed={selecting === kind} onClick={() => setUi({ selecting: selecting === kind ? null : kind })}>
        <Ico n="select" />{t("px.select")}
      </button>
    </div>
  );
}
