// The app's logo, redrawn for each theme. The mark is always the same: an arch, blue at its left foot and
// red at its right. It comes three ways: the icon is the arch over an "e"; the square logo is the arch over
// "elabs"; the horizontal logo is the arch alone with the name set beside it (by the page, in its own type).
// Election Night has it as it is on the app's icon; the others make it the way their world would: a ballot
// prints it as ovals, a charter presses it into wax, a blueprint draws it to scale. Everything is drawn here
// (no fonts or pictures to load).
import { createContext, useContext, useEffect, useId, useRef, type ReactNode } from "react";
import { useTheme } from "../state/prefs.ts";
import { ICON, WORDS, type Word } from "./logoGlyphs.ts";

export type LogoForm = "icon" | "square" | "arch";
/** which of the logo's forms is being drawn: what goes under the arch */
const Form = createContext<LogoForm>("icon");

/** the arch as on the icon: middle 54, 64, radius 44, 18 thick */
const CX = 54, CY = 64;
const arch = (R = 44, r = 26, cy = CY) => `M${CX - R} ${cy}a${R} ${R} 0 0 1 ${2 * R} 0h-${R - r}a${r} ${r} 0 0 0-${2 * r} 0z`;
/** a stretch of the arch, in degrees from its left foot (0) to its right (180) */
function wedge(a0: number, a1: number, R = 44, r = 26, cy = CY): string {
  const p = (a: number, q: number) => `${(CX - q * Math.cos((a * Math.PI) / 180)).toFixed(2)} ${(cy - q * Math.sin((a * Math.PI) / 180)).toFixed(2)}`;
  return `M${p(a0, R)}A${R} ${R} 0 0 1 ${p(a1, R)}L${p(a1, r)}A${r} ${r} 0 0 0 ${p(a0, r)}z`;
}
interface Lettering { x?: number; sx?: number; fill?: string; stroke?: string; sw?: number; skew?: number; /** the default icon's "e", larger than the themes' */ big?: boolean }
/** the lettering under the arch, its middle at x, its baseline at y; `sx` squeezes it. The icon has a big "e";
 *  the square logo has "elabs", no wider than the arch is */
function Letters({ k, y, size, o }: { k: keyof typeof WORDS; y: number; size: number; o: Lettering }) {
  const icon = useContext(Form) === "icon";
  const w: Word = (icon ? ICON : WORDS)[k];
  const squeeze = o.sx ?? 1;
  const s = icon ? Math.min(size * (o.big ? 2.2 : 1.45), (o.big ? 3600 : 2500) / w.h) / 100 : Math.min(size / 100, 90 / (w.w * squeeze));
  const sx = s * squeeze;
  return (
    <path
      d={w.d}
      transform={`translate(${((o.x ?? CX) - (w.w * sx) / 2).toFixed(2)} ${y}) scale(${sx.toFixed(4)} ${s.toFixed(4)})${o.skew ? ` skewX(${o.skew})` : ""}`}
      fill={o.fill ?? "#fff"}
      stroke={o.stroke}
      strokeWidth={o.sw !== undefined ? o.sw / s : undefined}
      strokeLinejoin="round"
    />
  );
}
const word = (k: keyof typeof WORDS, y: number, size: number, o: Lettering = {}) => <Letters k={k} y={y} size={size} o={o} />;
const BLUE = "#2f46ff", VIOLET = "#9a2ad4", RED = "#e10600";
/** the arch's own colours, left to right */
const Sweep = ({ id, c = [BLUE, VIOLET, RED] }: { id: string; c?: string[] }) => (
  <linearGradient id={id} x1="8" y1="54" x2="100" y2="54" gradientUnits="userSpaceOnUse">
    {c.map((x, i) => <stop key={i} offset={i === 1 && c.length === 3 ? 0.48 : i / (c.length - 1)} stopColor={x} />)}
  </linearGradient>
);
const Down = ({ id, stops, y1 = 0, y2 = 108 }: { id: string; stops: [number, string, number?][]; y1?: number; y2?: number }) => (
  <linearGradient id={id} x1="0" y1={y1} x2="0" y2={y2} gradientUnits="userSpaceOnUse">
    {stops.map(([o, c, a], i) => <stop key={i} offset={o} stopColor={c} stopOpacity={a} />)}
  </linearGradient>
);

// ── pixels, for the text screens and the 16-colour desktop ──
const LETTERS: Record<string, string[]> = {
  e: ["....", "....", ".##.", "#..#", "####", "#...", ".###"],
  l: ["#", "#", "#", "#", "#", "#", "#"],
  a: ["....", "....", "###.", "...#", ".###", "#..#", ".###"],
  b: ["#...", "#...", "###.", "#..#", "#..#", "#..#", "###."],
  s: ["....", "....", ".###", "#...", ".##.", "...#", "###."],
};
/** the lettering in square dots, for the pixel themes: a big "e" on the icon, "elabs" on the square logo.
 *  `x`, `y` and `d` place the old four-letter word, so both sit where it did. */
