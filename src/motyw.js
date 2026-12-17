// Motyw makiety: pora dnia według godziny w Hongkongu (zgłoszenie #52). Dzień (jasny papier) i noc (ciemny) to dwa
// wyglądy z 12.12.2026, bez zmian; zmierzch i świt mają własne barwy kartki, mgły i nieba (poprawka właściciela
// 15.12.2026, niżej ZMIERZCH i SWIT), a neony zapalają się i gasną osobno od kartki. Ile jest dnia (0 noc, 1 dzień) liczy
// skrypt window.__pora w <head> index.html, który przed pierwszym rysowaniem ustawia też przybliżony data-motyw na <html>
// (kolory interfejsu w styles.css); dokładnie: interfejs jasny razem z jasną kartką (PROG_JASNOSCI). Tam też parametry
// adresu: ?motyw=jasny|ciemny (dzień albo noc), ?pora=dzien|zmierzch|noc|swit, ?godzina= (czas w Hongkongu,
// zatrzymany), ?pora=system (dawny wybór według motywu komputera, ze zmianą bez przeładowania).
// Tu: palety sceny dla dnia, nocy, zmierzchu i świtu, paleta bieżącej pory, barwa paneli i powiadamianie odbiorców
// (naZmiane), gdy pora się zmieni: zegar sprawdzany co minutę, zmiana motywu w systemie przy ?pora=system, ustaw() w testach.
// Nowa pora (inna nazwa albo duży skok) idzie przez ekran przejścia, gdy src/przejscie.js go włączy (przezEkran).
import * as THREE from 'three';

const html = document.documentElement;
const pora = window.__pora;

// Kolor z zapisu sRGB (jak w CSS); THREE przelicza go na liniowy.
const s = (hex) => new THREE.Color(hex);
// Kolor podany wprost w przestrzeni liniowej (tak są zapisane dawne kolory nocy).
const l = (r, g, b) => new THREE.Color(r, g, b);

// Wspólne pola palety:
// papier, tusz (linie na ścianach), kreska (kontury i perspektywa), mgla (kolor, w który znikają dalekie rzeczy),
// niebo: gora, dol (przy horyzoncie), ziarno (0..1, nierówny grunt płótna), kreski (0 wyłącza, kreski konstrukcyjne)
// i ich kolor,
// neony: 'swiatlo' (świecą, z poświatą, także o zmierzchu na jasnej kartce) albo 'kredka' (kolorowa kredka, bez poświaty),
// jasnyPapier: true, gdy kartka jest jasna (bez tonowania filmowego, kolory 1:1, jasny interfejs); poświata według neonów,
// dzien: 0 (noc) .. 1 (dzień); pośrednie o zmierzchu i o świcie (palety mieszane, patrz paletaDla niżej),
// papierDnia: 0..1, ile dziennej kartki w kolorach sceny; doProgu: 0..1, jak blisko progu jasnego papieru (render),
// swiatla: 0..1, jak mocno świecą witryny i wnętrza; swiatlaNeonow: 0..1, jak mocno świecą neony (neony 'swiatlo',
// gdy więcej niż 0; o zmierzchu zapalają się dopiero w kolorze neonu, patrz swiatlaNeonow niżej).
// Mgła nocy ma kolor nieba przy horyzoncie (jak w dzień): dalekie bryły zanikają w granatowe niebo, nie w czerń
// (prawie czarna mgła 0x0d0714 robiła z tła czarne sylwetki; przegląd detali 12.12.2026).
const NIEBO_NOC_DOL = l(0.045, 0.052, 0.085).multiplyScalar(1.5);
const CIEMNY = {
  papier: l(0.045, 0.052, 0.085), // szaro-granatowy podkład
  tusz: l(0.16, 0.3, 0.75), // poniżej progu poświaty
  kreska: l(0.36, 0.68, 1.55), // najjaśniejsze kreski lekko ponad progiem poświaty (0,85)
  mgla: NIEBO_NOC_DOL.clone(),
  niebo: { gora: l(0.012, 0.01, 0.035), dol: NIEBO_NOC_DOL.clone(), ziarno: 0, kreski: 0, kolorKresek: l(0, 0, 0) },
  neony: 'swiatlo',
  jasnyPapier: false,
  dzien: 0,
  papierDnia: 0,
  doProgu: 0,
  swiatla: 1,
  swiatlaNeonow: 1,
};

