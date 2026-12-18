# Apogeum

Prosty, trójwymiarowy symulator lotu kosmicznego na Androida: start z Ziemi, orbita, lot na Księżyc, lądowanie.
Lot odbywa się w jednej płaszczyźnie, więc steruje się tylko lewo/prawo i mocą silnika. Są autopiloty i asystent lądowania.

## Jak dostać aplikację
Każde wysłanie zmian do gałęzi `main` uruchamia budowanie na GitHubie (zakładka **Actions**).
Gotowy plik `Apogeum.apk` pojawia się w zakładce **Releases**. Pobierz go na telefon i zainstaluj.

## Struktura
- `src/sim.js`: fizyka i autopilot (bez grafiki, testowalne w Node: `npm run test:sim`)
- `src/world.js`: scena 3D (Three.js)
- `src/ui.js`, `src/missions.js`, `src/main.js`: interfejs, misje, pętla gry
- `scripts/patch_android.py`: ustawienia Androida (pion, pełny ekran, ikona)
