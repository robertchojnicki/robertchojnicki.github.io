// Trzech przechodniów (tylu, ilu współpracowników właściciela) w namalowanej części skrzyżowania.
// Stylizowane postacie jak reszta makiety, ale z proporcjami dorosłego (ok. 7,5 głowy wzrostu): głowa z fryzurą,
// nos i uszy, dłonie z kciukiem, buty z noskiem; fałdy ubrania, szwy, sznurówki i rysy twarzy rysuje tusz szkicu.
// Chodzą tam i z powrotem po stałych trasach: ruszają i zwalniają płynnie, zawracają obrotem, ręce i nogi machają
// naprzemiennie, kolana zginają się w przenoszeniu nogi, ciało faluje, biodra i barki skręcają się przeciwnie.
// Do tego kilka osób stojących (czekają na światłach, rozmawiają, patrzą w telefon, ręce w kieszeniach), żeby ulica
// nie była pusta (zgłoszenie #26): te same postacie w swobodnych pozach (ciężar na jednej nodze), nieruchome
// i scalone w dwie siatki dla wszystkich. ?ruch=0 (zamrożenie do testów) i prefers-reduced-motion zatrzymują chód.
// Bryły jednej części ciała są scalone w jedną siatkę (kolory w wierzchołkach), żeby nie przybyło wywołań rysowania.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { UKLAD } from './ulica.js';

// Trasy: odcinek [od, do] w (x, z); postać chodzi tam i z powrotem. Chodnik ma 0,15 m, jezdnia 0.
const TRASY = [
  { od: [-5.6, 9.5], do: [-5.6, 17.0], tempo: 0.85 }, // chodnik Portland pod rogiem SW
  { od: [-6.7, -8.8], do: [-6.7, 3.0], tempo: 0.75 }, // przejście przez Changsha
  { od: [-6.0, 3.2], do: [4.6, 3.2], tempo: 0.95 }, // przejście przez Portland (z 3,2: omija słup latarni w (-5, 3,8))
];
// rzecz: plecak, kubek kawy (prawa ręka go trzyma) albo torba na ramię; parasoli nie ma (w makiecie nie ma pogody)
// fryzura: krotkie, kucyk, kok albo bob; skala: wzrost względem 1,76 m
const STROJE = [
  { kurtka: 0x4a6aa8, spodnie: 0x3a3a48, wlosy: 0x2a1e18, rzecz: 'plecak', fryzura: 'krotkie', skala: 1.02 },
  { kurtka: 0xc0464e, spodnie: 0x463e50, wlosy: 0x3a2618, rzecz: 'kubek', fryzura: 'kucyk', skala: 0.96 },
  { kurtka: 0xd0b060, spodnie: 0x34343e, wlosy: 0x1e1814, rzecz: 'torba', fryzura: 'kok', skala: 0.98 },
];
// stojący: miejsce (x, z), obrót (0: twarzą ku +z), strój, poza; poza drogą wzroku z punktu startowego na witryny rogu SW
const STOJACY = [
  { p: [4.25, 4.1], obrot: -Math.PI / 2, stroj: { kurtka: 0x5a7a5a, spodnie: 0x2e2e38, wlosy: 0x1a1410, rzecz: 'torba', fryzura: 'bob', skala: 0.97 }, poza: 'czeka' },
  { p: [4.9, -12.4], obrot: 2.4, stroj: { kurtka: 0x8a5a9a, spodnie: 0x3a3440, wlosy: 0x2a1a12, rzecz: null, fryzura: 'kucyk', skala: 0.95 }, poza: 'rozmowa' },
  { p: [5.55, -13.2], obrot: -0.75, stroj: { kurtka: 0x404a58, spodnie: 0x26262e, wlosy: 0x141010, rzecz: 'plecak', fryzura: 'krotkie', skala: 1.03 }, poza: 'kieszenie' },
  { p: [-5.9, 22.6], obrot: Math.PI / 2 + 0.3, stroj: { kurtka: 0xb87a3a, spodnie: 0x3a3a46, wlosy: 0x2a2018, rzecz: null, fryzura: 'krotkie', skala: 1.0 }, poza: 'telefon' },
  { p: [-6.4, 27.5], obrot: Math.PI / 2, stroj: { kurtka: 0x6a8ab0, spodnie: 0x40404a, wlosy: 0x3a2a1e, rzecz: 'torba', fryzura: 'kok', skala: 0.96 }, poza: 'czeka' },
  { p: [-15.5, -8.6], obrot: 0.2, stroj: { kurtka: 0xa04040, spodnie: 0x30303a, wlosy: 0x18120e, rzecz: 'plecak', fryzura: 'bob', skala: 0.98 }, poza: 'telefon' },
  { p: [-18.2, -8.8], obrot: -0.4, stroj: { kurtka: 0xd8d0b8, spodnie: 0x2a2a34, wlosy: 0x221814, rzecz: null, fryzura: 'krotkie', skala: 1.01 }, poza: 'kieszenie' },
];
const SKORA = 0xc49a78, BUTY = 0x1c1a1a, KUBEK = 0xe8e0d0;
const CHODNIK = 0.15;
const [px0, px1] = UKLAD.portland.jezdnia, [cz0, cz1] = UKLAD.changsha.jezdnia;
// jezdnia to pas Portland ALBO pas Changsha; chodnik jest poza oboma pasami
const naChodniku = (x, z) => !(x > px0 && x < px1) && !(z > cz0 && z < cz1);

