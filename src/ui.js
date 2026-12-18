// Apogeum: interfejs (pionowy układ pod telefon): przyrządy, misje, sterowanie dotykiem.
import { C, ROCKET, dvLeft, clamp } from './sim.js';
import { MISSIONS } from './missions.js';

const ICON = {
  left: '<svg viewBox="0 0 24 24" width="44" height="44"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  right: '<svg viewBox="0 0 24 24" width="44" height="44"><path d="m9 4 8 8-8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  up: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 20V5M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  pro: '<svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><path d="M12 5.5V2M5.5 12H2M18.5 12H22" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  retro: '<svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m9 9 6 6M15 9l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 5.5V2M5.5 12H2M18.5 12H22" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};

const WARPS = [1, 5, 20, 100];

export function createUI(game, canvas, hooks) {
  const hud = document.getElementById('hud');
  hud.innerHTML = `
    <div id="top">
      <div id="instr" class="panel">
        <span>WYS.</span><b id="i-alt">0</b>
        <span>PRĘD.</span><b id="i-spd">0</b>
        <span>PION</span><b id="i-vs">0</b>
      </div>
      <div id="orb" class="panel">
        <div class="bd" id="i-body">ZIEMIA</div>
        <div class="ap">Ap <b id="i-ap">0</b></div>
        <div class="pe">Pe <b id="i-pe">0</b></div>
      </div>
      <div id="topbtns"><button id="b-map">MAPA</button><button id="b-menu">MENU</button></div>
    </div>
    <div id="mission" class="panel">
      <div class="mt"><span id="m-title"></span><i id="m-step"></i></div>
      <div id="m-text"></div>
      <button id="m-ap"></button>
    </div>
    <div id="warp">${WARPS.map((w, i) => `<button data-w="${i}">x${w}</button>`).join('')}</div>
    <div id="left">
      <div id="assist">
        <button data-mode="up">${ICON.up}PION</button>
        <button data-mode="pro">${ICON.pro}LOT</button>
        <button data-mode="retro">${ICON.retro}WSTECZ</button>
      </div>
      <div id="steer"><button id="s-l">${ICON.left}</button><button id="s-r">${ICON.right}</button></div>
    </div>
    <div id="right">
      <div id="fuel" class="panel">
        <div class="g" id="f1"><div class="bar"><i></i></div><span>I</span></div>
        <div class="g" id="f2"><div class="bar"><i></i></div><span>II</span></div>
      </div>
      <div id="thrcol">
        <div class="dv panel" id="dv" style="font-size:11px;padding:3px 7px">Δv 0</div>
        <div id="thr"><div class="fill"></div><div class="cap">MOC</div><div class="val">0%</div></div>
        <div id="thrbtn"><button id="t-0">0</button><button id="t-max">MAX</button></div>
      </div>
    </div>
    <div id="toast"></div>
    <div id="overlay"></div>
  `;

  const $ = (id) => document.getElementById(id);
  const el = {
    alt: $('i-alt'), spd: $('i-spd'), vs: $('i-vs'), ap: $('i-ap'), pe: $('i-pe'), body: $('i-body'),
    mTitle: $('m-title'), mStep: $('m-step'), mText: $('m-text'), mAp: $('m-ap'), mission: $('mission'),
    thr: $('thr'), fill: document.querySelector('#thr .fill'), val: document.querySelector('#thr .val'),
    f1: $('f1'), f2: $('f2'), dv: $('dv'), overlay: $('overlay'), toast: $('toast'),
  };

  const view = { az: 0, el: 0.1, dist: 48, map: false, mapDist: 36000, boom: false };
  const ui = { view, missionIdx: 0, warpIdx: 0, paused: true, sliderV: 0, checkpoint: null, started: false };

  // --- sterowanie obrotem
  const steerState = { l: false, r: false };
  const applySteer = () => {
    const v = (steerState.r ? 1 : 0) - (steerState.l ? 1 : 0);
    game.s.steer = v;
    if (v !== 0 && game.ap.active) game.ap.stop();
    if (v !== 0) setModeButtons();
  };
  function hold(btn, key) {
    const down = (e) => { e.preventDefault(); btn.setPointerCapture(e.pointerId); steerState[key] = true; btn.classList.add('on'); applySteer(); };
    const up = () => { steerState[key] = false; btn.classList.remove('on'); applySteer(); };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
  }
  hold($('s-l'), 'l');
  hold($('s-r'), 'r');

  // --- tryby asystenta
  const modeBtns = [...document.querySelectorAll('#assist button')];
  function setModeButtons() {
    for (const b of modeBtns) b.classList.toggle('on', game.s.mode === b.dataset.mode);
  }
  modeBtns.forEach((b) => b.addEventListener('click', () => {
    if (game.ap.active) game.ap.stop();
    const m = b.dataset.mode;
    game.s.mode = game.s.mode === m ? 'hold' : m;
    setModeButtons();
  }));

  // --- suwak mocy (kwadratowa charakterystyka: precyzyjnie przy małej mocy)
  function setSlider(v) {
    ui.sliderV = clamp(v, 0, 1);
    game.s.throttle = ui.sliderV * ui.sliderV;
    if (game.ap.active) game.ap.stop();
  }
  let thrPtr = null;
  const thrFromEvent = (e) => {
    const r = el.thr.getBoundingClientRect();
    setSlider(1 - (e.clientY - r.top) / r.height);
  };
  el.thr.addEventListener('pointerdown', (e) => { e.preventDefault(); thrPtr = e.pointerId; el.thr.setPointerCapture(e.pointerId); thrFromEvent(e); });
  el.thr.addEventListener('pointermove', (e) => { if (thrPtr === e.pointerId) thrFromEvent(e); });
  const thrUp = (e) => { if (thrPtr === e.pointerId) thrPtr = null; };
  el.thr.addEventListener('pointerup', thrUp);
  el.thr.addEventListener('pointercancel', thrUp);
  $('t-0').addEventListener('click', () => setSlider(0));
  $('t-max').addEventListener('click', () => setSlider(1));

  // --- czas
  document.querySelectorAll('#warp button').forEach((b) => b.addEventListener('click', () => { ui.warpIdx = +b.dataset.w; }));

  // --- mapa i menu
  $('b-map').addEventListener('click', () => {
    view.map = !view.map;
    $('b-map').classList.toggle('on', view.map);
    if (view.map) {
      const asp = canvas.clientWidth / canvas.clientHeight;
      const t = Math.tan((48 * Math.PI) / 360);
      view.mapDist = Math.max(19000, (C.D * 1.18) / (t * Math.min(asp, 1)));
    }
  });
  $('b-menu').addEventListener('click', () => openMenu());

  // --- kamera: przeciąganie i szczypanie
  const ptrs = new Map();
  let pinchD = 0;
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinchD = Math.hypot(a.x - b.x, a.y - b.y); } });
  canvas.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) {
      if (!view.map) { view.az -= dx * 0.006; view.el = clamp(view.el + dy * 0.006, -1.1, 1.35); }
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchD > 0) zoom(pinchD / d);
      pinchD = d;
    }
  });
  const pup = (e) => { ptrs.delete(e.pointerId); pinchD = 0; };
  canvas.addEventListener('pointerup', pup);
  canvas.addEventListener('pointercancel', pup);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  canvas.addEventListener('dblclick', () => { view.az = 0; view.el = 0.1; view.dist = 48; });
  function zoom(f) {
    if (view.map) view.mapDist = clamp(view.mapDist * f, 4000, 60000);
    else view.dist = clamp(view.dist * f, 9, 40000);
  }

  // --- komunikaty
  let toastTimer = 0;
  function toast(msg, ms = 2600) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), ms);
  }

  function overlay(html, wire) {
    el.overlay.innerHTML = `<div class="card">${html}</div>`;
    el.overlay.classList.add('show');
    if (wire) wire(el.overlay);
  }
  function closeOverlay() {
    el.overlay.classList.remove('show');
    el.overlay.innerHTML = '';
    ui.paused = false;
  }

  function openIntro() {
    ui.paused = true;
    overlay(`
      <h1>APOGEUM</h1>
      <div class="sub">symulator lotu kosmicznego</div>
      <p>Wystartuj z Ziemi, wejdź na orbitę, poleć na Księżyc i wyląduj. Wszystko w jednej płaszczyźnie, więc sterujesz tylko <em>lewo/prawo</em> i <em>mocą silnika</em>.</p>
      <p>Na górze zawsze widzisz aktualny cel. Gdy nie wiesz, co zrobić, użyj <em>autopilota</em> w karcie misji.</p>
      <div class="btns"><button class="main" id="o-go">START</button></div>`, (o) => {
      o.querySelector('#o-go').onclick = () => { ui.started = true; closeOverlay(); };
    });
  }

  function openMenu() {
    ui.paused = true;
    overlay(`
      <h2>Pauza</h2>
      <div class="btns">
        <button class="main" id="o-res">WZNÓW</button>
        <button id="o-cp">WRÓĆ DO OSTATNIEGO ZAPISU</button>
        <button id="o-new">ZACZNIJ OD POCZĄTKU</button>
        <button id="o-q">GRAFIKA: ${hooks.getLowQuality() ? 'OSZCZĘDNA' : 'PEŁNA'}</button>
      </div>`, (o) => {
      o.querySelector('#o-res').onclick = closeOverlay;
      o.querySelector('#o-cp').onclick = () => { hooks.restoreCheckpoint(); closeOverlay(); };
      o.querySelector('#o-new').onclick = () => { hooks.restart(); closeOverlay(); };
      o.querySelector('#o-q').onclick = () => { hooks.setLowQuality(!hooks.getLowQuality()); openMenu(); };
    });
  }

  function openCrash(info) {
    ui.paused = true;
    overlay(`
      <h2>Rakieta rozbita</h2>
      <p>Prędkość uderzenia: <em>${info.speed.toFixed(1)}</em>. Bezpieczne lądowanie wymaga prędkości poniżej 4 i rakiety ustawionej pionowo.</p>
      <div class="btns">
        <button class="main" id="o-cp">SPRÓBUJ PONOWNIE (OSTATNI ZAPIS)</button>
        <button id="o-new">ZACZNIJ OD POCZĄTKU</button>
      </div>`, (o) => {
      o.querySelector('#o-cp').onclick = () => { hooks.restoreCheckpoint(); closeOverlay(); };
      o.querySelector('#o-new').onclick = () => { hooks.restart(); closeOverlay(); };
    });
  }

  function openWin() {
    ui.paused = true;
    overlay(`
      <h1 style="font-size:24px">LĄDOWANIE</h1>
      <div class="sub">Księżyc zdobyty</div>
      <p>Misja ukończona. Zostało ci jeszcze paliwo: możesz wystartować z Księżyca i latać dalej albo zacząć od nowa.</p>
      <div class="btns"><button class="main" id="o-go">LATAJ DALEJ</button><button id="o-new">ZACZNIJ OD POCZĄTKU</button></div>`, (o) => {
      o.querySelector('#o-go').onclick = closeOverlay;
      o.querySelector('#o-new').onclick = () => { hooks.restart(); closeOverlay(); };
    });
  }

  // --- przycisk autopilota
  el.mAp.addEventListener('click', () => {
    const m = MISSIONS[ui.missionIdx];
    if (game.ap.active) { game.ap.stop(); game.s.throttle = 0; ui.sliderV = 0; return; }
    if (!m || !m.ap) return;
    if (game.s.crashed) return;
    game.ap.start(m.ap.kind);
    toast('Autopilot włączony. Dotknij sterowania, żeby go przerwać.');
  });
  el.mission.querySelector('.mt').addEventListener('click', () => el.mission.classList.toggle('small'));

  // --- aktualizacja przyrządów
  const num = (v) => (Math.abs(v) >= 10000 ? (v / 1000).toFixed(1) + 'k' : Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1));
  let lastText = '';
  function updateHud(maxWarp, warpReason) {
    const c = game.c, s = game.s;
    el.alt.textContent = num(Math.max(c.alt, 0));
    el.spd.textContent = num(c.speed);
    el.vs.textContent = (c.vs >= 0 ? '+' : '') + num(c.vs);
    const ap = c.el.bound ? c.el.ra - c.R : Infinity;
    const pe = c.el.rp - c.R;
    el.ap.textContent = s.landed ? '—' : isFinite(ap) ? num(ap) : '∞';
    el.pe.textContent = s.landed ? '—' : num(pe);
    el.pe.style.color = pe < 0 && !s.landed ? 'var(--red)' : '';
    el.body.textContent = s.landed ? 'NA POWIERZCHNI · ' + (c.id === 'moon' ? 'KSIĘŻYC' : 'ZIEMIA') : c.id === 'moon' ? 'KSIĘŻYC' : 'ZIEMIA';

    const thr = s.throttle;
    ui.sliderV = ui.sliderV; // wartość suwaka: przy autopilocie podążamy za jego mocą
    const showV = game.ap.active ? Math.sqrt(thr) : ui.sliderV;
    el.fill.style.height = (showV * 100).toFixed(0) + '%';
    el.val.textContent = (thr * 100).toFixed(0) + '%';
    const f1 = s.hasS1 ? s.fuel1 / ROCKET.s1.fuel : 0;
    const f2 = s.fuel2 / ROCKET.s2.fuel;
    el.f1.querySelector('i').style.height = (f1 * 100).toFixed(0) + '%';
    el.f2.querySelector('i').style.height = (f2 * 100).toFixed(0) + '%';
    el.f1.classList.toggle('low', s.hasS1 && f1 < 0.15);
    el.f2.classList.toggle('low', f2 < 0.15);
    el.f1.style.opacity = s.hasS1 ? 1 : 0.25;
    el.dv.textContent = 'Δv ' + dvLeft(s).toFixed(0);

    document.querySelectorAll('#warp button').forEach((b, i) => {
      b.disabled = WARPS[i] > maxWarp;
      b.classList.toggle('on', i === ui.warpIdx);
    });
    setModeButtons();

    // misja
    const m = MISSIONS[ui.missionIdx];
    el.mTitle.textContent = m.title;
    el.mStep.textContent = `${Math.min(ui.missionIdx + 1, MISSIONS.length - 1)}/${MISSIONS.length - 1}`;
    const txt = m.text(game) + (warpReason ? '' : '');
    if (txt !== lastText) { el.mText.innerHTML = txt; lastText = txt; }
    if (m.ap) {
      el.mAp.style.display = '';
      el.mAp.textContent = game.ap.active ? 'AUTOPILOT WŁĄCZONY (dotknij, by wyłączyć)' : m.ap.label;
      el.mAp.classList.toggle('on', game.ap.active);
    } else el.mAp.style.display = 'none';
  }

  return { view, ui, updateHud, toast, openIntro, openMenu, openCrash, openWin, closeOverlay, setSlider, setModeButtons, WARPS, el };
}
