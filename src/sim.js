// Apogeum: fizyka lotu w płaszczyźnie (x, z). Bez zależności od grafiki, dzięki temu da się ją testować w Node.
// Układ: Ziemia w (0,0), Księżyc krąży po okręgu, rakieta startuje z wyrzutni w punkcie (R_E, 0).
// Kąt a opisuje kierunek (cos a, -sin a). Rosnący kąt = obrót w stronę wschodu (kierunek orbitowania).

export const TAU = Math.PI * 2;

export const C = {
  GM_E: 4.4e5,
  R_E: 600,
  GM_M: 5200,
  R_M: 160,
  D: 7000,
  PHI0: 2.1,
  MOON_SOI: 900, // w tej odległości od Księżyca liczymy orbitę względem niego
};
C.W = Math.sqrt(C.GM_E / (C.D * C.D * C.D));

export const ROCKET = {
  capsule: 1.0,
  s1: { dry: 3.5, fuel: 12.0, thrust: 42, ve: 62, off: 5.0 },
  s2: { dry: 1.2, fuel: 3.5, thrust: 13, ve: 87, off: 0.9 },
};

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const wrap = (a) => {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
};
export const angOf = (x, z) => Math.atan2(-z, x);
export const dX = (a) => Math.cos(a);
export const dZ = (a) => -Math.sin(a);

export function moonAt(t, out) {
  const p = C.PHI0 + C.W * t;
  out[0] = C.D * Math.cos(p);
  out[1] = -C.D * Math.sin(p);
  out[2] = -C.D * C.W * Math.sin(p);
  out[3] = -C.D * C.W * Math.cos(p);
}

function accel(x, z, mx, mz, out) {
  const r2 = x * x + z * z + 1e-6;
  const k = C.GM_E / (r2 * Math.sqrt(r2));
  let ax = -x * k;
  let az = -z * k;
  const ex = x - mx;
  const ez = z - mz;
  const q2 = ex * ex + ez * ez + 1e-6;
  const k2 = C.GM_M / (q2 * Math.sqrt(q2));
  ax -= ex * k2;
  az -= ez * k2;
  out[0] = ax;
  out[1] = az;
}

// Elementy orbity względem ciała o parametrze grawitacyjnym mu. (px,pz,vx,vz) względem ciała.
export function elements(px, pz, vx, vz, mu) {
  const r = Math.hypot(px, pz);
  const v2 = vx * vx + vz * vz;
  const h = px * vz - pz * vx;
  const eps = v2 / 2 - mu / r;
  const rv = px * vx + pz * vz;
  const ex = ((v2 - mu / r) * px - rv * vx) / mu;
  const ez = ((v2 - mu / r) * pz - rv * vz) / mu;
  const e = Math.hypot(ex, ez);
  const el = { r, v: Math.sqrt(v2), h, eps, e, a: Infinity, ra: Infinity, rp: 0, period: Infinity, tAp: Infinity, tPe: Infinity, bound: eps < 0 };
  if (eps < 0) {
    const a = -mu / (2 * eps);
    el.a = a;
    el.ra = a * (1 + e);
    el.rp = a * (1 - e);
    el.period = TAU * Math.sqrt((a * a * a) / mu);
    if (e > 1e-4) {
      const n = Math.sqrt(mu / (a * a * a));
      const cosE = clamp((1 - r / a) / e, -1, 1);
      const sinE = rv / (e * Math.sqrt(mu * a));
      const E = Math.atan2(sinE, cosE);
      let M = E - e * Math.sin(E);
      M = ((M % TAU) + TAU) % TAU;
      el.tPe = (((TAU - M) % TAU) + 0) / n;
      el.tAp = ((((Math.PI - M) % TAU) + TAU) % TAU) / n;
    }
  } else {
    el.rp = (h * h) / (mu * (1 + e));
  }
  return el;
}

