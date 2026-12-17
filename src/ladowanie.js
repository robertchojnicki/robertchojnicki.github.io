// Ekran ładowania z postępem i przyciskiem Start (zgłoszenie #86). Ekran zakrywa makietę, aż wszystko, co widać
// z kadru startowego, jest gotowe; wtedy pokazuje przycisk Start, a dopiero kliknięcie (Enter, spacja, dotknięcie)
// odsłania makietę. Te same funkcje mogą pokazać ekran z innym napisem później (np. przejście pory dnia, #87):
// pokazEkran(tekst) zasłania stronę, schowajEkran() ją odsłania.
//
// Ludzie zawsze widzą przycisk. Każdy automat z navigator.webdriver (testy w narzedzia/, także np. Lighthouse) nie
// klika: tam Start naciska się sam, gdy wszystko gotowe. ?start=przycisk wymusza czekanie na kliknięcie także tam
// (test_start.mjs), ?start=auto sam start także w zwykłej przeglądarce (do porównań).

const ekran = document.getElementById('ladowanie');
const napis = document.getElementById('ladowanie-napis');
const pasek = document.getElementById('ladowanie-pasek');
const wypelnienie = pasek?.firstElementChild;
const przycisk = document.getElementById('start');

const wybor = new URLSearchParams(location.search).get('start');
export const samStart = wybor === 'auto' || (wybor !== 'przycisk' && navigator.webdriver === true);

let postep = 0;
// Reszta strony za ekranem bez fokusu i bez czytnika ekranu, dopóki ekran ją zakrywa (Tab nie wchodzi pod spód).
// Bierze dzieci <body> z chwili wywołania (pokazEkran, schowajEkran), więc i dopisane później (np. licznik ?fps).
// schowajEkran zdejmuje inert ze wszystkich: dziś nic innego na stronie inert nie używa.
const zaEkranem = () => [...document.body.children].filter((e) => e !== ekran && e.tagName !== 'SCRIPT');
const zakryj = (tak) => { for (const e of zaEkranem()) e.inert = tak; };

/** Zasłania stronę ekranem z napisem i (opcjonalnie) paskiem postępu od zera. */
export function pokazEkran(tekst, { zPostepem = true } = {}) {
  napis.textContent = tekst;
  postep = 0;
  ustawPostep(0);
  pasek.hidden = !zPostepem;
  przycisk.hidden = true;
  ekran.classList.remove('koniec', 'gotowe');
  zakryj(true);
}

/** Postęp od 0 do 1; nigdy się nie cofa. */
export function ustawPostep(ulamek) {
  postep = Math.max(postep, Math.min(1, ulamek));
  const proc = Math.round(postep * 100);
  pasek.setAttribute('aria-valuenow', String(proc));
  wypelnienie.style.width = proc + '%';
}

/** Odsłania stronę (ekran płynnie znika). */
export function schowajEkran() {
  ekran.classList.add('koniec');
  zakryj(false);
}

/** Zmienia sam napis (np. „Still loading…”, gdy ładowanie trwa długo). */
export function ustawNapis(tekst) {
  napis.textContent = tekst;
}

/** Błąd ładowania: sam napis, bez paska i przycisku. */
export function bladEkranu(tekst) {
  napis.textContent = tekst;
  pasek.hidden = true;
  przycisk.hidden = true;
}

/**
 * Wszystko gotowe: pasek do końca i przycisk Start (w fokusie, żeby Enter i spacja działały od razu, a czytnik
 * ekranu go przeczytał). Zwraca obietnicę spełnioną po naciśnięciu Start (od razu przy samStart).
 */
export function czekajNaStart(tekst = 'The city is ready') {
  ustawPostep(1);
  if (samStart) return Promise.resolve();
  napis.textContent = tekst;
  ekran.classList.add('gotowe');
  przycisk.hidden = false;
  przycisk.focus({ preventScroll: true });
  return new Promise((ok) => {
    const start = () => {
      przycisk.removeEventListener('click', start);
      document.removeEventListener('keydown', klawisz, true);
      przycisk.hidden = true;
      ok();
    };
    // Enter i spacja także wtedy, gdy fokus uciekł z przycisku (np. dotknięcie obok na telefonie)
    const klawisz = (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target !== przycisk) {
        e.preventDefault();
        start();
      }
    };
    przycisk.addEventListener('click', start);
    document.addEventListener('keydown', klawisz, true);
  });
}

// od pierwszego rysowania strona za ekranem jest niedostępna z klawiatury
zakryj(true);