// --- wymiary ciała (m, postać 1,76 m stojąca na y = 0, przód to +z) ---
const BIODRO = 0.88, UDO = 0.42, PODUDZIE = 0.39; // staw biodrowy, długości ud i podudzi (but sięga 0,07 niżej)
const BIODRO_X = 0.085, BARK_X = 0.18, BARK_Y = 1.43; // stawy bioder i ramion
const RAMIE = 0.29, PRZEDRAMIE = 0.25, DLON_Y = -0.32; // dłoń: środek w układzie przedramienia
const PAS = 0.97, SZYJA = 1.53; // obrót tułowia (talia) i głowy (szczyt szyi)
const GLEBIA = 0.7; // tułów i biodra są płytsze niż szersze (spłaszczenie w osi z)
// profil tułowia (promień, wysokość) od dołu kurtki do szyi
const PROFIL = [[0.148, 0.9], [0.15, 0.98], [0.145, 1.08], [0.152, 1.2], [0.165, 1.32], [0.168, 1.39], [0.15, 1.45], [0.1, 1.49], [0.05, 1.505]];
const rTulowia = (y) => {
  for (let i = 1; i < PROFIL.length; i++) {
    const [r0, y0] = PROFIL[i - 1], [r1, y1] = PROFIL[i];
    if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return PROFIL[PROFIL.length - 1][0];
};
const przod = (y) => rTulowia(y) * GLEBIA + 0.004; // przód tułowia na wysokości y, tuż nad kurtką
const tyl = (y) => -przod(y);

// Detal ubrania i rzeczy: cienkie bryły w kolorze tuszu (szkic.js daje im kolor kreski, bez papieru i obrysu),
// ruszają się razem z kończynami. Kilka elementów jednego rodzaju w jednej siatce (mniej wywołań rysowania).
const TUSZ = new THREE.MeshBasicMaterial({ color: 0x1c1c24 });
// Kształty części zależą tylko od strony ciała i fryzury, nie od stroju: każdy kształt powstaje raz (PAMIEC, klucz),
// a kolejne postacie biorą tę samą geometrię (dziesięć postaci, a liczenie brył i scalanie jak dla kilku).
const PAMIEC = new Map();
const zPamieci = (klucz, zrob) => { if (!PAMIEC.has(klucz)) PAMIEC.set(klucz, zrob()); return PAMIEC.get(klucz); };
// faldy: ile z tych elementów to fałdy ubrania (zgniecenia przy stawach, naciągnięcia); geometrie(): lista geometrii
function tusz(klucz, geometrie, faldy = 0) {
  const { g, ile } = zPamieci('t:' + klucz, () => {
    const lista = geometrie();
    return { g: mergeGeometries(lista.map((x) => bezUv(x.index ? x.toNonIndexed() : x)), false), ile: lista.length };
  });
  const m = new THREE.Mesh(g, TUSZ);
  m.userData.tusz = ile; // ile elementów (kołnierz, zamek, fałda...) w tej siatce
  if (faldy) m.userData.faldy = faldy;
  return m;
}
const bezUv = (g) => { g.deleteAttribute('uv'); return g; };
// pręcik (walec) od a do b
function precik(a, b, r = 0.005) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), 4, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
  g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return g;
}
// łamana z pręcików przez punkty (linia fałdy, pasmo włosów)
const lamana = (pkt, r) => mergeGeometries(pkt.slice(1).map((p, i) => bezUv(precik(pkt[i], p, r))), false);
// łuk (wycinek okręgu) wokół osi y: promień r na wysokości y, długość kątowa L ze środkiem w kącie srodek
// (0: +x, π/2: przód +z, -π/2: tył), spłaszczony w osi z jak tułów (glebia); grubość linii t
function luk(r, y, L, srodek = Math.PI / 2, t = 0.005, glebia = 1) {
  const g = new THREE.TorusGeometry(r, t, 3, Math.max(4, Math.round(L * 8)), L);
  g.rotateX(Math.PI / 2); // łuk od +x ku +z
  g.rotateY(L / 2 - srodek);
  g.scale(1, 1, glebia);
  g.translate(0, y, 0);
  return g;
}
const obwodka = (r, y, t = 0.006, glebia = 1) => luk(r, y, Math.PI * 2, Math.PI / 2, t, glebia);

// Bryły jednej części ciała w jednej siatce; kolor każdej bryły w wierzchołkach (stary widok bez szkicu go pokazuje,
// szkic i tak daje wszystkim bryłom papier z obrysem).
// geometrie(): lista geometrii (kształt z pamięci), kolory: kolor każdej z nich; pozycje i normalne wspólne
const MAT_BRYL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, emissive: 0x3a3a3a });
const _c = new THREE.Color();
function bryly(klucz, geometrie, kolory, nazwa) {
  const wzor = zPamieci('b:' + klucz, () => {
    const lista = geometrie().map((x) => bezUv(x.index ? x.toNonIndexed() : x));
    return { g: mergeGeometries(lista, false), ile: lista.map((x) => x.attributes.position.count) };
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', wzor.g.attributes.position);
  g.setAttribute('normal', wzor.g.attributes.normal);
  const k = new Float32Array(wzor.g.attributes.position.count * 3);
  let i = 0;
  wzor.ile.forEach((n, j) => {
    _c.setHex(kolory[j]);
    for (const koniec = i + n * 3; i < koniec; i += 3) { k[i] = _c.r; k[i + 1] = _c.g; k[i + 2] = _c.b; }
  });
  g.setAttribute('color', new THREE.BufferAttribute(k, 3));
  const m = new THREE.Mesh(g, MAT_BRYL);
  if (nazwa) m.name = nazwa;
  return m;
}
const w = (geo, x, y, z = 0) => geo.translate(x, y, z); // przesunięcie geometrii
const kula = (r, sx, sy, sz, x, y, z = 0, seg = 10) => w(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 3)).scale(sx, sy, sz), x, y, z);
const walec = (r0, r1, h, x, y, z = 0, seg = 8) => w(new THREE.CylinderGeometry(r0, r1, h, seg), x, y, z);
const staw = (x, y, z = 0) => { const s = new THREE.Group(); s.position.set(x, y, z); return s; };

