// Sklepy w parterach wszystkich budynków widocznych z ulicy (zgłoszenia #37 i #38). Parter modelu z Blendera to szare,
// puste wnęki; tu przed jego frontem stoją sklepy jak na zdjęciach z Mong Kok (reference/zdjecia/5-parter-sklepy.jpg,
// 3-rog-z-taksowka.jpg): kaseton z chińskim napisem nad wejściem, otwarte wnętrze (jadłodajnia, sklep z regałami,
// apteka, złoto, owoce, telefony, piekarnia, herbaciarnia), zamknięte rolety, wejścia do klatek schodowych, filary
// między sklepami, markizy, a na chodniku lodówki, skrzynki, pudła i stołki.
//
// Styl jak witryny projektów (src/witryny.js): wszystko narysowane w szkicu. Rysunki w jednym atlasie, który nie trzyma
// kolorów, tylko ilość trzech „farb”: R = tusz, G = kolor szyldu, B = światło wnętrza; czarne = papier. Kolory dobiera
// shader z palety motywu (zmiana motywu bez przerysowania). Nocą nic nie przekracza progu poświaty: świecą tylko
// neony projektów, a sklepy są oświetlonym papierem z kolorowym śladem szyldów. Obrys każdej ściany bryły liczy
// shader w pikselach ekranu. Dwie scalone siatki (dwa wywołania rysowania): przed modelami pierwszej i drugiej fali.
//
// Sklepy stoją na liniach frontów parteru zmierzonych promieniami w modelu (14.12.2026): promień poziomy z chodnika
// ku budynkom co 0,25 m, na wysokościach 0,6 do 3,3 m; linia stoi przed najdalej wysuniętą częścią parteru (wnęki
// sklepów modelu są za nią).
// Pominięte: witryny projektów (MIEJSCA z src/witryny.js) z zapasem, narożnik między AKITARA a rogiem ulic, który
// z punktu startowego leży na drodze wzroku do jej witryny, zaułki i fronty dalej niż ok. 60 m (mgła). Na budynku
// z witrynami projektów (odcinki „cicho”) stoją tylko rolety i półrolety.
//
// Mniej powtarzalnie (zgłoszenie #64): dwanaście rodzajów otwartych sklepów (także pralnia, fryzjer, buty, zabawki),
// każdy w dwóch układach wnętrza (prosto i w lustrze: wnętrza bez napisów, więc odbicie wygląda naturalnie), rolety
// w trzech wzorach (graffiti bez liter, naklejki, numery) i półrolety w dwóch (do połowy, nisko), kasetony z 58 napisami
// w trzech stylach (kredka, kolorowy napis na papierze, kolorowy napis na tuszu), 10 tabliczek wejść, markizy w trzech wzorach i dziewięć
// rodzajów rzeczy na chodniku. Przydział (rozplanuj) idzie od sklepów najbliższych punktu startowego kamery i karze
// powtórki wśród sklepów, które z niego widać w jednym kadrze (kąt do 100 stopni, do 62 m), mniej wśród bliskich
// sobie; sąsiednie sklepy zawsze różne. Sprawdza narzedzia/test_partery.mjs, część „widok”.
import * as THREE from 'three';
import { paleta, naZmiane, mieszajUniformy } from './motyw.js';

// Linie frontów: a -> b wzdłuż fasady (patrząc z ulicy od lewej do prawej), n: normalna ku ulicy, markizy: czy jest
// miejsce na markizę (szeroki chodnik, bez nawisu nad parterem), nazwa: budynek (do raportów i konsoli).
const ODCINKI = [
  // Portland Street, strona zachodnia (fronty ku wschodowi, +x)
  { nazwa: 'pn-polnoc', a: [-7.08, -30.3], b: [-7.08, -50.6], n: [1, 0], markizy: true },
  { nazwa: 'pn-zaulek', a: [-7.91, -23.3], b: [-7.91, -29.8], n: [1, 0], markizy: true },
  { nazwa: 'balkon-portland', a: [-7.89, -9.9], b: [-7.89, -20.6], n: [1, 0], markizy: true },
  { nazwa: 'rog-sw-portland-pld', a: [-8.51, 8.2], b: [-8.51, 4.3], n: [1, 0], markizy: false, cicho: true }, // przed REDACT
  { nazwa: 'rog-sw-portland-pln', a: [-9.38, 20.6], b: [-9.38, 16.1], n: [1, 0], markizy: false, cicho: true }, // za DROKMO
  { nazwa: 'portland', a: [-9.21, 38.2], b: [-9.21, 22.4], n: [1, 0], markizy: true },
  { nazwa: 'zach-portland', a: [-9.99, 49.8], b: [-9.99, 38.8], n: [1, 0], markizy: true },
  { nazwa: 'zach-portland-dalej', a: [-10.34, 62.0], b: [-10.34, 50.2], n: [1, 0], markizy: true },
  // Portland Street, strona wschodnia (fronty ku zachodowi, -x)
  { nazwa: 'ne-portland', a: [7.91, -49.6], b: [7.91, -29.0], n: [-1, 0], markizy: true },
  { nazwa: 'ne-portland-rog', a: [7.27, -29.0], b: [7.27, -17.4], n: [-1, 0], markizy: true },
  { nazwa: 'se-za-skwerem', a: [21.09, 5.9], b: [21.09, 30.8], n: [-1, 0], markizy: true },
  { nazwa: 'se-portland', a: [5.18, 32.4], b: [5.18, 45.7], n: [-1, 0], markizy: false }, // nawis nad chodnikiem
  { nazwa: 'se-portland-dalej', a: [4.59, 45.9], b: [4.59, 60.0], n: [-1, 0], markizy: false },
  // ściana na końcu Changsha Street od wschodu (front ku zachodowi)
  { nazwa: 'ne-czolo', a: [27.67, -16.4], b: [27.67, -3.1], n: [-1, 0], markizy: true },
  // dalej na wschód północna strona Changsha wchodzi w ulicę (front ok. z -2,75), pod nawisem
  { nazwa: 'ne-dalej', a: [28.0, -2.75], b: [48.0, -2.75], n: [0, 1], markizy: false },
  // Changsha Street, strona północna (fronty ku południowi, +z): naprzeciw AKITARA
  { nazwa: 'zach-changsha-pln', a: [-51.6, -10.36], b: [-32.4, -10.36], n: [0, 1], markizy: true },
  { nazwa: 'zaulek-changsha-pln', a: [-32.17, -10.45], b: [-32.17, -13.2], n: [1, 0], markizy: false },
  { nazwa: 'balkon-changsha', a: [-29.2, -9.91], b: [-8.4, -9.91], n: [0, 1], markizy: true },
  { nazwa: 'ne-za-skwerem', a: [7.4, -17.11], b: [25.2, -17.11], n: [0, 1], markizy: true },
  { nazwa: 'ne-changsha', a: [27.9, -11.37], b: [35.6, -11.37], n: [0, 1], markizy: true },
  // Changsha Street, strona południowa (fronty ku północy, -z)
  // zaułek między blokami po zachodniej stronie Changsha: sklepy na rogu, na ścianie zaułka (front ku wschodowi)
  { nazwa: 'zaulek-changsha-pld', a: [-32.62, 6.8], b: [-32.62, 3.6], n: [1, 0], markizy: false },
  { nazwa: 'zach-changsha-pld', a: [-33.0, 3.51], b: [-52.4, 3.51], n: [0, -1], markizy: false }, // nawis nad chodnikiem
  { nazwa: 'rog-sw-changsha', a: [-15.0, 4.61], b: [-29.6, 4.61], n: [0, -1], markizy: false, cicho: true }, // obok AKITARA
  { nazwa: 'se-changsha', a: [27.6, 6.03], b: [21.9, 6.03], n: [0, -1], markizy: true },
  { nazwa: 'se-changsha-dalej', a: [51.6, 5.9], b: [30.9, 5.9], n: [0, -1], markizy: true },
  // blok na południe od skweru, ściana ku skwerowi (front ku północy), pod nawisem
  { nazwa: 'se-od-skweru', a: [16.5, 32.0], b: [5.6, 32.0], n: [0, -1], markizy: false },
];

// wysokości (od podłogi chodnika 0,16): otwór sklepu, kaseton z napisem, filary
const PODLOGA = 0.16;
const OTWOR = 2.3; // góra otworu (dół kasetonu)
const KASETON = 0.62; // wysokość kasetonu
const GORA = OTWOR + KASETON; // 2,92 nad podłogą: pod nawisami i markizami modelu (ok. 3,3 m)
const FILAR = 0.3;

