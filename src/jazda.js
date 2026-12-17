// Jadąca taksówka (zgłoszenia #54 i #62): jedna hybryda z src/taksowki.js przejeżdża skrzyżowanie, pozostałe stoją.
// Kierunki ulic z OpenStreetMap (tag oneway, docs/zrodla.md): Portland Street jednokierunkowa na północ, Changsha Street
// od skrzyżowania z Portland na zewnątrz (tu na zachód), Shanghai Street (koniec Changsha, ok. 62 m na zachód) na
// południe; ruch lewostronny. Trasa: z południa Portland (zza gęstej mgły, ok. 200 m od kamery) drugim pasem od
// zachodu, przed pasami przez Portland staje, gdy przechodzień jest na przejściu, skręca w lewo w Changsha (w ruchu
// lewostronnym krótki skręt), na jej końcu w lewo w Shanghai Street i znika za rogiem budynku (z kadru startowego
// zasłania go narożny blok), nigdy w kadrze ani w bryle budynku. Na Portland trasa idzie za prawdziwym przebiegiem
// ulicy z OSM (dalej od skrzyżowania lekko na zachód), bo bryły budynków z CSDI stoją w prawdziwych miejscach.
// Ruch jest czystą funkcją czasu (ustaw(t), jak chód w src/przechodnie.js): każdy cykl liczony raz (prędkość
// z ograniczeniem w skrętach, płynne ruszanie i hamowanie), a moment ruszenia sprzed pasów dobrany tak, żeby auto nie
// podjechało do żadnego przechodnia (ich miejsca też są funkcją tego samego czasu). Nadwozie lekko pochyla się przy
// hamowaniu (przód w dół) i ruszaniu (w górę), cień (kreskowanie pod autem) jedzie z autem bez pochylenia.
// Przednie koła (z rysunkiem) skręcają w łukach, ok. 20°. Gdy piesi zajmują pasy tak długo, że auto nie zdążyłoby za róg
// przed końcem cyklu, zostaje w gęstej mgle do następnego.
// Światła (#62): nocą i o zmierzchu (światła witryn z src/motyw.js) reflektory, tylne światła i lampa TAXI świecą ponad
// progiem poświaty, przed autem plama światła na jezdni; w dzień zgaszone.
// ?ruch=0 (zamrożenie do testów) i prefers-reduced-motion: taksówka stoi w jednym miejscu na Changsha (CHWILA_STOP).
import * as THREE from 'three';
import { taksowka, swiatlaTaksowki } from './taksowki.js';
import { miejscaChodzacych, czasRuchu } from './przechodnie.js';
import { paleta, naZmiane } from './motyw.js';

const CYKL = 90; // s: jeden przejazd z czekaniem i przerwą za rogiem
const PRZESUNIECIE = 2; // s: na początku cyklu taksówka jest już 2 s w drodze (ok. 185 m od kamery, w gęstej mgle)
const V = 6.5; // m/s przy skrzyżowaniu (ok. 23 km/h, wolno jak w ciasnej ulicy Mong Kok)
const V_DALEKO = 8.0; // m/s na Portland dalej niż 80 m od skrzyżowania (w mgle)
const V_SKRET = 3.0; // m/s w skręcie
const PRZYSP = 1.4, HAM = 1.9; // m/s²
const KROK = 1 / 60; // s: krok liczenia cyklu
const ZAPAS = 0.8; // m: najbliżej przechodnia (obrys auta)
const STOP_Z = 5.6; // przód auta przed pasami przez Portland (pasy od z = 2,2 do 5,2)
const STOP_X = -4.7; // przód skręcającego auta przed pasami przez Changsha (pasy od x = -8,2 do -5,2, z zapasem 0,3)
const CHWILA_STOP = 36.2; // s: chwila zamrożenia: auto po skręcie na Changsha (x ok. -17,5, bliżej niż 20 m od kamery), w kadrze startowym
const POCHYLENIE = 0.011; // rad na m/s² przyspieszenia (hamowanie 1,9 m/s²: ok. 1,2°)

