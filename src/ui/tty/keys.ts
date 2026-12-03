// The Terminal theme's keyboard: a mechanical click for every key, a deeper thunk for Enter and the
// space bar, all made on the fly with the Web Audio API (no sound files). The sound can be switched
// off with `sound off`, remembered in this browser.

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let on = (() => {
  try {
    return localStorage.getItem("ea-tty-sound") !== "off";
  } catch {
    return true;
  }
})();
export const soundOn = () => on;
export function setSound(v: boolean) {
  on = v;
  try {
    localStorage.setItem("ea-tty-sound", v ? "on" : "off");
  } catch {
    /* storage unavailable */
  }
}

function audio(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.08), ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

export type KeyKind = "key" | "space" | "enter" | "back";

/** one key going down: a short filtered burst of noise over a low knock, a little different every time */
export function keyClick(kind: KeyKind = "key") {
  if (!on) return;
  const c = audio();
  if (!c || !noise) return;
  if (c.state === "suspended") void c.resume();
  const t = c.currentTime + 0.002;
  const heavy = kind === "enter" || kind === "space";
  const out = c.createGain();
  out.gain.value = heavy ? 0.5 : 0.35;
  out.connect(c.destination);
  // the click of the switch
  const src = c.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = 0.9 + Math.random() * 0.3;
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = (heavy ? 1100 : kind === "back" ? 2600 : 1900) * (0.85 + Math.random() * 0.3);
  bp.Q.value = 1.4;
  const ng = c.createGain();
  const len = heavy ? 0.05 : 0.028;
  ng.gain.setValueAtTime(0.0001, t);
  ng.gain.exponentialRampToValueAtTime(1, t + 0.002);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(bp).connect(ng).connect(out);
  src.start(t);
  src.stop(t + len + 0.01);
  // the keycap bottoming out
  const o = c.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(heavy ? 150 : 230 + Math.random() * 40, t);
  o.frequency.exponentialRampToValueAtTime(heavy ? 70 : 120, t + 0.03);
  const og = c.createGain();
  og.gain.setValueAtTime(0.0001, t);
  og.gain.exponentialRampToValueAtTime(heavy ? 0.6 : 0.3, t + 0.003);
  og.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.07 : 0.035));
  o.connect(og).connect(out);
  o.start(t);
  o.stop(t + 0.09);
}

/** what a key press sounds like */
export const kindOf = (key: string): KeyKind | null => (key === "Enter" ? "enter" : key === " " ? "space" : key === "Backspace" || key === "Delete" ? "back" : key.length === 1 ? "key" : null);
