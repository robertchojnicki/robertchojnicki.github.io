// Przechodnie w namalowanej części skrzyżowania (zgłoszenia #26, #41, #63, #88): Mong Kok jest zatłoczony, więc ludzi
// jest sporo i każdy jest inny. Stylizowane postacie jak reszta makiety, z proporcjami dorosłego (ok. 7,5 głowy
// wzrostu) albo dziecka (większa głowa): głowa z fryzurą, nos i uszy, dłonie z kciukiem, buty z noskiem; fałdy
// ubrania, szwy, guziki, sznurówki i rysy twarzy rysuje tusz szkicu.
// Różnią się wzrostem, tuszą, ubraniem (kurtka, koszula z podwiniętymi rękawami, sukienka), rzeczą (plecak, torba na
// ramię, kubek kawy, torba z zakupami w ręce), fryzurą i wiekiem (starsza osoba pochylona, idzie wolno i drobnym
// krokiem; dziecko idzie z dorosłym za rękę).
// Chodzą po pętlach z zaokrąglonymi rogami (zawracają łukiem, nie w miejscu), każdy własnym tempem i długością
// kroku, nieregularnie (przyspiesza i zwalnia), zwalnia w łukach, ale nigdy nie staje (#88: przystanki dawały
// postacie zastygłe w pozie kroku). Stojących jest mniej (#88), każdy w jednej starannej pozie (oparty o ścianę,
// z telefonem, rozmowa dwóch osób, z zakupami, para przy witrynie, ręce w kieszeniach), obiema stopami na ziemi,
// z nieruchomymi nogami: rusza się tylko głowa i oddech. Scaleni w dwie siatki dla wszystkich. Ani stojący, ani
// chodzący w chwili zamrożenia nie zasłaniają z kadru
// startowego witryn i neonów projektów. Bez parasoli (w makiecie nie ma pogody) i bez cieni (cienie tylko pod
// taksówkami w dzień, decyzja właściciela z #62). ?ruch=0 (zamrożenie do testów) i prefers-reduced-motion
// zatrzymują chód: chodzący stoją wtedy spokojnie, obiema stopami na ziemi, nie w pół kroku (#88). Bryły jednej części ciała są scalone w jedną siatkę (kolory w wierzchołkach).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { UKLAD } from './ulica.js';

const SKORA = 0xc49a78, BUTY = 0x1c1a1a, KUBEK = 0xe8e0d0, SIWE = 0xb8b4ac, TORBA_ZAKUPY = 0xe8e4dc;
const CHODNIK = 0.15;
const [px0, px1] = UKLAD.portland.jezdnia, [cz0, cz1] = UKLAD.changsha.jezdnia;
// jezdnia to pas Portland ALBO pas Changsha; chodnik jest poza oboma pasami
const naChodniku = (x, z) => !(x > px0 && x < px1) && !(z > cz0 && z < cz1);

// Opis człowieka: ubior (kurtka, koszula, sukienka), kolor (góra), dol (spodnie albo rajstopy), wlosy (kolor),
// rzecz (plecak, torba, kubek, zakupy albo nic), fryzura (krotkie, kucyk, kok, bob, lysina), wzrost (m), tusza
// (1: szczupły jak dawniej, do 1,22), wiek (dorosly, starszy, dziecko).
// Chodzący: kolejność ważna dla jadącej taksówki (src/jazda.js, PRZEJSCIA): 1 chodzi przez pasy przez Changsha,
// 2 przez pasy przez Portland. Trasa: pętla (rogi prostokąta, r: promień zaokrąglenia), tempo (m/s), krok (m),
// faza (s: przesunięcie w pętli), para: wspólna trasa dwóch osób idących obok siebie (przesuniecie w bok od osi pary,
// + w prawo). Bez przystanków (#88).
const TRASY = {
  // chodnik zachodni Portland, od latarni w z = 18 do z = 37,5
  portland: { pkt: [[-5.55, 16.8], [-5.55, 37.6], [-6.15, 37.6], [-6.15, 16.8]], r: 0.3, tempo: 1.22, krok: 0.74, faza: 0.0 },
  // przejście przez Changsha: x od -7,25 do -6,35 (pasy od -8,2 do -5,2); na północy zawraca dalej na chodniku (jak
  // niżej przejście przez Portland: dłuższe przerwy dla jadącej taksówki, #88)
  changsha: { pkt: [[-6.35, 2.85], [-6.35, -10.6], [-7.25, -10.6], [-7.25, 2.85]], r: 0.45, tempo: 0.86, krok: 0.58, faza: 1.5 },
  // przejście przez Portland: z od 2,65 do 3,25 (pasy od 2,2 do 5,2; omija słup latarni w (-5, 3,8) i słupek w (-4,9, 2,3));
  // na wschodzie zawraca dalej na chodniku (#88: bez czekania przy krawężniku jadąca taksówka potrzebuje dłuższych
  // przerw, gdy nikogo nie ma na pasach)
  portlandPasy: { pkt: [[-5.75, 2.65], [6.2, 2.65], [6.2, 3.25], [-5.75, 3.25]], r: 0.3, tempo: 0.95, krok: 0.64, faza: 2.3 },
  // chodnik południowy Changsha przy sklepach (bliżej jezdni zasłaniają ją z kadru startowego stojące taksówki), od
  // x = -22,6 do -17,6: starsza osoba
  changshaPold: { pkt: [[-17.6, 3.45], [-22.6, 3.45], [-22.6, 4.05], [-17.6, 4.05]], r: 0.3, tempo: 0.62, krok: 0.48, faza: 5.0 },
  // para (dorosły z dzieckiem) na chodniku zachodnim Portland, bliżej sklepów
  para: { pkt: [[-7.0, 17.6], [-7.0, 30.2], [-8.0, 30.2], [-8.0, 17.6]], r: 0.5, tempo: 0.84, krok: 0.55, faza: 31.0 },
  // chodnik północny Changsha
  changshaPoln: { pkt: [[-12.5, -8.25], [-29.0, -8.25], [-29.0, -8.95], [-12.5, -8.95]], r: 0.35, tempo: 1.34, krok: 0.72, faza: 17.0 },
};
const CHODZACY = [
  { trasa: 'portland', opis: { ubior: 'koszula', kolor: 0xdcdcd4, dol: 0x3a3a48, wlosy: 0x2a1e18, rzecz: 'torba', fryzura: 'krotkie', wzrost: 1.83, tusza: 1.0, wiek: 'dorosly' } },
  { trasa: 'changsha', opis: { ubior: 'sukienka', kolor: 0xc0464e, dol: 0x2a2a30, wlosy: 0x3a2618, rzecz: 'zakupy', fryzura: 'kucyk', wzrost: 1.63, tusza: 0.96, wiek: 'dorosly' } },
  { trasa: 'portlandPasy', opis: { ubior: 'kurtka', kolor: 0xd0b060, dol: 0x34343e, wlosy: 0x1e1814, rzecz: 'kubek', fryzura: 'krotkie', wzrost: 1.75, tusza: 1.12, wiek: 'dorosly' } },
  { trasa: 'changshaPold', opis: { ubior: 'kurtka', kolor: 0x6a6a58, dol: 0x40404a, wlosy: SIWE, rzecz: 'zakupy', fryzura: 'lysina', wzrost: 1.6, tusza: 1.18, wiek: 'starszy' } },
  { trasa: 'para', przesuniecie: 0.22, para: 5, opis: { ubior: 'kurtka', kolor: 0x4a6aa8, dol: 0x3a3a48, wlosy: 0x2a1a12, rzecz: 'torba', fryzura: 'kok', wzrost: 1.68, tusza: 1.06, wiek: 'dorosly' } },
  { trasa: 'para', przesuniecie: -0.22, para: 4, opis: { ubior: 'kurtka', kolor: 0xe0a040, dol: 0x3a4a6a, wlosy: 0x2a1e18, rzecz: 'plecak', fryzura: 'krotkie', wzrost: 1.16, tusza: 1.0, wiek: 'dziecko' } },
  { trasa: 'changshaPoln', opis: { ubior: 'sukienka', kolor: 0x8a5a9a, dol: 0x2a2a34, wlosy: 0x1a1410, rzecz: 'plecak', fryzura: 'bob', wzrost: 1.71, tusza: 0.92, wiek: 'dorosly' } },
];
// Stojący: miejsce (x, z), obrót (0: twarzą ku +z), opis, poza. Oparci o ścianę stoją 0,27 m przed nią. Ustawieni
// nieregularnie (#63, poprawki): grupki po 1-3 osoby, różne odstępy i kąty, nikt w rzędzie. #88: mniej osób (10),
// wszyscy w kadrze startowym albo tuż obok: chodnik zachodni Portland od z = 26 i południowy Changsha (rozmowa od
// x = -16,2, reszta od x = -23,8, poza witrynami projektów; bliżej jezdni zasłaniają ich stojące taksówki), dwie osoby na Portland między
// postojem taksówek a pasami.
const STOJACY = [
  { p: [-9.43, 27.2], obrot: Math.PI / 2, poza: 'sciana', opis: { ubior: 'koszula', kolor: 0x9ab0c8, dol: 0x2e2e38, wlosy: 0x1a1410, rzecz: null, fryzura: 'krotkie', wzrost: 1.78, tusza: 1.22, wiek: 'dorosly' } },
  // para przy witrynie: stoi od początku (nie dochodzi), oboje pochyleni ku szybie, lekko ku sobie
  { p: [-8.85, 34.5], obrot: -Math.PI / 2 + 0.2, poza: 'witryna', opis: { ubior: 'sukienka', kolor: 0x5a7a5a, dol: 0xc49a78, wlosy: 0x2a1a12, rzecz: 'torba', fryzura: 'kok', wzrost: 1.62, tusza: 1.0, wiek: 'dorosly' } },
  { p: [-8.95, 35.25], obrot: -Math.PI / 2 - 0.25, poza: 'witryna', wariant: 1, opis: { ubior: 'kurtka', kolor: 0x3a5a7a, dol: 0x2a2a34, wlosy: 0x1a1410, rzecz: 'plecak', fryzura: 'krotkie', wzrost: 1.79, tusza: 1.05, wiek: 'dorosly' } },
  { p: [-8.3, 36.8], obrot: 0.5, poza: 'telefon', opis: { ubior: 'kurtka', kolor: 0x404a58, dol: 0x26262e, wlosy: 0x141010, rzecz: 'plecak', fryzura: 'krotkie', wzrost: 1.86, tusza: 0.95, wiek: 'dorosly' } },
  // rozmowa na Changsha bliżej rogu (#88: dawniej ściśnięta z zakupami i opartym o ścianę): dwoje ok. 1 m od siebie,
  // twarzami do siebie i lekko ku ulicy, w kadrze startowym obok siebie, na prawo od witryn projektów
  { p: [-16.2, 3.6], obrot: 1.23, poza: 'rozmowa', opis: { ubior: 'koszula', kolor: 0xe8e0c8, dol: 0x3a3440, wlosy: 0x2a2018, rzecz: null, fryzura: 'bob', wzrost: 1.58, tusza: 1.12, wiek: 'dorosly' } },
  { p: [-15.4, 4.2], obrot: -2.51, poza: 'rozmowa', wariant: 1, opis: { ubior: 'kurtka', kolor: 0xb87a3a, dol: 0x3a3a46, wlosy: 0x2a2018, rzecz: 'torba', fryzura: 'krotkie', wzrost: 1.8, tusza: 1.0, wiek: 'dorosly' } },
  // dalej oparty o ścianę (ściana od x = -23,5) i zakupy: w kadrze startowym obok siebie, nie jedno za drugim, oboje
  // przed stojącymi taksówkami (bliżej jezdni niż z = 4 i dalej niż x = -25 taksówki ich zasłaniają)
  { p: [-23.7, 4.2], obrot: -2.5, poza: 'zakupy', opis: { ubior: 'sukienka', kolor: 0x6a8ab0, dol: 0x30303a, wlosy: SIWE, rzecz: 'zakupy', fryzura: 'kok', wzrost: 1.57, tusza: 1.15, wiek: 'starszy' } },
  { p: [-23.85, 4.75], obrot: Math.PI + 0.15, poza: 'sciana', opis: { ubior: 'kurtka', kolor: 0xa04040, dol: 0x30303a, wlosy: 0x18120e, rzecz: 'plecak', fryzura: 'kucyk', wzrost: 1.69, tusza: 0.94, wiek: 'dorosly' } },
  // bliżej kamery, na Portland między postojem taksówek a pasami (w kadrze startowym na lewo od witryn)
  { p: [-6.6, 12.6], obrot: 2.5, poza: 'telefon', opis: { ubior: 'kurtka', kolor: 0x6a5a8a, dol: 0x26262e, wlosy: 0x1a1410, rzecz: 'torba', fryzura: 'kucyk', wzrost: 1.68, tusza: 0.96, wiek: 'dorosly' } },
  { p: [-5.45, 11.2], obrot: 1.9, poza: 'kieszenie', opis: { ubior: 'koszula', kolor: 0xb8c8d8, dol: 0x2a2a34, wlosy: 0x141010, rzecz: 'plecak', fryzura: 'krotkie', wzrost: 1.83, tusza: 1.25, wiek: 'dorosly' } },
];