// Rodzaje sklepów: napisy szyldów (każdy napis tylko w jednym rodzaju), co może stać na chodniku (null: nic),
// waga losowania, wzory (rolety: osobne kafle); wnętrza otwartych sklepów mają układ prosto albo w lustrze.
const ZAMKNIETE = ['五金', '眼鏡', '電器', '文具', '鎖匙', '印刷', '裁縫', '花店', '傢俬', '錶帶']; // szyldy nad roletami
const RODZAJE = {
  jadlodajnia: { napisy: ['燒臘飯店', '粥麵小館', '雲吞麵', '車仔麵'], chodnik: ['stolki', 'tablica', 'zamrazarka'], waga: 2 },
  herbaciarnia: { napisy: ['茶餐廳', '冰室', '涼茶', '咖啡室'], chodnik: ['tablica', 'stolki', 'lodowka'], waga: 1.5 },
  sklep: { napisy: ['士多', '便利店', '海味', '雜貨'], chodnik: ['lodowka', 'zamrazarka', 'pudla', 'skrzynki'], waga: 1.5 },
  apteka: { napisy: ['藥房', '參茸藥行', '化妝品', '中西藥'], chodnik: ['pudla', 'stojak', 'tablica'], waga: 1.3 },
  zloto: { napisy: ['金行', '鐘錶', '珠寶', '金舖'], chodnik: [null], waga: 1 },
  owoce: { napisy: ['生果', '菜檔', '鮮果', '果欄'], chodnik: ['skrzynki', 'pudla'], waga: 1.2 },
  telefony: { napisy: ['電話', '手機配件', '數碼', '電訊'], chodnik: ['stojak', 'tablica'], waga: 1.2 },
  piekarnia: { napisy: ['餅店', '麵包', '西餅', '餅家'], chodnik: ['tablica', null], waga: 1.2 },
  pralnia: { napisy: ['洗衣', '乾洗', '洗衣舖', '洗熨'], chodnik: ['stojak', 'pudla'], waga: 1 },
  fryzjer: { napisy: ['髮型屋', '理髮', '髮廊', '飛髮'], chodnik: ['slupek', 'doniczki'], waga: 1 },
  buty: { napisy: ['鞋店', '波鞋', '皮鞋', '鞋城'], chodnik: ['stojak', 'pudla'], waga: 1 },
  zabawki: { napisy: ['玩具', '模型', '精品', '玩具店'], chodnik: ['stojak', 'skrzynki', 'pudla'], waga: 1 },
  roleta: { napisy: ZAMKNIETE, wzory: ['graffiti', 'naklejki', 'numery'], chodnik: ['pudla', 'doniczki', null], waga: 2.2 },
  polroleta: { napisy: ZAMKNIETE, wzory: ['pol', 'nisko'], chodnik: ['pudla', 'doniczki', null], waga: 1.2 },
  // wąskie, między sklepami; tabliczka z nazwą budynku (w atlasie pół wysokości napisu sklepu)
  wejscie: { napisy: ['興隆大廈', '富華樓', '永安大廈', '新興樓', '華豐大廈', '美景樓', '康樂樓', '好景大廈', '金城大廈', '同德樓'], chodnik: [null], waga: 0 },
};
const NIE_W_LUSTRZE = ['numery']; // wzory z cyframi: odbite byłyby czytane wspak
// układy wnętrza rodzaju: otwarte sklepy i wejścia prosto albo w lustrze; rolety: wzór (i lustro, gdy bez cyfr)
function uklady(rodzaj) {
  const wzory = RODZAJE[rodzaj].wzory;
  if (!wzory) return ['prosto', 'lustro'];
  return wzory.flatMap((w) => (NIE_W_LUSTRZE.includes(w) ? [w] : [w, w + '-lustro']));
}
// kafel wnętrza w atlasie dla rodzaju i układu
const kafelWnetrza = (rodzaj, uklad) => (RODZAJE[rodzaj].wzory ? rodzaj + '-' + uklad.replace(/-lustro$/, '') : rodzaj);
const MARKIZY = ['pasy', 'waskie', 'gladka'];
// odcienie kasetonów (stopnie): czerwony, żółty, niebieski, zielony, różowy, pomarańczowy, turkus
const ODCIENIE = [356, 46, 214, 140, 322, 24, 182];
const SZARY = ODCIENIE.length; // dodatkowy kolor szyldu: szarość papieru i tuszu (odcinki „cicho”)

