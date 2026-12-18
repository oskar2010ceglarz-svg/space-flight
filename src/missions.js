// Misje i podpowiedzi (po polsku). Każda misja ma warunek ukończenia i dynamiczną podpowiedź.
import { C, TAU, dvLeft } from './sim.js';

// Czas (w sekundach) do idealnego momentu odpalenia silnika w kierunku Księżyca.
export function transferWindow(game) {
  const c = game.c;
  if (c.id !== 'earth' || !c.el.bound) return null;
  const r = c.r;
  const at = (r + C.D) / 2;
  const Th = Math.PI * Math.sqrt((at * at * at) / C.GM_E);
  const n = Math.sqrt(C.GM_E / (r * r * r));
  const phiNow = C.PHI0 + C.W * game.s.t;
  let need = phiNow + C.W * Th - Math.PI - c.th;
  need = ((need % TAU) + TAU) % TAU;
  return need / (n - C.W);
}

const fmt = (t) => {
  t = Math.max(0, Math.round(t));
  return t >= 60 ? `${Math.floor(t / 60)} min ${t % 60} s` : `${t} s`;
};

export const MISSIONS = [
  {
    id: 'start',
    title: 'Start',
    done: (g) => !g.s.landed && g.c.id === 'earth' && g.c.alt > 25,
    text: () => 'Przesuń suwak mocy po prawej <em>do góry</em>. Rakieta oderwie się od wyrzutni. Strzałki ◄ ► przechylają ją.',
    ap: { kind: 'ascent', label: 'AUTOPILOT: start na orbitę' },
  },
  {
    id: 'orbit',
    title: 'Orbita',
    done: (g) => g.c.id === 'earth' && g.c.el.bound && g.c.el.rp - C.R_E >= 80 && !g.s.landed,
    text: (g) => {
      const el = g.c.el;
      if (g.ap.kind === 'ascent') {
        return g.ap.phase === 'burn' ? 'Autopilot wznosi się i przechyla rakietę ku horyzontowi.' : 'Autopilot płynie w kierunku najwyższego punktu orbity (Ap), tam zamknie orbitę.';
      }
      if (g.c.alt < 40) return 'Wznieś się. Na wysokości ok. 30 przechyl rakietę w prawo (►), a potem włącz <em>LOT</em>. Rakieta sama będzie podążać za kierunkiem lotu.';
      if (!el.bound || el.rp < C.R_E) return 'Trzymaj ciąg i dbaj, żeby rakieta leciała coraz bardziej poziomo. Cel: <em>Pe ponad 80</em> (dolny punkt orbity nad planetą).';
      return 'Prawie! Pe musi przekroczyć 80. Dodaj ciągu w kierunku lotu.';
    },
    ap: { kind: 'ascent', label: 'AUTOPILOT: start na orbitę' },
  },
  {
    id: 'moon',
    title: 'Lot do Księżyca',
    done: (g) => g.c.id === 'moon',
    text: (g) => {
      if (g.ap.kind === 'transfer') return 'Autopilot czeka na okno startowe i odpali silnik w odpowiednim momencie.';
      const w = transferWindow(g);
      const apAlt = g.c.el.bound ? g.c.el.ra : 0;
      if (apAlt > C.D * 0.9 && g.c.el.bound) return 'Jesteś na torze do Księżyca. Przyspiesz czas (x20, x100) i czekaj. Zielona linia pokazuje tor.';
      return `Okno startu do Księżyca za <em>${w == null ? '—' : fmt(w)}</em>. Wtedy włącz <em>LOT</em> i dodaj ciąg, aż Ap dosięgnie orbity Księżyca (okrąg na MAPIE).`;
    },
    ap: { kind: 'transfer', label: 'AUTOPILOT: lot do Księżyca' },
  },
  {
    id: 'capture',
    title: 'Orbita Księżyca',
    done: (g) => g.c.id === 'moon' && g.c.el.bound && g.c.el.rp - C.R_M >= 20 && g.c.el.e < 0.6,
    text: (g) => {
      if (g.ap.kind === 'capture') return 'Autopilot hamuje w najbliższym punkcie, żeby Księżyc cię złapał.';
      return 'Zbliżasz się. W najniższym punkcie (Pe) odwróć rakietę <em>WSTECZ</em> i hamuj, aż orbita się zamknie.';
    },
    ap: { kind: 'capture', label: 'AUTOPILOT: hamowanie przy Księżycu' },
  },
  {
    id: 'land',
    title: 'Lądowanie',
    done: (g) => g.s.landed === 'moon',
    text: (g) => {
      if (g.ap.kind === 'land') return 'Asystent wytraca prędkość poziomą, a potem opuszcza rakietę na silniku.';
      return 'Obniż orbitę krótkim ciągiem <em>WSTECZ</em>, a przy powierzchni zwolnij do <em>poniżej 4</em>. Albo włącz asystenta lądowania.';
    },
    ap: { kind: 'land', label: 'ASYSTENT LĄDOWANIA' },
  },
  {
    id: 'end',
    title: 'Misja zakończona',
    done: () => false,
    text: (g) => `Wylądowałeś na Księżycu. Zostało ${dvLeft(g.s).toFixed(0)} paliwa na dalszą zabawę. Wzbij się i poleć, gdzie chcesz.`,
    ap: null,
  },
];
