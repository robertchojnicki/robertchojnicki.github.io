import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { zbudujMiasto, zbudujNiebo, haszujTlo } from './miasto.js';
import { zbudujUlice, klimatyzatory } from './ulica.js';
import { zbudujNeony, migotanie } from './neony.js';
import { KameraNaRogu } from './kamera.js';
import { PROJEKTY } from './projekty.js';
import { wczytajModel, wStrefie } from './model.js';
import { POSWIATA } from './neony-szkic.js';
import { Jakosc } from './jakosc.js';
import { paleta, naZmiane, sterowaniePora } from './motyw.js';
import { zbudujWitryny } from './witryny.js';
import { zbudujPartery } from './partery.js';
import { zbudujPodpis } from './podpis.js';
import { zbudujPare } from './para.js';
import { wytnijLatarnieModelu } from './latarnia-rogu.js';
import { ustawPostep, schowajEkran, bladEkranu, czekajNaStart, ustawNapis } from './ladowanie.js';
import { wlaczPrzejscia } from './przejscie.js';
// Pogoda na żywo (deszcz z danych Hong Kong Observatory, src/pogoda.js) jest wyłączona przed publikacją (11.12.2026):
// strona nie pyta HKO i nie pokazuje podpisu HKO, więc warunki HKO jej nie dotyczą. pogoda.js zostaje w repo, nieużywany.

// ?model=0 pokazuje samą makietę (do porównania); domyślnie róg z balkonem i pierzeja Portland są z Blendera (modele/*.glb)
const zModelem = new URLSearchParams(location.search).get('model') !== '0';
// Bryły CSDI widoczne z punktu kamery z dokładnością narożnika (zgłoszenia #65 i #104, src/budynki.js): bryła od razu,
// rysunek fasady i sklepy w drugiej fali. Tylko ze szkicem (rysunek daje szkic; bez niego zostałaby goła bryła),
// ?budynki=0 to dawne bryły CSDI z oknami z shadera, tylko do porównań. (?probka=65 z etapu 1 nic już nie zmienia.)
const zBudynkami = zModelem && new URLSearchParams(location.search).get('szkic') !== '0'
  && new URLSearchParams(location.search).get('budynki') !== '0';
const modulBudynkow = zBudynkami ? import('./budynki.js').catch((err) => (console.error('budynki:', err), null)) : null;
const pomin = zModelem ? wStrefie : undefined;
// Telefon i tablet (palec zamiast myszy albo mały ekran): mniejsze tekstury modeli, żeby nie zabrakło pamięci
// karty graficznej (iPhone). ?tekstury=male / ?tekstury=pelne wymusza wybór (do porównań).
const wyborTekstur = new URLSearchParams(location.search).get('tekstury');
const maleTekstury = wyborTekstur ? wyborTekstur === 'male' : matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600;
const t0Ladowania = performance.now();

const canvas = document.getElementById('scena');
// antialias wyłączony: scena idzie przez composer (bufory bez wygładzania), na ekran trafia tylko prostokąt na cały kadr,
// więc wygładzanie ekranu nic nie zmieniało w obrazie, a zajmowało pamięć karty (bufor x4) i czas.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); // na ekranach Retina 1,5 wystarcza przy bloomie
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05; // nocą; o zmierzchu i o świcie motywRenderu niżej
renderer.info.autoReset = false; // liczymy wszystkie przebiegi klatki (scena, odbicia, bloom)

const scena = new THREE.Scene();
scena.fog = new THREE.FogExp2(0x0d0714, 0.0105);

const kamera = new THREE.PerspectiveCamera(62, 1, 0.1, 1500);
// stoimy na skrzyżowaniu, na wysokości oczu; widok startowy na róg ze szyldami (południowy zachód). Miejsce
// (1, -1,5): stąd słup na rogu nie zasłania litery D w REDACT, a kable z modelu nie przecinają napisu (z (-0,5, -3)
// słup zasłaniał ok. 20% punktów napisu; sprawdza narzedzia/test_detale_b.mjs, część start)
const sterowanie = new KameraNaRogu(kamera, canvas, new THREE.Vector3(1.0, 1.65, -1.5), { yaw: 2.2, pitch: 0.32, fov: 68 });

// światło ogólne: bardzo ciemna noc z fioletowym odcieniem łuny
scena.add(new THREE.HemisphereLight(0x3a2a55, 0x120a10, 0.55));
const ksiezyc = new THREE.DirectionalLight(0x6a70b0, 0.25);
ksiezyc.position.set(-30, 80, 20);
scena.add(ksiezyc);

zbudujNiebo(scena);
const ulica = zbudujUlice(scena, { pomin });
const { klikalne, wszystkie } = zbudujNeony(scena, { bezRogu: zModelem, pomin });

// postprocessing: poświata neonów (bloom)
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scena, kamera));
// próg 0,85: wypalone tekstury modelu (jasność do ~0,85) prawie nie łapią poświaty, neony (> 1) tak
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.85, 0.55, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());
// adaptacyjna jakość (src/jakosc.js): na słabym sprzęcie mniej pikseli i słabsza poświata, na mocnym bez zmian
const jakosc = new Jakosc({ renderer, composer, bloom, rozmiar: () => rozmiar() });

// Szkic to domyślny wygląd strony. ?szkic=0 wraca do starego, namalowanego widoku, tylko do porównań (bez deszczu).
const trybSzkicu = new URLSearchParams(location.search).get('szkic') !== '0';
// Neony projektów w stylu szkicu (src/neony-szkic.js) i słabsza poświata. ?neony=0 to dawne, gładkie neony, tylko do porównań.
const neonySzkicem = trybSzkicu && new URLSearchParams(location.search).get('neony') !== '0';
if (neonySzkicem) Object.assign(bloom, POSWIATA);