// Dzień (wybór właściciela 12.12.2026, dawny wariant f): zszarzała, chłodna kartka i granatowe kreski. Niebo jaśniejsze
// od papieru, żeby szkic odcinał się od nieba, z nierównym gruntem i kreskami konstrukcyjnymi; neony jak kolorowa kredka.
const JASNY = {
  papier: s('#bdbcb3'),
  tusz: s('#5875a8'),
  kreska: s('#1d4687'),
  mgla: s('#c3c2ba'),
  niebo: { gora: s('#dedcd3'), dol: s('#c3c2ba'), ziarno: 1, kreski: 1.3, kolorKresek: s('#5a78ad') },
  neony: 'kredka',
  jasnyPapier: true,
  dzien: 1,
  papierDnia: 1,
  doProgu: 1,
  swiatla: 0,
  swiatlaNeonow: 0,
};

// Zmierzch i świt po poprawce właściciela (15.12.2026, „Popraw zmierzch i świt”: dawna zwykła mieszanka dnia i nocy
// była szaro-bura). W środku przejścia kartka, mgła i niebo mają własne barwy: o zmierzchu ciepła kartka, niebo
// brzoskwiniowo-różowe przy horyzoncie i fioletowe wyżej; o świcie jaśniejsza, chłodna kartka, niebo blado błękitne
// u góry i delikatnie różowe przy horyzoncie. Kreski zostają z dnia (granatowe, czytelne). Dzień i noc bez zmian.
const ZMIERZCH = { papier: s('#cdb8a8'), mgla: s('#d4b3a6'), gora: s('#9488b4'), dol: s('#e7b9a3') };
const SWIT = { papier: s('#cdd0d0'), mgla: s('#d8d4da'), gora: s('#a5b6cd'), dol: s('#ebd5d4') };

// Progi przejścia (d: 0 noc .. 1 dzień, liczy je skrypt pory w index.html):
// - kartka (papierDnia): dzienna od d = 0,5, nocna do d = 0,05 (ciemnieje przez ok. 20 minut, nie skokiem). Przez większość zmierzchu i świtu kartka jest więc
//   jasna i barwna;
// - jasny papier (render bez tonowania i jasny interfejs, data-motyw): gdy jasność kartki (luminancja WCAG) jest co
//   najmniej PROG_JASNOSCI. Przy 0,21 granatowy tekst jasnego interfejsu (#1a2948) i jasny tekst ciemnego (#edf1fc)
//   mają z kartką ten sam kontrast, więc interfejs zawsze ma motyw, który lepiej pasuje do kartki (o świcie nie ma już
//   ciemnych przycisków na szarej kartce). Skrypt w index.html przed wczytaniem sceny przybliża to progiem pory 0,25;
// - światła witryn (swiatla, 0 zgaszone .. 1 jak w nocy): o zmierzchu zapalają się wcześnie i powoli (od d = 0,97,
//   w pełni od 0,5), o świcie gasną stopniowo (od d = 0,35 do 0,65). Neony (swiatlaNeonow) o zmierzchu zapalają się
//   później, od razu w kolorze neonu (widać zapłon), o świcie gasną razem ze światłami.
// Kolory i liczby palety mieszane według papierDnia, kreski później (dzienLinii): przy zwykłej mieszance jasne nocne
// kreski i ciemne dzienne spotykały się w pół drogi z kartką, czyli szary obraz bez kontrastu.
const gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Udział dziennej kartki (kolory, mgła, niebo) dla pory d: 0 do d = 0,05, 1 od d = 0,5. */
export const papierDnia = (d) => gladko(0.05, 0.5, d);
/** Udział dnia w kolorze kresek dla pory d: 0 do d = 0,05, 1 od d = 0,35. */
export const dzienLinii = (d) => gladko(0.05, 0.35, d);
const SWIATLA = { zmierzch: [0.5, 0.97], swit: [0.35, 0.65] };
/** Jak mocno świecą witryny i wnętrza (1 noc, 0 dzień); nazwa 'swit' albo inna (zmierzch). Neony: swiatlaNeonow. */
export const swiatla = (d, nazwa) => { const [a, b] = SWIATLA[nazwa === 'swit' ? 'swit' : 'zmierzch']; return 1 - gladko(a, b, d); };
// Neony o zmierzchu (decyzja właściciela 15.12.2026: ma być widać, jak się zapalają): zgaszone (kredka), aż światła
// dojdą do PROG_ZAPLONU (ok. 5 min przed 18:30 dnia 21.09), wtedy zapalają się po kolei (zapłon, neony.js) od razu
// w kolorze neonu (0,75) i dalej jaśnieją ze światłami. Witryny zapalają się wcześniej, płynnie. O świcie neony gasną
// stopniowo razem ze światłami.
const PROG_ZAPLONU = 0.5, ZAPLON_OD = 0.75;
/** Jak mocno świecą neony (1 noc, 0 dzień) przy światłach s; nazwa 'swit' albo inna (zmierzch). */
export const swiatlaNeonow = (s, nazwa) => nazwa === 'swit' ? s
  : s < PROG_ZAPLONU ? 0 : ZAPLON_OD + (1 - ZAPLON_OD) * (s - PROG_ZAPLONU) / (1 - PROG_ZAPLONU);
