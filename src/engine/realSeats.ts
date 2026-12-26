// A country's real constituencies, as their files hold them: which precinct is in which, their names
// (public/w/ukwk.json, dewk.json, cawk.json, frwk.json, jpwk.json, krwk.json) and their outlines (seats-*.json, tools/gen-seats).
// No loading here: the web's store and the Mac app's both read them.

/** A place's districts are its country's real constituencies. */
export function realSeats(e: { id: string; planKey?: string | null } | null | undefined): boolean {
  const k = e?.planKey;
  return !!e && !!k && (k.startsWith("R|") || (e.id === "EN" && k.startsWith("U")));
}
/** the map's places of Canada's ("NT" holds all three territories) */
export const CA_PLACES: ReadonlySet<string> = new Set(["AB", "BC", "MB", "NB", "NL", "NS", "NT", "ON", "PE", "QC", "SK"]);
/** France's places, its regions at home and overseas */
export const FR_PLACES: ReadonlySet<string> = new Set("IF CV BF NO HF GE PL BR NA OC AR PA CO GF MQ GP RE YT".split(" ").map((r) => `FR${r}`));
/** which country's files a place is in */
export const seatCountry = (id: string) => (id === "JP" ? "jp" : id === "KR" ? "kr" : id.startsWith("DE") ? "de" : CA_PLACES.has(id) ? "ca" : FR_PLACES.has(id) ? "fr" : "uk");

// `nation`: numbered across the nation (England with Cornwall, Scotland, Wales, Northern Ireland; Germany);
// `assign`: numbered 0… within the place; `count`: how many a place (England: with Cornwall) holds
export interface RealSeats {
  count: Map<string, number>;
  assign: Map<string, number[]>;
  nation: Map<string, number[]>;
  /** each place's constituencies by name, in its own order */
  names: Map<string, string[]>;
}
/** Britain's 2024 constituencies */
export function ukSeats(t: { names: Record<string, string[]>; assign: Record<string, number[]> }): RealSeats {
  const count = new Map<string, number>();
  const assign = new Map<string, number[]>();
  const nation = new Map<string, number[]>();
  const names = new Map<string, string[]>();
  for (const [id, a] of Object.entries(t.assign)) {
    const local = new Map<number, number>();
    assign.set(id, a.map((c) => local.get(c) ?? local.set(c, local.size).get(c)!));
    nation.set(id, a);
    count.set(id, local.size);
    // (England's go on into Cornwall's, as the two are counted together)
    const all = id === "EN" ? new Set([...a, ...(t.assign.CW ?? [])]) : local.keys();
    names.set(id, [...all].map((c) => (t.names[id] ?? t.names.EN)[c]));
  }
  // England's constituencies run into Cornwall: England counts them together
  count.set("EN", new Set([...(t.assign.EN ?? []), ...(t.assign.CW ?? [])]).size);
  return { count, assign, nation, names };
}
/** Germany's constituencies by state, or Canada's ridings or France's constituencies by province or region */
export function deSeats(t: { names: string[]; assign: Record<string, number[]> }): RealSeats {
  const count = new Map<string, number>();
  const assign = new Map<string, number[]>();
  const names = new Map<string, string[]>();
  for (const [id, a] of Object.entries(t.assign)) {
    // the constituencies are numbered across Germany: renumber them 0… within each state
    const local = new Map<number, number>();
    const mine = a.map((c) => local.get(c) ?? local.set(c, local.size).get(c)!);
    assign.set(id, mine);
    count.set(id, local.size);
    names.set(id, [...local.keys()].map((c) => t.names[c]));
  }
  return { count, assign, nation: new Map(Object.entries(t.assign)), names };
}

/** the outlines' file: per place, its lines and each constituency's rings */
export interface SeatFile {
  [place: string]: {
    /** how many of the lines run between two constituencies (they come first) */
    n: number;
    /** each line in thousandths of a degree: x, y, then a step to each next point */
    a: number[][];
    /** each constituency's polygons → rings → lines (~i: line i backwards) */
    s: number[][][][];
  };
}
/** A place's constituencies in longitude and latitude (polygons of rings), in its own order, and the lines
 *  between them. They run a little out over the sea and the next place: a map clips them to the place. */
export function seatOutlines(p: SeatFile[string]): { seats: [number, number][][][][]; lines: [number, number][][] } {
  const arcs = p.a.map((a) => {
    const out: [number, number][] = [];
    let x = 0, y = 0;
    for (let i = 0; i + 1 < a.length; i += 2) out.push([(x += a[i]) / 1000, (y += a[i + 1]) / 1000]);
    return out;
  });
  const ring = (r: number[]) => {
    const pts: [number, number][] = [];
    for (const k of r) {
      const a = k < 0 ? arcs[~k].slice().reverse() : arcs[k];
      for (let i = pts.length ? 1 : 0; i < a.length; i++) pts.push(a[i]);
    }
    return pts;
  };
  return { seats: p.s.map((polys) => polys.map((q) => q.map(ring))), lines: arcs.slice(0, p.n) };
}