// --- wymiary ciała (m, postać 1,76 m stojąca na y = 0, przód to +z) ---
const BIODRO = 0.88, UDO = 0.42, PODUDZIE = 0.39; // staw biodrowy, długości ud i podudzi (but sięga 0,07 niżej)
const BIODRO_X = 0.085, BARK_X = 0.18, BARK_Y = 1.43; // stawy bioder i ramion
const RAMIE = 0.29, PRZEDRAMIE = 0.25, DLON_Y = -0.32; // dłoń: środek w układzie przedramienia
const PAS = 0.97, SZYJA = 1.53; // obrót tułowia (talia) i głowy (szczyt szyi)
const GLEBIA = 0.7; // tułów i biodra są płytsze niż szersze (spłaszczenie w osi z)
const GLOWA_DZIECKA = 1.24; // dziecko ma głowę większą względem ciała
// profil tułowia (promień, wysokość) od dołu kurtki do szyi
const PROFIL = [[0.136, 0.9], [0.146, 0.98], [0.145, 1.08], [0.152, 1.2], [0.165, 1.32], [0.168, 1.39], [0.15, 1.45], [0.1, 1.49], [0.05, 1.505]];
const rTulowia = (y) => {
  for (let i = 1; i < PROFIL.length; i++) {
    const [r0, y0] = PROFIL[i - 1], [r1, y1] = PROFIL[i];
    if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return PROFIL[PROFIL.length - 1][0];
};
// zarysy (promień, wysokość) miednicy (spodnie albo spód sukienki) i spódnicy w układzie bioder; głębokość: spłaszczenie
// w osi z. Test ubrań (test_przechodnie, ubranie) sprawdza, że to, co pod spodem, mieści się w środku z zapasem obrysu.
// Miednica kończy się płasko nad stawem biodrowym (brzeg 3 cm pod nim), uda zwężają się ku górze: w kroku udo zostaje
// w środku miednicy, a spódnica rozszerza się nad kolano tak, że kolano w kroku jej nie przebija.
const MIEDNICA = [[0.155, -0.03], [0.161, 0.01], [0.161, 0.06], [0.158, 0.1]], MIEDNICA_GLEBIA = 0.78;
const DNO_MIEDNICY = [[0, -0.05], [0.13, -0.045]];
const UDO_PROFIL = [[0, 0.004], [0.05, 0], [0.062, -0.04], [0.074, -0.1], [0.072, -0.18]]; // dalej do kolana: 0,058
const SPODNICA = [[0.16, 0.1], [0.172, 0.0], [0.21, -0.14], [0.27, -0.33], [0.278, -0.35]], SPODNICA_GLEBIA = 0.92;
const przod = (y) => rTulowia(y) * GLEBIA + 0.004; // przód tułowia na wysokości y, tuż nad kurtką
const tyl = (y) => -przod(y);

// Detal ubrania i rzeczy: cienkie bryły w kolorze tuszu (szkic.js daje im kolor kreski, bez papieru i obrysu),
// ruszają się razem z kończynami. Kilka elementów jednego rodzaju w jednej siatce (mniej wywołań rysowania).
const TUSZ = new THREE.MeshBasicMaterial({ color: 0x1c1c24 });
// Kształty części zależą tylko od strony ciała, ubioru i fryzury, nie od koloru: każdy kształt powstaje raz (PAMIEC,
// klucz), a kolejne postacie biorą tę samą geometrię (dwadzieścia postaci, a liczenie brył jak dla kilku).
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
// profil bryły obrotowej od dołu do góry: LatheGeometry z punktami od góry ma ściany do środka (szkic pokazałby wtedy
// zamiast papieru ciemny obrys: spódnica i uda jak ciemne szorty, spod których wystają jasne nogi)
const odDolu = (profil) => [...profil].sort((a, b) => a[1] - b[1]).map(([r, y]) => new THREE.Vector2(r, y));
const kula = (r, sx, sy, sz, x, y, z = 0, seg = 10) => w(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 3)).scale(sx, sy, sz), x, y, z);
const walec = (r0, r1, h, x, y, z = 0, seg = 8) => w(new THREE.CylinderGeometry(r0, r1, h, seg), x, y, z);
const staw = (x, y, z = 0) => { const s = new THREE.Group(); s.position.set(x, y, z); return s; };