// Prosty los z ziarnem (ten sam układ sklepów przy każdym wczytaniu).
function losowe(ziarno) {
  let a = ziarno >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------------------------------------------
// ATLAS: 2048 x 2048 (na telefonie połowa). Kafle w stałych miejscach: pięć wierszy wnętrz (17 kafli, wejście
// i drobne kafle), pod nimi miejsca na 64 napisy kasetonów (8 w wierszu; tabliczka wejścia zajmuje pół miejsca).
const ATLAS_W = 2048, ATLAS_H = 2048;
const FRONT_W = 512, FRONT_H = 272; // wnętrze 4,4 m x 2,14 m (węższy sklep bierze wycinek kafla)
const SZEROKOSC_KAFLA = 4.4; // metry, które obejmuje kafel wnętrza
const NAPIS_W = 256, NAPIS_H = 76; // sam napis (1,95 m kasetonu); reszta kasetonu: kafel tła w stylu napisu
const NAPIS_Y = 5 * FRONT_H + 8;
const NAPIS_SZER = (0.58 * NAPIS_W) / NAPIS_H; // metry napisu na kasetonie (wysokość kasetonu 0,58 m)
const STYL_NAPISU = new Map(); // napis -> styl kasetonu (0 kredka, 1 kolor na papierze, 2 kolor na tuszu)
const KAFLE = new Map(); // nazwa -> { x, y, w, h, rysuj }
function kafel(nazwa, x, y, w, h, rysuj) { KAFLE.set(nazwa, { x, y, w, h, rysuj }); }

// Pióro: linie „z ręki” (drżenie, nierówny koniec) w trzech farbach dodawanych do kanałów, jak Rysik w witryny.js.
class Pioro {
  constructor(g, los) { this.g = g; this.los = los; this.farba('t'); }
  r(a = 1) { return (this.los() * 2 - 1) * a; }
  farba(f, krycie = 1) {
    const g = this.g;
    g.globalCompositeOperation = 'lighter';
    const c = { t: '255,0,0', a: '0,255,0', s: '0,0,255' }[f];
    g.fillStyle = g.strokeStyle = `rgba(${c},${krycie})`;
    return this;
  }
  grubosc(w) { this.g.lineWidth = w; return this; }
  linia(x0, y0, x1, y1, drz = 0.7) {
    const g = this.g;
    const dx = x1 - x0, dy = y1 - y0, dl = Math.hypot(dx, dy) || 1;
    const nx = -dy / dl, ny = dx / dl;
    const n = Math.max(1, Math.ceil(dl / 40));
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const t = i / n, o = i === 0 || i === n ? 0 : this.r(drz);
      const x = x0 + dx * t + nx * o, y = y0 + dy * t + ny * o;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
    return this;
  }
  prost(x, y, w, h, drz = 0.6) { return this.linia(x, y, x + w, y, drz).linia(x + w, y, x + w, y + h, drz).linia(x + w, y + h, x, y + h, drz).linia(x, y + h, x, y, drz); }
  wypelnij(x, y, w, h) { this.g.fillRect(x, y, w, h); return this; }
  kolo(x, y, r, wypelnij = false) {
    const g = this.g;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    wypelnij ? g.fill() : g.stroke();
    return this;
  }
  // kroje chińskie z systemu (nic nie pobieramy); bez nich napis wyjdzie prostokątami, świadomie
  tekst(napis, x, y, px, { waga = 900, wyrownaj = 'center' } = {}) {
    const g = this.g;
    g.font = `${waga} ${px}px "PingFang HK", "Hiragino Sans", "Noto Sans CJK TC", "Microsoft JhengHei", "Heiti TC", sans-serif`;
    g.textAlign = wyrownaj;
    g.textBaseline = 'middle';
    g.fillText(napis, x, y);
    return this;
  }
  // kreskowanie po skosie w prostokącie (cień, ciemne wnętrze)
  kreskuj(x, y, w, h, krok = 9) {
    const g = this.g;
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    for (let s = -h; s < w; s += krok) this.linia(x + s, y + h, x + s + h, y, 0.4);
    g.restore();
    return this;
  }
}

// Wspólne części wnętrz: tylna ściana z płytkami albo boazerią, lampy pod sufitem, światło wnętrza.
function tloWnetrza(p, w, h, { swiatlo = 0.55, plytki = true } = {}) {
  p.farba('s', swiatlo).wypelnij(0, 0, w, h);
  p.farba('s', 0.25).wypelnij(0, 0, w, 26); // jaśniej pod sufitem (świetlówki)
  p.farba('t', 0.9).grubosc(2);
  for (let x = 30; x < w; x += 92) p.linia(x, 12, x + 46, 12, 0.3); // świetlówki
  if (plytki) {
    p.farba('t', 0.25).grubosc(1);
    for (let y = 40; y < h * 0.55; y += 22) p.linia(0, y, w, y, 0.3);
  }
}
function lada(p, x, y, w, h) {
  p.farba('s', 0).farba('t', 1).grubosc(2.2).prost(x, y, w, h);
  p.farba('t', 0.5).grubosc(1).linia(x, y + 10, x + w, y + 10, 0.3);
  p.kreskuj(x + 2, y + 14, w - 4, h - 16, 11);
}
function regal(p, x, y, w, h, los, polki = 5, kolor = 0.35) {
  p.farba('t', 1).grubosc(2).prost(x, y, w, h);
  const dy = h / polki;
  for (let i = 1; i <= polki; i++) {
    const yy = y + i * dy;
    p.farba('t', 0.9).grubosc(1.6).linia(x, yy, x + w, yy, 0.3);
    for (let xx = x + 4; xx < x + w - 10; xx += 7 + los() * 9) {
      const hh = dy * (0.35 + los() * 0.5), ww = 5 + los() * 6;
      if (los() < kolor) p.farba('a', 0.55 + los() * 0.4).wypelnij(xx, yy - hh, ww, hh);
      p.farba('t', 0.85).grubosc(1).prost(xx, yy - hh, ww, hh, 0.2);
    }
  }
}
function lodowkaRys(p, x, y, w, h, los) {
  p.farba('s', 0.5).wypelnij(x, y, w, h);
  p.farba('t', 1).grubosc(2.4).prost(x, y, w, h);
  p.farba('a', 0.8).wypelnij(x + 3, y + 3, w - 6, 12);
  for (let yy = y + 24; yy < y + h - 12; yy += 26) {
    p.farba('t', 0.7).grubosc(1).linia(x + 4, yy + 20, x + w - 4, yy + 20, 0.2);
    for (let xx = x + 6; xx < x + w - 8; xx += 9) {
      if (los() < 0.5) p.farba('a', 0.7).wypelnij(xx, yy + 4, 6, 16);
      p.farba('t', 0.8).grubosc(1).prost(xx, yy + 4, 6, 16, 0.1);
    }
  }
}
function plakat(p, x, y, w, h, los) {
  p.farba('a', 0.65).wypelnij(x, y, w, h * 0.3);
  p.farba('t', 1).grubosc(1.6).prost(x, y, w, h);
  for (let yy = y + h * 0.4; yy < y + h - 6; yy += 8) p.farba('t', 0.6).grubosc(1).linia(x + 5, yy, x + 5 + (w - 10) * (0.5 + los() * 0.5), yy, 0.2);
}

// blacha falista rolety od y0 do y1 i kłódka
function blacha(p, w, y0, y1) {
  for (let y = y0 + 6; y < y1; y += 9) p.farba('t', Math.round((y - y0 - 6) / 9) % 2 ? 0.35 : 0.7).grubosc(1.2).linia(0, y, w, y, 0.3);
}
function klodka(p, x, y) { p.farba('t', 1).grubosc(2).prost(x - 8, y, 16, 14).kolo(x, y - 2, 6); }

function zdefiniujKafle() {
  const F = (i) => [(i % 4) * FRONT_W, Math.floor(i / 4) * FRONT_H];
  // Wnętrza bez napisów (układ w lustrze odbija kafel). 1. jadłodajnia: menu ze zdjęciami potraw, lada z garnkami,
  // wiszące pieczenie
  kafel('jadlodajnia', ...F(0), FRONT_W, FRONT_H, (p, w, h, los) => {
    tloWnetrza(p, w, h, { swiatlo: 0.6 });
    for (let i = 0; i < 10; i++) { // menu: kartki ze zdjęciami
      const x = 18 + i * 49, y = 34;
      p.farba('s', 0.3).wypelnij(x, y, 42, 46);
      p.farba('a', 0.5 + 0.4 * los()).wypelnij(x + 4, y + 4, 34, 22);
      p.farba('t', 0.9).grubosc(1.2).prost(x, y, 42, 46, 0.2);
      p.farba('t', 0.7).linia(x + 5, y + 34, x + 30, y + 34, 0.1);
    }
    p.farba('t', 1).grubosc(1.6);
    for (let x = 70; x < 230; x += 32) { // pieczone kaczki na hakach
      p.linia(x, 90, x, 104, 0.2);
      p.farba('a', 0.45).kolo(x, 122, 12, true).farba('t', 1).kolo(x, 122, 12);
    }
    lada(p, 20, 170, w * 0.62, 70);
    for (let x = 40; x < w * 0.6; x += 56) { // garnki na ladzie
      p.farba('t', 1).grubosc(1.8).prost(x, 146, 40, 24, 0.3);
      p.farba('t', 0.5).linia(x + 8, 140, x + 10, 128, 1.5).linia(x + 26, 140, x + 24, 126, 1.5); // para
    }
    p.farba('t', 1).grubosc(2).prost(w * 0.72, 120, 120, 120); // stolik z krzesłami w głębi
    p.farba('t', 0.8).grubosc(1.6).linia(w * 0.72 + 10, 160, w * 0.72 + 110, 160, 0.4);
  });
  // 2. herbaciarnia (cha chaan teng): stoliki, krzesła, tablice z menu po bokach, zegar
  kafel('herbaciarnia', ...F(1), FRONT_W, FRONT_H, (p, w, h, los) => {
    tloWnetrza(p, w, h, { swiatlo: 0.55 });
    for (const x of [16, w - 76]) plakat(p, x, 34, 60, 110, los);
    p.farba('t', 1).grubosc(1.6).kolo(w / 2, 56, 16).linia(w / 2, 56, w / 2, 46, 0.1).linia(w / 2, 56, w / 2 + 9, 58, 0.1);
    for (let i = 0; i < 4; i++) { // stoliki z krzesłami
      const x = 70 + i * 100;
      p.farba('t', 1).grubosc(2).linia(x, 170, x + 70, 170, 0.4).linia(x + 35, 170, x + 35, 238, 0.3);
      p.farba('a', 0.35).wypelnij(x - 2, 164, 74, 6);
      for (const sx of [x - 14, x + 72]) p.farba('t', 0.9).grubosc(1.6).prost(sx, 186, 14, 52, 0.3);
    }
    p.farba('t', 0.5).kreskuj(0, 240, w, 32, 12);
  });
  // 3. sklep (sklepik spożywczy): regały, lodówka z napojami, stosy pudeł
  kafel('sklep', ...F(2), FRONT_W, FRONT_H, (p, w, h, los) => {
    tloWnetrza(p, w, h, { swiatlo: 0.6, plytki: false });
    regal(p, 14, 30, 190, 210, los, 6, 0.5);
    lodowkaRys(p, 214, 40, 82, 200, los);
    regal(p, 306, 30, 190, 210, los, 6, 0.5);
    p.farba('t', 1).grubosc(1.8).prost(150, 200, 60, 40).prost(160, 170, 44, 30); // kartony
  });
  // 4. apteka i kosmetyki: drobne pudełka na regałach, krzyż, plakat
  kafel('apteka', ...F(3), FRONT_W, FRONT_H, (p, w, h, los) => {
    tloWnetrza(p, w, h, { swiatlo: 0.7, plytki: false });
    regal(p, 14, 30, 150, 150, los, 6, 0.3);
    regal(p, 348, 30, 150, 150, los, 6, 0.3);
    p.farba('a', 0.85).wypelnij(w / 2 - 12, 40, 24, 64).wypelnij(w / 2 - 32, 60, 64, 24); // krzyż
    p.farba('t', 1).grubosc(1.6).prost(w / 2 - 32, 40, 64, 64);
    plakat(p, 190, 120, 130, 50, los);
    lada(p, 20, 190, w - 40, 50);
    p.farba('s', 0.3).wypelnij(24, 194, w - 48, 8);
  });
  // 5. złoto i zegarki: jasne gabloty, czerwona ściana z kołami (monety), lustra
  kafel('zloto', ...F(4), FRONT_W, FRONT_H, (p, w, h) => {
    tloWnetrza(p, w, h, { swiatlo: 0.85, plytki: false });
    p.farba('a', 0.35).wypelnij(0, 30, w, 70);
    for (let x = 40; x < w; x += 72) p.farba('t', 0.9).grubosc(1.6).kolo(x, 65, 22).kolo(x, 65, 14);
    for (let i = 0; i < 4; i++) { // gabloty
      const x = 14 + i * 124;
      p.farba('s', 0.3).wypelnij(x, 130, 112, 70);
      p.farba('t', 1).grubosc(2).prost(x, 130, 112, 110);
      p.farba('t', 0.6).grubosc(1).linia(x, 200, x + 112, 200, 0.2);
      for (let k = 0; k < 4; k++) p.farba('a', 0.8).grubosc(1.4).kolo(x + 18 + k * 26, 160, 9);
    }
  });
  // 6. owoce i warzywa: skrzynki z owocami, wiszące żarówki, ceny na kartonikach
  kafel('owoce', ...F(5), FRONT_W, FRONT_H, (p, w, h, los) => {
    tloWnetrza(p, w, h, { swiatlo: 0.5, plytki: false });
    p.farba('t', 1).grubosc(1.4);
    for (let x = 40; x < w; x += 80) { p.linia(x, 0, x, 36, 0.2); p.farba('s', 0.6).kolo(x, 44, 8, true).farba('t', 1).kolo(x, 44, 8); }
    for (let rz = 0; rz < 3; rz++) for (let i = 0; i < 6; i++) { // piramida skrzynek
      const x = 12 + i * 82 + rz * 8, y = 110 + rz * 52;
      p.farba('t', 1).grubosc(1.8).prost(x, y, 74, 46);
      for (let k = 0; k < 5; k++) p.farba('a', 0.75).kolo(x + 10 + k * 13, y + 10, 6, true).farba('t', 0.8).grubosc(1).kolo(x + 10 + k * 13, y + 10, 6);
      if (los() < 0.4) p.farba('s', 0.3).wypelnij(x + 20, y - 12, 30, 14).farba('t', 0.9).prost(x + 20, y - 12, 30, 14, 0.2);
    }
  });
  // 7. telefony: plakaty z telefonami, gablota, telefony na ladzie
  kafel('telefony', ...F(6), FRONT_W, FRONT_H, (p, w, h) => {
    tloWnetrza(p, w, h, { swiatlo: 0.75, plytki: false });
    for (let i = 0; i < 4; i++) { // plakaty z telefonami
      const x = 18 + i * 124;
      p.farba('a', 0.5).wypelnij(x, 30, 110, 90);
      p.farba('t', 1).grubosc(1.6).prost(x, 30, 110, 90).prost(x + 38, 42, 34, 66);
      p.farba('s', 0.5).wypelnij(x + 42, 48, 26, 52);
    }
    lada(p, 20, 170, w - 40, 70);
    for (let x = 40; x < w - 60; x += 40) p.farba('t', 1).grubosc(1.4).prost(x, 150, 18, 30); // telefony na ladzie
  });
  // 8. piekarnia: tace z bułkami w gablocie
  kafel('piekarnia', ...F(7), FRONT_W, FRONT_H, (p, w, h) => {
    tloWnetrza(p, w, h, { swiatlo: 0.7 });
    for (let rz = 0; rz < 3; rz++) {
      const y = 60 + rz * 56;
      p.farba('t', 1).grubosc(1.8).linia(14, y + 40, w - 14, y + 40, 0.3);
      for (let x = 24; x < w - 30; x += 30) p.farba('a', 0.5).kolo(x, y + 30, 11, true).farba('t', 0.9).grubosc(1.2).kolo(x, y + 30, 11);
    }
    p.farba('t', 1).grubosc(2.2).prost(10, 50, w - 20, 182);
  });
  // 9. pralnia: pralki w dwóch piętrach, drążek z ubraniami w foliach, lada
  kafel('pralnia', ...F(8), FRONT_W, FRONT_H, (p, w, h, los) => {
    tloWnetrza(p, w, h, { swiatlo: 0.65 });
    for (let rz = 0; rz < 2; rz++) for (let i = 0; i < 3; i++) {
      const x = 14 + i * 74, y = 64 + rz * 88;
      p.farba('t', 1).grubosc(2).prost(x, y, 66, 82);
      p.farba('s', 0.35).kolo(x + 33, y + 46, 22, true).farba('t', 1).grubosc(1.6).kolo(x + 33, y + 46, 22).kolo(x + 33, y + 46, 14);
      p.farba('a', 0.6).wypelnij(x + 6, y + 8, 20, 8);
    }
    p.farba('t', 1).grubosc(2).linia(250, 40, w - 14, 40, 0.3);
    for (let x = 262; x < w - 30; x += 22 + los() * 8) {
      const hh = 70 + los() * 70;
      p.farba('t', 0.9).grubosc(1.2).linia(x + 9, 40, x + 9, 50, 0.1);
      if (los() < 0.65) p.farba('a', 0.35 + los() * 0.45).wypelnij(x, 50, 18, hh);
      p.farba('t', 0.9).grubosc(1.2).prost(x, 50, 18, hh, 0.3);
    }
    lada(p, 250, 206, w - 264, 36);
  });
  // 10. fryzjer: lustra z półkami, fotele, kafelki na podłodze
  kafel('fryzjer', ...F(9), FRONT_W, FRONT_H, (p, w, h) => {
    tloWnetrza(p, w, h, { swiatlo: 0.7, plytki: false });
    for (let i = 0; i < 3; i++) {
      const x = 30 + i * 158;
      p.farba('s', 0.45).wypelnij(x, 40, 100, 86);
      p.farba('t', 1).grubosc(2).prost(x, 40, 100, 86);
      p.farba('t', 0.45).grubosc(1).linia(x + 14, 50, x + 40, 76, 0.2).linia(x + 26, 50, x + 62, 86, 0.2); // odblask
      p.farba('t', 0.9).grubosc(1.4).prost(x + 8, 130, 84, 8, 0.2); // półka
      for (let k = 0; k < 4; k++) p.farba('a', 0.7).wypelnij(x + 14 + k * 18, 118, 8, 12); // butelki
      p.farba('a', 0.55).wypelnij(x + 22, 176, 56, 30); // fotel
      p.farba('t', 1).grubosc(2).prost(x + 22, 152, 56, 54).linia(x + 50, 206, x + 50, 236, 0.2).linia(x + 30, 238, x + 70, 238, 0.2);
    }
    p.farba('t', 0.4).grubosc(1);
    for (let x = 0; x < w; x += 24) p.linia(x, 244, x + 12, 272, 0.2);
  });
  // 11. buty: ściana z ukośnymi półkami i butami, ławeczka, stos pudełek
  kafel('buty', ...F(10), FRONT_W, FRONT_H, (p, w, h, los) => {
    tloWnetrza(p, w, h, { swiatlo: 0.65, plytki: false });
    for (let rz = 0; rz < 5; rz++) {
      const y = 40 + rz * 34;
      p.farba('t', 0.9).grubosc(1.6).linia(14, y + 24, w - 14, y + 18, 0.3);
      for (let x = 22; x < w - 44; x += 40 + los() * 10) {
        if (los() < 0.6) p.farba('a', 0.45 + los() * 0.45).wypelnij(x + 2, y + 8, 26, 12);
        p.farba('t', 1).grubosc(1.4).linia(x, y + 20, x + 30, y + 20, 0.2).linia(x, y + 20, x + 2, y + 6, 0.3)
          .linia(x + 2, y + 6, x + 14, y + 10, 0.3).linia(x + 14, y + 10, x + 30, y + 16, 0.3);
      }
    }
    p.farba('t', 1).grubosc(2).prost(150, 222, 150, 16).linia(160, 238, 160, 262, 0.2).linia(290, 238, 290, 262, 0.2);
    for (let i = 0; i < 4; i++) p.farba('t', 1).grubosc(1.6).prost(380 - i * 3, 248 - i * 20, 72, 20, 0.3);
  });
  // 12. zabawki: wiszące piłki, regały z kolorowymi pudełkami, pluszak
  kafel('zabawki', ...F(11), FRONT_W, FRONT_H, (p, w, h, los) => {
    tloWnetrza(p, w, h, { swiatlo: 0.7, plytki: false });
    for (let x = 34; x < w; x += 64) {
      const y = 34 + los() * 18;
      p.farba('t', 0.8).grubosc(1).linia(x, 0, x, y - 12, 0.2);
      p.farba('a', 0.7).kolo(x, y, 12, true).farba('t', 1).grubosc(1.4).kolo(x, y, 12);
    }
    for (let rz = 0; rz < 3; rz++) {
      const y = 126 + rz * 46;
      for (let x = 14; x < w - 110; x += 40 + los() * 18) {
        const hh = 22 + los() * 18, ww = 30 + los() * 12;
        if (los() < 0.75) p.farba('a', 0.45 + los() * 0.45).wypelnij(x, y - hh, ww, hh);
        p.farba('t', 1).grubosc(1.3).prost(x, y - hh, ww, hh, 0.3);
      }
      p.farba('t', 0.9).grubosc(1.6).linia(10, y, w - 100, y, 0.3);
    }
    p.farba('a', 0.5).kolo(w - 52, 226, 22, true).kolo(w - 52, 192, 15, true);
    p.farba('t', 1).grubosc(1.8).kolo(w - 52, 226, 22).kolo(w - 52, 192, 15).kolo(w - 64, 180, 5).kolo(w - 40, 180, 5);
  });
  // 13-15. rolety: graffiti (bez liter i nicków: bąble, strzałka, gwiazdki), naklejki i ogłoszenia, numer
  kafel('roleta-graffiti', ...F(12), FRONT_W, FRONT_H, (p, w, h, los) => {
    blacha(p, w, 0, h);
    p.farba('t', 1).grubosc(2.4).linia(0, h - 10, w, h - 10, 0.4);
    const g = p.g;
    for (let i = 0; i < 4; i++) {
      const cx = 66 + i * 112 + p.r(14), cy = 140 + p.r(26), r = 30 + los() * 14;
      g.beginPath();
      for (let k = 0; k <= 16; k++) {
        const a = (k / 16) * Math.PI * 2, rr = r * (0.78 + 0.3 * Math.sin(a * 3 + i * 1.7));
        const x = cx + Math.cos(a) * rr * 1.35, y = cy + Math.sin(a) * rr;
        k ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.closePath();
      p.farba('a', 0.55 + los() * 0.35);
      g.fill();
      p.farba('t', 1).grubosc(3);
      g.stroke();
      p.farba('a', 0.6).grubosc(2.5).linia(cx + p.r(18), cy + r * 0.8, cx + p.r(18), cy + r + 16 + los() * 34, 0.3); // zaciek
    }
    p.farba('t', 0.9).grubosc(3).linia(40, 62, 220, 48, 1).linia(220, 48, 202, 36, 0.3).linia(220, 48, 204, 62, 0.3);
    for (let i = 0; i < 3; i++) {
      const x = 290 + los() * 190, y = 40 + los() * 40;
      p.farba('a', 0.85).grubosc(2);
      for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 4; p.linia(x - Math.cos(a) * 10, y - Math.sin(a) * 10, x + Math.cos(a) * 10, y + Math.sin(a) * 10, 0.2); }
    }
    klodka(p, w / 2, h - 30);
  });
  kafel('roleta-naklejki', ...F(13), FRONT_W, FRONT_H, (p, w, h, los) => {
    blacha(p, w, 0, h);
    p.farba('t', 1).grubosc(2.4).linia(0, h - 10, w, h - 10, 0.4);
    for (let i = 0; i < 16; i++) {
      const ww = 24 + los() * 46, hh = 18 + los() * 40, x = 10 + los() * (w - ww - 20), y = 14 + los() * (h - hh - 60);
      p.farba('s', 0.25).wypelnij(x, y, ww, hh);
      if (los() < 0.6) p.farba('a', 0.35 + los() * 0.45).wypelnij(x, y, ww, hh * (0.3 + los() * 0.4));
      p.farba('t', 0.9).grubosc(1.1).prost(x, y, ww, hh, 0.3);
      for (let yy = y + hh * 0.6; yy < y + hh - 4; yy += 5) p.farba('t', 0.5).grubosc(0.8).linia(x + 3, yy, x + 3 + (ww - 6) * (0.4 + los() * 0.6), yy, 0.1);
    }
    klodka(p, w * 0.3, h - 30);
    klodka(p, w * 0.7, h - 30);
  });
  kafel('roleta-numery', ...F(14), FRONT_W, FRONT_H, (p, w, h, los) => {
    blacha(p, w, 0, h);
    p.farba('a', 0.55).wypelnij(0, h - 52, w, 24); // pas koloru u dołu
    p.farba('t', 1).grubosc(2.4).linia(0, h - 10, w, h - 10, 0.4);
    p.farba('t', 0.85).tekst(String(10 + Math.floor(los() * 80)), w * 0.32, 112, 128);
    p.farba('a', 0.8).tekst(String(2 + Math.floor(los() * 7)), w * 0.74, 92, 76);
    p.farba('t', 0.7).grubosc(1.6).prost(w * 0.6, 150, 120, 46, 0.4); // tabliczka z cyframi kreskami
    for (let k = 0; k < 3; k++) p.farba('t', 0.6).grubosc(1).linia(w * 0.6 + 10, 162 + k * 10, w * 0.6 + 104, 162 + k * 10, 0.2);
    klodka(p, w / 2, h - 30);
  });
  // 16-17. półrolety: do połowy (pod nią światło i towar) i nisko (wąski pas światła, pudła)
  kafel('polroleta-pol', ...F(15), FRONT_W, FRONT_H, (p, w, h, los) => {
    p.farba('s', 0.6).wypelnij(0, h * 0.5, w, h * 0.5);
    regal(p, 20, h * 0.5, w - 40, h * 0.5 - 4, los, 3, 0.5);
    blacha(p, w, 0, h * 0.5);
    p.farba('t', 1).grubosc(2.6).linia(0, h * 0.5, w, h * 0.5, 0.3);
  });
  kafel('polroleta-nisko', ...F(16), FRONT_W, FRONT_H, (p, w, h, los) => {
    p.farba('s', 0.6).wypelnij(0, h * 0.74, w, h * 0.26);
    for (let x = 24; x < w - 50; x += 64 + los() * 40) {
      if (los() < 0.5) p.farba('a', 0.5).wypelnij(x, h - 36, 44, 30);
      p.farba('t', 1).grubosc(1.6).prost(x, h - 36, 44, 30, 0.3);
    }
    blacha(p, w, 0, h * 0.74);
    p.farba('a', 0.5).wypelnij(w * 0.62, 50, 60, 40);
    p.farba('t', 0.9).grubosc(1.2).prost(w * 0.62, 50, 60, 40, 0.3);
    p.farba('t', 1).grubosc(2.6).linia(0, h * 0.74, w, h * 0.74, 0.3);
  });
  // wejście do budynku (kafel 1,8 m): krata, skrzynki na listy, schody, lampka
  kafel('wejscie', ...F(17), 210, FRONT_H, (p, w, h) => {
    p.farba('s', 0.35).wypelnij(0, 0, w, h);
    p.farba('t', 0.6).kreskuj(0, 0, w, h, 14);
    for (let i = 0; i < 6; i++) p.farba('t', 1).grubosc(1.8).linia(20, h - 20 - i * 26, w - 20, h - 40 - i * 26, 0.3); // schody
    for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) p.farba('t', 1).grubosc(1.2).prost(14 + k * 26, 60 + i * 22, 22, 18, 0.2); // skrzynki
    p.farba('s', 0.8).kolo(w / 2, 24, 7, true);
    p.farba('t', 1).grubosc(2);
    for (let x = 8; x < w; x += 18) p.linia(x, 0, x, h, 0.2); // krata
  });
  // napisy kasetonów (256 x 76) w trzech stylach na zmianę: 0 kredka (kolor szyldu kreskowany, napis tuszem),
  // 1 kolorowy napis na papierze, 2 kolorowy napis na tuszu
  // (tabliczki wejść do budynków: dwie w miejscu jednego napisu)
  const napisy = [...new Set(Object.entries(RODZAJE).filter(([n]) => n !== 'wejscie').flatMap(([, r]) => r.napisy))];
  const tabliczki = RODZAJE.wejscie.napisy;
  if (napisy.length + Math.ceil(tabliczki.length / 2) > 64) throw new Error('partery: za duzo napisow na atlas'); // bez polskich liter: tekst w kodzie strony
  const miejsce = (i) => [(i % 8) * NAPIS_W, NAPIS_Y + Math.floor(i / 8) * (NAPIS_H + 4)];
  [...napisy.map((n, i) => [n, ...miejsce(i), NAPIS_H]),
    ...tabliczki.map((n, j) => { const [x, y] = miejsce(napisy.length + (j >> 1)); return [n, x, y + (j % 2) * (NAPIS_H / 2 + 2), NAPIS_H / 2 - 2]; }),
  ].forEach(([napis, x, y, wys], i) => {
    const styl = i % 3;
    STYL_NAPISU.set(napis, styl);
    kafel('napis:' + napis, x, y, NAPIS_W, wys, (p, w, h) => {
      const px = Math.min(h * 0.68, 212 / napis.length);
      if (styl === 0) {
        p.farba('a', 0.38).wypelnij(0, 0, w, h);
        p.farba('a', 0.35).grubosc(2).kreskuj(0, 0, w, h, 9);
        p.farba('t', 1).tekst(napis, w / 2, h * 0.46, px);
      } else if (styl === 1) {
        p.farba('a', 1).tekst(napis, w / 2, h * 0.46, px);
        p.farba('t', 0.7).grubosc(1.2).linia(w / 2 - 80, h - 5, w / 2 + 80, h - 5, 0.3);
      } else {
        p.farba('t', 0.85).wypelnij(0, 0, w, h);
        // napis zastępuje tusz kolorem szyldu (source-over); farba('a') dodaje kanały, więc tusz zostałby pod napisem
        p.g.globalCompositeOperation = 'source-over';
        p.g.fillStyle = 'rgb(0,240,0)';
        p.tekst(napis, w / 2, h * 0.46, px);
      }
    });
  });
  // drobne kafle (obok wejścia w piątym wierszu wnętrz): markizy, rzeczy na chodniku, tła kasetonów, pusty papier
  const yd = 4 * FRONT_H + 8;
  kafel('markiza-pasy', 740, yd, 256, 64, (p, w, h) => {
    for (let x = 0; x < w; x += 32) p.farba('a', 0.6).wypelnij(x, 0, 16, h);
    p.farba('t', 1).grubosc(2).linia(0, h - 4, w, h - 4, 0.3);
  });
  kafel('markiza-waskie', 740, yd + 72, 256, 64, (p, w, h) => {
    for (let x = 0; x < w; x += 14) p.farba('a', 0.5).wypelnij(x, 0, 7, h);
    p.farba('t', 0.6).grubosc(1);
    for (let x = 7; x < w; x += 28) p.linia(x, 0, x, h, 0.2);
    p.farba('t', 1).grubosc(2).linia(0, h - 4, w, h - 4, 0.3);
  });
  kafel('markiza-gladka', 740, yd + 144, 256, 64, (p, w, h) => {
    p.farba('a', 0.55).wypelnij(0, 0, w, h - 14);
    p.farba('t', 1).grubosc(1.6);
    for (let x = 0; x < w; x += 20) { p.g.beginPath(); p.g.arc(x + 10, h - 14, 10, 0, Math.PI); p.g.stroke(); } // ząbki
    p.farba('t', 0.5).grubosc(1).linia(0, 12, w, 12, 0.3);
  });
  kafel('lodowka', 1004, yd, 96, 192, (p, w, h, los) => lodowkaRys(p, 2, 2, w - 4, h - 4, los));
  kafel('skrzynka', 1108, yd, 128, 64, (p, w, h) => {
    p.farba('t', 1).grubosc(2).prost(2, 2, w - 4, h - 4);
    for (let k = 0; k < 6; k++) p.farba('a', 0.8).kolo(14 + k * 20, 18, 8, true).farba('t', 0.8).grubosc(1).kolo(14 + k * 20, 18, 8);
  });
  kafel('tablica', 1108, yd + 72, 96, 128, (p, w, h, los) => {
    p.farba('t', 1).grubosc(2).prost(4, 4, w - 8, h - 8);
    p.farba('a', 0.7).tekst('餐', w / 2, 26, 26);
    for (let y = 50; y < h - 12; y += 10) p.farba('t', 0.6).grubosc(1).linia(12, y, 12 + (w - 24) * (0.5 + los() * 0.5), y, 0.2);
  });
  kafel('stojak', 1244, yd, 128, 160, (p, w, h, los) => { // stojak z towarem na dwóch drążkach
    p.farba('t', 1).grubosc(2.2).linia(6, 4, 6, h - 2, 0.3).linia(w - 6, 4, w - 6, h - 2, 0.3).linia(6, 6, w - 6, 6, 0.3).linia(6, 84, w - 6, 84, 0.3);
    for (const y of [8, 86]) for (let x = 12; x < w - 22; x += 16 + los() * 6) {
      const hh = 34 + los() * 30;
      if (los() < 0.7) p.farba('a', 0.4 + los() * 0.5).wypelnij(x, y + 4, 12, hh);
      p.farba('t', 0.9).grubosc(1.1).prost(x, y + 4, 12, hh, 0.3);
    }
  });
  kafel('zamrazarka', 1380, yd, 128, 64, (p, w, h) => {
    p.farba('s', 0.5).wypelnij(2, 2, w - 4, h - 4);
    p.farba('t', 1).grubosc(2).prost(2, 2, w - 4, h - 4);
    p.farba('a', 0.75).wypelnij(8, 12, w - 16, 12);
    p.farba('t', 0.6).grubosc(1).linia(8, 36, w - 8, 36, 0.2);
  });
  kafel('doniczki', 1380, yd + 72, 128, 96, (p, w, h, los) => { // doniczka z rośliną
    p.farba('t', 1).grubosc(2).linia(30, 52, 98, 52, 0.3).linia(30, 52, 40, h - 4, 0.3).linia(98, 52, 88, h - 4, 0.3).linia(40, h - 4, 88, h - 4, 0.3);
    p.farba('a', 0.75).grubosc(3);
    for (let k = 0; k < 7; k++) p.linia(64, 52, 64 + (los() - 0.5) * 100, 4 + los() * 30, 2);
  });
  kafel('slupek', 1756, yd, 32, 128, (p, w, h) => { // słupek fryzjera w ukośne pasy
    p.farba('s', 0.5).wypelnij(0, 0, w, h);
    p.farba('a', 0.85).grubosc(6);
    for (let y = -w; y < h; y += 22) p.linia(0, y + w, w, y, 0.2);
    p.farba('t', 1).grubosc(2).prost(1, 1, w - 2, h - 2, 0.2);
  });
  kafel('pudlo', 1556, yd, 96, 64, (p, w, h) => { // karton z taśmą
    p.farba('t', 1).grubosc(2).prost(2, 2, w - 4, h - 4);
    p.farba('t', 0.6).grubosc(3).linia(w / 2, 2, w / 2, h - 2, 0.2);
    p.farba('a', 0.6).wypelnij(12, 18, 24, 18);
  });
  kafel('kaseton-0', 1520, 4 * FRONT_H + 184, 512, 76, (p, w, h) => { // tło kasetonu w stylu kredki (4,4 m)
    p.farba('a', 0.38).wypelnij(0, 0, w, h);
    p.farba('a', 0.35).grubosc(2).kreskuj(0, 0, w, h, 9);
  });
  kafel('kaseton-2', 1660, yd, 32, 32, (p, w, h) => p.farba('t', 0.85).wypelnij(0, 0, w, h)); // tło kasetonu z tuszu
  kafel('papier', 1700, yd + 4, 48, 48, () => {}); // z odstępem: dalsze mipmapy nie łapią sąsiada
}