function Dots({ x, y, d, fill }: { x: number; y: number; d: number; fill: string }) {
  const icon = useContext(Form) === "icon";
  const text = icon ? "e" : "elabs";
  const cols = [...text].reduce((n, ch) => n + LETTERS[ch][0].length + 1, -1);
  const u = icon ? d * 1.35 : Math.min(d, 82 / cols);
  const left = x + 8 * d - (cols * u) / 2, top = y + 4.5 * d - 4.5 * u;
  let path = "", at = 0;
  for (const ch of text) {
    const g = LETTERS[ch];
    g.forEach((row, j) => [...row].forEach((c, i) => {
      if (c === "#") path += `M${(left + (at + i) * u).toFixed(2)} ${(top + j * u).toFixed(2)}h${u.toFixed(2)}v${u.toFixed(2)}h-${u.toFixed(2)}z`;
    }));
    at += g[0].length + 1;
  }
  return <path d={path} fill={fill} />;
}
const dots = (x: number, y: number, d: number, fill: string) => <Dots x={x} y={y} d={d} fill={fill} />;
/** the arch on a grid of n × n squares, each in one of the colours; `dither` mixes neighbours the way 16 colours did */
function pixelArch(n: number, colours: string[], dither: boolean, outline?: string) {
  const d = 108 / n;
  const by = new Map<string, string>();
  const inside = (i: number, j: number) => {
    const x = (i + 0.5) * d - CX, y = CY - (j + 0.5) * d;
    const q = Math.hypot(x, y);
    return y >= 0 && q <= 44.5 && q >= 25.5;
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    if (!inside(i, j)) {
      if (outline && ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).some(([a, b]) => inside(i + a, j + b))) by.set(outline, (by.get(outline) ?? "") + `M${(i * d).toFixed(2)} ${(j * d).toFixed(2)}h${d}v${d}h-${d}z`);
      continue;
    }
    const f = Math.min(0.999, Math.max(0, ((i + 0.5) * d - 10) / 88)) * (colours.length - 1);
    const k = Math.floor(f), part = f - k;
    const c = colours[dither ? (part > ((i + j) % 2 ? 0.33 : 0.67) ? k + 1 : k) : Math.round(f)];
    by.set(c, (by.get(c) ?? "") + `M${(i * d).toFixed(2)} ${(j * d).toFixed(2)}h${(d + 0.05).toFixed(2)}v${(d + 0.05).toFixed(2)}h-${(d + 0.05).toFixed(2)}z`);
  }
  return [...by].map(([c, p]) => <path key={c} d={p} fill={c} shapeRendering="crispEdges" />);
}

type Draw = (id: string) => ReactNode;
const url = (id: string) => `url(#${id})`;

/** the app's icon */
const base: Draw = (id) => (
  <>
    <defs><Sweep id={`${id}a`} /></defs>
    <rect width="108" height="108" rx="24" fill="#170033" />
    <path fill={url(`${id}a`)} d={arch()} />
    {word("georgia", 90, 30, { big: true })}
  </>
);

/** a ballot: the arch is a row of ovals, a majority of them filled in; timing marks down the side */
const ballot = (paper: string, ink: string): Draw => () => {
  const n = 9;
  return (
    <>
      <rect x="1.5" y="1.5" width="105" height="105" rx="3" fill={paper} stroke={ink} strokeWidth="3" />
      {Array.from({ length: 9 }, (_, i) => <rect key={i} x="6" y={9 + i * 10.6} width="6" height="4.4" fill={ink} />)}
      {Array.from({ length: n }, (_, i) => {
        const a = 4 + (i * 172) / (n - 1);
        const x = 58 - 34 * Math.cos((a * Math.PI) / 180), y = 60 - 34 * Math.sin((a * Math.PI) / 180);
        return <ellipse key={i} cx={x.toFixed(2)} cy={y.toFixed(2)} rx="8.4" ry="4.7" transform={`rotate(${(a - 90 + 90).toFixed(1)} ${x.toFixed(2)} ${y.toFixed(2)})`} fill={i < 5 ? ink : paper} stroke={ink} strokeWidth="2" />;
      })}
      {word("archivo", 92, 33, { x: 58, fill: ink })}
    </>
  );
};