// Kontekst lotu względem dominującego ciała (Ziemia albo Księżyc).
export function context(s) {
  const M = [0, 0, 0, 0];
  moonAt(s.t, M);
  const dm = Math.hypot(s.x - M[0], s.z - M[1]);
  const moon = dm < C.MOON_SOI;
  const cx = moon ? M[0] : 0;
  const cz = moon ? M[1] : 0;
  const cvx = moon ? M[2] : 0;
  const cvz = moon ? M[3] : 0;
  const mu = moon ? C.GM_M : C.GM_E;
  const R = moon ? C.R_M : C.R_E;
  const px = s.x - cx;
  const pz = s.z - cz;
  const vx = s.vx - cvx;
  const vz = s.vz - cvz;
  const r = Math.hypot(px, pz);
  const th = angOf(px, pz);
  const ux = px / r;
  const uz = pz / r;
  const ex = uz;
  const ez = -ux;
  const off = s.hasS1 ? ROCKET.s1.off : ROCKET.s2.off;
  const bx = s.x - dX(s.a) * off - cx;
  const bz = s.z - dZ(s.a) * off - cz;
  const alt = Math.hypot(bx, bz) - R;
  const el = elements(px, pz, vx, vz, mu);
  return {
    id: moon ? 'moon' : 'earth',
    M, dm, mu, R, px, pz, vx, vz, r, th, ux, uz, ex, ez, alt,
    vs: vx * ux + vz * uz,
    vh: vx * ex + vz * ez,
    speed: Math.hypot(vx, vz),
    g: mu / (r * r),
    el,
  };
}

export function massOf(s) {
  return ROCKET.capsule + ROCKET.s2.dry + s.fuel2 + (s.hasS1 ? ROCKET.s1.dry + s.fuel1 : 0);
}

export function engineOf(s) {
  if (s.hasS1) return { thrust: ROCKET.s1.thrust, ve: ROCKET.s1.ve, fuel: s.fuel1, st: 1 };
  return { thrust: ROCKET.s2.thrust, ve: ROCKET.s2.ve, fuel: s.fuel2, st: 2 };
}

// dv (przybliżone, równanie Ciołkowskiego) z pozostałego paliwa
export function dvLeft(s) {
  const m0 = massOf(s);
  let dv = 0;
  let m = m0;
  if (s.hasS1) {
    const m1 = m0 - s.fuel1;
    dv += ROCKET.s1.ve * Math.log(m / m1);
    m = m1 - ROCKET.s1.dry;
  }
  const m2 = m - s.fuel2;
  dv += ROCKET.s2.ve * Math.log(m / m2);
  return dv;
}

export function newState() {
  return {
    t: 0,
    x: C.R_E + ROCKET.s1.off,
    z: 0,
    vx: 0,
    vz: 0,
    a: 0,
    aim: 0,
    mode: 'hold', // hold | up | pro | retro | aim
    steer: 0,
    throttle: 0,
    fuel1: ROCKET.s1.fuel,
    fuel2: ROCKET.s2.fuel,
    hasS1: true,
    landed: 'earth',
    landN: 0,
    crashed: false,
    thrusting: false,
    events: [],
  };
}

const MAXRATE = 1.25;

function updateAttitude(s, dt, c) {
  if (s.landed && s.throttle <= 0.001) return;
  if (s.steer !== 0) {
    s.mode = 'hold';
    s.a += s.steer * MAXRATE * dt;
  } else if (s.mode !== 'hold') {
    let target = s.a;
    if (s.mode === 'up') target = c.th;
    else if (s.mode === 'pro') target = c.speed > 0.05 ? angOf(c.vx, c.vz) : c.th;
    else if (s.mode === 'retro') target = c.speed > 0.05 ? angOf(-c.vx, -c.vz) : c.th;
    else if (s.mode === 'aim') target = s.aim;
    const d = wrap(target - s.a);
    s.a += clamp(d * 5, -MAXRATE * 1.4, MAXRATE * 1.4) * dt;
  }
  s.a = wrap(s.a);
}

