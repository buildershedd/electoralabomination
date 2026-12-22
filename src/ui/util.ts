import type { PartyDef, RunResult, Settings } from "../engine/types.ts";
import { fmt, t, ucfirst } from "../i18n/core.ts";
import { useTheme } from "../state/prefs.ts";
import { isTv, isVga, tvColor, vgaPair } from "../theme/themes.ts";

export { fmt, num, pct, signed } from "../i18n/core.ts";

/** True when the page is showing a dark theme. */
export const useDark = (): boolean => useTheme().dark;

export const colorOf = (p: PartyDef, dark: boolean) => (isVga() ? vgaPair(p.color)[0] : isTv() ? tvColor(p.color, p.colorDark) : dark && p.colorDark ? p.colorDark : p.color);
/** CSS value that follows the theme without re-rendering. */
export const cssColor = (p: PartyDef) => (isVga() ? vgaPair(p.color)[0] : isTv() ? tvColor(p.color, p.colorDark) : p.colorDark ? `light-dark(${p.color}, ${p.colorDark})` : p.color);

/** Ballots per party for the whole map, only once every place has been counted. A partial sum is not the popular vote. */
export function nationalBallots(run: RunResult): number[] | null {
  if (!run.counted || run.entities.some((e) => !e.counted)) return null;
  return run.counted;
}

/** Party indices ordered left → right (economic axis, then cultural). */
export function ideologicalOrder(parties: PartyDef[]): number[] {
  return parties.map((_, j) => j).sort((a, b) => parties[a].pos[0] - parties[b].pos[0] || parties[a].pos[2] - parties[b].pos[2]);
}

export const chamberName = (s: Settings) => t(s.chamber === "house" ? "chamber.name.house" : s.chamber === "senate" ? "chamber.name.senate" : "chamber.name.president");
export const plural = (p: PartyDef) => p.plural ?? p.name;

/** Smallest ideologically connected majority containing the largest party. */
export function coalition(run: RunResult): number[] | null {
  const order = ideologicalOrder(run.parties).filter((j) => run.totals[j] > 0);
  if (!order.length) return null;
  const largest = order.reduce((a, b) => (run.totals[b] > run.totals[a] ? b : a));
  if (run.totals[largest] >= run.majority) return [largest];
  let best: number[] | null = null;
  for (let i = 0; i < order.length; i++) {
    let sum = 0;
    for (let k = i; k < order.length; k++) {
      sum += run.totals[order[k]];
      if (sum >= run.majority) {
        const set = order.slice(i, k + 1);
        if (set.includes(largest) && (!best || set.length < best.length)) best = set;
        break;
      }
    }
  }
  return best;
}

export function finding(run: RunResult, s: Settings): { title: string; sub: string } {
  const ranked = run.totals.map((v, j) => [v, j]).sort((a, b) => b[0] - a[0]);
  const [top, second] = ranked;
  if (!top || top[0] === 0) return { title: t("find.none"), sub: t("find.noneSub") };
  // a named presidential candidate stands alone (one person: "wins", "leads"); otherwise the party, in the plural
  const name = s.chamber === "president" ? s.tickets[run.parties[top[1]].id]?.pres.name.trim() ?? "" : "";
  const party = plural(run.parties[top[1]]);
  const ch = s.chamber === "senate" ? "senate" : "house";
  const n = run.totalSeats;
  const m = run.majority;
  const out = (title: string, sub: string) => ({ title: ucfirst(title), sub: ucfirst(sub) });
  if (top[0] >= m) {
    const clean = !(second && second[0] > 0);
    if (s.chamber === "president" && name) return out(clean ? t("find.winPresAllOne", { name, n }) : t("find.winPresOne", { name, a: top[0], b: second[0] }), t("find.winPresSub", { m, n }));
    if (s.chamber === "president") return out(clean ? t("find.winPresAll", { party, n }) : t("find.winPres", { party, a: top[0], b: second[0] }), t("find.winPresSub", { m, n }));
    return out(clean ? t(`find.winAll.${ch}`, { party, n }) : t(`find.win.${ch}`, { party, a: top[0], b: second[0] }), t("find.winSub", { m, n, x: top[0] - m + 1 }));
  }
  if (s.chamber === "president") return out(t("find.noPres", { m }), name ? t("find.noPresSubOne", { name, a: top[0] }) : t("find.noPresSub", { party, a: top[0] }));
  const c = coalition(run);
  const coal = c && c.length > 1 ? " " + t("find.coalition", { list: c.map((j) => run.parties[j].short).join(" + "), n: fmt(c.reduce((a, j) => a + run.totals[j], 0)) }) : "";
  return out(t(`find.hung.${ch}`, { party, x: m - top[0] }), t("find.hungSub", { party, a: top[0], n }) + coal);
}