// Trasa: punkty co 0,1 m. Portland: przy skrzyżowaniu x = -0,7 (z zapasem obok taksówek stojących przy x = 1,8), łagodnie
// do x = 0,5 (z zapasem obok taksówki stojącej przy pasach, x do -1,31); dalej od skrzyżowania za osią ulicy z OSM.
// Łuk o promieniu 7,55 m w lewo (zaczyna się na brzegu pasów; ciaśniejszy przechodziłby bliżej niż 1,5 m od kamery
// startowej w (1, -1,5)), na zachód po z = -2,2 (z zapasem obok postoju taksówek na Changsha, z do -0,45), na końcu
// Changsha łuk o promieniu 6 m w lewo w Shanghai Street i na południe, środkowym z trzech pasów: chodnik narożnika
// Changsha/Shanghai w src/ulica.js sięga do x = -60, czyli na wschodni pas prawdziwej jezdni (test_jazda.mjs, jezdnia).
const X_PORTLAND = 0.5, Z_CHANGSHA = -2.2, R_LUKU = 7.55;
const LUK = { r: R_LUKU, x: X_PORTLAND - R_LUKU, z: Z_CHANGSHA + R_LUKU }; // środek łuku (x, z)
const LUK2 = { r: 6, x: -56.6, z: Z_CHANGSHA + 6 }; // skręt w Shanghai Street
const Z_START = 200, Z_KONIEC = 42; // początek na Portland i koniec na Shanghai Street (za rogiem)
// oś Portland Street z OSM w układzie makiety (z: x); między punktami liniowo, dalej przedłużona
const OS_PORTLAND = [[0, 0], [77.7, -1.4], [90.8, -2.4], [169.2, -5.1], [260, -8.2]];
const osPortland = (z) => {
  for (let i = 1; i < OS_PORTLAND.length; i++) {
    const [z0, x0] = OS_PORTLAND[i - 1], [z1, x1] = OS_PORTLAND[i];
    if (z <= z1) return x0 + (x1 - x0) * Math.max(0, (z - z0) / (z1 - z0));
  }
  return OS_PORTLAND[OS_PORTLAND.length - 1][1];
};
// oś Shanghai Street: x = -62 przy Changsha, lekko na zachód ku południowi (OSM); auto przy osi, prawy bok 1,7 m od
// krawędzi chodnika narożnika (x = -60)
const xShanghai = (z) => LUK2.x - LUK2.r - 0.03 * (z - LUK2.z);
// przechodnie: pas w poprzek jezdni (src/ulica.js) i trasa przechodnia, który nim chodzi (src/przechodnie.js, TRASY)
const PRZEJSCIA = [
  { x: [-4.5, 3.5], z: [2.2, 5.2], kto: 2 }, // przez Portland
  { x: [-8.2, -5.2], z: [-7.5, 1.5], kto: 1 }, // przez Changsha
];
function trasa() {
  const pkt = [], skret = [];
  const xPortland = (z) => X_PORTLAND - (X_PORTLAND + 0.7) * THREE.MathUtils.smoothstep(z, 17, 31) + osPortland(z) * THREE.MathUtils.smoothstep(z, 35, 60);
  for (let z = Z_START; z > LUK.z; z -= 0.1) { pkt.push(new THREE.Vector2(xPortland(z), z)); skret.push(false); }
  for (let a = 0; a < Math.PI / 2; a += 0.1 / LUK.r) { pkt.push(new THREE.Vector2(LUK.x + LUK.r * Math.cos(a), LUK.z - LUK.r * Math.sin(a))); skret.push(true); }
  for (let x = LUK.x; x > LUK2.x; x -= 0.1) { pkt.push(new THREE.Vector2(x, Z_CHANGSHA)); skret.push(false); }
  for (let a = 0; a < Math.PI / 2; a += 0.1 / LUK2.r) { pkt.push(new THREE.Vector2(LUK2.x - LUK2.r * Math.sin(a), LUK2.z - LUK2.r * Math.cos(a))); skret.push(true); }
  for (let z = LUK2.z; z < Z_KONIEC; z += 0.1) { pkt.push(new THREE.Vector2(xShanghai(z), z)); skret.push(false); }
  // długość drogi do każdego punktu
  const s = [0];
  for (let i = 1; i < pkt.length; i++) s.push(s[i - 1] + pkt[i].distanceTo(pkt[i - 1]));
  return { pkt, s, skret, dl: s[s.length - 1] };
}
const T = trasa();
// punkt na drodze s: (x, z) i kierunek jazdy (kąt obrotu auta wokół pionu, 0 = przodem na +x)
const _a = new THREE.Vector2(), _b = new THREE.Vector2();
function naDrodze(s) {
  const { pkt, s: S } = T;
  let lo = 0, hi = S.length - 1;
  s = Math.min(Math.max(s, 0), T.dl);
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
  const u = (s - S[lo]) / Math.max(S[hi] - S[lo], 1e-9);
  const x = pkt[lo].x + (pkt[hi].x - pkt[lo].x) * u, z = pkt[lo].y + (pkt[hi].y - pkt[lo].y) * u;
  // kierunek z punktów 1 m przed i za (gładko także na styku prostej i łuku)
  const i0 = Math.max(0, lo - 10), i1 = Math.min(S.length - 1, hi + 10);
  _a.copy(pkt[i0]); _b.copy(pkt[i1]);
  return { x, z, obrot: Math.atan2(-(_b.y - _a.y), _b.x - _a.x) };
}
// skręt przednich kół na drodze s (rad, + w lewo): kąt Ackermanna z krzywizny drogi uśrednionej na 3 m (płynnie na
// styku prostej i łuku); w łuku o promieniu 7,55 m ok. 20°
function skretKol(s, rozstaw) {
  const a = naDrodze(s - 1.5).obrot, b = naDrodze(s + 1.5).obrot;
  const krzyw = Math.atan2(Math.sin(b - a), Math.cos(b - a)) / 3;
  return Math.atan(rozstaw * krzyw);
}
// ograniczenie prędkości na drodze: w skrętach V_SKRET, daleko na Portland V_DALEKO, przed wolniejszym hamowanie
const LIMIT = (() => {
  const n = T.pkt.length, lim = new Float32Array(n);
  for (let i = 0; i < n; i++) lim[i] = T.skret[i] ? V_SKRET : T.pkt[i].y > 80 ? V_DALEKO : V;
  for (let i = n - 2; i >= 0; i--) lim[i] = Math.min(lim[i], Math.sqrt(lim[i + 1] ** 2 + 2 * HAM * (T.s[i + 1] - T.s[i])));
  return lim;
})();
const limit = (s) => {
  const i = Math.min(T.pkt.length - 1, Math.max(0, Math.round(s / 0.1)));
  return LIMIT[i];
};
// Rysunek cienia (kreskowanie na jezdni, src/taksowki.js rysujCien): odcinki tuż nad jezdnią
const naJezdni = (k) => k[1] < 0.03 && k[4] < 0.03;