/** Luminancja WCAG koloru liniowego. */
export const jasnosc = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
export const PROG_JASNOSCI = 0.21;
const JASNOSC_NOCY = jasnosc(CIEMNY.papier);

const LINIE = ['tusz', 'kreska', 'kolorKresek'];
const mieszaj = (a, b, w, wl, klucz) => {
  const x = LINIE.includes(klucz) ? wl : w;
  if (a instanceof THREE.Color) return a.clone().lerp(b, x);
  if (typeof a === 'number') return a + (b - a) * x;
  if (typeof a === 'object') return Object.fromEntries(Object.keys(a).map((k) => [k, mieszaj(a[k], b[k], w, wl, k)]));
  return b;
};
// jasna strona przejścia: barwy zmierzchu albo świtu, ku czystemu dniu od d = 0,55 (w pełni dzień przy 0,95)
function jasnaDla(d, nazwa) {
  const b = nazwa === 'swit' ? SWIT : ZMIERZCH;
  const barwna = { ...JASNY, papier: b.papier, mgla: b.mgla, niebo: { ...JASNY.niebo, gora: b.gora, dol: b.dol } };
  return mieszaj(barwna, JASNY, gladko(0.55, 0.95, d), 0, '');
}
const paletaDla = (d, nazwa) => {
  if (d <= 0) return CIEMNY;
  if (d >= 1) return JASNY;
  const w = papierDnia(d);
  const s = swiatla(d, nazwa), sn = swiatlaNeonow(s, nazwa);
  const p = mieszaj(CIEMNY, jasnaDla(d, nazwa), w, dzienLinii(d), '');
  const j = jasnosc(p.papier);
  return {
    ...p,
    neony: sn > 0 ? 'swiatlo' : 'kredka',
    jasnyPapier: j >= PROG_JASNOSCI,
    // 0 kartka nocy .. 1 kartka na progu jasnego papieru i jaśniejsza: ekspozycja tonowania po nocnej stronie (main.js)
    doProgu: Math.min(1, Math.max(0, (j - JASNOSC_NOCY) / (PROG_JASNOSCI - JASNOSC_NOCY))),
    dzien: d,
    papierDnia: w,
    swiatla: s,
    swiatlaNeonow: sn,
    nazwa: nazwa === 'swit' ? 'swit' : 'zmierzch',
  };
};

let stan = pora ? pora.teraz() : { dzien: html.dataset.motyw === 'jasny' ? 1 : 0, nazwa: '' };
let biezaca = paletaDla(stan.dzien, stan.nazwa);
/** Paleta sceny dla bieżącej pory (dzień, noc albo paleta zmierzchu lub świtu). */
export const paleta = () => biezaca;

const sluchacze = [];
/** fn(paleta) przy każdej zmianie pory (zegar, motyw systemu przy ?pora=system, ustaw() w testach). */
export function naZmiane(fn) {
  sluchacze.push(fn);
}

// Zmiana pory przez ekran przejścia (zgłoszenie #87, src/przejscie.js): fn(nazwa, zastosuj) dostaje nazwę nowej pory
// i funkcję, która ją nakłada (woła ją, gdy ekran już zasłania makietę). Bez fn (ekran ładowania jeszcze nie zszedł,
// Chrome sterowany przez narzędzia) pora zmienia się od razu.
let przejscie = null;
export function przezEkran(fn) {
  przejscie = fn;
}
// Przez ekran idzie zmiana nazwy pory (dzień, zmierzch, noc, świt), duży skok w obrębie jednej (np. powrót do karty po
// pół godzinie zmierzchu) i każde przełączenie w środku zmierzchu i świtu: jasny papier (interfejs, tonowanie, nocne
// i dzienne wersje witryn, sklepów i pary) albo neony (kredka albo światło). Decyzja właściciela z 15.12.2026 („ma być
// widać, jak się zapalają”) zostaje: zapłon po kolei rusza, gdy ekran znika (src/neony.js), i widać go cały.
// Zegar co minutę zmienia porę o najwyżej ok. 0,03 i bez przełączeń: to idzie na żywo, płynnie.
const SKOK = 0.1;
const innaPora = (a, b, pa, pb) => a.nazwa !== b.nazwa || Math.abs(a.dzien - b.dzien) >= SKOK || pa.jasnyPapier !== pb.jasnyPapier || pa.neony !== pb.neony;

