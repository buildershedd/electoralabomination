// What is on the broadcast at a minute of the night: the count, who is talking, the moment, the card,
// the camera shot and everyone's pose. A pure function of the minute, shared by the live picture and
// the pre-rendered video.
import { nightAt, type Contest, type ContestNow, type Night, type NightNow } from "../../engine/night.ts";
import type { Settings } from "../../engine/types.ts";
import { colorOf } from "../util.ts";
import { keyRace, LINE, momentAt, onAir, replyAt, type Card, type Line, type Moment, type Script } from "../nightScript.ts";
import type { Counties } from "./maps.ts";
import type { Pose } from "./cast.ts";
import type { Look } from "./looks.ts";

export type Shot = "wall" | "floor" | "desk" | "wide";

export interface Names {
  screen: (j: number) => string;
  spoken: (j: number) => string;
}

/** everything about one night that doesn't change from minute to minute */
export interface Scene {
  night: Night;
  script: Script;
  marks: number[];
  names: Names;
  placeName: (c: Contest) => string;
  flipped: (c: Contest) => boolean;
  settings: Settings;
  counties: Counties;
  clockText: (t: number) => string;
  /** the time with its zone, and the map's name for the titles */
  stamp: (t: number) => string;
  title: string;
  accent: string;
  wall: string;
  look: Look;
}

export interface Plan {
  minute: number;
  now: NightNow;
  card: Card | null;
  moment: Moment | null;
  cap: { at: number; line: Line } | null;
  capKey: string;
  speaker: number;
  race: ContestNow | null;
  shot: Shot;
  theoPose: Pose;
  deskReact: "" | "r-cheer" | "r-gasp" | "r-nod";
  momentColor: string;
  /** a moment that has just started (for flashes and particles) */
  fresh: Moment | null;
  shake: boolean;
  showCam: boolean;
  alarm: boolean;
  glitch: boolean;
  rgb: boolean;
  winColor: string | null;
}

export const POSE: Partial<Record<Moment["kind"], Pose>> = { shock: "shock", nail: "sweat", leadflip: "spin", win: "cheer", nomajority: "faint", mega: "point", landslide: "point", flip24: "point", third: "point", batch: "tap", first: "point", safe: "tap", dump: "point", close: "sweat", recount: "sweat", rival: "spin", hold: "idle", mile: "tap", miscall: "point", retract: "sweat" };
export const BIG = new Set<Moment["kind"]>(["mega", "landslide", "shock", "win", "nomajority", "third", "retract"]);

export function planAt(sc: Scene, minute: number, playing = true): Plan {
  const { night, script, placeName } = sc;
  const now = nightAt(night, minute);
  const air = onAir(script, minute);
  const moment = momentAt(script, minute);
  const mLine = moment?.line && minute < moment.start + LINE ? { at: moment.start, line: moment.line } : null;
  const cap = mLine ?? replyAt(script, minute) ?? air.line;
  const speaker = cap?.line.who ?? -1;
  // the wall shows the state the moment or the projection is about, or else the race to watch
  const single = air.card && air.card.kind === "calls" && air.card.ids.length === 1 ? air.card.ids[0] : null;
  const id = moment && moment.ids.length ? moment.ids[0] : single;
  const said = cap?.line.vars.state;
  const hit = id ? now.contests.find((c) => c.c.id === id && c.c.major) : said ? now.contests.find((c) => c.c.major && placeName(c.c) === said) : undefined;
  const race = hit ?? keyRace(now, minute);

  let shot: Shot = "floor";
  if (minute < 1 && !playing) shot = "wide";
  else if (moment?.kind === "countdown") shot = "floor";
  else if (moment && (moment.kind === "win" || moment.kind === "nomajority") && minute - moment.start < 4) shot = "wide";
  else if (air.card && minute - air.card.start < 2) shot = "floor";
  else if (speaker === 1) shot = "wall";
  else if (speaker === 0 || speaker === 2) shot = "desk";
  else if (moment || air.card) shot = "floor";
  else shot = Math.floor(minute / 7) % 2 && race ? "wall" : "floor";
  const theoPose: Pose = moment && POSE[moment.kind] ? POSE[moment.kind]! : speaker === 1 ? (minute % 3 ? "point" : "tap") : "idle";
  const deskReact = !moment ? "" : moment.kind === "win" ? "r-cheer" : moment.kind === "shock" || moment.kind === "third" || moment.kind === "nomajority" ? "r-gasp" : moment.kind === "landslide" || moment.kind === "mega" ? "r-nod" : "";
  const momentColor = moment && moment.party >= 0 ? colorOf(night.parties[moment.party], true) : "#ffd23f";
  const fresh = moment && minute - moment.start <= 1 ? moment : null;
  const capText = cap ? `${cap.line.key}|${JSON.stringify(cap.line.vars)}` : "";
  return {
    minute,
    now,
    card: air.card,
    moment,
    cap,
    capKey: cap ? `${cap.at}:${capText}` : "",
    speaker,
    race,
    shot,
    theoPose,
    deskReact,
    momentColor,
    fresh,
    shake: !!moment && BIG.has(moment.kind) && minute - moment.start < 2,
    showCam: shot === "wall" || (!!moment && moment.who === 1 && moment.kind !== "countdown"),
    alarm: moment?.kind === "nomajority" || moment?.kind === "shock",
    glitch: moment?.kind === "shock" || moment?.kind === "flip24",
    rgb: moment?.kind === "shock" && minute - moment.start < 2,
    winColor: moment?.kind === "win" ? momentColor : null,
  };
}