// --- głowa z fryzurą ---
// czaszka (jajowata), żuchwa, nos, uszy w jednej siatce; włosy osobno ('wlosy'), żeby obrys szkicu oddzielił je od twarzy
const SRODEK_GLOWY = 1.645;
function wlosy(fryzura) {
  const g = [];
  if (fryzura === 'lysina') { // łysina: włosy tylko wieńcem nad uszami i z tyłu
    const wieniec = new THREE.SphereGeometry(0.103, 16, 4, Math.PI / 2 + 0.75, Math.PI * 2 - 1.5, Math.PI * 0.36, Math.PI * 0.2);
    g.push(w(wieniec.scale(1.04, 1.12, 1.07), 0, SRODEK_GLOWY, -0.006));
    return g.map((x) => w(x, 0, -SZYJA));
  }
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
// pasma włosów i rysy twarzy (oczy, brwi, usta); u starszej osoby zmarszczki na czole
function tuszGlowy(fryzura, starszy) {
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
  if (fryzura === 'lysina') for (const phi of [-0.9, -1.57, -2.2]) g.push(pasmo(phi, 1.2, 1.75)); // wieniec z tyłu
  else {
    for (const phi of [0.9, 1.35, 1.8, 2.25]) g.push(pasmo(phi, 0.15, 1.6)); // z przodu ku linii włosów
    for (const phi of [-0.9, -1.57, -2.2]) g.push(pasmo(phi, 0.3, fryzura === 'bob' ? 2.2 : 1.65)); // z tyłu ku karkowi
  }
  if (fryzura === 'kucyk') g.push(w(new THREE.TorusGeometry(0.024, 0.005, 3, 10).rotateX(Math.PI / 2 - 0.3), 0, 1.66, -0.126)); // gumka
  for (const s of [-1, 1]) {
    g.push(precik([s * 0.022, 1.655, 0.096], [s * 0.045, 1.655, 0.088], 0.004)); // oko
    g.push(precik([s * 0.018, 1.678, 0.098], [s * 0.05, 1.676, 0.088], 0.0035)); // brew
  }
  g.push(precik([-0.018, 1.58, 0.087], [0.018, 1.58, 0.087], 0.0035)); // usta
  if (starszy) for (const y of [1.7, 1.715]) g.push(precik([-0.03, y, 0.094], [0.03, y, 0.094], 0.0025)); // zmarszczki
  return g.map((x) => w(x, 0, -SZYJA));
}

// Detale tułowia zależne od ubioru (bez fałd, wspólnych dla wszystkich): kurtka (kołnierz, zamek, ściągacz, kieszenie),
// koszula (kołnierzyk z rogami, listwa z guzikami, kieszonka na piersi) albo sukienka (dekolt, szew w talii)
function detaleTulowia(ubior) {
  const boczne = [precik([-0.16, 1.37, 0], [-0.148, 0.95, 0], 0.004), precik([0.16, 1.37, 0], [0.148, 0.95, 0], 0.004)]; // szwy boczne
  if (ubior === 'koszula') {
    const T = [obwodka(0.066, 1.495, 0.008), ...boczne];
    for (const s of [-1, 1]) T.push(lamana([[s * 0.012, 1.49, przod(1.49) + 0.004], [s * 0.055, 1.43, przod(1.43) + 0.002], [s * 0.07, 1.485, 0.04]], 0.005)); // rogi kołnierzyka
    T.push(precik([0, 1.47, przod(1.47)], [0, 0.95, przod(0.95)], 0.004)); // listwa
    for (let y = 1.42; y > 0.95; y -= 0.09) T.push(precik([-0.008, y, przod(y) + 0.002], [0.008, y, przod(y) + 0.002], 0.007)); // guziki
    const k = [[0.05, 1.33], [0.12, 1.33], [0.12, 1.25], [0.05, 1.25]].map(([x, y]) => [x, y, przod(y) - 0.004]); // kieszonka (lewa pierś)
    T.push(lamana([...k, k[0]], 0.004));
    return T;
  }
  if (ubior === 'sukienka') {
    return [
      luk(0.11, 1.44, Math.PI * 0.9, Math.PI / 2, 0.006, GLEBIA * 1.2), // dekolt
      obwodka(0.146, 1.0, 0.006, GLEBIA), // szew w talii
      precik([-0.05, 1.3, przod(1.3)], [-0.03, 1.08, przod(1.08)], 0.004), precik([0.05, 1.3, przod(1.3)], [0.03, 1.08, przod(1.08)], 0.004), // zaszewki
      ...boczne,
    ];
  }
  const zamek = [];
  for (let y = 0.92; y <= 1.47; y += 0.055) zamek.push([0, y, przod(y)]);
  return [
    obwodka(0.07, 1.49, 0.011), luk(0.085, 1.465, Math.PI * 0.9, Math.PI / 2, 0.007), // kołnierz i wyłóg
    lamana(zamek, 0.005), // zamek
    obwodka(0.149, 0.92, 0.008, GLEBIA), // ściągacz
    precik([-0.12, 1.06, przod(1.06) - 0.025], [-0.055, 1.07, przod(1.07)], 0.005), precik([0.055, 1.07, przod(1.07)], [0.12, 1.06, przod(1.06) - 0.025], 0.005), // kieszenie
    precik([-0.12, 1.06, przod(1.06) - 0.025], [-0.12, 0.97, przod(0.97) - 0.025], 0.004), precik([0.12, 1.06, przod(1.06) - 0.025], [0.12, 0.97, przod(0.97) - 0.025], 0.004),
    ...boczne,
  ];
}

// --- postać ---
// Hierarchia: postać → biodra (miednica, spódnica, nogi) i tułów (kadłub z rzeczą na plecach albo ramieniu, ręce,
// głowa; kubek albo torba z zakupami w prawej dłoni). Kończyny na zawiasach (biodro, bark) z drugim stawem (kolano,
// łokieć): userData.konczyny = { nogi, rece }, każda { zawias, staw }. Tusza poszerza kadłub i miednicę (skala
// grupy) i pogrubia uda, wzrost to skala całej postaci, dziecko ma większą głowę.
function postac(opis) {
  const { ubior = 'kurtka', kolor, dol, wlosy: kWlosow, rzecz, fryzura = 'krotkie', wzrost = 1.76, tusza = 1, wiek = 'dorosly' } = opis;
  const dziecko = wiek === 'dziecko';
  const g = new THREE.Group();
  const dodaj = (rodzic, obiekt) => { rodzic.add(obiekt); return obiekt; };
  const sukienka = ubior === 'sukienka', rekawy = ubior === 'kurtka'; // koszula i sukienka: przedramię odkryte
  const tx = 1 + (tusza - 1) * 0.55, tz = tusza; // kadłub: szerzej o połowę tego, o ile głębiej (brzuch)

  // miednica (spodnie albo spód sukienki) z paskiem; sukienka: spódnica do kolan
  const biodra = staw(0, BIODRO);
  biodra.name = 'biodra';
  const miednicaG = dodaj(biodra, new THREE.Group());
  miednicaG.scale.set(tx, 1, 1 + (tusza - 1) * 0.8);
  const miednica = () => new THREE.LatheGeometry([...DNO_MIEDNICY, ...MIEDNICA, [0, 0.1]].map(([r, y]) => new THREE.Vector2(r, y)), 14).scale(1, 1, MIEDNICA_GLEBIA);
  dodaj(miednicaG, bryly('miednica', () => [miednica()], [sukienka ? kolor : dol])).userData.oslona = { profil: MIEDNICA, glebia: MIEDNICA_GLEBIA };
  if (sukienka) {
    // spódnica od talii (0,09 nad biodrem) do kolan, rozszerza się; uda chodzą w środku
    dodaj(miednicaG, bryly('spodnica', () => [new THREE.LatheGeometry(odDolu(SPODNICA), 16, 0, Math.PI * 2).scale(1, 1, SPODNICA_GLEBIA)], [kolor], 'spodnica'))
      .userData.oslona = { profil: SPODNICA, glebia: SPODNICA_GLEBIA };
    dodaj(miednicaG, tusz('spodnica', () => [
      obwodka(0.278, -0.345, 0.007, SPODNICA_GLEBIA), // brzeg
      ...[-1.2, -0.4, 0.4, 1.2, 2.4, -2.4].map((a) => lamana([[0.186, -0.04, 0.24], [0.229, -0.19, 0.29], [0.276, -0.34, 0.24]].map(([r, y, da], j) => [r * Math.cos(a + j * da / 4.8), y, SPODNICA_GLEBIA * r * Math.sin(a + j * da / 4.8)]), 0.004)), // fałdy
    ], 6));
  } else {
    dodaj(miednicaG, tusz('miednica', () => [
      obwodka(0.159, 0.075, 0.007, MIEDNICA_GLEBIA), // pasek
      precik([0, 0.07, 0.163 * MIEDNICA_GLEBIA], [0, -0.02, 0.158 * MIEDNICA_GLEBIA], 0.004), // rozporek
      luk(0.16, 0.04, 0.5, 0.45, 0.004, MIEDNICA_GLEBIA), luk(0.16, 0.04, 0.5, Math.PI - 0.45, 0.004, MIEDNICA_GLEBIA), // kieszenie
    ]));
  }
  g.add(biodra);

  // tułów: kadłub (profil barków, klatki i talii, okrągłe barki, szyja) w grupie poszerzanej z tuszą
  const tulow = staw(0, PAS);
  tulow.name = 'tulow';
  const kadlub = dodaj(tulow, new THREE.Group());
  kadlub.scale.set(tx, 1, tz);
  const kadlubM = dodaj(kadlub, bryly('tulow', () => [
    new THREE.LatheGeometry([[0, 0.9], ...PROFIL, [0, 1.51]].map(([r, y]) => new THREE.Vector2(r, y)), 16).scale(1, 1, GLEBIA),
    kula(0.064, 1, 1, 1, -0.165, 1.415), kula(0.064, 1, 1, 1, 0.165, 1.415), walec(0.045, 0.05, 0.1, 0, SZYJA),
  ].map((geo) => w(geo, 0, -PAS)), [kolor, kolor, kolor, SKORA], 'kadlub'));
  kadlubM.userData.oslona = { profil: PROFIL.map(([r, y]) => [r, y - PAS]), glebia: GLEBIA }; // zarys dla testu ubrań
  // fałdy: naciągnięcie spod pach, zgniecenia w talii i na plecach
  const FALDY_TULOWIA = 9; // tyle elementów listy F niżej
  dodaj(kadlub, tusz('tulow:' + ubior, () => {
    const F = [];
    for (const s of [-1, 1]) {
      F.push(lamana([[s * 0.14, 1.35, przod(1.35) * 0.75], [s * 0.1, 1.27, przod(1.27) * 0.97], [s * 0.065, 1.18, przod(1.18)]], 0.0045)); // spod pachy ku środkowi
      F.push(lamana([[s * 0.15, 1.3, przod(1.3) * 0.55], [s * 0.12, 1.2, przod(1.2) * 0.85], [s * 0.1, 1.12, przod(1.12) * 0.95]], 0.004));
      F.push(lamana([[s * 0.14, 1.33, tyl(1.33) * 0.7], [s * 0.09, 1.24, tyl(1.24) * 0.98]], 0.004)); // łopatki
    }
    F.push(luk(0.146, 0.96, 0.9, Math.PI / 2 - 0.55, 0.004, GLEBIA), luk(0.146, 0.975, 0.7, Math.PI / 2 + 0.6, 0.004, GLEBIA)); // zgniecenia w talii
    F.push(luk(0.146, 0.97, 1.1, -Math.PI / 2, 0.004, GLEBIA)); // i z tyłu
    return [...detaleTulowia(ubior), ...F].map((x) => w(x, 0, -PAS));
  }, FALDY_TULOWIA));

  // głowa (obraca się na szczycie szyi)
  const glowa = staw(0, SZYJA - PAS);
  glowa.name = 'glowa';
  if (dziecko) glowa.scale.setScalar(GLOWA_DZIECKA);
  dodaj(glowa, bryly('twarz', () => [
    kula(0.095, 1, 1.12, 1.05, 0, SRODEK_GLOWY), kula(0.072, 1, 0.85, 1, 0, 1.585, 0.018), // czaszka, żuchwa
    w(new THREE.ConeGeometry(0.014, 0.034, 5).rotateX(Math.PI / 2 + 0.3), 0, 1.627, 0.103), // nos
    kula(0.024, 0.45, 1, 0.75, -0.094, 1.64, -0.005, 7), kula(0.024, 0.45, 1, 0.75, 0.094, 1.64, -0.005, 7), // uszy
  ].map((geo) => w(geo, 0, -SZYJA)), Array(5).fill(SKORA)));
  const wl = wlosy(fryzura);
  dodaj(glowa, bryly('wlosy:' + fryzura, () => wlosy(fryzura), wl.map(() => kWlosow), 'wlosy'));
  dodaj(glowa, tusz('glowa:' + fryzura + (wiek === 'starszy' ? ':s' : ''), () => tuszGlowy(fryzura, wiek === 'starszy')));
  dodaj(tulow, glowa);
  g.add(tulow);

  // ręce: ramię z łokciem, przedramię z mankietem (albo odkryte: koszula z podwiniętymi rękawami, sukienka) i dłonią
  // z kciukiem (jedna siatka, userData.zawiera: dlon). Postać patrzy w +z, więc jej prawa strona to -x: rece[0]
  // i nogi[0] to prawa ręka i prawa noga.
  const rece = [-1, 1].map((s) => {
    const zawias = staw(s * BARK_X * tx, BARK_Y - PAS);
    dodaj(zawias, bryly('ramie', () => [walec(0.05, 0.043, RAMIE, 0, -RAMIE / 2), kula(0.043, 1, 1, 1, 0, -RAMIE, 0, 8)], [kolor, rekawy ? kolor : SKORA]));
    // fałdy w zgięciu łokcia (od przodu) i naciągnięcie rękawu przy barku; bez rękawów: podwinięty brzeg nad łokciem
    dodaj(zawias, tusz('ramie' + s + (rekawy ? '' : ':podw'), () => [
      luk(0.046, -RAMIE + 0.03, 1.3, Math.PI / 2, 0.004), luk(0.047, -RAMIE + 0.06, 1.0, Math.PI / 2 + 0.2, 0.004), luk(0.049, -0.06, 0.9, s > 0 ? 0 : Math.PI, 0.004),
      ...(rekawy ? [] : [obwodka(0.047, -RAMIE + 0.07, 0.008), obwodka(0.047, -RAMIE + 0.1, 0.005)]),
    ], 3));
    const lokiec = staw(0, -RAMIE);
    const przedramie = bryly('przedramie' + s, () => [
      walec(0.042, 0.034, PRZEDRAMIE, 0, -PRZEDRAMIE / 2),
      kula(0.04, 0.5, 1.5, 0.85, 0, DLON_Y, 0, 8), // dłoń
      w(walec(0.012, 0.01, 0.05, 0, 0, 0, 5).rotateX(0.7), -s * 0.004, DLON_Y + 0.01, 0.035), // kciuk
    ], [rekawy ? kolor : SKORA, SKORA, SKORA], 'przedramie');
    przedramie.userData.zawiera = ['dlon'];
    dodaj(lokiec, przedramie);
    const palce = [-0.015, 0, 0.015].map((z) => precik([s * 0.023, DLON_Y - 0.02, z], [s * 0.021, DLON_Y - 0.06, z * 1.1], 0.003));
    dodaj(lokiec, rekawy
      ? tusz('przedramie' + s, () => [
        obwodka(0.036, -0.225, 0.007), obwodka(0.037, -0.2, 0.004), // mankiet
        luk(0.042, -0.03, 1.2, Math.PI / 2, 0.004), luk(0.041, -0.07, 0.8, Math.PI / 2 - 0.3, 0.004), // fałdy pod łokciem
        ...palce,
      ], 2)
      : tusz('przedramie' + s + ':gole', () => [luk(0.036, -0.215, 1.4, Math.PI / 2, 0.003), ...palce])); // nadgarstek i palce
    zawias.add(lokiec);
    zawias.rotation.z = s * 0.07; // ręce lekko odsunięte od tułowia
    tulow.add(zawias);
    return { zawias, staw: lokiec };
  });

  // nogi: udo z kolanem, podudzie z nogawką (albo w rajstopach pod sukienką) i butem z noskiem (jedna siatka,
  // userData.zawiera: but)
  const tn = 1 + (tusza - 1) * 0.7;
  const nogi = [-1, 1].map((s) => {
    const zawias = staw(s * BIODRO_X * (1 + (tusza - 1) * 0.6), 0);
    const udo = dodaj(zawias, bryly('udo', () => [new THREE.LatheGeometry(odDolu([...UDO_PROFIL, [0.058, -UDO]]), 8), kula(0.057, 1, 1, 1, 0, -UDO, 0, 8)], [dol, dol]));
    udo.scale.set(tn, 1, tn);
    if (!sukienka) {
      dodaj(zawias, tusz('udo' + s, () => [
        precik([0, -0.1, 0.076], [0, -UDO + 0.02, 0.06], 0.004), // kant
        lamana([[-s * 0.06, -0.02, 0.05], [-s * 0.035, -0.09, 0.068], [-s * 0.02, -0.15, 0.072]], 0.004), // fałdy w kroku
        lamana([[-s * 0.07, -0.05, 0.03], [-s * 0.05, -0.12, 0.055]], 0.004),
      ], 2)).scale.set(tn, 1, tn);
    }
    const kolano = staw(0, -UDO);
    const podudzie = bryly('podudzie', () => [
      walec(0.057, 0.047, PODUDZIE, 0, -PODUDZIE / 2),
      new THREE.BoxGeometry(0.095, 0.065, 0.2).translate(0, -PODUDZIE - 0.0375, 0.03), // but
      kula(0.048, 1, 0.7, 1.1, 0, -PODUDZIE - 0.04, 0.125, 8), // nosek
    ], [dol, BUTY, BUTY], 'podudzie');
    podudzie.userData.zawiera = ['but'];
    dodaj(kolano, podudzie);
    const P = -PODUDZIE; // kostka
    const but = [
      precik([-0.05, P - 0.068, -0.07], [-0.05, P - 0.068, 0.15], 0.005), precik([0.05, P - 0.068, -0.07], [0.05, P - 0.068, 0.15], 0.005), // podeszwa
      precik([-0.05, P - 0.068, -0.07], [0.05, P - 0.068, -0.07], 0.005),
      luk(0.054, P - 0.04, 2.2, Math.PI / 2, 0.004).translate(0, 0, 0.125), // nosek
    ];
    dodaj(kolano, sukienka
      ? tusz('podudzie:rajstopy', () => [obwodka(0.049, P - 0.005, 0.006), precik([-0.045, P - 0.01, 0.02], [0.045, P - 0.01, 0.02], 0.005), ...but]) // brzeg buta i pasek
      : tusz('podudzie', () => [
        obwodka(0.049, P + 0.025, 0.007), precik([0, -0.04, 0.056], [0, P + 0.03, 0.049], 0.004), // nogawka z kantem
        luk(0.057, -0.03, 1.4, -Math.PI / 2, 0.004), luk(0.056, -0.065, 1.0, -Math.PI / 2 + 0.2, 0.004), // fałdy pod kolanem
        lamana([[-0.04, P + 0.06, 0.03], [-0.015, P + 0.045, 0.048], [0.015, P + 0.06, 0.048], [0.04, P + 0.045, 0.03]], 0.004), // nogawka załamana na bucie
        lamana([[-0.045, P + 0.1, 0.02], [0, P + 0.085, 0.05], [0.045, P + 0.1, 0.02]], 0.004),
        ...but,
        ...[0.03, 0.06, 0.09].map((z) => precik([-0.03, P - 0.002, z], [0.03, P - 0.002, z], 0.003)), // sznurówki
      ], 4));
    zawias.add(kolano);
    biodra.add(zawias);
    return { zawias, staw: kolano };
  });
  g.userData.konczyny = { nogi, rece };
  g.userData.czlony = { biodra, tulow, glowa, kadlub };
  g.userData.fryzura = fryzura;
  g.userData.opis = { ubior, rzecz: rzecz || null, fryzura, wzrost, tusza, wiek };

  // --- rzecz ---
  if (rzecz === 'plecak') {
    const p = new THREE.Group();
    p.name = 'plecak';
    p.userData.rzecz = true;
    const z0 = tyl(1.2) - 0.07;
    p.add(bryly('plecak', () => [new THREE.BoxGeometry(0.28, 0.36, 0.14).translate(0, 1.2 - PAS, z0), new THREE.BoxGeometry(0.2, 0.13, 0.06).translate(0, 1.08 - PAS, z0 - 0.09)], [kolor, kolor]));
    p.add(tusz('plecak', () => [
      lamana([[-0.1, 1.42, przod(1.42) * 0.5], [-0.105, 1.3, przod(1.3)], [-0.11, 1.12, przod(1.12)]], 0.009), // szelki przez ramiona
      lamana([[0.1, 1.42, przod(1.42) * 0.5], [0.105, 1.3, przod(1.3)], [0.11, 1.12, przod(1.12)]], 0.009),
      precik([-0.1, 1.42, przod(1.42) * 0.5], [-0.1, 1.37, z0 + 0.07], 0.009), precik([0.1, 1.42, przod(1.42) * 0.5], [0.1, 1.37, z0 + 0.07], 0.009),
      precik([-0.13, 1.33, z0 - 0.071], [0.13, 1.33, z0 - 0.071], 0.005), // zamek klapy
      precik([-0.09, 1.14, z0 - 0.121], [0.09, 1.14, z0 - 0.121], 0.004),
    ].map((x) => w(x, 0, -PAS))));
    kadlub.add(p);
  } else if (rzecz === 'torba') {
    const t = new THREE.Group();
    t.name = 'torba';
    t.userData.rzecz = true;
    const x0 = -0.215, xb = x0 - 0.041;
    t.add(bryly('torba', () => [new THREE.BoxGeometry(0.08, 0.22, 0.28).translate(x0, 0.97 - PAS, -0.02)], [kolor]));
    t.add(tusz('torba', () => [
      lamana([[0.14, 1.44, 0.02], [0.0, 1.3, przod(1.3)], [-0.15, 1.13, przod(1.13) * 0.8], [x0, 1.08, 0.05]], 0.008), // pasek przez pierś
      lamana([[0.14, 1.44, 0.02], [0.0, 1.3, tyl(1.3)], [-0.15, 1.13, tyl(1.13) * 0.8], [x0, 1.08, -0.09]], 0.008), // i przez plecy
      precik([xb, 1.07, -0.15], [xb, 1.07, 0.11], 0.005), precik([xb, 1.07, -0.15], [xb, 0.98, -0.15], 0.005), // klapa
      precik([xb, 1.07, 0.11], [xb, 0.98, 0.11], 0.005), precik([xb, 0.98, -0.15], [xb, 0.98, 0.11], 0.005),
      precik([xb - 0.002, 1.01, -0.02], [xb - 0.002, 0.97, -0.02], 0.011), // sprzączka
    ].map((x) => w(x, 0, -PAS))));
    kadlub.add(t);
    rece[0].zawias.rotation.z = -0.15; // prawa ręka omija torbę (torba na prawym boku)
  } else if (rzecz === 'kubek' || rzecz === 'zakupy') {
    // kubek kawy na wynos albo torba z zakupami w prawej dłoni; ustawiane pionowo w każdej klatce (pion() niżej)
    const k = new THREE.Group();
    k.name = rzecz;
    k.userData.rzecz = true;
    if (rzecz === 'kubek') {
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
    } else {
      // torba z zakupami: wisi na uszach pod dłonią, wypchana u dołu
      k.add(bryly('zakupy', () => [new THREE.BoxGeometry(0.24, 0.26, 0.11).translate(0, -0.17, 0), kula(0.07, 1.5, 0.7, 0.9, 0, -0.28, 0, 8)], [TORBA_ZAKUPY, TORBA_ZAKUPY]));
      k.add(tusz('zakupy', () => [
        lamana([[-0.09, -0.04, 0], [-0.05, 0.0, 0], [0.0, 0.015, 0], [0.05, 0.0, 0], [0.09, -0.04, 0]], 0.005), // uszy
        lamana([[-0.12, -0.08, 0.056], [0.0, -0.1, 0.056], [0.12, -0.08, 0.056]], 0.004), // zagniecenia
        lamana([[-0.08, -0.12, 0.056], [-0.02, -0.25, 0.057]], 0.004), lamana([[0.06, -0.13, 0.056], [0.03, -0.27, 0.057]], 0.004),
        precik([-0.12, -0.3, 0.056], [0.12, -0.3, 0.056], 0.004), // dno
      ]));
      k.position.set(0, DLON_Y - 0.03, 0); // uszy w zaciśniętej dłoni
    }
    rece[0].staw.add(k);
    g.userData.reczna = k;
    g.userData.trzyma = rzecz;
    if (rzecz === 'kubek') g.userData.trzymaKubek = true;
  }
  g.scale.setScalar(wzrost / (dziecko ? 1.76 + (GLOWA_DZIECKA - 1) * 0.24 : 1.76));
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
  return g;
}

// rzecz w dłoni (kubek, zakupy) zawsze pionowo, jakkolwiek ustawione są ręka i tułów
const _q = new THREE.Quaternion();
const _qp = new THREE.Quaternion();
function pion(k, p) {
  k.parent.updateWorldMatrix(true, false);
  k.parent.getWorldQuaternion(_q);
  k.quaternion.copy(_q.invert().multiply(p.getWorldQuaternion(_qp)));
}

// --- pozy ---
// ręka z zakupami odsunięta w bok: w sukience dalej, żeby torba nie wchodziła w spódnicę
const odsunZakupy = (o) => (o.userData.opis.ubior === 'sukienka' ? -0.44 : -0.16);
// Postawa stojących: ręce luźno, łokcie lekko ugięte. Starsza osoba pochylona.
function postawa(o, ciezar = 0) {
  const { nogi, rece } = o.userData.konczyny;
  const { biodra, tulow, glowa } = o.userData.czlony;
  const s = ciezar ? -1 : 1; // noga podporowa: lewa (1) albo prawa (0); biodro luźnej nogi opada
  biodra.rotation.set(0, 0, s * 0.05);
  tulow.rotation.set(0, 0, -s * 0.055);
  const luzna = nogi[ciezar ? 1 : 0], podpora = nogi[ciezar ? 0 : 1];
  luzna.zawias.rotation.set(0, s * -0.22, s * -0.07); // luźna noga lekko w bok, stopa na zewnątrz (zgięcie: postaw())
  podpora.zawias.rotation.set(0.02, s * 0.08, s * -0.03);
  podpora.staw.rotation.x = 0.03;
  for (const r of rece) { r.zawias.rotation.x = 0.04; r.staw.rotation.set(-0.2, 0, 0); }
  rece[0].zawias.rotation.z = o.userData.opis.rzecz === 'torba' ? -0.15 : -0.08;
  rece[1].zawias.rotation.z = 0.08;
  glowa.rotation.set(0, 0, s * 0.04);
  if (o.userData.opis.wiek === 'starszy') { tulow.rotation.x = 0.16; glowa.rotation.x = -0.1; }
  o.userData.luzna = ciezar ? 1 : 0;
}
// ręce w kieszeniach (spodni albo kurtki): łokcie odchylone, dłonie przy biodrach
function kieszenie(o, ktore = [0, 1]) {
  const { rece } = o.userData.konczyny;
  if (ktore.length) o.userData.kieszenie = [...new Set([...(o.userData.kieszenie || []), ...ktore])]; // dla testu ubrań
  for (const i of ktore) {
    const s = i ? 1 : -1;
    rece[i].zawias.rotation.set(0.2, 0, s * 0.24);
    rece[i].staw.rotation.set(-0.55, 0, -s * 0.18);
  }
}
// telefon w lewej dłoni przed sobą, głowa pochylona nad nim
function trzymaTelefon(o) {
  const { rece } = o.userData.konczyny;
  const { glowa } = o.userData.czlony;
  rece[1].zawias.rotation.set(-0.42, 0, 0.1);
  rece[1].staw.rotation.set(-1.45, 0, 0);
  glowa.rotation.x = 0.42;
  if (!o.userData.telefon) {
    const t = bryly('telefon', () => [new THREE.BoxGeometry(0.07, 0.13, 0.012).rotateX(-0.9)], [0x202024], 'telefon');
    t.position.set(-0.01, DLON_Y + 0.02, 0.04);
    rece[1].staw.add(t);
    o.userData.telefon = t;
  }
}
// Pozy stojących: postawa z ciężarem na jednej nodze i swoje ułożenie rąk, głowy, tułowia.
function ustawPoze(o, poza, wariant = 0) {
  const { rece } = o.userData.konczyny;
  const { tulow, glowa } = o.userData.czlony;
  postawa(o, wariant % 2);
  if (poza === 'telefon') trzymaTelefon(o);
  else if (poza === 'rozmowa') {
    if (wariant) { kieszenie(o, [1]); glowa.rotation.set(-0.04, -0.15, 0.05); } // słucha: ręka w kieszeni
    else { // mówi: prawa ręka w geście, głowa przechylona ku rozmówcy
      rece[0].zawias.rotation.set(-0.4, 0, -0.25);
      rece[0].staw.rotation.x = -1.15;
      glowa.rotation.set(0.05, 0.2, -0.06);
      tulow.rotation.y = 0.08;
    }
  } else if (poza === 'kieszenie') { kieszenie(o); glowa.rotation.set(-0.05, -0.25, 0.02); }
  else if (poza === 'sciana') { // oparty plecami o ścianę: całe ciało odchylone, ręce w kieszeniach
    kieszenie(o);
    tulow.rotation.x = 0.06; // barki od ściany
    glowa.rotation.set(0.1, 0.3, 0);
    o.userData.odchyl = -0.1;
  } else if (poza === 'witryna') { // przy witrynie: pochylony ku szybie, ręce splecione z przodu
    for (const [i, s] of [[0, -1], [1, 1]]) {
      rece[i].zawias.rotation.set(-0.22, 0, s * 0.02);
      rece[i].staw.rotation.set(-1.05, s * 0.55, 0);
    }
    tulow.rotation.x += 0.07;
    glowa.rotation.set(0.12, 0.15, 0);
  } else if (poza === 'zakupy') { // z zakupami w prawej ręce, lewa w kieszeni, rozgląda się
    rece[0].zawias.rotation.set(0.02, 0, odsunZakupy(o) + 0.02);
    rece[0].staw.rotation.x = -0.08;
    kieszenie(o, [1]);
    glowa.rotation.set(0, 0.35, 0);
  }
}

// Stopy na ziemi: najniższe punkty obu butów (narożniki podeszwy i nosek, układ kolana) na wysokości ziemi.
// Kolano luźnej nogi zgina się tyle, żeby jej but stanął tak nisko jak but nogi podporowej (połowienie przedziału).
// Punkty podeszwy: dolne wierzchołki bryły podudzia z butem (układ kolana).
let PODESZWA_PKT = null;
const _v = new THREE.Vector3();
function najnizej(n) {
  if (!PODESZWA_PKT) {
    const a = n.staw.children.find((c) => c.name === 'podudzie').geometry.attributes.position;
    PODESZWA_PKT = [];
    for (let i = 0; i < a.count; i++) if (a.getY(i) < -PODUDZIE - 0.03) PODESZWA_PKT.push(new THREE.Vector3(a.getX(i), a.getY(i), a.getZ(i)));
  }
  let m = Infinity;
  for (const q of PODESZWA_PKT) m = Math.min(m, n.staw.localToWorld(_v.copy(q)).y);
  return m;
}
function postaw(o, ziemia) {
  const { nogi } = o.userData.konczyny;
  const luzna = nogi[o.userData.luzna ?? 0], podpora = nogi[1 - (o.userData.luzna ?? 0)];
  // Luźna noga (#88, poprawka: dawniej udo w przód, a kolano zgięte tak mocno, że pięta szła w górę i w tył jak
  // w pół kroku): kolano lekko ugięte do przodu, a udo wychylone w przód o tyle samo, więc podudzie zostaje pionowo,
  // stopa płasko, tuż obok stopy nogi podporowej (najwyżej kilka cm przed nią). Zgięcie (połowienie) takie, żeby but
  // luźnej nogi stanął tak nisko jak but nogi podporowej (opadające biodro luźnej nogi wydłuża ją o centymetr-dwa).
  // (macierze tylko łańcucha luźnej nogi, nie całej postaci: przy wielu stojących to większość czasu wczytania)
  const zgiecie = (k) => { luzna.zawias.rotation.x = -k; luzna.staw.rotation.x = k; };
  zgiecie(0);
  o.updateMatrixWorld(true);
  const dol = najnizej(podpora);
  const sieg = () => { luzna.staw.updateWorldMatrix(true, false); return najnizej(luzna) - dol; };
  let a = 0, b = 0.35;
  for (let i = 0; i < 18; i++) {
    const m = (a + b) / 2;
    zgiecie(m);
    if (sieg() < 0) a = m; else b = m;
  }
  zgiecie(a);
  // gdyby nawet prosta luźna noga nie sięgała ziemi (dziś nie: opadające biodro ją wydłuża), stopa zostałaby nad ziemią;
  // pilnuje tego test (test_przechodnie, części stojacy i naturalnosc: obie stopy najwyżej 1,5 cm od ziemi)
  o.updateMatrixWorld(true);
  o.position.y += ziemia - Math.min(najnizej(luzna), najnizej(podpora));
  o.updateMatrixWorld(true);
}

// Stojący: każda postać w swojej pozie, potem wszystkie bryły w jednej siatce i wszystkie detale tuszu w drugiej.
// userData.czesci[i].zakres: wierzchołki ciała, tułowia i butów tej postaci w siatce brył (test mierzy z nich wzrost,
// tuszę i stopy na ziemi).
// Budowa po pierwszym obrazie (zbuduj): grupa od razu ma obie siatki z pustą geometrią (szkic.js daje im materiał
// i obrys na tej samej geometrii), a potem geometria jest wypełniana w miejscu. 10 postaci to kilkadziesiąt ms na
// słabym telefonie. userData.gotowe: obietnica spełniona po zbudowaniu (testy).
function stojacy() {
  const grupa = new THREE.Group();
  grupa.name = 'stojacy';
  grupa.userData.postaci = STOJACY.length;
  const pusta = () => { const g = new THREE.BufferGeometry(); g.boundingSphere = new THREE.Sphere(); return g; };
  const m = new THREE.Mesh(pusta(), new THREE.MeshStandardMaterial({ color: 0x6a6a78, roughness: 0.8, emissive: 0x6a6a78, emissiveIntensity: 0.3 }));
  grupa.add(m);
  const t = new THREE.Mesh(pusta(), TUSZ);
  t.userData.tusz = 1; // szkic.js rozpoznaje siatkę tuszu po tym polu; prawdziwa liczba po zbudowaniu
  grupa.add(t);
  grupa.userData.figury = (ruch = 0) => STOJACY.map((d) => figuraStojaca(d, ruch).o); // dla testu: osobne bryły w pozach
  grupa.userData.zbuduj = () => {
    if (grupa.userData.bryly) return;
    const { bryly, tuszowe, czesci, ileTuszu, ileFald } = postaciStojacych();
    m.geometry.copy(mergeGeometries(bryly, false));
    m.geometry.computeBoundingSphere();
    t.geometry.copy(mergeGeometries(tuszowe, false));
    t.geometry.computeBoundingSphere();
    t.userData.tusz = ileTuszu;
    t.userData.faldy = ileFald;
    grupa.userData.czesci = czesci; // co ma każda postać, w jakiej pozie stoi i gdzie są jej bryły
    grupa.userData.bryly = m;
  };
  // Lekki ruch (#63, poprawki; #88: bez przestępowania): drugi wariant pozy (głowa obrócona, barki przy oddechu, nogi
  // dokładnie tak samo), liczony po kawałku w wolnych chwilach od pierwszej klatki z ruchem. W każdej klatce przesuwa się jedna
  // postać (po kolei), a do karty graficznej idzie tylko jej zakres wierzchołków; każda we własnym rytmie (7-12 s).
  // Bez nowych siatek i wywołań rysowania.
  const ruch = [];
  let liczona = -1, nastepna = 0, zadanie = null;
  const wolna = (f) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 1000 }) : setTimeout(f, 30));
  // po kawałku najwyżej ok. 3 ms (jedna bryła na raz), żeby nie wydłużać klatek: dłuższe obniżyłyby jakość obrazu
  const krokLiczenia = () => {
    const t0 = performance.now();
    while (performance.now() - t0 < 3) {
      if (!zadanie) {
        if (liczona >= STOJACY.length) return;
        const { o } = figuraStojaca(STOJACY[liczona], 1), bryly = [];
        o.traverse((c) => { if (c.isMesh) bryly.push(c); }); // ta sama kolejność co w postaciStojacych()
        const c = grupa.userData.czesci[liczona];
        const nowa = (geo, [od, n]) => ({ geo, od, a: geo.attributes.position.array.slice(od * 3, (od + n) * 3), d: new Float32Array(n * 3), w: 0 });
        zadanie = { bryly, k: 0, B: nowa(m.geometry, c.zakres.cialo), T: nowa(t.geometry, c.zakres.tusz) };
        break; // budowa postaci w drugiej pozie to osobny kawałek
      }
      const z = zadanie, c = z.bryly[z.k++];
      let g = new THREE.BufferGeometry();
      g.setAttribute('position', c.geometry.attributes.position.clone());
      if (c.geometry.index) { g.setIndex(c.geometry.index); g = g.toNonIndexed(); }
      g.applyMatrix4(c.matrixWorld);
      const cel = c.userData.tusz ? z.T : z.B, w = g.attributes.position.array;
      for (let k = 0; k < w.length; k++) cel.d[cel.w + k] = w[k] - cel.a[cel.w + k];
      cel.w += w.length;
      if (z.k === z.bryly.length) { ruch[liczona++] = [z.B, z.T]; zadanie = null; }
    }
    wolna(krokLiczenia);
  };
  const ustawJedna = (i, s) => {
    for (const { geo, od, a, d } of ruch[i]) {
      const p = geo.attributes.position;
      for (let k = 0, o = od * 3; k < a.length; k++) p.array[o + k] = a[k] + s * d[k];
      // siatka poza kadrem nie jest wysyłana, więc zakresy się zbierają: wtedy raz cała tablica przy następnym rysowaniu
      if (p.updateRanges.length > 2 * STOJACY.length) { p.clearUpdateRanges(); p.addUpdateRange(0, p.array.length); }
      else if (!(p.updateRanges.length && p.updateRanges[0].count === p.array.length)) p.addUpdateRange(od * 3, a.length);
      p.needsUpdate = true;
    }
  };
  // druga poza policzona dla wszystkich stojących (ekran ładowania czeka na nią, zgłoszenie #86)
  grupa.userData.drugaPoza = () => liczona >= STOJACY.length;
  // czas null: wszyscy z powrotem w pierwszym wariancie (zatrzymanie)
  grupa.userData.ruszaj = (czas) => {
    if (czas === null) { ruch.forEach((r, i) => r && ustawJedna(i, 0)); return; }
    if (liczona < 0 && grupa.userData.bryly) { liczona = 0; wolna(krokLiczenia); }
    // jedna postać na klatkę (więcej wysyłek do karty obniża jakość obrazu na słabym sprzęcie); obrót głowy między
    // wariantami mały, więc krok co 17 klatek prawie niewidoczny
    for (let k = 0, ile = 0; k < STOJACY.length && ile < 1; k++) {
      const i = (nastepna + k) % STOJACY.length;
      if (!ruch[i]) continue;
      ile++;
      // rozglądanie co 7-12 s i oddech co ok. 4 s (nogi w obu wariantach te same)
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * czas) / (7 + ((i * 2.3) % 5)) + i * 1.7);
      ustawJedna(i, Math.min(1, Math.max(0, w + 0.07 * Math.sin((2 * Math.PI * czas) / (3.8 + (i % 3) * 0.3) + i))));
      nastepna = i + 1;
    }
  };
  return grupa;
}
// jedna stojąca postać w swojej pozie i miejscu (osobne bryły; test ubrań bierze je przez userData.figury)
function figuraStojaca({ p: [x, z], obrot, opis, poza, wariant = 0 }, ruch = 0) {
  const o = postac(opis);
  ustawPoze(o, poza, wariant);
  if (ruch) { // drugi wariant lekkiego ruchu: barki (oddech), głowa rozgląda się; nogi bez zmian (#88)
    const { tulow, glowa } = o.userData.czlony;
    tulow.rotation.x += 0.02;
    glowa.rotation.y += { telefon: 0.06, rozmowa: 0.1, witryna: 0.08, sciana: -0.18 }[poza] ?? 0.2;
    glowa.rotation.x += poza === 'telefon' ? 0.06 : -0.03;
  }
  const ziemia = naChodniku(x, z) ? CHODNIK : 0;
  o.rotation.order = 'YXZ'; // odchylenie (oparty o ścianę) wokół osi postaci po obrocie
  o.position.set(x, ziemia, z);
  o.rotation.set(o.userData.odchyl || 0, obrot, 0);
  postaw(o, ziemia);
  if (o.userData.reczna) pion(o.userData.reczna, o);
  o.updateMatrixWorld(true);
  return { o, ziemia };
}
function postaciStojacych() {
  const bryly = [], tuszowe = [], czesci = [];
  let ileTuszu = 0, ileFald = 0, wierzch = 0, wierzchT = 0;
  for (const d of STOJACY) {
    const { p: [x, z], obrot, poza } = d;
    const { o, ziemia } = figuraStojaca(d);
    const zakres = { cialo: null, tulow: null, stopy: [], tusz: null };
    const od = wierzch, odT = wierzchT;
    const wRzeczy = (c) => { for (let q = c; q && q !== o; q = q.parent) if (q.userData.rzecz) return true; return false; };
    const ciala = [];
    o.traverse((c) => {
      if (!c.isMesh) return;
      // tylko położenia i normalne (bez kopiowania reszty atrybutów, żeby je potem usuwać)
      let g = new THREE.BufferGeometry();
      g.setAttribute('position', c.geometry.attributes.position.clone());
      g.setAttribute('normal', c.geometry.attributes.normal.clone());
      if (c.geometry.index) { g.setIndex(c.geometry.index); g = g.toNonIndexed(); }
      g.applyMatrix4(c.matrixWorld);
      if (c.userData.tusz) { tuszowe.push(g); ileTuszu += c.userData.tusz; ileFald += c.userData.faldy || 0; wierzchT += g.attributes.position.count; return; }
      const n = g.attributes.position.count;
      if (c.name === 'kadlub') zakres.tulow = [wierzch, n];
      if (c.name === 'podudzie') zakres.stopy.push([wierzch, n]);
      if (!wRzeczy(c) && c.name !== 'telefon') ciala.push([wierzch, n]);
      bryly.push(g);
      wierzch += n;
    });
    // cialo: wszystkie bryły postaci razem z rzeczami (lekki ruch przesuwa je razem z dłonią); same ciało bez rzeczy
    // w bezRzeczy; tusz: wszystkie linie postaci
    zakres.cialo = [od, wierzch - od];
    zakres.tusz = [odT, wierzchT - odT];
    zakres.bezRzeczy = ciala;
    czesci.push({ ...o.userData.czesci, poza, opis: o.userData.opis, p: [x, z], obrot, ziemia, zakres });
  }
  return { bryly, tuszowe, czesci, ileTuszu, ileFald };
}

