// Budynki z brył CSDI z dokładnością narożnika (zgłoszenia #65 i #104, etap 2). Bryły CSDI (dane/blisko.bin) są
// proste: ściany z oknami z shadera (src/szkic.js, wygladTla), bez balkonów i bez sklepów. Te, których ściany naprawdę
// widać z punktu kamery (spis: narzedzia/spis_frontow.mjs), dostają tu to samo co próbka z etapu 1 (#111, przyjęta
// przez właściciela 19.12.2026): kształt zostaje z danych (te same trójkąty), ale bryła idzie do jednej siatki ścian
// jak modele z Blendera (szkic ze stroną cienia kreskowaną, własna siatka pięter i odcień tynku każdego budynku
// w atrybutach wierzchołków), a na widocznej ścianie frontowej (front) leży rysunek fasady z tych samych elementów co
// narożnik (src/detale.js: okna, kraty, klimatyzatory, pranie, balkony, rury, zbiorniki, anteny, nadbudówka) i kilku
// z próbki (zabudowane balkony, klatka schodowa z oknami w połowie pięter, antresola nad sklepem, daszki, doniczki).
// Parter frontu: sklepy z src/partery.js (rodzaj, kaseton z napisem, roleta, witryna, rzecz na chodniku, nocą światło).
//
// Kolejność przy wczytaniu (src/main.js): bryły wydziela src/miasto.js (wydziel: BRYLY), siatkę ścian buduje
// zbudujBryly od razu (ułamek milisekundy, przed pierwszym obrazem, żeby w miejscu bryły nie było dziury), a rysunek
// i sklepy powstają w drugiej fali (narysuj, po doładowaniu otoczenia), za ekranem ładowania.
//
// Zasada unikalności (#65): każde pole fasady (piętro x przęsło) ma swój zestaw (rodzaj okna, rozmiar, klimatyzator,
// dodatek), liczony WSPÓLNIE dla wszystkich frontów w jednym kadrze: kara za powtórkę zestawu, za ten sam rodzaj okna
// obok (w poziomie i w pionie, także przez granicę dwóch budynków), za ten sam dodatek obok; ten sam zestaw drugi raz
// w kadrze dostaje inny dodatek. Budynki w kadrze różnią się też siatką pięter, odcieniem tynku, układem przęseł
// (gdzie klatka schodowa), oknami klatki i dachem. Sklepy: kara za powtórki w kadrze w src/partery.js.
// Zasada umiaru: część pól spokojna (samo okno), dach z dwiema, trzema rzeczami (próbka z etapu 1: z pięcioma), bez szyldów na piętrach (#103)
// i bez drobiazgów balkonowych (#94).
import * as THREE from 'three';
import { Rysunek, okno, krata, klimatyzator, suszarka, balkon, drobiazg, rura, zbiornik, antena, nadbudowka, bezSzyldow, szyldyKamery } from './detale.js';

const OKO = [1.0, -1.5]; // punkt startowy kamery (src/main.js)

// Bryły z dane/blisko.bin z rysunkiem: punkt = środek pudła bryły w rzucie (x, z), jak w spisie frontów.
export const BRYLY = [
  { id: 'b4', punkt: [-79.0, -2.1] }, // zamyka Changsha Street na zachodzie, za Shanghai Street (B4 ze spisu)
  { id: 'b4-za', punkt: [-94.4, -5.1] }, // za B4, widać piętra nad jej dachem
  { id: 'b4-za-pln', punkt: [-94.0, -16.4] },
  { id: 'b11', punkt: [95.5, -1.5] }, // wieża 83 m zamykająca Changsha na wschodzie
  { id: 'b1', punkt: [22.2, -87.1] }, // róg przy Portland na północy (z oka widać pas ok. 5 m frontu i bok wzdłuż Portland)
  // wieże, których ściany widać dopiero wysoko, nad modelami (B0 i na północy od ok. 38 m, na południu od ok. 18 m,
  // ok. 97 m od oka); obok B4 pas ok. 4,5 m przy krawędzi modelu widać od parteru
  { id: 'b0', punkt: [33.1, -92.3] },
  { id: 'wieza-pln', punkt: [-14.8, -110.5] },
  { id: 'wieza-pld', punkt: [-23.2, 113.6] },
  { id: 'b4-wieza', punkt: [-78.4, -18.0] },
];

// Fronty: odcinek ściany bryły (od lewego do prawego końca, patrząc z ulicy; leży na ścianie z danych CSDI),
// sklepy: widać parter (sklepy z src/partery.js, antresola, kable), odY: rysunek od tej wysokości (niżej ściany nie
// widać, np. za dachem B4), doY: rysunek do tej wysokości (wieża: wyżej sam rytm okien z shadera, ale na siatce pięter
// budynku), bezNapisow: napisy sklepów, które z ulicy widać na wiszących szyldach przed frontem, tylkoDach: wieża,
// której ścianę widać dopiero wysoko (rysunek fasady do ok. 30 m byłby zasłonięty): bez rysunku fasady, sama siatka
// pięter budynku (okna z shadera) i rysunek dachu (attyka i rzeczy na dachu na tle nieba); jak: front tej samej ściany,
// od którego bierze siatkę pięter i tynk (front wcześniej na liście; ściana w jego zakresie należy do niego).
// uklad: stałe wymiary (próbka z etapu 1: parter z antresolą 4,75 m, piętra 3,15 m, dwa przęsła i klatka po prawej).
export const FRONTY = [
  {
    id: 'b4-probka', bryla: 'b4', od: [-72.236, 4.9], do: [-71.955, -4.0], sklepy: true, ziarno: 20261218, bezNapisow: ['茶餐廳'],
    uklad: { parter: 4.75, pietro: 3.15, przesla: [{ szer: 3.1 }, { szer: 3.25 }, { szer: 1.75, klatka: true }], tynk: 0, klatka: 'waskie' },
  },
  { id: 'b4-polnoc', bryla: 'b4', od: [-71.955, -4.0], do: [-71.67, -13.12], sklepy: true, ziarno: 20261220, bezNapisow: ['茶餐廳'] },
  { id: 'b4-za', bryla: 'b4-za', od: [-89.21, -0.18], do: [-88.74, -9.58], sklepy: false, odY: 21, ziarno: 20261222 },
  { id: 'b4-za-pln', bryla: 'b4-za-pln', od: [-90.55, -10.29], do: [-90.35, -16.41], sklepy: false, odY: 21, ziarno: 20261223 },
  // B11: z 43,5 m ściany widać środkowe ok. 20 m (parter i piętra do ok. 19 m, wyżej od 25 m); rysunek do ok. 30 m
  { id: 'b11', bryla: 'b11', od: [83.78, -5.0], do: [83.05, 15.0], sklepy: true, doY: 30, ziarno: 20261224 },
  // B1: róg przy Portland, pas przy narożniku (dalej front zasłania model ne)
  { id: 'b1', bryla: 'b1', od: [9.11, -66.83], do: [15.11, -66.6], sklepy: true, ziarno: 20261225 },
  { id: 'b0', bryla: 'b0', od: [10.04, -91.25], do: [34.66, -90.39], tylkoDach: true, ziarno: 20261226 },
  { id: 'wieza-pln', bryla: 'wieza-pln', od: [-19.38, -104.17], do: [-8.27, -103.92], tylkoDach: true, ziarno: 20261227 },
  { id: 'wieza-pld', bryla: 'wieza-pld', od: [-13.25, 99.26], do: [-23.99, 87.1], tylkoDach: true, ziarno: 20261228 },
  // wieża obok B4: pas przy krawędzi modelu (z ok. -13,1 do -18,2) z rysunkiem do ok. 30 m i sklepami, dach na całej ścianie
  // (front tylkoDach na tej samej ścianie, ta sama siatka pięter i tynk: jak)
  { id: 'b4-wieza', bryla: 'b4-wieza', od: [-71.61, -13.12], do: [-71.42, -18.3], sklepy: true, doY: 30, ziarno: 20261221, bezNapisow: ['茶餐廳'] },
  { id: 'b4-wieza-dach', bryla: 'b4-wieza', od: [-71.61, -13.12], do: [-71.27, -22.41], tylkoDach: true, jak: 'b4-wieza', ziarno: 20261229 },
];