// Nowa pora: data-motyw i pasek przeglądarki (skrypt w index.html), paleta, barwa paneli i odbiorcy. Zegar woła co
// minutę; drobne zmiany (poniżej 0,005) czekają, żeby nie przeliczać kolorów sceny bez widocznej różnicy, chyba że
// zmienia się któryś wybór (jasny papier, neony, koniec przejścia) albo kierunek (zmierzch, świt).
function odswiez(sila = false) {
  if (!pora) return;
  const nowy = pora.teraz();
  const nowa = paletaDla(nowy.dzien, nowy.nazwa);
  if (przejscie && innaPora(stan, nowy, biezaca, nowa)) {
    // pora nakładana dopiero za ekranem, wtedy liczona od nowa (mogło minąć kilka sekund)
    przejscie(nowy.nazwa, () => zastosuj(pora.teraz()));
    return;
  }
  const te = (a, b) => a.jasnyPapier === b.jasnyPapier && a.neony === b.neony && a.nazwa === b.nazwa && (a === CIEMNY || a === JASNY) === (b === CIEMNY || b === JASNY);
  if (!sila && Math.abs(nowy.dzien - stan.dzien) < 0.005 && te(nowa, biezaca)) {
    stan = { ...stan, nazwa: nowy.nazwa };
    return;
  }
  zastosuj(nowy, nowa);
}
function zastosuj(nowy, nowa = paletaDla(nowy.dzien, nowy.nazwa)) {
  stan = nowy;
  biezaca = nowa;
  pora.motyw(biezaca.jasnyPapier);
  barwaPaneli(biezaca);
  for (const fn of sluchacze) fn(biezaca);
}

// Panele i przyciski w środku przejścia (zmienne CSS na <html>, jak w styles.css): tło w odcieniu kartki, żeby pasowały
// do sceny o zmierzchu i o świcie. Z kartki bierzemy tylko barwę: odcień przeliczony do jasności zwykłego panelu, więc
// kontrast tekstu (kolory tekstu bez zmian) jest jak w dzień i w nocy także tuż przy progu, gdzie kartka jest ciemna
// (WCAG AA sprawdza narzedzia/test_pora_barwy.mjs). W dzień i w nocy zmiennych nie ma (styles.css bez zmian).
const PANEL = { jasny: s('#dedcd6'), ciemny: s('#161b32') };
const TLO = { jasny: s('#c3c2ba'), ciemny: s('#161b32') };
function wBarwie(baza, kartka, ile) {
  const L = jasnosc(baza);
  const odcien = kartka.clone().multiplyScalar(L / Math.max(1e-4, jasnosc(kartka)));
  const m = Math.max(odcien.r, odcien.g, odcien.b);
  // poza gamą: mniej nasycony (ku szarości tej samej jasności), aż najjaśniejsza składowa to 1
  if (m > 1) odcien.lerp(new THREE.Color(L, L, L), 1 - (1 - L) / (m - L));
  const c = baza.clone().lerp(odcien, ile).convertLinearToSRGB();
  return [c.r, c.g, c.b].map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255)).join(', ');
}
function barwaPaneli(p) {
  const zmienne = ['--tlo', '--papier', '--papier-lekki'];
  if (p === CIEMNY || p === JASNY) {
    for (const z of zmienne) html.style.removeProperty(z);
    return;
  }
  const jasny = p.jasnyPapier;
  const panel = wBarwie(PANEL[jasny ? 'jasny' : 'ciemny'], p.papier, jasny ? 0.5 : 0.3);
  html.style.setProperty('--tlo', `rgb(${wBarwie(TLO[jasny ? 'jasny' : 'ciemny'], p.papier, jasny ? 0.6 : 0.3)})`);
  html.style.setProperty('--papier', `rgba(${panel}, ${jasny ? 0.95 : 0.94})`);
  html.style.setProperty('--papier-lekki', `rgba(${panel}, ${jasny ? 0.9 : 0.84})`);
}

