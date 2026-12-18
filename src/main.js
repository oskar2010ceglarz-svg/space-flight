import './style.css';
import { Game, C, predictPath, moonAt, clamp } from './sim.js';
import { createWorld } from './world.js';
import { createUI } from './ui.js';
import { MISSIONS } from './missions.js';

const canvas = document.getElementById('gl');
let lowQ = false;
try { lowQ = localStorage.getItem('apogeum.low') === '1'; } catch (e) { /* brak pamięci */ }

const game = new Game();
const world = createWorld(canvas, { lowQuality: lowQ });
let checkpoint = game.snapshot();
let checkpointMission = 0;

const hooks = {
  getLowQuality: () => lowQ,
  setLowQuality: (v) => {
    lowQ = v;
    world.setQuality(v);
    try { localStorage.setItem('apogeum.low', v ? '1' : '0'); } catch (e) { /* brak pamięci */ }
  },
  restart: () => {
    game.reset();
    resetUiState(0);
    checkpoint = game.snapshot();
    checkpointMission = 0;
  },
  restoreCheckpoint: () => {
    game.restore(checkpoint);
    resetUiState(checkpointMission);
  },
};
const ui = createUI(game, canvas, hooks);

function resetUiState(missionIdx) {
  ui.ui.missionIdx = missionIdx;
  ui.ui.sliderV = 0;
  ui.ui.warpIdx = 0;
  ui.view.boom = false;
  game.s.throttle = 0;
  game.s.steer = 0;
  game.c = game.c; // odświeżone przy kolejnym advance
  game.advance(0.0001);
  ui.setModeButtons();
}

// --- limit przyspieszenia czasu
function warpLimit() {
  const c = game.c, s = game.s;
  if (s.landed) return 1;
  if (s.thrusting && !(game.ap.active && game.ap.coasting)) return 1;
  if (c.alt < 70) return 1;
  if (c.id === 'moon') return c.dm < 450 || c.alt < 200 ? 5 : c.dm < 1500 ? 20 : 100;
  if (c.alt < 400) return 20;
  const dmoon = c.dm;
  if (dmoon < 1500) return 20;
  return 100;
}

// --- tor lotu
const pathBuf = new Float32Array(3 * 700);
const plot = new Float32Array(3 * 700);
function updatePath() {
  const s = game.s, c = game.c;
  if (s.landed || s.crashed) { world.hidePath(); hideMarkers(); return; }
  const el = c.el;
  let horizon;
  if (el.bound) horizon = Math.min(el.period * 1.02, el.ra > 2500 ? el.period * 0.56 : 1e9, 5000);
  else horizon = c.id === 'moon' ? 500 : 1500;
  horizon = clamp(horizon, 40, 5000);
  const pr = predictPath(s.x, s.z, s.vx, s.vz, s.t, horizon, pathBuf, 700);
  const n = pr.n;
  const moonDom = c.id === 'moon';
  const mx = c.M[0], mz = c.M[1];
  let rmax = -1, rmin = 1e12, imax = 0, imin = 0;
  const cx = moonDom ? mx : 0, cz = moonDom ? mz : 0;
  for (let i = 0; i < n; i++) {
    let x = pathBuf[i * 3], z = pathBuf[i * 3 + 1];
    if (moonDom) {
      const p = C.PHI0 + C.W * pathBuf[i * 3 + 2];
      x = x - C.D * Math.cos(p) + mx;
      z = z + C.D * Math.sin(p) + mz;
    }
    plot[i * 3] = x; plot[i * 3 + 1] = 0; plot[i * 3 + 2] = z;
    const r = Math.hypot(x - cx, z - cz);
    if (r > rmax) { rmax = r; imax = i; }
    if (r < rmin) { rmin = r; imin = i; }
  }
  world.setPath(plot, n, pr.impact ? 0xe0553b : 0x66d9c8);
  const bound = el.bound && rmax - rmin > 14 && pr.impact === 0;
  world.setMarker(world.markers.ap, plot[imax * 3], plot[imax * 3 + 2], bound);
  world.setMarker(world.markers.pe, plot[imin * 3], plot[imin * 3 + 2], bound);
  if (c.id === 'earth' && pr.dmin < 3000) {
    const M = [0, 0, 0, 0];
    moonAt(pr.tmin, M);
    world.setMarker(world.markers.moon, M[0], M[1], true);
  } else world.setMarker(world.markers.moon, 0, 0, false);
}
function hideMarkers() {
  for (const k of ['ap', 'pe', 'moon']) world.setMarker(world.markers[k], 0, 0, false);
}

// --- zdarzenia gry
function handleEvents() {
  const s = game.s;
  for (const e of s.events.splice(0)) {
    if (e.type === 'stage') ui.toast('Człon I odrzucony');
    else if (e.type === 'landed') ui.toast(e.body === 'moon' ? 'Lądowanie na Księżycu' : 'Lądowanie na Ziemi');
    else if (e.type === 'liftoff') ui.toast('Start!', 1400);
    else if (e.type === 'crash') { ui.view.boom = true; ui.openCrash(e); }
    else if (e.type === 'ap-done') {
      ui.ui.sliderV = 0;
      ui.toast('Autopilot zakończył zadanie');
    }
  }
}

function updateMissions() {
  const st = ui.ui;
  let changed = false;
  while (st.missionIdx < MISSIONS.length - 1 && MISSIONS[st.missionIdx].done(game)) {
    st.missionIdx++;
    changed = true;
  }
  if (changed && !game.s.crashed) {
    checkpoint = game.snapshot();
    checkpointMission = st.missionIdx;
    if (st.missionIdx === MISSIONS.length - 1) { setTimeout(() => ui.openWin(), 1200); }
    else ui.toast('Cel osiągnięty. Zapis: ' + MISSIONS[st.missionIdx].title);
  }
}

// --- pętla
let last = performance.now();
let frame = 0;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  frame++;
  const st = ui.ui;
  const s = game.s;
  const maxWarp = warpLimit();
  if (!st.paused && !s.crashed) {
    let wi = st.warpIdx;
    while (wi > 0 && ui.WARPS[wi] > maxWarp) wi--;
    if (game.ap.active && game.ap.coasting && wi === 0 && maxWarp >= 5) wi = 1;
    st.warpIdx = wi;
    game.advance(dt * ui.WARPS[wi]);
    handleEvents();
    if (frame % 10 === 0) updateMissions();
  }
  if (frame % 5 === 0 && !st.paused) updatePath();
  if (frame % 3 === 0) ui.updateHud(maxWarp);
  world.render(game, ui.view, now / 1000, dt);
}

ui.openIntro();
requestAnimationFrame(tick);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && ui.ui.started && !ui.ui.paused) ui.openMenu();
});

window.__apogeum = { game, world, ui, hooks };
