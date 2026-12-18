// Apogeum: scena 3D (Three.js). Planety w stylu low-poly z płaskim cieniowaniem, rakieta z brył prostych.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { C, ROCKET, dX, dZ, clamp } from './sim.js';

// ---------------------------------------------------------------------------------------------
// szum
function hash(ix, iy, iz) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(iz, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function vnoise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iy, iz), b = hash(ix + 1, iy, iz), c = hash(ix, iy + 1, iz), d = hash(ix + 1, iy + 1, iz);
  const e = hash(ix, iy, iz + 1), f = hash(ix + 1, iy, iz + 1), g = hash(ix, iy + 1, iz + 1), h = hash(ix + 1, iy + 1, iz + 1);
  const x1 = a + (b - a) * fx, x2 = c + (d - c) * fx, x3 = e + (f - e) * fx, x4 = g + (h - g) * fx;
  const y1 = x1 + (x2 - x1) * fy, y2 = x3 + (x4 - x3) * fy;
  return y1 + (y2 - y1) * fz;
}
function fbm(x, y, z, oct) {
  let amp = 0.5, fr = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * vnoise(x * fr + i * 17.3, y * fr + i * 9.1, z * fr + i * 5.7);
    norm += amp;
    fr *= 2.03;
    amp *= 0.5;
  }
  return sum / norm;
}
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Buduje siatkę planety: wysokości w wierzchołkach, jeden kolor na ściankę (styl "fasetkowy").
function buildPlanetGeometry(R, detail, heightFn, colorFn) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-5);
  const pos = g.attributes.position;
  const idx = g.index.array;
  const n = pos.count;
  const dirs = new Float32Array(n * 3);
  const rad = new Float32Array(n);
  const tone = new Float32Array(n);
  const tmp = { h: 0, t: 0 };
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const l = Math.hypot(x, y, z);
    const dx = x / l, dy = y / l, dz = z / l;
    dirs[i * 3] = dx; dirs[i * 3 + 1] = dy; dirs[i * 3 + 2] = dz;
    heightFn(dx, dy, dz, tmp);
    rad[i] = R + tmp.h;
    tone[i] = tmp.t;
  }
  const faces = idx.length / 3;
  const P = new Float32Array(faces * 9);
  const Col = new Float32Array(faces * 9);
  const col = new THREE.Color();
  for (let f = 0; f < faces; f++) {
    const a = idx[f * 3], b = idx[f * 3 + 1], c = idx[f * 3 + 2];
    const ids = [a, b, c];
    let tn = 0, hh = 0, cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < 3; k++) {
      const i = ids[k];
      P[f * 9 + k * 3] = dirs[i * 3] * rad[i];
      P[f * 9 + k * 3 + 1] = dirs[i * 3 + 1] * rad[i];
      P[f * 9 + k * 3 + 2] = dirs[i * 3 + 2] * rad[i];
      tn += tone[i]; hh += rad[i] - R;
      cx += dirs[i * 3]; cy += dirs[i * 3 + 1]; cz += dirs[i * 3 + 2];
    }
    const l = Math.hypot(cx, cy, cz) || 1;
    colorFn(tn / 3, hh / 3, cx / l, cy / l, cz / l, f, col);
    for (let k = 0; k < 3; k++) {
      Col[f * 9 + k * 3] = col.r; Col[f * 9 + k * 3 + 1] = col.g; Col[f * 9 + k * 3 + 2] = col.b;
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('color', new THREE.BufferAttribute(Col, 3));
  out.computeVertexNormals();
  out.computeBoundingSphere();
  return out;
}

