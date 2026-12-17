// Para (zgłoszenia #54 i #67): tylko tam, gdzie ma uzasadnienie widoczne w makiecie, w czterech rodzajach:
// - kuchnia: gęsta i szybka para z garnków nad kasetonem sklepu z jedzeniem z parterów (src/partery.js: jadłodajnie,
//   herbaciarnie, piekarnie),
// - wylot: cienka smużka z wylotu wentylacji kuchni na ścianie nad takim sklepem (wylot dorysowany tutaj; tylko na
//   odcinkach bez nawisu nad parterem, gdzie ścianę nad sklepem widać z ulicy),
// - kratka: leniwa, niska para z kratki w chodniku przed jadłodajnią albo z kratki ściekowej w jezdni (kratki
//   dorysowane tutaj),
// - wywiew: kłęby z rury wywiewu na dachu budynku nad sklepem z jedzeniem (rura na dachu dorysowana tutaj; dach to
//   górna krawędź ściany bryły pierwszej fali, szukana promieniami poziomymi).
// Styl szkicu jak reszta makiety: kłąb to półprzezroczysta plama papieru z kilku okrągłych płatów i przerywany obrys
// kredką w kolorze kreski, bez dymu z cząsteczek; wyloty, kratki i rury to bryły papieru z obrysem kredką. W dzień
// plama jaśniejsza od papieru, nocą lekko podświetlona od dołu kolorem szyldów (pod progiem poświaty: świecą tylko
// neony projektów). Kłęby nie wchodzą na szyldy projektów ani ich witryny: z punktu kamery startowej (w każdą stronę
// patrzenia) źródło, którego pióropusz nakładałby się na szyld albo witrynę albo stał bliżej niż 2,5 m od szyldu, odpada.
// Wszystkie kłęby w jednej siatce, wszystkie wyloty, kratki i rury w drugiej (dwa wywołania rysowania), miejsca
// liczone na procesorze co klatkę (ok. stu kłębów). Ruch jest czystą funkcją czasu: ustaw(t); ?ruch=0
// i prefers-reduced-motion zatrzymują parę w jednej chwili.
import * as THREE from 'three';
import { paleta, naZmiane, mieszajUniformy } from './motyw.js';
import { SCIANY_DETALI } from './detale.js';

const JEDZENIE = ['jadlodajnia', 'herbaciarnia', 'piekarnia'];
// które źródła ma sklep danego rodzaju (kolejność: pierwsze ważniejsze)
const ZRODLA_SKLEPU = { jadlodajnia: ['kuchnia', 'kratka', 'wywiew'], herbaciarnia: ['kuchnia', 'wylot'], piekarnia: ['wylot', 'wywiew', 'kuchnia'] };
// rodzaje pary: kłęby na źródło, okres życia kłębu (s, od-do), najwięcej źródeł, odstęp od źródła tego samego rodzaju (m),
// zasięg pióropusza (w górę i w bok, m: do odrzucania źródeł przy szyldach), siła nocnego podświetlenia
const RODZAJE = {
  kuchnia: { klebow: 10, okres: [3.8, 4.6], maks: 5, odstep: 5, gora: 3.6, bok: 1.9, swiatlo: 1 },
  wylot: { klebow: 10, okres: [3.4, 4.2], maks: 5, odstep: 4, gora: 2.9, bok: 1.1, swiatlo: 0.7 },
  kratka: { klebow: 6, okres: [9, 12], maks: 4, odstep: 5, gora: 2.2, bok: 1.6, swiatlo: 0.5 },
  wywiew: { klebow: 8, okres: [4.6, 5.6], maks: 3, odstep: 5, gora: 4.6, bok: 2.6, swiatlo: 0.25 },
};
const ZASIEG = 50; // m od kamery startowej (dalej i tak mgła)
const BLISKO = 1.5; // m: najmniejszy odstęp źródeł różnych rodzajów
const WYLOT_Y = 3.05; // tuż nad kasetonem sklepu (src/partery.js: podłoga 0,16 + 2,92)
const WENT_Y = [3.5, 3.92]; // wylot wentylacji na ścianie: między gzymsem parteru (3,2) a detalami pięter (od 4,6)
const KRATKA = { od: 1.1, szer: 0.8, gleb: 0.45, y: 0.15 }; // kratka w chodniku: od frontu, wymiary, chodnik 0,15
// kratki ściekowe w jezdni (x, z, kierunek ulicy): Changsha na zachód od skrzyżowania (na pasie jazdy, z dala od
// postoju taksówek przy z 0,4) i Portland na południe (jezdnie: src/ulica.js UKLAD)
const KRATKI_JEZDNI = [[-15.5, -4.6, [1, 0]], [0.6, 16.5, [0, 1]]];
// para, nie dym (właściciel 16.12: „w niektórych miejscach jest zbyt intensywna - wygląda, jakby się paliło”): kłęby
// rzadkie (najwyżej ok. 0,45 krycia), małe, z lekkim, przerywanym obrysem, jasne; rozwiewają się po 1,5-2,5 m
const PLAMA = 0.75; // krycie plamy przy pełnym kryciu kłębu (krycie kłębu ścięte do 0,45, więc plama najwyżej ok. 0,34)
const KRESKA = 0.6; // siła obrysu kredką
const CHWILA_STOP = 2.6; // s: chwila zamrożenia (kłęby w różnych fazach)
// nocne podświetlenie od dołu: ciepłe i chłodne odcienie szyldów
const ODCIENIE = [[1, 0.55, 0.35], [1, 0.4, 0.6], [0.45, 0.8, 1], [1, 0.8, 0.4]];
// sklepy przed rogiem i pierzeją Portland (pierwsza fala modeli, main.js) widać od razu, reszta po doładowaniu tła
const naPierwszejFali = (x, z) => x > -31 && x < -6.5 && z > -23 && z < 40;