// --- głowa z fryzurą ---
// czaszka (jajowata), żuchwa, nos, uszy w jednej siatce; włosy osobno ('wlosy'), żeby obrys szkicu oddzielił je od twarzy
const SRODEK_GLOWY = 1.645;
function wlosy(fryzura) {
  const g = [];
  const czapa = new THREE.SphereGeometry(0.1, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.56);
  czapa.rotateX(-0.35); // linia włosów z przodu nad czołem, z tyłu niżej, na karku
  g.push(w(czapa.scale(1.0, 1.12, 1.07), 0, SRODEK_GLOWY + 0.002, -0.008));
  if (fryzura === 'kucyk') g.push(w(new THREE.SphereGeometry(0.031, 8, 6).scale(1, 2.7, 1).rotateX(-0.3), 0, 1.6, -0.118)); // spływa po karku
  if (fryzura === 'kok') g.push(kula(0.045, 1, 0.9, 1, 0, 1.735, -0.075));
  if (fryzura === 'bob') { // do linii żuchwy po bokach i z tyłu, twarz odsłonięta
    const boki = new THREE.SphereGeometry(0.104, 16, 5, Math.PI / 2 + 0.95, Math.PI * 2 - 1.9, Math.PI * 0.42, Math.PI * 0.3);
    g.push(w(boki.scale(1.06, 1.12, 1.08), 0, SRODEK_GLOWY, -0.006));
  }
  return g.map((x) => w(x, 0, -SZYJA));
}
// pasma włosów i rysy twarzy (oczy, brwi, usta)
function tuszGlowy(fryzura) {
  const pasmo = (phi, t0, t1, n = 5) => {
    const p = [];
    for (let i = 0; i <= n; i++) {
      const th = t0 + ((t1 - t0) * i) / n; // od czubka (0) ku dołowi
      const v = new THREE.Vector3(0.102 * Math.sin(th) * Math.cos(phi), 0.102 * Math.cos(th) * 1.12, 0.102 * Math.sin(th) * Math.sin(phi) * 1.07);
      v.applyAxisAngle(new THREE.Vector3(1, 0, 0), -0.35);
      p.push([v.x, v.y + SRODEK_GLOWY + 0.002, v.z - 0.008]);
    }
    return lamana(p, 0.0035);
  };
  const g = [];
  for (const phi of [0.9, 1.35, 1.8, 2.25]) g.push(pasmo(phi, 0.15, 1.6)); // z przodu ku linii włosów
  for (const phi of [-0.9, -1.57, -2.2]) g.push(pasmo(phi, 0.3, fryzura === 'bob' ? 2.2 : 1.65)); // z tyłu ku karkowi
  if (fryzura === 'kucyk') g.push(w(new THREE.TorusGeometry(0.024, 0.005, 3, 10).rotateX(Math.PI / 2 - 0.3), 0, 1.66, -0.126)); // gumka
  for (const s of [-1, 1]) {
    g.push(precik([s * 0.022, 1.655, 0.096], [s * 0.045, 1.655, 0.088], 0.004)); // oko
    g.push(precik([s * 0.018, 1.678, 0.098], [s * 0.05, 1.676, 0.088], 0.0035)); // brew
  }
  g.push(precik([-0.018, 1.58, 0.087], [0.018, 1.58, 0.087], 0.0035)); // usta
  return g.map((x) => w(x, 0, -SZYJA));
}

