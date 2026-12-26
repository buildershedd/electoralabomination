// The studios. Each network's set is built from the same kit (floor, video wall, touch wall, desk, light fins,
// rigging) in its own colours and shapes, with pieces only it has.
import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { LookId } from "../looks.ts";
import type { Palette } from "./screens.ts";

export interface SetSpec {
  pal: Palette;
  /** the desk: how wide it wraps, straight or round */
  desk: "arc" | "round" | "wing";
  fins: "slats" | "slant" | "columns" | "none";
  floor: string;
  rough: number;
  /** key light warmth, the coloured lights from behind */
  sun: string;
  rim: [string, string];
  ambient: number;
}

export function specOf(look: LookId, accent: string, wall: string): SetSpec {
  if (look === "board") return { pal: { key: "#2f6bff", second: "#ffffff", dark: "#12307e", deep: "#061238", ink: "#ffffff", light: false }, desk: "wing", fins: "columns", floor: "#0b1a45", rough: 0.16, sun: "#fff6ea", rim: ["#7fa8ff", "#ffffff"], ambient: 0.62 };
  if (look === "alert") return { pal: { key: "#ff2430", second: "#ffffff", dark: "#0d2a78", deep: "#050f33", ink: "#ffffff", light: false }, desk: "wing", fins: "slant", floor: "#0a1433", rough: 0.14, sun: "#ffeedd", rim: ["#ff4a4a", "#5a8cff"], ambient: 0.5 };
  if (look === "public") return { pal: { key: "#e1001a", second: "#ffffff", dark: "#303238", deep: "#0f1013", ink: "#ffffff", light: false }, desk: "round", fins: "columns", floor: "#1a1b1f", rough: 0.22, sun: "#fff8f0", rim: ["#ffffff", "#ff4a55"], ambient: 0.6 };
  if (look === "central") return { pal: { key: "#f2c14e", second: "#c8102e", dark: "#7a0a0e", deep: "#3a0406", ink: "#ffe9b0", light: false }, desk: "arc", fins: "none", floor: "#5a0b0b", rough: 0.4, sun: "#ffe8c6", rim: ["#ffd08a", "#ff9a70"], ambient: 0.75 };
  const c = new THREE.Color(wall === "#0b0b0e" ? "#1a1420" : wall);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  const dark = new THREE.Color().setHSL(hsl.h, Math.min(0.75, hsl.s + 0.05), 0.2), deep = new THREE.Color().setHSL(hsl.h, Math.min(0.7, hsl.s), 0.055);
  return { pal: { key: accent, second: "#ff2d55", dark: `#${dark.getHexString()}`, deep: `#${deep.getHexString()}`, ink: "#ffffff", light: false }, desk: "arc", fins: "slats", floor: `#${deep.clone().multiplyScalar(1.4).getHexString()}`, rough: 0.15, sun: "#fff1e2", rim: [accent, "#ff5a8a"], ambient: 0.5 };
}

export interface Screen {
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
}
export function screen(w: number, h: number): Screen {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { canvas, tex };
}

export const WALL = { w: 4.7, h: 2.64, at: new THREE.Vector3(-5.0, 1.86, -0.7), turn: 0.5 };
/** a point on the touch wall (0..1 across, 0..1 down) in the world */
export function onWall(u: number, v: number, off = 0.03): THREE.Vector3 {
  return new THREE.Vector3((u - 0.5) * WALL.w, (0.5 - v) * WALL.h, off).applyAxisAngle(new THREE.Vector3(0, 1, 0), WALL.turn).add(WALL.at);
}
export const MAP = { w: 7.2, h: 4.5, z: 4.15 };

/** an emitter that ignores the lights: `gain` over 1 glows */
export const glow = (color: string, gain = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(gain), toneMapped: false });

