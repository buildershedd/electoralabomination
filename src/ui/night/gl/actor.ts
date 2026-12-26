// A host in the studio: the sculpted parts on joints, and how they behave. Arms reach with two-bone IK, the head
// and eyes follow whoever is talking, lids blink, the mouth moves with the words, hands change their grip.
import * as THREE from "three";
import type { Member, Pose } from "../cast.ts";
import { frameOf, sculptArm, sculptBody, sculptHand, type Cloth, type Grip, type Piece } from "./body.ts";
import { EYE, EYE_R, sculptHead } from "./head.ts";
import { linear, type MeshData } from "./sculpt.ts";

export function geometry(d: MeshData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(d.position, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(d.normal, 3));
  g.setAttribute("color", new THREE.BufferAttribute(d.color, 3));
  if (d.aux) g.setAttribute("aux", new THREE.BufferAttribute(d.aux, 1));
  g.setIndex(new THREE.BufferAttribute(d.index, 1));
  if (d.morphs) {
    g.morphTargetsRelative = true;
    g.morphAttributes.position = Object.entries(d.morphs).map(([name, a]) => Object.assign(new THREE.BufferAttribute(a, 3), { name }));
  }
  return g;
}

const NOISE = /* glsl */ `
float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;
/** fine relief a mesh is too coarse for (weave, strands, pores): \`height\` is GLSL giving a height from \`P\` (metres) and \`A\` */
function relief(m: THREE.MeshStandardMaterial, height: string, depth: number, aux = false) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nvarying vec3 vP;\n${aux ? "attribute float aux; varying float vA;" : ""}`).replace("#include <begin_vertex>", `#include <begin_vertex>\nvP = position;${aux ? "vA = aux;" : ""}`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vP;\n${aux ? "varying float vA;" : ""}\n${NOISE}`).replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      { vec3 P = vP; float A = ${aux ? "vA" : "0."}; float hh = (${height}) * ${depth.toFixed(6)};
        // (fades out where the detail is finer than a pixel)
        float fine = 1. - smoothstep(.0006, .0026, length(fwidth(vP)));
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
        vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1);
        vec3 grad = sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2) * fine;
        normal = normalize(abs(det) * normal - grad); }`);
  };
  m.customProgramCacheKey = () => height + depth + aux;
  return m;
}

export interface Mats {
  skin: THREE.Material;
  lid: THREE.Material;
  hair: THREE.Material;
  teeth: THREE.Material;
  cloth: Record<Cloth, THREE.Material>;
  glass: THREE.Material;
  frame: THREE.Material;
}
export function materials(lite: boolean): Mats {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const skinOpt = { vertexColors: true, roughness: 0.5 };
  const skin = lite ? std(skinOpt) : new THREE.MeshPhysicalMaterial({ ...skinOpt, sheen: 0.45, sheenRoughness: 0.45, sheenColor: new THREE.Color(1, 0.36, 0.26) });
  const fine = <M extends THREE.MeshStandardMaterial>(m: M, h: string, d: number, aux = false): M => (lite ? m : (relief(m, h, d, aux) as M));
  fine(skin as THREE.MeshStandardMaterial, "n3(P*1500.) + .6*n3(P*700.)", 0.00012);
  const wool = fine(std({ roughness: 0.88 }), "sin((P.x+P.y)*2600.)*.5 + sin((P.x-P.y+P.z)*2600.)*.5 + n3(P*900.)", 0.00016);
  const cotton = fine(std({ roughness: 0.78 }), "n3(P*vec3(1700.,400.,1700.))+n3(P*vec3(400.,1700.,400.))", 0.0001);
  return {
    skin,
    lid: std({ roughness: 0.55, side: THREE.DoubleSide }),
    hair: fine(std({ roughness: 0.46, side: THREE.DoubleSide }), "n3(vec3(A*9.,P.y*22.,P.z*6.)) + .6*n3(vec3(A*26.,P.y*30.,0.))", 0.0011, true),
    teeth: std({ roughness: 0.25, side: THREE.DoubleSide }),
    cloth: { skin, wool, cotton, crepe: fine(std({ roughness: 0.68 }), "n3(P*1300.)", 0.00012), silk: std({ roughness: 0.36, side: THREE.DoubleSide }) },
    glass: new THREE.MeshPhysicalMaterial({ color: "#ffffff", transparent: true, opacity: 0.1, roughness: 0.03, metalness: 0, clearcoat: 1 }),
    frame: new THREE.MeshStandardMaterial({ color: "#14100f", roughness: 0.32 }),
  };
}