// los z ziarnem (stały układ przy każdym wczytaniu)
function losowe(ziarno) {
  let s = ziarno >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// Pióropusz źródła jako pudło (do odrzucenia źródeł blisko szyldów projektów): zasięg rodzaju w górę i w bok.
function pioropusz(z) {
  const R = RODZAJE[z.typ];
  const c = new THREE.Vector3(z.x + z.n[0] * 0.6, z.y, z.z + z.n[1] * 0.6);
  return new THREE.Box3(new THREE.Vector3(c.x - R.bok, c.y - 0.5, c.z - R.bok), new THREE.Vector3(c.x + R.bok, c.y + R.gora, c.z + R.bok));
}
const odstepPudel = (a, b) => Math.hypot(...['x', 'y', 'z'].map((k) => Math.max(0, a.min[k] - b.max[k], b.min[k] - a.max[k])));
// zakres kątów (obrót, pochylenie) pudła widzianego z punktu oko; obrót względem kierunku do środka (bez skoku przez ±π)
function katy(oko, box) {
  const c = box.getCenter(new THREE.Vector3()).sub(oko);
  const y0 = Math.atan2(c.x, c.z);
  const w = { ya: Infinity, yb: -Infinity, pa: Infinity, pb: -Infinity, y0 };
  const d = new THREE.Vector3();
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    d.set(x, y, z).sub(oko);
    const yaw = Math.atan2(Math.sin(Math.atan2(d.x, d.z) - y0), Math.cos(Math.atan2(d.x, d.z) - y0));
    const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    w.ya = Math.min(w.ya, yaw); w.yb = Math.max(w.yb, yaw); w.pa = Math.min(w.pa, pitch); w.pb = Math.max(w.pb, pitch);
  }
  return w;
}
function zaslania(oko, a, b, zapas = 0.04) {
  const A = katy(oko, a), B = katy(oko, b);
  const dy = Math.atan2(Math.sin(A.y0 - B.y0), Math.cos(A.y0 - B.y0));
  const yawA = [dy + A.ya, dy + A.yb], yawB = [B.ya, B.yb];
  return yawA[0] < yawB[1] + zapas && yawB[0] < yawA[1] + zapas && A.pa < B.pb + zapas && B.pa < A.pb + zapas;
}

// wysokość dachu nad frontem w punkcie (x, z) fasady o normalnej n: górna krawędź ściany budynku (bryły pierwszej fali
// to same ściany, bez dachów: dach jest tam, gdzie kończy się ściana, jak w src/detale.js attyka i zbiorniki).
// Szukane połowieniem: promień poziomy z ulicy w ścianę trafia poniżej krawędzi, powyżej już nie. Bryły mają wyłączone
// klikanie, więc raycast z prototypu siatki.
function dachy(scena) {
  const bryly = [];
  scena.traverse((o) => { if (o.isMesh && SCIANY_DETALI.includes(o.name)) bryly.push(o); });
  const r = new THREE.Raycaster();
  r.far = 4.5;
  const traf = [];
  const trafia = (x, y, z, n) => {
    r.set(new THREE.Vector3(x + n[0] * 3, y, z + n[1] * 3), new THREE.Vector3(-n[0], 0, -n[1]));
    traf.length = 0;
    for (const b of bryly) THREE.Mesh.prototype.raycast.call(b, r, traf);
    return traf.length > 0;
  };
  return (x, z, n) => {
    if (!bryly.length || !trafia(x, 6, z, n)) return null;
    let lo = 6, hi = 80;
    if (trafia(x, hi, z, n)) return null;
    for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (trafia(x, m, z, n)) lo = m; else hi = m; }
    return lo;
  };
}