export interface Built {
  group: THREE.Group;
  back: Screen;
  wall: Screen;
  desk: Screen;
  uniforms: { time: { value: number }; pulse: { value: number }; hue: { value: THREE.Color } };
  beams: THREE.Mesh[];
  /** where hosts sit and the desk's top */
  seats: { at: [number, number, number]; turn: number }[];
  own: { dispose(): void }[];
  mirror: Reflector | null;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.rotateY(ry);
  g.translate(x, y, z);
  return g;
};
const tube = (pts: [number, number, number][], r: number, n = 40) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, 10);

/** a ring segment lying flat, bevelled, `h` thick */
function slab(r0: number, r1: number, half: number, h: number, bevel: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const A = Math.PI / 2;
  s.absarc(0, 0, r1, A - half, A + half, false);
  s.absarc(0, 0, r0, A + half, A - half, true);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 72 });
  // the shape's +y becomes the front (+z)
  g.rotateX(Math.PI / 2);
  return g;
}
/** the front of a curved desk, with the picture running across it */
function apron(r: number, half: number, y0: number, y1: number): THREE.BufferGeometry {
  const n = 80;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = -half + (2 * half * i) / n;
    for (const [y, k] of [[y0, 0], [y1, 1]]) {
      const rr = r - (1 - k) * 0.12;
      pos.push(Math.sin(a) * rr, y, Math.cos(a) * rr);
      uv.push(i / n, k);
    }
    if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** props on the desk: mugs, papers, tablets, pens */
function props(group: THREE.Group, own: Built["own"], y: number, seats: Built["seats"], key: string) {
  const mugShape = [[0, 0], [0.034, 0], [0.038, 0.006], [0.04, 0.05], [0.0405, 0.092], [0.0385, 0.094], [0.0365, 0.09], [0.0355, 0.02], [0.0, 0.016]].map(([x, z]) => new THREE.Vector2(x, z));
  const mug = mergeGeometries([new THREE.LatheGeometry(mugShape, 40), new THREE.TorusGeometry(0.026, 0.0055, 10, 24, Math.PI * 1.1).rotateZ(-Math.PI * 0.55).translate(0.04, 0.048, 0)])!;
  const paper = new THREE.PlaneGeometry(0.21, 0.297, 6, 1).rotateX(-Math.PI / 2);
  const slate = new THREE.BoxGeometry(0.25, 0.007, 0.18);
  const glass = new THREE.PlaneGeometry(0.236, 0.166).rotateX(-Math.PI / 2);
  const coffee = new THREE.CircleGeometry(0.0358, 24).rotateX(-Math.PI / 2);
  const mats = { mugs: [key, "#f5f5f2"].map((c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.25, clearcoat: 0.8 })), paper: new THREE.MeshStandardMaterial({ color: "#f4f2ec", roughness: 0.9, side: THREE.DoubleSide }), slate: new THREE.MeshStandardMaterial({ color: "#15171c", roughness: 0.35, metalness: 0.6 }), glass: glow("#5fb4ff", 0.55), coffee: new THREE.MeshStandardMaterial({ color: "#24120a", roughness: 0.15 }) };
  own.push(mug, paper, slate, glass, coffee, ...mats.mugs, mats.paper, mats.slate, mats.glass, mats.coffee);
  seats.forEach((s, i) => {
    const g = new THREE.Group();
    g.position.set(s.at[0], y, s.at[2]);
    g.rotation.y = s.turn;
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, yy: number, z: number, ry = 0, shadow = true) => {
      const q = new THREE.Mesh(geo, m);
      q.position.set(x, yy, z);
      q.rotation.y = ry;
      q.castShadow = shadow;
      q.receiveShadow = true;
      g.add(q);
    };
    const d = i ? -1 : 1;
    add(mug, mats.mugs[i % 2], -d * 0.33, 0, 0.42, d * 0.8 + 1.4);
    add(coffee, mats.coffee, -d * 0.33, 0.078, 0.42, 0, false);
    for (let k = 0; k < 4; k++) add(paper, mats.paper, 0.02 * d + k * 0.004, 0.0015 + k * 0.0012, 0.47 + k * 0.003, d * (0.08 + k * 0.05), false);
    add(slate, mats.slate, d * 0.31, 0.004, 0.44, -d * 0.22);
    add(glass, mats.glass, d * 0.31, 0.0082, 0.44, -d * 0.22, false);
    group.add(g);
  });
}

