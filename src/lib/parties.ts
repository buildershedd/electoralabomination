export type PartyId =
  | "D"
  | "R"
  | "L"
  | "G"
  | "C"
  | "F"
  | "P"
  | "U1"
  | "U2"
  | "U3"
  | "U4"
  | "U5"
  | "U6"
  | "U7"
  | "U8"
  | "U9"
  | "U10"
  | "U11"
  | "U12"
  | "U13"
  | "U14"
  | "U15"
  | "U16"
  | "U17"
  | "U18"
  | "U19"
  | "U20";

export type PartyMeta = {
  id: PartyId;
  name: string;
  short: string;
  color: string;
  colorMuted: string;
  textColor: string;
  /** Economic axis: -3 (far left) … +3 (far right) */
  econ: number;
  /** Diplomatic axis: -3 (globalist/internationalist) … +3 (nationalist/isolationist) */
  dipl: number;
  /** Cultural axis: -3 (far left / libertarian) … +3 (far right / traditionalist) */
  cult: number;
  /** How strongly the economic axis weights the vote-affinity distance for this party (1–3). */
  econImp: number;
  /** How strongly the diplomatic axis weights the vote-affinity distance for this party (1–3). */
  diplImp: number;
  /** How strongly the cultural axis weights the vote-affinity distance for this party (1–3). */
  cultImp: number;
};

/**
 * The seven canonical fixed parties. Always present in the data model,
 * always represented in the type system, and always selectable.
 */
export const FIXED_PARTY_IDS: PartyId[] = ["D", "R", "L", "G", "C", "F", "P"];

/**
 * Five "user slot" party IDs reserved for parties created at runtime via
 * the Create / Edit Party dialog. They are present in every `Record<PartyId, ...>`
 * so the data model stays statically typed, but they start "uninstantiated":
 * their default vote share is zero, and `Home.tsx` initialises them as removed
 * from the model. Calling Create Party promotes the next free slot to active.
 */
export const USER_SLOT_IDS: PartyId[] = [
  "U1", "U2", "U3", "U4", "U5",
  "U6", "U7", "U8", "U9", "U10",
  "U11", "U12", "U13", "U14", "U15",
  "U16", "U17", "U18", "U19", "U20",
];

export function isUserSlot(p: PartyId): boolean {
  return p.length > 1 && p[0] === "U" && !isNaN(Number(p.slice(1)));
}

/**
 * Default neutral grey palette used for any user slot before the user
 * picks a custom colour in the Create / Edit Party dialog. The lightness
 * step (38 / 60 / 32) mirrors the 7 fixed parties' colour / colorMuted /
 * textColor lightness pattern so the legend, sliders, and tied-state
 * blends still look coherent if a slot is instantiated without a custom
 * colour.
 */
function defaultUserSlot(id: PartyId, n: number): PartyMeta {
  return {
    id,
    name: `Party ${n}`,
    short: `P${n}`,
    color: "hsl(220, 8%, 45%)",
    colorMuted: "hsl(220, 8%, 62%)",
    textColor: "hsl(220, 12%, 32%)",
    econ: 0,
    dipl: 0,
    cult: 0,
    econImp: 2.0,
    diplImp: 2.0,
    cultImp: 2.0,
  };
}