// --- postać ---
// Hierarchia: postać → biodra (miednica, nogi) i tułów (ręce, głowa, plecak albo torba; kubek w prawej dłoni). Kończyny na zawiasach (biodro, bark)
// z drugim stawem (kolano, łokieć): userData.konczyny = { nogi, rece }, każda { zawias, staw }.
function postac({ kurtka, spodnie, wlosy: kWlosow, rzecz, fryzura = 'krotkie', skala = 1 }) {
  const g = new THREE.Group();
  const dodaj = (rodzic, obiekt) => { rodzic.add(obiekt); return obiekt; };

  // miednica (spodnie) z paskiem i rozporkiem
  const biodra = staw(0, BIODRO);
  biodra.name = 'biodra';
  const miednica = () => new THREE.LatheGeometry([[0, -0.08], [0.12, -0.07], [0.15, -0.02], [0.155, 0.05], [0.148, 0.1], [0, 0.1]].map(([r, y]) => new THREE.Vector2(r, y)), 14).scale(1, 1, 0.74);
  dodaj(biodra, bryly('miednica', () => [miednica()], [spodnie]));
  dodaj(biodra, tusz('miednica', () => [
    obwodka(0.152, 0.075, 0.007, 0.74), // pasek
    precik([0, 0.07, 0.156 * 0.74], [0, -0.03, 0.152 * 0.74], 0.004), // rozporek
    luk(0.152, 0.04, 0.5, 0.45, 0.004, 0.74), luk(0.152, 0.04, 0.5, Math.PI - 0.45, 0.004, 0.74), // kieszenie
  ]));
  g.add(biodra);

  // tułów: kurtka (profil barków, klatki i talii), okrągłe barki, szyja
  const tulow = staw(0, PAS);
  tulow.name = 'tulow';
  dodaj(tulow, bryly('tulow', () => [
    new THREE.LatheGeometry([[0, 0.9], ...PROFIL, [0, 1.51]].map(([r, y]) => new THREE.Vector2(r, y)), 16).scale(1, 1, GLEBIA),
    kula(0.064, 1, 1, 1, -0.165, 1.415), kula(0.064, 1, 1, 1, 0.165, 1.415), walec(0.045, 0.05, 0.1, 0, SZYJA),
  ].map((geo) => w(geo, 0, -PAS)), [kurtka, kurtka, kurtka, SKORA]));
  // kurtka: kołnierz, zamek, ściągacz, kieszenie, szwy; fałdy: naciągnięcie spod pach, zgniecenia nad ściągaczem i na plecach
  const FALDY_TULOWIA = 9; // tyle elementów listy F niżej
  dodaj(tulow, tusz('tulow', () => {
    const zamek = [];
    for (let y = 0.92; y <= 1.47; y += 0.055) zamek.push([0, y, przod(y)]);
    const T = [
      obwodka(0.07, 1.49, 0.011), luk(0.085, 1.465, Math.PI * 0.9, Math.PI / 2, 0.007), // kołnierz i wyłóg
      lamana(zamek, 0.005), // zamek
      obwodka(0.149, 0.92, 0.008, GLEBIA), // ściągacz
      precik([-0.12, 1.06, przod(1.06) - 0.025], [-0.055, 1.07, przod(1.07)], 0.005), precik([0.055, 1.07, przod(1.07)], [0.12, 1.06, przod(1.06) - 0.025], 0.005), // kieszenie
      precik([-0.12, 1.06, przod(1.06) - 0.025], [-0.12, 0.97, przod(0.97) - 0.025], 0.004), precik([0.12, 1.06, przod(1.06) - 0.025], [0.12, 0.97, przod(0.97) - 0.025], 0.004),
      precik([-0.16, 1.37, 0], [-0.148, 0.95, 0], 0.004), precik([0.16, 1.37, 0], [0.148, 0.95, 0], 0.004), // szwy boczne
    ];
    const F = [];
    for (const s of [-1, 1]) {
      F.push(lamana([[s * 0.14, 1.35, przod(1.35) * 0.75], [s * 0.1, 1.27, przod(1.27) * 0.97], [s * 0.065, 1.18, przod(1.18)]], 0.0045)); // spod pachy ku zamkowi
      F.push(lamana([[s * 0.15, 1.3, przod(1.3) * 0.55], [s * 0.12, 1.2, przod(1.2) * 0.85], [s * 0.1, 1.12, przod(1.12) * 0.95]], 0.004));
      F.push(lamana([[s * 0.14, 1.33, tyl(1.33) * 0.7], [s * 0.09, 1.24, tyl(1.24) * 0.98]], 0.004)); // łopatki
    }
    F.push(luk(0.146, 0.96, 0.9, Math.PI / 2 - 0.55, 0.004, GLEBIA), luk(0.146, 0.975, 0.7, Math.PI / 2 + 0.6, 0.004, GLEBIA)); // zgniecenia nad ściągaczem
    F.push(luk(0.146, 0.97, 1.1, -Math.PI / 2, 0.004, GLEBIA)); // i z tyłu
    return [...T, ...F].map((x) => w(x, 0, -PAS));
  }, FALDY_TULOWIA));

  // głowa (obraca się na szczycie szyi)
  const glowa = staw(0, SZYJA - PAS);
  glowa.name = 'glowa';
  dodaj(glowa, bryly('twarz', () => [
    kula(0.095, 1, 1.12, 1.05, 0, SRODEK_GLOWY), kula(0.072, 1, 0.85, 1, 0, 1.585, 0.018), // czaszka, żuchwa
    w(new THREE.ConeGeometry(0.014, 0.034, 5).rotateX(Math.PI / 2 + 0.3), 0, 1.627, 0.103), // nos
    kula(0.024, 0.45, 1, 0.75, -0.094, 1.64, -0.005, 7), kula(0.024, 0.45, 1, 0.75, 0.094, 1.64, -0.005, 7), // uszy
  ].map((geo) => w(geo, 0, -SZYJA)), Array(5).fill(SKORA)));
  dodaj(glowa, bryly('wlosy:' + fryzura, () => wlosy(fryzura), [kWlosow, kWlosow], 'wlosy')); // czapa i kucyk, kok albo boki
  dodaj(glowa, tusz('glowa:' + fryzura, () => tuszGlowy(fryzura)));
  dodaj(tulow, glowa);
  g.add(tulow);

  // ręce: ramię z łokciem, przedramię z mankietem i dłonią z kciukiem (jedna siatka, userData.zawiera: dlon).
  // Postać patrzy w +z, więc jej prawa strona to -x: rece[0] i nogi[0] to prawa ręka i prawa noga.
  const rece = [-1, 1].map((s) => {
    const zawias = staw(s * BARK_X, BARK_Y - PAS);
    dodaj(zawias, bryly('ramie', () => [walec(0.05, 0.043, RAMIE, 0, -RAMIE / 2), kula(0.043, 1, 1, 1, 0, -RAMIE, 0, 8)], [kurtka, kurtka]));
    // fałdy w zgięciu łokcia (od przodu) i naciągnięcie rękawu przy barku
    dodaj(zawias, tusz('ramie' + s, () => [luk(0.046, -RAMIE + 0.03, 1.3, Math.PI / 2, 0.004), luk(0.047, -RAMIE + 0.06, 1.0, Math.PI / 2 + 0.2, 0.004), luk(0.049, -0.06, 0.9, s > 0 ? 0 : Math.PI, 0.004)], 3));
    const lokiec = staw(0, -RAMIE);
    const przedramie = bryly('przedramie' + s, () => [
      walec(0.042, 0.034, PRZEDRAMIE, 0, -PRZEDRAMIE / 2),
      kula(0.04, 0.5, 1.5, 0.85, 0, DLON_Y, 0, 8), // dłoń
      w(walec(0.012, 0.01, 0.05, 0, 0, 0, 5).rotateX(0.7), -s * 0.004, DLON_Y + 0.01, 0.035), // kciuk
    ], [kurtka, SKORA, SKORA], 'przedramie');
    przedramie.userData.zawiera = ['dlon'];
    dodaj(lokiec, przedramie);
    dodaj(lokiec, tusz('przedramie' + s, () => [
      obwodka(0.036, -0.225, 0.007), obwodka(0.037, -0.2, 0.004), // mankiet
      luk(0.042, -0.03, 1.2, Math.PI / 2, 0.004), luk(0.041, -0.07, 0.8, Math.PI / 2 - 0.3, 0.004), // fałdy pod łokciem
      ...[-0.015, 0, 0.015].map((z) => precik([s * 0.023, DLON_Y - 0.02, z], [s * 0.021, DLON_Y - 0.06, z * 1.1], 0.003)), // palce
    ], 2));
    zawias.add(lokiec);
    zawias.rotation.z = s * 0.07; // ręce lekko odsunięte od tułowia
    tulow.add(zawias);
    return { zawias, staw: lokiec };
  });

  // nogi: udo z kolanem, podudzie z nogawką i butem z noskiem (jedna siatka, userData.zawiera: but)
  const nogi = [-1, 1].map((s) => {
    const zawias = staw(s * BIODRO_X, 0);
    dodaj(zawias, bryly('udo', () => [walec(0.078, 0.058, UDO, 0, -UDO / 2), kula(0.057, 1, 1, 1, 0, -UDO, 0, 8)], [spodnie, spodnie]));
    dodaj(zawias, tusz('udo' + s, () => [
      precik([0, -0.08, 0.077], [0, -UDO + 0.02, 0.058], 0.004), // kant
      lamana([[-s * 0.06, -0.02, 0.05], [-s * 0.035, -0.09, 0.068], [-s * 0.02, -0.15, 0.072]], 0.004), // fałdy w kroku
      lamana([[-s * 0.07, -0.05, 0.03], [-s * 0.05, -0.12, 0.055]], 0.004),
    ], 2));
    const kolano = staw(0, -UDO);
    const podudzie = bryly('podudzie', () => [
      walec(0.057, 0.047, PODUDZIE, 0, -PODUDZIE / 2),
      new THREE.BoxGeometry(0.095, 0.065, 0.2).translate(0, -PODUDZIE - 0.0375, 0.03), // but
      kula(0.048, 1, 0.7, 1.1, 0, -PODUDZIE - 0.04, 0.125, 8), // nosek
    ], [spodnie, BUTY, BUTY], 'podudzie');
    podudzie.userData.zawiera = ['but'];
    dodaj(kolano, podudzie);
    const P = -PODUDZIE; // kostka
    dodaj(kolano, tusz('podudzie', () => [
      obwodka(0.049, P + 0.025, 0.007), precik([0, -0.04, 0.056], [0, P + 0.03, 0.049], 0.004), // nogawka z kantem
      luk(0.057, -0.03, 1.4, -Math.PI / 2, 0.004), luk(0.056, -0.065, 1.0, -Math.PI / 2 + 0.2, 0.004), // fałdy pod kolanem
      lamana([[-0.04, P + 0.06, 0.03], [-0.015, P + 0.045, 0.048], [0.015, P + 0.06, 0.048], [0.04, P + 0.045, 0.03]], 0.004), // nogawka załamana na bucie
      lamana([[-0.045, P + 0.1, 0.02], [0, P + 0.085, 0.05], [0.045, P + 0.1, 0.02]], 0.004),
      precik([-0.05, P - 0.068, -0.07], [-0.05, P - 0.068, 0.15], 0.005), precik([0.05, P - 0.068, -0.07], [0.05, P - 0.068, 0.15], 0.005), // podeszwa
      precik([-0.05, P - 0.068, -0.07], [0.05, P - 0.068, -0.07], 0.005),
      ...[0.03, 0.06, 0.09].map((z) => precik([-0.03, P - 0.002, z], [0.03, P - 0.002, z], 0.003)), // sznurówki
      luk(0.054, P - 0.04, 2.2, Math.PI / 2, 0.004).translate(0, 0, 0.125), // nosek
    ], 4));
    zawias.add(kolano);
    biodra.add(zawias);
    return { zawias, staw: kolano };
  });
  g.userData.konczyny = { nogi, rece };
  g.userData.czlony = { biodra, tulow, glowa };
  g.userData.fryzura = fryzura;
  // co ma postać (dla testu: głowa, fryzura, dłonie, buty, fałdy ubrania)
  const czesci = { glowa: 0, wlosy: 0, dlonie: 0, buty: 0, faldy: 0, fryzura };
  g.traverse((c) => {
    if (c.name === 'glowa') czesci.glowa++;
    if (c.name === 'wlosy') czesci.wlosy++;
    if (c.userData.zawiera?.includes('dlon')) czesci.dlonie++;
    if (c.userData.zawiera?.includes('but')) czesci.buty++;
    if (c.userData.faldy) czesci.faldy += c.userData.faldy;
  });
  g.userData.czesci = czesci;
  g.scale.setScalar(skala);

  // --- rzecz ---
  if (rzecz === 'plecak') {
    const p = new THREE.Group();
    p.name = 'plecak';
    p.userData.rzecz = true;
    const z0 = tyl(1.2) - 0.07;
    p.add(bryly('plecak', () => [new THREE.BoxGeometry(0.28, 0.36, 0.14).translate(0, 1.2 - PAS, z0), new THREE.BoxGeometry(0.2, 0.13, 0.06).translate(0, 1.08 - PAS, z0 - 0.09)], [kurtka, kurtka]));
    p.add(tusz('plecak', () => [
      lamana([[-0.1, 1.42, przod(1.42) * 0.5], [-0.105, 1.3, przod(1.3)], [-0.11, 1.12, przod(1.12)]], 0.009), // szelki przez ramiona
      lamana([[0.1, 1.42, przod(1.42) * 0.5], [0.105, 1.3, przod(1.3)], [0.11, 1.12, przod(1.12)]], 0.009),
      precik([-0.1, 1.42, przod(1.42) * 0.5], [-0.1, 1.37, z0 + 0.07], 0.009), precik([0.1, 1.42, przod(1.42) * 0.5], [0.1, 1.37, z0 + 0.07], 0.009),
      precik([-0.13, 1.33, z0 - 0.071], [0.13, 1.33, z0 - 0.071], 0.005), // zamek klapy
      precik([-0.09, 1.14, z0 - 0.121], [0.09, 1.14, z0 - 0.121], 0.004),
    ].map((x) => w(x, 0, -PAS))));
    tulow.add(p);
  } else if (rzecz === 'torba') {
    const t = new THREE.Group();
    t.name = 'torba';
    t.userData.rzecz = true;
    const x0 = -0.215, xb = x0 - 0.041;
    t.add(bryly('torba', () => [new THREE.BoxGeometry(0.08, 0.22, 0.28).translate(x0, 0.97 - PAS, -0.02)], [kurtka]));
    t.add(tusz('torba', () => [
      lamana([[0.14, 1.44, 0.02], [0.0, 1.3, przod(1.3)], [-0.15, 1.13, przod(1.13) * 0.8], [x0, 1.08, 0.05]], 0.008), // pasek przez pierś
      lamana([[0.14, 1.44, 0.02], [0.0, 1.3, tyl(1.3)], [-0.15, 1.13, tyl(1.13) * 0.8], [x0, 1.08, -0.09]], 0.008), // i przez plecy
      precik([xb, 1.07, -0.15], [xb, 1.07, 0.11], 0.005), precik([xb, 1.07, -0.15], [xb, 0.98, -0.15], 0.005), // klapa
      precik([xb, 1.07, 0.11], [xb, 0.98, 0.11], 0.005), precik([xb, 0.98, -0.15], [xb, 0.98, 0.11], 0.005),
      precik([xb - 0.002, 1.01, -0.02], [xb - 0.002, 0.97, -0.02], 0.011), // sprzączka
    ].map((x) => w(x, 0, -PAS))));
    tulow.add(t);
    rece[0].zawias.rotation.z = -0.15; // prawa ręka omija torbę (torba na prawym boku)
  } else if (rzecz === 'kubek') {
    // kubek kawy na wynos w prawej dłoni; ustawiany pionowo w każdej klatce (pion() niżej)
    const k = new THREE.Group();
    k.name = 'kubek';
    k.userData.rzecz = true;
    k.add(bryly('kubek', () => [walec(0.042, 0.032, 0.12, 0, 0, 0, 10)], [KUBEK]));
    k.add(tusz('kubek', () => {
      const linie = [];
      for (const [r, y] of [[0.044, 0.06], [0.04, 0.03], [0.036, -0.02], [0.032, -0.06]]) linie.push(obwodka(r, y, 0.004)); // wieczko, opaska, dno
      linie.push(precik([-0.02, 0.075, 0], [0.02, 0.075, 0], 0.006)); // wieczko z otworem
      for (let i = 0; i < 4; i++) { // pionowe przetłoczenia na opasce
        const a = Math.PI * (0.2 + i * 0.2);
        linie.push(precik([0.04 * Math.cos(a), 0.03, 0.04 * Math.sin(a)], [0.036 * Math.cos(a), -0.02, 0.036 * Math.sin(a)], 0.003));
      }
      return linie;
    }));
    k.position.set(0.045, DLON_Y + 0.01, 0.03); // przy wnętrzu prawej dłoni
    rece[0].staw.add(k);
    g.userData.kubek = k;
    g.userData.trzymaKubek = true;
  }
  return g;
}