// --- trasy i chód ---
const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const OMEGA = 1.05; // rad/s: najszybszy obrót w łuku (prędkość najwyżej OMEGA · promień)
const PRZYSP = 0.65; // m/s²: ruszanie i zwalnianie
const DS = 0.05; // m: gęstość punktów trasy
const DT = 1 / 30; // s: krok liczenia przebiegu
// Pętla z zaokrąglonymi rogami: punkty w równych odstępach (ok. DS) z kierunkiem marszu (kąt obrotu postaci)
// i promieniem łuku. Najpierw gęsto (co 5 mm) po odcinkach i łukach, potem co równy kawałek drogi: punkty co DS
// liczone osobno na każdym odcinku i łuku dawały krótsze kroki na ich styku, a odcinek zerowej długości punkt
// podwójny, i postać na zakręcie prawie stawała (#88).
function petla({ pkt, r }) {
  const P = pkt.map(([x, z]) => new THREE.Vector2(x, z)), n = P.length;
  const GESTO = 0.005;
  const gx = [], gz = [], gk = [], gr = [];
  const odcinek = (a, b) => {
    const d = b.distanceTo(a), kat = Math.atan2(b.x - a.x, b.y - a.y);
    for (let s = 0; s < d - 1e-9; s += GESTO) { gx.push(a.x + ((b.x - a.x) * s) / d); gz.push(a.y + ((b.y - a.y) * s) / d); gk.push(kat); gr.push(Infinity); }
  };
  const naroza = [];
  for (let i = 0; i < n; i++) {
    const A = P[(i + n - 1) % n], B = P[i], C = P[(i + 1) % n];
    const u1 = B.clone().sub(A).normalize(), u2 = C.clone().sub(B).normalize();
    const zwrot = Math.atan2(u1.x * u2.y - u1.y * u2.x, u1.dot(u2)); // dodatni: w lewo w układzie (x, z)
    const d = r * Math.tan(Math.abs(zwrot) / 2);
    naroza.push({ t1: B.clone().addScaledVector(u1, -d), t2: B.clone().addScaledVector(u2, d), zwrot, u1 });
  }
  for (let i = 0; i < n; i++) {
    const a = naroza[i], b = naroza[(i + 1) % n];
    // łuk przy rogu i: od t1 do t2 wokół środka po stronie zwrotu
    const nrm = a.zwrot > 0 ? new THREE.Vector2(-a.u1.y, a.u1.x) : new THREE.Vector2(a.u1.y, -a.u1.x);
    const c = a.t1.clone().addScaledVector(nrm, r);
    const L = Math.abs(a.zwrot) * r;
    const k0 = Math.atan2(a.t1.x - c.x, a.t1.y - c.y);
    const kat0 = Math.atan2(a.u1.x, a.u1.y);
    for (let s = 0; s < L - 1e-9; s += GESTO) {
      const f = (s / r) * Math.sign(a.zwrot);
      // obrót wektora promienia o f (dodatni zwrot w układzie (x, z): przeciwnie do kąta atan2(x, z))
      const kk = k0 - f;
      gx.push(c.x + r * Math.sin(kk)); gz.push(c.y + r * Math.cos(kk)); gk.push(kat0 - f); gr.push(r);
    }
    odcinek(a.t2, b.t1);
  }
  // droga wzdłuż gęstych punktów (z powrotem do pierwszego) i punkty co równy kawałek, najbliższe ok. DS
  const m = gx.length, dl = [0];
  for (let i = 1; i <= m; i++) dl.push(dl[i - 1] + Math.hypot(gx[i % m] - gx[i - 1], gz[i % m] - gz[i - 1]));
  const N = Math.round(dl[m] / DS), krok = dl[m] / N;
  const X = [], Z = [], K = [], R = [];
  for (let j = 0, i = 0; j < N; j++) {
    const s = j * krok;
    while (dl[i + 1] <= s) i++;
    const f = (s - dl[i]) / (dl[i + 1] - dl[i]), i2 = (i + 1) % m;
    X.push(gx[i] + (gx[i2] - gx[i]) * f); Z.push(gz[i] + (gz[i2] - gz[i]) * f); K.push(gk[i]); R.push(gr[i]);
  }
  return { X, Z, K, R, n: N };
}
// Przebieg marszu po pętli, liczony raz: prędkość zadana (tempo z nieregularnym wahaniem, wolniej w łukach),
// łagodne zwalnianie przed łukami i przyspieszanie po nich, bez przystanków (#88); czas, droga i prędkość co DT od
// początku pętli. Czysta funkcja czasu: chód, testy i jadąca taksówka (src/jazda.js) liczą z niej miejsca.
function przebieg(spec, czlonkowie) {
  const L = petla(spec);
  const N = L.n, D = N * DS;
  const f1 = spec.faza * 1.7, f2 = spec.faza * 0.9;
  // wahanie tempa z okresami mieszczącymi się w pętli całkowitą liczbę razy (bez skoku przy powrocie na początek)
  const okr = (P) => D / Math.max(1, Math.round(D / P)), P1 = okr(6.3), P2 = okr(2.7);
  // najmniejszy promień łuku dla członków pary (wewnętrzny idzie po mniejszym łuku)
  const wew = Math.max(0, ...czlonkowie.map((c) => Math.abs(c.przesuniecie || 0)));
  const vmax = new Float64Array(N + 1);
  for (let j = 0; j < N; j++) {
    const s = j * DS;
    let v = spec.tempo * (1 + 0.075 * Math.sin((2 * Math.PI * s) / P1 + f1) + 0.05 * Math.sin((2 * Math.PI * s) / P2 + f2));
    if (L.R[j] < Infinity) v = Math.min(v, OMEGA * Math.max(0.15, L.R[j] - wew * 0.5));
    vmax[j] = v;
  }
  // zwalnianie (od tyłu) i przyspieszanie (od przodu): v² zmienia się najwyżej o 2·PRZYSP·DS na punkt; dwa okrążenia,
  // bo koniec pętli łączy się z początkiem
  const a2 = 2 * PRZYSP * DS;
  for (let k = 2 * N - 1; k >= 0; k--) { const j = k % N; vmax[j] = Math.min(vmax[j], Math.sqrt(vmax[(k + 1) % N] ** 2 + a2)); }
  for (let k = 1; k <= 2 * N; k++) { const j = k % N; vmax[j] = Math.min(vmax[j], Math.sqrt(vmax[(k - 1) % N] ** 2 + a2)); }
  vmax[N] = vmax[0];
  // czas: odcinki ze średnią prędkością
  const kroki = [];
  let t = 0;
  for (let j = 0; j < N; j++) { kroki.push([t, j * DS, vmax[j]]); t += DS / ((vmax[j] + vmax[j + 1]) / 2); }
  kroki.push([t, D, vmax[N]]);
  const okres = t;
  // próbki co DT (droga liniowo między punktami)
  const T = [], S = [], V = [];
  let k = 0;
  for (let u = 0; u < okres; u += DT) {
    while (k < kroki.length - 2 && kroki[k + 1][0] <= u) k++;
    const [ta, sa, va] = kroki[k], [tb, sb, vb] = kroki[k + 1];
    const f = tb > ta ? (u - ta) / (tb - ta) : 0;
    T.push(u); S.push(sa + (sb - sa) * f); V.push(va + (vb - va) * f);
  }
  return { L, N, T, S, V, okres, spec };
}
// członek trasy (pojedynczo albo w parze): miejsca co DS przesunięte w bok, długość drogi i faza kroku co DT
function czlonek(pr, przes, krok, skala) {
  const { L, N } = pr;
  const X = new Float64Array(N + 1), Z = new Float64Array(N + 1), D = new Float64Array(N + 1);
  for (let j = 0; j <= N; j++) {
    const i = j % N, k = L.K[i];
    X[j] = L.X[i] - Math.cos(k) * przes; Z[j] = L.Z[i] + Math.sin(k) * przes; // + w prawo (prawa strona to -x postaci)
    if (j) D[j] = D[j - 1] + Math.hypot(X[j] - X[j - 1], Z[j] - Z[j - 1]);
  }
  // faza: krok (pół cyklu, π) na długość kroku razy amplituda (krótsze kroki przy wolnym marszu: stopy się nie ślizgają)
  const F = new Float64Array(pr.T.length + 1);
  let pop = 0;
  for (let n = 0; n < pr.T.length; n++) {
    const d = drogaCzlonka(D, pr.S[n]);
    const A = Math.min(1, pr.V[n] / pr.spec.tempo) ** 0.8;
    if (n) F[n] = F[n - 1] + ((d - pop) * Math.PI) / (krok * Math.max(0.35, A));
    pop = d;
  }
  // cała pętla to pełna liczba kroków (bez skoku fazy przy powrocie na początek)
  const ost = F[pr.T.length - 1] + ((D[N] - pop) * Math.PI) / krok;
  const kr = Math.max(1, Math.round(ost / (2 * Math.PI))) * 2 * Math.PI / ost;
  for (let n = 0; n < pr.T.length; n++) F[n] *= kr;
  return { X, Z, D, F, FK: ost * kr, MACH: Math.asin(Math.min(0.6, krok / (2 * BIODRO * skala))) };
}
function drogaCzlonka(D, s) {
  const j = Math.min(D.length - 2, Math.floor(s / DS)), f = s / DS - j;
  return D[j] + (D[j + 1] - D[j]) * f;
}
const _kat = (a, b, f) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f; // od kąta a ku b (krótszą drogą)
// Stan członka w chwili t: miejsce, kąt, prędkość (v) i względna (A), faza kroku.
function stan(c, t) {
  const pr = c.pr;
  const u = (((t + pr.spec.faza) % pr.okres) + pr.okres) % pr.okres;
  const n = Math.min(pr.T.length - 1, Math.floor(u / DT));
  const n2 = n + 1 < pr.T.length ? n + 1 : n;
  // ostatnia próbka: do końca pętli zostaje mniej niż DT; droga i faza dochodzą do końca (bez skoku na szwie pętli)
  const f = n2 === n ? (u - pr.T[n]) / (pr.okres - pr.T[n]) : u / DT - n;
  const s = pr.S[n] + ((n2 === n ? pr.N * DS : pr.S[n2]) - pr.S[n]) * f;
  const v = pr.V[n] + (pr.V[n2] - pr.V[n]) * f;
  const j = Math.min(pr.N - 1, Math.floor(s / DS)), g = s / DS - j;
  const m = c.m;
  const x = m.X[j] + (m.X[j + 1] - m.X[j]) * g, z = m.Z[j] + (m.Z[j + 1] - m.Z[j]) * g;
  const L = pr.L, i = j % pr.N, i2 = (i + 1) % pr.N;
  const kat = _kat(L.K[i], L.K[i2], g);
  const faza = m.F[n] + ((n2 === n ? m.FK : m.F[n2]) - m.F[n]) * f;
  const A = Math.min(1, v / pr.spec.tempo) ** 0.8;
  return { x, z, kat, A, v, faza };
}