// Przewidywanie toru: całkujemy lot bez ciągu. Zwraca punkty (x,z,t) w buf oraz statystyki.
export function predictPath(x, z, vx, vz, t0, horizon, buf, maxPts) {
  const M = [0, 0, 0, 0];
  const a = [0, 0];
  let t = t0;
  const tEnd = t0 + horizon;
  moonAt(t, M);
  accel(x, z, M[0], M[1], a);
  let n = 0;
  if (buf) {
    buf[0] = x; buf[1] = z; buf[2] = t;
    n = 1;
  }
  const sampleDt = horizon / (maxPts - 1);
  let next = t0 + sampleDt;
  let dmin = 1e9;
  let tmin = t0;
  let impact = 0;
  let guard = 0;
  while (t < tEnd && guard++ < 20000) {
    const rE = Math.hypot(x, z);
    const rM = Math.hypot(x - M[0], z - M[1]);
    const vE = Math.hypot(vx, vz);
    const vM = Math.hypot(vx - M[2], vz - M[3]);
    const ts = Math.min(rE / Math.max(vE, 1), rM / Math.max(vM, 1));
    const dt = clamp(0.02 * ts, 0.05, 2.0);
    vx += a[0] * dt * 0.5;
    vz += a[1] * dt * 0.5;
    x += vx * dt;
    z += vz * dt;
    t += dt;
    moonAt(t, M);
    accel(x, z, M[0], M[1], a);
    vx += a[0] * dt * 0.5;
    vz += a[1] * dt * 0.5;
    const rE2 = Math.hypot(x, z);
    const rM2 = Math.hypot(x - M[0], z - M[1]);
    if (rM2 < dmin) { dmin = rM2; tmin = t; }
    if (buf && t >= next && n < maxPts) {
      buf[n * 3] = x; buf[n * 3 + 1] = z; buf[n * 3 + 2] = t;
      n++;
      next += sampleDt;
    }
    if (rE2 < C.R_E) { impact = 1; break; }
    if (rM2 < C.R_M) { impact = 2; break; }
  }
  if (buf && n < maxPts) {
    buf[n * 3] = x; buf[n * 3 + 1] = z; buf[n * 3 + 2] = t;
    n++;
  }
  return { n, dmin, tmin, impact };
}

// ---------------------------------------------------------------------------------------------
// Autopilot: start na orbitę, wylot na Księżyc, hamowanie przy Księżycu, lądowanie.
export const AP_TARGET_ALT = 110;
export const ASCENT_P = { top: 1.7, a0: 3, scale: 40, exp: 0.6, fbAlt: 25, fbRange: 30, fbGain: 0.5 };

export class Autopilot {
  constructor() {
    this.kind = null;
    this.phase = '';
    this.timer = 0;
    this.label = '';
  }
  stop() {
    this.kind = null;
    this.phase = '';
  }
  start(kind) {
    this.kind = kind;
    this.phase = kind === 'ascent' ? 'burn' : kind === 'transfer' ? 'wait' : kind === 'capture' ? 'wait' : 'deorbit';
    this.timer = 0;
  }
  get active() {
    return this.kind !== null;
  }

  update(s, dt, c) {
    if (!this.kind) return;
    s.steer = 0;
    this.timer += dt;
    const eng = engineOf(s);
    const mass = massOf(s);
    const aMax = (eng.fuel > 0 ? eng.thrust : ROCKET.s2.thrust) / mass;
    if (this.kind === 'ascent') this.ascent(s, c, aMax);
    else if (this.kind === 'transfer') this.transfer(s, c, aMax);
    else if (this.kind === 'capture') this.capture(s, c, aMax);
    else if (this.kind === 'land') this.land(s, c, aMax);
  }