if (pora) {
  // pora mogła się zmienić między skryptem w index.html a wczytaniem tego modułu (najpierw wczytuje się three)
  pora.motyw(biezaca.jasnyPapier);
  barwaPaneli(biezaca);
  if (pora.tryb === 'zegar') {
    setInterval(() => odswiez(), 60000);
    // karta w tle (zegar zwolniony) i powrót z pamięci przeglądarki (bfcache): pora od razu, nie do minuty później
    document.addEventListener('visibilitychange', () => { if (!document.hidden) odswiez(); });
    addEventListener('pageshow', (e) => { if (e.persisted) odswiez(); });
  }
  if (pora.tryb === 'system') pora.systemJasny.addEventListener('change', () => odswiez(true));
}

/** Dla testów i konsoli (window.__makieta.pora): bieżąca pora i zmiana godziny w Hongkongu bez przeładowania. */
export const sterowaniePora = {
  stan: () => ({
    ...stan,
    tryb: pora?.tryb,
    jasnyPapier: biezaca.jasnyPapier,
    neony: biezaca.neony,
    swiatla: biezaca.swiatla,
    swiatlaNeonow: biezaca.swiatlaNeonow,
    jasnoscPapieru: jasnosc(biezaca.papier),
    mglaNoc: CIEMNY.mgla.toArray(),
    mglaDzien: JASNY.mgla.toArray(),
  }),
  ustaw: (godzina) => {
    const ms = pora.godzina(godzina);
    if (ms === null) throw new Error('godzina: HH:MM albo RRRR-MM-DDTHH:MM');
    Object.assign(pora, { tryb: 'godzina', chwila: ms });
    odswiez(true);
  },
};

// Kopia wartości uniformu do mieszania (kolory, liczby, wektory i tablice); reszta (tekstury) bez zmian.
const kopia = (v) => (v?.lerp ? v.clone() : Array.isArray(v) ? v.map(kopia) : v);
// u = noc + (u - noc) * d, w miejscu (kolory i wektory przez lerp, liczby wprost, tablice element po elemencie).
function wmieszaj(u, noc, d) {
  if (typeof u.value === 'number') u.value = noc + (u.value - noc) * d;
  else if (Array.isArray(u.value)) u.value.forEach((v, i) => { const e = { value: v }; wmieszaj(e, noc[i], d); u.value[i] = e.value; });
  else if (u.value?.lerp) u.value.copy(noc.clone().lerp(u.value, d));
}

/**
 * Uniformy shadera dla pory p, gdy shader ma osobne kolory nocy i dnia (witryny, partery, para): ustaw(u, p, noc)
 * ustawia jedną z dwóch wersji. O zmierzchu i o świcie liczy obie i miesza je według p.papierDnia: nocną z czystej
 * palety nocy, dzienną z bieżącej palety (barwa kartki zmierzchu albo świtu, p.swiatla dla zapalonych wnętrz) z kreskami
 * dnia. Uniformy z listy progowe (wybór, nie kolor) biorą wersję ze strony progu papieru, a kreski z listy linie
 * mieszają się jak kreski palety (dzienLinii). Zwraca true po nocnej stronie (ciemny papier).
 */
export function mieszajUniformy(u, ustaw, p, progowe = [], linie = ['uTusz', 'uKreska']) {
  const d = p.dzien;
  if (d <= 0 || d >= 1) {
    ustaw(u, p, d <= 0);
    return d <= 0;
  }
  // nocna wersja z czystej palety nocy (nie z mieszanki): nocne mnożniki jasności (np. para x4) liczone od mieszanej,
  // jasnej kartki dawały o zmierzchu białe, świecące plamy
  const noc = Object.fromEntries(Object.entries(u).map(([k, w]) => [k, { value: kopia(w.value) }]));
  ustaw(noc, CIEMNY, true);
  ustaw(u, { ...p, tusz: JASNY.tusz, kreska: JASNY.kreska, jasnyPapier: true }, false);
  const nocna = !p.jasnyPapier;
  for (const k of Object.keys(u)) {
    if (progowe.includes(k)) { if (nocna) u[k].value = noc[k].value; }
    else wmieszaj(u[k], noc[k].value, linie.includes(k) ? dzienLinii(d) : p.papierDnia);
  }
  return nocna;
}