// Motyw (motyw.js) w renderze: na jasnym papierze bez tonowania filmowego (kolory papieru i kresek 1:1); noc jak dotąd.
// Tylko w szkicu: stary widok (?szkic=0) zostaje nocny.
// Pora dnia (zgłoszenie #52): poświata idzie za neonami (p.swiatlaNeonow: w nocy pełna, w dzień wyłączona, o zmierzchu
// zapala się z zapłonem neonów przed środkiem, o świcie gaśnie stopniowo), także na jasnej kartce: kartka, niebo, kreski, witryny i para
// leżą tam poniżej progu poświaty 0,85 (test_pora_barwy.mjs), więc świecą tylko neony. Po nocnej stronie progu papieru ekspozycja tonowania schodzi
// z nocnej 1,05 do 0,9, przy której ACES daje dla kolorów kartki na progu (liniowo ok. 0,1 do 0,4) prawie te same
// kolory co brak tonowania (ACES(0,9 / 0,6 * x) ≈ x): przełączenie na jasny papier nie robi skoku jasności.
const EKSPOZYCJA_NOC = 1.05, EKSPOZYCJA_PROG = 0.9;
function motywRenderu(p) {
  const jasny = trybSzkicu && p.jasnyPapier;
  bloom.enabled = !(trybSzkicu && p.neony === 'kredka');
  renderer.toneMapping = jasny ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  const t = trybSzkicu ? p.doProgu : 0;
  renderer.toneMappingExposure = EKSPOZYCJA_NOC + (EKSPOZYCJA_PROG - EKSPOZYCJA_NOC) * t;
  if (neonySzkicem) bloom.strength = POSWIATA.strength * (p.swiatlaNeonow ?? p.swiatla);
}
motywRenderu(paleta());
naZmiane(motywRenderu); // od razu, także zmiana motywu na ekranie ładowania, zanim powstanie szkic

// --- interakcja: najechanie i klik w neon ---
const raycaster = new THREE.Raycaster();
const mysz = new THREE.Vector2();
let nadNeonem = null;
let skupiony = null;

