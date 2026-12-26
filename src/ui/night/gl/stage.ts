// The studio in 3D: builds a network's set and its hosts, follows the night's plan with cameras, lights and poses,
// and hands each frame to the painter as a picture. Loaded only when a broadcast opens.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import type { ContestNow } from "../../../engine/night.ts";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { member } from "../cast.ts";
import { DARK_MAP, nightBox, nightFit } from "../maps.ts";
import type { Plan, Scene, Shot } from "../plan.ts";
import type { Fonts } from "../cv/draw.ts";
import { loadPictures, picture } from "../cv/draw.ts";
import type { Pictures } from "../cv/studio.ts";
import { Actor, materials, type Act, type Mats, type V3 } from "./actor.ts";
import { ReliefMap } from "./relief.ts";
import { buildSet, MAP, onWall, specOf, type Built, type SetSpec } from "./sets.ts";
import { Screens } from "./screens.ts";
import { centralWorld, type World } from "./worlds.ts";

export interface StageOpts {
  fonts: Fonts;
  pics: Pictures;
  lite: boolean;
  reduced: boolean;
  live: boolean;
}

/** can this device draw it at all? */
export function canStage(): boolean {
  try {
    const c = document.createElement("canvas");
    const g = c.getContext("webgl2");
    g?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!g;
  } catch {
    return false;
  }
}

/** where Central's framed map hangs */
const FRAME = new THREE.Vector3(-20, 2.6, 0);

interface Cam {
  at: V3;
  to: V3;
  fov: number;
  /** how the camera moves while it is on air: a slow push, slide or rise */
  drift?: V3;
}
/** let the page paint a frame (a hidden tab paints none, so don't wait on it for long) */
const pause = () =>
  new Promise<void>((r) => {
    const t = setTimeout(r, 120);
    requestAnimationFrame(() => {
      clearTimeout(t);
      setTimeout(r, 0);
    });
  });

