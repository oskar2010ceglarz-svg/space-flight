// Test fizyki i autopilota bez grafiki: start -> orbita -> Księżyc -> lądowanie.
import { Game, C, ROCKET, dvLeft, context, predictPath } from '../src/sim.js';

const g = new Game();
const s = g.s;
const log = (...a) => console.log(`t=${s.t.toFixed(0).padStart(5)}`, ...a);
const info = () => { const c = g.c; return `alt=${c.alt.toFixed(1)} v=${c.speed.toFixed(1)} Ap=${(c.el.ra - c.R).toFixed(0)} Pe=${(c.el.rp - c.R).toFixed(0)} dv=${dvLeft(s).toFixed(0)} ${c.id}`; };

function run(kind, maxT, stepDt = 0.02, report = 10) {
  g.ap.start(kind);
  let t0 = s.t, lastRep = -1e9, last = null;
  while (g.ap.active && s.t - t0 < maxT && !s.crashed) {
    g.advance(stepDt);
    // przyspieszenie gdy rakieta leci bez ciągu daleko od ciał
    if (s.t - lastRep >= report) { lastRep = s.t; log(kind, g.ap.phase, info()); }
    for (const e of s.events.splice(0)) log('EVENT', JSON.stringify(e));
  }
  for (const e of s.events.splice(0)) log('EVENT', JSON.stringify(e));
  log(`${kind} zakończony`, info(), s.crashed ? 'ROZBITA' : '');
}

// 1) start
console.log('stos: masa', (ROCKET.capsule + ROCKET.s1.dry + ROCKET.s1.fuel + ROCKET.s2.dry + ROCKET.s2.fuel).toFixed(1), 'dv', dvLeft(s).toFixed(0), 'TWR', (ROCKET.s1.thrust / (ROCKET.capsule + ROCKET.s1.dry + ROCKET.s1.fuel + ROCKET.s2.dry + ROCKET.s2.fuel) / (C.GM_E / C.R_E ** 2)).toFixed(2));
s.throttle = 1;
run('ascent', 600, 0.05, 20);
if (s.crashed) process.exit(1);
// poczekaj chwilę na orbicie
for (let i=0;i<100;i++) g.advance(0.5);
log('orbita', info());

// 2) wylot na Księżyc (autopilot, czeka na okno)
run('transfer', 600, 0.1, 30);
if (s.crashed) process.exit(1);
// lot do Księżyca
let guard = 0;
while (g.c.id !== 'moon' && guard++ < 4000 && !s.crashed) { g.advance(2); }
log('wejście w strefę Księżyca', info());
const pr = predictPath(s.x, s.z, s.vx, s.vz, s.t, 1000, null, 100);
log('zbliżenie do Księżyca (środek)', pr.dmin.toFixed(0), 'impact', pr.impact);

// 3) hamowanie przy Księżycu
run('capture', 400, 0.05, 20);
if (s.crashed) process.exit(1);
for (let i = 0; i < 200; i++) g.advance(0.5);
log('orbita Księżyca', info());

// 4) lądowanie
run('land', 600, 0.02, 15);
log('KONIEC', info(), 'landed=', s.landed, 'crashed=', s.crashed, 'paliwo', s.fuel2.toFixed(2));