// Trafienie w neon: najpierw dokładnie w rurki; jeśli nie, w prostokąt szyldu (rurki mają kilka cm grubości, a na
// telefonie przy szerokim kącie cały szyld to kilkadziesiąt pikseli, więc palec zwykle trafiał między rurki).
// Palec dostaje dodatkowy margines ok. 22 px wokół prostokąta, mysz kilka pikseli.
const odwrotna = new THREE.Matrix4();
const lokalnyPromien = new THREE.Ray();
const punktTrafienia = new THREE.Vector3();
const prostokatZMarginesem = new THREE.Box3();
const zapas = new THREE.Vector3();
function prostokatSzyldu(neon) {
  if (neon.userData.prostokat) return neon.userData.prostokat;
  const box = new THREE.Box3();
  const b = new THREE.Box3();
  neon.updateMatrixWorld(true);
  odwrotna.copy(neon.matrixWorld).invert();
  neon.traverse((o) => {
    if (!o.isMesh || o.name === 'neon-swiatlo') return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.union(b.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(odwrotna, o.matrixWorld)));
  });
  return (neon.userData.prostokat = box);
}
// raycaster nie pomija dzieci ukrytej grupy (np. minibus schowany w szkicu)
function widoczny(o) {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}
// Odległość od kamery do punktu, w którym bieżący promień wchodzi w prostokąt szyldu z marginesem (null: omija).
// Margines w metrach świata wstawiony w układ szyldu zakłada skalę 1 (grupy szyldów nie są skalowane). Margines
// tylko w płaszczyźnie szyldu (lokalne x, y): w głąb nie, bo wtedy przy ukośnym spojrzeniu punkt trafienia wypada
// przed szyldem i jego własna tablica z modelu wygląda jak zasłona.
function wejscieWSzyld(neon, margines) {
  lokalnyPromien.copy(raycaster.ray).applyMatrix4(odwrotna.copy(neon.matrixWorld).invert());
  const p = lokalnyPromien.intersectBox(prostokatZMarginesem.copy(prostokatSzyldu(neon)).expandByVector(zapas.set(margines, margines, 0)), punktTrafienia);
  return p ? p.applyMatrix4(neon.matrixWorld).distanceTo(kamera.position) : null;
}
// Czy bieżący promień dochodzi do szyldu, zanim trafi w coś nieprzezroczystego (ściana, słup, inny szyld, auto).
function promienDochodzi(neon, odleglosc) {
  for (const h of raycaster.intersectObjects(scena.children, true)) {
    if (h.distance >= odleglosc - 0.5) return true; // dalej niż szyld (z zapasem na jego skrzynkę)
    const o = h.object;
    // kreski, szyby, kreskowanie; linie (przewody, deszcz) też nie, bo promień łapie je z zapasem 1 m
    if (!widoczny(o) || o.material?.transparent || o.name === 'neon-swiatlo' || o.isLine || o.isPoints) continue;
    let x = o;
    while (x && x !== neon) x = x.parent;
    return x === neon;
  }
  return true;
}
// Szyld zasłonięty: żaden z pięciu promieni (punkt kliknięcia i cztery przesunięte o margines) nie dochodzi do niego.
// Cienki słup przed szyldem nie blokuje stuknięcia, róg budynku tak. Liczone tylko przy kliknięciu: promień przez
// całą scenę jest za drogi na każdy ruch myszy.
const PRZESUNIECIA = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]];
function zasloniety(neon, x, y, r, marginesPx, margines) {
  for (const [dx, dy] of PRZESUNIECIA) {
    mysz.set(((x + dx * marginesPx - r.left) / r.width) * 2 - 1, -((y + dy * marginesPx - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(mysz, kamera);
    const d = wejscieWSzyld(neon, margines);
    if (d !== null && promienDochodzi(neon, d)) return false;
  }
  return true;
}
// klik: true przy kliknięciu (sprawdza zasłonięcie), false przy najechaniu myszą
function trafionyNeon(e, klik = false) {
  const r = canvas.getBoundingClientRect();
  mysz.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(mysz, kamera);
  const hit = raycaster.intersectObjects(klikalne, true)[0];
  if (hit) {
    let o = hit.object;
    while (o && !o.userData.projekt) o = o.parent;
    if (o) return o;
  }
  const marginesPx = e.pointerType === 'touch' || e.pointerType === 'pen' ? 22 : 4;
  const mPerPxNaMetr = (2 * Math.tan(THREE.MathUtils.degToRad(kamera.fov) / 2)) / r.height; // metry na piksel na 1 m odległości
  let najblizszy = null;
  let najMargines = 0;
  let odl = Infinity;
  for (const neon of klikalne) {
    // macierze świata są aktualne (renderer liczy je co klatkę)
    const srodek = prostokatSzyldu(neon).getCenter(punktTrafienia).applyMatrix4(neon.matrixWorld);
    const margines = marginesPx * mPerPxNaMetr * kamera.position.distanceTo(srodek);
    const d = wejscieWSzyld(neon, margines);
    if (d !== null && d < odl) {
      odl = d;
      najblizszy = neon;
      najMargines = margines;
    }
  }
  if (najblizszy && klik && zasloniety(najblizszy, e.clientX, e.clientY, r, marginesPx, najMargines)) return null;
  return najblizszy;
}

sterowanie.poRuchu = (e) => {
  if (sterowanie.zablokowana) return;
  nadNeonem = trafionyNeon(e);
  canvas.classList.toggle('nad-neonem', !!nadNeonem);
};

const panel = document.getElementById('panel');
function pokazPanel(id) {
  const p = PROJEKTY[id];
  document.getElementById('panel-tytul').textContent = p.tytul;
  document.getElementById('panel-krotko').textContent = p.krotko;
  document.getElementById('panel-tresc').innerHTML = p.tresc;
  panel.hidden = false;
  document.getElementById('wroc').focus({ preventScroll: true });
}

// Kadr na neon razem z witryną pod nim: skąd patrzy kamera (świat makiety: x wschód, y góra, z południe). Miejsca
// wybrane przeszukaniem ulicy (13.12.2026): neon i cała witryna w odkrytej części ekranu, napis pod kątem najwyżej ok.
// 45° od prostej i nic z modelu przed nimi. REDACT i DROKMO: naprzeciw witryny po drugiej stronie Portland St, nieco
// nad chodnikiem, między neonem a witryną. AKITARA wisi 13 m nad ulicą, a witryna patrzy w poprzek Changsha St:
// ujęcie z dołu w górę z rogu skrzyżowania, skąd widać i napis, i witrynę (ok. 50° od prostej).
const KADRY = {
  fabryka: [4, 2.6, -9.3],
  redact: [3.5, 3.2, 9.9],
  drokmo: [3.5, 3.2, 14.5],
};
// Najmniejsza szerokość tablicy neonu na ekranie (ułamek szerokości odkrytej części): poniżej napis byłby za mały
// do czytania i kadr wraca do samego neonu (telefon w pionie przy AKITARA).
const MIN_NEONU = 0.26;
let witrynyMakiety = null; // witryny pod neonami (zbudujWitryny), gdy już są

// Odkryta część ekranu przy otwartym panelu opisu (NDC od -1 do 1), z marginesem 4% (kadr z oddechem, nie na styk).
// Panel: 400 px przy prawej krawędzi, na telefonie (do 600 px, styles.css) dolne 58% ekranu.
function odkryteOkno() {
  const W = window.innerWidth, H = window.innerHeight;
  const px = telefon() ? { l: 0, r: W, t: 0, b: H * 0.42 } : { l: 0, r: W - Math.min(400, W), t: 0, b: H };
  const mx = Math.max(12, 0.04 * (px.r - px.l)), my = Math.max(12, 0.04 * (px.b - px.t));
  return { x0: ((px.l + mx) / W) * 2 - 1, x1: ((px.r - mx) / W) * 2 - 1, y0: 1 - ((px.b - my) / H) * 2, y1: 1 - ((px.t + my) / H) * 2 };
}
const telefon = () => matchMedia('(max-width: 600px)').matches; // ten sam próg co układ telefonu w styles.css

// Kadr z neonem (i witryną, gdy jest) z miejsca `pozycja` albo null (nie mieści się czytelnie).
function kadrZ(neon, pozycja, witryna, minNeonu = MIN_NEONU) {
  const p = prostokatSzyldu(neon);
  const punkty = [];
  for (const b of witryna ? [p, witryna.pudlo] : [p]) {
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
      const v = new THREE.Vector3(x, y, z);
      punkty.push(b === p ? v.applyMatrix4(neon.matrixWorld) : v);
    }
  }
  const okno = odkryteOkno();
  const kadr = KameraNaRogu.dopasujKadr(pozycja, punkty, kamera.aspect, okno);
  if (!kadr) return null;
  // szerokość tablicy na ekranie przy tym kadrze, jako ułamek odkrytej szerokości
  const pomocnicza = kamera.clone();
  pomocnicza.position.copy(pozycja);
  pomocnicza.rotation.set(kadr.pitch, kadr.yaw, 0, 'YXZ');
  pomocnicza.fov = kadr.fov;
  pomocnicza.updateProjectionMatrix();
  pomocnicza.updateMatrixWorld(true);
  const srodekY = (p.min.y + p.max.y) / 2;
  const a = new THREE.Vector3(p.min.x, srodekY, p.max.z).applyMatrix4(neon.matrixWorld).project(pomocnicza);
  const b = new THREE.Vector3(p.max.x, srodekY, p.max.z).applyMatrix4(neon.matrixWorld).project(pomocnicza);
  const W = window.innerWidth, H = window.innerHeight;
  const szerokosc = Math.hypot(((a.x - b.x) * W) / 2, ((a.y - b.y) * H) / 2) / (((okno.x1 - okno.x0) * W) / 2);
  if (szerokosc < minNeonu) return null;
  return { pozycja, ...kadr };
}

// Przelot do kadru projektu: neon z witryną (KADRY), inaczej sam neon z dawnego miejsca podjazdu, dopasowany do
// odkrytej części ekranu (witryny jeszcze się nie wczytały albo napis z witryną byłby za mały).
function lecNa(neon) {
  neon.updateWorldMatrix(true, false);
  // panel już otwarty (nowy kadr po zmianie rozmiaru): bez wstawiania treści od nowa i bez przenoszenia fokusu
  const gotowe = panel.hidden ? () => pokazPanel(neon.userData.projekt) : () => {};
  const witryna = witrynyMakiety?.lista.find((w) => w.projekt === neon.userData.projekt);
  const miejsce = KADRY[neon.userData.projekt];
  const zWitryna = witryna && miejsce && kadrZ(neon, new THREE.Vector3(...miejsce), witryna);
  if (zWitryna) return sterowanie.przelecDo(zWitryna, gotowe);
  const srodek = new THREE.Vector3().setFromMatrixPosition(neon.matrixWorld);
  const normalna = new THREE.Vector3(0, 0, 1).applyQuaternion(neon.getWorldQuaternion(new THREE.Quaternion()));
  // szyld dwustronny: wybierz stronę zwróconą do kamery startowej
  if (normalna.dot(sterowanie.dom.pozycja.clone().sub(srodek)) < 0) normalna.negate();
  const { w } = neon.userData.wymiary;
  const naWaskim = telefon();
  const odleglosc = w * (naWaskim ? 1.9 : 1.5) + 3;
  const poz = srodek.clone().addScaledVector(normalna, odleglosc);
  poz.y = Math.max(1.4, poz.y - odleglosc * 0.12);
  const samNeon = kadrZ(neon, poz, null, 0);
  if (samNeon) return sterowanie.przelecDo(samNeon, gotowe);
  // awaryjnie dawny podjazd: panel zasłania prawą część ekranu (komputer) albo dolną (telefon), więc neon przesunięty
  const przesuniecie = naWaskim ? { x: 0, y: 0.27 } : { x: 0.34 * Math.min(1, 400 / window.innerWidth), y: 0 };
  sterowanie.podjedzDo(srodek, normalna, odleglosc, gotowe, przesuniecie);
}

function skupNa(neon) {
  if (!neon || sterowanie.przejscie) return;
  skupiony = neon;
  if (!zrodla.hidden) pokazZrodla(false); // przycisk Sources znika w skupieniu, więc panel źródeł też
  rozmiarKadru = { w: window.innerWidth, h: window.innerHeight };
  document.body.classList.add('skupienie');
  lecNa(neon);
}

// Zmiana rozmiaru okna przy otwartym projekcie (obrót telefonu, zwężenie okna): kadr liczony od nowa, krótki przelot,
// żeby neon i witryna nie weszły pod panel. Pasek adresu na telefonie zmienia wysokość o kilka procent: to pomijamy
// (tylko na telefonie; na komputerze każda zmiana liczy kadr od nowa).
let rozmiarKadru = null;
let czasomierzKadru = 0;
function poRozmiarzeKadr(w, h) {
  if (!skupiony) return void (rozmiarKadru = null);
  if (telefon() && rozmiarKadru && rozmiarKadru.w === w && Math.abs(rozmiarKadru.h - h) < 0.15 * rozmiarKadru.h) return;
  clearTimeout(czasomierzKadru);
  czasomierzKadru = setTimeout(() => {
    if (!skupiony || !sterowanie.zablokowana) return;
    rozmiarKadru = { w: window.innerWidth, h: window.innerHeight };
    lecNa(skupiony);
  }, 150);
}

// Powrót do kadru startowego. Fokus wraca na przycisk projektu, który był otwarty (zgłoszenie #51: z klawiatury
// Enter, Esc i dalej Tab od tego samego miejsca); przyciski są ukryte w trakcie powrotu, więc dopiero po nim.
function wrocNaSrodek() {
  if (!skupiony || (sterowanie.przejscie && sterowanie.zablokowana === false)) return;
  const projekt = skupiony.userData.projekt;
  panel.hidden = true;
  skupiony = null;
  sterowanie.wroc(() => {
    document.body.classList.remove('skupienie');
    lista.querySelector(`[data-projekt="${projekt}"]`)?.focus({ preventScroll: true });
  });
}

sterowanie.poKliknieciu = (e) => {
  if (skupiony) {
    wrocNaSrodek();
    return;
  }
  skupNa(trafionyNeon(e, true));
};
document.getElementById('wroc').addEventListener('click', wrocNaSrodek);
// Esc zamyka najpierw panel źródeł (fokus zostaje na przycisku Sources), potem opis projektu
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!zrodla.hidden) pokazZrodla(false);
  else wrocNaSrodek();
});