// trasy liczone raz przy wczytaniu modułu (lekkie: kilka tysięcy liczb na trasę)
const PRZEBIEGI = {};
for (const [nazwa, spec] of Object.entries(TRASY)) PRZEBIEGI[nazwa] = przebieg(spec, CHODZACY.filter((c) => c.trasa === nazwa));
const CZLONKOWIE = CHODZACY.map((c) => {
  const pr = PRZEBIEGI[c.trasa];
  const dziecko = c.opis.wiek === 'dziecko';
  const skala = c.opis.wzrost / (dziecko ? 1.76 + (GLOWA_DZIECKA - 1) * 0.24 : 1.76);
  const krok = pr.spec.krok * (dziecko ? 0.76 : 1); // dziecko drobi
  return { pr, m: czlonek(pr, c.przesuniecie || 0, krok, skala), c };
});
/** Miejsca (x, z) chodzących w chwili t (s): dla jadącej taksówki (src/jazda.js) i testów. */
export const miejscaChodzacych = (t) => CZLONKOWIE.map((c) => { const s = stan(c, t); return [s.x, s.z]; });
const MIEJSCA_STOJACYCH = STOJACY.map(({ p }) => [...p]);

const MACH_REKI = 0.34; // rad wychylenia ręki w marszu
const NOGA = BIODRO; // od stawu biodrowego do podeszwy
const PODESZWA = PODUDZIE + 0.07; // od kolana do podeszwy
// wysokość chodnika płynnie: przy krawężniku postać wchodzi i schodzi na ok. 0,7 m drogi (bez skoku o 0,15 m)
const za = (v, a, b) => (v <= a ? a - v : v >= b ? v - b : -Math.min(v - a, b - v)); // odległość poza pasem [a, b]
function wysokoscChodnika(x, z) {
  const poza = Math.min(za(x, px0, px1), za(z, cz0, cz1)); // dodatnia na chodniku, ujemna na jezdni
  return CHODNIK * smooth(Math.min(1, Math.max(0, poza / 0.7 + 0.5)));
}
// Noga w pionie: od stawu biodrowego do najniższego punktu buta przy udzie u (ujemne: w przód), kolanie k i odwiedzeniu
// z (razem z pochyleniem miednicy); but: pięta 0,07 m za kostką, nosek 0,17 m przed nią.
const dlugoscNogi = (u, k, z = 0) => { const th = u + k; return Math.cos(z) * (UDO * Math.cos(u) + PODESZWA * Math.cos(th) + Math.max(-0.07 * Math.sin(th), 0.17 * Math.sin(th))); };
// wysokość najniższej stopy względem stawu biodrowego (bez skali postaci; ujemna): staw każdej nogi podniesiony albo
// opuszczony pochyleniem miednicy
function stopaNajnizej(p) {
  const { nogi } = p.userData.konczyny, rz = p.userData.czlony.biodra.rotation.z;
  let m = 0;
  for (const n of nogi) m = Math.min(m, n.zawias.position.x * Math.sin(rz) - dlugoscNogi(n.zawias.rotation.x, n.staw.rotation.x, n.zawias.rotation.z + rz));
  return m;
}
// Ustawia chodzącego w chwili t: miejsce na trasie, obrót, stawy (w ruchu zawsze w marszu, #88). Przy zatrzymanym ruchu
// (spoczynek: ?ruch=0, prefers-reduced-motion) stoi spokojnie w tym samym miejscu: bez zamachu (A = 0), nogi razem
// i prosto, obie stopy na ziemi, ręce wzdłuż ciała.
function ustawChod(p, t, spoczynek = false) {
  const c = p.userData.czlon;
  const st = stan(c, t);
  const { x, z } = st, A = spoczynek ? 0 : st.A, f = st.faza;
  const ziemia = wysokoscChodnika(x, z);
  p.userData.ziemia = ziemia;
  p.rotation.y = st.kat;
  const opis = p.userData.opis;
  const starszy = opis.wiek === 'starszy';
  const MACH = c.m.MACH;
  const { nogi, rece } = p.userData.konczyny;
  const { biodra, tulow, glowa } = p.userData.czlony;
  const trzyma = p.userData.trzyma, paraZ = p.userData.trzymaZa; // ręka, którą trzyma rzecz albo drugą osobę
  const zamach = (starszy ? 0.6 : 1) * A;
  for (let i = 0; i < 2; i++) {
    const psi = f + i * Math.PI;
    const udo = MACH * A * Math.sin(psi); // dodatni: noga w tył
    // kolano zgina się w przenoszeniu nogi (noga idzie do przodu), najmocniej zaraz po oderwaniu stopy
    const kolano = 0.04 + A * 0.7 * Math.max(0, -Math.cos(psi + 0.4)) ** 1.5;
    nogi[i].zawias.rotation.set(udo, 0, i ? -0.02 : 0.02);
    nogi[i].staw.rotation.x = kolano;
    const r = rece[i];
    if (i === 0 && trzyma === 'kubek') {
      // prawa ręka trzyma kubek przed piersią: ramię w przód, przedramię w górę, lekko kołysze się w marszu
      r.zawias.rotation.set(-0.32 + 0.04 * A * Math.sin(psi), 0, -0.1);
      r.staw.rotation.set(-1.55, 0, 0);
    } else if (i === 0 && trzyma === 'zakupy') {
      // zakupy ciągną rękę w dół: mało macha, łokieć prawie prosty, odsunięta od nogi
      r.zawias.rotation.set(-0.1 * zamach * Math.sin(psi - 0.2), 0, odsunZakupy(p));
      r.staw.rotation.set(-0.06, 0, 0);
    } else if (paraZ === i) {
      // za rękę z drugą osobą: dorosły trzyma rękę nisko, lekko w bok i w przód, bez machania; rękę dziecka ustawia
      // potem siegnij() (dłoń do dłoni dorosłego)
      const s = i ? 1 : -1;
      r.zawias.rotation.set(-0.1, 0, s * 0.12);
      r.staw.rotation.set(-0.5, 0, 0);
    } else {
      r.zawias.rotation.set(-MACH_REKI * zamach * Math.sin(psi - 0.2), 0, (i ? 1 : -1) * (i === 0 && opis.rzecz === 'torba' ? 0.15 : opis.ubior === 'sukienka' ? 0.12 : 0.07)); // w sukience dalej od spódnicy
      r.staw.rotation.set(-0.18 - zamach * 0.25 * (1 + Math.sin(psi - 0.2)) * 0.5, 0, 0); // łokieć mocniej zgięty, gdy ręka z przodu
    }
  }
  // biodra i barki skręcają się przeciwnie, ciało lekko pochyla się w przód i kołysze na boki (ciężar na nodze podporowej)
  biodra.rotation.set(0, -0.09 * A * Math.sin(f), 0.035 * A * Math.cos(f));
  tulow.rotation.set(0.05 * A + (starszy ? 0.16 : 0), 0.06 * A * Math.sin(f), -0.03 * A * Math.cos(f));
  glowa.rotation.set(-0.03 * A - (starszy ? 0.1 : 0), -0.05 * A * Math.sin(f), 0.012 * A * Math.cos(f));
  // najniższa stopa dotyka ziemi (z pochyleniem miednicy): ciało faluje samo, najniżej w rozkroku. Do tego lekkie
  // przesunięcie w bok ku nodze podporowej.
  const bok = 0.014 * A * Math.cos(f) * p.scale.x;
  p.position.set(x - Math.cos(st.kat) * bok, ziemia - p.scale.y * (NOGA + stopaNajnizej(p)), z + Math.sin(st.kat) * bok);
  if (p.userData.reczna) pion(p.userData.reczna, p);
}