  ascent(s, c, aMax) {
    const el = c.el;
    if (c.id !== 'earth') { this.stop(); return; }
    this.coasting = false;
    if (this.phase === 'burn') {
      const vTarget = Math.sqrt(C.GM_E / (C.R_E + AP_TARGET_ALT));
      s.throttle = clamp((vTarget - c.speed) / (aMax * 1.2), 0.03, 1);
      s.mode = 'aim';
      const apAlt = el.bound ? el.ra - C.R_E : 1e5;
      // pionowo na początku, potem przechył ku poziomowi; ujemne sprzężenie od apoapsydy
      const P = this.P || ASCENT_P;
      let gamma = P.top * Math.pow(clamp((c.alt - P.a0) / P.scale, 0, 1), P.exp);
      if (c.alt > P.fbAlt) gamma += clamp((apAlt - AP_TARGET_ALT) / P.fbRange, -0.3, 1.0) * P.fbGain;
      gamma = clamp(gamma, 0, 1.75);
      s.aim = c.th + gamma;
      if (el.bound && el.rp - C.R_E >= AP_TARGET_ALT - 12 && c.alt > 40) {
        s.throttle = 0;
        this.phase = 'coast';
      }
    } else if (this.phase === 'coast') {
      s.throttle = 0;
      s.mode = 'pro';
      this.coasting = c.alt > 60;
      if (!el.bound || c.alt < 40) { this.stop(); return; }
      const rAp = el.ra;
      if (rAp - el.rp < 14) { this.finishAscent(s); return; }
      const vAp = Math.sqrt(C.GM_E * (2 / rAp - 1 / el.a));
      const vCirc = Math.sqrt(C.GM_E / rAp);
      const tb = Math.max(vCirc - vAp, 0) / aMax;
      if (el.tAp < tb * 0.5 + 0.3) this.phase = 'circ';
    } else if (this.phase === 'circ') {
      s.mode = 'pro';
      const vCirc = Math.sqrt(C.GM_E / c.r);
      const dvRem = Math.max(vCirc - c.speed, 0);
      s.throttle = clamp(dvRem / (aMax * 0.4), 0.03, 1);
      if (dvRem < 0.04 || el.rp - C.R_E >= el.ra - C.R_E - 6) this.finishAscent(s);
    }
  }

  finishAscent(s) {
    s.throttle = 0;
    this.stop();
    s.events.push({ type: 'ap-done', kind: 'ascent' });
  }

  transfer(s, c, aMax) {
    const el = c.el;
    if (c.id !== 'earth' || !el.bound) { this.stop(); return; }
    const rb = c.r;
    const at = (rb + C.D) / 2;
    const vt = Math.sqrt(C.GM_E * (2 / rb - 1 / at));
    const dv = vt - c.speed;
    this.dvNeed = dv;
    if (this.phase === 'wait') {
      s.throttle = 0;
      s.mode = 'pro';
      if (this.timer - (this.lastScan || -9) >= 0.5) {
        this.lastScan = this.timer;
        const sp = Math.max(c.speed, 1e-3);
        const k = (sp + dv) / sp;
        const pr = predictPath(s.x, s.z, s.vx + c.vx * (k - 1), s.vz + c.vz * (k - 1), s.t, 1500, null, 200);
        this.lastD = pr.dmin;
        if (pr.impact !== 1 && pr.dmin < C.R_M + 220 && pr.dmin > C.R_M + 25) {
          this.phase = 'burn';
        }
      }
    } else if (this.phase === 'burn') {
      s.mode = 'pro';
      const raNow = el.ra;
      const remaining = Math.max(C.D - raNow, 0);
      const dvRem = Math.max(dv, 0);
      s.throttle = clamp(dvRem / (aMax * 0.5), 0.05, 1);
      if (raNow >= C.D || dv < 0.02) {
        s.throttle = 0;
        this.stop();
        s.events.push({ type: 'ap-done', kind: 'transfer' });
      }
      void remaining;
    }
  }

  capture(s, c, aMax) {
    const el = c.el;
    if (c.id !== 'moon') { s.throttle = 0; s.mode = 'retro'; return; }
    if (el.bound && el.e < 0.45 && el.rp - C.R_M > 15) { s.throttle = 0; this.stop(); s.events.push({ type: 'ap-done', kind: 'capture' }); return; }
    s.mode = 'retro';
    if (this.phase === 'wait') {
      s.throttle = 0;
      const rpAlt = el.rp - C.R_M;
      if (!el.bound && rpAlt < 15) {
        // zły kurs: zbyt blisko powierzchni, odchylamy tor ciągiem od Księżyca
        s.mode = 'up';
      }
      const near = c.r <= Math.max(el.rp, C.R_M + 30) * 1.1 + 5 || c.vs > -0.2;
      if (near) this.phase = 'burn';
    } else if (this.phase === 'burn') {
      const epsT = -C.GM_M / (2 * Math.max(c.r, C.R_M + 40));
      const dEps = c.el.eps - epsT; // dodatnie = jeszcze za szybko
      const aligned = Math.abs(wrap(s.a - angOf(-c.vx, -c.vz))) < 0.35;
      s.throttle = aligned ? clamp(dEps / (aMax * c.speed * 0.4), 0.05, 1) : 0;
      if (dEps <= 0) {
        s.throttle = 0;
        this.stop();
        s.events.push({ type: 'ap-done', kind: 'capture' });
      }
    }
  }

