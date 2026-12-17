// Zmiana pory dnia przez ekran przejścia (zgłoszenie #87). Gdy zegar Hongkongu przechodzi w inną porę (dzień, zmierzch,
// noc, świt; także ?pora=system i pora.ustaw() z konsoli), makieta nie przełącza się na oczach widza: ekran z ekranu
// ładowania (src/ladowanie.js) płynnie ją zasłania z napisem nowej pory, za nim scena nakłada nową porę (szkic, światła,
// neony, para, cienie, przechodnie, interfejs) i rysuje ją, a dopiero potem ekran sam znika. Kamera zostaje, gdzie była;
// fokus wraca tam, gdzie był. Zapłon neonów nocą rusza, gdy ekran znika (src/neony.js), jak po wczytaniu.
// Bezpiecznik jak przy ładowaniu (#86): po BEZPIECZNIK ms widocznej strony ekran znika i tak.
//
// Chrome sterowany przez narzędzia (navigator.webdriver: testy w narzedzia/) zmienia porę od razu, bez ekranu, żeby
// testy po pora.ustaw() nie czekały. ?przejscie=ekran wymusza ekran także tam (test_przejscie.mjs), ?przejscie=od-razu
// wyłącza go też w zwykłej przeglądarce (do porównań).
import { przezEkran } from './motyw.js';
import { pokazEkran, schowajEkran, ustawNapis } from './ladowanie.js';

export const NAPISY = {
  zmierzch: 'Dusk is falling over Mong Kok…',
  noc: 'Night in Mong Kok…',
  swit: 'Morning in Mong Kok…',
  dzien: 'Day in Mong Kok…',
};
const BEZPIECZNIK = 10000;
// ekran zasłania 0,8 s (styles.css); napis widać co najmniej tyle od początku, żeby dało się go przeczytać
const NAJKROCEJ = 1800;
const ZAKRYCIE_MAX = 1500; // gdy klatki stoją, nie czekamy na pełne zakrycie dłużej niż tyle

const wybor = new URLSearchParams(location.search).get('przejscie');
export const zEkranem = wybor === 'ekran' || (wybor !== 'od-razu' && navigator.webdriver !== true);

const ekran = document.getElementById('ladowanie');
const czekaj = (ms) => new Promise((ok) => setTimeout(ok, ms));
// ekran w pełni zakrywa (koniec przejścia opacity w CSS); najdłużej ZAKRYCIE_MAX
const zakryty = () => new Promise((ok) => {
  const t0 = performance.now();
  const k = () => (+getComputedStyle(ekran).opacity >= 0.999 || performance.now() - t0 > ZAKRYCIE_MAX ? ok() : requestAnimationFrame(k));
  requestAnimationFrame(k);
  setTimeout(ok, ZAKRYCIE_MAX); // klatki stoją: rAF nic nie woła
});

// Bezpiecznik liczony tylko przy widocznej karcie (w tle klatki stoją, więc nic by się nie narysowało).
function bezpiecznik(ms) {
  let zostalo = ms, od = 0, czasomierz = 0, ok;
  const obietnica = new Promise((r) => (ok = r));
  const licz = () => {
    if (document.visibilityState === 'visible') {
      od = performance.now();
      clearTimeout(czasomierz);
      czasomierz = setTimeout(() => { koniec(); ok(); }, zostalo);
    } else if (od) {
      clearTimeout(czasomierz);
      zostalo -= performance.now() - od;
      od = 0;
    }
  };
  const koniec = () => { clearTimeout(czasomierz); document.removeEventListener('visibilitychange', licz); };
  document.addEventListener('visibilitychange', licz);
  licz();
  return { obietnica, koniec };
}

/**
 * Włącza ekran przejścia (main.js po zejściu ekranu ładowania). gotowe(): obietnica spełniona, gdy scena po nałożeniu
 * nowej pory jest gotowa i narysowana (main.js: dwie klatki).
 */
export function wlaczPrzejscia({ gotowe }) {
  if (!zEkranem) return;
  let trwa = null; // { zastosuj: nowa pora do nałożenia albo null }
  przezEkran((nazwa, zastosuj) => {
    // nikt nie patrzy (karta w tle): od razu
    if (document.hidden && !trwa) return zastosuj();
    if (trwa) {
      // pora zmieniła się znowu w trakcie: nałoży się za tym samym ekranem
      trwa.zastosuj = zastosuj;
      ustawNapis(NAPISY[nazwa] || '');
      return;
    }
    const to = (trwa = { zastosuj });
    const fokus = document.activeElement;
    const t0 = performance.now();
    pokazEkran(NAPISY[nazwa] || '', { zPostepem: false });
    // klawisze za ekranem nic nie robią: strzałki i +/- nie ruszają kamery, Esc nie zamyka panelu (słuchacze na window;
    // inert zdejmuje tylko fokus)
    const klawisz = (e) => e.stopImmediatePropagation();
    addEventListener('keydown', klawisz, true);
    const b = bezpiecznik(BEZPIECZNIK);
    const przebieg = (async () => {
      await zakryty();
      // nakładamy, aż nic nowego nie przyjdzie (kolejna zmiana pory w trakcie, także w czasie pokazywania napisu)
      do {
        while (to.zastosuj) {
          const z = to.zastosuj;
          to.zastosuj = null;
          z();
          await gotowe();
        }
        const zostalo = NAJKROCEJ - (performance.now() - t0);
        if (zostalo > 0) await czekaj(zostalo);
      } while (to.zastosuj);
    })();
    Promise.race([przebieg, b.obietnica]).then(() => {
      b.koniec();
      // bezpiecznik przed nałożeniem pory (zabezpieczenie: zwykle pora jest już nałożona po zakryciu, najdłużej
      // ZAKRYCIE_MAX): nakładamy teraz, bez czekania na klatki
      if (to.zastosuj) { const z = to.zastosuj; to.zastosuj = null; z(); }
      trwa = null;
      removeEventListener('keydown', klawisz, true);
      schowajEkran();
      // fokus wraca na element, na którym był (inert za ekranem go zdjął)
      if (fokus && fokus !== document.body && fokus.isConnected && (document.activeElement === document.body || !document.activeElement)) fokus.focus({ preventScroll: true });
    });
  });
}