// przyciski projektów (dostępność z klawiatury i na telefonie)
const lista = document.getElementById('lista-projektow');
function przyciskiProjektow() {
  lista.replaceChildren();
  const kolejnosc = Object.keys(PROJEKTY);
  // gdyby kilka szyldów prowadziło do tego samego projektu, przycisk kieruje na główny (nie na *_dol)
  const dolny = (n) => (n.name.endsWith('_dol') ? 1 : 0);
  klikalne.sort((a, b) => kolejnosc.indexOf(a.userData.projekt) - kolejnosc.indexOf(b.userData.projekt) || dolny(a) - dolny(b));
  const sa = new Set();
  for (const neon of klikalne) {
    if (sa.has(neon.userData.projekt)) continue; // jeden przycisk na projekt
    sa.add(neon.userData.projekt);
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = PROJEKTY[neon.userData.projekt].tytul;
    b.dataset.projekt = neon.userData.projekt;
    b.addEventListener('click', () => skupNa(neon));
    lista.append(b);
  }
}
przyciskiProjektow();

const zrodla = document.getElementById('zrodla');
const przyciskZrodel = document.getElementById('przelacz-zrodla');
function pokazZrodla(widoczne) {
  zrodla.hidden = !widoczne;
  przyciskZrodel.setAttribute('aria-expanded', String(widoczne));
  if (!widoczne && zrodla.contains(document.activeElement)) przyciskZrodel.focus({ preventScroll: true });
}
przyciskZrodel.addEventListener('click', () => pokazZrodla(zrodla.hidden));