// Pozy stojących: ciężar na jednej nodze (biodro tej strony wyżej, druga noga luźno ugięta), barki skręcone przeciwnie.
function ustawPoze(o, poza) {
  const { nogi, rece } = o.userData.konczyny;
  const { biodra, tulow, glowa } = o.userData.czlony;
  // kontrapost: wspólny dla wszystkich póz
  biodra.rotation.z = 0.045;
  tulow.rotation.z = -0.05;
  nogi[0].zawias.rotation.set(-0.1, -0.15, -0.05); // luźna (prawa) noga lekko z przodu, stopa na zewnątrz
  nogi[0].staw.rotation.x = 0.16;
  nogi[1].zawias.rotation.z = -0.045;
  for (const r of rece) { r.zawias.rotation.x = 0.03; r.staw.rotation.x = -0.18; }
  glowa.rotation.z = 0.04;
  if (poza === 'telefon') { // lewa ręka z telefonem przed sobą, głowa pochylona nad nim
    rece[1].zawias.rotation.set(-0.45, 0, 0.12);
    rece[1].staw.rotation.x = -1.45;
    const tel = new THREE.BoxGeometry(0.07, 0.13, 0.012);
    tel.rotateX(-0.9);
    const t = new THREE.Mesh(tel);
    t.position.set(-0.01, DLON_Y + 0.02, 0.04);
    rece[1].staw.add(t);
    glowa.rotation.x = 0.38;
    tulow.rotation.x = 0.05;
  } else if (poza === 'rozmowa') { // prawa ręka uniesiona w geście, głowa przechylona ku rozmówcy
    rece[0].zawias.rotation.set(-0.4, 0, -0.25);
    rece[0].staw.rotation.x = -1.15;
    glowa.rotation.set(0.05, 0.25, -0.06);
    tulow.rotation.y = 0.1;
  } else if (poza === 'kieszenie') { // ręce w kieszeniach kurtki: łokcie odchylone, dłonie przy biodrach
    for (const [i, s] of [[0, -1], [1, 1]]) {
      rece[i].zawias.rotation.set(0.18, 0, s * 0.22);
      rece[i].staw.rotation.set(-0.55, 0, -s * 0.18);
    }
    glowa.rotation.set(-0.05, -0.2, 0.02);
  } else { // czeka: ręce luźno w dół, jedna lekko do przodu, rozgląda się
    rece[1].zawias.rotation.x = -0.12;
    rece[1].staw.rotation.x = -0.35;
    glowa.rotation.y = 0.3;
  }
}

