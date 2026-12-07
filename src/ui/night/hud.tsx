// Text helpers for the broadcast: lists, caption lines, and what a projection card says (for the
// screen reader). The pictures themselves are drawn on the canvas (cv/hud.ts).
import type { Contest } from "../../engine/night.ts";
import { t, textLang, ucfirst } from "../../i18n/core.ts";
import type { Card, Line } from "../nightScript.ts";
import type { Names } from "./plan.ts";

export function listText(xs: string[]): string {
  if (xs.length <= 1) return xs[0] ?? "";
  const id = textLang();
  return t("nd.list", { a: xs.slice(0, -1).join(id === "ja" || id === "zh" ? "、" : ", "), b: xs[xs.length - 1] });
}

export const lineString = (l: Line) => ucfirst(t(l.key, l.vars));

export function cardText(card: Card, night: { winner: number; majority: number; contests: Contest[] }, names: Names, placeName: (c: Contest) => string) {
  if (card.kind === "win") return t("nb.presWin", { who: names.screen(night.winner) });
  if (card.kind === "nomajority") return t("nb.noMajority", { m: night.majority });
  return card.ids
    .map((id) => night.contests.find((c) => c.id === id)!)
    .filter(Boolean)
    .map((c) => t("nb.winsState", { who: names.screen(c.winner), state: placeName(c) }))
    .join(". ");
}