export const PARTIES: Record<PartyId, PartyMeta> = {
  D: {
    id: "D",
    name: "Democratic",
    short: "Dem",
    color: "hsl(212, 75%, 42%)",
    colorMuted: "hsl(212, 65%, 60%)",
    textColor: "hsl(212, 75%, 38%)",
    econ: -1,
    dipl: -2,
    cult: -2.5,
    econImp: 2.5,
    diplImp: 2.5,
    cultImp: 3.0,
  },
  R: {
    id: "R",
    name: "Republican",
    short: "GOP",
    color: "hsl(358, 70%, 48%)",
    colorMuted: "hsl(358, 65%, 62%)",
    textColor: "hsl(358, 70%, 42%)",
    econ: 1,
    dipl: 2,
    cult: 2,
    econImp: 2.5,
    diplImp: 2.5,
    cultImp: 3.0,
  },
  L: {
    id: "L",
    name: "Libertarian",
    short: "Lib",
    color: "hsl(45, 90%, 48%)",
    colorMuted: "hsl(45, 85%, 62%)",
    textColor: "hsl(38, 80%, 38%)",
    econ: 3,
    dipl: 0,
    cult: 0,
    econImp: 3.0,
    diplImp: 2.0,
    cultImp: 2.5,
  },
  G: {
    id: "G",
    name: "Green",
    short: "Grn",
    color: "hsl(140, 55%, 38%)",
    colorMuted: "hsl(140, 45%, 55%)",
    textColor: "hsl(140, 55%, 32%)",
    econ: -3,
    dipl: -2.5,
    cult: -3,
    econImp: 3.0,
    diplImp: 2.5,
    cultImp: 3.0,
  },
  C: {
    id: "C",
    name: "Constitution",
    short: "Con",
    color: "hsl(20, 60%, 32%)",
    colorMuted: "hsl(20, 50%, 50%)",
    textColor: "hsl(20, 60%, 28%)",
    econ: 2.5,
    dipl: 3,
    cult: 3,
    econImp: 2.5,
    diplImp: 2.5,
    cultImp: 3.0,
  },
  F: {
    id: "F",
    name: "Reform",
    short: "Ref",
    color: "hsl(265, 55%, 48%)",
    colorMuted: "hsl(265, 45%, 65%)",
    textColor: "hsl(265, 55%, 40%)",
    econ: -0.5,
    dipl: 0,
    cult: 0,
    econImp: 2.0,
    diplImp: 2.5,
    cultImp: 2.0,
  },
  P: {
    id: "P",
    name: "Party for Socialism and Liberation",
    short: "PSL",
    color: "hsl(335, 75%, 45%)",
    colorMuted: "hsl(335, 60%, 62%)",
    textColor: "hsl(335, 75%, 38%)",
    econ: -3,
    dipl: -1,
    cult: -3,
    econImp: 3.0,
    diplImp: 2.5,
    cultImp: 2.5,
  },
  U1: defaultUserSlot("U1", 1),
  U2: defaultUserSlot("U2", 2),
  U3: defaultUserSlot("U3", 3),
  U4: defaultUserSlot("U4", 4),
  U5: defaultUserSlot("U5", 5),
  U6: defaultUserSlot("U6", 6),
  U7: defaultUserSlot("U7", 7),
  U8: defaultUserSlot("U8", 8),
  U9: defaultUserSlot("U9", 9),
  U10: defaultUserSlot("U10", 10),
  U11: defaultUserSlot("U11", 11),
  U12: defaultUserSlot("U12", 12),
  U13: defaultUserSlot("U13", 13),
  U14: defaultUserSlot("U14", 14),
  U15: defaultUserSlot("U15", 15),
  U16: defaultUserSlot("U16", 16),
  U17: defaultUserSlot("U17", 17),
  U18: defaultUserSlot("U18", 18),
  U19: defaultUserSlot("U19", 19),
  U20: defaultUserSlot("U20", 20),
};

export const PARTY_ORDER: PartyId[] = [
  "P",
  "G",
  "D",
  "F",
  "L",
  "C",
  "R",
  "U1",
  "U2",
  "U3",
  "U4",
  "U5",
  "U6",
  "U7",
  "U8",
  "U9",
  "U10",
  "U11",
  "U12",
  "U13",
  "U14",
  "U15",
  "U16",
  "U17",
  "U18",
  "U19",
  "U20",
];

export const THIRD_PARTIES: PartyId[] = ["L", "G", "C", "F", "P"];

export const TIED_COLOR = "hsl(220, 8%, 62%)";
export const TIED_TEXT_COLOR = "hsl(220, 10%, 38%)";