  land(s, c, aMax) {
    if (s.landed) { s.throttle = 0; this.stop(); return; }
    const g = c.g;
    if (this.phase === 'deorbit') {
      s.mode = 'retro';
      const vh = Math.abs(c.vh);
      if (c.alt < 30 || vh < 0.6) {
        this.phase = 'descent';
        return;
      }
      const aligned = Math.abs(wrap(s.a - angOf(-c.vx, -c.vz))) < 0.3;
      s.throttle = aligned ? clamp((vh - 0.4) / (aMax * 0.6), 0.04, 1) : 0;
    } else {
      // zejście: pion + regulacja prędkości opadania w funkcji wysokości
      const aDec = Math.max((aMax - g) * 0.45, 0.3);
      const alt = Math.max(c.alt, 0);
      const vt = -(0.6 + Math.sqrt(2 * aDec * Math.max(alt - 1.5, 0)));
      const accDes = g + 2.2 * (vt - c.vs);
      const tilt = clamp(-c.vh * 0.12, -0.35, 0.35);
      s.mode = 'aim';
      s.aim = c.th + tilt;
      const aligned = Math.abs(wrap(s.a - s.aim)) < 0.4;
      s.throttle = aligned ? clamp(accDes / aMax, 0, 1) : 0;
    }
  }
}

// ---------------------------------------------------------------------------------------------
export class Game {
  constructor() {
    this.ap = new Autopilot();
    this.reset();
  }
  reset() {
    this.s = newState();
    this.ap.stop();
    this.debris = null;
    this.c = context(this.s);
    this.moonLive = this.c.M;
  }
  snapshot() {
    const o = JSON.parse(JSON.stringify({ ...this.s, events: [] }));
    return o;
  }
  restore(snap) {
    this.s = { ...JSON.parse(JSON.stringify(snap)), events: [], crashed: false, throttle: 0, steer: 0 };
    this.ap.stop();
    this.debris = null;
    this.c = context(this.s);
  }

  // Posuwa symulację o simDt sekund czasu gry.
  advance(simDt) {
    const n = Math.max(1, Math.ceil(simDt / 0.05));
    const dt = simDt / n;
    for (let i = 0; i < n; i++) {
      if (this.s.crashed) break;
      this.step(dt);
    }
    this.c = context(this.s);
  }

  step(dt) {
    const s = this.s;
    const c = context(s);
    this.c = c;
    this.ap.update(s, dt, c);
    updateAttitude(s, dt, c);

    const M = c.M;
    const m1 = massOf(s);
    const eng = engineOf(s);
    let thr = clamp(s.throttle, 0, 1);

    // stoi na ziemi: ciąg musi pokonać grawitację
    if (s.landed) {
      const body = s.landed === 'moon' ? { mu: C.GM_M } : { mu: C.GM_E };
      const rr = s.landed === 'moon' ? C.R_M : C.R_E;
      const gs = body.mu / (rr * rr);
      const acc = (eng.fuel > 0 ? (eng.thrust * thr) / m1 : 0);
      if (acc > gs * 1.02) {
        s.landed = null;
        s.events.push({ type: 'liftoff' });
      } else {
        // podążamy za ciałem
        const off = s.hasS1 ? ROCKET.s1.off : ROCKET.s2.off;
        const cx = s.landed === 'moon' ? M[0] : 0;
        const cz = s.landed === 'moon' ? M[1] : 0;
        s.vx = s.landed === 'moon' ? M[2] : 0;
        s.vz = s.landed === 'moon' ? M[3] : 0;
        s.x = cx + dX(s.landN) * (rr + off);
        s.z = cz + dZ(s.landN) * (rr + off);
        s.a = s.landN;
        s.t += dt;
        s.thrusting = false;
        this.stepDebris(dt);
        return;
      }
    }

    // ciąg
    let F = 0;
    if (thr > 0 && eng.fuel > 0) {
      F = eng.thrust * thr;
      const dm = (F / eng.ve) * dt;
      if (dm > eng.fuel) F *= eng.fuel / dm;
    }
    s.thrusting = F > 0;
    const hx = dX(s.a);
    const hz = dZ(s.a);

    const a = [0, 0];
    accel(s.x, s.z, M[0], M[1], a);
    s.vx += (a[0] + (F / m1) * hx) * dt * 0.5;
    s.vz += (a[1] + (F / m1) * hz) * dt * 0.5;
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    s.t += dt;

    // zużycie paliwa
    if (F > 0) {
      const dm = (F / eng.ve) * dt;
      if (eng.st === 1) s.fuel1 = Math.max(0, s.fuel1 - dm);
      else s.fuel2 = Math.max(0, s.fuel2 - dm);
    }
    const m2 = massOf(s);
    const M2 = [0, 0, 0, 0];
    moonAt(s.t, M2);
    accel(s.x, s.z, M2[0], M2[1], a);
    s.vx += (a[0] + (F / m2) * hx) * dt * 0.5;
    s.vz += (a[1] + (F / m2) * hz) * dt * 0.5;

    // automatyczne odrzucenie pustego członu
    if (s.hasS1 && s.fuel1 <= 1e-6) this.separate();

    this.checkContact(M2);
    this.stepDebris(dt);
  }