const SKINS: Record<string, Draw> = {
  night: base,
  altnet: base,
  ballot: ballot("#ffffff", "#000000"),
  "ballot-dark": ballot("#14181d", "#f2f3f5"),

  /** version 1's navy card, flat colours meeting at the top */
  v1: () => (
    <>
      <rect width="108" height="108" rx="14" fill="#151c28" />
      <path d={wedge(0, 90)} fill="#2f6fc4" />
      <path d={wedge(90, 180)} fill="#cf2a30" />
      {word("source", 91, 34, { fill: "#f7f5f1" })}
    </>
  ),

  /** a results page's chart: seats in thin rows, a tick at the majority */
  nyt: () => (
    <>
      <rect width="108" height="108" fill="#fff" />
      {[43, 37, 31].map((R) => <path key={R} d={`M${CX - R} ${CY}A${R} ${R} 0 0 1 ${CX} ${CY - R}`} fill="none" stroke="#1f6fb2" strokeWidth="3.4" strokeDasharray="4.2 1.5" />)}
      {[43, 37, 31].map((R) => <path key={R} d={`M${CX} ${CY - R}A${R} ${R} 0 0 1 ${CX + R} ${CY}`} fill="none" stroke="#c83c33" strokeWidth="3.4" strokeDasharray="4.2 1.5" />)}
      <path d="M54 14v24" stroke="#121212" strokeWidth="1.6" />
      {word("source", 97, 38, { fill: "#121212" })}
    </>
  ),

  /** a decision desk's call: black, one yellow, a tick */
  ddhq: () => (
    <>
      <rect width="108" height="108" rx="12" fill="#0c0c0f" />
      <rect x="1.5" y="1.5" width="105" height="105" rx="10.5" fill="none" stroke="#f5c400" strokeWidth="3" />
      <path d={arch(41, 25)} fill="#f5c400" />
      <path d="M43 58l8 8 15-18" fill="none" stroke="#f5c400" strokeWidth="5.5" strokeLinecap="square" />
      {word("inter", 93, 27)}
    </>
  ),

  /** newsprint: the arch in halftone dots, blackletter between two rules */
  broadsheet: () => {
    const d: ReactNode[] = [];
    for (let j = 0; j < 14; j++) for (let i = 0; i < 28; i++) {
      const x = 4 + i * 3.8 + (j % 2 ? 1.9 : 0), y = 14 + j * 3.4;
      const q = Math.hypot(x - CX, CY - y);
      if (q > 43 || q < 25.5 || y > CY) continue;
      const u = (x - 10) / 88;
      d.push(<circle key={`${i}.${j}`} cx={x.toFixed(1)} cy={y.toFixed(1)} r={(0.85 + 1.25 * Math.abs(u - 0.5) * 2).toFixed(2)} />);
    }
    return (
      <>
        <rect width="108" height="108" fill="#eeebe3" />
        <path d="M4 5.5h100M4 9h100M4 99h100M4 102.5h100" stroke="#141414" strokeWidth="1.6" />
        <g fill="#141414">{d}</g>
        <path d={arch(44, 25)} fill="none" stroke="#141414" strokeWidth="1.2" />
        {word("fraktur", 92, 34, { fill: "#141414" })}
      </>
    );
  },

  /** a drawing sheet: outlines, centre lines, a dimension */
  blueprint: () => (
    <>
      <rect width="108" height="108" fill="#0d3b72" />
      <path d={Array.from({ length: 8 }, (_, i) => `M${(i + 1) * 12} 0v108M0 ${(i + 1) * 12}h108`).join("")} stroke="#eaf3ff" strokeOpacity="0.16" strokeWidth="0.7" />
      <path d={arch()} fill="#eaf3ff" fillOpacity="0.12" stroke="#eaf3ff" strokeWidth="2" />
      <path d="M54 10v62M4 64h100" stroke="#ffe58a" strokeWidth="0.9" strokeDasharray="7 2 2 2" />
      <path d="M10 68v6M98 68v6M10 71h88M10 71l4-1.6v3.2zM98 71l-4-1.6v3.2z" stroke="#eaf3ff" strokeWidth="0.9" fill="#eaf3ff" />
      <path d={`M54 64L${54 + 44 * Math.cos(Math.PI / 4)} ${64 - 44 * Math.sin(Math.PI / 4)}`} stroke="#eaf3ff" strokeWidth="0.9" />
      {word("plex", 97, 27, { fill: "none", stroke: "#eaf3ff", sw: 1.5 })}
    </>
  ),

  /** sixteen colours on a text screen */
  terminal: () => (
    <>
      <rect width="108" height="108" fill="#000" />
      {pixelArch(18, ["#5555ff", "#5555ff", "#ff55ff", "#ff5555", "#ff5555"], false)}
      {dots(16, 72, 4.7, "#ffffff")}
    </>
  ),

  /** sealing wax, the mark pressed into it */
  charter: (id) => {
    const edge = Array.from({ length: 40 }, (_, i) => {
      const a = (i * Math.PI) / 20;
      const r = 50 + Math.sin(i * 2.1) * 1.8 + Math.sin(i * 0.9 + 1) * 2.4;
      return [54 + r * Math.cos(a), 54 + r * Math.sin(a)];
    });
    const blob = edge.map(([x, y], i) => {
      const [nx, ny] = edge[(i + 1) % edge.length];
      return `${i ? "" : `M${((x + edge[39][0]) / 2).toFixed(1)} ${((y + edge[39][1]) / 2).toFixed(1)}`}Q${x.toFixed(1)} ${y.toFixed(1)} ${((x + nx) / 2).toFixed(1)} ${((y + ny) / 2).toFixed(1)}`;
    }).join("") + "z";
    return (
      <>
        <defs>
          <radialGradient id={`${id}w`} cx="0.36" cy="0.28" r="0.85"><stop offset="0" stopColor="#d4493a" /><stop offset="0.5" stopColor="#a5201a" /><stop offset="1" stopColor="#6c0f0e" /></radialGradient>
        </defs>
        <path d={blob} fill={url(`${id}w`)} />
        <circle cx="54" cy="54" r="42.5" fill="#8f1914" stroke="#5e0c0b" strokeWidth="1.6" />
        <path d="M14.5 66a42.5 42.5 0 0 0 78 6" fill="none" stroke="#e57e6d" strokeOpacity="0.6" strokeWidth="1.6" strokeLinecap="round" />
        <g transform="translate(9 6.5) scale(0.83)">
          <path d={arch(40, 25)} transform="translate(1.6 2)" fill="#4f0908" />
          <path d={arch(40, 25)} transform="translate(-1 -1.2)" fill="#ee9a87" />
          <path d={arch(40, 25)} fill="#b52a20" />
          {word("fell", 93.6, 38, { x: 55.4, fill: "#4f0908" })}
          {word("fell", 91.6, 38, { x: 53.4, fill: "#ee9a87" })}
          {word("fell", 92.4, 38, { fill: "#c23b2d" })}
        </g>
      </>
    );
  },

  /** felt-tip on ruled paper */
  civics: () => (
    <>
      <rect width="108" height="108" rx="5" fill="#fdfdf6" />
      <path d="M0 22h108M0 38h108M0 54h108M0 70h108M0 86h108M0 102h108" stroke="#b9d0f0" strokeWidth="1.2" />
      <path d="M13 0v108" stroke="#f0a0b4" strokeWidth="1.4" />
      <g fill="none" strokeLinecap="round">
        <path d="M20 65C19 41 33 27 55 26" stroke="#1c7ed6" strokeWidth="9" />
        <path d="M27 64C27 47 38 36 56 34.5" stroke="#1c7ed6" strokeWidth="7" strokeOpacity="0.75" />
        <path d="M57 26C79 25 95 40 96 64" stroke="#e03131" strokeWidth="9" />
        <path d="M58 34.5C75 34 87 46 88.5 65" stroke="#e03131" strokeWidth="7" strokeOpacity="0.75" />
      </g>
      {word("marker", 97, 33, { x: 57, fill: "#1d2747" })}
      <path d="M62 8l3 6 6.5.6-5 4.4 1.6 6.5-6.1-3.5-5.7 3.5 1.5-6.5-5-4.4 6.5-.6z" fill="#ffd43b" stroke="#e8a800" strokeWidth="1" transform="rotate(14 62 16) translate(24 -2)" />
    </>
  ),

  /** an encyclopedia's engraving: an arch of cut stones, its keystone at the top */
  encyclopedia: (id) => (
    <>
      <defs><Down id={`${id}s`} y1={18} y2={66} stops={[[0, "#fbfbfb"], [1, "#c8ccd1"]]} /></defs>
      <rect x="0.7" y="0.7" width="106.6" height="106.6" fill="#f8f9fa" stroke="#a2a9b1" strokeWidth="1.4" />
      {Array.from({ length: 9 }, (_, i) => <path key={i} d={wedge(i * 20, i * 20 + 20, i === 4 ? 47 : 43, i === 4 ? 22 : 25)} fill={url(`${id}s`)} stroke="#202122" strokeWidth="1.5" strokeLinejoin="round" />)}
      <path d="M12 60l14 2M14 50l13 4M19 39l11 8M95 60l-14 2M93 50l-13 4M89 39l-11 8" stroke="#202122" strokeWidth="0.6" strokeOpacity="0.55" />
      <path d="M6 65h26M76 65h26" stroke="#202122" strokeWidth="1.5" />
      {word("georgia", 95, 31, { fill: "#202122" })}
    </>
  ),

  /** clear glass over colour */
  glass: (id) => (
    <>
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5ac8fa" /><stop offset="0.42" stopColor="#4f6bff" /><stop offset="0.72" stopColor="#af52de" /><stop offset="1" stopColor="#ff375f" /></linearGradient>
        <Down id={`${id}g`} y1={18} y2={66} stops={[[0, "#ffffff", 0.95], [0.5, "#ffffff", 0.6], [1, "#ffffff", 0.36]]} />
        <Down id={`${id}r`} stops={[[0, "#ffffff", 0.9], [0.4, "#ffffff", 0.1], [1, "#ffffff", 0.5]]} />
      </defs>
      <rect width="108" height="108" rx="25" fill={url(`${id}b`)} />
      <path d={arch()} transform="translate(0 2.5)" fill="#1a1060" fillOpacity="0.22" />
      <path d={arch()} fill={url(`${id}g`)} stroke="#fff" strokeOpacity="0.85" strokeWidth="1.2" />
      {word("interMid", 92, 28)}
      <rect x="1" y="1" width="106" height="106" rx="24" fill="none" stroke={url(`${id}r`)} strokeWidth="2" />
    </>
  ),

  /** Material You: a scalloped shape in the page's own tones */
  material: () => {
    const p = Array.from({ length: 96 }, (_, i) => {
      const a = (i * Math.PI) / 48, r = 50 + 3.4 * Math.cos(a * 12);
      return `${i ? "L" : "M"}${(54 + r * Math.cos(a)).toFixed(1)} ${(54 + r * Math.sin(a)).toFixed(1)}`;
    }).join("") + "z";
    return (
      <>
        <path d={p} fill="var(--md-primary-container, #eaddff)" />
        <path d={arch(37, 21, 61)} fill="var(--md-primary, var(--focus, #6750a4))" />
        {word("roboto", 84, 26, { fill: "var(--md-on-primary-container, var(--ink, #21005d))" })}
      </>
    );
  },

  /** Material Design 1: paper on paper, a long shadow falling to the corner */
  marshmallow: (id) => (
    <>
      <defs>
        <clipPath id={`${id}c`}><rect width="108" height="108" rx="9" /></clipPath>
        <linearGradient id={`${id}l`} x1="30" y1="30" x2="108" y2="108" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#1a237e" stopOpacity="0.5" /><stop offset="1" stopColor="#1a237e" stopOpacity="0" /></linearGradient>
      </defs>
      <rect width="108" height="108" rx="9" fill="#3f51b5" />
      <g clipPath={url(`${id}c`)}>
        <path d="M22.9 32.9L85.1 32.9 160 108V170H60L10 64z" fill={url(`${id}l`)} />
        <path d="M28 64a26 26 0 0 1 52 0z" fill="#3f51b5" />
      </g>
      <path d={wedge(0, 90)} fill="#ffffff" />
      <path d={wedge(90, 180)} fill="#ff4081" />
      {word("roboto", 91, 30)}
      <path d="M9 0.5h90" stroke="#fff" strokeOpacity="0.25" />
      <path d="M9 107.5h90" stroke="#1a237e" strokeOpacity="0.4" />
    </>
  ),

  /** Holo: a thin line of light on black */
  holo: () => (
    <>
      <rect width="108" height="108" rx="3" fill="#0a0d0f" />
      <rect x="1" y="1" width="106" height="106" rx="2" fill="none" stroke="#33b5e5" strokeWidth="2" strokeOpacity="0.75" />
      <g fill="none" stroke="#33b5e5">
        <path d={arch(42, 28)} strokeOpacity="0.16" strokeWidth="10" />
        <path d={arch(42, 28)} strokeOpacity="0.3" strokeWidth="5" />
        <path d={arch(42, 28)} stroke="#c9f1ff" strokeWidth="1.8" fill="#33b5e5" fillOpacity="0.3" />
      </g>
      {word("robotoLight", 92, 32, { fill: "#dff6ff" })}
    </>
  ),

  /** a GNOME app icon: flat colours on a thick tile, lit from above */
  adwaita: () => (
    <>
      <rect x="4" y="8" width="100" height="98" rx="17" fill="#c0bfbc" />
      <rect x="4" y="2" width="100" height="98" rx="17" fill="#f6f5f4" />
      <path d={arch(41, 24, 63)} fill="#1a5fb4" />
      <path d={wedge(60, 120, 41, 24, 63)} fill="#613583" />
      <path d={wedge(120, 180, 41, 24, 63)} fill="#a51d2d" />
      <path d={wedge(0, 60, 41, 24, 59.5)} fill="#3584e4" />
      <path d={wedge(60, 120, 41, 24, 59.5)} fill="#9141ac" />
      <path d={wedge(120, 180, 41, 24, 59.5)} fill="#e01b24" />
      {word("inter", 90, 29, { fill: "#3d3846" })}
    </>
  ),

  /** a Breeze app icon: a blue tile, a faint shadow falling away, a dark lower edge */
  breeze: (id) => (
    <>
      <defs>
        <Down id={`${id}b`} stops={[[0, "#46b9f2"], [1, "#1d74b3"]]} />
        <clipPath id={`${id}c`}><rect x="3" y="3" width="102" height="102" rx="10" /></clipPath>
      </defs>
      <rect x="3" y="4.5" width="102" height="102" rx="10" fill="#0d3a5c" />
      <rect x="3" y="3" width="102" height="102" rx="10" fill={url(`${id}b`)} />
      <g clipPath={url(`${id}c`)}><path d="M85.1 32.9L150 98V130H56L10 64H28a26 26 0 0 1 52 0h18z" fill="#0b3350" fillOpacity="0.22" /></g>
      <path d={arch()} fill="#fcfcfc" />
      <path d="M10 64h18M80 64h18" stroke="#a9cfe8" strokeWidth="2" />
      {word("noto", 91, 29, { fill: "#fcfcfc" })}
    </>
  ),

  /** a command room's plate: a hexagon, the arch as a gauge with its last segment in the red, a squeezed title */
  newgen: () => (
    <>
      <path d="M54 1L104 27.5V80.500L54 107 4 80.5V27.500z" fill="#050300" stroke="#ff8a00" strokeWidth="2.6" />
      <path d="M54 6.5L99 30.3V77.700L54 101.5 9 77.7V30.300z" fill="none" stroke="#ff8a00" strokeOpacity="0.4" strokeWidth="1" />
      {Array.from({ length: 7 }, (_, i) => <path key={i} d={wedge(i * 25.7 + 1.6, i * 25.7 + 24.1, 38, 23, 62)} fill={i === 6 ? "#ff2d2d" : i === 5 ? "#ff5a1f" : "#ff8a00"} />)}
      {word("title", 88, 33, { sx: 0.62, fill: "#fff" })}
    </>
  ),

  /** Aero: glass lit from below, a gloss across its upper half */
  aero: (id) => (
    <>
      <defs>
        <Down id={`${id}b`} stops={[[0, "#8fbfe8"], [0.48, "#2f6fb0"], [0.5, "#164a87"], [1, "#0a2a57"]]} />
        <radialGradient id={`${id}g`} cx="0.5" cy="1.02" r="0.72"><stop offset="0" stopColor="#7fe3ff" stopOpacity="0.95" /><stop offset="0.5" stopColor="#3aa2e8" stopOpacity="0.4" /><stop offset="1" stopColor="#3aa2e8" stopOpacity="0" /></radialGradient>
        <Sweep id={`${id}a`} c={["#3d7dff", "#a94be6", "#f0322c"]} />
        <Down id={`${id}s`} y1={18} y2={66} stops={[[0, "#ffffff", 0.8], [0.42, "#ffffff", 0.12], [0.43, "#ffffff", 0], [1, "#ffffff", 0.18]]} />
        <Down id={`${id}t`} y1={2} y2={52} stops={[[0, "#ffffff", 0.75], [1, "#ffffff", 0.12]]} />
        <clipPath id={`${id}c`}><rect x="2" y="2" width="104" height="104" rx="19" /></clipPath>
      </defs>
      <rect x="1" y="1" width="106" height="106" rx="20" fill={url(`${id}b`)} stroke="#0b2443" strokeWidth="2" />
      <rect x="1" y="1" width="106" height="106" rx="20" fill={url(`${id}g`)} />
      <path d={arch()} transform="translate(0 2)" fill="#04142c" fillOpacity="0.5" />
      <path d={arch()} fill={url(`${id}a`)} />
      <path d={arch()} fill={url(`${id}s`)} stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1" />
      {word("georgia", 91.5, 30, { fill: "#04142c" })}
      {word("georgia", 90, 30)}
      <g clipPath={url(`${id}c`)}><path d="M0 0h108v40C82 54 26 54 0 40z" fill={url(`${id}t`)} fillOpacity="0.55" /></g>
      <rect x="3" y="3" width="102" height="102" rx="18" fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1.4" />
    </>
  ),

  /** View: a dark pearl with an aurora in it */
  view: (id) => (
    <>
      <defs>
        <radialGradient id={`${id}b`} cx="0.5" cy="0.9" r="0.95"><stop offset="0" stopColor="#4fd8c0" /><stop offset="0.3" stopColor="#1c7f8f" /><stop offset="0.65" stopColor="#0a2f52" /><stop offset="1" stopColor="#030b18" /></radialGradient>
        <Sweep id={`${id}a`} c={["#4f8cff", "#b765ea", "#ff4a3d"]} />
        <Down id={`${id}t`} y1={3} y2={56} stops={[[0, "#ffffff", 0.85], [1, "#ffffff", 0.08]]} />
      </defs>
      <circle cx="54" cy="54" r="52" fill={url(`${id}b`)} stroke="#0a1a2c" strokeWidth="2" />
      <circle cx="54" cy="54" r="50.3" fill="none" stroke="#bfefff" strokeOpacity="0.55" strokeWidth="1.4" />
      <path d={arch(38, 23, 62)} fill={url(`${id}a`)} stroke="#ffffff" strokeOpacity="0.5" strokeWidth="0.8" />
      {word("open", 85, 25)}
      <ellipse cx="54" cy="27" rx="40" ry="23" fill={url(`${id}t`)} fillOpacity="0.6" />
    </>
  ),

  /** Metro: one colour, the word small in the corner like a tile's name */
  metro: () => (
    <>
      <rect width="108" height="108" fill="#1ba1e2" />
      <path d={arch(38, 22, 62)} fill="#fff" />
      {word("open", 98, 22, { x: 31 })}
    </>
  ),

  /** a 32 × 32 icon in sixteen colours */
  redmond: () => (
    <>
      <rect width="108" height="108" fill="#000080" />
      <path d="M0 108V0h108l-6.75 6.75H6.750v94.500z" fill="#8f8fe0" />
      <path d="M108 0v108H0l6.75-6.75h94.5V6.75z" fill="#00003a" />
      {pixelArch(32, ["#0000ff", "#0000ff", "#ff00ff", "#ff0000", "#ff0000"], true, "#000000")}
      {dots(20.5, 70.5, 4.2, "#ffffff")}
    </>
  ),

  /** Aqua: gel, with a highlight you could lick */
  aqua: (id) => (
    <>
      <defs>
        <Down id={`${id}b`} stops={[[0, "#2f6fe0"], [0.5, "#1a4fc0"], [1, "#7cc4ff"]]} />
        <Sweep id={`${id}a`} c={["#2c62ff", "#a63ee0", "#ff2a22"]} />
        <Down id={`${id}s`} y1={19} y2={64} stops={[[0, "#ffffff", 0.95], [0.38, "#ffffff", 0.25], [0.6, "#ffffff", 0], [1, "#ffffff", 0.45]]} />
        <Down id={`${id}t`} y1={3} y2={42} stops={[[0, "#ffffff", 0.95], [1, "#ffffff", 0.2]]} />
      </defs>
      <rect x="2" y="2" width="104" height="104" rx="26" fill={url(`${id}b`)} stroke="#123a8c" strokeWidth="1.6" />
      <rect x="9" y="4.5" width="90" height="36" rx="18" fill={url(`${id}t`)} fillOpacity="0.75" />
      <path d={arch()} transform="translate(0 3)" fill="#04123d" fillOpacity="0.4" />
      <path d={arch()} fill={url(`${id}a`)} stroke="#0b1c55" strokeOpacity="0.5" strokeWidth="0.8" />
      <path d={arch(42, 30, 62)} fill={url(`${id}s`)} />
      {word("georgia", 92, 30, { fill: "#0a1f5c" })}
      {word("georgia", 90.5, 30)}
    </>
  ),

  /** Fluent: three folded ribbons, each lying over the last */
  fluent: (id) => (
    <>
      <defs>
        <linearGradient id={`${id}1`} x1="10" y1="64" x2="44" y2="22" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#0f4fd6" /><stop offset="1" stopColor="#35b1ff" /></linearGradient>
        <linearGradient id={`${id}2`} x1="26" y1="30" x2="82" y2="30" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#4e3fd8" /><stop offset="1" stopColor="#c86bf0" /></linearGradient>
        <linearGradient id={`${id}3`} x1="70" y1="24" x2="98" y2="64" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#ff7aa8" /><stop offset="1" stopColor="#d3121f" /></linearGradient>
      </defs>
      <rect x="2" y="2" width="104" height="104" rx="20" fill="var(--panel, #fbfbfb)" stroke="var(--line, #e5e5e5)" strokeWidth="1.6" />
      <path d={wedge(0, 76)} fill={url(`${id}1`)} />
      <path d={wedge(52, 128)} transform="translate(1.5 1.8)" fill="#000" fillOpacity="0.2" />
      <path d={wedge(52, 126)} fill={url(`${id}2`)} />
      <path d={wedge(104, 180)} transform="translate(-1.5 1.5)" fill="#000" fillOpacity="0.2" />
      <path d={wedge(104, 180)} fill={url(`${id}3`)} />
      {word("open", 91, 29, { fill: "var(--ink, #1a1a1a)" })}
    </>
  ),

  /** Carbon: a black tile, the arch as a chart of three segments with IBM's two-pixel gaps */
  carbon: () => (
    <>
      <rect width="108" height="108" fill="#161616" />
      <path d={wedge(0, 74)} fill="#0f62fe" />
      <path d={wedge(78, 102)} fill="#a56eff" />
      <path d={wedge(106, 180)} fill="#fa4d56" />
      {word("plex", 92, 30)}
    </>
  ),

  /** high contrast: black, white and one yellow */
  contrast: () => (
    <>
      <rect x="3" y="3" width="102" height="102" fill="#000" stroke="#fff" strokeWidth="6" />
      <path d={arch(41, 23)} fill="#fff" />
      {word("atkinson", 93, 34, { fill: "#ffe500" })}
    </>
  ),
};
/** the arch alone, without its theme's tile, so it sits beside the name on the page. What would be white on a
 *  tile takes the page's ink or the theme's colour instead. */
