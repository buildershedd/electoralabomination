// The two broadcasts that aren't in a newsroom: Central Broadcast's desk before a painted lake, and Neon Stream's
// synthwave landscape with the map floating over it.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { noise } from "./sculpt.ts";
import { glow, screen, type Built } from "./sets.ts";

type Own = Built["own"];
export interface World {
  group: THREE.Group;
  own: Own;
  time: { value: number };
  pulse: { value: number };
  /** the screen that shows one race, if it has one */
  panel?: { mesh: THREE.Mesh; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture };
}

const fbm = (x: number, y: number, o = 5) => {
  let v = 0, a = 0.5, f = 1;
  for (let i = 0; i < o; i++) {
    v += a * noise(x * f, y * f, i * 7.7);
    a *= 0.5;
    f *= 2.03;
  }
  return v;
};

/** the mural: dawn over a crater lake, ranges with snow, mist between them, pines at the sides */
function mural(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 1600;
  c.height = 900;
  const g = c.getContext("2d")!;
  const sky = g.createLinearGradient(0, 0, 0, 520);
  for (const [o, k] of [[0, "#5d86b8"], [0.45, "#c9c3d0"], [0.75, "#ffd9a0"], [1, "#ffb870"]] as const) sky.addColorStop(o, k);
  g.fillStyle = sky;
  g.fillRect(0, 0, 1600, 900);
  // the sun and its rays
  g.save();
  g.translate(980, 330);
  g.globalAlpha = 0.13;
  g.fillStyle = "#fff3c4";
  for (let i = 0; i < 36; i++) {
    g.rotate((Math.PI * 2) / 36);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(1500, -62);
    g.lineTo(1500, 62);
    g.fill();
  }
  g.restore();
  const sun = g.createRadialGradient(980, 330, 20, 980, 330, 270);
  sun.addColorStop(0, "#fffbe2");
  sun.addColorStop(0.2, "#ffe58e");
  sun.addColorStop(1, "rgba(255,190,90,0)");
  g.fillStyle = sun;
  g.fillRect(0, 0, 1600, 620);
  // clouds, brushed on
  for (let i = 0; i < 260; i++) {
    const x = noise(i, 0, 1) * 800 + 800, y = 60 + (noise(i, 5, 2) * 0.5 + 0.5) * 190;
    g.fillStyle = `rgba(255,${225 + (i % 20)},${205 + (i % 30)},.055)`;
    g.beginPath();
    g.ellipse(x + (i % 9) * 40, y, 130 + (i % 7) * 26, 9 + (i % 5) * 5, 0, 0, 7);
    g.fill();
  }
  // four ranges, the far ones pale
  const water = 560;
  const ranges = [[430, 170, 0.0034, "#8fa0c4", "#eef3fb"], [470, 190, 0.0046, "#5f7299", "#ffffff"], [515, 130, 0.007, "#3d4f70", "#dfe8f4"], [552, 66, 0.012, "#26384f", "#26384f"]] as const;
  ranges.forEach(([base, amp, f, tone, snow], k) => {
    const y = (x: number) => base - Math.abs(fbm(x * f + k * 31, k * 9.1)) * amp * 1.9 - (k < 3 ? 60 * Math.exp(-(((x - 560) / 330) ** 2)) : 0);
    g.beginPath();
    g.moveTo(0, water + 6);
    for (let x = 0; x <= 1600; x += 3) g.lineTo(x, y(x));
    g.lineTo(1600, water + 6);
    g.closePath();
    const gr = g.createLinearGradient(0, base - amp, 0, water);
    gr.addColorStop(0, tone);
    gr.addColorStop(1, k < 3 ? "#d8c3b8" : "#2c3f55");
    g.fillStyle = gr;
    g.fill();
    if (k < 3)
      for (let x = 0; x < 1600; x += 2) {
        // snow on the lit side of the ridges
        const top = y(x), slope = y(x + 6) - y(x - 6);
        const len = Math.max(0, base - 40 - top) * (0.42 + 0.3 * fbm(x * 0.02, k * 3));
        g.fillStyle = snow;
        g.globalAlpha = 0.24 + 0.4 * Math.max(0, Math.min(1, 0.5 + slope * 0.05));
        g.fillRect(x, top, 2, len);
      }
    g.globalAlpha = 1;
    if (k < 3) {
      const mist = g.createLinearGradient(0, water - 90, 0, water);
      mist.addColorStop(0, "rgba(255,232,210,0)");
      mist.addColorStop(1, "rgba(255,232,210,.6)");
      g.fillStyle = mist;
      g.fillRect(0, water - 90, 1600, 96);
    }
  });
  // the lake: the view above, upside down and rippled
  for (let y = water; y < 900; y++) {
    const d = y - water;
    const src = Math.max(0, water - d * 1.05 - 2);
    const wob = Math.sin(d * 0.6) * (1 + d * 0.035) + Math.sin(d * 0.17) * 3;
    g.globalAlpha = 0.86;
    g.drawImage(c, 0, src, 1600, 1, wob, y, 1600, 1);
  }
  g.globalAlpha = 1;
  const deep = g.createLinearGradient(0, water, 0, 900);
  deep.addColorStop(0, "rgba(40,80,120,.18)");
  deep.addColorStop(1, "rgba(10,40,80,.8)");
  g.fillStyle = deep;
  g.fillRect(0, water, 1600, 340);
  for (let i = 0; i < 420; i++) {
    const y = water + 6 + ((i * 37) % 320);
    g.fillStyle = `rgba(255,236,190,${0.05 + 0.18 * Math.exp(-((((i * 97) % 1600) - 980) ** 2) / 60000)})`;
    g.fillRect(((i * 97) % 1600) - 20, y, 26 + (i % 40), 1.6);
  }
  // pines leaning in from both sides
  const pine = (x0: number, dir: number, h: number) => {
    g.strokeStyle = "#1d1a17";
    g.lineCap = "round";
    for (let i = 0; i < 60; i++) {
      const u = i / 60;
      g.lineWidth = 26 * (1 - u) + 5;
      g.beginPath();
      g.moveTo(x0 + dir * (u * u * 150), 900 - u * h);
      g.lineTo(x0 + dir * ((u + 0.02) ** 2 * 150), 900 - (u + 0.02) * h);
      g.stroke();
    }
    for (let b = 0; b < 11; b++) {
      const u = 0.36 + b * 0.062;
      const bx = x0 + dir * u * u * 150, by = 900 - u * h;
      const L = (150 - b * 7) * (b % 2 ? 1 : 0.75), sgn = b % 3 === 0 ? -dir : dir;
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(bx, by);
      g.quadraticCurveTo(bx + sgn * L * 0.5, by - 6, bx + sgn * L, by - 26);
      g.stroke();
      for (let n = 0; n < 150; n++) {
        const q = 0.25 + 0.8 * ((n * 0.618) % 1);
        g.fillStyle = ["#1f4a36", "#2f6446", "#16382a", "#4c7d50"][n % 4];
        g.beginPath();
        g.ellipse(bx + sgn * L * q + noise(n, b, 0) * 26, by - 6 - 20 * q + noise(n, b, 5) * 15, 13, 3.4, noise(n, b, 9), 0, 7);
        g.fill();
      }
    }
  };
  pine(110, 1, 700);
  pine(1530, -1, 760);
  return c;
}

