// 3.6: the main menu, shown when the app opens. Pick a ready-made map (a region) or make your own
// from the world map, then drop into it. It replaced the Expanded checkbox.
import { useState } from "react";
import { ENTITIES } from "../data/base.ts";
import { REGIONS, isoOf, regionOf, setCustomPlaces, type Region } from "../data/regions.ts";
import { carryPreset } from "../engine/defaults.ts";
import { t, type Key } from "../i18n/core.ts";
import { update } from "../state/store.ts";
import { chooseRegion } from "./Ballot.tsx";
import WorldCanvas from "./WorldCanvas.tsx";

const ALL_IDS = ENTITIES.filter((e) => e.kind === "state" || e.kind === "expanded").map((e) => e.id);

export default function MainMenu({ onClose }: { onClose: () => void }) {
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const go = (r: Region) => {
    chooseRegion(r);
    onClose();
  };
  const toggle = (id: string, whole: boolean) =>
    setChosen((cur) => {
      const next = new Set(cur);
      const ids = whole ? ALL_IDS.filter((x) => isoOf(x) === isoOf(id)) : [id];
      const on = !cur.has(id);
      for (const x of ids) on ? next.add(x) : next.delete(x);
      return next;
    });
  return (
    <div className="main-menu" role="dialog" aria-modal="true" aria-label={t("menu.title")}>
      <div className="mm-card">
        <h1>{t("menu.title")}</h1>
        {!picking ? (
          <>
            <p className="mm-lead">{t("menu.lead")}</p>
            <div className="mm-grid">
              {REGIONS.map((r) => (
                <button key={r} type="button" className="mm-opt" onClick={() => go(r)}>
                  <b>{t(`region.${r}` as Key)}</b>
                  <span>{t(`region.${r}.d` as Key)}</span>
                </button>
              ))}
              <button type="button" className="mm-opt mm-own" onClick={() => setPicking(true)}>
                <b>{t("menu.custom")}</b>
                <span>{t("menu.customD")}</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mm-lead">{t("menu.customD")}</p>
            <WorldCanvas mode="globe" pickMode={{ chosen, toggle }} />
            <div className="mm-actions">
              <button type="button" onClick={() => setPicking(false)}>{t("menu.back")}</button>
              <button
                type="button"
                className="primary"
                disabled={!chosen.size}
                onClick={() => {
                  setCustomPlaces([...chosen]);
                  update((st) => {
                    const houseSize = carryPreset(st.houseSize, regionOf(st), "custom", st.decade, st.decade);
                    return { region: "custom", expanded: true, customPlaces: [...chosen], houseSize };
                  });
                  onClose();
                }}
              >
                {t("menu.start")} ({chosen.size})
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