// Plama światła reflektorów na jezdni: miękki owal (tekstura z gradientu)
function plamaSwiatla() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const geo = new THREE.PlaneGeometry(4.2, 2.6);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  m.name = 'plama-swiatla';
  m.position.set(4.3, 0.03, 0); // przed przodem auta (x = 2,2)
  m.renderOrder = 2;
  // mgła w stronę czerni: światło dodane do zamglonego tła gaśnie z odległością (mgła three.js przesunęłaby je do
  // koloru mgły, a ten dodany drugi raz świeciłby jasnym placem w gęstej mgle, recenzja #62)
  m.userData.kolor = new THREE.Color(0, 0, 0);
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  m.onBeforeRender = (renderer, scena, kamera) => {
    const g = scena.fog?.density ?? 0;
    const d = kamera.getWorldPosition(p).distanceTo(m.getWorldPosition(q));
    m.material.color.copy(m.userData.kolor).multiplyScalar(Math.exp(-((g * d) ** 2)));
  };
  return m;
}

/**
 * Dodaje jadącą taksówkę do grupy ulicy i uruchamia jej ruch. Wołane po pierwszym obrazie (src/main.js przez
 * dodajJazde ze szkicu), przed odswiez, które rysuje auto osobno (rysunek jedzie razem z nim: userData.jedzie,
 * cień userData.rysunekOsobno; światła i plama poza szkicem: userData.bezSzkicu).
 */
