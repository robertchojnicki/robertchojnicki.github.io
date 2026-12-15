// Jadąca taksówka (zgłoszenie #54): jedna hybryda z src/taksowki.js przejeżdża skrzyżowanie, pozostałe taksówki stoją.
// Portland Street jest tu jednokierunkowa na północ, Changsha Street na zachód (strzałki w src/ulica.js), więc trasa:
// z południa Portland (zza mgły) drugim pasem od zachodu, przed pasami przez Portland staje, gdy przechodzień jest na
// przejściu, potem skręca w lewo w Changsha (w ruchu lewostronnym to krótki skręt) i odjeżdża na zachód za mgłę.
// Cały przejazd widać z kadru startowego. Ruch jest czystą funkcją czasu (ustaw(t), jak chód w src/przechodnie.js):
// każdy cykl liczony raz (prędkość z ograniczeniem w skręcie, płynne ruszanie i hamowanie), a moment ruszenia sprzed
// pasów dobrany tak, żeby auto nie podjechało do żadnego przechodnia (ich miejsca też są funkcją tego samego czasu).
// ?ruch=0 (zamrożenie do testów) i prefers-reduced-motion: taksówka stoi w jednym miejscu na Changsha (CHWILA_STOP).
import * as THREE from 'three';
import { taksowka } from './taksowki.js';
import { miejscaChodzacych, czasRuchu } from './przechodnie.js';

const CYKL = 90; // s: jeden przejazd z czekaniem i przerwą za mgłą
const PRZESUNIECIE = 9; // s: na początku cyklu taksówka jest już 9 s w drodze (ok. 80 m na południe od skrzyżowania, w mgle)
const V = 6.5; // m/s na prostej (ok. 23 km/h, wolno jak w ciasnej ulicy Mong Kok)
const V_SKRET = 3.0; // m/s w skręcie
const PRZYSP = 1.4, HAM = 1.9; // m/s²
const KROK = 1 / 60; // s: krok liczenia cyklu
const ZAPAS = 0.8; // m: najbliżej przechodnia (obrys auta)
const STOP_Z = 5.6; // przód auta przed pasami przez Portland (pasy od z = 2,2 do 5,2)
const STOP_X = -4.7; // przód skręcającego auta przed pasami przez Changsha (pasy od x = -8,2 do -5,2, z zapasem 0,3)
const CHWILA_STOP = 22.85; // s: chwila zamrożenia: auto po skręcie na Changsha (x ok. -17,5, bliżej niż 20 m od kamery), w kadrze startowym