const SEA = 0.5;
function makeEarth() {
  const heightFn = (dx, dy, dz, o) => {
    let n = fbm(dx * 1.7 + 3.1, dy * 1.7 + 7.7, dz * 1.7 + 1.3, 5);
    const ang = Math.acos(clamp(dx, -1, 1));
    const w = 1 - smooth(0.03, 0.1, ang);
    n = n * (1 - w) + 0.6 * w;
    o.t = n;
    o.h = n < SEA ? 0 : Math.min((n - SEA) * 42, 12) * (1 - w);
  };
  const cOcDeep = new THREE.Color(0x1a3c78), cOcShallow = new THREE.Color(0x2f80b4), cSand = new THREE.Color(0xd8c48a);
  const cGrass = new THREE.Color(0x5c9a48), cForest = new THREE.Color(0x3b7240), cRock = new THREE.Color(0x8a7556), cSnow = new THREE.Color(0xeef2f4);
  const colorFn = (n, h, dx, dy, dz, f, out) => {
    const j = 1 + (hash(f, 7, 3) - 0.5) * 0.07;
    if (n < SEA) {
      out.copy(cOcDeep).lerp(cOcShallow, smooth(0.32, SEA, n));
      if (Math.abs(dy) > 0.93) out.lerp(cSnow, smooth(0.93, 0.96, Math.abs(dy)));
    } else if (Math.abs(dy) > 0.9) out.copy(cSnow);
    else if (h < 0.7 && Math.acos(clamp(dx, -1, 1)) > 0.13) out.copy(cSand);
    else if (h < 5) out.copy(cGrass).lerp(cForest, smooth(0.45, 0.8, fbm(dx * 9, dy * 9, dz * 9, 2)));
    else if (h < 9) out.copy(cRock);
    else out.copy(cSnow);
    out.multiplyScalar(j);
  };
  return new THREE.Mesh(buildPlanetGeometry(C.R_E, 72, heightFn, colorFn), new THREE.MeshLambertMaterial({ vertexColors: true }));
}

function makeMoon() {
  const rnd = mulberry(77);
  const craters = [];
  for (let i = 0; i < 150; i++) {
    const u = rnd() * 2 - 1, p = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    const r = 0.014 + Math.pow(rnd(), 2.2) * 0.13;
    craters.push([s * Math.cos(p), u, s * Math.sin(p), r]);
  }
  const heightFn = (dx, dy, dz, o) => {
    let h = (fbm(dx * 3 + 11, dy * 3 + 5, dz * 3 + 2, 4) - 0.5) * 2.2;
    let crat = 0;
    for (let i = 0; i < craters.length; i++) {
      const c = craters[i];
      const d = Math.acos(clamp(dx * c[0] + dy * c[1] + dz * c[2], -1, 1)) / c[3];
      if (d < 1.3) {
        const depth = c[3] * C.R_M * 0.1;
        if (d < 1) { h -= depth * (1 - d * d); crat -= (1 - d * d); }
        else { const k = 1 - (d - 1) / 0.3; h += depth * 0.22 * k * k; crat += 0.3 * k * k; }
      }
    }
    o.h = h;
    o.t = fbm(dx * 1.4 + 31, dy * 1.4 + 7, dz * 1.4 + 19, 3) + crat * 0.12;
  };
  const light = new THREE.Color(0xa9a59b), dark = new THREE.Color(0x6e6b68);
  const colorFn = (t, h, dx, dy, dz, f, out) => {
    out.copy(dark).lerp(light, smooth(0.36, 0.56, t));
    out.multiplyScalar(1 + (hash(f, 3, 9) - 0.5) * 0.08);
  };
  return new THREE.Mesh(buildPlanetGeometry(C.R_M, 52, heightFn, colorFn), new THREE.MeshLambertMaterial({ vertexColors: true }));
}

// ---------------------------------------------------------------------------------------------
// rakieta
const M = {
  white: new THREE.MeshStandardMaterial({ color: 0xe9e2d0, roughness: 0.55, metalness: 0.1 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xd8cdb1, roughness: 0.6, metalness: 0.1 }),
  red: new THREE.MeshStandardMaterial({ color: 0xc8402a, roughness: 0.6, metalness: 0.05 }),
  amber: new THREE.MeshStandardMaterial({ color: 0xe8a33d, roughness: 0.6, metalness: 0.05 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x2a2d36, roughness: 0.5, metalness: 0.5 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x1b2a3a, roughness: 0.2, metalness: 0.6 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x7b8088, roughness: 0.5, metalness: 0.4 }),
};