function irisTexture(color: string): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#e6ddd6";
  g.fillRect(0, 0, 512, 256);
  const cx = 128, cy = 128;
  const veins = g.createRadialGradient(cx, cy, 40, cx, cy, 110);
  veins.addColorStop(0, "rgba(215,150,140,0)");
  veins.addColorStop(1, "rgba(205,130,120,.4)");
  g.fillStyle = veins;
  g.fillRect(0, 0, 256, 256);
  const disc = (r: number, f: string | CanvasGradient) => {
    g.fillStyle = f;
    g.beginPath();
    g.arc(cx, cy, r, 0, 7);
    g.fill();
  };
  const edge = g.createRadialGradient(cx, cy, 36, cx, cy, 47);
  edge.addColorStop(0, "#120c0a");
  edge.addColorStop(0.62, "#120c0a");
  edge.addColorStop(1, "rgba(18,12,10,0)");
  disc(47, edge);
  const [r, gg, b] = linear(color).map((v) => v ** (1 / 2.2) * 255);
  const iris = g.createRadialGradient(cx, cy, 13, cx, cy, 42);
  iris.addColorStop(0, `rgb(${r * 1.25 + 26},${gg * 1.2 + 22},${b * 1.12 + 14})`);
  iris.addColorStop(0.72, `rgb(${r},${gg},${b})`);
  iris.addColorStop(1, `rgb(${r * 0.45},${gg * 0.45},${b * 0.45})`);
  disc(42, iris);
  g.globalAlpha = 0.22;
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2 + Math.sin(i * 7) * 0.03;
    g.strokeStyle = i % 2 ? "#ffffff" : "#000000";
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * 19, cy + Math.sin(a) * 19);
    g.lineTo(cx + Math.cos(a) * (35 + Math.sin(i * 3) * 5), cy + Math.sin(a) * (35 + Math.sin(i * 3) * 4));
    g.stroke();
  }
  g.globalAlpha = 1;
  disc(18, "#040303");
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export type V3 = [number, number, number];
export interface Act {
  /** talking right now */
  talk: boolean;
  pose: Pose | "desk" | "stand" | "listen";
  /** where they look, in the world */
  look: V3;
  /** what the pointing hand reaches for */
  aim?: V3;
  /** 0 calm … 1 delighted; below 0, dismayed */
  mood: number;
}

const v = (a: V3) => new THREE.Vector3(...a);
const GRIPS: Grip[] = ["rest", "point", "open", "fist", "flat"];
interface ArmState {
  side: 1 | -1;
  upper: THREE.Group;
  fore: THREE.Group;
  hand: THREE.Group;
  grips: Map<Grip, THREE.Mesh>;
  at: THREE.Vector3;
  fingers: THREE.Vector3;
  palm: THREE.Vector3;
}

/** the neck's base to the middle of the head */
const NECK = 0.172;
export const SEAT = 1.12;
export const STAND = 1.475;

const basis = new THREE.Matrix4();
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
function aimDown(o: THREE.Object3D, dir: THREE.Vector3, front: THREE.Vector3) {
  Y.copy(dir).normalize().negate();
  Z.copy(front).addScaledVector(Y, -front.dot(Y)).normalize();
  X.crossVectors(Y, Z);
  o.quaternion.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
}