// --- rozmiar i pętla ---
function rozmiar() {
  const w = window.innerWidth, h = window.innerHeight;
  // budżet ok. 2,4 mln pikseli na klatkę: Retina do 1,5×, duży ekran schodzi do ~1× (płynność na laptopie);
  // na słabym sprzęcie mniej (jakosc.js)
  const pr = jakosc.pixelRatio(w, h);
  renderer.setPixelRatio(pr);
  composer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  bloom.resolution.set(w, h);
  jakosc.poRozmiarze(w, h, pr);
  kamera.aspect = w / h;
  kamera.updateProjectionMatrix();
  sterowanie.ustawStart(widokStartowy(w / h));
  poRozmiarzeKadr(w, h);
}
// Widok startowy zależny od kształtu ekranu. Im węższy ekran w pionie, tym szerszy kąt widzenia
// i lekki obrót w prawo, żeby AKITARA, REDACT i DROKMO mieściły się w kadrze w całości (1024x768 i 1440x900:
// kąt 68; telefon 375x812: kąt 106, na obu brzegach ok. 0,05 rad zapasu w obrocie; pochylenie 0,32: AKITARA
// nie dotyka górnej krawędzi).
function widokStartowy(proporcje) {
  const t = THREE.MathUtils.clamp((1 - proporcje) / (1 - 0.46), 0, 1);
  return { yaw: 2.2 - 0.05 * t, pitch: 0.32, fov: 68 + 38 * t };
}
window.addEventListener('resize', rozmiar);
rozmiar();

// licznik klatek: ?fps w adresie pokazuje go na ekranie; wynik też w window.__makieta.fps
const pokazFps = new URLSearchParams(location.search).has('fps');
const fpsEl = pokazFps ? Object.assign(document.body.appendChild(document.createElement('div')), { className: 'fps' }) : null;
let fpsT0 = performance.now(), fpsN = 0;
function licznikFps(teraz) {
  fpsN++;
  if (teraz - fpsT0 >= 1000) {
    const fps = (fpsN * 1000) / (teraz - fpsT0);
    if (window.__makieta) window.__makieta.fps = Math.round(fps);
    if (fpsEl) fpsEl.textContent = `${fps.toFixed(0)} FPS · ${renderer.info.render.calls} draw calls · ${(renderer.info.render.triangles / 1000).toFixed(0)}k triangles`;
    fpsT0 = teraz;
    fpsN = 0;
  }
}

const zegar = new THREE.Clock();
// fale w odbiciach mokrego asfaltu (widać je tylko w starym widoku, ?szkic=0) stoją przy prefers-reduced-motion i ?ruch=0 (#51)
const bezFal = matchMedia('(prefers-reduced-motion: reduce)');
const falZamrozone = new URLSearchParams(location.search).get('ruch') === '0';
function klatka() {
  const dt = Math.min(zegar.getDelta(), 0.05);
  const t = zegar.elapsedTime;
  sterowanie.aktualizuj();
  // lekkie migotanie neonów; ten pod kursorem / wybrany świeci mocniej
  migotanie(wszystkie, t, [nadNeonem, skupiony]);
  ulica.userData.lustro.material.uniforms.uCzas.value = bezFal.matches || falZamrozone ? 0 : t;
  renderer.info.reset();
  composer.render();
  licznikFps(performance.now());
  jakosc.klatka(performance.now());
  requestAnimationFrame(klatka);
}