// Kandydaci na źródła przy jednym sklepie z jedzeniem (rodzaj -> miejsce i urządzenie do narysowania)
function kandydaciSklepu(s, dach) {
  const n = s.normalna, t = [s.b[0] - s.a[0], s.b[1] - s.a[1]];
  const dl = Math.hypot(...t);
  t[0] /= dl; t[1] /= dl;
  const P = (u, d) => [s.a[0] + t[0] * u + n[0] * d, s.a[1] + t[1] * u + n[1] * d];
  const wynik = {};
  // kuchnia: wylot 0,3 m przed frontem (kaseton ma 0,27 m), nad górną krawędzią kasetonu, pośrodku sklepu
  const [kx, kz] = P(dl / 2, 0.3);
  wynik.kuchnia = { x: kx, y: WYLOT_Y, z: kz };
  // wylot wentylacji: skrzynka z żaluzją na ścianie nad sklepem, 0,6 m od jego brzegu; para z wylotu na froncie
  if (dl > 1.6 && s.markizy) {
    const [wx, wz] = P(0.6, 0);
    const [px, pz] = P(0.6, 0.4);
    wynik.wylot = { x: px, y: WENT_Y[1] - 0.05, z: pz, urz: { typ: 'wylot', srodek: [wx, (WENT_Y[0] + WENT_Y[1]) / 2, wz], t, n, wym: [0.5, WENT_Y[1] - WENT_Y[0], 0.34] } };
  }
  // kratka w chodniku przed sklepem, przy jego brzegu (nie pod rzeczami na chodniku pośrodku)
  if (dl > 2) {
    const [gx, gz] = P(dl - 0.7, KRATKA.od);
    wynik.kratka = { x: gx, y: KRATKA.y + 0.05, z: gz, urz: { typ: 'kratka', srodek: [gx, KRATKA.y + 0.01, gz], t, n, wym: [KRATKA.szer, 0.02, KRATKA.gleb] } };
  }
  // wywiew: rura na dachu budynku nad sklepem, 1,6 m w głąb od frontu (za attyką z src/detale.js); dach szukany
  // promieniami dopiero, gdy runda wyboru chce wywiewu przy tym sklepie (getter liczony raz)
  let wywiew;
  Object.defineProperty(wynik, 'wywiew', {
    enumerable: true,
    get() {
      if (wywiew !== undefined) return wywiew;
      const [fx, fz] = P(dl / 2, 0);
      const [rx, rz] = P(dl / 2, -1.6);
      const h = dach(fx, fz, n);
      wywiew = h !== null && h > 8 && h < 45 ? { x: rx, y: h + 1.75, z: rz, urz: { typ: 'wywiew', srodek: [rx, h, rz], t, n, wym: [0.26, 1.6, 0.26] } } : null;
      return wywiew;
    },
  });
  return wynik;
}

// Wybór źródeł: kratki w jezdni, potem sklepy z jedzeniem najbliżej kamery startowej (najpierw te w kadrze startowym: obrót yaw, do ±0,65 rad,
// mieści się też w węższym kadrze), przy każdym jego rodzaje pary; tego samego rodzaju co najmniej odstep od siebie,
// różnych co najmniej BLISKO; z dala od szyldów projektów i ich witryn.
function wybierzZrodla(lista, szyldy, witryny, oko, yaw, dach) {
  const pudla = szyldy.map((s) => new THREE.Box3().setFromObject(s));
  const sklepy = lista.filter((s) => JEDZENIE.includes(s.rodzaj)).map((s) => {
    const x = (s.a[0] + s.b[0]) / 2, z = (s.a[1] + s.b[1]) / 2;
    return { s, x, z, odl: Math.hypot(x - oko.x, z - oko.z) };
  }).filter((k) => k.odl < ZASIEG);
  for (const k of sklepy) k.kandydaci = kandydaciSklepu(k.s, dach); // raz na sklep (wszystkie rundy)
  const kier = (x, z) => Math.abs(Math.atan2(Math.sin(Math.atan2(-(x - oko.x), -(z - oko.z)) - yaw), Math.cos(Math.atan2(-(x - oko.x), -(z - oko.z)) - yaw)));
  const wKadrze = (k) => kier(k.x, k.z) < 0.65;
  sklepy.sort((a, b) => (wKadrze(b) - wKadrze(a)) || a.odl - b.odl);
  const wybrane = [];
  const ile = Object.fromEntries(Object.keys(RODZAJE).map((r) => [r, 0]));
  const dodaj = (z) => {
    if (wybrane.some((w) => Math.hypot(w.x - z.x, w.z - z.z) < (w.typ === z.typ ? RODZAJE[z.typ].odstep : BLISKO))) return;
    const p = pioropusz(z);
    if (pudla.some((b) => odstepPudel(p, b) < 2.5 || zaslania(oko, p, b)) || witryny.some((b) => zaslania(oko, p, b))) return;
    wybrane.push(z);
    ile[z.typ]++;
  };
  // kratki w jezdni najpierw (bliżej kamery niż sklepy), poza limitem kratek przy sklepach
  for (const [x, z, t] of KRATKI_JEZDNI) {
    const n = [-t[1], t[0]];
    dodaj({ typ: 'kratka', x, y: 0.05, z, n, rodzaj: null, budynek: null, urz: { typ: 'kratka', srodek: [x, 0.01, z], t, n, wym: [KRATKA.szer, 0.02, KRATKA.gleb] } });
  }
  ile.kratka = 0;
  // trzy rundy: najpierw pierwszy rodzaj każdego sklepu, potem kolejne (więcej sklepów z parą zamiast kilku źródeł przy
  // jednym)
  for (let runda = 0; runda < 3; runda++) {
    for (const k of sklepy) {
      const typ = ZRODLA_SKLEPU[k.s.rodzaj][runda];
      if (!typ || ile[typ] >= RODZAJE[typ].maks) continue;
      const c = k.kandydaci[typ];
      if (!c) continue;
      dodaj({ ...c, typ, n: k.s.normalna, rodzaj: k.s.rodzaj, budynek: k.s.budynek });
    }
  }
  return wybrane;
}