// Stojący: każda postać w swojej pozie, potem wszystkie bryły w jednej siatce i wszystkie detale tuszu w drugiej.
function stojacy() {
  const bryly = [], tuszowe = [], czesci = [];
  let ileTuszu = 0, ileFald = 0;
  for (const { p: [x, z], obrot, stroj, poza } of STOJACY) {
    const o = postac(stroj);
    ustawPoze(o, poza);
    czesci.push({ ...o.userData.czesci, poza });
    o.position.set(x, naChodniku(x, z) ? CHODNIK : 0, z);
    o.rotation.y = obrot;
    o.updateMatrixWorld(true);
    o.traverse((c) => {
      if (!c.isMesh) return;
      const g = (c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone()).applyMatrix4(c.matrixWorld);
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      if (c.userData.tusz) { tuszowe.push(g); ileTuszu += c.userData.tusz; ileFald += c.userData.faldy || 0; } else bryly.push(g);
    });
  }
  const grupa = new THREE.Group();
  grupa.name = 'stojacy';
  grupa.userData.postaci = STOJACY.length;
  grupa.userData.czesci = czesci; // co ma każda postać (głowa, fryzura, dłonie, buty, fałdy) i w jakiej pozie stoi
  grupa.add(new THREE.Mesh(mergeGeometries(bryly, false), new THREE.MeshStandardMaterial({ color: 0x6a6a78, roughness: 0.8, emissive: 0x6a6a78, emissiveIntensity: 0.3 })));
  const t = new THREE.Mesh(mergeGeometries(tuszowe, false), TUSZ);
  t.userData.tusz = ileTuszu;
  t.userData.faldy = ileFald;
  grupa.add(t);
  return grupa;
}