function cyl(rt, rb, h, mat, y, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.y = y;
  return m;
}

function finShape() {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0);
  sh.lineTo(1.25, -1.25);
  sh.lineTo(1.25, -1.9);
  sh.lineTo(0, -1.9);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: false });
  g.translate(0, 0, -0.07);
  return g;
}
const FIN = finShape();

function buildStage1() {
  const g = new THREE.Group();
  g.add(cyl(0.95, 0.95, 3.9, M.white, -2.25));
  g.add(cyl(0.965, 0.965, 0.55, M.red, -1.2));
  g.add(cyl(0.965, 0.965, 0.3, M.dark, -4.35));
  g.add(cyl(0.4, 0.78, 0.5, M.steel, -4.75, 16));
  for (let k = 0; k < 4; k++) {
    const fin = new THREE.Mesh(FIN, M.red);
    const holder = new THREE.Group();
    fin.position.set(0.9, -3.0, 0);
    holder.add(fin);
    holder.rotation.y = (k * Math.PI) / 2;
    g.add(holder);
  }
  g.add(cyl(0.82, 0.95, 0.35, M.dark, -0.18, 20));
  return g;
}

function buildUpper() {
  const g = new THREE.Group();
  g.add(cyl(0.78, 0.82, 2.3, M.white, 1.2));
  g.add(cyl(0.795, 0.795, 0.28, M.amber, 0.55));
  g.add(cyl(0.795, 0.795, 0.12, M.red, 1.9));
  const cap = cyl(0.36, 0.78, 1.35, M.cream, 2.98, 20);
  g.add(cap);
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.1), M.glass);
  win.position.set(0.55, 2.85, 0);
  win.rotation.z = -0.5;
  g.add(win);
  const win2 = win.clone();
  win2.position.set(-0.55, 2.85, 0);
  win2.rotation.z = 0.5;
  g.add(win2);
  g.add(cyl(0.12, 0.36, 0.4, M.red, 3.85, 16));
  g.add(cyl(0.03, 0.03, 0.7, M.steel, 4.3, 6));
  g.add(cyl(0.2, 0.42, 0.55, M.dark, -0.25, 16));
  // nogi lądownika
  const legs = new THREE.Group();
  for (let k = 0; k < 4; k++) {
    const holder = new THREE.Group();
    const p0 = new THREE.Vector2(0.72, 0.9), p1 = new THREE.Vector2(1.55, -0.9);
    const len = p0.distanceTo(p1);
    const leg = cyl(0.06, 0.06, len, M.steel, 0, 6);
    leg.position.set((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, 0);
    leg.rotation.z = Math.atan2(p1.x - p0.x, p0.y - p1.y) * -1;
    holder.add(leg);
    const foot = cyl(0.3, 0.3, 0.08, M.dark, -0.9, 10);
    foot.position.x = 1.55;
    holder.add(foot);
    holder.rotation.y = (k * Math.PI) / 2 + Math.PI / 4;
    legs.add(holder);
  }
  g.add(legs);
  g.userData.legs = legs;
  return g;
}

