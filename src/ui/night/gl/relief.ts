// The results as a raised map: any of the night's maps (a country, a region, the world) drawn flat by maps.ts, then
// stood up in a shader. The colours are one picture and the heights another, so states rise as they are called.
import * as THREE from "three";
import type { Night, NightNow } from "../../../engine/night.ts";
import type { Settings } from "../../../engine/types.ts";
import { drawNation, type Counties, type MapPal } from "../maps.ts";

const HEIGHTS: MapPal = { bg: "#000000", grey: "#707070", open: "#484848", line: "rgba(0,0,0,0.55)", line2: "rgba(0,0,0,0)", close: "rgba(0,0,0,0)" };
const NONE: Counties = new Map();

export class ReliefMap {
  readonly mesh: THREE.Mesh;
  private color: HTMLCanvasElement;
  private high: [HTMLCanvasElement, HTMLCanvasElement];
  private texs: [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture];
  private mat: THREE.ShaderMaterial;
  private side = 0;
  private key = "";
  private hkey = "";
  private mixT = 1;
  constructor(private w: number, private h: number, lite: boolean, private pal: MapPal, glow: string, private low = 0) {
    const mk = (cw: number, ch: number) => {
      const c = document.createElement("canvas");
      c.width = cw;
      c.height = ch;
      return c;
    };
    const k = lite ? 0.6 : 1;
    const W = Math.round(1536 * k), H = Math.round((W * h) / w);
    this.color = mk(W, H);
    this.high = [mk(W >> 1, H >> 1), mk(W >> 1, H >> 1)];
    const tex = (c: HTMLCanvasElement, srgb: boolean) => {
      const t = new THREE.CanvasTexture(c);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.generateMipmaps = srgb;
      t.minFilter = srgb ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      t.anisotropy = srgb ? 8 : 1;
      t.premultiplyAlpha = false;
      return t;
    };
    this.texs = [tex(this.color, true), tex(this.high[0], false), tex(this.high[1], false)];
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.texs[0] }, h0: { value: this.texs[1] }, h1: { value: this.texs[2] }, blend: { value: 1 }, glow: { value: new THREE.Color(glow) }, time: { value: 0 }, px: { value: new THREE.Vector2(1 / (W >> 1), 1 / (H >> 1)) } },
      defines: { STEPS: lite ? 26 : 56 },
      transparent: true,
      vertexShader: /* glsl */ `
        varying vec3 vP; varying vec3 vEye;
        void main(){ vP = position + vec3(0., .5, 0.); vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz + vec3(0., .5, 0.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map, h0, h1; uniform float blend, time; uniform vec3 glow; uniform vec2 px;
        varying vec3 vP; varying vec3 vEye;
        vec2 at(vec3 p){ return vec2(p.x + .5, .5 - p.z); }
        float high(vec2 u){ vec4 a = texture2D(h0, u), b = texture2D(h1, u); return mix(a.r * a.a, b.r * b.a, blend) * step(.0, min(min(u.x, u.y), min(1. - u.x, 1. - u.y))); }
        void main(){
          vec3 d = normalize(vP - vEye), p = vP;
          vec3 inv = 1. / d;
          vec3 far = max((vec3(-.5, 0., -.5) - p) * inv, (vec3(.5, 1., .5) - p) * inv);
          float end = min(far.x, min(far.y, far.z));
          float dt = end / float(STEPS), t = 0.; bool hit = false;
          for (int i = 0; i <= STEPS; i++) { vec3 q = p + d * t; if (q.y <= high(at(q)) && high(at(q)) > .02) { hit = true; break; } t += dt; }
          if (!hit) discard;
          float a = max(0., t - dt), b = t;
          for (int i = 0; i < 6; i++) { float m = (a + b) * .5; vec3 q = p + d * m; if (q.y <= high(at(q))) b = m; else a = m; }
          vec3 q = p + d * b; vec2 u = at(q); float hh = high(u);
          vec2 inn = u + normalize(vec2(d.x, -d.z)) * px * 4.;
          vec4 c = texture2D(map, u); bool rim = c.a < .97; if (rim) c = texture2D(map, inn); c.rgb /= max(c.a, .3);
          bool top = q.y > hh - .07 && t < end + dt;
          // edges catch the light from above and behind
          float hx = high(u + vec2(px.x * 1.5, 0.)) - high(u - vec2(px.x * 1.5, 0.)), hz = high(u + vec2(0., px.y * 1.5)) - high(u - vec2(0., px.y * 1.5));
          float edge = clamp(-hx * .5 - hz * -.8, -.5, 1.);
          float shade = high(u + vec2(-.004, .006)) - hh;
          vec3 col = c.rgb;
          if (top) { col *= 1.05 - clamp(shade, 0., .4) * .9; col += (col * .6 + .14) * max(0., edge) * .8; }
          else { vec3 deep = texture2D(map, inn).rgb; col = mix(deep * .10, deep * .55, smoothstep(0., 1., q.y / max(hh, .01))) + glow * .08 * (1. - q.y / max(hh, .01)); }
          float sheen = smoothstep(.0, .05, abs(fract((u.x + u.y * .35) * .7 - time * .07) - .5)); col += (1. - sheen) * .10 * float(top);
          gl_FragColor = vec4(col, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.mat);
    this.mesh.scale.set(w, w * 0.036, h);
  }
  /** draw it all again next time (another night) */
  forget() {
    this.key = this.hkey = "";
  }
  private quiet = false;
  /** redraw what has changed by this minute */
  update(night: Night, now: NightNow, counties: Counties, settings: Settings, minute: number, clock: number, dt: number) {
    this.mat.uniforms.time.value = clock;
    if (this.mixT < 1) this.mixT = Math.min(1, this.mixT + dt / 0.9);
    const e = this.mixT, back = 1 + 2.4 * (e - 1) ** 3 + 1.4 * (e - 1) ** 2;
    this.mat.uniforms.blend.value = this.side ? back : 1 - back;
    const key = `${minute}|${counties.size}`;
    if (key === this.key) return;
    this.key = key;
    drawNation(this.color.getContext("2d")!, this.color.width, this.color.height, night, now, counties, settings, this.pal, this.low);
    this.texs[0].needsUpdate = true;
    const hkey = now.contests.map((x) => (x.status === "called" ? 2 : x.status === "open" ? 0 : 1)).join("");
    if (hkey === this.hkey) return;
    const first = !this.hkey;
    this.hkey = hkey;
    this.side ^= 1;
    const c = this.high[this.side];
    const white = { ...night, parties: night.parties.map((p) => ({ ...p, color: "#ffffff", colorDark: undefined })) } as Night;
    drawNation(c.getContext("2d")!, c.width, c.height, white, now, NONE, settings, HEIGHTS, this.low);
    this.texs[1 + this.side].needsUpdate = true;
    this.mixT = first || this.quiet ? 1 : 0;
    this.mat.uniforms.blend.value = this.side ? this.mixT : 1 - this.mixT;
  }
  dispose() {
    this.texs.forEach((t) => t.dispose());
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