export function centralWorld(lite: boolean): World {
  const group = new THREE.Group();
  const own: Own = [];
  const keep = <T extends { dispose(): void }>(x: T): T => (own.push(x), x);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, cast = false) => {
    const m = new THREE.Mesh(keep(geo), mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const time = { value: 0 }, pulse = { value: 0 };
  const paint = keep(new THREE.CanvasTexture(mural()));
  paint.colorSpace = THREE.SRGBColorSpace;
  const back = add(new THREE.PlaneGeometry(7.6, 4.275), keep(new THREE.MeshBasicMaterial({ map: paint, toneMapped: false, color: new THREE.Color(0.86, 0.86, 0.86) })));
  back.position.set(0, 1.62, -2.6);
  const gold = keep(new THREE.MeshStandardMaterial({ color: "#d9a43a", metalness: 1, roughness: 0.28 }));
  // a gilded frame round the painting
  const bars = [[7.9, 0.16, 0, 4.26], [7.9, 0.16, 0, -0.14]].map(([w, h, x, y]) => new THREE.BoxGeometry(w, h, 0.14).translate(x, y, -2.55));
  add(mergeGeometries(bars)!, gold);

  // velvet curtains, gathered to the sides, and a swag across the top
  const velvet = keep(lite ? new THREE.MeshStandardMaterial({ color: "#a30f18", roughness: 0.8, side: THREE.DoubleSide }) : new THREE.MeshPhysicalMaterial({ color: "#9a0c15", roughness: 0.75, sheen: 1, sheenColor: new THREE.Color("#ff6a5a"), sheenRoughness: 0.35, side: THREE.DoubleSide }));
  const cloth = (w: number, h: number, nx: number, ny: number, f: (u: number, v: number) => [number, number, number]) => {
    const g = new THREE.PlaneGeometry(w, h, nx, ny);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(p.getX(i) / w + 0.5, 0.5 - p.getY(i) / h));
    g.computeVertexNormals();
    return g;
  };
  for (const s of [-1, 1])
    add(cloth(1, 1, 150, 40, (u, v) => {
      const pull = 1 - 0.52 * Math.exp(-(((v - 0.62) / 0.2) ** 2));
      const x = s * (3.35 - u * 1.55 * pull);
      return [x, 4.5 - v * 4.6, -1.75 + Math.sin(u * 46 + v * 1.2) * 0.085 * (0.6 + 0.4 * v) + 0.05 * Math.sin(u * 9)];
    }), velvet, true);
  for (let k = 0; k < 3; k++)
    add(cloth(1, 1, 60, 30, (u, v) => {
      const x = (k - 1.5 + u) * 1.75;
      const sag = Math.sin(u * Math.PI);
      return [x, 4.45 - v * (0.32 + 0.62 * sag) - 0.05 * sag, -1.55 + Math.sin(v * 24) * 0.045 * (0.3 + sag) + 0.12 * sag];
    }), velvet, true);
  const cord: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    cord.push(new THREE.TorusGeometry(0.42, 0.03, 10, 40).scale(1, 0.28, 0.42).rotateZ(s * 0.35).translate(s * 2.93, 1.62, -1.72));
    cord.push(new THREE.CylinderGeometry(0.025, 0.085, 0.42, 20).translate(s * 2.62, 1.32, -1.5), new THREE.SphereGeometry(0.06, 20, 14).translate(s * 2.62, 1.55, -1.5));
  }
  for (let i = 0; i < 90; i++) cord.push(new THREE.CylinderGeometry(0.011, 0.014, 0.13, 6).translate(-2.62 + i * 0.0589, 4.45 - (0.42 + 0.67 * Math.abs(Math.sin((((i * 0.0589) % 1.75) / 1.75) * Math.PI))) - 0.0, -1.46 + 0.12 * Math.abs(Math.sin((((i * 0.0589) % 1.75) / 1.75) * Math.PI))));
  add(mergeGeometries(cord.map((g) => g.toNonIndexed()))!, gold, true);

  // the desk: lacquered wood with gold beading and a star
  const wood = screen(1024, 512);
  keep(wood.tex);
  {
    const g = wood.canvas.getContext("2d")!;
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 1024; x += 4) {
        const v = fbm(x * 0.004, y * 0.06, 4) + 0.35 * Math.sin((y + fbm(x * 0.006, y * 0.01, 3) * 60) * 0.23);
        const k = 0.5 + v * 0.32;
        g.fillStyle = `rgb(${92 + k * 70},${40 + k * 42},${18 + k * 20})`;
        g.fillRect(x, y, 4, 1);
      }
  }
  const lacquer = keep(new THREE.MeshPhysicalMaterial({ map: wood.tex, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }));
  add(new THREE.BoxGeometry(3.7, 0.05, 0.86).translate(0, 0.745, 0.42), lacquer, true);
  add(new THREE.BoxGeometry(3.6, 0.74, 0.7).translate(0, 0.36, 0.38), lacquer, true);
  const bead: THREE.BufferGeometry[] = [new THREE.BoxGeometry(3.72, 0.018, 0.02).translate(0, 0.72, 0.85), new THREE.BoxGeometry(3.6, 0.03, 0.03).translate(0, 0.1, 0.735)];
  for (const [x, w] of [[-1.2, 0.95], [1.2, 0.95], [0, 1.15]]) for (const [bx, by, bw, bh] of [[0, 0.62, w, 0.014], [0, 0.2, w, 0.014], [-w / 2, 0.41, 0.014, 0.43], [w / 2, 0.41, 0.014, 0.43]]) bead.push(new THREE.BoxGeometry(bw, bh, 0.02).translate(x + bx, by, 0.735));
  const st = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.06 : 0.155, a = Math.PI / 2 + (i * Math.PI) / 5;
    if (i) st.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else st.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  bead.push(new THREE.ExtrudeGeometry(st, { depth: 0.02, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }).translate(0, 0.41, 0.735) as THREE.BufferGeometry);
  add(mergeGeometries(bead.map((g) => (g.index ? g.toNonIndexed() : g)))!, gold);

  // two microphones on bent stems
  const black = keep(new THREE.MeshStandardMaterial({ color: "#17181c", roughness: 0.4, metalness: 0.7 })), mesh = keep(new THREE.MeshStandardMaterial({ color: "#8d929c", roughness: 0.45, metalness: 0.9 }));
  const stems: THREE.BufferGeometry[] = [], heads: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const pts = [[s * 0.3, 0.77, 0.6], [s * 0.3, 0.93, 0.6], [s * 0.25, 1.04, 0.55], [s * 0.17, 1.075, 0.47]].map((p) => new THREE.Vector3(...(p as [number, number, number])));
    stems.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0065, 8), new THREE.CylinderGeometry(0.05, 0.058, 0.02, 28).translate(s * 0.3, 0.78, 0.6));
    heads.push(new THREE.CapsuleGeometry(0.0175, 0.045, 8, 18).rotateZ(s * 1.1).rotateY(s * 0.6).translate(s * 0.15, 1.082, 0.45));
  }
  add(mergeGeometries(stems.map((g) => g.toNonIndexed()))!, black, true);
  add(mergeGeometries(heads.map((g) => g.toNonIndexed()))!, mesh, true);
  // the script she reads from
  const paper = keep(new THREE.MeshStandardMaterial({ color: "#f6f2e8", roughness: 0.9 }));
  for (let i = 0; i < 5; i++) {
    const m = add(new THREE.BoxGeometry(0.42, 0.002, 0.27), paper);
    m.position.set(i * 0.004, 0.773 + i * 0.0025, 0.42);
    m.rotation.y = i * 0.012 - 0.02;
  }

  // a basket of begonias: petals round each head, leaves under them
  const petal = new THREE.SphereGeometry(0.02, 10, 7).scale(1, 0.35, 1.35).translate(0, 0, 0.018);
  const flowers = 74;
  const blooms = new THREE.InstancedMesh(keep(petal), keep(new THREE.MeshStandardMaterial({ roughness: 0.55 })), flowers * 6);
  const leaves = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.036, 8, 6).scale(0.55, 0.12, 1.2)), keep(new THREE.MeshStandardMaterial({ color: "#2c6b34", roughness: 0.6 })), 130);
  const eyes = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.008, 8, 6)), keep(new THREE.MeshStandardMaterial({ color: "#ffd45a", roughness: 0.6 })), flowers);
  const o = new THREE.Object3D(), pet = new THREE.Object3D();
  o.add(pet);
  const base = new THREE.Vector3(1.05, 1.02, 0.42);
  for (let i = 0; i < flowers; i++) {
    const a = i * 2.39996, h = 1 - ((i + 0.5) / flowers) * 1.15, r = Math.sqrt(Math.max(0, 1 - h * h));
    o.position.set(base.x + Math.cos(a) * r * 0.27, base.y + h * 0.17, base.z + Math.sin(a) * r * 0.19);
    o.lookAt(o.position.x + Math.cos(a) * r, o.position.y + h + 0.5, o.position.z + Math.sin(a) * r + 0.5);
    o.updateMatrix();
    eyes.setMatrixAt(i, o.matrix);
    const col = new THREE.Color().setHSL(0.955 + ((i * 13) % 7) * 0.004, 0.82, 0.42 + ((i * 7) % 5) * 0.045);
    for (let k = 0; k < 6; k++) {
      pet.rotation.set(0, 0, 0);
      pet.rotateZ((k / 6) * Math.PI * 2);
      pet.rotateX(-Math.PI / 2 + 0.55);
      pet.position.set(0, 0, 0);
      o.updateMatrixWorld(true);
      blooms.setMatrixAt(i * 6 + k, pet.matrixWorld);
      blooms.setColorAt(i * 6 + k, col);
    }
  }
  for (let i = 0; i < 130; i++) {
    const a = i * 2.39996, h = 0.3 - (i / 130) * 0.8;
    const r = Math.sqrt(Math.max(0, 1 - h * h));
    pet.removeFromParent();
    pet.position.set(base.x + Math.cos(a) * r * 0.26, base.y + h * 0.17, base.z + Math.sin(a) * r * 0.18);
    pet.rotation.set(h * 0.8, -a, 0.4);
    pet.updateMatrix();
    leaves.setMatrixAt(i, pet.matrix);
  }
  for (const m of [blooms, leaves, eyes]) {
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    own.push(m);
  }
  const vase = add(new THREE.LatheGeometry([[0, 0], [0.07, 0], [0.075, 0.01], [0.1, 0.07], [0.105, 0.12], [0.075, 0.18], [0.085, 0.21]].map(([x, y]) => new THREE.Vector2(x, y)), 48), keep(new THREE.MeshPhysicalMaterial({ color: "#f3f1ea", roughness: 0.15, clearcoat: 1, side: THREE.DoubleSide })), true);
  vase.position.set(base.x, 0.77, base.z);
  add(new THREE.PlaneGeometry(12, 8).rotateX(-Math.PI / 2), keep(new THREE.MeshStandardMaterial({ color: "#6d0f12", roughness: 0.9 })));
  return { group, own, time, pulse };
}