// --- chód ---
const POSTOJ = 1.6; // s na końcu trasy (obrót w miejscu)
const ROZRUCH = 0.7; // s ruszania i zwalniania
const KROK = 5.2; // rad fazy kroku na metr: krok ok. 0,6 m, tyle, ile stopa przesuwa się pod biodrem (bez ślizgania)
const MACH = 0.34; // rad wychylenia uda w przód i w tył
const NOGA = BIODRO; // od stawu biodrowego do podeszwy
const PODESZWA = PODUDZIE + 0.07; // od kolana do podeszwy
// wysokość chodnika płynnie: przy krawężniku postać wchodzi i schodzi na ok. 0,7 m drogi (bez skoku o 0,15 m)
const za = (v, a, b) => (v <= a ? a - v : v >= b ? v - b : -Math.min(v - a, b - v)); // odległość poza pasem [a, b]
function wysokoscChodnika(x, z) {
  const poza = Math.min(za(x, px0, px1), za(z, cz0, cz1)); // dodatnia na chodniku, ujemna na jezdni
  return CHODNIK * smooth(Math.min(1, Math.max(0, poza / 0.7 + 0.5)));
}
const smooth = (x) => x * x * (3 - 2 * x);
// odcinek z płynnym ruszaniem i zwalnianiem: droga i względna prędkość po czasie u (czas całości tc = T + ROZRUCH)
function droga(u, tc, tempo) {
  const a = ROZRUCH;
  if (u < a) return [(tempo * u * u) / (2 * a), u / a];
  if (u > tc - a) return [tempo * (tc - a - ((tc - u) * (tc - u)) / (2 * a)), (tc - u) / a];
  return [tempo * (u - a / 2), 1];
}
// Ustawia postać w chwili t (s): miejsce na trasie, obrót, stawy. Czysta funkcja czasu (test liczy z niej przebieg).
// Miejsce na trasie w chwili t: droga od początku, prędkość względna, kierunek (+1 tam, -1 z powrotem), obrót przy
// zawracaniu i (x, z). Czysta funkcja czasu: z niej korzysta też jadąca taksówka (src/jazda.js), żeby nie wjechać
// w przechodnia na przejściu.
function naTrasie({ od, dok, dl, tempo, faza }, t) {
  const tc = dl / tempo + ROZRUCH;
  const cykl = 2 * tc + 2 * POSTOJ;
  const u = (((t + faza * 5) % cykl) + cykl) % cykl;
  let d, v = 0, kier, obrot = 0;
  if (u < tc) { [d, v] = droga(u, tc, tempo); kier = 1; } else if (u < tc + POSTOJ) { d = dl; kier = 1; obrot = smooth((u - tc) / POSTOJ); } else if (u < 2 * tc + POSTOJ) { const [s, vv] = droga(u - tc - POSTOJ, tc, tempo); d = dl - s; v = vv; kier = -1; } else { d = 0; kier = -1; obrot = smooth((u - 2 * tc - POSTOJ) / POSTOJ); }
  return { d, v, kier, obrot, x: od.x + ((dok.x - od.x) * d) / dl, z: od.y + ((dok.y - od.y) * d) / dl };
}
const TRASY_CHODU = TRASY.map((trasa, i) => {
  const od = new THREE.Vector2(...trasa.od), dok = new THREE.Vector2(...trasa.do);
  return { od, dok, dl: od.distanceTo(dok), tempo: trasa.tempo, faza: i * 3.7 };
});
/** Miejsca (x, z) chodzących w chwili t (s) i stojących: dla jadącej taksówki (src/jazda.js) i testów. */
export const miejscaChodzacych = (t) => TRASY_CHODU.map((tr) => { const { x, z } = naTrasie(tr, t); return [x, z]; });
const MIEJSCA_STOJACYCH = STOJACY.map(({ p }) => [...p]);
function ustawChod(p, t) {
  const { od, dok, dl, faza } = p.userData.trasa;
  const { d, v, kier, obrot, x, z } = naTrasie(p.userData.trasa, t);
  const ziemia = wysokoscChodnika(x, z);
  p.userData.ziemia = ziemia;
  p.rotation.y = Math.atan2((dok.x - od.x) * kier, (dok.y - od.y) * kier) + obrot * Math.PI; // zawraca w lewo, płynnie
  // faza kroku z przebytej drogi (stopy nie ślizgają się przy ruszaniu); amplituda rośnie z prędkością
  const A = v ** 0.8;
  const f = (kier > 0 ? d : dl - d) * KROK + faza;
  const { nogi, rece } = p.userData.konczyny;
  let noga = 0; // najdłuższa w pionie noga (ta, która stoi na ziemi)
  for (let i = 0; i < 2; i++) {
    const psi = f + i * Math.PI;
    const udo = MACH * A * Math.sin(psi); // dodatni: noga w tył
    // kolano zgina się w przenoszeniu nogi (noga idzie do przodu), najmocniej zaraz po oderwaniu stopy
    const kolano = 0.04 + A * 0.7 * Math.max(0, -Math.cos(psi + 0.4)) ** 1.5;
    nogi[i].zawias.rotation.x = udo;
    nogi[i].staw.rotation.x = kolano;
    // najniższy punkt podeszwy pod biodrem: pięta (0,07 m za kostką) albo nosek (0,17 m przed nią)
    const th = udo + kolano;
    noga = Math.max(noga, UDO * Math.cos(udo) + PODESZWA * Math.cos(th) + Math.max(-0.07 * Math.sin(th), 0.17 * Math.sin(th)));
    if (i === 0 && p.userData.trzymaKubek) {
      // prawa ręka trzyma kubek przed piersią: ramię w przód, przedramię w górę, lekko kołysze się w marszu
      rece[0].zawias.rotation.set(-0.32 + 0.04 * A * Math.sin(psi), 0, -0.1);
      rece[0].staw.rotation.x = -1.55;
      continue;
    }
    rece[i].zawias.rotation.x = -0.34 * A * Math.sin(psi - 0.2); // ręka tej strony w przeciwnej fazie do nogi
    rece[i].staw.rotation.x = -0.18 - A * 0.25 * (1 + Math.sin(psi - 0.2)) * 0.5; // łokieć mocniej zgięty, gdy ręka z przodu
  }
  // biodra i barki skręcają się przeciwnie, ciało lekko pochyla się w przód
  const { biodra, tulow, glowa } = p.userData.czlony;
  biodra.rotation.set(0, -0.09 * A * Math.sin(f), 0.03 * A * Math.cos(f)); // przechył miednicy w połowie podporu
  tulow.rotation.set(0.05 * A, 0.06 * A * Math.sin(f), -0.02 * A * Math.sin(f));
  glowa.rotation.set(-0.03 * A, -0.05 * A * Math.sin(f), 0);
  // stopa, na której stoi, dotyka ziemi: ciało faluje samo, najniżej w rozkroku (obie stopy na ziemi)
  p.position.set(x, ziemia - p.scale.y * (NOGA - noga), z);
  if (p.userData.kubek) pion(p.userData.kubek, p);
}
// kubek zawsze pionowo, jakkolwiek ustawione są ręka i tułów
const _q = new THREE.Quaternion();
const _qp = new THREE.Quaternion();
function pion(k, p) {
  k.parent.updateWorldMatrix(true, false);
  k.parent.getWorldQuaternion(_q);
  k.quaternion.copy(_q.invert().multiply(p.getWorldQuaternion(_qp)));
}