// fragmenty z Blendera w dwóch falach: najpierw róg z balkonem i pierzeja Portland (pierwszy obraz od razu),
// potem w tle otoczenie 360° (pn, zach, ne, se), które pojawia się łagodnie. Szyldy i klikalne dopisujemy po każdym.
const PIERWSZE = ['bohater', 'portland'];
const W_TLE = ['pn', 'zach', 'ne', 'se'];
const dodajFragment = (m) => {
  // ulica z modelu (wypalone kałuże światła) leży 6 mm nad chodnikami makiety, pod jej oznakowaniem
  for (const nazwa of ['ulica', 'portland_ulica']) {
    const ul = m.korzen.getObjectByName(nazwa);
    if (ul) ul.position.y = 0.006;
  }
  // gładki słup latarni na rogu z modelu: w jego miejscu stoi latarnia z detalami z ulica.js (zgłoszenie #40)
  if (m.korzen.name === 'model-bohater.glb') m.korzen.userData.wycieteLatarni = wytnijLatarnieModelu(m.korzen);
  wszystkie.push(...m.szyldy);
  if (m.klikalne.length) {
    klikalne.push(...m.klikalne);
    przyciskiProjektow();
  }
  return m;
};
const wczytaj = (f, opcje = {}) => wczytajModel(scena, `modele/${f}.glb`, { jasnosc: 0.86, maleTekstury, ...opcje }).then(dodajFragment);
// makieta jako szkic (świecą tylko neony projektów); ?szkic=0 to stary widok bez szkicu.
// szkic.js wczytujemy od razu, równolegle z modelami: szkic jest nakładany przed zdjęciem ekranu ładowania,
// a pętla klatek rusza dopiero po nim, więc stary, namalowany widok nie pojawia się ani na chwilę.
// Gdy szkic.js się nie wczyta, strona pokazuje stary widok zamiast błędu.
const zeSzkicem = trybSzkicu && zModelem;

// Ekran ładowania do końca (zgłoszenie #86): zakrywa makietę, aż gotowe jest wszystko, co widać z kadru startowego
// (obie fale modeli, szkic z detalami, witryny, sklepy, przechodnie w drugiej pozie, para, drzewa), i pokazuje postęp.
// Potem przycisk Start (src/ladowanie.js); dopiero on odsłania makietę. Bezpiecznik: gdy coś nie dojedzie, Start
// i tak po BEZPIECZNIK ms widocznej strony (karta w tle się nie liczy: tam klatki stoją i nic by się nie zbudowało),
// najwcześniej przy pierwszym obrazie; bez pierwszego obrazu sam napis „Still loading…”. Wagi kroków z grubsza jak
// czas na telefonie. __makieta.czasLadowania zostaje czasem pierwszego obrazu (jak przed #86: budżety testów sklepów
// i taksówek, pomiar), czas do Startu to czasStartu.
const BEZPIECZNIK = 20000;
const BUDZET_DETALI_ZA_EKRANEM = 40; // ms jednego kawałka detali za ekranem ładowania (zwykle 6, src/szkic.js)
let pierwszyObraz = false, bezpiecznikMinal = false, bladLadowania = false, czasomierzBezpiecznika = 0, startPokazany = false;
{
  // odliczanie tylko przy widocznej karcie
  let zostalo = BEZPIECZNIK, od = 0;
  const licz = () => {
    if (bezpiecznikMinal || startPokazany || bladLadowania) return;
    if (document.visibilityState === 'visible') {
      od = performance.now();
      czasomierzBezpiecznika = setTimeout(() => {
        if (startPokazany || bladLadowania) return; // komunikat o błędzie zostaje
        bezpiecznikMinal = true;
        window.__makieta.bezpiecznik = !window.__makieta.gotowe;
        if (pierwszyObraz) pokazStart();
        else ustawNapis('Still loading the city…');
      }, zostalo);
    } else if (od) {
      clearTimeout(czasomierzBezpiecznika);
      zostalo -= performance.now() - od;
      od = 0;
    }
  };
  document.addEventListener('visibilitychange', licz);
  licz();
}
const WAGI = { miasto: 1, model: 2, szkic: 0.5, budowa: 1, ruch: 0.5, tlo: 1, detale: 2, przechodnie: 0.5 };
const SUMA_WAG = WAGI.miasto + WAGI.budowa + (zModelem ? PIERWSZE.length * WAGI.model + W_TLE.length * WAGI.tlo : 0) +
  (zeSzkicem ? WAGI.szkic + WAGI.ruch + WAGI.detale + WAGI.przechodnie : 0);
let zrobione = 0;
const krok = (waga) => ustawPostep((zrobione += waga) / SUMA_WAG);
const zKrokiem = (p, waga) => p.then((w) => (krok(waga), w));
let wystartowana = false; // Start naciśnięty: fragment doładowany później (bezpiecznik) wchodzi łagodnie
const czekajAz = (warunek) => new Promise((ok) => { const k = () => (warunek() ? ok() : setTimeout(k, 100)); k(); });
const dwieKlatki = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
function pokazStart() {
  if (startPokazany) return;
  startPokazany = true;
  clearTimeout(czasomierzBezpiecznika);
  if (window.__makieta.szkic?.detale) window.__makieta.szkic.detale.budzetMs = 0; // bezpiecznik: dalej drobno, jak dawniej
  window.__makieta.czasStartu = Math.round(performance.now() - t0Ladowania);
  czekajNaStart().then(() => {
    wystartowana = true;
    schowajEkran();
    // od teraz zmiana pory dnia idzie przez ekran przejścia (src/przejscie.js, zgłoszenie #87); wcześniej zakrywa ją
    // ekran ładowania. Gotowe po dwóch klatkach w nowej porze: shadery przekompilowane (inne tonowanie), wszystko narysowane.
    wlaczPrzejscia({ gotowe: dwieKlatki });
    setTimeout(() => document.getElementById('podpowiedz').classList.add('ukryta'), 7000);
  });
}