// Dziecko trzyma dorosłego za rękę: jego ręka (bark i łokieć jako zawias) sięga do dłoni dorosłego q. Łokieć zgięty
// tak, żeby odległość barku od dłoni się zgadzała (twierdzenie cosinusów), potem cała ręka obrócona ku dłoni.
// Nadpisuje to, co ustawChod ustawił tej ręce (celowo; także przy ?ruch=0).
const _cel = new THREE.Vector3(), _dl = new THREE.Vector3(), _os = new THREE.Vector3(1, 0, 0), _qReki = new THREE.Quaternion();
function siegnij(p, q) {
  q.updateMatrixWorld(true);
  p.updateMatrixWorld(true);
  q.userData.konczyny.rece[q.userData.trzymaZa].staw.localToWorld(_cel.set(0, DLON_Y, 0));
  const r = p.userData.konczyny.rece[p.userData.trzymaZa];
  r.zawias.parent.worldToLocal(_cel).sub(r.zawias.position); // od barku do celu, w układzie barku
  const r1 = RAMIE, r2 = -DLON_Y;
  const d = THREE.MathUtils.clamp(_cel.length(), r2 - r1 + 0.01, r1 + r2 - 0.005);
  const lokiec = Math.PI - Math.acos(THREE.MathUtils.clamp((r1 * r1 + r2 * r2 - d * d) / (2 * r1 * r2), -1, 1));
  r.staw.rotation.set(-lokiec, 0, 0); // zgięcie w przód
  _dl.set(0, DLON_Y, 0).applyAxisAngle(_os, -lokiec).add(r.staw.position); // dłoń przy ręce w spoczynku
  r.zawias.quaternion.copy(_qReki.setFromUnitVectors(_dl.normalize(), _cel.normalize()));
  r.zawias.updateMatrixWorld(true);
}

