// What the browser gives the shared code and JavaScriptCore doesn't: storage, base64, text codecs, timers.
// __native is installed by the Swift host (Engine.swift) before this script runs.
declare const __native: { read(path: string): string | null; get(key: string): string | null; set(key: string, value: string | null): void; log(msg: string): void };
const g = globalThis as Record<string, unknown>;
if (typeof g.__native === "undefined") g.__native = { read: () => null, get: () => null, set: () => {}, log: () => {} };
// (__native.fetch and .fetched, the web requests of Weekly Elections, are looked for where they are used)
g.localStorage ??= {
  getItem: (k: string) => __native.get(k),
  setItem: (k: string, v: string) => __native.set(k, String(v)),
  removeItem: (k: string) => __native.set(k, null),
};
g.console ??= { log: (...a: unknown[]) => __native.log(a.join(" ")), warn: (...a: unknown[]) => __native.log(a.join(" ")), error: (...a: unknown[]) => __native.log(a.join(" ")) };
// timers: the shared code only uses them to debounce things the Mac app doesn't need
g.setTimeout ??= () => 0;
g.clearTimeout ??= () => {};
g.queueMicrotask ??= (f: () => void) => Promise.resolve().then(f);
// (Node 13, which the Windows app runs, lacks this)
if (!(Array.prototype as { at?: unknown }).at)
  Object.defineProperty(Array.prototype, "at", { value(this: unknown[], i: number) { return this[i < 0 ? this.length + i : i]; }, configurable: true, writable: true });
g.performance ??= { now: () => Date.now() };
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
g.btoa ??= (bin: string) => {
  let out = "";
  for (let i = 0; i < bin.length; i += 3) {
    const a = bin.charCodeAt(i), b = bin.charCodeAt(i + 1), c = bin.charCodeAt(i + 2);
    const n = (a << 16) | ((b || 0) << 8) | (c || 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bin.length ? B64[(n >> 6) & 63] : "=") + (i + 2 < bin.length ? B64[n & 63] : "=");
  }
  return out;
};
g.atob ??= (s: string) => {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, "");
  let out = "";
  for (let i = 0; i < clean.length; i += 4) {
    const n = (B64.indexOf(clean[i]) << 18) | (B64.indexOf(clean[i + 1]) << 12) | ((B64.indexOf(clean[i + 2]) & 63) << 6) | (B64.indexOf(clean[i + 3]) & 63);
    out += String.fromCharCode((n >> 16) & 255);
    if (clean[i + 2] !== undefined) out += String.fromCharCode((n >> 8) & 255);
    if (clean[i + 3] !== undefined) out += String.fromCharCode(n & 255);
  }
  return out;
};
class TE {
  encode(s: string): Uint8Array {
    const out: number[] = [];
    for (const ch of s) {
      let c = ch.codePointAt(0)!;
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
  }
}
class TD {
  decode(b?: Uint8Array | ArrayBuffer): string {
    if (!b) return "";
    const u = b instanceof Uint8Array ? b : new Uint8Array(b);
    let s = "";
    for (let i = 0; i < u.length; ) {
      const a = u[i++];
      let c = a;
      if (a >= 0xf0) c = ((a & 7) << 18) | ((u[i++] & 63) << 12) | ((u[i++] & 63) << 6) | (u[i++] & 63);
      else if (a >= 0xe0) c = ((a & 15) << 12) | ((u[i++] & 63) << 6) | (u[i++] & 63);
      else if (a >= 0xc0) c = ((a & 31) << 6) | (u[i++] & 63);
      s += String.fromCodePoint(c);
    }
    return s;
  }
}
g.TextEncoder ??= TE;
g.TextDecoder ??= TD;
g.location ??= { hash: "", href: "app://electoral-abomination/", pathname: "/", search: "" };
g.structuredClone ??= (v: unknown) => JSON.parse(JSON.stringify(v));
export {};