const model = zModelem ? Promise.all(PIERWSZE.map((f) => zKrokiem(wczytaj(f), WAGI.model))) : Promise.resolve(null);
// szkic.js równolegle z modelami (opis wyżej, przy zeSzkicem)
const modulSzkicu = zeSzkicem ? import('./szkic.js').catch((err) => console.error('szkic:', err)) : Promise.resolve(null);

// (bryły z rysunkiem, src/budynki.js, wydzielone z siatki brył CSDI; tylko gdy są oba moduły: budynków i szkicu;
// pliki brył pobierają się od razu, wydzielenie i hasz tła czekają na moduły)
const zBrylami = modulBudynkow ? Promise.all([modulBudynkow, modulSzkicu]).then(([b, sz]) => (b && sz ? b : null)) : null;
const miasto = zBrylami
  ? zbudujMiasto(scena, { pomin, wydziel: zBrylami.then((b) => b?.BRYLY || null), haszDaleko: zBrylami.then((b) => !!b) })
  : zbudujMiasto(scena, { pomin });
Promise.all([zKrokiem(miasto, WAGI.miasto), model, zeSzkicem ? zKrokiem(modulSzkicu, WAGI.szkic) : modulSzkicu, modulBudynkow])
  .then(([{ budynki, tlo, wydzielone }, , m, modBudynkow]) => {
    if (tlo) tlo.userData.bezOdbicia = true;
    klimatyzatory(ulica, budynki, pomin);
    let s = null;
    // bryły z rysunkiem: siatka ścian od razu (szkic ją przerobi), rysunek w drugiej fali
    let bryly = null;
    try {
      if (modBudynkow && m) bryly = modBudynkow.zbudujBryly(scena, wydzielone);
    } catch (err) {
      console.error('budynki:', err);
      // bez dziury w miejscu brył: wydzielone trójkąty wracają jako zwykłe bryły tła
      if (wydzielone?.size) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from([...wydzielone.values()].flatMap((t) => [...t])), 3));
        geo.computeVertexNormals();
        budynki.add(new THREE.Mesh(geo, budynki.material));
      }
    }
    if (m) {
      try {
        s = window.__makieta.szkic = m.naszkicuj(scena, wszystkie, { neony: neonySzkicem });
        // zmiana pory dnia przy otwartej stronie (zegar co minutę, motyw komputera przy ?pora=system, ustaw() w testach):
        // bez przeładowania (render już słucha od startu, szkic bierze bieżącą paletę przy budowie, więc zmiana
        // w trakcie ładowania też trafia)
        naZmiane((p) => s.ustawMotyw(p));
        witrynyMakiety = window.__makieta.witryny = zbudujWitryny(scena, { maleTekstury }); // witryny z easter eggami pod neonami projektów
        zbudujPodpis(scena); // imię i nazwisko autora wpisane w chodnik przy rogu (easter egg, zgłoszenie #43)
        try {
          window.__makieta.partery = zbudujPartery(scena, { maleTekstury }); // sklepy w parterach (zgłoszenia #37, #38)
        } catch (err) {
          console.error('partery:', err);
        }
      } catch (err) {
        console.error('szkic:', err);
      }
    }
    krok(WAGI.budowa);
    // pierwsza klatka już w wyglądzie szkicu, narysowana za ekranem ładowania (pętla klatek rusza po szkicu)
    if (zeSzkicem) klatka();
    window.__makieta.czasLadowania = Math.round(performance.now() - t0Ladowania);
    jakosc.start();
    performance.mark('makieta-pierwszy-obraz');
    pierwszyObraz = true;
    if (bezpiecznikMinal) pokazStart(); // pierwszy obraz dopiero po bezpieczniku: Start od razu
    // drzewa skwerów (poza kadrem startowym) w następnej klatce po pierwszym obrazie, od razu ze szkicem
    // (s.odswiez obejmuje tylko nowe rzeczy), żeby ani przez chwilę nie stały w farbie
    // tak samo ruch ze zgłoszenia #54: para z kuchni (z dala od szyldów projektów) i jadąca taksówka
    const gotowyRuch = new Promise((ok) => requestAnimationFrame(() => {
      ulica.userData.posadzDrzewa();
      try {
        s?.dodajJazde?.();
        if (s && window.__makieta.partery) window.__makieta.para = zbudujPare(scena, window.__makieta.partery, { szyldy: klikalne, witryny: (witrynyMakiety?.lista || []).map((w) => w.pudlo), oko: sterowanie.dom.pozycja, yaw: sterowanie.dom.yaw });
      } catch (err) {
        console.error('ruch:', err);
      }
      s?.odswiez(wszystkie);
      if (zeSzkicem) krok(WAGI.ruch);
      ok();
    }));
    // stojący przechodnie (src/przechodnie.js) budują się po pierwszym obrazie, a ich drugą pozę (lekki ruch) liczą
    // po kawałku w wolnych chwilach od pierwszej klatki z ruchem
    const p = s?.przechodnie?.userData;
    const gotowiPrzechodnie = p?.gotowe ? zKrokiem(p.gotowe.then(() => czekajAz(() => !p.ruchGotowy || p.ruchGotowy())), WAGI.przechodnie) : Promise.resolve();
    let bladTla = false; // fragment otoczenia się nie wczytał: detale na niego nie poczekają
    let gotoweTlo = Promise.resolve();
    if (!zModelem) jakosc.wczytane();
    else {
      // druga fala: po pierwszym obrazie, żeby nie zabierała łącza fragmentom z pierwszego planu; za ekranem ładowania
      // bez łagodnego wejścia (nikt go nie widzi), po Start (bezpiecznik) łagodnie
      const tlo2 = W_TLE.map((f) => zKrokiem(wczytaj(f, { pojawianie: () => (wystartowana ? 900 : 0) }), WAGI.tlo).catch((err) => { bladTla = true; console.error(`modele/${f}.glb:`, err); }));
      // każdy fragment otoczenia doładowany w tle od razu dostaje szkic
      if (s) tlo2.forEach((p) => p.then(() => s.odswiez(wszystkie)).catch((err) => console.error('szkic:', err)));
      gotoweTlo = Promise.all(tlo2).then(() => {
        jakosc.wczytane();
        window.__makieta?.partery?.pokazTlo(); // sklepy przed otoczeniem dopiero przy nim
        if (window.__makieta) window.__makieta.czasCalosci = Math.round(performance.now() - t0Ladowania);
      });
    }
    // detale (src/detale.js) rozlewają się po kawałku na wszystkie modele, także otoczenie z drugiej fali; za ekranem
    // ładowania większymi kawałkami (klatek nikt nie widzi), po Start znowu po 6 ms
    if (s?.detale && !startPokazany) s.detale.budzetMs = BUDZET_DETALI_ZA_EKRANEM;
    const gotoweDetale = s?.detale ? zKrokiem(gotoweTlo.then(() => czekajAz(() => s.detale.gotowe || bladTla)), WAGI.detale) : Promise.resolve();
    // rysunek budynków z brył CSDI i ich sklepy (src/budynki.js): w drugiej fali, po otoczeniu i warstwie detali
    // (mapa szyldów do wycinania kresek za szyldami jest wtedy pełna, a uzupełnianie jej kosztowało ok. 80 ms w jednej
    // klatce), w osobnym zadaniu
    const gotoweBudynki = bryly && s?.dodajDetale ? gotoweDetale.then(() => new Promise((ok) => setTimeout(ok, 0))).then(() => {
      try {
        window.__makieta.budynki = modBudynkow.narysuj(scena, { szkic: s, partery: window.__makieta.partery });
        window.__makieta.budynki.bryly = bryly;
      } catch (err) {
        console.error('budynki:', err);
      }
    }) : Promise.resolve();
    // bryły tła daleko (src/miasto.js haszujTlo): siatka pięter i okna na bryłę, rzeczy na dachach z konturami szkicu;
    // w drugiej fali, także gdy rysunek budynków się nie udał
    const gotowyHasz = tlo?.geometry.userData.doHaszu ? gotoweDetale.then(() => new Promise((ok) => setTimeout(ok, 0))).then(() => {
      try {
        const rzeczy = haszujTlo(tlo);
        if (rzeczy && s?.dodajKonturyTla) tlo.geometry.userData.konturyRzeczy = s.dodajKonturyTla(rzeczy);
      } catch (err) {
        console.error('budynki:', err);
      }
    }) : Promise.resolve();
    Promise.all([gotowyRuch, gotowiPrzechodnie, gotoweTlo, gotoweDetale, gotoweBudynki, gotowyHasz])
      .then(dwieKlatki) // nowe siatki i tekstury już raz narysowane (wysłane do karty) za ekranem
      .then(() => {
        window.__makieta.gotowe = true;
        window.__makieta.ruchPrzyStarcie = !p?.ruchGotowy || p.ruchGotowy(); // dla testu: druga poza była przed Start
        window.__makieta.czasGotowosci = Math.round(performance.now() - t0Ladowania);
        pokazStart();
      });
  })
  .catch((err) => {
    // błąd przed pierwszym obrazem: napis zostaje (bezpiecznik go nie nadpisze). Błędy asynchroniczne po pierwszym
    // obrazie (klatki, obietnice niżej) tu nie trafiają, tylko do konsoli: wtedy Start po bezpieczniku, z napisem
    // „The city is ready”. Wyjątek rzucony od razu w tym samym .then (dziś nic takiego) też by tu trafił.
    bladLadowania = true;
    clearTimeout(czasomierzBezpiecznika);
    bladEkranu('Could not load the city: ' + err.message);
    console.error(err);
  });
// stary widok (?szkic=0, ?model=0) rysuje od początku, jak dotąd (z drzewami od razu)
if (!zeSzkicem) {
  ulica.userData.posadzDrzewa();
  klatka();
}

// do sprawdzania makiety z konsoli przeglądarki
// Czas jednej klatki niezależnie od tempa requestAnimationFrame (karta w tle): rysuje n klatek i czeka na GPU.
function zmierz(n = 60) {
  const gl = renderer.getContext();
  const px = new Uint8Array(4);
  composer.render();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  renderer.info.reset();
  const t0 = performance.now();
  for (let i = 0; i < n; i++) composer.render();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const ms = (performance.now() - t0) / n;
  return { msNaKlatke: +ms.toFixed(1), fpsMozliwe: Math.round(1000 / ms), wywolania: Math.round(renderer.info.render.calls / n), trojkaty: Math.round(renderer.info.render.triangles / n) };
}
window.__makieta = { scena, kamera, sterowanie, skupNa, klikalne, wrocNaSrodek, zmierz, renderer, composer, bloom, jakosc, pora: sterowaniePora };