// wspólny zegar ruchu ulicy (s od wczytania modułu): chód i jadąca taksówka (src/jazda.js) liczą od tej samej chwili
const T0 = performance.now();
export const czasRuchu = () => (performance.now() - T0) / 1000;
const zamrozone = new URLSearchParams(location.search).get('ruch') === '0';
const spokojnie = matchMedia('(prefers-reduced-motion: reduce)');
const CHWILA_STOP = 7.3; // s: chwila, w której stają przy ?ruch=0 i prefers-reduced-motion (w tym miejscu stoją spokojnie)

export function dodajPrzechodniow(scena) {
  const grupa = new THREE.Group();
  grupa.name = 'przechodnie';
  const ludzie = CZLONKOWIE.map((c, i) => {
    const p = postac(c.c.opis);
    p.userData.czlon = c;
    p.userData.trasa = c.pr; // chodzący (dla testów i src/jazda.js)
    p.userData.postaci = 1;
    if (c.c.para != null) {
      p.userData.para = c.c.para;
      p.userData.trzymaZa = c.c.przesuniecie > 0 ? 1 : 0; // dorosły po prawej trzyma lewą ręką, dziecko prawą
    }
    p.userData.wolnaReka = p.userData.trzyma || p.userData.trzymaZa === 0 ? 1 : 0; // ręka, która macha (test)
    p.userData.zeruj = () => { p.position.y = p.userData.ziemia ?? 0; }; // dla testu: bez falowania (mierzy wzrost)
    p.userData.dlonY = DLON_Y; // dla testu: środek dłoni w układzie przedramienia
    p.name = 'chodzacy-' + i;
    grupa.add(p);
    return p;
  });
  const st = stojacy();
  grupa.add(st);
  // stojący po pierwszym obrazie (w następnym zadaniu po klatce), obietnica dla testów
  grupa.userData.gotowe = new Promise((ok) => requestAnimationFrame(() => setTimeout(() => { st.userData.zbuduj(); ok(); })));
  grupa.userData.stojacyMiejsca = MIEJSCA_STOJACYCH; // dla testu jadącej taksówki
  // stojący gotowi do ruchu: druga poza policzona; przy zamrożonym ruchu i prefers-reduced-motion nie jest liczona
  // (stoją w pierwszej), więc gotowi od razu (ekran ładowania, zgłoszenie #86)
  grupa.userData.ruchGotowy = () => zamrozone || spokojnie.matches || st.userData.drugaPoza();
  scena.add(grupa);
  const pary = ludzie.filter((p) => p.userData.opis.wiek === 'dziecko' && p.userData.para != null).map((p) => [p, ludzie[p.userData.para]]);
  grupa.userData.ustaw = (t, spoczynek = false) => {
    for (const p of ludzie) ustawChod(p, t, spoczynek);
    for (const [dziecko, dorosly] of pary) siegnij(dziecko, dorosly);
  };
  grupa.userData.ustaw(CHWILA_STOP, zamrozone || spokojnie.matches);

  // własna pętla animacji (jak pojawianie w model.js), żeby pętla klatki w main.js nie musiała o tym wiedzieć
  let stoja = false;
  const krok = () => {
    const stop = zamrozone || spokojnie.matches;
    if (stop && !stoja) { grupa.userData.ustaw(CHWILA_STOP, true); st.userData.ruszaj(null); }
    else if (!stop) { grupa.userData.ustaw(czasRuchu()); st.userData.ruszaj(czasRuchu()); }
    stoja = stop;
    requestAnimationFrame(krok);
  };
  requestAnimationFrame(krok);
  return grupa;
}