// Sklepy w parterze brył CSDI dalej niż sklepy modelu (ok. 60-95 m od oka, #104), na ścianach z danych, których
// parter widać z punktu kamery (bez rysunku fasady: ściany widać pod bardzo ostrym kątem, wzdłuż ulicy). a -> b jak
// w src/partery.js (patrząc z ulicy od lewej do prawej), n: normalna ku ulicy. Bez napisu 茶餐廳 (wiszący neon z nim
// widać z kilku kierunków) i bez wąskich wejść do budynków (z tej odległości tabliczki nie widać).
const SKLEPY_DALEJ = [
  { nazwa: 'portland-pln-zach', a: [-5.49, -80.9], b: [-5.22, -89.88], n: [1, 0] }, // dalszy ciąg pn-polnoc
  { nazwa: 'portland-pln-zach-dalej', a: [-5.22, -89.88], b: [-5.06, -94.3], n: [1, 0] },
  { nazwa: 'portland-pln-wsch', a: [9.6, -80.0], b: [9.13, -66.83], n: [-1, 0] }, // bok B1, dalszy ciąg ne-portland
  { nazwa: 'portland-pln-wsch-dalej', a: [10.12, -94.3], b: [9.95, -89.9], n: [-1, 0] },
  // (na południu parter brył CSDI widać dopiero od ok. 88 m, w gęstej mgle, a kadr na południe ma już więcej sklepów,
  // niż jest różnych napisów: bez sklepów, z umiarem)
];

// Odcienie tynku w kresce (mnożą papier ściany): stare, przybrudzone, każdy budynek w kadrze inny. Pierwszy z próbki.
const TYNKI = [[0.95, 0.915, 0.86], [0.9, 0.92, 0.93], [0.97, 0.95, 0.9], [0.92, 0.9, 0.88], [0.93, 0.95, 0.91], [0.98, 0.93, 0.92], [0.89, 0.89, 0.9], [0.96, 0.94, 0.95]];
const KLATKI = ['waskie', 'luksfery', 'wywietrznik'];

// Los z ziarnem (ten sam budynek przy każdym wczytaniu), jak w src/partery.js.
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
const kierunek = (x, z) => Math.atan2(-(x - OKO[0]), -(z - OKO[1])); // jak yaw kamery (src/kamera.js)
const roznicaKata = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const W_KADRZE = (50 * Math.PI) / 180; // dwa fronty w jednym kadrze: kierunki z oka różnią się mniej niż pół kadru

// ---------------------------------------------------------------------------------------------------------------
// Parametry frontów (stałe przy każdym wczytaniu): układ w świecie, siatka pięter, tynk, przęsła, okna klatki.
let parametry = null;
export function fronty() {
  if (parametry) return parametry;
  const uzyteTynki = [], uzyteKlatki = [];
  parametry = FRONTY.map((F) => {
    const od = new THREE.Vector3(F.od[0], 0, F.od[1]), T = new THREE.Vector3(F.do[0] - F.od[0], 0, F.do[1] - F.od[1]);
    const L = T.length();
    T.normalize();
    const N = new THREE.Vector3(-T.z, 0, T.x); // ku ulicy: patrząc na front, t idzie w prawo
    const los = losowe(F.ziarno * 7 + 3);
    const u = F.uklad || {};
    const parter = u.parter ?? Math.round((4.2 + 0.8 * los()) * 20) / 20;
    const pietro = u.pietro ?? Math.round((3.0 + 0.3 * los()) * 20) / 20;
    // tynk i okna klatki: pierwsze wolne wśród frontów w tym samym kadrze (los wybiera, od którego zacząć)
    const kat = kierunek((F.od[0] + F.do[0]) / 2, (F.od[1] + F.do[1]) / 2);
    const wolny = (n, uzyte, start) => {
      for (let i = 0; i < n; i++) { const k = (start + i) % n; if (!uzyte.some((x) => x.k === k && roznicaKata(x.kat, kat) < W_KADRZE)) return k; }
      return start % n;
    };
    const tynk = u.tynk ?? wolny(TYNKI.length, uzyteTynki, Math.floor(los() * TYNKI.length));
    uzyteTynki.push({ k: tynk, kat });
    // przęsła: klatka schodowa (wąska, okna w połowie pięter) po lewej, po prawej albo wcale (wąski front), reszta
    // to mieszkania po ok. 3,2 m z rozrzutem
    let przesla = u.przesla;
    if (!przesla) {
      const margines = 0.35 + 0.15 * los();
      const gdzieKlatka = L < 6.4 ? 'brak' : los() < 0.5 ? 'lewo' : 'prawo';
      const kl = gdzieKlatka === 'brak' ? 0 : Math.round((1.6 + 0.3 * los()) * 20) / 20;
      const reszta = L - 2 * margines - kl;
      const n = Math.max(1, Math.round(reszta / 3.2));
      const wagi = Array.from({ length: n }, () => 0.85 + 0.3 * los());
      const suma = wagi.reduce((a, b) => a + b, 0);
      przesla = wagi.map((w) => ({ szer: Math.round(((reszta * w) / suma) * 100) / 100 }));
      if (gdzieKlatka === 'lewo') przesla.unshift({ szer: kl, klatka: true });
      if (gdzieKlatka === 'prawo') przesla.push({ szer: kl, klatka: true });
    }
    const klatka = u.klatka ?? KLATKI[wolny(KLATKI.length, uzyteKlatki, Math.floor(los() * KLATKI.length))];
    if (przesla.some((p) => p.klatka)) uzyteKlatki.push({ k: KLATKI.indexOf(klatka), kat });
    return { ...F, A: od, T, N, L, parter, pietro, tynk: TYNKI[tynk], przesla, klatka, kat, odY: F.odY ?? 0, doY: F.doY ?? Infinity, wys: 0, glab: 8, tylkoDach: !!F.tylkoDach };
  });
  for (const f of parametry) if (f.jak) { const g = parametry.find((x) => x.id === f.jak); Object.assign(f, { parter: g.parter, pietro: g.pietro, tynk: g.tynk }); }
  return parametry;
}