// Trasa: punkty co 0,1 m. Prosto na północ x = -0,7 (z zapasem obok taksówek stojących pod prąd przy x = 1,8), łagodnie do
// x = 0,5 (z zapasem obok taksówki stojącej przy pasach, x do -1,31), łuk o promieniu 7,55 m w lewo (zaczyna się na brzegu pasów;
// ciaśniejszy przechodziłby bliżej niż 1,5 m od kamery startowej w (1, -1,5)), na zachód po z = -2,2 (z zapasem obok postoju
// taksówek na Changsha, z do -0,45).
const X_PORTLAND = 0.5, Z_CHANGSHA = -2.2, R_LUKU = 7.55;
const LUK = { r: R_LUKU, x: X_PORTLAND - R_LUKU, z: Z_CHANGSHA + R_LUKU }; // środek łuku (x, z)
// przejścia: pas w poprzek jezdni (src/ulica.js) i trasa przechodnia, który nim chodzi (src/przechodnie.js, TRASY)
const PRZEJSCIA = [
  { x: [-4.5, 3.5], z: [2.2, 5.2], kto: 2 }, // przez Portland
  { x: [-8.2, -5.2], z: [-7.5, 1.5], kto: 1 }, // przez Changsha
];
function trasa() {
  const pkt = [];
  const xPortland = (z) => X_PORTLAND - (X_PORTLAND + 0.7) * THREE.MathUtils.smoothstep(z, 17, 31);
  for (let z = 140; z > LUK.z; z -= 0.1) pkt.push(new THREE.Vector2(xPortland(z), z));
  for (let a = 0; a < Math.PI / 2; a += 0.1 / LUK.r) pkt.push(new THREE.Vector2(LUK.x + LUK.r * Math.cos(a), LUK.z - LUK.r * Math.sin(a)));
  for (let x = LUK.x; x > -140; x -= 0.1) pkt.push(new THREE.Vector2(x, Z_CHANGSHA));
  // długość drogi do każdego punktu i odcinek łuku (ograniczenie prędkości w skręcie)
  const s = [0];
  for (let i = 1; i < pkt.length; i++) s.push(s[i - 1] + pkt[i].distanceTo(pkt[i - 1]));
  const skret = pkt.map((p) => p.x < X_PORTLAND + 0.01 && p.x > LUK.x - 0.01 && p.y < LUK.z + 0.01 && p.y > Z_CHANGSHA - 0.01);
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
// ograniczenie prędkości na drodze: w skręcie V_SKRET, przed nim hamowanie w czasie
const LIMIT = (() => {
  const n = T.pkt.length, lim = new Float32Array(n);
  for (let i = 0; i < n; i++) lim[i] = T.skret[i] ? V_SKRET : V;
  for (let i = n - 2; i >= 0; i--) lim[i] = Math.min(lim[i], Math.sqrt(lim[i + 1] ** 2 + 2 * HAM * (T.s[i + 1] - T.s[i])));
  return lim;
})();
const limit = (s) => {
  const i = Math.min(T.pkt.length - 1, Math.max(0, Math.round(s / 0.1)));
  return LIMIT[i];
};

/**
 * Dodaje jadącą taksówkę do grupy ulicy i uruchamia jej ruch. Wołane po pierwszym obrazie (src/main.js przez
 * dodajJazde ze szkicu), przed odswiez, które rysuje auto osobno (rysunek jedzie razem z nim: userData.jedzie).
 */
export function dodajJadacaTaksowke(scena) {
  const ulica = scena.getObjectByName('ulica') || scena;
  // własna grupa: auto i jego rysunek (src/szkic.js); testy porównujące klatki chowają ją po nazwie jak przechodniów
  const grupa = new THREE.Group();
  grupa.name = 'jazda';
  ulica.add(grupa);
  const t = taksowka(grupa, [0, 0], 0, 'hybryda');
  t.userData.jedzie = true;
  t.userData.cykl = CYKL;
  // ozdoba w ruchu: kliknięcia w neony i promienie testów przez nią przechodzą
  t.traverse((o) => { if (o.isMesh) o.raycast = () => {}; });
  // obrys auta w (x, z) w jego układzie: do odstępu od przechodniów i miejsca postoju przed pasami
  const b = new THREE.Box3().setFromObject(t);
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
    let s = 0, v = V, pierwsza = -1, sKolizji = Infinity;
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
    for (let n = 0; n < 2 && wynik.pierwsza >= 0; n++) {
      const tDojazd = dojazd(t0, p, n);
      for (let tp = tDojazd + 0.5; tp < tDojazd + 30; tp += 0.25) {
        p[n] = tp;
        wynik = przejazd(t0, p, true); // do pierwszej kolizji: szybciej
        if (wynik.pierwsza < 0) break;
      }
    }
    wynik = przejazd(t0, p);
    if (cykle.size > 4) cykle.delete(cykle.keys().next().value);
    cykle.set(kl, wynik.drogi);
    return wynik.drogi;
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
  // ustaw(t): czas przechodniów (src/przechodnie.js); poza drogą (przed startem cyklu i po wyjeździe) schowana.
  // Cykle co CYKL od chwili baza (bez wKlatce: od zera, jak w ?ruch=0 i w teście). wKlatce: pętla klatek nie liczy
  // cyklu sama. Gdy potrzebnego cyklu nie ma (po wczytaniu, po powrocie karty z tła), cykle zaczynają się od nowa
  // od tej chwili (auto 9 s w drodze, ok. 80 m na południe od skrzyżowania, w mgle) i auto czeka schowane, aż cykl
  // policzy się w wolnej chwili. Gdyby to trwało tak długo, że auto wyjechałoby już z mgły (dalej niż 95 m drogi,
  // z < 45), cykle zaczynają się od nowa jeszcze raz: auto nigdy nie pojawia się nagle blisko kamery.
  let baza = 0, czekam = false, odNowa = false;
  t.userData.ustaw = (czas, wKlatce = false) => {
    let b = wKlatce ? baza : 0;
    let k = Math.floor((czas - b + PRZESUNIECIE) / CYKL);
    if (wKlatce && (odNowa || !cykle.has(klucz(b, k)))) {
      if (!czekam || odNowa) { baza = czas; czekam = true; odNowa = false; policzWWolnej(baza, 0); }
      b = baza;
      k = Math.floor((czas - b + PRZESUNIECIE) / CYKL);
    }
    const t0 = k * CYKL - PRZESUNIECIE + b;
    const drogi = wKlatce ? cykle.get(klucz(b, k)) || [] : cykl(b, k);
    if (wKlatce && drogi.length) policzWWolnej(b, k + 1); // następny cykl zawczasu
    const f = (czas - t0) / KROK, i = Math.floor(f);
    const s = i >= 0 && i < drogi.length - 1 ? drogi[i] + (drogi[i + 1] - drogi[i]) * (f - i) : Infinity;
    t.visible = s < T.dl - 0.2; // po wyjeździe (za mgłą) schowana do następnego cyklu
    if (czekam && drogi.length) { czekam = false; if (s > 95) { odNowa = true; t.visible = false; } }
    const kreski = t.userData.kreskiJazdy; // rysunek auta (src/szkic.js) jedzie z nim
    if (kreski) kreski.visible = t.visible;
    if (!t.visible) return;
    const { x, z, obrot } = naDrodze(s);
    t.position.set(x, 0, z);
    t.rotation.y = obrot;
    if (kreski) { kreski.position.copy(t.position); kreski.rotation.copy(t.rotation); }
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