export function dodajJadacaTaksowke(scena) {
  const ulica = scena.getObjectByName('ulica') || scena;
  // własna grupa: auto, jego rysunek i cień (src/szkic.js); testy porównujące klatki chowają ją po nazwie jak przechodniów
  const grupa = new THREE.Group();
  grupa.name = 'jazda';
  ulica.add(grupa);
  const t = taksowka(grupa, [0, 0], 0, 'hybryda');
  t.userData.jedzie = true;
  t.userData.cykl = CYKL;
  t.rotation.order = 'YZX'; // obrót wokół pionu, potem pochylenie (wokół osi z auta)
  // cień osobno: jedzie z autem, ale się nie pochyla
  const cien = new THREE.Group();
  cien.name = 'cien-jazdy';
  cien.userData.kreskiSzkicu = t.userData.kreskiSzkicu.filter(naJezdni);
  cien.userData.rysunekOsobno = true;
  cien.userData.czescJazdy = true;
  t.userData.kreskiSzkicu = t.userData.kreskiSzkicu.filter((k) => !naJezdni(k));
  grupa.add(cien);
  // przednie koła skręcają w łukach: siatka koła i jego kreski (opona, felga, bieżnik) w obrotowej grupie w miejscu
  // koła; src/szkic.js rysuje je osobno (userData.rysunekOsobno) obok auta, za() obraca rysunek razem z kołem
  const kola = [];
  const xKol = t.children.filter((o) => o.name === 'kolo').map((o) => o.position.x);
  const rozstaw = Math.max(...xKol) - Math.min(...xKol); // przód - tył
  for (const k of t.children.filter((o) => o.name === 'kolo')) {
    if (!k.geometry.boundingBox) k.geometry.computeBoundingBox();
    const R = k.geometry.boundingBox.max.y / 2, { x: kx, z: kz } = k.position;
    if (kx <= 0) continue;
    const naKole = (x, y, z) => Math.hypot(x - kx, y - R) <= R + 0.015 && Math.abs(z - kz) <= 0.14;
    const os = new THREE.Group();
    os.name = 'skret-kola';
    os.position.set(kx, 0, kz);
    os.userData.kreskiSzkicu = t.userData.kreskiSzkicu.filter(([ax, ay, az, bx, by, bz]) => naKole(ax, ay, az) && naKole(bx, by, bz))
      .map(([ax, ay, az, bx, by, bz, ...reszta]) => [ax - kx, ay, az - kz, bx - kx, by, bz - kz, ...reszta]);
    os.userData.rysunekOsobno = true;
    os.userData.czescJazdy = true;
    t.userData.kreskiSzkicu = t.userData.kreskiSzkicu.filter(([ax, ay, az, bx, by, bz]) => !(naKole(ax, ay, az) && naKole(bx, by, bz)));
    k.position.set(0, 0, 0);
    os.add(k);
    t.add(os);
    kola.push(os);
  }
  // światła (poza szkicem) i plama na jezdni (przy cieniu: bez pochylenia)
  const swiatla = swiatlaTaksowki(t);
  const nosnik = new THREE.Group(); // światła stoją i pochylają się z autem
  nosnik.name = 'swiatla';
  nosnik.userData.czescJazdy = true;
  nosnik.rotation.order = 'YZX';
  nosnik.add(swiatla.grupa);
  grupa.add(nosnik);
  const plama = plamaSwiatla();
  plama.userData.bezSzkicu = true;
  plama.userData.bezOdbicia = true;
  plama.userData.swiatloTaksowki = true;
  cien.add(plama);
  const KOLOR_PLAMY = new THREE.Color(0.3, 0.26, 0.18); // ciepła, pod progiem poświaty
  const ustawSwiatla = (p) => {
    const s = p.swiatla ?? 0;
    swiatla.ustaw(s);
    plama.visible = s > 0.02;
    plama.userData.kolor.copy(KOLOR_PLAMY).multiplyScalar(s);
    plama.material.color.copy(plama.userData.kolor);
  };
  ustawSwiatla(paleta());
  naZmiane(ustawSwiatla);
  t.userData.swiatla = () => ({ ...swiatla.stan(), plama: plama.visible ? Math.max(plama.userData.kolor.r, plama.userData.kolor.g, plama.userData.kolor.b) : 0 });
  // ozdoba w ruchu: kliknięcia w neony i promienie testów przez nią przechodzą
  for (const o of [t, cien]) o.traverse((x) => { if (x.isMesh) x.raycast = () => {}; });
  // obrys auta w (x, z) w jego układzie: do odstępu od przechodniów i miejsca postoju przed pasami
  const b = new THREE.Box3();
  t.updateMatrixWorld(true);
  t.traverse((c) => { if (c.isMesh && !c.userData.poswiata) b.union(new THREE.Box3().setFromObject(c)); });
  const przod = b.max.x, tyl = b.min.x, bok = Math.max(b.max.z, -b.min.z);
  // drogi postojów: przód auta przed pasami przez Portland (z = 5,6) i w skręcie przed pasami przez Changsha (x = -4,7)
  const STOPY = [0, 0];
  for (let s = 0; s < T.dl; s += 0.05) if (naDrodze(s).z - przod <= STOP_Z) { STOPY[0] = s; break; }
  for (let s = STOPY[0]; s < T.dl; s += 0.05) {
    const { x, obrot } = naDrodze(s);
    // narożnik przodu wychylony najdalej na zachód
    if (x + Math.cos(obrot) * przod - Math.abs(Math.sin(obrot)) * bok <= STOP_X) { STOPY[1] = s; break; }
  }

  // czy auto w miejscu s jest bliżej niż ZAPAS od któregoś przechodnia w chwili t
  const kolizja = (s, czas) => {
    const { x, z, obrot } = naDrodze(s);
    if (x < -22 || z > 22 || z < -16) return false; // z dala od przejść i tras przechodniów
    const c = Math.cos(obrot), sn = Math.sin(obrot);
    // czy przód auta (narożniki i środek zderzaka) jest na pasach przejścia: kierowca nie wjeżdża na pasy, ale auto,
    // które już je minęło przodem (stoi w skręcie), pieszy obchodzi
    const naPasach = (p) => [[przod, bok], [przod, -bok], [przod, 0]]
      .some(([lx, lz]) => { const wx = x + c * lx + sn * lz, wz = z - sn * lx + c * lz; return wx > p.x[0] - 0.3 && wx < p.x[1] + 0.3 && wz > p.z[0] - 0.3 && wz < p.z[1] + 0.3; });
    const ludzie = miejscaChodzacych(czas);
    for (let k = 0; k < ludzie.length; k++) {
      const [px, pz] = ludzie[k];
      const dx = px - x, dz = pz - z;
      if (Math.abs(dx) > 12 || Math.abs(dz) > 12) continue;
      // punkt w układzie auta (x do przodu, z w bok; obrót wokół pionu: świat x = c·lx + s·lz, z = -s·lx + c·lz)
      const lx = c * dx - sn * dz, lz = sn * dx + c * dz;
      const ox = Math.max(tyl - lx, lx - przod, 0), oz = Math.max(Math.abs(lz) - bok, 0);
      const odl = Math.hypot(ox, oz);
      if (odl < ZAPAS) return true;
      // kierowca nie wjeżdża na pasy, gdy ktoś na nich jest na jezdni w pobliżu (do 3,5 m od auta)
      for (const p of PRZEJSCIA) {
        if (p.kto !== k || odl > 3.5) continue;
        const naJezdni = px > p.x[0] && px < p.x[1] && pz > p.z[0] - 0.6 && pz < p.z[1] + 0.6;
        if (naJezdni && naPasach(p)) return true;
      }
    }
    return false;
  };
  // jeden przejazd od chwili t0 (czas przechodniów): drogi co KROK. Postoje: przed pasami przez Portland do chwili
  // puszczenia p[0] i w skręcie przed pasami przez Changsha do p[1] (null: bez postoju). Zwraca drogi, pierwszą
  // kolizję (indeks kroku albo -1) i drogę, na której do niej dochodzi.
  const przejazd = (t0, p, doKolizji = false) => {
    const drogi = [];
    let s = 0, v = limit(0), pierwsza = -1, sKolizji = Infinity;
    for (let i = 0; s < T.dl && i < CYKL / KROK; i++) {
      const czas = t0 + i * KROK;
      let cel = limit(s), granica = Infinity;
      for (let n = 0; n < 2; n++) {
        if (p[n] === null || czas >= p[n] || s > STOPY[n] + 0.01) continue;
        const d = Math.max(0, STOPY[n] - s);
        cel = Math.min(cel, Math.sqrt(2 * HAM * d), 1.5 * d); // na ostatnich centymetrach łagodnie do zera (bez szarpnięcia)
        granica = Math.min(granica, STOPY[n]);
      }
      v = cel < v ? Math.max(cel, v - HAM * 1.25 * KROK) : Math.min(cel, v + PRZYSP * KROK);
      if (s >= granica - 0.02) v = 0;
      s = Math.min(s + v * KROK, granica);
      drogi.push(s);
      if (pierwsza < 0 && kolizja(s, czas)) { pierwsza = i; sKolizji = s; if (doKolizji) break; }
    }
    return { drogi, pierwsza, sKolizji };
  };
  // chwila, w której auto staje na postoju n (z wcześniejszymi postojami z p)
  const dojazd = (t0, p, n) => {
    const q = p.slice();
    q[n] = Infinity;
    return t0 + przejazd(t0, q).drogi.findIndex((s) => s >= STOPY[n] - 0.02) * KROK;
  };
  // cykl k: najpierw bez zatrzymania. Przy kolizji: postój przed pasami przez Portland, ruszenie co 0,25 s później,
  // aż cały przejazd (także skręt przez pasy na Changsha) jest bez kolizji; kierowca czeka przed skrętem, nie w nim
  // (w łuku stałby tuż przed kamerą startową, na tle witryny AKITARA). Dopiero gdy 30 s nie wystarczy, drugi postój
  // w skręcie przed pasami przez Changsha, tak samo.
  const cykle = new Map(); // drogi cyklu k liczonego od chwili baza, pod kluczem 'baza|k'
  const liczone = new Set(); // cykle zlecone na wolną chwilę
  const klucz = (b, k) => b + '|' + k;
  const cykl = (b, k) => {
    const kl = klucz(b, k);
    if (cykle.has(kl)) return cykle.get(kl);
    const t0 = k * CYKL - PRZESUNIECIE + b; // początek cyklu w czasie przechodniów
    const p = [null, null];
    let wynik = przejazd(t0, p);
    // czas jazdy od postoju n do końca trasy (bez postojów, z ruszaniem): później puszczone auto nie zdążyłoby za róg
    // przed końcem cyklu i znikłoby w miejscu (recenzja #62)
    const reszta = STOPY.map((st) => (wynik.drogi.length - wynik.drogi.findIndex((x) => x >= st - 0.02)) * KROK + V / PRZYSP + 1);
    for (let n = 0; n < 2 && wynik.pierwsza >= 0; n++) {
      const tDojazd = dojazd(t0, p, n);
      const tMax = Math.min(tDojazd + 30, t0 + CYKL - reszta[n]);
      for (let tp = tDojazd + 0.5; tp < tMax; tp += 0.25) {
        p[n] = tp;
        wynik = przejazd(t0, p, true); // do pierwszej kolizji: szybciej
        if (wynik.pierwsza < 0) break;
      }
    }
    wynik = przejazd(t0, p);
    // gdy żadne ruszenie w czasie cyklu nie mija pieszych (tłum na pasach przez cały cykl): auto zostaje w gęstej mgle
    // do następnego cyklu, zamiast wjechać w pieszego albo zniknąć w miejscu (recenzja #62)
    const drogi = wynik.pierwsza >= 0 ? [] : wynik.drogi;
    if (cykle.size > 4) cykle.delete(cykle.keys().next().value);
    cykle.set(kl, drogi);
    return drogi;
  };
  // cykl w wolnej chwili przeglądarki (na telefonie do ok. 0,1 s liczenia), nie w klatce
  const policzWWolnej = (b, k) => {
    const kl = klucz(b, k);
    if (cykle.has(kl) || liczone.has(kl)) return;
    liczone.add(kl);
    const zrob = () => { liczone.delete(kl); cykl(b, k); };
    if (window.requestIdleCallback) requestIdleCallback(zrob, { timeout: 1000 });
    else setTimeout(zrob);
  };
  // pochylenie z przyspieszenia (różnica prędkości z 0,5 s, bez opóźnienia: drogi są znane naprzód)
  const W = 15; // kroków po każdej stronie
  const pochylenie = (drogi, i) => {
    const v = (j) => { j = Math.min(Math.max(j, 0), drogi.length - 2); return (drogi[j + 1] - drogi[j]) / KROK; };
    const a = (v(i + W) - v(i - W)) / (2 * W * KROK);
    return THREE.MathUtils.clamp(POCHYLENIE * a, -0.03, 0.03);
  };
  // rysunki auta i cienia (src/szkic.js) za autem
  const za = (o, src) => {
    const k = o.userData.kreskiJazdy;
    if (!k) return;
    k.userData.czescJazdy = true;
    k.visible = src.visible;
    k.position.copy(src.position);
    k.rotation.copy(src.rotation);
  };
  // auto (z cieniem, rysunkiem i plamą) w miejscu (x, z), obrócone o obrot, pochylone o pochyl
  const postaw = (x, z, obrot, pochyl = 0, widac = true, skret = 0) => {
    t.visible = cien.visible = nosnik.visible = widac;
    for (const os of kola) { os.rotation.y = widac ? skret : 0; za(os, os); }
    if (widac) {
      t.position.set(x, 0, z);
      t.rotation.set(0, obrot, pochyl);
      nosnik.position.copy(t.position);
      nosnik.rotation.copy(t.rotation);
      cien.position.set(x, 0, z);
      cien.rotation.set(0, obrot, 0);
    }
    za(t, t);
    za(cien, cien);
  };
  t.userData.postaw = (x, z, obrot) => postaw(x, z, obrot);
  // test_jazda.mjs: cykl k od chwili b: część trasy przejechana do końca cyklu (1: za rogiem), czy mija pieszych
  // bliżej niż ZAPAS, czy pominięty (auto zostaje w mgle)
  t.userData.dojezdza = (k, b = 0) => {
    const d = cykl(b, k), t0 = k * CYKL - PRZESUNIECIE + b;
    if (!d.length) return { droga: 1, kolizja: false, pominiety: true };
    return { droga: d[d.length - 1] / T.dl, kolizja: d.some((s, i) => kolizja(s, t0 + i * KROK)), pominiety: false };
  };
  // ustaw(t): czas przechodniów (src/przechodnie.js); poza drogą (przed startem cyklu i po wyjeździe) schowana.
  // Cykle co CYKL od chwili baza (bez wKlatce: od zera, jak w ?ruch=0 i w teście). wKlatce: pętla klatek nie liczy
  // cyklu sama. Gdy potrzebnego cyklu nie ma (po wczytaniu, po powrocie karty z tła), cykle zaczynają się od nowa
  // od tej chwili (auto 2 s w drodze, w gęstej mgle na Portland) i auto czeka schowane, aż cykl policzy się w wolnej
  // chwili. Gdyby to trwało tak długo, że auto wyjechałoby już z gęstej mgły (dalej niż 25 m drogi), cykle zaczynają
  // się od nowa jeszcze raz: auto nigdy nie pojawia się nagle w kadrze. Pierwszy cykl pominięty (piesi na pasach przez
  // cały cykl) też zaczyna się od nowa w następnej klatce, przy innym położeniu pieszych, a przerwa między klatkami
  // dłuższa niż 1 s (karta w tle) zaczyna cykle od nowa w gęstej mgle, zamiast pokazać auto w połowie trasy.
  let baza = 0, czekam = false, odNowa = false, ostatni = null;
  t.userData.ustaw = (czas, wKlatce = false) => {
    if (wKlatce) {
      if (ostatni !== null && Math.abs(czas - ostatni) > 1) odNowa = true;
      ostatni = czas;
    }
    let b = wKlatce ? baza : 0;
    let k = Math.floor((czas - b + PRZESUNIECIE) / CYKL);
    if (wKlatce && (odNowa || !cykle.has(klucz(b, k)))) {
      if (!czekam || odNowa) { baza = czas; czekam = true; odNowa = false; policzWWolnej(baza, 0); }
      b = baza;
      k = Math.floor((czas - b + PRZESUNIECIE) / CYKL);
    }
    const t0 = k * CYKL - PRZESUNIECIE + b;
    const drogi = wKlatce ? cykle.get(klucz(b, k)) || [] : cykl(b, k);
    if (wKlatce && cykle.has(klucz(b, k))) policzWWolnej(b, k + 1); // następny cykl zawczasu (także po pominiętym)
    const f = (czas - t0) / KROK, i = Math.floor(f);
    const s = i >= 0 && i < drogi.length - 1 ? drogi[i] + (drogi[i + 1] - drogi[i]) * (f - i) : Infinity;
    let widac = s < T.dl - 0.2; // po wyjeździe (za rogiem) schowana do następnego cyklu
    if (czekam && cykle.has(klucz(b, k))) {
      if (!drogi.length) odNowa = true; // pierwszy cykl pominięty: od nowa
      else { czekam = false; if (s > 25) { odNowa = true; widac = false; } }
    }
    if (!widac) return postaw(0, 0, 0, 0, false);
    const { x, z, obrot } = naDrodze(s);
    postaw(x, z, obrot, pochylenie(drogi, i), true, skretKol(s, rozstaw));
  };
  const zamrozone = new URLSearchParams(location.search).get('ruch') === '0';
  const spokojnie = matchMedia('(prefers-reduced-motion: reduce)');
  let stoi = zamrozone || spokojnie.matches;
  // od razu na miejscu (zamrożona) albo schowana do policzenia cyklu, nie na chwilę w środku skrzyżowania
  if (stoi) t.userData.ustaw(CHWILA_STOP);
  else t.userData.ustaw(czasRuchu(), true);
  const krok = () => {
    const stop = zamrozone || spokojnie.matches;
    if (stop && !stoi) t.userData.ustaw(CHWILA_STOP);
    else if (!stop) t.userData.ustaw(czasRuchu(), true);
    stoi = stop;
    requestAnimationFrame(krok);
  };
  requestAnimationFrame(krok);
  return t;
}