const sweep = (c?: string[]): Draw => (id) => (
  <>
    <defs><Sweep id={`${id}a`} c={c} /></defs>
    <path fill={url(`${id}a`)} d={arch()} />
  </>
);
const flat = (fill: string): Draw => () => <path fill={fill} d={arch()} />;
const halves = (left: string, right: string): Draw => () => (
  <>
    <path d={wedge(0, 90)} fill={left} />
    <path d={wedge(90, 180)} fill={right} />
  </>
);
const thirds = (a: string, b: string, c: string, gap = 0): Draw => () => (
  <>
    <path d={wedge(0, 60 - gap)} fill={a} />
    <path d={wedge(60 + gap, 120 - gap)} fill={b} />
    <path d={wedge(120 + gap, 180)} fill={c} />
  </>
);
const ARCHES: Record<string, Draw> = {
  night: sweep(),
  /** the channel's bug: the sweep with a lit upper edge and a hard shade under it */
  altnet: (id) => (
    <>
      <defs><Sweep id={`${id}a`} c={["#1f5bff", "#a12be0", "#f5161f"]} /></defs>
      <path fill={url(`${id}a`)} d={arch()} />
      <path d={arch(33, 26)} fill="#000" fillOpacity="0.35" />
      <path d={arch(44, 41.5)} fill="#fff" fillOpacity="0.85" />
    </>
  ),
  /** Aero: coloured glass, its upper half glossed, a light line inside a dark edge */
  aero: (id) => (
    <>
      <defs>
        <Sweep id={`${id}a`} c={["#1f6bea", "#8d43d6", "#df2320"]} />
        <Down id={`${id}s`} y1={20} y2={64} stops={[[0, "#ffffff", 0.85], [0.44, "#ffffff", 0.3], [0.45, "#ffffff", 0], [0.75, "#ffffff", 0], [1, "#ffffff", 0.5]]} />
      </defs>
      <path d={arch(43, 27, 63)} fill={url(`${id}a`)} stroke="#16325c" strokeWidth="2" strokeLinejoin="round" />
      <path d={arch(41.2, 28.8, 62)} fill={url(`${id}s`)} stroke="#ffffff" strokeOpacity="0.75" strokeWidth="1.4" />
    </>
  ),
  /** View: the pearl's deep glass, an aurora lighting it from below */
  view: (id) => (
    <>
      <defs>
        <Sweep id={`${id}a`} c={["#1b7fd6", "#2a3f9e", "#c3263f"]} />
        <radialGradient id={`${id}g`} cx="54" cy="72" r="50" gradientUnits="userSpaceOnUse"><stop offset="0.45" stopColor="#7dffe0" stopOpacity="0.95" /><stop offset="0.75" stopColor="#5ad8d0" stopOpacity="0.35" /><stop offset="1" stopColor="#5ad8d0" stopOpacity="0" /></radialGradient>
        <Down id={`${id}s`} y1={20} y2={44} stops={[[0, "#ffffff", 0.9], [1, "#ffffff", 0.05]]} />
      </defs>
      <path d={arch(43, 27, 63)} fill={url(`${id}a`)} stroke="#06131f" strokeWidth="2" strokeLinejoin="round" />
      <path d={arch(43, 27, 63)} fill={url(`${id}g`)} />
      <path d={arch(41, 34, 62)} fill={url(`${id}s`)} />
    </>
  ),
  /** Aqua: gel. Deep at its edges, light pooling at the bottom, a sharp highlight along the top */
  aqua: (id) => (
    <>
      <defs>
        <Sweep id={`${id}a`} c={["#1550e8", "#9a35dc", "#ec1c18"]} />
        <Down id={`${id}s`} y1={20} y2={58} stops={[[0, "#ffffff", 0.98], [0.55, "#ffffff", 0.35], [1, "#ffffff", 0.05]]} />
        <Down id={`${id}b`} y1={40} y2={64} stops={[[0, "#ffffff", 0], [1, "#ffffff", 0.65]]} />
      </defs>
      <path d={arch(43.4, 26.6, 63.4)} fill={url(`${id}a`)} stroke="#0b1c55" strokeOpacity="0.7" strokeWidth="1.2" />
      <path d={arch(42, 28, 63)} fill={url(`${id}b`)} />
      <path d="M17 54C20 37 35 24.500 54 24.500S88 37 91 54C84 41 71 33.500 54 33.500S24 41 17 54z" fill={url(`${id}s`)} />
    </>
  ),
  /** Liquid Glass: clear, tinted by what is under it, a bright rim where the light catches */
  glass: (id) => (
    <>
      <defs>
        <Sweep id={`${id}a`} c={["#0a84ff", "#af52de", "#ff375f"]} />
        <linearGradient id={`${id}r`} x1="20" y1="20" x2="88" y2="66" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#fff" /><stop offset="0.4" stopColor="#fff" stopOpacity="0.25" /><stop offset="0.6" stopColor="#fff" stopOpacity="0.25" /><stop offset="1" stopColor="#fff" stopOpacity="0.95" /></linearGradient>
      </defs>
      <path d="M19 57.500a35 35 0 0 1 70 0" fill="none" stroke={url(`${id}a`)} strokeOpacity="0.82" strokeWidth="17" strokeLinecap="round" />
      <path d="M12.500 56.500a41.500 41.500 0 0 1 83 0" fill="none" stroke={url(`${id}r`)} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M26 58a28 28 0 0 1 56 0" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.6" strokeLinecap="round" />
    </>
  ),
  ballot: () => (
    <>
      {Array.from({ length: 9 }, (_, i) => {
        const a = 4 + (i * 172) / 8;
        const x = 54 - 37 * Math.cos((a * Math.PI) / 180), y = 58 - 35 * Math.sin((a * Math.PI) / 180);
        return <ellipse key={i} cx={x.toFixed(2)} cy={y.toFixed(2)} rx="8.6" ry="4.8" transform={`rotate(${a.toFixed(1)} ${x.toFixed(2)} ${y.toFixed(2)})`} fill={i < 5 ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" />;
      })}
    </>
  ),
  v1: halves("#2f6fc4", "#cf2a30"),
  /** rows of seats, a tick at the majority */
  nyt: () => (
    <>
      {[41.500, 34.500, 27.500].map((R) => (
        <g key={R} fill="none" strokeWidth="5" strokeDasharray="5 1.6">
          <path d={`M${CX - R} ${CY}A${R} ${R} 0 0 1 ${CX} ${CY - R}`} stroke="#1f6fb2" />
          <path d={`M${CX + R} ${CY}A${R} ${R} 0 0 0 ${CX} ${CY - R}`} stroke="#c83c33" />
        </g>
      ))}
      <path d="M54 17v27" stroke="currentColor" strokeWidth="2.4" />
    </>
  ),
  /** the desk's call: the arch over a tick */
  ddhq: () => (
    <>
      <path fill="#f5c400" d={arch(44, 29)} />
      <path d="M42 53l9 9 16-19" fill="none" stroke="#f5c400" strokeWidth="6.5" strokeLinecap="square" />
    </>
  ),
  /** engraved for the press: lines, not colour */
  broadsheet: () => (
    <g fill="none" stroke="currentColor">
      {[43, 38.6, 34.6, 31, 27.8].map((R, i) => <path key={R} d={`M${CX - R} ${CY}a${R} ${R} 0 0 1 ${2 * R} 0`} strokeWidth={3.4 - i * 0.5} />)}
      <path d="M8 64.800h21M79 64.800h21" strokeWidth="1.8" />
    </g>
  ),
  blueprint: () => (
    <>
      <path d={arch(43, 26)} fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="2.4" />
      <path d="M54 17v48M54 63.500L84.400 33.600" stroke="#ffe58a" strokeWidth="1.5" strokeDasharray="7 2 2 2" />
    </>
  ),
  terminal: () => <>{pixelArch(18, ["#5555ff", "#5555ff", "#ff55ff", "#ff5555", "#ff5555"], false)}</>,
  /** pressed in wax */
  charter: (id) => (
    <>
      <defs><radialGradient id={`${id}w`} cx="0.3" cy="0.1" r="1"><stop offset="0" stopColor="#d4493a" /><stop offset="0.55" stopColor="#a5201a" /><stop offset="1" stopColor="#6c0f0e" /></radialGradient></defs>
      <path d="M9.500 63c-1-14 5-28 16-37 9-7 18-9.500 29-9 12 0 23 4 31.500 13 9 9 13 21 12.500 33-.5 3-15 3.500-16.500 0-1.500-17-12-27-27-27.500S28 45 26.500 63c-1.500 3-16 3-17 0z" fill={url(`${id}w`)} />
      <path d="M17.500 59.500C18.500 39 34 25.500 54 25.500S90 39 90.700 59.500" fill="none" stroke="#5e0c0b" strokeWidth="2.6" strokeOpacity="0.75" />
      <path d="M15.500 58.500C17 37 33 23 54 23s37 14 38.500 35" fill="none" stroke="#f3a795" strokeWidth="1.800" strokeOpacity="0.9" />
    </>
  ),
  civics: () => (
    <g fill="none" strokeLinecap="round" strokeWidth="14">
      <path d="M17 60C17 36 33 26 53 26" stroke="#1c7ed6" />
      <path d="M57 26C79 26 91 40 91 60" stroke="#e03131" />
    </g>
  ),
  encyclopedia: () => <>{Array.from({ length: 9 }, (_, i) => <path key={i} d={wedge(i * 20, i * 20 + 20)} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />)}</>,
  material: flat("var(--md-primary, var(--focus, #6750a4))"),
  marshmallow: halves("currentColor", "#ff4081"),
  holo: () => <path d={arch(42, 28)} fill="#33b5e5" fillOpacity="0.35" stroke="#33b5e5" strokeWidth="2.6" />,
  /** GNOME's app icons: flat colours with a darker lip below, seen from the front */
  adwaita: () => (
    <>
      <path d={wedge(0, 60, 44, 27, 65)} fill="#1a5fb4" />
      <path d={wedge(60, 120, 44, 27, 65)} fill="#613583" />
      <path d={wedge(120, 180, 44, 27, 65)} fill="#a51d2d" />
      <path d={wedge(0, 60, 44, 27, 60.5)} fill="#3584e4" />
      <path d={wedge(60, 120, 44, 27, 60.5)} fill="#9141ac" />
      <path d={wedge(120, 180, 44, 27, 60.5)} fill="#e01b24" />
    </>
  ),
  /** KDE's: one blue, lit from above, folded where the light turns */
  breeze: (id) => (
    <>
      <defs><Down id={`${id}b`} y1={20} y2={64} stops={[[0, "#54c1f5"], [1, "#1d80c4"]]} /></defs>
      <path fill={url(`${id}b`)} d={arch()} />
      <path d={wedge(90, 180)} fill="#0b3a5c" fillOpacity="0.32" />
      <path d="M10 63h18M80 63h18" stroke="#0b3a5c" strokeOpacity="0.55" strokeWidth="2.400" />
    </>
  ),
  newgen: () => <>{Array.from({ length: 7 }, (_, i) => <path key={i} d={wedge(i * 25.7 + 1.6, i * 25.7 + 24.1)} fill={i === 6 ? "#ff2d2d" : i === 5 ? "#ff5a1f" : "#ff8a00"} />)}</>,
  /** panes of one flat colour, as the 8's own window */
  metro: () => <>{Array.from({ length: 4 }, (_, i) => <path key={i} d={wedge(i * 45 + (i ? 1.8 : 0), i * 45 + (i < 3 ? 43.2 : 45))} fill="#1ba1e2" />)}</>,
  redmond: () => <>{pixelArch(32, ["#0000ff", "#0000ff", "#ff00ff", "#ff0000", "#ff0000"], true, "#000000")}</>,
  /** three ribbons, each lying over the last */
  fluent: (id) => (
    <>
      <defs>
        <linearGradient id={`${id}1`} x1="10" y1="64" x2="44" y2="22" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#0f4fd6" /><stop offset="1" stopColor="#35b1ff" /></linearGradient>
        <linearGradient id={`${id}2`} x1="26" y1="30" x2="82" y2="30" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#4e3fd8" /><stop offset="1" stopColor="#c86bf0" /></linearGradient>
        <linearGradient id={`${id}3`} x1="70" y1="24" x2="98" y2="64" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#ff7aa8" /><stop offset="1" stopColor="#d3121f" /></linearGradient>
      </defs>
      <path d={wedge(0, 76)} fill={url(`${id}1`)} />
      <path d={wedge(48, 62)} fill="#000" fillOpacity="0.22" />
      <path d={wedge(54, 128)} fill={url(`${id}2`)} />
      <path d={wedge(102, 116)} fill="#000" fillOpacity="0.22" />
      <path d={wedge(108, 180)} fill={url(`${id}3`)} />
    </>
  ),
  carbon: thirds("#0f62fe", "#a56eff", "#fa4d56", 2),
  contrast: flat("currentColor"),
};
const themed = <T,>(of: Record<string, T>, theme: string): T | undefined => of[theme] ?? of[theme.replace(/-(dark|light)$/, "")];
/** the drawing for a theme (its light and dark sides share one; a style of the user's own has the icon's) */
export const logoFor = (theme: string): Draw => themed(SKINS, theme) ?? base;

/** The logo as the theme in use draws it: the icon (the default), the square logo, or the horizontal logo's arch. */
export function Logo({ size = 40, theme, className, form = "icon" }: { size?: number; theme?: string; className?: string; form?: LogoForm }) {
  const th = useTheme();
  const id = `lg${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const t = theme ?? th.id;
  const draw = form === "arch" ? themed(ARCHES, t) ?? ARCHES.night : logoFor(t);
  return (
    <Form.Provider value={form}>
      <svg className={`ea-logo ea-logo-${form}${className ? ` ${className}` : ""}`} viewBox={form === "arch" ? "8 16 92 50" : "0 0 108 108"} width={size} height={size} aria-hidden="true" focusable="false">
        {draw(id)}
      </svg>
    </Form.Provider>
  );
}

/** The browser tab's icon follows the theme too (the website only: an app keeps its own icon). It is
 *  drawn once out of sight and handed to the page's icon link. */
export function TabIcon() {
  const th = useTheme();
  const box = useRef<HTMLSpanElement>(null);
  const own = useRef<string | null>(null);
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel~="icon"][type="image/svg+xml"]');
    const svg = box.current?.querySelector("svg");
    if (!link || !svg) return;
    own.current ??= link.getAttribute("href");
    const plain = logoFor(th.id) === base;
    link.href = plain ? (own.current ?? link.href) : `data:image/svg+xml,${encodeURIComponent(svg.outerHTML.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"'))}`;
  }, [th.id]);
  return <span ref={box} hidden><Logo size={64} /></span>;
}