function flameMesh() {
  const grp = new THREE.Group();
  const mat1 = new THREE.MeshBasicMaterial({ color: 0xff7a22, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
  const mat2 = new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
  const g1 = new THREE.ConeGeometry(0.62, 1, 14, 1, true);
  g1.rotateX(Math.PI);
  g1.translate(0, -0.5, 0);
  const outer = new THREE.Mesh(g1, mat1);
  const g2 = new THREE.ConeGeometry(0.34, 1, 12, 1, true);
  g2.rotateX(Math.PI);
  g2.translate(0, -0.5, 0);
  const inner = new THREE.Mesh(g2, mat2);
  grp.add(outer, inner);
  grp.userData = { outer, inner };
  return grp;
}

// ---------------------------------------------------------------------------------------------
export function createWorld(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.lowQuality ? 1 : 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05060d);
  const camera = new THREE.PerspectiveCamera(48, 2, 0.5, 120000);

  const SUN = new THREE.Vector3(0.8, -0.42, 0.4).normalize();
  const sunLight = new THREE.DirectionalLight(0xfff0d8, 2.6);
  sunLight.position.copy(SUN).multiplyScalar(1000);
  scene.add(sunLight, sunLight.target);
  const hemi = new THREE.HemisphereLight(0x9bb7e0, 0x30303a, 0.55);
  scene.add(hemi);

  // gwiazdy
  const starGeo = new THREE.BufferGeometry();
  const sp = new Float32Array(3000 * 3), sc = new Float32Array(3000 * 3);
  const rnd = mulberry(5);
  for (let i = 0; i < 3000; i++) {
    const u = rnd() * 2 - 1, p = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    sp[i * 3] = s * Math.cos(p) * 60000; sp[i * 3 + 1] = u * 60000; sp[i * 3 + 2] = s * Math.sin(p) * 60000;
    const b = 0.45 + rnd() * 0.55, warm = rnd();
    sc[i * 3] = b * (warm > 0.7 ? 1 : 0.85); sc[i * 3 + 1] = b * 0.9; sc[i * 3 + 2] = b * (warm > 0.7 ? 0.75 : 1);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(sc, 3));
  const starMat = new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 1, depthWrite: false, fog: false });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  scene.add(stars);

  // planety
  const earth = makeEarth();
  const moon = makeMoon();
  scene.add(earth, moon);
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: SUN.clone() } },
    vertexShader: 'varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vec4 wp = modelMatrix*vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }',
    fragmentShader: 'uniform vec3 uSun; varying vec3 vN; varying vec3 vW; void main(){ vec3 n = normalize(vN); vec3 V = normalize(cameraPosition - vW); float f = pow(1.0 - abs(dot(n, V)), 2.6); float day = smoothstep(-0.3, 0.4, dot(n, uSun)); vec3 col = mix(vec3(0.95,0.48,0.28), vec3(0.34,0.62,1.0), smoothstep(0.0, 0.55, day)); gl_FragColor = vec4(col, f * day * 0.95); }',
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(C.R_E + 28, 72, 48), atmoMat);
  scene.add(atmo);

  // wyrzutnia (lokalnie: y = góra, pozycja na biegunie x świata)
  const pad = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(11, 12, 0.7, 40), new THREE.MeshLambertMaterial({ color: 0x8d8f94 }));
  disc.position.y = -0.3;
  pad.add(disc);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 0.05, 32), new THREE.MeshLambertMaterial({ color: 0x3a3d45 }));
  ring.position.y = 0.06;
  pad.add(ring);
  const towerMat = new THREE.MeshLambertMaterial({ color: 0xb4452c });
  const tower = new THREE.Group();
  for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 11, 0.22), towerMat);
    leg.position.set(x, 5.5, z);
    tower.add(leg);
  }
  for (let k = 1; k <= 5; k++) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 1.6), towerMat);
    brace.position.y = k * 2;
    tower.add(brace);
  }
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.25, 3.2), new THREE.MeshLambertMaterial({ color: 0xd0d0d0 }));
  arm.position.set(0, 7.2, -2.1);
  tower.add(arm);
  tower.position.set(0, 0, 5.2);
  pad.add(tower);
  pad.position.set(C.R_E + 0.05, 0, 0);
  pad.rotation.z = -Math.PI / 2;
  scene.add(pad);

  // rakieta
  const rocket = new THREE.Group();
  const stage1 = buildStage1();
  const upper = buildUpper();
  rocket.add(stage1, upper);
  const flame = flameMesh();
  rocket.add(flame);
  scene.add(rocket);
  const debris = buildStage1();
  debris.visible = false;
  scene.add(debris);

  // wybuch
  const boom = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  boom.visible = false;
  scene.add(boom);
  let boomT = -1;

  // dym przy starcie
  const SMOKE_N = 90;
  const smokePos = new Float32Array(SMOKE_N * 3);
  const smokeVel = new Float32Array(SMOKE_N * 3);
  const smokeAge = new Float32Array(SMOKE_N).fill(99);
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smokeTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({ size: 5, map: smokeTex, color: 0xd8d2c6, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true }));
  smoke.frustumCulled = false;
  scene.add(smoke);
  let smokeAcc = 0, smokeIdx = 0;

  // tor lotu i znaczniki
  const lineMat = new LineMaterial({ color: 0x66d9c8, linewidth: 3, transparent: true, opacity: 0.95, depthWrite: false });
  const lineGeo = new LineGeometry();
  lineGeo.setPositions([0, 0, 0, 1, 0, 0]);
  const pathLine = new Line2(lineGeo, lineMat);
  pathLine.frustumCulled = false;
  scene.add(pathLine);
  const ringMat = new LineMaterial({ color: 0x4a5368, linewidth: 1.5, transparent: true, opacity: 0.8, depthWrite: false });
  const ringPts = [];
  for (let i = 0; i <= 256; i++) { const a = (i / 256) * Math.PI * 2; ringPts.push(C.D * Math.cos(a), 0, -C.D * Math.sin(a)); }
  const ringGeo = new LineGeometry();
  ringGeo.setPositions(ringPts);
  const moonRing = new Line2(ringGeo, ringMat);
  moonRing.frustumCulled = false;
  moonRing.visible = false;
  scene.add(moonRing);

  function labelSprite(text, color) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const x = c.getContext('2d');
    x.font = 'bold 34px ui-monospace, Menlo, Consolas, monospace';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.strokeStyle = 'rgba(5,6,13,0.9)'; x.lineWidth = 6; x.strokeText(text, 64, 32);
    x.fillStyle = color; x.fillText(text, 64, 32);
    const t = new THREE.CanvasTexture(c);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, sizeAttenuation: false }));
    sp.scale.set(0.09, 0.045, 1);
    sp.renderOrder = 10;
    sp.visible = false;
    scene.add(sp);
    return sp;
  }
  const mkAp = labelSprite('Ap', '#ffb347');
  const mkPe = labelSprite('Pe', '#66d9c8');
  const mkMoon = labelSprite('✦', '#f4ead5');
  const mkMoonBody = labelSprite('KSIĘŻYC', '#d8d2c0');
  mkMoonBody.scale.set(0.2, 0.05, 1);
  let distSmooth = 0;
  const mkRocket = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = '#ffb347'; x.beginPath(); x.moveTo(32, 6); x.lineTo(50, 54); x.lineTo(32, 44); x.lineTo(14, 54); x.closePath(); x.fill();
    x.strokeStyle = '#05060d'; x.lineWidth = 4; x.stroke();
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false, sizeAttenuation: false }));
    sp.scale.set(0.045, 0.045, 1);
    sp.renderOrder = 11;
    sp.visible = false;
    scene.add(sp);
    return sp;
  })();

  // ------------------------------------------------------------------------------------------
  const upS = new THREE.Vector3(1, 0, 0);
  const tmpV = new THREE.Vector3();
  const north = new THREE.Vector3(0, 1, 0);
  const NORTH_CAM = new THREE.Vector3(0, -1, 0); // kamera po stronie "południowej"
  const q = new THREE.Quaternion();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const hv = new THREE.Vector3();
  const skyDay = new THREE.Color(0x6aa6dc), dusk = new THREE.Color(0x6b4a78), night = new THREE.Color(0x070a16), space = new THREE.Color(0x04050b);
  const bg = new THREE.Color();
  let camTarget = new THREE.Vector3();
  let sceneReady = false;

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    lineMat.resolution.set(w, h);
    ringMat.resolution.set(w, h);
  }
  resize();
  window.addEventListener('resize', resize);

  function setQuality(low) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1 : 2));
    resize();
  }

  function placeRocket(game) {
    const s = game.s;
    rocket.position.set(s.x, 0, s.z);
    hv.set(dX(s.a), 0, dZ(s.a));
    q.setFromUnitVectors(yAxis, hv);
    rocket.quaternion.copy(q);
    stage1.visible = s.hasS1;
    upper.userData.legs.visible = !s.hasS1;
    rocket.visible = !s.crashed;
  }

  function updateFlame(game, time) {
    const s = game.s;
    const thr = s.thrusting ? clamp(s.throttle, 0.05, 1) : 0;
    flame.visible = thr > 0 && !s.crashed;
    if (!flame.visible) return;
    const nozzle = s.hasS1 ? -5.0 : -0.52;
    const small = s.hasS1 ? 1 : 0.55;
    const fl = 1 + Math.sin(time * 40) * 0.08 + Math.sin(time * 71) * 0.05;
    flame.position.set(0, nozzle, 0);
    const len = (1.8 + 7.5 * thr) * (s.hasS1 ? 1 : 0.6) * fl;
    flame.userData.outer.scale.set(small, len, small);
    flame.userData.inner.scale.set(small, len * 0.58, small);
  }

  function updateSmoke(game, dt) {
    const s = game.s;
    const c = game.c;
    if (s.thrusting && c.id === 'earth' && c.alt < 70 && !s.crashed) {
      smokeAcc += dt * 70;
      while (smokeAcc >= 1) {
        smokeAcc -= 1;
        const i = smokeIdx++ % SMOKE_N;
        const base = clamp(1 - c.alt / 70, 0.1, 1);
        const ang = Math.random() * Math.PI * 2;
        const upv = tmpV.set(c.ux, 0, c.uz);
        const ex = c.ex, ez = c.ez;
        smokePos[i * 3] = s.x - dX(s.a) * 5 + (Math.random() - 0.5) * 2;
        smokePos[i * 3 + 1] = (Math.random() - 0.5) * 2;
        smokePos[i * 3 + 2] = s.z - dZ(s.a) * 5 + (Math.random() - 0.5) * 2;
        const sp = (4 + Math.random() * 8) * base;
        const side = Math.cos(ang);
        smokeVel[i * 3] = ex * sp * side + upv.x * 1.5;
        smokeVel[i * 3 + 1] = Math.sin(ang) * sp * 0.8;
        smokeVel[i * 3 + 2] = ez * sp * side + upv.z * 1.5;
        smokeAge[i] = 0;
      }
    }
    for (let i = 0; i < SMOKE_N; i++) {
      if (smokeAge[i] < 4) {
        smokeAge[i] += dt;
        smokePos[i * 3] += smokeVel[i * 3] * dt;
        smokePos[i * 3 + 1] += smokeVel[i * 3 + 1] * dt;
        smokePos[i * 3 + 2] += smokeVel[i * 3 + 2] * dt;
        smokeVel[i * 3] *= 1 - dt * 0.5; smokeVel[i * 3 + 1] *= 1 - dt * 0.5; smokeVel[i * 3 + 2] *= 1 - dt * 0.5;
      } else {
        smokePos[i * 3 + 1] = -99999;
      }
    }
    smokeGeo.attributes.position.needsUpdate = true;
  }

  // linia toru: tablica współrzędnych (x,y,z) w świecie
  function setPath(arr, n, color) {
    if (n >= 2) {
      pathLine.geometry.dispose();
      pathLine.geometry = new LineGeometry();
      pathLine.geometry.setPositions(arr.slice(0, n * 3));
      pathLine.visible = true;
    } else pathLine.visible = false;
    lineMat.color.set(color || 0x66d9c8);
  }
  function hidePath() { pathLine.visible = false; }

  function setMarker(sp, x, z, show) {
    sp.visible = show;
    if (show) sp.position.set(x, 0, z);
  }

  function render(game, view, time, dt) {
    const s = game.s;
    const c = game.c;
    // pozycje ciał
    moon.position.set(c.M[0], 0, c.M[1]);
    placeRocket(game);
    updateFlame(game, time);
    updateSmoke(game, dt);

    // odrzucony człon
    const d = game.debris;
    debris.visible = !!d;
    if (d) {
      debris.position.set(d.x, 0, d.z);
      hv.set(dX(d.a), 0, dZ(d.a));
      q.setFromUnitVectors(yAxis, hv);
      debris.quaternion.copy(q);
    }

    // eksplozja
    if (view.boom && boomT < 0) { boomT = 0; boom.visible = true; boom.position.set(s.x, 0, s.z); }
    if (!s.crashed && boomT >= 0) { boomT = -1; boom.visible = false; }
    if (boomT >= 0) {
      boomT += dt;
      boom.scale.setScalar(2 + boomT * 12);
      boom.material.opacity = Math.max(0, 0.9 - boomT * 0.7);
      if (boomT > 1.4) boom.visible = false;
    }

    // lokalny "góra" (płynnie)
    tmpV.set(c.ux, 0, c.uz);
    upS.lerp(tmpV, 1 - Math.exp(-dt * 3)).normalize();
    const map = view.map;
    moonRing.visible = map;
    const wantDist = view.dist * (1 + clamp((c.alt - 25) / 18, 0, 20));
    distSmooth = distSmooth === 0 ? wantDist : distSmooth + (wantDist - distSmooth) * (1 - Math.exp(-dt * 3));
    mkRocket.visible = map || distSmooth > 160;
    mkMoonBody.visible = map;
    if (map) mkMoonBody.position.set(c.M[0], 0, c.M[1] + 520);
    mkRocket.position.set(s.x, 0, s.z);
    if (map) {
      camera.up.set(1, 0, 0);
      camera.position.set(0, -view.mapDist, 0);
      camera.lookAt(0, 0, 0);
    } else {
      // kamera: z boku (od "południa"), góra = pion lokalny, planeta poniżej
      camTarget.set(s.x + dX(s.a) * 2.8, 0, s.z + dZ(s.a) * 2.8);
      const east = tmpV.copy(north).cross(upS).normalize(); // (0,1,0) x up
      const ce = Math.cos(view.el), se = Math.sin(view.el);
      const off = new THREE.Vector3();
      off.addScaledVector(east, ce * Math.sin(view.az));
      off.addScaledVector(upS, se);
      off.addScaledVector(NORTH_CAM, ce * Math.cos(view.az));
      off.multiplyScalar(distSmooth);
      camera.up.copy(upS);
      camera.position.copy(camTarget).add(off);
      camera.lookAt(camTarget);
    }
    stars.position.copy(camera.position);
    atmo.visible = true;

    // tło: błękit nieba w dzień nisko nad Ziemią, fiolet o zmierzchu
    const sunPlane = Math.hypot(SUN.x, SUN.z);
    const day = c.id === 'earth' ? (c.ux * SUN.x + c.uz * SUN.z) / sunPlane : -1;
    const dayF = smooth(-0.14, 0.12, day);
    const skyRaw = c.id === 'earth' ? clamp(1 - c.alt / 150, 0, 1) : 0;
    const sky = skyRaw * skyRaw;
    bg.copy(space);
    if (sky > 0) {
      const tint = dusk.clone().lerp(skyDay, smooth(0.0, 0.35, day));
      bg.lerp(night, sky);
      bg.lerp(tint, sky * dayF);
    }
    scene.background.copy(bg);
    starMat.opacity = clamp(1 - sky * dayF * 1.1, 0, 1);

    hemi.intensity = 0.5 + sky * dayF * 0.5;
    renderer.render(scene, camera);
  }

  return {
    renderer, scene, camera, render, resize, setPath, hidePath, setMarker, setQuality,
    markers: { ap: mkAp, pe: mkPe, moon: mkMoon },
    dom: canvas,
  };
}
