// Roads and places for the results map, ranked so they can be drawn as a map draws them.
// reference.json (tools/prep-reference.mjs) keeps road runs and place points in map tenths. It has
// no road class, so a class is read from the network: runs are joined into strokes (at each junction
// the straightest continuation carries on), and a stroke's length ranks it, the way long trunk
// routes stand out from short local roads. A file written with "rt" (road type per run) or with
// "cp" / "tp" (population per city or town) uses those instead. The places are listed least to
// most important (Natural Earth's own order), so a place's rank is its distance from the end.

/** 0 trunk, 1 major, 2 minor */
export type RoadClass = 0 | 1 | 2;

interface Stroke {
  cls: RoadClass;
  /** points in map tenths, x y x y … */
  pts: number[];
}

const cache = new Map<number[][], Stroke[]>();

/** Join a place's road runs into strokes and class each stroke. */
export function roadStrokes(runs: number[][], types?: number[]): Stroke[] {
  const hit = cache.get(runs);
  if (hit) return hit;
  const n = runs.length;
  const key = (x: number, y: number) => x * 100003 + y;
  const node = new Map<number, [number, 0 | 1][]>();
  const end = (r: number[], e: 0 | 1): [number, number] => (e === 0 ? [r[0], r[1]] : [r[r.length - 2], r[r.length - 1]]);
  runs.forEach((r, i) => {
    if (r.length < 4) return;
    for (const e of [0, 1] as const) {
      const [x, y] = end(r, e);
      const k = key(x, y);
      const list = node.get(k);
      if (list) list.push([i, e]);
      else node.set(k, [[i, e]]);
    }
  });
  // the direction a run leaves a junction
  const dir = (i: number, e: 0 | 1): [number, number] => {
    const r = runs[i];
    const m = r.length >> 1;
    const [ax, ay] = e === 0 ? [r[0], r[1]] : [r[2 * m - 2], r[2 * m - 1]];
    const [bx, by] = e === 0 ? [r[2], r[3]] : [r[2 * m - 4], r[2 * m - 3]];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    return [(bx - ax) / l, (by - ay) / l];
  };
  // at each junction, pair the ends that continue straightest (within about 53 degrees)
  const link = new Map<number, number>();
  const id = (i: number, e: 0 | 1) => i * 2 + e;
  for (const inc of node.values()) {
    if (inc.length < 2) continue;
    const pairs: [number, number, number][] = [];
    for (let a = 0; a < inc.length; a++)
      for (let b = a + 1; b < inc.length; b++) {
        const da = dir(inc[a][0], inc[a][1]);
        const db = dir(inc[b][0], inc[b][1]);
        pairs.push([da[0] * db[0] + da[1] * db[1], a, b]);
      }
    pairs.sort((p, q) => p[0] - q[0]);
    const used = new Set<number>();
    for (const [dot, a, b] of pairs) {
      if (dot > -0.6) break;
      if (used.has(a) || used.has(b)) continue;
      used.add(a);
      used.add(b);
      link.set(id(inc[a][0], inc[a][1]), id(inc[b][0], inc[b][1]));
      link.set(id(inc[b][0], inc[b][1]), id(inc[a][0], inc[a][1]));
    }
  }
  const len = runs.map((r) => {
    let s = 0;
    for (let k = 0; k + 3 < r.length; k += 2) s += Math.hypot(r[k + 2] - r[k], r[k + 3] - r[k + 1]);
    return s / 10;
  });
  const seen = new Uint8Array(n);
  const out: Stroke[] = [];
  for (let i = 0; i < n; i++) {
    if (seen[i] || runs[i].length < 4) continue;
    // back up to one end of the stroke
    let cur = i;
    let e: 0 | 1 = 0;
    for (let guard = 0; guard < n; guard++) {
      const nx = link.get(id(cur, e));
      if (nx === undefined) break;
      const j = nx >> 1;
      if (j === i || seen[j]) break;
      cur = j;
      e = (1 - (nx & 1)) as 0 | 1;
    }
    // walk forward, joining the runs into one line
    const pts: number[] = [];
    let total = 0;
    let typed = 3;
    let c = cur;
    let enter: 0 | 1 = e;
    for (let guard = 0; guard <= n; guard++) {
      if (seen[c]) break;
      seen[c] = 1;
      total += len[c];
      if (types && types[c] !== undefined) typed = Math.min(typed, types[c]);
      const r = runs[c];
      const m = r.length >> 1;
      for (let k = 0; k < m; k++) {
        const q = enter === 0 ? k : m - 1 - k;
        const x = r[2 * q];
        const y = r[2 * q + 1];
        if (pts.length && pts[pts.length - 2] === x && pts[pts.length - 1] === y) continue;
        pts.push(x, y);
      }
      const nx = link.get(id(c, (1 - enter) as 0 | 1));
      if (nx === undefined) break;
      c = nx >> 1;
      enter = (nx & 1) as 0 | 1;
    }
    const cls: RoadClass = typed < 3 ? (Math.min(2, typed) as RoadClass) : total >= 70 ? 0 : total >= 25 ? 1 : 2;
    out.push({ cls, pts });
  }
  cache.set(runs, out);
  return out;
}

/**
 * Add a line to a path as a smooth curve: through the midpoints of its segments, with each
 * vertex as the control point, so simplified roads have no corners when zoomed in.
 * `at` maps a point in map tenths to map units (the Alaska inset moves its points);
 * a jump longer than `gap` map units starts a new line.
 */
export function addSmooth(path: Path2D, pts: number[], at: (x: number, y: number) => [number, number, boolean], gap = 80) {
  let run: [number, number][] = [];
  let prevAk = false;
  const flush = () => {
    if (run.length < 2) {
      run = [];
      return;
    }
    path.moveTo(run[0][0], run[0][1]);
    if (run.length === 2) path.lineTo(run[1][0], run[1][1]);
    else {
      for (let i = 1; i < run.length - 1; i++) {
        const [x, y] = run[i];
        const [nx, ny] = run[i + 1];
        path.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
      }
      const last = run[run.length - 1];
      path.lineTo(last[0], last[1]);
    }
    run = [];
  };
  for (let i = 0; i + 1 < pts.length; i += 2) {
    const [x, y, ak] = at(pts[i] / 10, pts[i + 1] / 10);
    const p = run[run.length - 1];
    if (p && (ak !== prevAk || Math.hypot(x - p[0], y - p[1]) > gap)) flush();
    run.push([x, y]);
    prevAk = ak;
  }
  flush();
}

/** A place's tier for its symbol and label size: 0 the largest cities … 2 the smaller ones; towns are 3. */
export function cityTier(rank: number, count: number, pop?: number): 0 | 1 | 2 {
  if (pop !== undefined && pop > 0) return pop >= 1500 ? 0 : pop >= 500 ? 1 : 2;
  const top = Math.max(1, Math.round(count * 0.08));
  if (rank < top) return 0;
  if (rank < Math.max(top + 1, Math.round(count * 0.32))) return 1;
  return 2;
}