export class Stage {
  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 60);
  private composer: EffectComposer | null = null;
  private set: Built | null = null;
  private world: World | null = null;
  private spec: SetSpec;
  private map!: ReliefMap;
  private actors: (Actor | null)[] = [];
  private mats!: Mats;
  private screens: Screens;
  private key!: THREE.SpotLight;
  private env: THREE.WebGLRenderTarget | null = null;
  private beam: THREE.Mesh | null = null;
  private size = [0, 0];
  private painted = { wall: "", back: "", at: -1 };
  private shot = { key: "", start: 0, cam: null as Cam | null };
  private pulse = 0;
  private last = 0;
  constructor(private sc: Scene, private o: StageOpts) {
    const c = document.createElement("canvas");
    this.r = new THREE.WebGLRenderer({ canvas: c, antialias: o.lite, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: false });
    this.r.toneMapping = THREE.NeutralToneMapping;
    this.r.toneMappingExposure = 1.05;
    this.r.shadowMap.enabled = !o.lite;
    this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.r.info.autoReset = true;
    this.spec = specOf(sc.look.id, sc.accent, sc.wall);
    this.screens = new Screens(sc, o.fonts, o.pics, this.spec.pal);
    this.cam.layers.enable(1);
  }
  /** how much of the picture's resolution the studio is drawn at; lowered on a device that can't keep up */
  scale = 1;
  get canvas() {
    return this.r.domElement;
  }
  get info() {
    return this.r.info.render;
  }

  /** the same studio on another night */
  setScene(sc: Scene, o: StageOpts) {
    this.sc = sc;
    this.o = o;
    this.screens = new Screens(sc, o.fonts, o.pics, this.spec.pal);
    this.painted = { wall: "", back: "", at: -1 };
    this.scale = 1;
    this.map.forget();
    this.reset();
    if (!this.set) return;
    const d = this.set.desk;
    this.screens.desk(d.canvas.getContext("2d")!, d.canvas.width, d.canvas.height);
    d.tex.needsUpdate = true;
  }

  /** sculpt and build everything, a piece at a time so the page stays alive */
  async build(dead: () => boolean = () => false) {
    const { sc, o, spec } = this;
    const scene = this.scene;
    // (the opening titles go up before the heavy work starts)
    await pause();
    if (dead()) return;
    scene.background = new THREE.Color(spec.pal.deep).multiplyScalar(spec.pal.light ? 0.8 : 0.35);
    scene.fog = new THREE.Fog(scene.background as THREE.Color, 13, 26);
    await loadPictures([...sc.night.parties.map((_, j) => o.pics.pic(j)), o.pics.logo, ...[0, 1, 2].map((w) => o.pics.person(w)?.src)]);
    this.light();
    const look = sc.look.id;
    if (look === "central") scene.add((this.world = centralWorld(o.lite)).group);
    else scene.add((this.set = buildSet(look, spec, o.lite)).group);
    await pause();
    if (dead()) return;
    this.map = new ReliefMap(MAP.w, MAP.h, o.lite, { ...DARK_MAP, grey: spec.pal.light ? "#8d95a3" : "#5f6985", open: spec.pal.light ? "#b9bfca" : "#39425f", line: spec.pal.light ? "rgba(255,255,255,.75)" : "rgba(6,8,20,.75)", line2: "rgba(0,0,0,0)" }, spec.pal.key);
    this.map.mesh.position.set(0, this.map.mesh.scale.y / 2 + 0.036, MAP.z);
    this.map.mesh.layers.set(1);
    scene.add(this.map.mesh);
    if (look === "central") {
      // the map stands in a gilded frame of its own, against velvet
      this.map.mesh.position.copy(FRAME);
      this.map.mesh.rotation.x = Math.PI / 2;
      const gold = new THREE.MeshStandardMaterial({ color: "#d9a43a", metalness: 1, roughness: 0.28 });
      const bars: THREE.BufferGeometry[] = [];
      for (const [d, t, z] of [[0.3, 0.16, 0.05], [0.12, 0.05, 0.12]] as const) for (const s of [-1, 1]) bars.push(new THREE.BoxGeometry(MAP.w + d * 2 + t, t, 0.2).translate(0, s * (MAP.h / 2 + d), z), new THREE.BoxGeometry(t, MAP.h + d * 2 + t, 0.2).translate(s * (MAP.w / 2 + d), 0, z));
      const frame = new THREE.Mesh(mergeGeometries(bars)!, gold);
      frame.position.copy(FRAME);
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), new THREE.MeshStandardMaterial({ color: "#7d0d13", roughness: 0.9 }));
      cloth.position.set(FRAME.x, FRAME.y, FRAME.z - 0.2);
      scene.add(frame, cloth);
      const lamp = new THREE.SpotLight("#fff0dc", 120, 0, 0.8, 1, 2);
      lamp.position.set(FRAME.x - 2, FRAME.y + 4, FRAME.z + 6);
      lamp.target.position.copy(FRAME);
      scene.add(lamp, lamp.target);
    }
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.17, 3, 28, 1, true).translate(0, 1.5, 0), new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color("#ffffff") }, k: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: "varying float y; void main(){ y = uv.y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "uniform vec3 c; uniform float k; varying float y; void main(){ gl_FragColor = vec4(c * k * pow(1. - y, 1.6), 1.); }",
    }));
    this.beam.layers.set(1);
    this.beam.position.set(0, 0.25, MAP.z);
    scene.add(this.beam);
    this.mats = materials(o.lite);
    const q = o.lite ? 1.25 : 1;
    for (const who of this.world ? [0] : [0, 2, 1]) {
      const ph = o.pics.person(who);
      const im = ph ? picture(ph.src) : null;
      const a = new Actor(member(sc.look.id, who), this.mats, who === 1, q, who + 1, im && ph ? { src: im, mode: ph.mode } : null);
      if (who === 1) {
        const at = onWall(1.06, 0.5, 0.62);
        a.root.position.set(at.x, 0, at.z);
        a.root.rotation.y = 0.12;
      } else if (!this.set) {
        a.root.position.set(0, 0.02, -0.3);
      } else {
        const s = this.set.seats[who === 0 ? 0 : 1];
        a.root.position.set(...s.at);
        a.root.rotation.y = s.turn;
      }
      this.actors[who] = a;
      scene.add(a.root);
      await pause();
      if (dead()) return;
    }
    if (!this.set) return;
    const dg = this.set.desk;
    this.screens.desk(dg.canvas.getContext("2d")!, dg.canvas.width, dg.canvas.height);
    dg.tex.needsUpdate = true;
  }

  private light() {
    const { spec, scene, o } = this;
    // a dark room with soft boxes, for everything shiny to reflect
    const room = new THREE.Scene();
    const L = spec.pal.light;
    room.background = new THREE.Color(L ? "#8d929b" : spec.pal.deep);
    const soft = (c: string, k: number, w: number, h: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      room.add(m);
    };
    soft("#fff3e4", 9, 5, 3, -5, 6, 6);
    soft("#ffffff", 5, 4, 3, 6, 5, 5);
    soft(spec.rim[0], 2.6, 2, 6, -8, 2, -5);
    soft(spec.rim[1], 2.6, 2, 6, 8, 2, -5);
    soft("#ffffff", 1.2, 14, 4, 0, 9, 0);
    soft(spec.pal.key, 1.4, 14, 3, 0, 2, -9);
    const pm = new THREE.PMREMGenerator(this.r);
    this.env = pm.fromScene(room, 0.03);
    pm.dispose();
    scene.environment = this.env.texture;
    scene.environmentIntensity = spec.ambient * 0.62;
    const key = (this.key = new THREE.SpotLight(spec.sun, 245, 0, 0.62, 0.75, 2));
    key.position.set(-3.6, 5.6, 6.4);
    key.target.position.set(-0.4, 0.9, -0.3);
    if (!o.lite) {
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.camera.near = 3;
      key.shadow.camera.far = 14;
      key.shadow.bias = -0.0004;
      key.shadow.normalBias = 0.012;
      key.shadow.radius = 5;
    }
    const fill = new THREE.SpotLight("#eaf0ff", 42, 0, 0.7, 1, 2);
    fill.position.set(4.6, 4.2, 6.5);
    fill.target.position.set(0.4, 1.1, -0.3);
    // from beside the cameras, low, so eyes aren't in shadow
    const face = new THREE.SpotLight("#fff4e8", 46, 0, 0.36, 1, 2);
    face.position.set(-0.4, 2.3, 7.4);
    face.target.position.set(-0.1, 1.2, -0.3);
    const wallKey = new THREE.SpotLight(spec.sun, 105, 0, 0.42, 0.8, 2);
    wallKey.position.set(-0.6, 4.6, 4.8);
    wallKey.target.position.set(-2.9, 1.35, 0.4);
    const rims = spec.rim.map((c, i) => {
      const l = new THREE.SpotLight(c, 170, 0, 0.75, 0.9, 2);
      l.position.set(i ? 4.4 : -4.4, 4.6, -4.2);
      l.target.position.set(i ? 0.2 : -0.9, 1.1, 0);
      return l;
    });
    for (const l of [key, fill, face, wallKey, ...rims]) scene.add(l, l.target);
  }

  reset() {
    this.shot.key = "";
    this.actors.forEach((a) => a?.snap());
    this.pulse = 0;
  }

  /** the cameras: several for each kind of shot, so the cutting varies */
  private camera(shot: Shot, p: Plan, speaker: number): { id: string; cam: Cam } {
    const pickN = (n: number) => {
      const s = `${p.capKey}|${p.card?.start ?? ""}|${Math.floor(p.minute / 7)}`;
      return [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % n;
    };
    const look = this.sc.look.id;
    if (look === "central") {
      if (shot === "floor") return { id: "frame", cam: { at: [FRAME.x - 0.7, FRAME.y - 0.5, FRAME.z + 9.3], to: [FRAME.x, FRAME.y - 0.35, FRAME.z], fov: 38, drift: [1.4, 0.35, -0.6] } };
      if (shot === "wide") return { id: "hall", cam: { at: [0, 1.5, 7.4], to: [0, 1.62, -1], fov: 36, drift: [0, 0.1, -1.2] } };
      return { id: "read", cam: { at: [0.12, 1.4, 3.7], to: [0.12, 1.08, -0.3], fov: 22, drift: [0, 0, -0.35] } };
    }
    if (shot === "wall") {
      const w = onWall(0.62, 0.55, 0);
      // (where the host has a camera of their own in the corner, this one keeps back)
      const cam = look === "studio" || look === "board";
      return !cam && pickN(3) === 0
        ? { id: "wall2", cam: { at: [-1.75, 1.58, 3.1], to: [-3.05, 1.24, -0.1], fov: 27, drift: [-0.16, 0, -0.2] } }
        : { id: "wall1", cam: { at: [-2.15, 1.72, 5.15], to: [w.x + 0.35, 1.52, w.z], fov: 38, drift: [-0.3, 0.03, -0.35] } };
    }
    if (shot === "wide") return { id: "wide", cam: { at: [2.6, 3.7, 12.4], to: [-0.2, 1.35, 0], fov: 37, drift: [-3.4, -0.7, -1.6] } };
    if (shot === "floor") return { id: "floor", cam: { at: [0.9, 5.0, 10.1], to: [0, 0.35, 3.1], fov: 40, drift: [-1.6, 0.25, -0.5] } };
    const n = pickN(5);
    const [a, b] = this.set!.seats;
    if (n < 2 || speaker === 1) return { id: "two", cam: { at: [0.25, 1.62, 5.6], to: [0, 1.0, -0.3], fov: 23, drift: [-0.45, 0.02, -0.35] } };
    if (speaker === 2) return { id: "rosa", cam: { at: [n === 2 ? 1.55 : 0.55, 1.42, 2.55], to: [b.at[0] - 0.04, 1.14, b.at[2]], fov: 23, drift: [0.1, 0, -0.14] } };
    return { id: "anchor", cam: { at: [n === 2 ? -1.55 : -0.5, 1.42, 2.55], to: [a.at[0] + 0.04, 1.14, a.at[2]], fov: 23, drift: [-0.1, 0, -0.14] } };
  }

  /** where a place is on the map in the studio */
  private spot(x: ContestNow): THREE.Vector3 | null {
    const b = nightBox(x.c.place, this.sc.settings);
    if (!b) return null;
    const W = 1536, H = (1536 * MAP.h) / MAP.w;
    const f = nightFit(W, H, this.sc.settings);
    const u = (((b[0] + b[2]) / 2) * f.s + f.ox) / W, v = (((b[1] + b[3]) / 2) * f.s + f.oy) / H;
    return new THREE.Vector3((u - 0.5) * MAP.w, 0, (v - 0.5) * MAP.h + MAP.z);
  }

  /** draw one frame at w × h pixels and return the canvas it is on */
  draw(p: Plan, now: number, w: number, h: number): HTMLCanvasElement {
    const dt = Math.min(0.1, Math.max(0, now - this.last));
    this.last = now;
    const { sc, set, world } = this;
    const sw = Math.round(w * this.scale), sh = Math.round(h * this.scale);
    if (this.size[0] !== sw || this.size[1] !== sh) this.resize(sw, sh);

    // ── the screens
    if (world) world.time.value = now;
    const wk = `${p.race ? "" : p.minute}${p.race?.c.id}|${p.race?.r.toFixed(3)}|${p.race?.status}`;
    // the host's pen: a ring and an arrow drawn while they talk about it
    const pen = p.shot === "wall" && p.speaker === 1 && (sc.look.id === "studio" || sc.look.id === "board") ? Math.min(14, Math.floor(Math.max(0, now - this.shot.start - 0.9) * 10)) : 0;
    if (set && `${wk}|${pen}` !== this.painted.wall) {
      this.painted.wall = `${wk}|${pen}`;
      this.screens.wall(set.wall.canvas.getContext("2d")!, set.wall.canvas.width, set.wall.canvas.height, p, p.race, pen / 14);
      set.wall.tex.needsUpdate = true;
    }
    const bk = p.now.ev.join() + p.now.won;
    if (set && bk !== this.painted.back) {
      this.painted.back = bk;
      this.screens.back(set.back.canvas.getContext("2d")!, set.back.canvas.width, set.back.canvas.height, p);
      set.back.tex.needsUpdate = true;
    }
    this.map.update(sc.night, p.now, sc.counties, sc.settings, p.minute, now, dt);
    const loud = !!p.fresh && p.fresh.kind !== "countdown" && p.fresh.party >= 0;
    this.pulse += ((loud ? 1 : p.moment?.kind === "win" ? 0.55 : 0) - this.pulse) * (1 - Math.exp(-4 * dt));
    if (world) world.pulse.value = this.pulse;
    if (set) {
      set.uniforms.time.value = now;
      set.uniforms.pulse.value = this.pulse;
      if (loud) set.uniforms.hue.value.set(p.momentColor);
    }

    // ── a beam on the place that has just been called
    const star = p.moment?.ids[0] ? p.now.contests.find((x) => x.c.id === p.moment!.ids[0]) : undefined;
    const spot = star && set && p.moment!.kind !== "countdown" && (p.shot === "floor" || p.shot === "wide") ? this.spot(star) : null;
    if (this.beam) {
      const u = (this.beam.material as THREE.ShaderMaterial).uniforms;
      u.k.value = p.shot === "wall" || p.shot === "desk" ? 0 : u.k.value + ((spot ? 1.3 : 0) - u.k.value) * (1 - Math.exp(-6 * dt));
      if (spot) {
        this.beam.position.set(spot.x, 0.25, spot.z);
        u.c.value.set(p.momentColor);
      }
      this.beam.visible = u.k.value > 0.01;
    }

    // ── the camera
    const pick = this.camera(p.shot, p, p.speaker);
    if (this.shot.key !== `${p.shot}${pick.id}`) {
      this.shot = { key: `${p.shot}${pick.id}`, start: now, cam: pick.cam };
      this.actors.forEach((a) => a?.snap());
    }
    const c = this.shot.cam!;
    const age = this.o.reduced ? 0 : now - this.shot.start;
    const e = 1 - Math.exp(-age / 7);
    const d = c.drift ?? [0, 0, 0];
    const hand = this.o.reduced ? 0 : 0.006 * (c.fov / 30);
    this.cam.position.set(c.at[0] + d[0] * e + Math.sin(now * 0.61) * hand, c.at[1] + d[1] * e + Math.sin(now * 0.83 + 1) * hand, c.at[2] + d[2] * e);
    this.cam.fov = c.fov;
    this.cam.lookAt(c.to[0] + Math.sin(now * 0.47) * hand, c.to[1] + Math.sin(now * 0.71 + 2) * hand, c.to[2]);
    // the alert desk's tote board covers the left, so its pictures sit to the right of the middle
    if (sc.look.id === "alert") this.cam.setViewOffset(sw, sh, -sw * 0.085, 0, sw, sh);
    else if (p.shot === "wall" && set && (sc.look.id === "studio" || sc.look.id === "board")) this.cam.setViewOffset(sw, sh, sw * 0.055, 0, sw, sh);
    else this.cam.clearViewOffset();
    this.cam.updateProjectionMatrix();

    // ── the hosts
    this.direct(p, now, dt);
    if (this.composer) this.composer.render(dt);
    else this.r.render(this.scene, this.cam);
    return this.r.domElement;
  }

  private close = new THREE.PerspectiveCamera(17, 372 / 290, 0.1, 40);
  /** a second camera on the host at the wall: draws them close up and returns where on the canvas they are */
  hostCam(now: number, lens: { shake: number }): { canvas: HTMLCanvasElement; w: number; h: number } | null {
    const a = this.actors[1];
    if (!a || !this.set) return null;
    const [W, H] = this.size;
    const w = Math.min(W, 744), h = Math.min(H, Math.round((w * 290) / 372));
    const c = this.close, r = a.root;
    const turn = r.rotation.y + 0.12 + 0.02 * Math.sin(now * 0.9);
    const sway = 0.012 + lens.shake * 0.03;
    c.position.set(r.position.x + Math.sin(turn) * 1.75 + Math.sin(now * 1.9) * sway, 1.68 + Math.sin(now * 2.7) * sway, r.position.z + Math.cos(turn) * 1.75);
    c.lookAt(r.position.x + Math.sin(now * 1.3) * sway, 1.6, r.position.z);
    c.rotation.z += Math.sin(now * 1.1) * 0.012;
    c.updateProjectionMatrix();
    if (this.set.mirror) this.set.mirror.visible = false;
    this.r.setRenderTarget(null);
    this.r.setViewport(0, 0, w, h);
    this.r.setScissor(0, 0, w, h);
    this.r.setScissorTest(true);
    this.r.render(this.scene, c);
    this.r.setScissorTest(false);
    this.r.setViewport(0, 0, W, H);
    if (this.set.mirror) this.set.mirror.visible = true;
    return { canvas: this.r.domElement, w, h };
  }

  private direct(p: Plan, now: number, dt: number) {
    const lens: V3 = [this.cam.position.x, this.cam.position.y, this.cam.position.z];
    const headOf = (who: number): V3 => {
      const a = this.actors[who];
      return a ? [a.root.position.x, a.stands ? 1.66 : 1.33, a.root.position.z] : lens;
    };
    // on the wall: the place itself when it's named, else the numbers
    const tap = onWall(0.74, 0.55 + 0.05 * Math.sin(now * 0.6), 0.04);
    for (const who of [0, 1, 2]) {
      const a = this.actors[who];
      if (!a) continue;
      const talk = p.speaker === who;
      const m = p.moment;
      let pose: Act["pose"] = a.stands ? "stand" : talk ? "desk" : "listen";
      let aim: V3 | undefined;
      const age = m ? p.minute - m.start : 9;
      if (who === 1) {
        if (m && p.theoPose !== "idle" && age < 3 + (m.kind === "win" || m.kind === "nomajority" ? 6 : 0)) pose = p.theoPose;
        else if (talk) pose = Math.sin(now * 0.55) > -0.1 ? "point" : "stand";
        if (pose === "point" || pose === "tap") aim = [tap.x, tap.y, tap.z];
      } else if (m && age < 2) pose = p.deskReact === "r-cheer" ? "cheer" : p.deskReact === "r-gasp" ? "shock" : pose;
      const mood = m?.kind === "win" || pose === "cheer" ? 0.95 : m?.kind === "shock" || m?.kind === "nomajority" ? -0.3 : talk ? 0.22 : 0.1;
      // the speaker plays to the camera, with glances at a colleague; the others watch the speaker
      let look = lens;
      if (talk) {
        const glance = Math.sin(now * 0.52 + who * 2) > 0.86;
        if (glance) look = who === 1 ? [tap.x, tap.y, tap.z] : headOf(who === 0 ? 2 : 0);
      } else if (p.speaker >= 0) look = Math.sin(now * 0.4 + who) > 0.8 ? lens : headOf(p.speaker);
      else if (who === 1) look = Math.sin(now * 0.35) > 0 ? [tap.x, tap.y, tap.z] : lens;
      else look = Math.sin(now * 0.31 + who) > 0.2 ? headOf(who === 0 ? 2 : 0) : lens;
      a.root.visible = true;
      a.update(dt, now, { talk, pose, look, aim, mood });
    }
  }

  private resize(w: number, h: number) {
    this.size = [w, h];
    this.r.setPixelRatio(1);
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.composer?.dispose();
    this.composer = null;
    if (this.o.lite) return;
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
    const c = (this.composer = new EffectComposer(this.r, rt));
    c.addPass(new RenderPass(this.scene, this.cam));
    c.addPass(new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.26, 0.5, 1.15));
    c.addPass(new OutputPass());
  }

  dispose() {
    this.actors.forEach((a) => a?.dispose());
    this.world?.own.forEach((x) => x.dispose());
    this.set?.own.forEach((x) => x.dispose());
    this.map?.dispose();
    this.env?.dispose();
    this.composer?.dispose();
    this.r.dispose();
    this.r.forceContextLoss();
  }
}