// ---------------------------------------------------------------------------------------------------------------
// Bryły: trójkąty z danych w jednej siatce. Trójkąty na ścianie frontu cięte na granicach frontów (każdy kawałek
// z siatką pięter i tynkiem swojego budynku), reszta (boki, tył, dach) od najbliższego frontu tej bryły.
function przytnij(poly, u, c, zostawWieksze) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ua = u(a) - c, ub = u(b) - c;
    const ina = zostawWieksze ? ua >= 0 : ua <= 0, inb = zostawWieksze ? ub >= 0 : ub <= 0;
    if (ina) out.push(a);
    if (ina !== inb) out.push(a.clone().lerp(b, ua / (ua - ub)));
  }
  return out;
}
function doOdcinka(x, z, F) {
  const px = x - F.A.x, pz = z - F.A.z;
  const t = Math.max(0, Math.min(F.L, px * F.T.x + pz * F.T.z));
  return Math.hypot(px - F.T.x * t, pz - F.T.z * t);
}

/**
 * Buduje siatkę ścian brył z rysunkiem (przed szkicem, który ją przerobi: userData.scianaDetali, własna siatka pięter
 * i tynk w atrybutach aSiatka, aTynk). wydzielone: Map id -> trójkąty z src/miasto.js. Zwraca siatkę albo null.
 */