  separate() {
    const s = this.s;
    if (!s.hasS1) return;
    const off = ROCKET.s1.off;
    const hx = dX(s.a);
    const hz = dZ(s.a);
    this.debris = {
      x: s.x - hx * off * 0.5,
      z: s.z - hz * off * 0.5,
      vx: s.vx - hx * 1.6,
      vz: s.vz - hz * 1.6,
      a: s.a,
      w: (Math.random() - 0.5) * 0.8,
      t: 0,
      dead: false,
    };
    s.hasS1 = false;
    s.events.push({ type: 'stage' });
  }

  stepDebris(dt) {
    const d = this.debris;
    if (!d) return;
    const M = [0, 0, 0, 0];
    moonAt(this.s.t, M);
    const a = [0, 0];
    accel(d.x, d.z, M[0], M[1], a);
    d.vx += a[0] * dt;
    d.vz += a[1] * dt;
    d.x += d.vx * dt;
    d.z += d.vz * dt;
    d.a += d.w * dt;
    d.t += dt;
    if (Math.hypot(d.x, d.z) < C.R_E + 2 || Math.hypot(d.x - M[0], d.z - M[1]) < C.R_M + 2 || d.t > 600) {
      this.debris = null;
    }
  }

  checkContact(M) {
    const s = this.s;
    const off = s.hasS1 ? ROCKET.s1.off : ROCKET.s2.off;
    const bx = s.x - dX(s.a) * off;
    const bz = s.z - dZ(s.a) * off;
    const bodies = [
      { id: 'earth', cx: 0, cz: 0, cvx: 0, cvz: 0, R: C.R_E },
      { id: 'moon', cx: M[0], cz: M[1], cvx: M[2], cvz: M[3], R: C.R_M },
    ];
    for (const b of bodies) {
      const rx = bx - b.cx;
      const rz = bz - b.cz;
      const d = Math.hypot(rx, rz);
      if (d >= b.R) continue;
      const nAng = angOf(rx, rz);
      const rel = Math.hypot(s.vx - b.cvx, s.vz - b.cvz);
      const tilt = Math.abs(wrap(s.a - nAng));
      if (rel <= 4.5 && tilt <= 0.7) {
        s.landed = b.id;
        s.landN = nAng;
        s.a = nAng;
        s.vx = b.cvx;
        s.vz = b.cvz;
        s.x = b.cx + dX(nAng) * (b.R + off);
        s.z = b.cz + dZ(nAng) * (b.R + off);
        s.throttle = 0;
        this.ap.stop();
        s.events.push({ type: 'landed', body: b.id, speed: rel });
      } else {
        s.crashed = true;
        s.thrusting = false;
        s.events.push({ type: 'crash', body: b.id, speed: rel, tilt });
      }
      return;
    }
  }
}