/**
 * Curated palette of preset colour swatches offered in the Create / Edit
 * Party dialog. Each entry is the canonical "full" HSL string; the dialog
 * derives `colorMuted` and `textColor` automatically with `deriveColorPalette`.
 */
export const PRESET_PARTY_COLORS: string[] = [
  "hsl(212, 75%, 42%)", // blue
  "hsl(358, 70%, 48%)", // red
  "hsl(45, 90%, 48%)", // gold
  "hsl(140, 55%, 38%)", // green
  "hsl(20, 60%, 32%)", // brown
  "hsl(265, 55%, 48%)", // purple
  "hsl(335, 75%, 45%)", // magenta
  "hsl(195, 75%, 42%)", // teal
  "hsl(28, 90%, 50%)", // orange
  "hsl(170, 60%, 38%)", // sea green
  "hsl(0, 0%, 25%)", // near-black
  "hsl(220, 8%, 55%)", // grey
];

/**
 * Parse an `hsl(h, s%, l%)` string into its three components. Returns
 * `null` when the input is not in that exact form (e.g. an `rgb(...)` string).
 */
export function parseHsl(
  color: string,
): { h: number; s: number; l: number } | null {
  const m = color.match(
    /hsl\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)%\s*,\s*(\d+(?:\.\d+)?)%\s*\)/,
  );
  if (!m) return null;
  return { h: +m[1], s: +m[2], l: +m[3] };
}

/**
 * Convert a `#rrggbb` hex string (as emitted by `<input type="color">`)
 * into an `hsl(h, s%, l%)` string with integer components.
 */
export function hexToHslString(hex: string): string {
  const m = hex.match(/^#?([0-9a-fA-F]{6})$/);
  if (!m) return "hsl(220, 8%, 45%)";
  const int = parseInt(m[1], 16);
  const r = ((int >> 16) & 0xff) / 255;
  const g = ((int >> 8) & 0xff) / 255;
  const b = (int & 0xff) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }
  return `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(
    l * 100,
  )}%)`;
}

/**
 * Convert an `hsl(h, s%, l%)` string into the `#rrggbb` form expected by
 * `<input type="color">`. Returns `#888888` if the input cannot be parsed.
 */
export function hslStringToHex(hslStr: string): string {
  const parsed = parseHsl(hslStr);
  if (!parsed) return "#888888";
  const { h, s, l } = parsed;
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) {
    r = c;
    g = x;
    b = 0;
  } else if (h < 120) {
    r = x;
    g = c;
    b = 0;
  } else if (h < 180) {
    r = 0;
    g = c;
    b = x;
  } else if (h < 240) {
    r = 0;
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    g = 0;
    b = c;
  } else {
    r = c;
    g = 0;
    b = x;
  }
  const to2 = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${to2(r)}${to2(g)}${to2(b)}`;
}

/**
 * Given any HSL colour string, derive the three-tone palette used across the
 * app: `color` (full saturation, mid-low lightness), `colorMuted` (lighter,
 * less saturated), and `textColor` (a slightly darker version of `color`
 * with high contrast against pale backgrounds).
 */
export function deriveColorPalette(baseHsl: string): {
  color: string;
  colorMuted: string;
  textColor: string;
} {
  const parsed = parseHsl(baseHsl);
  if (!parsed) {
    return {
      color: baseHsl,
      colorMuted: baseHsl,
      textColor: baseHsl,
    };
  }
  const { h, s, l } = parsed;
  const fullL = Math.max(28, Math.min(50, l));
  const mutedL = Math.min(72, fullL + 18);
  const mutedS = Math.max(35, Math.round(s * 0.85));
  const textL = Math.max(24, fullL - 4);
  return {
    color: `hsl(${h}, ${s}%, ${fullL}%)`,
    colorMuted: `hsl(${h}, ${mutedS}%, ${mutedL}%)`,
    textColor: `hsl(${h}, ${s}%, ${textL}%)`,
  };
}