export class Actor {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private eyes: THREE.Mesh[] = [];
  private morph: { mesh: THREE.Mesh; names: string[] }[] = [];
  private brow: THREE.Mesh;
  private arms: ArmState[];
  private frame;
  private yaw = 0;
  private pitch = 0;
  private roll = 0;
  private turn = 0;
  private mouth = { talk: 0, smile: 0.3, round: 0, wide: 0, brow: 0, blink: 0 };
  private fall = 0;
  private fresh = true;
  private own: { dispose(): void }[] = [];
  /** the wire of glasses and any photo stand in for the head */
  constructor(readonly m: Member, mats: Mats, readonly stands: boolean, q: number, private seed: number, photo?: { src: HTMLImageElement; mode: "head" | "figure" } | null) {
    this.frame = frameOf(m);
    this.root.add(this.body);
    this.body.position.y = stands ? STAND : SEAT;
    const mesh = (d: MeshData, mat: THREE.Material, to: THREE.Object3D) => {
      const g = geometry(d);
      this.own.push(g);
      const x = new THREE.Mesh(g, mat);
      x.castShadow = true;
      x.receiveShadow = true;
      to.add(x);
      if (d.morphs) {
        const names = Object.keys(d.morphs);
        x.morphTargetInfluences = names.map(() => 0);
        x.frustumCulled = false;
        this.morph.push({ mesh: x, names });
      }
      return x;
    };
    const pieces = (list: Piece[], to: THREE.Object3D) => list.forEach((p) => mesh(p.mesh, mats.cloth[p.cloth], to));

    this.head.position.set(0, NECK - 0.085, -0.012);
    this.body.add(this.head);
    const skull = new THREE.Group();
    skull.position.set(0, 0.085, 0.018);
    this.head.add(skull);
    this.brow = new THREE.Mesh();
    if (photo) {
      // the owner's own picture, standing where the head (or the whole figure) would be
      const tex = new THREE.Texture(photo.src);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      const k = photo.src.naturalWidth / photo.src.naturalHeight;
      const h = photo.mode === "head" ? 0.36 : stands ? 1.78 : 1.05;
      const g = new THREE.PlaneGeometry(h * k, h);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide });
      const x = new THREE.Mesh(g, mat);
      this.own.push(tex, g, mat);
      if (photo.mode === "head") {
        x.position.y = 0.02;
        skull.add(x);
      } else {
        x.position.y = h / 2 - (stands ? STAND : 0.75);
        this.body.add(x);
      }
    }
    if (!photo) {
      const h = sculptHead(m, 0.0022 * q);
      mesh(h.skin, mats.skin, skull);
      mesh(h.lids, mats.lid, skull);
      this.brow = mesh(h.brows, mats.cloth.crepe, skull);
      mesh(h.teeth, mats.teeth, skull);
      if (h.hair) mesh(h.hair, mats.hair, skull);
      if (h.trim) mesh(h.trim, mats.cloth.silk, skull);
      const map = irisTexture(m.eyes ?? "#4a2c18");
      const ball = new THREE.SphereGeometry(EYE_R, 40, 28);
      const mat = new THREE.MeshPhysicalMaterial({ map, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.03 });
      this.own.push(map, ball, mat);
      for (const e of [1, -1]) {
        const x = new THREE.Mesh(ball, mat);
        x.position.set(e * EYE[0], EYE[1], EYE[2]);
        skull.add(x);
        this.eyes.push(x);
      }
      if (m.glasses) this.glasses(skull, mats);
    }
    const whole = photo?.mode === "figure";
    if (!whole) pieces(sculptBody(m, 0.0042 * q, stands), this.body);
    const arm = whole ? { upper: [], fore: [] } : sculptArm(m, 0.0036 * q);
    const hands = whole ? [] : GRIPS.map((g) => [g, geometry(sculptHand(m, g, 0.0022 * q))] as const);
    hands.forEach(([, g]) => this.own.push(g));
    this.arms = ([1, -1] as const).map((side) => {
      const s: ArmState = { side, upper: new THREE.Group(), fore: new THREE.Group(), hand: new THREE.Group(), grips: new Map(), at: new THREE.Vector3(), fingers: new THREE.Vector3(), palm: new THREE.Vector3() };
      this.body.add(s.upper, s.fore, s.hand);
      pieces(arm.upper, s.upper);
      pieces(arm.fore, s.fore);
      for (const [g, geo] of hands) {
        const x = new THREE.Mesh(geo, mats.skin);
        x.scale.x = side;
        x.castShadow = x.receiveShadow = true;
        x.visible = false;
        s.hand.add(x);
        s.grips.set(g, x);
      }
      return s;
    });
  }

  private glasses(to: THREE.Object3D, mats: Mats) {
    const big = this.m.gender === "m" ? 1 : 0.95;
    const rim = new THREE.Shape();
    const w = 0.0225 * big, h = 0.0165 * big, r = 0.0095;
    const round = (p: THREE.Path, w: number, h: number, r: number) => {
      p.moveTo(-w + r, h);
      p.lineTo(w - r, h);
      p.quadraticCurveTo(w, h, w, h - r);
      p.lineTo(w * 0.94, -h + r);
      p.quadraticCurveTo(w * 0.86, -h, w * 0.86 - r, -h);
      p.lineTo(-w * 0.86 + r, -h);
      p.quadraticCurveTo(-w * 0.86, -h, -w * 0.94, -h + r);
      p.lineTo(-w, h - r);
      p.quadraticCurveTo(-w, h, -w + r, h);
    };
    round(rim, w, h, r);
    const hole = new THREE.Path();
    round(hole, w - 0.0021, h - 0.0021, r - 0.001);
    rim.holes.push(hole);
    const lens = new THREE.Shape();
    round(lens, w - 0.002, h - 0.002, r - 0.001);
    const rg = new THREE.ExtrudeGeometry(rim, { depth: 0.0026, bevelEnabled: true, bevelSize: 0.0005, bevelThickness: 0.0005, bevelSegments: 2, curveSegments: 8 });
    const lg = new THREE.ShapeGeometry(lens, 8);
    const temple = new THREE.BoxGeometry(0.0022, 0.0042, 0.098);
    const bridge = new THREE.TorusGeometry(0.0092, 0.0013, 8, 16, Math.PI);
    this.own.push(rg, lg, temple, bridge);
    const z = 0.0905;
    for (const e of [1, -1]) {
      const a = new THREE.Mesh(rg, mats.frame), b = new THREE.Mesh(lg, mats.glass), c = new THREE.Mesh(temple, mats.frame);
      a.position.set(e * (EYE[0] + 0.0005), EYE[1] - 0.001, z);
      a.rotation.y = e * 0.13;
      b.position.copy(a.position);
      b.rotation.copy(a.rotation);
      b.position.z += 0.0012;
      c.position.set(e * 0.066, EYE[1] + 0.007, z - 0.05);
      c.rotation.y = e * 0.14;
      a.castShadow = false;
      to.add(a, b, c);
    }
    const br = new THREE.Mesh(bridge, mats.frame);
    br.position.set(0, EYE[1] + 0.0015, z + 0.003);
    to.add(br);
  }

  /** jump straight to the next pose (after a cut) */
  snap() {
    this.fresh = true;
  }

  update(dt: number, now: number, act: Act) {
    const s = this.seed * 7.31;
    const k = (rate: number) => (this.fresh ? 1 : 1 - Math.exp(-rate * dt));
    const wave = (f: number, p: number) => Math.sin(now * f + s + p);
    // words: bursts of syllables with gaps between
    const beat = act.talk ? Math.max(0, wave(1.35, 0) * 0.35 + 0.75) : 0;
    const syll = act.talk ? Math.abs(Math.sin(now * 9.7 + s) * 0.62 + Math.sin(now * 15.1 + s * 2) * 0.38) * (0.35 + 0.65 * beat) * (Math.sin(now * 0.83 + s) > -0.93 ? 1 : 0.1) : 0;
    const shock = act.pose === "shock" || act.pose === "faint";
    const cheer = act.pose === "cheer";
    const M = this.mouth;
    M.talk += (Math.max(syll, shock ? 0.95 : 0, cheer ? 0.7 : 0) - M.talk) * k(26);
    M.round += ((shock ? 0.9 : act.talk ? 0.5 + 0.5 * Math.sin(now * 5.3 + s) : 0) * (act.talk || shock ? 0.7 : 0) - M.round) * k(12);
    M.smile += (0.3 + act.mood * 0.7 - (act.talk ? 0.08 : 0) - M.smile) * k(5);
    M.wide += ((shock ? 1 : cheer ? 0.35 : act.talk ? 0.15 * beat : 0) - M.wide) * k(12);
    M.brow += ((shock ? 1 : cheer ? 0.6 : act.talk ? 0.42 * beat * (0.5 + 0.5 * wave(0.9, 2)) : act.mood < -0.2 ? -0.4 : 0.04) - M.brow) * k(9);
    // a blink every few seconds, sometimes two
    const cyc = 3.1 + 1.3 * Math.sin(s * 3);
    const ph = (now + s) % cyc;
    const lid = ph < 0.16 ? Math.sin((ph / 0.16) * Math.PI) : Math.floor((now + s) / cyc) % 3 === 1 && ph > 0.3 && ph < 0.45 ? Math.sin(((ph - 0.3) / 0.15) * Math.PI) : 0;
    M.blink = shock ? lid * 0.6 : lid;
    for (const { mesh, names } of this.morph)
      names.forEach((n, i) => (mesh.morphTargetInfluences![i] = n === "talk" ? M.talk * 1.15 : n === "smile" ? M.smile : n === "round" ? M.round * (0.3 + M.talk) : n === "blink" ? Math.min(1, M.blink + 0.13 + Math.max(0, act.mood) * 0.12) : n === "wide" ? M.wide * (1 - M.blink) : 0));
    this.brow.position.set(0, M.brow * 0.0052, M.brow * 0.0006);

    // breathing, and a slow shift of weight
    this.body.position.y = (this.stands ? STAND : SEAT) + Math.sin(now * 1.5 + s) * 0.0016;
    const leanX = (this.stands ? 0.012 : 0.007) * wave(0.37, 1);
    this.body.position.x = leanX;
    const lean = act.pose === "point" || act.pose === "tap" ? 0.02 : act.talk ? 0.055 + 0.02 * beat : 0.03;
    this.body.rotation.x = (shock ? -0.07 : this.stands ? lean * 0.4 : lean) + 0.006 * wave(0.6, 3);
    this.body.rotation.z = 0.012 * wave(0.29, 5) + (act.talk ? 0.012 * wave(1.1, 0) : 0);

    // look: the eyes go first, then the head, then a little of the shoulders
    this.root.updateWorldMatrix(true, false);
    const to = this.root.worldToLocal(v(act.look)).sub(new THREE.Vector3(0, this.body.position.y + NECK, 0));
    const wantYaw = Math.atan2(to.x, to.z), wantPitch = -Math.atan2(to.y, Math.hypot(to.x, to.z));
    const reach = Math.max(-1.25, Math.min(1.25, wantYaw));
    const nod = act.talk ? 0.045 * beat * Math.sin(now * 4.1 + s) + 0.03 * wave(2.3, 1) : act.pose === "listen" || act.pose === "desk" ? 0.03 * Math.max(0, Math.sin(now * 2.2 + s)) * (Math.sin(now * 0.31 + s) > 0.35 ? 1 : 0) : 0;
    this.turn += (reach * 0.24 - this.turn) * k(3);
    this.yaw += (reach * 0.62 - this.yaw) * k(5.5);
    this.pitch += (Math.max(-0.4, Math.min(0.45, wantPitch)) * 0.75 - this.pitch) * k(5.5);
    this.roll += ((act.talk ? 0.05 * wave(0.8, 0) : 0.05 * wave(0.23, 2)) - this.roll) * k(3);
    this.body.rotation.y = this.turn + 0.02 * wave(0.41, 0);
    this.head.rotation.set(this.pitch + nod + (shock ? -0.12 : 0) - this.body.rotation.x * 0.8, this.yaw + 0.02 * wave(0.7, 4) + (act.talk ? 0.05 * wave(1.7, 0.4) : 0), this.roll, "YXZ");
    const saccade = 0.05 * Math.sin(Math.floor(now * 0.9 + s) * 12.99) * (act.talk ? 0.6 : 1);
    for (const e of this.eyes) e.rotation.set(wantPitch * 0.25 - nod * 0.8, Math.max(-0.5, Math.min(0.5, wantYaw - this.turn - this.yaw)) + saccade * 0.6, 0);

    this.fall += ((act.pose === "faint" ? 1 : 0) - this.fall) * k(act.pose === "faint" ? 2.6 : 8);
    this.root.children[0].position.z = 0;
    if (this.fall > 0.001 && this.stands) {
      // over backwards, stiff as a board
      const f = this.fall * this.fall;
      this.body.rotation.x -= f * 1.42;
      this.body.position.y = STAND * (1 - f) + 0.16 * f;
      this.body.position.z = -STAND * Math.sin(f * 1.42) * 0.92;
    } else this.body.position.z = 0;
    for (const a of this.arms) this.reach(a, act, now, beat, k(act.talk ? 7 : 6), s);
    this.fresh = false;
  }

  private reach(a: ArmState, act: Act, now: number, beat: number, k: number, s: number) {
    const F = this.frame, d = a.side;
    let at: V3, fingers: V3, palm: V3;
    let grip: Grip = "rest";
    const seated = !this.stands;
    // which hand they use: the one nearer what they point at
    const aim = act.aim ? this.body.worldToLocal(v(act.aim)) : null;
    const lead = aim ? (aim.x > 0 ? 1 : -1) : Math.sin(this.seed * 5.1) > 0 ? 1 : -1;
    const osc = (f: number, p: number) => Math.sin(now * f + s + p);
    if (seated) {
      at = [d * 0.088, -0.318, 0.315];
      fingers = [-d * 0.75, -0.02, 0.62];
      palm = [0, -1, 0.05];
      if (a.side !== lead) at[2] += 0.035;
    } else {
      at = [d * 0.245, -0.55, 0.05];
      fingers = [-d * 0.05, -1, 0.16];
      palm = [-d, 0, 0.1];
      if (a.side !== lead) {
        // the other hand rests at the waist
        at = [d * 0.13, -0.3, 0.235];
        fingers = [-d * 0.85, 0.12, 0.4];
        palm = [0, -0.35, -1];
      }
    }
    const p = act.pose;
    if (p === "cheer") {
      at = [d * 0.3, 0.27 + 0.05 * osc(9, d), 0.1];
      fingers = [-d * 0.1, 1, 0.05];
      palm = [-d * 0.4, 0, 1];
      grip = "fist";
    } else if (p === "shock" || (p === "faint" && this.fall < 0.35)) {
      at = [d * 0.135, 0.13, 0.055];
      fingers = [-d * 0.35, 0.85, -0.35];
      palm = [-d, 0.1, -0.25];
      grip = "flat";
    } else if (p === "faint") {
      at = [d * 0.5, 0.1, 0.05];
      fingers = [d, 0.3, 0];
      palm = [0, 0, 1];
      grip = "open";
    } else if (p === "sweat" && a.side === lead) {
      at = [d * (0.105 + 0.02 * osc(5, 0)), 0.185, 0.125];
      fingers = [-d * 0.9, 0.35, 0.05];
      palm = [0, 0.1, -1];
      grip = "flat";
    } else if (p === "spin" && a.side === lead) {
      at = [d * 0.2, 0.0 + 0.07 * Math.sin(now * 8), 0.33 + 0.05 * Math.cos(now * 8)];
      fingers = [0, 0.75, 0.6];
      palm = [-d, 0, 0.2];
      grip = "point";
    } else if ((p === "point" || p === "tap") && aim && a.side === lead) {
      const S = v([d * F.shoulder[0], F.shoulder[1], F.shoulder[2]]);
      const to = aim.clone().sub(S);
      const len = Math.min(to.length() - 0.17, (F.upper + F.fore) * (p === "tap" ? 0.92 + 0.05 * osc(7, 0) : 0.94));
      to.normalize();
      const w = S.clone().addScaledVector(to, len);
      at = [w.x, w.y + 0.012 * osc(2.1, 0), w.z];
      fingers = [to.x, to.y, to.z];
      palm = [to.z * -0.3 * d, -1, 0];
      grip = p === "tap" ? "flat" : "point";
    } else if (act.talk) {
      // talking hands: one or both come up, open, on the stresses
      const both = Math.sin(now * 0.47 + s) > 0.1;
      const mine = a.side === lead ? 1 : both ? 0.85 : 0;
      const up = Math.max(0, Math.sin(now * 0.74 + s * 1.7) * 0.55 + 0.6) * mine;
      if (up > 0.12) {
        const lift = up * (0.72 + 0.28 * beat);
        const from = seated ? -0.318 : -0.32;
        at = [d * (0.15 + 0.075 * lift + 0.02 * osc(2.9, d)), from + 0.17 * lift + 0.035 * osc(4.1, d) * lift, 0.29 + 0.04 * osc(1.9, d)];
        fingers = [-d * 0.3 + 0.2 * osc(1.3, d), 0.35 * lift, 0.85];
        palm = [-d * 0.75, 0.55, 0.1];
        grip = Math.sin(now * 0.33 + s) > 0.45 && a.side === lead ? "point" : "open";
        if (grip === "point") palm = [-d * 0.9, -0.2, 0.1];
      }
    }
    a.at.lerp(X.set(...at), k);
    a.fingers.lerp(X.set(...fingers).normalize(), k);
    a.palm.lerp(X.set(...palm).normalize(), k);
    for (const [g, m] of a.grips) m.visible = g === grip;

    // shoulder → elbow → wrist
    const S = new THREE.Vector3(d * F.shoulder[0], F.shoulder[1], F.shoulder[2]);
    const to = a.at.clone().sub(S);
    const L = Math.min(to.length(), F.upper + F.fore - 0.004);
    to.normalize();
    const along = (F.upper ** 2 - F.fore ** 2 + L * L) / (2 * L);
    const off = Math.sqrt(Math.max(0, F.upper ** 2 - along ** 2));
    // elbows point down and out
    const pole = new THREE.Vector3(d * 0.75, a.at.y > 0.05 ? -0.35 : -1, a.at.y > 0.05 ? 0.1 : -0.55);
    pole.addScaledVector(to, -pole.dot(to)).normalize();
    const elbow = S.clone().addScaledVector(to, along).addScaledVector(pole, off);
    const wrist = S.clone().addScaledVector(to, L);
    a.upper.position.copy(S);
    aimDown(a.upper, elbow.clone().sub(S), pole.clone().negate());
    a.fore.position.copy(elbow);
    aimDown(a.fore, wrist.clone().sub(elbow), a.palm.clone().multiplyScalar(0.5).add(pole.clone().multiplyScalar(-0.5)));
    a.hand.position.copy(wrist);
    aimDown(a.hand, a.fingers, a.palm);
  }

  dispose() {
    for (const o of this.own) o.dispose();
  }
}