function narysujAtlas(skala) {
  zdefiniujKafle();
  const c = document.createElement('canvas');
  c.width = Math.round(ATLAS_W * skala);
  c.height = Math.round(ATLAS_H * skala);
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  let ziarno = 37;
  for (const k of KAFLE.values()) {
    g.save();
    g.scale(skala, skala);
    g.translate(k.x, k.y);
    g.beginPath();
    g.rect(0, 0, k.w, k.h);
    g.clip();
    const los = losowe(ziarno++ * 7919);
    g.lineWidth = 1.5;
    k.rysuj(new Pioro(g, los), k.w, k.h, los);
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}
// prostokąt kafla w UV (v w górę, płótno w dół); [u0, u1] wycinek szerokości kafla (0..1), u0 > u1: odbity
function uv(nazwa, u0 = 0, u1 = 1) {
  const k = KAFLE.get(nazwa);
  const x0 = (k.x + u0 * k.w) / ATLAS_W, x1 = (k.x + u1 * k.w) / ATLAS_W;
  return [x0, 1 - (k.y + k.h) / ATLAS_H, x1, 1 - k.y / ATLAS_H];
}

// ---------------------------------------------------------------------------------------------------------------
// GEOMETRIA: czworokąty z atrybutami dla shadera. aLok: położenie w ścianie (0..1) do obrysu; aInfo: x kolor
// szyldu (indeks odcienia), y wnętrze (1: papier oświetlonego wnętrza, 0: papier ulicy), z obrys (0 tak, 1 bez).
class Budowa {
  constructor() { this.p = []; this.uv = []; this.lok = []; this.info = []; this.idx = []; }
  quad(a, b, c, d, rect, { odcien = 0, wnetrze = 0, obrys = 0 } = {}) {
    const [u0, v0, u1, v1] = rect;
    const i0 = this.p.length / 3;
    for (const [pt, u, v, l0, l1] of [[a, u0, v0, 0, 0], [b, u1, v0, 1, 0], [c, u1, v1, 1, 1], [d, u0, v1, 0, 1]]) {
      this.p.push(...pt); this.uv.push(u, v); this.lok.push(l0, l1); this.info.push(odcien, wnetrze, obrys);
    }
    this.idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  }
  geometria() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aLok', new THREE.Float32BufferAttribute(this.lok, 2));
    g.setAttribute('aInfo', new THREE.Float32BufferAttribute(this.info, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

// Układ fasady: s wzdłuż (od a do b), w ku ulicy, y w górę; punkt świata z (s, y, w).
function uklad(o) {
  const [ax, az] = o.a, [bx, bz] = o.b;
  const dl = Math.hypot(bx - ax, bz - az);
  const tx = (bx - ax) / dl, tz = (bz - az) / dl;
  const [nx, nz] = o.n;
  return { dl, pkt: (s, y, w) => [ax + tx * s + nx * w, y, az + tz * s + nz * w] };
}
// prostopadłościan w układzie fasady: s0..s1, y0..y1, w0..w1; sciany: kafel przodu (reszta papier)
function pudlo(b, P, [s0, s1], [y0, y1], [w0, w1], { przod = null, opcje = {}, bez = [] } = {}) {
  const pap = uv('papier');
  const sc = {
    przod: [P(s0, y0, w1), P(s1, y0, w1), P(s1, y1, w1), P(s0, y1, w1)],
    gora: [P(s0, y1, w1), P(s1, y1, w1), P(s1, y1, w0), P(s0, y1, w0)],
    dol: [P(s0, y0, w0), P(s1, y0, w0), P(s1, y0, w1), P(s0, y0, w1)],
    lewa: [P(s0, y0, w0), P(s0, y0, w1), P(s0, y1, w1), P(s0, y1, w0)],
    prawa: [P(s1, y0, w1), P(s1, y0, w0), P(s1, y1, w0), P(s1, y1, w1)],
  };
  for (const [nazwa, rogi] of Object.entries(sc)) {
    if (bez.includes(nazwa)) continue;
    b.quad(...rogi, nazwa === 'przod' && przod ? przod : pap, opcje);
  }
}

// Rzeczy na chodniku przed sklepem (do 1,1 m od frontu): lodówka, zamrażarka, skrzynki, pudła, stołki, tablica
// z menu, stojak z towarem, doniczki, słupek fryzjera. Liczba i strona (przy lewym albo prawym filarze) z losu.
function chodnik(b, P, typ, s0, s1, los, odcien) {
  if (!typ || s1 - s0 < 2.2) return;
  const y = PODLOGA;
  const lewo = los() < 0.5;
  const x = lewo ? s0 + 0.35 : s1 - 1.15; // przy jednym z filarów
  const opcje = { odcien };
  if (typ === 'lodowka') pudlo(b, P, [x, x + 0.8], [y, y + 1.9], [0.05, 0.75], { przod: uv('lodowka'), opcje: { odcien, wnetrze: 1 } });
  else if (typ === 'zamrazarka') pudlo(b, P, [x - 0.1, x + 1.0], [y, y + 0.85], [0.1, 0.72], { przod: uv('zamrazarka'), opcje });
  else if (typ === 'skrzynki') {
    const n = 2 + Math.floor(los() * 2), x0 = lewo ? s0 + 0.3 : s1 - 0.3 - n * 0.75;
    for (let i = 0; i < n; i++) pudlo(b, P, [x0 + i * 0.75, x0 + 0.65 + i * 0.75], [y, y + 0.32 + ((i + n) % 2) * 0.3], [0.1, 0.65], { przod: uv('skrzynka'), opcje });
  } else if (typ === 'pudla') {
    const wys = 1 + Math.floor(los() * 3);
    for (let i = 0; i < wys; i++) pudlo(b, P, [x + i * 0.03, x + 0.6 - i * 0.03], [y + i * 0.42, y + (i + 1) * 0.42], [0.08 + i * 0.02, 0.53 - i * 0.02], { przod: uv('pudlo'), opcje });
    if (los() < 0.5) pudlo(b, P, [x + 0.65, x + 1.05], [y, y + 0.32], [0.1, 0.45], { przod: uv('pudlo'), opcje });
  } else if (typ === 'stolki') {
    const n = 2 + Math.floor(los() * 3);
    for (let i = 0; i < n; i++) pudlo(b, P, [x - 0.2 + i * 0.42, x + 0.14 + i * 0.42], [y, y + 0.45 + 0.21 * (i % 2)], [0.15, 0.49], { opcje });
  } else if (typ === 'tablica') {
    pudlo(b, P, [x + 0.2, x + 0.8], [y, y + 0.95], [0.55, 0.62], { przod: uv('tablica'), opcje });
  } else if (typ === 'stojak') {
    pudlo(b, P, [x, x + 0.9], [y, y + 1.5], [0.45, 0.52], { przod: uv('stojak'), opcje });
  } else if (typ === 'doniczki') {
    const n = 2 + Math.floor(los() * 2);
    for (let i = 0; i < n; i++) pudlo(b, P, [x + i * 0.4, x + 0.34 + i * 0.4], [y, y + 0.4 + 0.2 * (i % 2)], [0.12, 0.42], { przod: uv('doniczki'), opcje });
  } else if (typ === 'slupek') {
    const xs = lewo ? s0 + 0.08 : s1 - 0.26;
    pudlo(b, P, [xs, xs + 0.18], [y + 0.9, y + 2.05], [0.04, 0.22], { przod: uv('slupek'), opcje });
  }
}

// Jeden sklep między filarami s0..s1 (filar po lewej w s0 - FILAR .. s0).
function sklep(b, P, s, los) {
  const { rodzaj, napis, odcien, s0, s1, markiza } = s;
  const szer = s1 - s0;
  const sciana = { odcien };
  // otwór: kafel wnętrza (wycinek kafla o szerokości sklepu), tuż przed frontem modelu; układ w lustrze: odbity
  const pas = rodzaj === 'wejscie' ? Math.min(1, szer / 1.8) : Math.min(1, szer / SZEROKOSC_KAFLA);
  const u0 = 0.5 - pas / 2 + (los() - 0.5) * (1 - pas) * 0.8;
  const lustro = /lustro$/.test(s.uklad);
  const okno = uv(kafelWnetrza(rodzaj, s.uklad), lustro ? u0 + pas : u0, lustro ? u0 : u0 + pas);
  b.quad(P(s0, PODLOGA, 0.03), P(s1, PODLOGA, 0.03), P(s1, PODLOGA + OTWOR, 0.03), P(s0, PODLOGA + OTWOR, 0.03), okno, { odcien, wnetrze: rodzaj === 'roleta' ? 0 : 1 });
  // próg i rama otworu
  pudlo(b, P, [s0, s1], [PODLOGA, PODLOGA + 0.08], [0.03, 0.12], { bez: ['dol'] });
  // kaseton z napisem: wystaje 0,32 m, na wejściu mniejsza tabliczka
  if (rodzaj === 'wejscie') {
    const k = Math.min(szer - 0.2, 1.4);
    const sm = (s0 + s1) / 2;
    pudlo(b, P, [sm - k / 2, sm + k / 2], [PODLOGA + OTWOR + 0.12, PODLOGA + OTWOR + 0.42], [0.03, 0.08], { przod: uv('napis:' + napis), opcje: sciana, bez: ['dol'] });
  } else {
    // bryła kasetonu z tłem w stylu napisu, na niej (5 mm przed) sam napis na środku
    const styl = STYL_NAPISU.get(napis);
    const tlo = styl === 0 ? uv('kaseton-0', 0, Math.min(1, szer / SZEROKOSC_KAFLA)) : styl === 2 ? uv('kaseton-2') : uv('papier');
    const y0 = PODLOGA + OTWOR, y1 = PODLOGA + GORA - 0.04;
    pudlo(b, P, [s0 + 0.04, s1 - 0.04], [y0, y1], [0.03, 0.34], { przod: tlo, opcje: sciana });
    const sm = (s0 + s1) / 2, k = Math.min(szer - 0.14, NAPIS_SZER) / 2;
    b.quad(P(sm - k, y0, 0.345), P(sm + k, y0, 0.345), P(sm + k, y1, 0.345), P(sm - k, y1, 0.345), uv('napis:' + napis), { odcien, obrys: 1 });
  }
  // markiza: pochyły pas w kolorze szyldu pod kasetonem, w jednym z trzech wzorów
  if (markiza) {
    const yG = PODLOGA + OTWOR - 0.02, yD = yG - 0.32;
    b.quad(P(s0 + 0.05, yD, 1.25), P(s1 - 0.05, yD, 1.25), P(s1 - 0.05, yG, 0.34), P(s0 + 0.05, yG, 0.34), uv('markiza-' + markiza, 0, Math.max(0.2, Math.min(1, szer / 4))), sciana);
    b.quad(P(s0 + 0.05, yD - 0.16, 1.25), P(s1 - 0.05, yD - 0.16, 1.25), P(s1 - 0.05, yD, 1.25), P(s0 + 0.05, yD, 1.25), uv('papier'), sciana); // falbanka
  }
  chodnik(b, P, s.chodnik, s0, s1, los, odcien);
}

// Punkt startowy kamery (src/main.js, KameraNaRogu) i kadr startowy: sklepy widoczne z niego w jednym kadrze mają być
// różne (zgłoszenie #64).
const OKO = [1.0, -1.5];
const YAW_STARTU = 2.2;
const KAT_KADRU = (100 * Math.PI) / 180; // szerokość kadru 1440x900 przy fov 68 to ok. 94 stopnie
const ZASIEG_WIDOKU = 62;
const ZASIEG_DODATKOWYCH = 95; // sklepy przed bryłami CSDI z src/budynki.js (#104)
const JEDZENIE = ['jadlodajnia', 'herbaciarnia', 'piekarnia']; // para z kuchni (src/para.js)
const CICHE = ['roleta', 'polroleta'];
const roznicaKata = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// Podział odcinków na sklepy i przydział, co gdzie stoi.
// 1. Podział: szerokość 2,6 do 4,4 m, czasem wąskie wejście do budynku (nie dwa obok siebie). Odcinki „cicho” (budynek
//    z witrynami projektów): tylko rolety i półrolety, szare, żeby witryny projektów zostały najmocniejszym miejscem.
// 2. Przydział od sklepów najbliższych punktu startowego: każda cecha (rodzaj, układ, kolor, napis, markiza, rzecz na
//    chodniku) z karą za powtórkę wśród już przydzielonych: 100 za sklep widoczny z punktu startowego w tym samym
//    kadrze, do 10 za bliski (do 30 m), 1000 za sąsiada na tej samej fasadzie. Wybór z najmniejszą karą, remisy
//    rozstrzyga los z wagą rodzaju. Sklepy z jedzeniem w kadrze startowym dostają premię, aż będzie ich tam 6 (para z
//    kuchni, src/para.js, potrzebuje tam co najmniej 3 źródeł z dala od szyldów projektów).
function rozplanuj(odcinki, los) {
  const miejsca = [];
  // odcinki dodatkowe (fronty brył CSDI z rysunkiem, src/budynki.js) dzielone i planowane własnym losem, po wszystkich innych:
  // plan reszty makiety i stan wspólnego losu przy budowie sklepów (zbudujPartery) zostają takie jak bez nich
  const losDodatkowych = losowe(20261218);
  let losTeraz = los;
  odcinki.forEach((o, nr) => {
    const { dl, pkt } = uklad(o);
    const los1 = o.dodatkowy ? losDodatkowych : los;
    let s = FILAR + 0.1, poz = 0, poprzednieWejscie = null;
    while (s < dl - FILAR - 1.3) {
      let wejscie = false, szer;
      // (bezWejsc: odcinki dalej niż ok. 80 m, src/budynki.js: wąskiego wejścia z tabliczką stamtąd nie widać)
      if (!o.cicho && !o.bezWejsc && poprzednieWejscie === false && los1() < 0.16) { wejscie = true; szer = 1.5 + los1() * 0.3; }
      else szer = 2.6 + los1() * 1.8;
      if (dl - FILAR - (s + szer) < 1.6) szer = dl - FILAR - s; // reszta odcinka: ten sam sklep szerzej
      // wąska reszta: wejście do budynku (albo mały sklepik, gdy wejście już jest obok); wejście szersze niż 2,2 m: sklep
      if (szer < 2.2 && !poprzednieWejscie && !o.cicho && !o.bezWejsc) wejscie = true;
      else if (wejscie && szer > 2.2) wejscie = false;
      const c = pkt(s + szer / 2, 0, 0);
      const dx = c[0] - OKO[0], dz = c[2] - OKO[1];
      const odl = Math.hypot(dx, dz), kat = Math.atan2(-dx, -dz); // kat jak yaw kamery (src/kamera.js)
      miejsca.push({
        odcinek: nr, dodatkowy: !!o.dodatkowy, poz: poz++, s0: s, s1: s + szer, wejscie, cicho: !!o.cicho, markizy: o.markizy, x: c[0], z: c[2], odl, kat,
        // (odcinek z własnym zasięgiem: fronty brył CSDI dalej niż 62 m, src/budynki.js)
        widac: odl < (o.zasieg || ZASIEG_WIDOKU) && dx * o.n[0] + dz * o.n[1] < 0,
        // widać z zasięgiem sklepów dodatkowych (do 95 m): kary między sklepem dodatkowym a każdym innym
        widacDalej: odl < ZASIEG_DODATKOWYCH && dx * o.n[0] + dz * o.n[1] < 0,
      });
      poprzednieWejscie = wejscie;
      s += szer + FILAR;
    }
  });

  const waga = (a, b) => {
    let w = 0;
    // (para ze sklepem dodatkowym: oba widać do 95 m; pary sklepów reszty makiety jak dotąd, plan reszty bez zmian)
    const [wa, wb] = a.dodatkowy || b.dodatkowy ? [a.widacDalej, b.widacDalej] : [a.widac, b.widac];
    if (wa && wb && roznicaKata(a.kat, b.kat) < KAT_KADRU) w += 100;
    // i po 40 za każdy z ośmiu kierunków patrzenia (co 45 stopni), w którego kadrze są oba: kara rośnie z liczbą
    // wspólnych kadrów, więc rodzaje rozkładają się równiej w każdym z nich
    if (wa && wb) for (let k = 0; k < 8; k++) {
      const yaw = (k * Math.PI) / 4;
      if (roznicaKata(a.kat, yaw) < KAT_KADRU / 2 && roznicaKata(b.kat, yaw) < KAT_KADRU / 2) w += 40;
    }
    const d = Math.hypot(a.x - b.x, a.z - b.z);
    if (d < 30) w += 10 * (1 - d / 30);
    if (a.odcinek === b.odcinek && Math.abs(a.poz - b.poz) === 1) w += 1000;
    return w;
  };
  // wybór z najmniejszą karą; remis rozstrzyga los (wyścig wykładniczy: większa waga częściej wygrywa)
  const wybierz = (opcje, kara, wagaOpcji = () => 1) => {
    let najlepsza = opcje[0], min = Infinity;
    for (const o of opcje) {
      const k = kara(o) + (5 * -Math.log(1 - losTeraz())) / wagaOpcji(o);
      if (k < min) { min = k; najlepsza = o; }
    }
    return najlepsza;
  };
  const gotowe = [];
  for (const m of [...miejsca].sort((a, b) => a.dodatkowy - b.dodatkowy || a.odl - b.odl)) {
    losTeraz = m.dodatkowy ? losDodatkowych : los;
    const obok = gotowe.map((g) => [g, waga(m, g)]).filter(([, w]) => w > 0);
    const kara = (czy) => obok.reduce((s, [g, w]) => s + (czy(g) ? w : 0), 0);
    const wKadrzeStartowym = m.widac && m.odl < 50 && roznicaKata(m.kat, YAW_STARTU) < 0.65;
    const jedzeniaWKadrze = gotowe.filter((g) => g.wKadrzeStartowym && JEDZENIE.includes(g.rodzaj)).length;
    m.wKadrzeStartowym = wKadrzeStartowym;
    // (odcinek z listą bezNapisow: bez napisów wiszących szyldów, które z ulicy widać przed nim; src/budynki.js)
    const napisyRodzaju = (n) => RODZAJE[n].napisy.filter((t) => !odcinki[m.odcinek].bezNapisow?.includes(t));
    m.rodzaj = m.wejscie ? 'wejscie' : wybierz(
      Object.keys(RODZAJE).filter((n) => RODZAJE[n].waga > 0 && (!m.cicho || CICHE.includes(n))),
      // premia za jedzenie w kadrze startowym, dopóki nie ma tam 6 takich sklepów (część odpada przy szyldach projektów);
      // sklepy dodatkowe (do 95 m, w kadrze jest ich więcej): kara także za rodzaj, którego każdy napis już jest obok
      (n) => kara((g) => g.rodzaj === n) - (wKadrzeStartowym && jedzeniaWKadrze < 6 && JEDZENIE.includes(n) ? 400 : 0) +
        (m.dodatkowy && napisyRodzaju(n).length ? Math.min(...napisyRodzaju(n).map((t) => 10 * kara((g) => g.napis === t))) : 0),
      (n) => RODZAJE[n].waga,
    );
    const wzor = (u) => u.replace(/-lustro$/, ''); // ten sam wzór rolety prosto i w lustrze to wciąż ten sam wzór
    m.uklad = wybierz(uklady(m.rodzaj), (u) => kara((g) => g.rodzaj === m.rodzaj && g.uklad === u) + 0.5 * kara((g) => g.rodzaj === m.rodzaj && wzor(g.uklad) === wzor(u)));
    m.odcien = m.cicho ? SZARY : wybierz([...ODCIENIE.keys()], (k) => 0.2 * kara((g) => g.odcien === k) + 10 * kara((g) => g.odcien === k && g.rodzaj === m.rodzaj && g.uklad === m.uklad));
    const napisy = napisyRodzaju(m.rodzaj);
    m.napis = wybierz(napisy.length ? napisy : RODZAJE[m.rodzaj].napisy, (t) => 10 * kara((g) => g.napis === t));
    m.markiza = m.markizy && !['wejscie', 'roleta'].includes(m.rodzaj) && losTeraz() < 0.45
      // (bez markizy, gdy każdy wzór w tym kolorze już jest w pobliżu)
      ? wybierz([...MARKIZY, false], (st) => (st ? 0.3 * kara((g) => g.markiza === st) + 30 * kara((g) => g.markiza === st && g.odcien === m.odcien) : 150))
      : false;
    // nic na chodniku (null) ma stałą karę 70: wygrywa, gdy ta rzecz już stoi w tym samym kadrze
    m.chodnik = m.s1 - m.s0 < 2.2 ? null : wybierz([...new Set([...RODZAJE[m.rodzaj].chodnik, null])],
      (c) => (c === null ? 70 : kara((g) => g.chodnik === c) + 10 * kara((g) => g.chodnik === c && g.odcien === m.odcien)));
    gotowe.push(m);
  }
  return miejsca;
}

// ---------------------------------------------------------------------------------------------------------------
// SHADER: papier z ziarnem, farby z atlasu (światło, kolor szyldu, tusz), obrys ścian w pikselach ekranu.
const VERT = /* glsl */ `
  attribute vec2 aLok;
  attribute vec3 aInfo;
  uniform vec3 uAkcent[${ODCIENIE.length + 1}];
  varying vec2 vUv, vLok;
  varying vec3 vAkcent, vPozW;
  varying float vWnetrze, vObrys;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vLok = aLok;
    vAkcent = uAkcent[int(aInfo.x + 0.5)];
    vWnetrze = aInfo.y;
    vObrys = aInfo.z;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vPozW = w.xyz;
    vec4 mvPosition = viewMatrix * w;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;
const FRAG = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform vec3 uPapier, uWnetrze, uTusz, uKreska, uSwiatlo;
  varying vec2 vUv, vLok;
  varying vec3 vAkcent, vPozW;
  varying float vWnetrze, vObrys;
  #include <common>
  #include <fog_pars_fragment>
  float pHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  void main() {
    vec4 t = texture2D(uAtlas, vUv);
    vec2 fw = fwidth(vLok);
    vec3 c = mix(uPapier, uWnetrze, vWnetrze) * (0.94 + 0.12 * pHash(floor(vPozW * 180.0)));
    c = mix(c, uSwiatlo, t.b);
    c = mix(c, vAkcent, t.g);
    c = mix(c, uTusz, t.r);
    // obrys ściany bryły (z daleka, gdy ściana ma kilka pikseli, gaśnie)
    vec2 d = min(vLok, 1.0 - vLok) / max(fw, vec2(1e-5));
    float linia = (1.0 - smoothstep(0.6, 1.6, min(d.x, d.y))) * (1.0 - vObrys);
    float zanik = 1.0 - smoothstep(0.08, 0.25, max(fw.x, fw.y));
    c = mix(c, uKreska, linia * zanik * 0.9);
    gl_FragColor = vec4(c, 1.0);
    #include <fog_fragment>
  }
`;

// Kolory w motywie. Noc: wnętrza jak oświetlony papier (jaśniejsze od ulicy, ciemniejsze od witryn projektów),
// szyldy śladem koloru, wszystko poniżej progu poświaty 0,85. Dzień: kartka i kredka, wnętrza przygaszone.
// O zmierzchu i o świcie obie wersje zmieszane (mieszajUniformy w motyw.js).
const CIEPLE_WNETRZE = new THREE.Color('#e8d2ac');
function ustawUniformy(u, p, noc) {
  const tusz = p.kreska.clone().multiplyScalar(noc ? 0.5 : 0.62);
  if (noc) {
    u.uPapier.value.copy(p.papier).multiplyScalar(1.1);
    u.uWnetrze.value.setRGB(0.07, 0.064, 0.07);
    u.uSwiatlo.value.setRGB(0.17, 0.15, 0.13); // dużo ciemniej niż witryny projektów (0,74): one mają się wyróżniać
    u.uKreska.value.copy(p.kreska).multiplyScalar(0.5);
  } else {
    u.uPapier.value.copy(p.papier).multiplyScalar(1.03);
    u.uWnetrze.value.copy(p.papier).multiplyScalar(0.8);
    // o zmierzchu i o świcie (p.swiatla, motyw.js) wnętrza sklepów już świecą: ciepło, słabiej niż witryny projektów
    if (p.swiatla > 0) u.uWnetrze.value.lerp(CIEPLE_WNETRZE, 0.4 * p.swiatla);
    u.uSwiatlo.value.set('#eeebe2');
    u.uKreska.value.copy(p.kreska);
  }
  u.uTusz.value.copy(tusz);
  u.uAkcent.value[SZARY].copy(u.uPapier.value).lerp(tusz, 0.3); // szyldy i naklejki przy witrynach projektów
  ODCIENIE.forEach((h, i) => {
    const k = u.uAkcent.value[i];
    if (noc) {
      k.setHSL(h / 360, 0.72, 0.5, THREE.SRGBColorSpace);
      k.multiplyScalar(0.42 / Math.max(k.r, k.g, k.b)).lerp(tusz, 0.2);
    } else k.setHSL(h / 360, 0.62, 0.46, THREE.SRGBColorSpace).lerp(tusz, 0.2);
  });
}

/**
 * Buduje sklepy w parterach. Wołane raz, po szkicu (main.js). maleTekstury: telefon (atlas w połowie rozdzielczości).
 * Zwraca obiekt dla testów i konsoli (window.__makieta.partery). Jego dodaj(odcinki) w drugiej fali dokłada sklepy
 * przed frontami brył CSDI z rysunkiem (src/budynki.js): odcinki mają własny los i są planowane po wszystkich innych
 * (z karą za powtórki wobec sklepów w tym samym kadrze), więc sklepy reszty makiety zostają takie same jak bez nich.
 */
export function zbudujPartery(scena, { maleTekstury = false } = {}) {
  const t0 = performance.now();
  const atlas = narysujAtlas(maleTekstury ? 0.5 : 1);
  const t1 = performance.now();
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uAtlas: { value: null },
      uPapier: { value: new THREE.Color() }, uWnetrze: { value: new THREE.Color() }, uTusz: { value: new THREE.Color() },
      uKreska: { value: new THREE.Color() }, uSwiatlo: { value: new THREE.Color() },
      uAkcent: { value: [...ODCIENIE, SZARY].map(() => new THREE.Color()) },
    },
  ]);
  uniforms.uAtlas.value = atlas;
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, fog: true, side: THREE.DoubleSide });

  const LOS = 20261214;
  const los = losowe(LOS);
  const plan = rozplanuj(ODCINKI, los);
  // dwie siatki jak dwie fale modeli w main.js: sklepy przed rogiem i pierzeją Portland (bohater, portland) od razu,
  // (przybliżenie prostokątem stref tych modeli z src/model.js, po środku odcinka)
  // reszta (pn, zach, ne, se) dopiero po doładowaniu otoczenia, żeby nie wisiały w powietrzu przed pustym miejscem
  const naPierwszejFali = (o) => {
    const x = (o.a[0] + o.b[0]) / 2, z = (o.a[1] + o.b[1]) / 2;
    return x > -31 && x < -6.5 && z > -23 && z < 40;
  };
  const lista = [];
  const buduj = (odcinki, plan, budowa, losBudowy, od = 0) => odcinki.forEach((o, i) => {
    const nr = od + i;
    const { dl, pkt } = uklad(o);
    const b = budowa(o);
    const sklepy = plan.filter((s) => s.odcinek === nr);
    // filary między sklepami i na końcach odcinka (od chodnika do góry kasetonu, lekko przed frontem)
    const filary = [FILAR / 2 + 0.05, ...sklepy.map((s) => s.s1 + FILAR / 2)];
    for (const f of filary) if (f < dl) pudlo(b, pkt, [f - FILAR / 2, f + FILAR / 2], [PODLOGA, PODLOGA + GORA + 0.12], [0, 0.2], { bez: ['dol'] });
    // pas nad kasetonami (gzyms parteru)
    pudlo(b, pkt, [0, dl], [PODLOGA + GORA, PODLOGA + GORA + 0.12], [0, 0.24], { bez: ['dol'] });
    for (const s of sklepy) {
      sklep(b, pkt, s, losBudowy);
      const a = pkt(s.s0, 0, 0), bb = pkt(s.s1, 0, 0);
      lista.push({
        rodzaj: s.rodzaj, uklad: s.uklad, odcien: s.odcien, napis: s.napis, markiza: s.markiza, chodnik: s.chodnik,
        odcinek: nr, budynek: o.nazwa, a: [a[0], a[2]], b: [bb[0], bb[2]], normalna: [...o.n],
        // miejsce na markizę odcinka: bez nawisu nad parterem (src/para.js: wylot wentylacji widać tylko tam)
        markizy: !!o.markizy,
      });
    }
  });
  const budowy = [new Budowa(), new Budowa()];
  buduj(ODCINKI, plan, (o) => budowy[naPierwszejFali(o) ? 0 : 1], los);

  const grupa = new THREE.Group();
  grupa.name = 'partery';
  const siatki = budowy.map((b, i) => {
    const siatka = new THREE.Mesh(b.geometria(), mat);
    siatka.name = i ? 'partery-sklepy-tlo' : 'partery-sklepy';
    siatka.raycast = () => {}; // ozdoba: kliknięcia i zasłanianie neonów jej nie widzą
    siatka.userData.bezOdbicia = true;
    siatka.visible = !i;
    grupa.add(siatka);
    return siatka;
  });
  scena.add(grupa);

  let noc = false;
  const ustawMotyw = (p) => { noc = mieszajUniformy(uniforms, ustawUniformy, p); };
  ustawMotyw(paleta());
  naZmiane(ustawMotyw);

  const wynik = {
    grupa,
    lista,
    // druga fala modeli doładowana (main.js): pokaż sklepy przed nią
    pokazTlo: () => { siatki[1].visible = true; },
    // sklepy przed frontami brył CSDI z rysunkiem (src/budynki.js), w drugiej fali: plan od nowa tym samym losem (plan
    // reszty jak wyżej, bo dodatkowe idą po wszystkich innych i mają własny los), budowa w trzeciej siatce własnym losem
    dodaj: (dodatkowe) => {
      if (!dodatkowe.length) return [];
      const t = performance.now();
      const odcinki = [...ODCINKI, ...dodatkowe.map((o) => ({ ...o, dodatkowy: true }))];
      const plan2 = rozplanuj(odcinki, losowe(LOS)).filter((m) => m.dodatkowy);
      const b = new Budowa();
      const ile = lista.length;
      buduj(odcinki.slice(ODCINKI.length), plan2, () => b, losowe(20261219), ODCINKI.length);
      const siatka = new THREE.Mesh(b.geometria(), mat);
      siatka.name = 'partery-sklepy-budynki';
      siatka.raycast = () => {};
      siatka.userData.bezOdbicia = true;
      grupa.add(siatka);
      wynik.ms.budynki = Math.round(performance.now() - t);
      return lista.slice(ile);
    },
    ms: { atlas: Math.round(t1 - t0), calosc: Math.round(performance.now() - t0) },
    // kolory, w których sklepy są teraz rysowane (test: nocą pod progiem poświaty)
    kolory: () => {
      const k = [uniforms.uPapier, uniforms.uWnetrze, uniforms.uTusz, uniforms.uKreska, uniforms.uSwiatlo].map((x) => x.value).concat(uniforms.uAkcent.value);
      return { noc, max: +Math.max(...k.flatMap((c) => [c.r, c.g, c.b])).toFixed(3) };
    },
  };
  return wynik;
}