export function zbudujBryly(scena, wydzielone) {
  if (!wydzielone?.size) return null;
  const t0 = performance.now();
  const F = fronty();
  const poz = [], nor = [], siatka = [], tynk = [];
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();
  const dodaj = (pkt, f, normalna) => {
    for (let i = 1; i + 1 < pkt.length; i++) for (const p of [pkt[0], pkt[i], pkt[i + 1]]) {
      poz.push(p.x, p.y, p.z); nor.push(normalna.x, normalna.y, normalna.z);
      siatka.push(f.parter, f.pietro); tynk.push(...f.tynk);
    }
  };
  for (const [id, tr] of wydzielone) {
    const moje = F.filter((f) => f.bryla === id);
    if (!moje.length) continue;
    // głębokość bryły za frontem (do rzeczy na dachu) i wysokość ściany frontu
    for (const f of moje) {
      let g = 0;
      for (let i = 0; i < tr.length; i += 3) g = Math.max(g, (f.A.x - tr[i]) * f.N.x + (f.A.z - tr[i + 2]) * f.N.z);
      f.glab = g;
    }
    for (let i = 0; i < tr.length; i += 9) {
      A.fromArray(tr, i); B.fromArray(tr, i + 3); C.fromArray(tr, i + 6);
      n.subVectors(B, A).cross(e.subVectors(C, A));
      if (n.lengthSq() < 1e-10) continue;
      n.normalize();
      const naFroncie = Math.abs(n.y) < 0.2 ? moje.filter((f) => n.x * f.N.x + n.z * f.N.z > 0.995 && Math.abs((A.x - f.A.x) * f.N.x + (A.z - f.A.z) * f.N.z) < 0.3) : [];
      if (!naFroncie.length) {
        const cx = (A.x + B.x + C.x) / 3, cz = (A.z + B.z + C.z) / 3;
        dodaj([A.clone(), B.clone(), C.clone()], moje.reduce((a, b) => (doOdcinka(cx, cz, a) <= doOdcinka(cx, cz, b) ? a : b)), n);
        continue;
      }
      // współrzędna wzdłuż ściany (od pierwszego frontu na niej) i granice frontów
      const f0 = naFroncie[0];
      const u = (p) => (p.x - f0.A.x) * f0.T.x + (p.z - f0.A.z) * f0.T.z;
      const zakresy = naFroncie.map((f) => { const a = u(f.A), b = a + f.L * (f.T.x * f0.T.x + f.T.z * f0.T.z); return { f, u0: Math.min(a, b), u1: Math.max(a, b) }; });
      const ciecia = [...new Set(zakresy.flatMap((z) => [z.u0, z.u1]))].sort((a, b) => a - b);
      const granice = [-Infinity, ...ciecia, Infinity];
      for (let k = 0; k + 1 < granice.length; k++) {
        let p = [A.clone(), B.clone(), C.clone()];
        if (granice[k] > -Infinity) p = przytnij(p, u, granice[k], true);
        if (p.length >= 3 && granice[k + 1] < Infinity) p = przytnij(p, u, granice[k + 1], false);
        if (p.length < 3) continue;
        const um = p.reduce((s, q) => s + u(q), 0) / p.length;
        const z = zakresy.find((zz) => um >= zz.u0 && um <= zz.u1) || zakresy.reduce((a, b) => (Math.min(Math.abs(um - a.u0), Math.abs(um - a.u1)) <= Math.min(Math.abs(um - b.u0), Math.abs(um - b.u1)) ? a : b));
        dodaj(p, z.f, n);
        if (zakresy.find((zz) => um >= zz.u0 && um <= zz.u1)) for (const q of p) z.f.wys = Math.max(z.f.wys, q.y);
      }
    }
  }
  if (!poz.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aSiatka', new THREE.Float32BufferAttribute(siatka, 2));
  g.setAttribute('aTynk', new THREE.Float32BufferAttribute(tynk, 3));
  const mat = new THREE.MeshStandardMaterial({ color: 0x2a2230, roughness: 0.92, metalness: 0 });
  mat.userData.szkicSiatka = true;
  const m = new THREE.Mesh(g, mat);
  m.name = 'rysowane-bryly'; // nie „budynki-”: to nie tło (src/szkic.js)
  m.userData.scianaDetali = true;
  m.userData.ms = Math.round((performance.now() - t0) * 10) / 10;
  scena.add(m);
  return m;
}

// ---------------------------------------------------------------------------------------------------------------
// Nowe elementy fasady (te z narożnika są w src/detale.js). f(u, v, d): u wzdłuż fasady, v w górę od linii piętra,
// d od ściany ku ulicy. ile: liczniki jak w warstwie detali.

// Zabudowany balkon (typowy w Mong Kok): pudło wysunięte ze ściany, z przodu rząd okien w aluminiowych ramach,
// z boków wąskie okna, pod spodem płyta, nad nim daszek z blachy. wariant: liczba skrzydeł, daszek, parapet z rzeczami.
function zabudowany(R, f, ile, w, { skrzydel = 3, daszek = true, glab = 0.62, nisko = 0.95 } = {}) {
  const u0 = -w / 2 + 0.08, u1 = w / 2 - 0.08;
  R.pudlo(f, [u0, u1], [-0.12, 2.55], [0.02, glab], 0.02, 0.85);
  const p = (u, v, d = glab + 0.004) => f(u, v, d);
  R.k(p(u0, nisko), p(u1, nisko), 0.018, 0.8);
  R.k(p(u0, 2.35), p(u1, 2.35), 0.014, 0.65);
  const szer = (u1 - u0) / skrzydel;
  for (let i = 1; i < skrzydel; i++) R.k(p(u0 + i * szer, nisko), p(u0 + i * szer, 2.35), 0.014, 0.7);
  for (let i = 0; i < skrzydel; i += 2) {
    const a = u0 + i * szer + 0.05;
    R.lamana([p(a, nisko + 0.06, glab + 0.02), p(a + szer * 0.9, nisko + 0.06, glab + 0.02), p(a + szer * 0.9, 2.3, glab + 0.02), p(a, 2.3, glab + 0.02)], 0.011, 0.55, true);
  }
  for (let i = 0; i < skrzydel; i++) R.k(p(u0 + i * szer + 0.04, 2.1), p(u0 + (i + 1) * szer - 0.04, 2.1), 0.01, 0.45);
  for (const u of [u0, u1]) R.lamana([f(u, nisko + 0.1, 0.12), f(u, 2.2, 0.12), f(u, 2.2, glab - 0.1), f(u, nisko + 0.1, glab - 0.1)], 0.011, 0.55, true);
  if (R.lod === 0) for (let u = u0 + 0.12; u < u1 - 0.05; u += 0.24) R.k(p(u, 0.02), p(u, nisko - 0.03), 0.008, 0.3);
  if (daszek) {
    R.lamana([f(u0 - 0.06, 2.85, 0.02), f(u0 - 0.06, 2.6, glab + 0.25), f(u1 + 0.06, 2.6, glab + 0.25), f(u1 + 0.06, 2.85, 0.02)], 0.016, 0.8);
    if (R.lod < 2) for (let u = u0; u <= u1; u += 0.22) R.k(f(u, 2.83, 0.04), f(u, 2.62, glab + 0.22), 0.009, 0.4);
  }
  R.cien(f, [u0, u1], [-0.55, -0.14], 0.08, 0.45);
  ile.zabudowane++;
  ile.okna++;
}

// Okno klatki schodowej w połowie piętra (spocznik), w jednym z trzech stylów budynku: wąskie z żaluzją (próbka),
// luksfery (pas szklanych pustaków w siatce) albo małe okno z okrągłym wywietrznikiem obok.
function oknoKlatki(R, f, ile, styl, wariant) {
  if (styl === 'luksfery') {
    const w = 0.7, h = 1.2;
    R.lamana([f(-w / 2, 0, 0.015), f(w / 2, 0, 0.015), f(w / 2, h, 0.015), f(-w / 2, h, 0.015)], 0.02, 0.85, true);
    for (let u = -w / 2 + 0.175; u < w / 2 - 0.05; u += 0.175) R.k(f(u, 0.02, 0.015), f(u, h - 0.02, 0.015), 0.009, 0.45);
    for (let v = 0.2; v < h - 0.05; v += 0.2) R.k(f(-w / 2 + 0.02, v, 0.015), f(w / 2 - 0.02, v, 0.015), 0.009, 0.45);
    R.k(f(-w / 2 - 0.08, -0.03, 0.1), f(w / 2 + 0.08, -0.03, 0.1), 0.014, 0.75);
    ile.okna++;
  } else if (styl === 'wywietrznik') {
    okno(R, f, ile, 'waskie', 0.5, 0.15, 0.8);
    if (wariant % 2 === 0) drobiazg(R, f, 0.0, 1.35);
  } else okno(R, f, ile, 'waskie', 0.55, 0, 1.0);
  if (styl === 'waskie' && wariant % 3 === 1) drobiazg(R, f, 0.55, 0.55);
  if (wariant % 3 === 2) R.k(f(-0.4, 1.25, 0.02), f(0.4, 1.25, 0.02), 0.011, 0.5); // gzymsik nad oknem
  ile.klatka++;
}

// Antresola nad sklepem (między kasetonami a pierwszym piętrem): niskie, długie okno w ramie, z podziałem i zasłoną.
function antresola(R, f, ile, u0, u1, v0, v1, los) {
  R.lamana([f(u0, v0, 0.015), f(u1, v0, 0.015), f(u1, v1, 0.015), f(u0, v1, 0.015)], 0.02, 0.85, true);
  const n = Math.max(2, Math.round((u1 - u0) / 0.9));
  for (let i = 1; i < n; i++) R.k(f(u0 + ((u1 - u0) * i) / n, v0, 0.015), f(u0 + ((u1 - u0) * i) / n, v1, 0.015), 0.014, 0.7);
  const s = Math.floor(los() * n);
  for (let v = v0 + 0.08; v < v1 - 0.04; v += 0.09) R.k(f(u0 + ((u1 - u0) * s) / n + 0.05, v, 0.02), f(u0 + ((u1 - u0) * (s + 1)) / n - 0.05, v, 0.02), 0.008, 0.35);
  R.k(f(u0 - 0.1, v0 - 0.04, 0.12), f(u1 + 0.1, v0 - 0.04, 0.12), 0.016, 0.8);
  ile.okna++;
}

// Daszek z blachy nad oknem (bez kraty): kilka falistych kresek.
function daszekNadOknem(R, f, w, v) {
  const u0 = -w / 2 - 0.12, u1 = w / 2 + 0.12;
  R.lamana([f(u0, v + 0.2, 0.02), f(u0, v, 0.42), f(u1, v, 0.42), f(u1, v + 0.2, 0.02)], 0.015, 0.75);
  if (R.lod < 2) for (let u = u0 + 0.1; u < u1; u += 0.18) R.k(f(u, v + 0.19, 0.03), f(u, v + 0.01, 0.4), 0.008, 0.4);
}

// Doniczki na parapecie (rośliny z kilku łuków).
function doniczki(R, f, w, v, los) {
  for (let u = -w / 2 + 0.15; u < w / 2 - 0.1; u += 0.28 + 0.15 * los()) {
    R.lamana([f(u - 0.07, v, 0.1), f(u - 0.05, v + 0.14, 0.1), f(u + 0.05, v + 0.14, 0.1), f(u + 0.07, v, 0.1)], 0.011, 0.55);
    R.krzywa((t) => f(u + 0.1 * Math.cos(t * Math.PI), v + 0.14 + 0.13 * Math.sin(t * Math.PI) * (0.8 + 0.4 * Math.sin(t * 13 + u)), 0.1), 6, 0.01, 0.5);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Plan fasady: pola (piętro x przęsło) i zestaw każdego pola, wspólnie dla wszystkich frontów (zasada unikalności).
const RODZAJE_OKIEN = [
  { typ: 'okno4', w: 1.2, h: 1.5 }, { typ: 'okno4', w: 1.5, h: 1.45 }, { typ: 'przesuwne', w: 1.6, h: 1.35 }, { typ: 'przesuwne', w: 2.1, h: 1.3 },
  { typ: 'balkon' }, { typ: 'zabudowany', skrzydel: 3 }, { typ: 'zabudowany', skrzydel: 4 }, { typ: 'male', w: 0.8, h: 1.0 },
];
const KLIMY = ['brak', 'pod-lewo', 'pod-prawo', 'w-oknie', 'nad'];
const DODATKI = ['brak', 'krata', 'pranie', 'doniczki', 'daszek', 'zaslona'];
const zestawPola = (p) => [p.rodzaj, p.okno.w ?? p.okno.skrzydel ?? p.okno.wariant ?? '', p.klim, p.dodatek].join('/');

// Pola frontu (bez przydziału): środek pola w świecie, do sąsiedztwa i kadrów.
function polaFrontu(F) {
  const pola = [];
  const margines = (F.L - F.przesla.reduce((s, p) => s + p.szer, 0)) / 2;
  let u = margines;
  const srodki = F.przesla.map((p) => { const c = u + p.szer / 2; u += p.szer; return c; });
  for (let p = 0; p < F.pieter; p++) {
    const y0 = F.parter + p * F.pietro;
    if (y0 + F.pietro < F.odY) continue; // pod dachem budynku przed nim: niewidoczne
    F.przesla.forEach((pr, b) => {
      const c = F.A.clone().addScaledVector(F.T, srodki[b]).setY(y0 + 1.5);
      pola.push({ front: F.id, pietro: p, przeslo: b, szer: pr.szer, klatka: !!pr.klatka, y0, srodek: c, kat: kierunek(c.x, c.z) });
    });
  }
  return { pola, srodki, margines };
}

function rozplanuj(F, pola, los, wszystkie) {
  // sąsiad: obok w poziomie (to samo piętro, następne przęsło, także przęsło sąsiedniego budynku) albo w pionie
  const sasiad = (a, c) => {
    const dy = Math.abs(a.srodek.y - c.srodek.y), dh = Math.hypot(a.srodek.x - c.srodek.x, a.srodek.z - c.srodek.z);
    return (dy < 1.2 && dh < (a.szer + c.szer) / 2 + 0.6) || (dh < 0.6 && dy < Math.max(F.pietro, 3.3) + 0.4);
  };
  const wybierz = (opcje, kara) => {
    let naj = opcje[0], min = Infinity;
    for (const o of opcje) {
      const k = kara(o) + 3 * -Math.log(1 - los());
      if (k < min) { min = k; naj = o; }
    }
    return naj;
  };
  for (const pole of pola) {
    // pola już przydzielone w tym samym kadrze (ten front i fronty przed nim)
    const wKadrze = wszystkie.filter((g) => !g.klatka && roznicaKata(g.kat, pole.kat) < W_KADRZE);
    if (pole.klatka) {
      pole.rodzaj = 'klatka-' + F.klatka;
      pole.okno = { typ: 'klatka', wariant: pole.pietro };
      pole.klim = 'brak';
      pole.dodatek = pole.pietro % 2 ? 'brak' : 'krata';
    } else {
      const sas = wKadrze.filter((g) => sasiad(g, pole));
      const ileJuz = (czy) => wKadrze.filter(czy).length;
      const tuJuz = (czy) => wKadrze.filter((g) => g.front === F.id && czy(g)).length;
      // najwyżej dwa otwarte balkony i jeden rząd zabudowanych w przęśle (umiar); górne piętro bez zabudowy
      pole.okno = wybierz(RODZAJE_OKIEN.filter((o) => !(o.typ === 'zabudowany' && pole.pietro === F.pieter - 1)), (o) =>
        200 * sas.filter((g) => g.okno.typ === o.typ).length + 60 * ileJuz((g) => g.okno === o) +
        (o.typ === 'balkon' ? 80 * tuJuz((g) => g.okno.typ === 'balkon') : 0) + (o.typ === 'male' ? 40 : 0));
      pole.rodzaj = pole.okno.typ;
      const otwarte = !['balkon', 'zabudowany'].includes(pole.okno.typ);
      const klimy = pole.okno.typ === 'balkon' ? ['brak', 'nad'] : KLIMY.filter((k) => k !== 'w-oknie' || pole.okno.typ === 'okno4');
      pole.klim = wybierz(klimy, (k) =>
        (k !== 'brak' ? 70 * sas.filter((g) => g.klim === k).length + 15 * ileJuz((g) => g.klim === k) : 25));
      const dodatki = DODATKI.filter((d) => otwarte || ['brak', 'pranie', 'doniczki'].includes(d));
      pole.dodatek = wybierz(dodatki, (d) =>
        (d !== 'brak' ? 90 * sas.filter((g) => g.dodatek === d).length + 25 * ileJuz((g) => g.dodatek === d) : 30));
      pole.zestaw = zestawPola(pole);
      // ten sam zestaw drugi raz w kadrze: inny dodatek, a gdy każdy już jest, inny klimatyzator
      if (wKadrze.some((g) => g.zestaw === pole.zestaw)) {
        szukaj: for (const k of [pole.klim, ...klimy]) for (const d of dodatki) {
          const z = zestawPola({ ...pole, klim: k, dodatek: d });
          if (!wKadrze.some((g) => g.zestaw === z)) { pole.klim = k; pole.dodatek = d; break szukaj; }
        }
      }
    }
    pole.zestaw = zestawPola(pole);
    wszystkie.push(pole);
  }
}

// Dach: attyka i dwie, trzy rzeczy, w każdym budynku w kadrze inny zestaw (zasada unikalności, z umiarem).
const DACHY = [
  ['zbiornik', 'nadbudowka', 'antena', 'antena', 'pranie'], // próbka z etapu 1
  ['zbiornik', 'antena'], ['nadbudowka', 'pranie'], ['zbiornik', 'nadbudowka'], ['antena', 'pranie'], ['nadbudowka', 'antena'],
];

// ---------------------------------------------------------------------------------------------------------------
// Rysunek jednego frontu (jak rysuj w próbce z etapu 1, z wymiarami budynku).
function rysujFront(F, R, ile, wszystkie, dachyWKadrze) {
  const los = R.los;
  const { pola, srodki, margines } = polaFrontu(F);
  rozplanuj(F, pola, los, wszystkie);
  const punkt = (u, y, d = 0) => F.A.clone().addScaledVector(F.T, u).setY(y).addScaledVector(F.N, d);
  const uklad = (u0, y0) => (du, v, d) => punkt(u0 + du, y0 + v, d);
  const L = F.L;
  const granice = [margines];
  for (const p of F.przesla) granice.push(granice[granice.length - 1] + p.szer);
  const yPietra = (p) => F.parter + p * F.pietro;
  const dach = F.doY >= F.wys; // wieża: dach za wysoko, rysunek kończy się na doY
  const gora = dach ? F.wys : yPietra(F.pieter);
  const odY = F.tylkoDach ? gora : F.odY;

  // linie stropów (gzyms podwójny), pilastry na granicach mieszkań i klatki, narożniki
  for (let p = 0; p <= F.pieter; p++) {
    const y = p === F.pieter ? gora : yPietra(p);
    if (y < odY) continue;
    R.k(punkt(0.05, y, 0.03), punkt(L - 0.05, y, 0.03), 0.02, 0.85);
    if (p < F.pieter) R.k(punkt(0.05, y - 0.2, 0.03), punkt(L - 0.05, y - 0.2, 0.03), 0.014, 0.6);
  }
  const k = F.przesla.findIndex((p) => p.klatka);
  const pilastry = [0.08, L - 0.08];
  if (k > 0) pilastry.push(granice[k]);
  if (k >= 0 && k < F.przesla.length - 1) pilastry.push(granice[k + 1]);
  if (!F.tylkoDach) for (const g of pilastry) for (const du of [-0.12, 0.12]) R.k(punkt(g + du, Math.max(odY, F.parter - 0.3), 0.03), punkt(g + du, gora, 0.03), 0.016, 0.7);
  // pas antresoli nad sklepami (wyższy parter): niskie okna nad mieszkalnymi przęsłami, nie nad wejściem do klatki
  if (F.sklepy && F.parter >= 4.4) F.przesla.forEach((p, b) => {
    if (p.klatka) return;
    const du = (los() - 0.5) * 0.3;
    antresola(R, uklad(0, 0), ile, srodki[b] - p.szer / 2 + 0.35 + du, srodki[b] + p.szer / 2 - 0.35 + du, 3.45 + 0.05 * (b % 2), F.parter - 0.35 - 0.05 * (b % 2), los);
  });

  for (const pole of pola) {
    const uc = srodki[pole.przeslo], szer = pole.szer;
    const y0 = pole.y0;
    const f = uklad(uc, y0);
    if (pole.klatka) {
      // okno w połowie piętra (spocznik): inna wysokość niż okna mieszkań obok
      const fk = uklad(uc, y0 + F.pietro / 2 - 0.2);
      oknoKlatki(R, fk, ile, F.klatka, pole.pietro);
      if (pole.dodatek === 'krata' && F.klatka === 'waskie') krata(R, fk, ile, 0.55, 0, 1.0);
      continue;
    }
    const o = pole.okno;
    if (o.typ === 'balkon') {
      balkon(R, f, ile, szer - 0.2);
      if (pole.klim === 'nad') klimatyzator(R, f, ile, szer / 2 - 0.6, 2.62);
      if (pole.dodatek === 'pranie') suszarka(R, f, ile, 0, 2.3);
      if (pole.dodatek === 'doniczki') doniczki(R, (du, v, d) => f(du, v, d + 0.7), szer - 0.6, 0.0, los);
    } else if (o.typ === 'zabudowany') {
      zabudowany(R, f, ile, szer - 0.2, { skrzydel: o.skrzydel, daszek: pole.pietro % 2 === 0, glab: 0.55 + 0.05 * (pole.pietro % 3) });
      if (pole.klim === 'nad') klimatyzator(R, (du, v, d) => f(du, v, d + 0.3), ile, -szer / 4, 2.95);
      else if (pole.klim !== 'brak') klimatyzator(R, f, ile, (pole.klim === 'pod-lewo' ? -1 : 1) * (szer / 2 - 0.55), -0.55);
      if (pole.dodatek === 'pranie') suszarka(R, (du, v, d) => f(du, v, d + 0.5), ile, szer / 4, 2.2);
      if (pole.dodatek === 'doniczki') doniczki(R, (du, v, d) => f(du, v, d + 0.55), szer - 0.6, 0.98, los);
    } else {
      const typ = o.typ === 'male' ? 'okno4' : o.typ;
      const w = Math.min(o.w, szer - 0.5), s = o.typ === 'male' ? 1.25 : 0.95, h = Math.min(o.h, F.pietro - 1.35);
      // okno nie zawsze w środku przęsła: przesunięte o kilkanaście cm (stare budynki przerabiane po kawałku)
      const du = (los() - 0.5) * Math.max(0, szer - w - 0.9);
      const fo = uklad(uc + du, y0);
      okno(R, fo, ile, typ, w, s, h);
      if (pole.dodatek === 'krata') krata(R, fo, ile, w, s, h);
      if (pole.dodatek === 'daszek') daszekNadOknem(R, fo, w, s + h + 0.2);
      if (pole.dodatek === 'doniczki') doniczki(R, fo, w, s - 0.02, los);
      if (pole.dodatek === 'pranie') suszarka(R, fo, ile, 0, s - 0.08);
      if (pole.dodatek === 'zaslona') R.k(fo(-w / 2 + 0.1, s + h - 0.15, 0.03), fo(w / 2 - 0.1, s + h - 0.15, 0.03), 0.01, 0.4);
      if (pole.klim === 'pod-lewo' || pole.klim === 'pod-prawo') klimatyzator(R, uklad(uc, y0), ile, (pole.klim === 'pod-lewo' ? -1 : 1) * Math.max(0, szer / 2 - 0.55), s - 0.5);
      else if (pole.klim === 'w-oknie') klimatyzator(R, fo, ile, w / 4, s + 0.3, { wOknie: true });
      else if (pole.klim === 'nad') klimatyzator(R, uklad(uc, y0), ile, (du > 0 ? -1 : 1) * Math.max(0, szer / 2 - 0.5), s + h + 0.55);
    }
  }
  // rura spustowa przy klatce (albo przy prawym narożniku) i druga, krótsza, przy lewym narożniku
  const rOd = Math.max(odY, F.parter - 0.2);
  if (gora - rOd > 2 && !F.tylkoDach) {
    rura(R, uklad(k >= 0 ? granice[k + (k === 0 ? 1 : 0)] + (k === 0 ? 0.3 : -0.3) : L - 0.35, 0), ile, 0, rOd, gora - 0.3);
    if (los() < 0.7) rura(R, uklad(0.35, 0), ile, 0, Math.max(odY, F.parter + 0.4), gora - 0.3);
  }
  // kable nad parterem: wiązka przewodów z uchwytami i jedno odejście do antresoli
  if (F.sklepy && odY < F.parter) {
    const n = 1 + Math.floor(los() * 2);
    for (let c = 0; c < n; c++) {
      const y = F.parter - 0.4 + c * 0.1;
      R.krzywa((q) => punkt(0.3 + q * (L - 0.6), y - 0.14 * Math.sin(q * Math.PI * 3) ** 2, 0.06 + 0.03 * c), 12, 0.012, 0.65);
      ile.kable++;
    }
    const b = F.przesla.findIndex((p) => !p.klatka);
    R.krzywa((q) => punkt(srodki[b] + 1.2 + 0.3 * Math.sin(q * 3), F.parter - 0.35 + q * 1.4, 0.07), 5, 0.01, 0.55);
  }

  // dach: attyka z balustradą albo pełna, i rzeczy z zestawu (inny niż w budynkach w tym samym kadrze)
  if (dach) {
    const fd = (uu, v, d) => punkt(uu, gora + v, d);
    const pelna = F.uklad ? false : los() < 0.4;
    R.k(punkt(0.1, gora + 1.0, 0.02), punkt(L - 0.1, gora + 1.0, 0.02), 0.016, 0.75);
    if (pelna) {
      R.k(punkt(0.1, gora + 0.85, 0.02), punkt(L - 0.1, gora + 0.85, 0.02), 0.011, 0.5);
      for (const u of [0.1, L - 0.1]) R.k(punkt(u, gora, 0.02), punkt(u, gora + 1.0, 0.02), 0.014, 0.7);
    } else {
      R.k(punkt(0.1, gora + 0.55, 0.02), punkt(L - 0.1, gora + 0.55, 0.02), 0.011, 0.5);
      const ns = Math.max(4, Math.round(L / 1.1));
      for (let s = 0; s <= ns; s++) R.k(punkt(0.1 + ((L - 0.2) * s) / ns, gora, 0.02), punkt(0.1 + ((L - 0.2) * s) / ns, gora + 1.0, 0.02), 0.012, 0.6);
    }
    let nr = F.uklad ? 0 : 1 + Math.floor(los() * (DACHY.length - 1));
    for (let i = 0; i < DACHY.length && dachyWKadrze.some((d) => d.nr === nr && roznicaKata(d.kat, F.kat) < W_KADRZE); i++) nr = 1 + (nr % (DACHY.length - 1));
    dachyWKadrze.push({ nr, kat: F.kat });
    F.dach = DACHY[nr].join('+');
    const g = Math.max(3, Math.min(F.glab - 1, 7.5)); // rzeczy w głębi dachu, nie za tylną ścianą
    let anten = 0;
    for (const rzecz of DACHY[nr]) {
      if (rzecz === 'zbiornik') zbiornik(R, fd, ile, L * 0.3, -Math.min(3.6, g * 0.55));
      if (rzecz === 'nadbudowka') {
        nadbudowka(R, fd, L * 0.74, -Math.min(2.4, g * 0.4));
        for (let s = 0; s < 7; s++) R.k(fd(L * 0.74 - 1.3 + s * 0.42, 2.56, -Math.min(3.7, g * 0.6)), fd(L * 0.74 - 1.3 + s * 0.42, 2.56, -Math.min(1.2, g * 0.2)), 0.009, 0.45);
      }
      if (rzecz === 'antena') antena(R, fd, ile, L * (anten++ ? 0.55 : 0.12), anten > 1 ? -Math.min(5.5, g * 0.8) : -1.6);
      if (rzecz === 'pranie') {
        // drążek na pranie na dachu: dwa słupki i linka z trzema rzeczami
        const a = fd(L * 0.08, 0, -Math.min(6.5, g * 0.9)), b = fd(L * 0.45, 0, -Math.min(6.8, g * 0.95));
        for (const q of [a, b]) R.k(q, q.clone().setY(q.y + 1.8), 0.014, 0.7);
        R.krzywa((s) => a.clone().lerp(b, s).setY(a.y + 1.75 - 0.15 * Math.sin(s * Math.PI)), 6, 0.01, 0.55);
        for (const s of [0.25, 0.5, 0.72]) {
          const c = a.clone().lerp(b, s);
          const y = a.y + 1.75 - 0.15 * Math.sin(s * Math.PI);
          const tt = new THREE.Vector3().subVectors(b, a).normalize();
          const kszt = [[-0.18, 0], [0.18, 0], [0.18, -0.5], [-0.18, -0.5]];
          R.plat((x, v) => c.clone().addScaledVector(tt, x).setY(y + v), kszt.map(([x, v]) => [x, v * (0.7 + 0.5 * s), 0]), 0.01, 0.6);
        }
      }
    }
  }
  // odcinek do mapy detali (bez ogólnych okien z shadera do tej wysokości; wieży tylko z dachem narysuj go do mapy nie
  // dodaje: okna z shadera na siatce budynku na całej ścianie)
  return { pola, odcinek: { a: [F.A.x, F.A.z], b: [punkt(L, 0).x, punkt(L, 0).z], gora: dach ? gora + 3.5 : gora + 0.2 } };
}

/**
 * Rysunek wszystkich frontów (druga fala, src/main.js): paczka kresek i brył na papierze dla szkicu (szkic.dodajDetale)
 * i odcinki sklepów (partery.dodaj). Zwraca obiekt dla testów i konsoli (window.__makieta.budynki).
 */
export function narysuj(scena, { szkic, partery } = {}) {
  const t0 = performance.now();
  const F = fronty().filter((f) => f.wys > 0); // fronty, których bryły są w scenie (zbudujBryly)
  const ile = { okna: 0, szyby: 0, klimatyzatory: 0, kraty: 0, suszarki: 0, rury: 0, balkony: 0, zabudowane: 0, klatka: 0, zbiorniki: 0, anteny: 0, kable: 0 };
  const wynik = { fronty: [], elementy: [], ile, ms: {} };
  const wszystkie = [], dachy = [];
  const R0 = new Rysunek(losowe(1));
  const odcinki = [];
  for (const f of F) {
    // piętra z rysunkiem: całe piętra do góry ściany (wieża: do doY)
    f.pieter = f.tylkoDach ? 0 : Math.max(0, Math.floor((Math.min(f.wys, f.doY) - f.parter + 0.3) / f.pietro));
    const R = new Rysunek(losowe(f.ziarno));
    R.lod = 0; // ok. 67-110 m od oka, ale z przybliżeniem (fov 26) jak z ok. 30 m
    const { pola, odcinek } = rysujFront(f, R, ile, wszystkie, dachy);
    if (!f.tylkoDach) odcinki.push(odcinek);
    // detale w obrysie szyldu z punktu startowego wypadają (jak w narożniku: mapa szyldów najpierw uzupełniona)
    const t = performance.now();
    if (!wynik.ms.szyldy) for (const _ of szyldyKamery().dodawaj(scena));
    bezSzyldow(R, null);
    wynik.ms.szyldy = (wynik.ms.szyldy || 0) + performance.now() - t;
    const i0 = R0.poz.length / 3;
    R0.kreski.push(...R.kreski);
    R0.poz.push(...R.poz);
    R0.ind.push(...R.ind.map((i) => i + i0));
    wynik.fronty.push({ id: f.id, bryla: f.bryla, dl: +f.L.toFixed(2), wys: +f.wys.toFixed(1), parter: f.parter, pietro: f.pietro, pieter: f.pieter, przesla: f.przesla.map((p) => (p.klatka ? 'K' : '') + p.szer), klatka: f.klatka, tynk: f.tynk, dach: f.dach || null, kresek: R.kreski.length, odcinek });
    for (const p of pola) wynik.elementy.push({ front: f.id, pietro: p.pietro, przeslo: p.przeslo, zestaw: p.zestaw, srodek: p.srodek.toArray().map((x) => +x.toFixed(2)) });
  }
  ile.kreski = R0.kreski.length;
  wynik.ms.szyldy = Math.round(wynik.ms.szyldy);
  wynik.ms.rysunek = Math.round(performance.now() - t0);
  const t1 = performance.now();
  const paczka = { kreski: R0.kreski, siatka: R0.poz.length ? R0.siatka(null) : null, odcinki };
  if (paczka.siatka) paczka.siatka.name = 'rysowane-papier';
  szkic?.dodajDetale?.([paczka]);
  wynik.ms.szkic = Math.round(performance.now() - t1);
  // sklepy przed frontami z parterem (#104): odcinek tuż przed ścianą, widoczny z daleka
  const t2 = performance.now();
  const sklepy = F.filter((f) => f.sklepy).map((f) => ({
    nazwa: f.id, n: [f.N.x, f.N.z], markizy: true, zasieg: 95, bezNapisow: f.bezNapisow || ['茶餐廳'],
    a: [f.A.x + f.N.x * 0.05, f.A.z + f.N.z * 0.05], b: [f.A.x + f.T.x * f.L + f.N.x * 0.05, f.A.z + f.T.z * f.L + f.N.z * 0.05],
  }));
  for (const o of SKLEPY_DALEJ) {
    sklepy.push({ nazwa: o.nazwa, n: o.n, markizy: true, zasieg: 95, bezNapisow: ['茶餐廳'], bezWejsc: true,
      a: [o.a[0] + o.n[0] * 0.05, o.a[1] + o.n[1] * 0.05], b: [o.b[0] + o.n[0] * 0.05, o.b[1] + o.n[1] * 0.05] });
  }
  wynik.sklepy = partery?.dodaj ? partery.dodaj(sklepy) : [];
  wynik.ms.sklepy = Math.round(performance.now() - t2);
  wynik.ms.calosc = Math.round(performance.now() - t0);
  return wynik;
}