// Bryły urządzeń (wylot, kratka, rura wywiewu) w jednej geometrii: pudła z UV 0..1 na każdej ścianie i wzorem ściany
// (0 gładka, 1 żaluzja, 2 kratka z prętami, 3 rura) i falą (0: widać od razu, 1: po doładowaniu tła)
function bryly(urzadzenia) {
  const poz = [], nor = [], uv = [], wz = [], idx = [];
  // pudło o środku srodek (odDolu: srodek u dołu, odSciany: srodek na ścianie); wzor(o, zn): wzór ściany o normalnej
  // wzdłuż osi o (0 wzdłuż fasady, 1 w górę, 2 od ściany) i zwrocie zn
  const pudlo = (srodek, t, n, [sz, wys, gl], wzor, fala, { odDolu = false, odSciany = false } = {}) => {
    const U = [t[0], 0, t[1]], V = [0, 1, 0], W = [n[0], 0, n[1]];
    const c = [srodek[0] + (odSciany ? n[0] * gl / 2 : 0), srodek[1] + (odDolu ? wys / 2 : 0), srodek[2] + (odSciany ? n[1] * gl / 2 : 0)];
    const h = [sz / 2, wys / 2, gl / 2];
    const osie = [U, V, W];
    for (let o = 0; o < 3; o++) for (const zn of [-1, 1]) {
      const a = osie[(o + 1) % 3], b = osie[(o + 2) % 3], N = osie[o];
      const ha = h[(o + 1) % 3], hb = h[(o + 2) % 3], hn = h[o];
      const b0 = poz.length / 3;
      for (const [sa, sb] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        for (let i = 0; i < 3; i++) poz.push(c[i] + N[i] * hn * zn + a[i] * ha * sa + b[i] * hb * sb);
        nor.push(N[0] * zn, N[1] * zn, N[2] * zn);
        // pion zawsze w v (na ścianach bocznych), na górze u wzdłuż fasady
        const pa = (sa + 1) / 2, pb = (sb + 1) / 2;
        if (o === 0) uv.push(pb, pa); // a = V (pion), b = W
        else if (o === 1) uv.push(pb, pa); // a = W, b = U: u wzdłuż fasady
        else uv.push(pa, pb); // a = U, b = V (pion)
        wz.push(wzor(o, zn), fala);
      }
      idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
    }
  };
  for (const u of urzadzenia) {
    const f = naPierwszejFali(u.srodek[0], u.srodek[2]) ? 0 : 1;
    if (u.typ === 'wylot') pudlo(u.srodek, u.t, u.n, u.wym, (o, zn) => (o === 2 && zn > 0 ? 1 : 0), f, { odSciany: true });
    else if (u.typ === 'kratka') pudlo(u.srodek, u.t, u.n, u.wym, (o, zn) => (o === 1 && zn > 0 ? 2 : 0), f);
    else {
      // rura z daszkiem (grzybek) na podstawie
      const [sz, wys] = u.wym;
      pudlo(u.srodek, u.t, u.n, [sz * 1.8, 0.25, sz * 1.8], () => 0, f, { odDolu: true });
      pudlo(u.srodek, u.t, u.n, [sz, wys, sz], (o) => (o === 1 ? 0 : 3), f, { odDolu: true });
      pudlo([u.srodek[0], u.srodek[1] + wys + 0.12, u.srodek[2]], u.t, u.n, [sz * 2.2, 0.07, sz * 2.2], () => 0, f);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aWzor', new THREE.Float32BufferAttribute(wz, 2));
  geo.setIndex(idx);
  return geo;
}

const VERT_URZ = /* glsl */ `
  attribute vec2 aWzor; // wzór ściany, fala
  uniform float uTlo;
  varying vec2 vUv;
  varying float vWzor, vCien;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vWzor = aWzor.x;
    vec3 n = normalize(mat3(modelMatrix) * normal);
    vCien = 0.55 + 0.45 * max(dot(n, normalize(vec3(0.62, 0.62, 0.48))), 0.0);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    if (aWzor.y > 0.5 && uTlo < 0.5) gl_Position = vec4(0.0, 0.0, -2.0, 1.0); // przed doładowaniem tła: poza kadrem
    #include <fog_vertex>
  }
`;
const FRAG_URZ = /* glsl */ `
  uniform vec3 uPapier, uKreska, uDziura;
  varying vec2 vUv;
  varying float vWzor, vCien;
  #include <common>
  #include <fog_pars_fragment>
  float kreska(float d, float w) { return 1.0 - smoothstep(w * 0.5, w * 1.5, d); }
  void main() {
    vec2 f = fwidth(vUv);
    // obrys ściany kredką
    float brzeg = max(kreska(min(vUv.x, 1.0 - vUv.x), f.x), kreska(min(vUv.y, 1.0 - vUv.y), f.y));
    vec3 kolor = uPapier * vCien;
    float linia = brzeg;
    if (vWzor > 0.5 && vWzor < 1.5) {
      // żaluzja: poziome listwy
      float y = fract(vUv.y * 4.0);
      linia = max(linia, kreska(abs(y - 0.5), f.y * 4.0) * step(0.12, vUv.x) * step(vUv.x, 0.88));
      kolor = mix(kolor, uDziura, 0.35 * step(0.5, y) * step(0.12, vUv.x) * step(vUv.x, 0.88));
    } else if (vWzor > 1.5 && vWzor < 2.5) {
      // kratka: ciemne szczeliny między prętami
      float x = fract(vUv.x * 9.0);
      float w = step(0.1, vUv.y) * step(vUv.y, 0.9) * step(0.04, vUv.x) * step(vUv.x, 0.96);
      kolor = mix(kolor, uDziura, w * step(0.35, x));
      linia = max(linia, w * kreska(abs(x - 0.35), f.x * 9.0));
    } else if (vWzor > 2.5) {
      // rura: pionowe kreski cienia i obejma
      linia = max(linia, kreska(abs(vUv.x - 0.7), f.x) * 0.6);
      linia = max(linia, kreska(abs(vUv.y - 0.55), f.y));
    }
    gl_FragColor = vec4(mix(kolor, uKreska, linia * 0.9), 1.0);
    #include <fog_fragment>
  }
`;

const VERT = /* glsl */ `
  attribute vec4 aKlab;   // środek (x, y, z), promień
  attribute vec4 aWyg;    // krycie, los, obrót, wiek (0..1)
  attribute vec3 aOdcien; // podświetlenie nocą
  varying vec2 vP;
  varying vec4 vWyg;
  varying vec3 vOdcien;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vP = position.xy * 2.0; // -1..1
    vWyg = aWyg;
    vOdcien = aOdcien;
    float c = cos(aWyg.z), s = sin(aWyg.z);
    vec2 r = mat2(c, s, -s, c) * position.xy * 2.0 * aKlab.w;
    vec4 mvPosition = modelViewMatrix * vec4(aKlab.xyz, 1.0);
    mvPosition.xy += r;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;
const FRAG = /* glsl */ `
  uniform vec3 uWypelnienie, uKreska, uSwiatlo;
  uniform float uNoc, uPlama, uKreskaSila;
  varying vec2 vP;
  varying vec4 vWyg;
  varying vec3 vOdcien;
  #include <common>
  #include <fog_pars_fragment>
  float szum(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5);
    float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
    float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
    float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  void main() {
    float krycie = vWyg.x, los = vWyg.y, wiek = vWyg.w;
    // kłąb z trzech płatów (położenie płatów z losu kłębu), brzeg lekko falisty
    vec2 p = vP;
    float d = 9.0;
    for (int i = 0; i < 3; i++) {
      float a = los * 6.2832 + float(i) * 2.1;
      vec2 c = vec2(cos(a), sin(a)) * (0.28 + 0.08 * float(i));
      d = min(d, length(p - c) / (0.62 - 0.06 * float(i)));
    }
    d += (szum(p * 3.5 + los * 17.0) - 0.5) * 0.22;
    if (d > 1.15) discard;
    float plama = (1.0 - smoothstep(0.35, 1.0, d)) * krycie * uPlama; // miękki brzeg, rzadka (para, nie dym)
    // obrys kredką: cienka kreska na brzegu, przerywana (rysownik nie domyka konturu), młody kłąb wyraźniej
    float w = fwidth(d) * 1.2 + 0.015;
    float linia = 1.0 - smoothstep(w * 0.4, w, abs(d - 0.9));
    float kat = atan(p.y, p.x);
    linia *= step(0.55, szum(vec2(kat * 2.2 + los * 9.0, los * 3.0))); // obrys z przerwami, lekki
    // drugi, krótki łuk w środku (zawinięcie kłębu)
    float wn = abs(length(p - vec2(0.12, 0.1)) - 0.32);
    linia = max(linia, (1.0 - smoothstep(w * 0.4, w, wn)) * step(0.62, szum(vec2(kat * 1.7 + los * 5.0, 7.0))) * 0.7);
    float kreska = linia * sqrt(krycie) * pow(1.0 - wiek, 0.8) * uKreskaSila; // lekka, ale czytelna przy rzadkiej plamie
    // nocą światło szyldów od dołu: najmocniej u młodego kłębu, przy dolnym brzegu
    vec3 wyp = uWypelnienie + uNoc * vOdcien * uSwiatlo * (1.0 - wiek) * smoothstep(0.6, -0.9, p.y);
    float a = plama + kreska * (1.0 - plama);
    if (a < 0.004) discard;
    vec3 kolor = (wyp * plama * (1.0 - kreska) + uKreska * kreska) / a;
    gl_FragColor = vec4(kolor, a);
    #include <fog_fragment>
  }
`;

/**
 * Buduje parę przy sklepach z jedzeniem. partery: wynik zbudujPartery (lista sklepów, siatka drugiej fali);
 * szyldy: neony projektów (klikalne) do ominięcia; witryny: pudła witryn projektów (Box3) do ominięcia;
 * oko i yaw: miejsce i obrót kamery startowej.
 * Zwraca grupę 'para' (userData: ustaw(t), kleby(), zrodla, kolory() dla testów); wyloty, kratki i rury w grupie
 * 'para-urzadzenia' (userData.lista: rodzaj i pudło każdego).
 */
export function zbudujPare(scena, partery, { szyldy = [], witryny = [], oko, yaw = 2.2 }) {
  const tBudowy = performance.now();
  scena.updateMatrixWorld(true);
  const zrodla = wybierzZrodla(partery.lista, szyldy, witryny, oko, yaw, dachy(scena));
  const los = losowe(20261215);
  // tło drugiej fali (src/partery.js): źródła przed nim dopiero, gdy jest widoczne (bez pary przed pustym miejscem)
  const tlo = partery.grupa.children[1];
  for (const z of zrodla) {
    const R = RODZAJE[z.typ];
    z.klebow = R.klebow;
    z.okres = R.okres[0] + los() * (R.okres[1] - R.okres[0]);
    z.faza = los();
    z.wiatr = (los() < 0.5 ? -1 : 1) * (0.5 + los() * 0.6); // w bok wzdłuż fasady (m na całe życie kłębu)
    z.odcien = ODCIENIE[Math.floor(los() * ODCIENIE.length)].map((c) => c * R.swiatlo);
    z.pierwsza = naPierwszejFali(z.x, z.z);
    z.losy = Array.from({ length: z.klebow }, () => [los(), los(), los()]);
  }
  const n = zrodla.reduce((a, z) => a + z.klebow, 0);
  const geo = new THREE.InstancedBufferGeometry();
  const kw = new THREE.PlaneGeometry(1, 1);
  geo.index = kw.index;
  geo.setAttribute('position', kw.attributes.position);
  const aKlab = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const aWyg = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const aOdcien = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  { let q = 0; for (const z of zrodla) for (let i = 0; i < z.klebow; i++) aOdcien.setXYZ(q++, ...z.odcien); }
  geo.setAttribute('aKlab', aKlab);
  geo.setAttribute('aWyg', aWyg);
  geo.setAttribute('aOdcien', aOdcien);
  geo.instanceCount = n;
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uWypelnienie: { value: new THREE.Color() }, uKreska: { value: new THREE.Color() }, uSwiatlo: { value: new THREE.Color() }, uNoc: { value: 0 },
    // siła plamy i obrysu kłębu (16.12, właściciel: „wygląda, jakby się paliło”): rzadka, jasna para z lekkim obrysem
    uPlama: { value: PLAMA }, uKreskaSila: { value: KRESKA },
  }]);
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: true });
  const siatka = new THREE.Mesh(geo, mat);
  siatka.name = 'para-kleby';
  siatka.frustumCulled = false; // kłęby rozsiane po całym skrzyżowaniu, miejsca zmieniane co klatkę
  siatka.raycast = () => {};
  siatka.renderOrder = 3; // po kreskach szkicu
  const grupa = new THREE.Group();
  grupa.name = 'para';
  grupa.userData.bezOdbicia = true;
  grupa.add(siatka);
  scena.add(grupa);

  // wyloty, kratki i rury wywiewu: jedna siatka; te przed tłem drugiej fali chowa shader, dopóki tła nie widać
  const urzadzenia = zrodla.filter((z) => z.urz).map((z) => z.urz);
  const uUrz = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uPapier: { value: new THREE.Color() }, uKreska: { value: new THREE.Color() }, uDziura: { value: new THREE.Color() }, uTlo: { value: 0 },
  }]);
  const matUrz = new THREE.ShaderMaterial({ uniforms: uUrz, vertexShader: VERT_URZ, fragmentShader: FRAG_URZ, fog: true, side: THREE.DoubleSide });
  const siatkaUrz = new THREE.Mesh(bryly(urzadzenia), matUrz);
  siatkaUrz.name = 'para-urzadzenia-bryly';
  siatkaUrz.raycast = () => {};
  siatkaUrz.frustumCulled = false; // rozsiane po skrzyżowaniu, tanie
  siatkaUrz.onBeforeRender = () => { uUrz.uTlo.value = !tlo || tlo.visible ? 1 : 0; };
  const grupaUrz = new THREE.Group();
  grupaUrz.name = 'para-urzadzenia';
  grupaUrz.userData.bezOdbicia = true;
  grupaUrz.add(siatkaUrz);
  scena.add(grupaUrz);
  // pudła urządzeń (test: każde źródło przy swoim urządzeniu)
  grupaUrz.userData.lista = urzadzenia.map((u) => {
    const b = new THREE.Box3();
    const [sz, wys, gl] = u.wym;
    const r = Math.max(sz, gl) * (u.typ === 'wywiew' ? 1.1 : 0.5);
    if (u.typ === 'wylot') b.setFromCenterAndSize(new THREE.Vector3(u.srodek[0] + u.n[0] * gl / 2, u.srodek[1], u.srodek[2] + u.n[1] * gl / 2), new THREE.Vector3(Math.abs(u.t[0]) * sz + Math.abs(u.n[0]) * gl, wys, Math.abs(u.t[1]) * sz + Math.abs(u.n[1]) * gl));
    else if (u.typ === 'kratka') b.setFromCenterAndSize(new THREE.Vector3(...u.srodek), new THREE.Vector3(Math.abs(u.t[0]) * sz + Math.abs(u.n[0]) * gl, wys, Math.abs(u.t[1]) * sz + Math.abs(u.n[1]) * gl));
    else b.set(new THREE.Vector3(u.srodek[0] - r, u.srodek[1], u.srodek[2] - r), new THREE.Vector3(u.srodek[0] + r, u.srodek[1] + wys + 0.16, u.srodek[2] + r));
    return { typ: u.typ, min: b.min.toArray(), max: b.max.toArray() };
  });

  // stan kłębów w chwili t: miejsce, promień, krycie, obrót, wiek (prosto do atrybutów, bez obiektów co klatkę);
  // ruch zależny od rodzaju pary
  const typKlebu = zrodla.flatMap((z) => Array(z.klebow).fill(z.typ));
  const ustaw = (t) => {
    const widacTlo = !tlo || tlo.visible;
    let q = 0;
    for (const z of zrodla) {
      const tx = -z.n[1], tz = z.n[0]; // wzdłuż fasady
      for (let i = 0; i < z.klebow; i++, q++) {
        const [l1, l2, l3] = z.losy[i];
        const a = (((t / z.okres + z.faza + (i + l1 * 0.5) / z.klebow) % 1) + 1) % 1; // wiek kłębu 0..1
        let wGore, odFasady, wBok, r, krycie, x0 = 0;
        if (z.typ === 'kuchnia') {
          // gęsta i szybka, ale para: wznosi się do ok. 1,6 m i tam się rozwiewa, kłęby do ok. 0,95 m
          wGore = 1.6 * (1 - (1 - a) ** 1.5) * (0.85 + 0.3 * l2);
          odFasady = 0.5 * (1 - (1 - a) ** 2);
          wBok = z.wiatr * a * a + 0.14 * Math.sin(6.2832 * (a * 1.3 + l3));
          r = 0.25 + 0.85 * a ** 0.8 + 0.08 * l2;
          krycie = smooth(0, 0.12, a) * (1 - smooth(0.33, 0.76, a)) * 0.45 * (0.85 + 0.15 * l3);
        } else if (z.typ === 'wylot') {
          // cienka smużka: wychodzi z żaluzji w bok od ściany i wznosi się, ledwo rosnąc
          odFasady = 0.65 * (1 - (1 - a) ** 2);
          wGore = 2.4 * a ** 1.2;
          wBok = 0.6 * z.wiatr * a * a + 0.06 * Math.sin(6.2832 * (a * 1.6 + l3));
          r = 0.1 + 0.25 * a + 0.04 * l2;
          krycie = smooth(0, 0.1, a) * (1 - smooth(0.4, 0.95, a)) * 0.42 * (0.8 + 0.2 * l3);
        } else if (z.typ === 'kratka') {
          // leniwa: szeroka, niska, ledwo się unosi i snuje nad chodnikiem
          x0 = (l1 - 0.5) * 0.6;
          wGore = 1.0 * a * (0.8 + 0.4 * l2);
          odFasady = (l3 - 0.5) * 0.3 + 0.3 * a;
          wBok = x0 + 0.5 * z.wiatr * a + 0.12 * Math.sin(6.2832 * (a * 0.8 + l3));
          r = 0.3 + 0.5 * a + 0.08 * l2;
          krycie = smooth(0, 0.2, a) * (1 - smooth(0.4, 0.9, a)) * 0.36 * (0.85 + 0.15 * l3);
        } else {
          // wywiew na dachu: równy słup z rury, na górze zwiewany wiatrem
          odFasady = 0;
          wGore = 1.6 * (1 - (1 - a) ** 1.4) * (0.9 + 0.2 * l2);
          wBok = 1.2 * z.wiatr * a * a + 0.1 * Math.sin(6.2832 * (a * 1.2 + l3));
          r = 0.22 + 0.75 * a ** 0.9 + 0.06 * l2;
          krycie = smooth(0, 0.12, a) * (1 - smooth(0.35, 0.85, a)) * 0.45 * (0.8 + 0.2 * l3);
        }
        krycie *= z.pierwsza || widacTlo ? 1 : 0;
        aKlab.setXYZW(q, z.x + z.n[0] * odFasady + tx * wBok, z.y + wGore, z.z + z.n[1] * odFasady + tz * wBok, r);
        aWyg.setXYZW(q, krycie, l3, l1 * 6.28 + a * (l2 - 0.5) * 1.5, a);
      }
    }
    aKlab.needsUpdate = true;
    aWyg.needsUpdate = true;
  };

  let noc = false;
  // jedna z dwóch wersji (noc albo dzień); o zmierzchu i o świcie zmieszane (mieszajUniformy w motyw.js, zgłoszenie #52),
  // podświetlenie od dołu (uNoc) słabnie płynnie
  const ustawUniformy = (u, p, nocna) => {
    if (nocna) {
      u.uWypelnienie.value.copy(p.papier).multiplyScalar(3.4);
      u.uKreska.value.copy(p.kreska).multiplyScalar(0.34);
      u.uSwiatlo.value.setRGB(0.12, 0.095, 0.095); // delikatnie, bez łuny jak od ognia
    } else {
      u.uWypelnienie.value.copy(p.papier).lerp(new THREE.Color(1, 1, 1), 0.6); // biała para
      u.uKreska.value.copy(p.kreska);
      u.uSwiatlo.value.setRGB(0, 0, 0);
    }
    u.uNoc.value = nocna ? 1 : 0;
  };
  // urządzenia jak sklepy w parterach (src/partery.js): papier i kreska, nocą przygaszone
  const ustawUrz = (u, p, nocna) => {
    u.uPapier.value.copy(p.papier).multiplyScalar(nocna ? 1.15 : 0.97);
    u.uKreska.value.copy(p.kreska).multiplyScalar(nocna ? 0.36 : 1);
    u.uDziura.value.copy(p.papier).multiplyScalar(nocna ? 0.45 : 0.55);
  };
  const ustawMotyw = (p) => { noc = mieszajUniformy(uniforms, ustawUniformy, p); mieszajUniformy(uUrz, ustawUrz, p, ['uTlo']); };
  ustawMotyw(paleta());
  naZmiane(ustawMotyw);

  grupa.userData.zrodla = zrodla.map(({ typ, x, y, z, rodzaj, budynek, klebow }) => ({ typ, x, y, z, rodzaj, budynek, klebow }));
  grupa.userData.ustaw = ustaw;
  grupa.userData.ms = Math.round(performance.now() - tBudowy); // czas budowy (pomiar: klatka po pierwszym obrazie)
  // kłęby z atrybutów (test): rodzaj, miejsce, promień, krycie, obrót, wiek
  grupa.userData.kleby = () => typKlebu.map((typ, q) => ({
    typ, x: aKlab.getX(q), y: aKlab.getY(q), z: aKlab.getZ(q), r: aKlab.getW(q),
    krycie: aWyg.getX(q), los: aWyg.getY(q), obrot: aWyg.getZ(q), wiek: aWyg.getW(q),
  }));
  // kolory pary i urządzeń (test): najjaśniejsza składowa (nocą z podświetleniem od dołu), jasność wypełnienia i papieru
  grupa.userData.kolory = () => {
    const u = uniforms, p = paleta();
    const lum = (c) => 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
    const mx = (c) => Math.max(c.r, c.g, c.b);
    const sw = Math.max(...ODCIENIE.flat()) * mx(u.uSwiatlo.value);
    const max = mx(u.uWypelnienie.value) + u.uNoc.value * sw;
    const urz = Math.max(mx(uUrz.uPapier.value), mx(uUrz.uKreska.value), mx(uUrz.uDziura.value));
    return {
      noc, max: +Math.max(max, mx(u.uKreska.value), urz).toFixed(3), kleby: +max.toFixed(3),
      wypelnienie: +lum(u.uWypelnienie.value).toFixed(3), papier: +lum(p.papier).toFixed(3), plama: u.uPlama.value, kreska: u.uKreskaSila.value,
    };
  };

  ustaw(CHWILA_STOP);
  const zamrozone = new URLSearchParams(location.search).get('ruch') === '0';
  const spokojnie = matchMedia('(prefers-reduced-motion: reduce)');
  const t0 = performance.now();
  let stoi = false, tloPrzed = !tlo || tlo.visible;
  const krok = () => {
    const stop = zamrozone || spokojnie.matches;
    const widacTlo = !tlo || tlo.visible;
    if (stop && (!stoi || widacTlo !== tloPrzed)) ustaw(CHWILA_STOP);
    else if (!stop) ustaw((performance.now() - t0) / 1000);
    stoi = stop;
    tloPrzed = widacTlo;
    requestAnimationFrame(krok);
  };
  requestAnimationFrame(krok);
  return grupa;
}