// wspólny zegar ruchu ulicy (s od wczytania modułu): chód i jadąca taksówka (src/jazda.js) liczą od tej samej chwili
const T0 = performance.now();
export const czasRuchu = () => (performance.now() - T0) / 1000;
const zamrozone = new URLSearchParams(location.search).get('ruch') === '0';
const spokojnie = matchMedia('(prefers-reduced-motion: reduce)');
const CHWILA_STOP = 7.3; // s: chwila, w której stają przy ?ruch=0 i prefers-reduced-motion (wszyscy w marszu)

export function dodajPrzechodniow(scena) {
  const grupa = new THREE.Group();
  grupa.name = 'przechodnie';
  const ludzie = TRASY.map((_, i) => {
    const p = postac(STROJE[i]);
    p.userData.trasa = TRASY_CHODU[i];
    p.userData.postaci = 1;
    p.userData.zeruj = () => { p.position.y = p.userData.ziemia ?? 0; }; // dla testu: bez falowania (mierzy wzrost)
    p.userData.dlonY = DLON_Y; // dla testu: środek dłoni w układzie przedramienia
    grupa.add(p);
    return p;
  });
  grupa.add(stojacy());
  grupa.userData.stojacyMiejsca = MIEJSCA_STOJACYCH; // dla testu jadącej taksówki
  scena.add(grupa);
  grupa.userData.ustaw = (t) => { for (const p of ludzie) ustawChod(p, t); };
  grupa.userData.ustaw(CHWILA_STOP);

  // własna pętla animacji (jak pojawianie w model.js), żeby pętla klatki w main.js nie musiała o tym wiedzieć
  let stoja = false;
  const krok = () => {
    const stop = zamrozone || spokojnie.matches;
    if (stop && !stoja) grupa.userData.ustaw(CHWILA_STOP);
    else if (!stop) grupa.userData.ustaw(czasRuchu());
    stoja = stop;
    requestAnimationFrame(krok);
  };
  requestAnimationFrame(krok);
  return grupa;
}