export function buildSet(look: LookId, spec: SetSpec, lite: boolean): Built {
  const { pal } = spec;
  const group = new THREE.Group();
  const own: Built["own"] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => (own.push(x), x);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, o: { cast?: boolean; receive?: boolean; heavy?: boolean } = {}) => {
    const m = new THREE.Mesh(keep(geo), mat);
    m.castShadow = !!o.cast;
    m.receiveShadow = o.receive !== false;
    group.add(m);
    return m;
  };
  const uniforms: Built["uniforms"] = { time: { value: 0 }, pulse: { value: 0 }, hue: { value: new THREE.Color(pal.key) } };

  // the floor: dark gloss, with rings of light round the map
  const ftex = screen(1024, 1024);
  keep(ftex.tex);
  {
    const g = ftex.canvas.getContext("2d")!;
    g.fillStyle = spec.floor;
    g.fillRect(0, 0, 1024, 1024);
    g.strokeStyle = pal.light ? "rgba(0,0,0,.09)" : "rgba(255,255,255,.055)";
    g.lineWidth = 1.5;
    for (let i = 0; i <= 1024; i += 64) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i, 1024);
      g.moveTo(0, i);
      g.lineTo(1024, i);
      g.stroke();
    }
    ftex.tex.wrapS = ftex.tex.wrapT = THREE.RepeatWrapping;
    ftex.tex.repeat.set(3, 3);
  }
  const floor = add(new THREE.CircleGeometry(15, 64).rotateX(-Math.PI / 2), keep(new THREE.MeshStandardMaterial({ map: ftex.tex, roughness: 0.42 + spec.rough, metalness: 0.2 })));
  floor.position.z = 1;
  let mirror: Reflector | null = null;
  if (!lite) {
    // what the gloss mirrors, softened and fading with height
    mirror = new Reflector(new THREE.CircleGeometry(14, 48), {
      textureWidth: 960, textureHeight: 540, clipBias: 0.002, multisample: 0,
      shader: {
        name: "Gloss",
        uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, amount: { value: pal.light ? 0.1 : 0.3 } },
        vertexShader: "uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv = textureMatrix * vec4(position,1.); vW = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
        fragmentShader: `uniform sampler2D tDiffuse; uniform float amount; varying vec4 vUv; varying vec3 vW;
          void main(){ vec2 u = vUv.xy / vUv.w; vec3 c = vec3(0.); float w = 0.;
            for (int i=-2;i<=2;i++) for (int j=-3;j<=3;j++) { float k = 1. - (abs(float(i))/3.5 + abs(float(j))/5.) * .7; c += min(texture2D(tDiffuse, u + vec2(float(i)*.0016, float(j)*.0042)).rgb, vec3(1.6)) * k; w += k; }
            vec3 v = normalize(cameraPosition - vW); float f = .28 + .72 * pow(1. - max(0., v.y), 2.);
            gl_FragColor = vec4(c / w * f * amount, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      },
    });
    const m = mirror.material as THREE.ShaderMaterial;
    m.transparent = true;
    m.blending = THREE.AdditiveBlending;
    m.depthWrite = false;
    mirror.rotation.x = -Math.PI / 2;
    mirror.position.set(0, 0.004, 1);
    group.add(mirror);
    own.push({ dispose: () => mirror!.dispose() });
  }
  const ringMat = keep(glow(pal.key, 1.5));
  const ring = (r: number, w: number, z: number, mat: THREE.Material) => {
    const m = add(new THREE.RingGeometry(r, r + w, 96).rotateX(-Math.PI / 2), mat, { receive: false });
    m.position.set(0, 0.008, z);
    m.scale.set(1.28, 1, 0.86);
  };
  ring(3.42, 0.035, MAP.z, ringMat);
  ring(3.62, 0.012, MAP.z, keep(glow(pal.second, 0.8)));

  // a plinth under the map
  const plinth = add(new THREE.CylinderGeometry(3.4, 3.46, 0.05, 96), keep(new THREE.MeshStandardMaterial({ color: pal.light ? "#f2f3f6" : pal.deep, roughness: 0.3, metalness: 0.4 })), {});
  plinth.scale.set(1.28, 1, 0.86);
  plinth.position.set(0, 0.012, MAP.z);

  // the video wall: moving light behind, the picture in front
  const back = screen(2048, 520);
  keep(back.tex);
  const R = 8.6, HALF = 0.86, BH = 4.1;
  const wallGeo = new THREE.CylinderGeometry(R, R, BH, 96, 1, true, Math.PI - HALF, HALF * 2);
  const wallMat = keep(new THREE.ShaderMaterial({
    uniforms: { map: { value: back.tex }, time: uniforms.time, pulse: uniforms.pulse, hue: uniforms.hue, a: { value: new THREE.Color(pal.key) }, b: { value: new THREE.Color(pal.second) }, d: { value: new THREE.Color(pal.dark) }, e: { value: new THREE.Color(pal.deep) }, light: { value: pal.light ? 1 : 0 }, flag: { value: look === "alert" ? 1 : 0 }, slant: { value: look === "alert" ? 0.55 : look === "public" ? 0 : 0.28 } },
    side: THREE.BackSide,
    vertexShader: "varying vec2 vUv; void main(){ vUv = vec2(1.-uv.x, uv.y); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `uniform sampler2D map; uniform float time, pulse, light, flag, slant; uniform vec3 a, b, d, e, hue; varying vec2 vUv;
      float hash(float n){ return fract(sin(n*91.7)*4373.1); }
      void main(){ vec2 u = vUv; vec3 c = mix(e, d, smoothstep(0., 1., u.y) * .7 + .2 * sin(u.x * 5. + time * .15));
        // blades of light sliding across
        for (int i = 0; i < 7; i++) { float n = float(i); float w = .012 + .05 * hash(n + 3.); float x = fract(hash(n) + time * (.012 + .02 * hash(n + 9.)) * (mod(n, 2.) < 1. ? 1. : -1.)) * 1.3 - .15;
          float k = abs(u.x + (u.y - .5) * slant * .25 - x) / w; float s = max(0., 1. - k); vec3 t = mod(n, 3.) < 1. ? b : a; c = mix(c, mix(c, t, .75), s * s * (light > .5 ? .22 : .5)); }
        // pools of the second colour and of violet drifting about, a warm band low down, a different side brighter by turns
        float soft = light > .5 ? .35 : 1.;
        vec2 p1 = vec2(.16 + .09 * sin(time * .07), .78 + .1 * cos(time * .05)), p2 = vec2(.83 + .08 * cos(time * .06), .7 + .12 * sin(time * .045)), p3 = vec2(.5 + .3 * sin(time * .032), .06);
        vec2 sq = vec2(2.9, 1.);
        c = mix(c, a, soft * .55 * smoothstep(1., 0., length((u - p1) * sq)));
        c = mix(c, b, soft * .5 * smoothstep(1., 0., length((u - p2) * sq)));
        c = mix(c, vec3(.2, .02, .34), soft * .6 * smoothstep(1.2, 0., length((u - p3) * vec2(2.2, 1.7))));
        c += mix(a, b, smoothstep(.2, .8, u.x + .25 * sin(time * .04))) * soft * .09 * smoothstep(.55, 0., u.y);
        if (flag > .5) {
          // the flag, rippling the width of the wall
          float wv = sin(u.x * 9. - time * .9) * .035 + sin(u.x * 21. - time * 1.6 + u.y * 3.) * .012;
          float y = u.y + wv; float lit = .62 + .5 * cos(u.x * 9. - time * .9 + .9) * .5 + .12 * sin(u.x * 21. - time * 1.6);
          vec3 fl = mix(vec3(.86, .88, .95), vec3(.62, .015, .035), step(.5, fract(y * 5.5)));
          vec2 sg = vec2(u.x * 34., y * 11.); sg.x += .5 * mod(floor(sg.y), 2.); vec2 q = fract(sg) - .5; float an = atan(q.x, q.y); float rr = length(q);
          float star = smoothstep(.03, .0, rr - .2 * (.62 + .38 * cos(5. * an)));
          vec3 cn = mix(vec3(.012, .045, .24), vec3(.95), star);
          fl = mix(fl, cn, step(u.x, .36) * step(.36, y)); c = mix(c, fl * lit, .82); }
        c = mix(c, hue, pulse * .55 * (.5 + .5 * sin(u.x * 40. - time * 14.)));
        // the panels the wall is made of
        vec2 g = abs(fract(u * vec2(20., 5.)) - .5); float seam = smoothstep(.488, .499, max(g.x, g.y)); c *= 1. - seam * .22;
        vec4 p = texture2D(map, u); c = mix(c, p.rgb, p.a);
        gl_FragColor = vec4(c * (light > .5 ? .92 : 1.12), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const bw = add(wallGeo, wallMat, { receive: false });
  bw.position.set(0, 2.42, 2.9);
  // its frame: a lit edge above and below
  for (const [y, mat] of [[4.52, keep(glow(pal.key, 1.8))], [0.33, keep(glow(pal.second, 1.1))]] as const) {
    const m = add(new THREE.CylinderGeometry(R - 0.02, R - 0.02, 0.055, 96, 1, true, Math.PI - HALF, HALF * 2), mat, { receive: false });
    (mat as THREE.MeshBasicMaterial).side = THREE.BackSide;
    m.position.set(0, y, 2.9);
  }

  // what flanks it
  const metal = keep(new THREE.MeshStandardMaterial({ color: pal.light ? "#e6e8ec" : pal.dark, roughness: 0.32, metalness: 0.7 }));
  const chrome = keep(new THREE.MeshStandardMaterial({ color: "#dfe5ee", roughness: 0.14, metalness: 1 }));
  const finLit = keep(glow(pal.key, 1.5)), finLit2 = keep(glow(pal.second, 1.2));
  const solid: THREE.BufferGeometry[] = [], lit: THREE.BufferGeometry[] = [], lit2: THREE.BufferGeometry[] = [];
  if (spec.fins !== "none")
    for (const s of [-1, 1])
      for (let i = 0; i < 9; i++) {
        const a = Math.PI + s * (HALF + 0.05 + i * 0.075);
        const r = R - 0.1 - i * 0.05;
        const x = Math.sin(a) * r, z = Math.cos(a) * r + 2.9;
        const h = 4.9 - i * 0.12;
        const wide = spec.fins === "columns" ? 0.34 : 0.13;
        if (spec.fins === "columns" && i % 2) {
          lit.push(box(0.06, h, 0.06, x, h / 2, z, a));
          continue;
        }
        const g = box(wide, h, 0.42, 0, h / 2, 0);
        const l = box(0.028, h - 0.1, 0.02, 0, h / 2, 0.225);
        for (const q of [g, l]) {
          if (spec.fins === "slant") q.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0.24 * -s, 0, 0, 0));
          q.rotateY(a - Math.PI);
          q.translate(x, 0, z);
        }
        solid.push(g);
        (i % 3 === 1 ? lit2 : lit).push(l);
      }
  if (solid.length) add(mergeGeometries(solid)!, spec.fins === "slant" ? chrome : metal, { cast: false });
  if (lit.length) add(mergeGeometries(lit)!, finLit, { receive: false });
  if (lit2.length) add(mergeGeometries(lit2)!, finLit2, { receive: false });

  // rigging overhead: a truss ring, lamps, and the beams they throw
  const truss: THREE.BufferGeometry[] = [], lamps: THREE.BufferGeometry[] = [], faces: THREE.BufferGeometry[] = [];
  const beams: THREE.Mesh[] = [];
  const beamMat = keep(new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(pal.key) }, k: { value: pal.light ? 0.05 : 0.16 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: "varying float y; varying vec3 n, v; void main(){ y = uv.y; vec4 p = modelViewMatrix*vec4(position,1.); v = normalize(-p.xyz); n = normalize(normalMatrix*normal); gl_Position = projectionMatrix*p; }",
    fragmentShader: "uniform vec3 c; uniform float k; varying float y; varying vec3 n, v; void main(){ float f = pow(abs(dot(n,v)), 2.2); gl_FragColor = vec4(c * k * f * y * y, 1.); }",
  }));
  for (const r of [5.4, 5.75]) truss.push(new THREE.TorusGeometry(r, 0.035, 8, 80).rotateX(Math.PI / 2).translate(0, r > 5.5 ? 5.75 : 5.5, 1.6));
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    truss.push(new THREE.CylinderGeometry(0.014, 0.014, 0.43, 6).rotateZ(i % 2 ? 0.95 : -0.95).translate(0, 5.62, 0).applyMatrix4(new THREE.Matrix4().makeRotationY(a).setPosition(Math.sin(a) * 5.57, 0, Math.cos(a) * 5.57 + 1.6)));
  }
  const cone = keep(new THREE.CylinderGeometry(0.1, 1.05, 5.4, 28, 1, true).translate(0, -2.7, 0));
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    const x = Math.sin(a) * 5.55, z = Math.cos(a) * 5.55 + 1.6;
    const aimM = new THREE.Matrix4().lookAt(new THREE.Vector3(x, 5.3, z), new THREE.Vector3(x * 0.25, 0.4, 1.6 + (z - 1.6) * 0.25), new THREE.Vector3(0, 0, 1));
    const place = (g: THREE.BufferGeometry) => g.applyMatrix4(aimM).translate(x, 5.3, z);
    lamps.push(place(new THREE.CylinderGeometry(0.13, 0.17, 0.36, 18).rotateX(Math.PI / 2)));
    faces.push(place(new THREE.CircleGeometry(0.135, 18).rotateY(Math.PI).translate(0, 0, -0.185)));
    if (!lite && i % 2 === 0) {
      const b = new THREE.Mesh(cone, beamMat);
      b.position.set(x, 5.2, z);
      b.rotation.set(Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55);
      b.layers.set(1);
      beams.push(b);
      group.add(b);
    }
  }
  const rig = keep(new THREE.MeshStandardMaterial({ color: pal.light ? "#9aa0aa" : "#1a1d26", roughness: 0.5, metalness: 0.6 }));
  add(mergeGeometries(truss.map((g) => g.toNonIndexed()))!, rig);
  add(mergeGeometries(lamps.map((g) => g.toNonIndexed()))!, rig);
  add(mergeGeometries(faces.map((g) => g.toNonIndexed()))!, keep(glow("#fff4e0", 3)), { receive: false });

  // the touch wall, on its stand
  const wall = screen(1600, 900);
  keep(wall.tex);
  const tw = new THREE.Group();
  tw.position.copy(WALL.at);
  tw.rotation.y = WALL.turn;
  group.add(tw);
  const part = (g: THREE.BufferGeometry, m: THREE.Material, cast = false) => {
    const x = new THREE.Mesh(keep(g), m);
    x.castShadow = cast;
    x.receiveShadow = true;
    tw.add(x);
  };
  const bezel = keep(new THREE.MeshStandardMaterial({ color: pal.light ? "#22252c" : "#0c0e14", roughness: 0.25, metalness: 0.8 }));
  part(new THREE.BoxGeometry(WALL.w + 0.16, WALL.h + 0.16, 0.12).translate(0, 0, -0.075), bezel, true);
  part(new THREE.BoxGeometry(WALL.w + 0.24, 0.03, 0.16).translate(0, WALL.h / 2 + 0.1, -0.07), keep(glow(pal.key, 1.8)));
  part(new THREE.BoxGeometry(WALL.w + 0.24, 0.03, 0.16).translate(0, -WALL.h / 2 - 0.1, -0.07), keep(glow(pal.key, 1.8)));
  part(new THREE.BoxGeometry(2.6, WALL.at.y - WALL.h / 2, 0.3).translate(0, -(WALL.at.y + WALL.h / 2) / 2 - 0.02, -0.16), metal);
  part(new THREE.PlaneGeometry(WALL.w, WALL.h), keep(new THREE.MeshBasicMaterial({ map: wall.tex, toneMapped: false })));
  // screens turned the other way, across the studio
  const side = new THREE.Mesh(keep(new THREE.PlaneGeometry(WALL.w, WALL.h)), keep(new THREE.MeshBasicMaterial({ map: wall.tex, toneMapped: false })));
  side.position.set(5.6, 2.05, -0.9);
  side.rotation.y = -0.55;
  const sideFrame = new THREE.Mesh(keep(new THREE.BoxGeometry(WALL.w + 0.14, WALL.h + 0.14, 0.1)), bezel);
  sideFrame.position.copy(side.position).add(new THREE.Vector3(0.035, 0, -0.06));
  sideFrame.rotation.copy(side.rotation);
  group.add(side, sideFrame);

  // the desk
  const desk = screen(2048, 256);
  keep(desk.tex);
  const top = keep(new THREE.MeshPhysicalMaterial({ color: spec.desk === "round" ? "#f4f4f5" : spec.fins === "columns" ? "#dfe6f5" : pal.deep, roughness: 0.14, metalness: pal.light ? 0 : 0.35, clearcoat: 1, clearcoatRoughness: 0.06 }));
  const T0 = 0.735;
  const round = spec.desk === "round";
  const cz = -2.0;
  const [r0, r1, half] = spec.desk === "wing" ? [2.02, 2.78, 0.62] : [1.98, 2.68, 0.74];
  const seats: Built["seats"] = [
    { at: [-0.62, 0, -0.42], turn: 0.2 },
    { at: [0.62, 0, -0.42], turn: -0.2 },
  ];
  if (round) {
    const t = add(new THREE.CylinderGeometry(1.22, 1.2, 0.045, 96).translate(0, T0, 0.55), top, { cast: true });
    t.scale.set(1.2, 1, 0.74);
    t.position.z = 0.02;
    const leg = add(new THREE.CylinderGeometry(0.5, 0.78, 0.7, 64, 1, true).translate(0, 0.36, 0.55), keep(new THREE.MeshStandardMaterial({ map: desk.tex, roughness: 0.5 })), { cast: true });
    desk.tex.wrapS = THREE.RepeatWrapping;
    desk.tex.offset.x = 0.5;
    leg.position.z = -0.12;
    const edge = add(new THREE.TorusGeometry(1.21, 0.012, 8, 120).rotateX(Math.PI / 2).translate(0, T0 - 0.03, 0.55), keep(glow(pal.key, 1.1)), { receive: false });
    edge.scale.copy(t.scale);
    edge.position.copy(t.position);
  } else {
    const t = add(slab(r0, r1, half, 0.032, 0.01), top, { cast: true });
    t.position.set(0, T0 + 0.022, cz);
    const front = add(apron(r1 - 0.09, half * 0.985, 0.06, T0 - 0.035), keep(new THREE.MeshBasicMaterial({ map: desk.tex, toneMapped: false })), { receive: false });
    front.position.z = cz;
    for (const [y, r, m] of [[T0 - 0.022, r1 + 0.004, finLit], [0.05, r1 - 0.2, finLit2]] as const) {
      const e = add(new THREE.TorusGeometry(r, 0.011, 8, 100, half * 2).rotateZ(Math.PI / 2 - half).rotateX(Math.PI / 2), m, { receive: false });
      e.position.set(0, y, cz);
    }
    // the ends
    const cap: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) cap.push(box(0.05, T0 - 0.02, r1 - r0 - 0.06, 0, (T0 - 0.02) / 2, (r0 + r1) / 2 - 0.05).applyMatrix4(new THREE.Matrix4().makeRotationY(s * half * 0.985)).translate(0, 0, cz));
    add(mergeGeometries(cap)!, spec.fins === "slant" ? chrome : metal, { cast: true });
  }
  props(group, own, T0 + 0.024, seats, pal.key);

  // the newsroom in the dark beyond the walls: rows of desks and their monitors
  const mon: THREE.BufferGeometry[] = [], body: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1])
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 5; i++) {
        const x = s * (8.4 + r * 1.3), z = -3.6 + i * 1.9;
        body.push(box(0.8, 0.05, 1.6, x, 0.74, z), box(0.05, 0.42, 0.66, x + s * 0.12, 1.06, z));
        mon.push(box(0.01, 0.36, 0.6, x + s * 0.09, 1.06, z));
      }
  add(mergeGeometries(body)!, rig);
  add(mergeGeometries(mon)!, keep(glow(pal.light ? "#8fb7ff" : pal.key, 0.5)), { receive: false });

  if (look === "alert") {
    // flags either side of the wall
    const cloth = screen(256, 384);
    keep(cloth.tex);
    const g = cloth.canvas.getContext("2d")!;
    for (let i = 0; i < 7; i++) {
      g.fillStyle = i % 2 ? "#f5f5f5" : "#b8141f";
      g.fillRect(i * 37, 0, 37, 384);
    }
    g.fillStyle = "#12275e";
    g.fillRect(0, 0, 256, 150);
    g.fillStyle = "#fff";
    for (let y = 0; y < 5; y++) for (let x = 0; x < 7; x++) {
      g.beginPath();
      g.arc(24 + x * 36 + (y % 2) * 12, 20 + y * 28, 5, 0, 7);
      g.fill();
    }
    const flag = keep(new THREE.PlaneGeometry(0.62, 1.6, 40, 20));
    const pos = flag.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const k = (0.8 - y) / 1.6;
      pos.setXYZ(i, x * (0.42 + 0.35 * k), y, Math.sin(x * 34) * 0.055 * (0.4 + k));
    }
    flag.computeVertexNormals();
    const fm = keep(new THREE.MeshStandardMaterial({ map: cloth.tex, roughness: 0.7, side: THREE.DoubleSide }));
    for (const [x, z] of [[-2.55, -2.5], [2.55, -2.5], [-3.1, -2.2], [3.1, -2.2]]) {
      const m = new THREE.Mesh(flag, fm);
      m.position.set(x, 1.45, z);
      m.castShadow = true;
      group.add(m);
      const pole = add(mergeGeometries([new THREE.CylinderGeometry(0.014, 0.014, 2.4, 10).translate(0, 1.2, 0), new THREE.SphereGeometry(0.04, 16, 12).translate(0, 2.42, 0), new THREE.CylinderGeometry(0.16, 0.19, 0.05, 24).translate(0, 0.025, 0)])!, keep(new THREE.MeshStandardMaterial({ color: "#caa24a", metalness: 1, roughness: 0.25 })), { cast: true });
      pole.position.set(x, 0, z - 0.03);
    }
  }
  if (look === "board") {
    // stars set into the floor and hung in the air
    const star = (r: number, d: number) => {
      const s = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const q = i % 2 ? r * 0.42 : r, a = Math.PI / 2 + (i * Math.PI) / 5;
        if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q);
        else s.moveTo(Math.cos(a) * q, Math.sin(a) * q);
      }
      return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
    };
    const list: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const a = -0.72 + (i / 8) * 1.44;
      list.push(star(0.24, 0.05).applyMatrix4(new THREE.Matrix4().makeRotationY(-a)).translate(Math.sin(a) * 8.2, 4.95 + 0.1 * Math.cos(a * 3), 2.9 - Math.cos(a) * 8.2));
    }
    add(mergeGeometries(list)!, keep(new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#9fc0ff", emissiveIntensity: 0.5, roughness: 0.3, metalness: 0.3 })));
  }
  void tube;
  return { group, back, wall, desk, uniforms, beams, seats, own, mirror };
}