export function neonWorld(lite: boolean): World {
  const group = new THREE.Group();
  const own: Own = [];
  const keep = <T extends { dispose(): void }>(x: T): T => (own.push(x), x);
  const time = { value: 0 }, pulse = { value: 0 };
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => {
    const x = new THREE.Mesh(keep(g), keep(m));
    group.add(x);
    return x;
  };
  const head = "varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }";
  const tail = "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n";
  // the sky: dusk, stars, a banded sun
  const sky = add(new THREE.PlaneGeometry(150, 70), new THREE.ShaderMaterial({
    uniforms: { time, pulse }, depthWrite: false, vertexShader: head,
    fragmentShader: `uniform float time, pulse; varying vec2 vUv; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5); }
      void main(){ float y = vW.y; vec3 c = mix(vec3(.42,.03,.30), vec3(.02,.005,.07), smoothstep(-2., 24., y)); c += vec3(.95,.18,.32) * exp(-max(y,0.)*.22) * .55;
        vec2 g = vW.xy * 1.6; vec2 id = floor(g); float r = h(id); float tw = .6 + .4 * sin(time * (1. + r * 4.) + r * 60.);
        c += step(.965, r) * smoothstep(.16, .0, length(fract(g) - .5 - .25 * (vec2(h(id+3.), h(id+7.)) - .5))) * tw * smoothstep(3., 14., y);
        vec2 s = (vW.xy - vec2(0., 8.2)) / 7.6; float d = length(s);
        float band = step(.0, sin((s.y + .02 * time) * 44.) + s.y * 2.1 + .55);
        vec3 sun = mix(vec3(1.6,.12,.62), vec3(1.7,1.05,.18), smoothstep(-.8, .9, s.y));
        c = mix(c, sun * (1. + pulse * .5), smoothstep(1., .985, d) * band); c += vec3(1.,.2,.5) * exp(-max(0., d - 1.) * 3.2) * (.34 + pulse * .3);
        gl_FragColor = vec4(c, 1.); ${tail} }`,
  }));
  sky.position.set(0, 14, -44);
  // the grid, rolling towards us
  const floor = add(new THREE.PlaneGeometry(120, 70).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { time, pulse }, vertexShader: head,
    fragmentShader: `uniform float time, pulse; varying vec3 vW;
      void main(){ vec2 g = vec2(vW.x, vW.z - time * 1.1) / 1.5; vec2 w = fwidth(g) * 1.3; vec2 a = abs(fract(g - .5) - .5) / w; float l = 1. - min(min(a.x, a.y), 1.);
        float fog = exp(-max(0., 8. - vW.z) * .042); float soft = exp(-min(a.x*w.x, a.y*w.y) * 26.) * .35;
        vec3 c = mix(vec3(.95,.12,.6), vec3(.1,.85,1.), smoothstep(-34., 2., vW.z)) * (l * 1.5 + soft) * fog * (1. + pulse); c += mix(vec3(.30,.02,.22), vec3(.015,.0,.05), smoothstep(-40., -4., vW.z));
        gl_FragColor = vec4(c, 1.); ${tail} }`,
  }));
  floor.position.set(0, 0, -10);
  // mountains either side, dark with lit edges
  for (const s of [-1, 1]) {
    const n = 44, m = 24;
    const g = new THREE.PlaneGeometry(26, 34, n, m).rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const d = Math.max(0, x * s + 12.4) / 12;
      p.setY(i, d * (2.2 + 5.2 * Math.abs(noise(x * 0.24 + 9 * s, z * 0.2, 1)) + 1.6 * Math.abs(noise(x * 0.7, z * 0.6, 4))) - 0.05);
    }
    const flat = g.toNonIndexed();
    const bary = new Float32Array(flat.attributes.position.count * 3);
    for (let i = 0; i < bary.length / 3; i++) bary[i * 3 + (i % 3)] = 1;
    flat.setAttribute("b", new THREE.BufferAttribute(bary, 3));
    flat.computeVertexNormals();
    const x = add(flat, new THREE.ShaderMaterial({
      uniforms: { pulse }, vertexShader: "attribute vec3 b; varying vec3 vB, vW, vN; void main(){ vB = b; vN = normal; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }",
      fragmentShader: `uniform float pulse; varying vec3 vB, vW, vN; void main(){ vec3 w = fwidth(vB) * 1.2; vec3 a = smoothstep(vec3(0.), w, vB); float l = 1. - min(a.x, a.z);
        vec3 c = mix(vec3(.05,.01,.12), vec3(.22,.03,.24), vN.y * .5 + clamp(vW.y * .06, 0., .5)); c = mix(c, mix(vec3(.75,.1,.9), vec3(.1,.8,1.), clamp(vW.y * .11, 0., 1.)) * (1.1 + pulse), l * exp(-max(0., 4. - vW.z) * .03) * .85); gl_FragColor = vec4(c, 1.); ${tail} }`,
    }));
    x.position.set(s * 21, 0, -20);
  }
  // the ring the map floats over
  const ring = add(mergeGeometries([new THREE.TorusGeometry(4.7, 0.03, 8, 120).rotateX(Math.PI / 2), new THREE.TorusGeometry(5.05, 0.012, 8, 120).rotateX(Math.PI / 2)])!, glow("#35e0ff", 1.8));
  ring.scale.set(1.12, 1, 0.68);
  ring.position.set(0, 0.35, 0);
  void lite;
  // one race on a pane of glass
  const s = screen(1600, 900);
  keep(s.tex);
  const mesh = add(new THREE.PlaneGeometry(4.6, 2.5875), new THREE.MeshBasicMaterial({ map: s.tex, transparent: true, opacity: 0, toneMapped: false }));
  const edge = new THREE.LineSegments(keep(new THREE.EdgesGeometry(mesh.geometry)), keep(new THREE.LineBasicMaterial({ color: new THREE.Color("#ff3d9a").multiplyScalar(2) })));
  mesh.add(edge);
  return { group, own, time, pulse, panel: { mesh, canvas: s.canvas, tex: s.tex } };
}
