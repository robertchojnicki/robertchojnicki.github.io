// Neony i świecący zabudowany balkon.
// Szyldy jak na zdjęciach z rogu: rama z pojedynczych rurek, pionowe rurki w tle, znaki jako świecące kontury,
// stelaże i wysięgniki z prętów. Kształt, kolor i położenie wzorowane na prawdziwych szyldach; napisy własne
// (projekty albo ogólne słowa), bez nazw prawdziwych firm.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PROJEKTY } from './projekty.js';

const PX_NA_M = 110;
const RODZINA = '"Arial Black", "Helvetica Neue", Arial, sans-serif';
const stal = new THREE.MeshStandardMaterial({ color: 0x34343c, roughness: 0.55, metalness: 0.7 });
const skrzynkaMat = new THREE.MeshStandardMaterial({ color: 0x0c0a12, roughness: 0.8, metalness: 0.3 });

// Pręt (walec) między dwoma punktami, jako geometria do scalenia.
function pret(a, b, r) {
  const d = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.CylinderGeometry(r, r, d.length(), 6, 1, true);
  g.translate(0, d.length() / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  g.translate(a.x, a.y, a.z);
  return g;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Znaki: kontur liter (jak wygięta rurka) z poświatą, na przezroczystym tle.
function teksturaZnakow({ w, h, napis, podpis, kolorNapisu, kolorPodpisu, pion }) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * PX_NA_M);
  c.height = Math.round(h * PX_NA_M);
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const rysuj = (tekst, x, y, rozmiar, kolor, waga = 900) => {
    g.font = `${waga} ${rozmiar}px ${RODZINA}`;
    // poświata
    g.shadowColor = kolor;
    g.shadowBlur = rozmiar * 0.35;
    g.strokeStyle = kolor;
    g.lineWidth = rozmiar * 0.075;
    g.globalAlpha = 0.9;
    g.strokeText(tekst, x, y);
    // jasny rdzeń rurki
    g.shadowBlur = rozmiar * 0.08;
    g.strokeStyle = 'rgba(255,245,235,0.85)';
    g.lineWidth = rozmiar * 0.022;
    g.strokeText(tekst, x, y);
    // lekkie wypełnienie (światło odbite od tła liter)
    g.shadowBlur = 0;
    g.globalAlpha = 0.16;
    g.fillStyle = kolor;
    g.fillText(tekst, x, y);
    g.globalAlpha = 1;
  };
  if (pion) {
    const znaki = [...napis];
    const rozmiar = Math.min(c.width * 0.68, (c.height * 0.84) / znaki.length);
    znaki.forEach((z, i) => rysuj(z, c.width / 2, c.height * 0.08 + rozmiar * (i + 0.5), rozmiar, kolorNapisu));
  } else if (napis) {
    let rozmiar = c.height * (podpis ? 0.5 : 0.62);
    g.font = `900 ${rozmiar}px ${RODZINA}`;
    const szer = g.measureText(napis).width;
    if (szer > c.width * 0.82) rozmiar *= (c.width * 0.82) / szer;
    rysuj(napis, c.width / 2, c.height * (podpis ? 0.4 : 0.52), rozmiar, kolorNapisu);
    if (podpis) rysuj(podpis, c.width / 2, c.height * 0.79, c.height * 0.2, kolorPodpisu || kolorNapisu, 700);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Rurki szyldu (rama i pionowe paski w tle) jako geometria, scalona osobno dla każdego koloru.
function rurki({ w, h, ramka, ramka2, paski }) {
  const wgKoloru = new Map();
  const dodaj = (kolor, geo, rola = 'ramka') => {
    const klucz = kolor + '|' + rola;
    if (!wgKoloru.has(klucz)) wgKoloru.set(klucz, []);
    wgKoloru.get(klucz).push(geo);
  };
  const z = 0.17;
  const r = 0.035;
  const ramkaProst = (m, kolor) => {
    const x0 = -w / 2 + m, x1 = w / 2 - m, y0 = -h / 2 + m, y1 = h / 2 - m;
    dodaj(kolor, pret(V(x0, y0, z), V(x1, y0, z), r));
    dodaj(kolor, pret(V(x1, y0, z), V(x1, y1, z), r));
    dodaj(kolor, pret(V(x1, y1, z), V(x0, y1, z), r));
    dodaj(kolor, pret(V(x0, y1, z), V(x0, y0, z), r));
  };
  ramkaProst(0.06, ramka);
  if (ramka2) ramkaProst(0.2, ramka2);
  if (paski) {
    const n = Math.max(4, Math.round(w / 0.42));
    const m = ramka2 ? 0.3 : 0.16;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + m + ((w - 2 * m) * (i + 0.5)) / n;
      dodaj(paski[i % paski.length], pret(V(x, -h / 2 + m, z - 0.05), V(x, h / 2 - m, z - 0.05), 0.018), 'pasek');
    }
  }
  return wgKoloru;
}

// Jeden szyld. dwustronny = wysunięty nad ulicę (widać z obu stron); sciana = punkt fasady w świecie (stelaż).
function szyld(opcje) {
  const { w, h, jasnosc = 1.0, dwustronny = false, kolorSwiatla, daszek = false } = opcje;
  const grupa = new THREE.Group();
  const materialy = [];
  // skrzynka (ciemne tło szyldu)
  grupa.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.26), skrzynkaMat));
  const strony = dwustronny ? [0, Math.PI] : [0];
  // rurki
  for (const [klucz, geos] of rurki(opcje)) {
    const [kolor, rola] = klucz.split('|');
    const baza = new THREE.Color(kolor).multiplyScalar((rola === 'pasek' ? 0.9 : 2.2) * jasnosc);
    const m = new THREE.MeshBasicMaterial({ color: baza.clone() });
    materialy.push({ m, baza });
    const geo = mergeGeometries(geos);
    for (const ry of strony) {
      const mesh = new THREE.Mesh(geo, m);
      mesh.rotation.y = ry;
      grupa.add(mesh);
    }
  }
  // znaki
  if (opcje.napis) {
    const tex = teksturaZnakow(opcje);
    const baza = new THREE.Color(2.4 * jasnosc, 2.4 * jasnosc, 2.4 * jasnosc);
    const m = new THREE.MeshBasicMaterial({ map: tex, color: baza.clone(), transparent: true, depthWrite: false });
    materialy.push({ m, baza });
    for (const ry of strony) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      p.rotation.y = ry;
      p.position.z = ry ? -0.2 : 0.2;
      grupa.add(p);
    }
  }
  // daszek z blachy nad dużym szyldem (jak na zdjęciach 1 i 4)
  if (daszek) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.05, 0.9), new THREE.MeshStandardMaterial({ color: 0x6a5a80, roughness: 0.5, metalness: 0.5 }));
    d.position.set(0, h / 2 + 0.25, 0);
    d.rotation.x = 0.0;
    d.rotation.z = 0.06;
    grupa.add(d);
  }
  if (kolorSwiatla) {
    const s = new THREE.PointLight(kolorSwiatla, 14 * Math.sqrt(w * h), 22, 2);
    s.position.set(0, -0.2, dwustronny ? 0 : 1.2);
    grupa.add(s);
  }
  grupa.userData.materialy = materialy;
  grupa.userData.wymiary = { w, h };
  grupa.userData.opcje = opcje;
  return grupa;
}

// Ustawienie i stelaż. twarz: kierunek, w który patrzy szyld (+x, -x, +z, -z).
function ustaw(grupa, [x, y, z], twarz, sciana) {
  grupa.position.set(x, y, z);
  grupa.rotation.y = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 }[twarz];
  grupa.updateMatrixWorld(true);
  const { w, h } = grupa.userData.wymiary;
  const geos = [];
  if (sciana && grupa.userData.opcje.dwustronny) {
    // wysięgnik: ściana leży na lokalnej osi X szyldu
    const lokalnie = grupa.worldToLocal(new THREE.Vector3(sciana.x ?? x, y, sciana.z ?? z));
    const xs = Math.sign(lokalnie.x) || 1;
    const xw = lokalnie.x; // położenie ściany
    const xb = (xs * w) / 2; // bliższa krawędź szyldu
    const xd = (-xs * w) / 2; // dalsza krawędź
    const gora = h / 2 + 0.12, dol = -h / 2 - 0.12;
    for (const zz of [-0.1, 0.1]) {
      geos.push(pret(V(xw, gora, zz), V(xd, gora, zz), 0.03)); // górna belka aż do końca szyldu
      geos.push(pret(V(xw, dol, zz), V(xb, dol, zz), 0.025));
      geos.push(pret(V(xw, gora + Math.min(2.2, w * 0.35), zz), V(xd * 0.85, gora, zz), 0.02)); // cięgno ukośne
      // kratownica między belkami przy ścianie
      const n = Math.max(1, Math.round(Math.abs(xb - xw) / 0.5));
      for (let i = 0; i < n; i++) {
        const a = xw + ((xb - xw) * i) / n, b = xw + ((xb - xw) * (i + 1)) / n;
        geos.push(pret(V(a, i % 2 ? dol : gora, zz), V(b, i % 2 ? gora : dol, zz), 0.015));
      }
      // wieszaki nad szyldem
      for (const t of [-0.4, 0, 0.4]) geos.push(pret(V(t * w, gora, zz), V(t * w, h / 2, zz), 0.012));
    }
  } else if (!grupa.userData.opcje.dwustronny) {
    // szyld płaski: krótkie wsporniki do ściany za nim
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      geos.push(pret(V((sx * w) / 2.6, (sy * h) / 2.6, -0.13), V((sx * w) / 2.6, (sy * h) / 2.6, -0.45), 0.025));
    }
  }
  if (geos.length) grupa.add(new THREE.Mesh(mergeGeometries(geos), stal));
  return grupa;
}

// bezRogu: duży szyld Akitary, szyld pod nim i balkon są w modelu z Blendera (modele/bohater.glb);
// wtedy szyldy na fasadach stoją przy prawdziwych ścianach z danych (Portland x ≈ -9,4, Changsha płn. z ≈ -10,2).
// pomin(x, z, zapas): strefy modelu z Blendera (model.js) - tam szyldy są w modelu, makieta ich nie dubluje
export function zbudujNeony(scena, { bezRogu = false, pomin } = {}) {
  const wolne = (s) => !(pomin && pomin(s.poz[0], s.poz[2], 4));
  const klikalne = [];
  const wszystkie = [];
  const dodaj = (g, projekt) => {
    scena.add(g);
    wszystkie.push(g);
    // wadliwa: null = szyld w ruchu, -1 = zatrzymany przez test, indeks = materiał przepalonej litery (migotanie niżej)
    g.userData.wadliwa = null;
    g.userData.faza = Math.random() * 100;
    if (projekt) {
      g.userData.projekt = projekt;
      klikalne.push(g);
    }
    return g;
  };

  if (!bezRogu) {
  // 1. Duży wysunięty szyld na rogu, nad Changsha Street (zdjęcia 1, 3, 4) -> studio Akitara
  dodaj(
    ustaw(
      szyld({
        w: 7.6, h: 2.6, dwustronny: true, daszek: true,
        ramka: '#5fd0ff', ramka2: '#3a6bff', paski: ['#ff2a6d', '#ffd23f', '#4fd2ff', '#ff4fd8', '#ff2a6d'],
        napis: PROJEKTY.fabryka.napisNeonu, podpis: PROJEKTY.fabryka.podpisNeonu,
        kolorNapisu: '#ff2b2b', kolorPodpisu: '#4dff7a', kolorSwiatla: '#ff4f8b',
      }),
      [-12.2, 13.2, 1.2], '+x', { z: 5.0 }
    ),
    'fabryka'
  );
  // druga, niższa część tego samego stelaża (niebieska ramka, za dużym szyldem)
  dodaj(ustaw(szyld({ w: 4.2, h: 1.6, dwustronny: true, ramka: '#3a6bff', paski: ['#ff2a6d', '#ffffff', '#3a6bff'] }), [-15.6, 11.0, 2.2], '+x', { z: 5.0 }));

  }

  // 2. Szyldy płasko na fasadzie od Portland Street (fasada x ≈ -8, patrzą na wschód; zdjęcie 5).
  //    bezRogu: są w modelu z Blendera (modele/portland.glb, z userData.projekt), więc tu ich nie ma.
  if (!bezRogu) {
  dodaj(
    ustaw(
      szyld({
        w: 4.0, h: 1.6, ramka: '#2f6bff', ramka2: '#a040ff', paski: ['#ffd23f', '#ff2a6d', '#2f6bff'],
        napis: PROJEKTY.redact.napisNeonu, kolorNapisu: '#ff3030', kolorSwiatla: '#4a6bff',
      }),
      [bezRogu ? -9.0 : -7.6, 7.4, 9.0], '+x'
    ),
    'redact'
  );
  dodaj(
    ustaw(
      szyld({
        w: 4.2, h: 1.6, ramka: '#ff4a1c', paski: ['#ffcc33', '#ffb020'],
        napis: PROJEKTY.drokmo.napisNeonu, podpis: PROJEKTY.drokmo.podpisNeonu,
        kolorNapisu: '#ff2020', kolorPodpisu: '#ffffff', kolorSwiatla: '#ffae33',
      }),
      [bezRogu ? -9.0 : -7.6, 7.4, 15.0], '+x'
    ),
    'drokmo'
  );
  }

  // 3. Dalej na południe wzdłuż Portland Street: szyldy wysunięte nad ulicę (dekoracja, ogólne słowa)
  const scianaZach = { x: bezRogu ? -9.8 : -8.0 };
  const dalsze = [
    { poz: [-5.4, 9.5, 30], w: 4.0, h: 1.4, ramka: '#c040ff', napis: '夜市', kolor: '#ff3030' },
    { poz: [-5.4, 8.0, 38], w: 3.6, h: 1.3, ramka: '#30ff80', napis: '麵 · 粥', kolor: '#ff4040' },
    { poz: [-6.6, 15.5, 44], w: 1.3, h: 4.4, ramka: '#ff6020', napis: '糖水', kolor: '#ffb030', pion: true },
    { poz: [-5.4, 10.5, 52], w: 4.4, h: 1.5, ramka: '#ff40c0', napis: '旺角', kolor: '#ffd040' },
    { poz: [-5.8, 7.5, 62], w: 3.0, h: 1.2, ramka: '#40d0ff', napis: 'OPEN', kolor: '#40d0ff' },
  ];
  // w strefach modelu szyldy nad Portland są w modelu (modele/portland.glb, zach.glb)
  for (const s of dalsze.filter((d) => wolne(d) && !(bezRogu && d.poz[2] <= 40))) {
    dodaj(ustaw(szyld({ ...s, dwustronny: true, kolorNapisu: s.kolor, paski: s.pion ? null : [s.ramka] }), s.poz, '-z', scianaZach));
  }
  // na północ wzdłuż Portland (za plecami w widoku startowym)
  const polnoc = [
    { poz: [-5.6, 9, -24], w: 3.8, h: 1.4, ramka: '#ff3080', napis: '茶餐廳', kolor: '#ffe040' },
    { poz: [-6.6, 14, -34], w: 1.2, h: 4.0, ramka: '#ff8030', napis: '夜宵', kolor: '#ff4040', pion: true },
    { poz: [-5.4, 8, -46], w: 3.4, h: 1.3, ramka: '#40c0ff', napis: '小食', kolor: '#ff5050' },
  ];
  for (const s of polnoc.filter(wolne)) {
    dodaj(ustaw(szyld({ ...s, dwustronny: true, kolorNapisu: s.kolor, paski: s.pion ? null : [s.ramka] }), s.poz, '+z', scianaZach));
  }
  // wzdłuż Changsha na zachód: mały szyld pod balkonem i pionowy nad postojem taksówek
  dodaj(ustaw(szyld({ w: 3.2, h: 1.2, ramka: '#ff50d0', napis: '串燒', kolorNapisu: '#ffffff' }), [-17.5, 6.6, bezRogu ? -9.75 : -9.0], '+z'));
  if (wolne({ poz: [-34, 9, 3.6] })) {
    dodaj(ustaw(szyld({ w: 1.1, h: 3.4, dwustronny: true, ramka: '#ff3030', napis: '宵夜', kolorNapisu: '#ffd030', pion: true }), [-34, 9, 3.6], '+x', { z: 5.0 }));
  }

  // Po wschodniej stronie skwerów (tyły budynków przy Nathan Road): duże jasne szyldy w głębi
  const nathan = [
    { poz: [26.4, 9, -16], w: 6, h: 2.2, ramka: '#ff3090', napis: '金行', kolor: '#ffd040' },
    { poz: [26.4, 14, -7], w: 2.0, h: 7.0, ramka: '#40c8ff', napis: '酒樓', kolor: '#ff4040', pion: true },
    { poz: [22.6, 8, 9], w: 7, h: 2.4, ramka: '#ffb020', napis: '鐘錶', kolor: '#ff3030' },
    { poz: [22.4, 18, 18], w: 8, h: 3.0, ramka: '#30ff90', napis: '藥行', kolor: '#ffffff' },
  ];
  nathan.forEach((s, i) => {
    if (!wolne(s)) return;
    dodaj(ustaw(szyld({ ...s, kolorNapisu: s.kolor, paski: [s.ramka], kolorSwiatla: i % 2 ? undefined : s.ramka }), s.poz, '-x'));
  });

  const balkon = bezRogu ? null : zbudujBalkon(scena);
  return { klikalne, wszystkie, balkon };
}

// --- Ruch neonów (zgłoszenie #28): jak prawdziwe rurki neonowe w Mong Kok, subtelnie ---
// - migotanie: lekkie, nieregularne drganie jasności (szum, nie sinus), boczne szyldy czasem na ułamek sekundy
//   przysiadają; neony projektów najwyżej leciutko i nigdy nie gasną (zawsze czytelne i klikalne),
// - przepalona litera: jedna litera jednego bocznego szyldu (blisko rogu, w kadrze startowym) co jakiś czas mruga
//   nieregularną serią albo na chwilę gaśnie i drży,
// - zapłon: przy wczytaniu nocą i po zmianie motywu na noc szyldy zapalają się po kolei od rogu w głąb ulic:
//   boczne od zgaszonych (dwa, trzy niepewne mrugnięcia, rozbłysk, uspokojenie), projekty tylko z krótkim rozbłyskiem,
// - poświata: kreskowanie wokół neonu projektu (neony-szkic.js) oddycha powoli i idzie za jasnością neonu;
//   w starym widoku (?szkic=0) tak samo lampa szyldu.
// W dzień (neony jak kredka) i przy prefers-reduced-motion nic się nie rusza; o zmierzchu (od zapłonu, motyw.js
// swiatlaNeonow) i o świcie na jasnej kartce neony żyją jak w nocy, a przygasają ku kartce; przed zapłonem są kredką. Dzień poznajemy po papierze szkicu; stary widok
// (?szkic=0, ?model=0) nie ma papieru i jest zawsze nocny (main.js), więc tam neony żyją jak w nocy.
// Koszt: tylko kolory materiałów i uniformy,
// bez nowych siatek i wywołań rysowania; litera to jeden dodatkowy program shadera na jednym materiale.
// Zamrożenie do testów porównujących zrzuty: ?ruch=0 w adresie zatrzymuje cały ruch neonów (jak reduced motion),
// a userData.wadliwa = -1 (test_detale*.mjs i test_witryny.mjs przed zrzutami) zatrzymuje jeden szyld.
// Szyldy z modeli (model.js) losują wadliwa po staremu (indeks albo -1), więc przygotujRuch przy pierwszym spotkaniu
// szyldu ustawia null. Testy ustawiają -1 dopiero po wczytaniu całości (czasCalosci), gdy wszystkie szyldy są już w ruchu.
const spokojnie = matchMedia('(prefers-reduced-motion: reduce)');
const zamrozone = new URLSearchParams(location.search).get('ruch') === '0';
// środek zapłonu: miejsce kamery startowej na skrzyżowaniu (main.js); szyldy zapalają się od niego w głąb ulic
const SRODEK_ZAPLONU = V(1.0, 1.65, -1.5);
const ZGASZONY = 0.12; // zimne szkło zgaszonej rurki: ledwie widać kolor
// zaplon: { start, czas, ekran } w czasie t pętli klatek; dzien: motyw z poprzedniej klatki (null przed pierwszą);
// litera: wybrana przepalona litera; szyldowLitery: przy ilu szyldach ostatnio jej szukano (nowe szyldy: szukamy znowu)
const ruch = { zaplon: null, dzien: null, litera: null, szyldowLitery: 0, nr: 0 };

// Szum wartości 1D (-1..1): gładki, nieregularny, inny dla każdego ziarna.
const hash = (x) => { const s = Math.sin(x * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
function szum(x, ziarno) {
  const i = Math.floor(x), f = x - i;
  const a = hash(i + ziarno * 57.3), b = hash(i + 1 + ziarno * 57.3);
  return (a + (b - a) * f * f * (3 - 2 * f)) * 2 - 1;
}

// Krzywa zapłonu bocznego szyldu: u sekund od jego kolei. Najpierw zgaszony, potem 1 do 3 niepewnych mrugnięć
// (różne dla każdego szyldu), rozbłysk 1,6 i spokojne zejście do 1.
function krzywaZaplonu(u, h) {
  if (u < 0) return ZGASZONY;
  const mrugniecia = [[0, 0.05], [0.11, 0.15], [0.21, 0.24]].slice(0, 1 + Math.floor(h * 3));
  for (const [a, b] of mrugniecia) if (u >= a && u < b) return 0.55 + 0.3 * h;
  const wl = mrugniecia[mrugniecia.length - 1][1] + 0.05 + 0.06 * h;
  if (u < wl) return ZGASZONY;
  return 1 + 0.6 * Math.exp(-(u - wl) / 0.14);
}
// Projekt: nie gaśnie; czeka lekko przygaszony (0,9) i zapala się krótkim rozbłyskiem.
function krzywaZaplonuProjektu(u) {
  if (u < 0) return 0.9;
  if (u < 0.05) return 0.9 + (0.4 * u) / 0.05;
  return 1 + 0.3 * Math.exp(-(u - 0.05) / 0.16);
}
// Kiedy (ile sekund po starcie zapłonu) szyld ma swoją kolej: projekty pierwsze, potem boczne od rogu w głąb.
function kolejZaplonu(n) {
  const r = n.userData.ruch;
  if (n.userData.projekt) return 0.15 * r.miejsceProjektu;
  return 0.45 + Math.min(2.3, r.odleglosc * 0.032) + 0.25 * r.h;
}
// cały zapłon: ostatnia kolej (0,45 + 2,3 + 0,25) i jej mrugnięcia z rozbłyskiem
const CZAS_ZAPLONU = 3.9;

// Przepalona litera: przebieg dla chwili t (1 = świeci, ZGASZONY = zgaszona). Co 7 s los, czy coś się dzieje;
// jeśli tak, seria mrugnięć o różnej długości, czasem zakończona chwilą zgaszenia, w której rurka ledwie drży.
function przebiegLitery(t) {
  const okres = 7;
  const nr = Math.floor(t / okres), u = t - nr * okres;
  if (hash(nr * 3.17 + 0.5) > 0.6) return 1;
  let s = 0.6 + hash(nr * 5.3 + 1.1) * 2.5;
  if (u < s) return 1;
  const ile = 2 + Math.floor(hash(nr * 7.7 + 2.3) * 4);
  for (let i = 0; i < ile; i++) {
    const zgaszona = 0.04 + 0.14 * hash(nr * 11.1 + i * 1.7);
    const zapalona = 0.03 + 0.1 * hash(nr * 13.9 + i * 2.9);
    if (u < s + zgaszona) return ZGASZONY;
    s += zgaszona;
    if (u < s + zapalona) return 0.85 + 0.15 * hash(nr + i);
    s += zapalona;
  }
  if (hash(nr * 17.3 + 4.1) < 0.35) {
    const dlugo = 0.5 + 0.7 * hash(nr * 19.1 + 5.2);
    if (u < s + dlugo) return ZGASZONY + 0.1 * Math.max(0, szum(t * 40, 7)); // zgaszona, ledwie drży (światło, bez dźwięku)
  }
  return 1;
}

// Wybór litery: boczny szyld z napisem z co najmniej dwóch znaków najbliżej rogu (w kadrze startowym; dziś 當押 pod
// AKITARA). Znaki dzielimy wzdłuż dłuższego boku: liczba liter z proporcji napisu, granice w najszerszych przerwach
// między kreskami. Shader tego jednego materiału gasi tylko przedział wybranej litery (uniform uLitera).
function wybierzLitere(szyldy) {
  const kandydaci = [];
  for (const n of szyldy) {
    if (n.userData.projekt || !n.userData.ruch) continue;
    const { w, h } = n.userData.wymiary || {};
    if (!(Math.max(w, h) < 6)) continue;
    const znaki = n.children.find((c) => c.isMesh && /znaki|napis/.test(c.name) && c.geometry.attributes.position.count > 200);
    if (znaki) kandydaci.push({ n, znaki, d: n.userData.ruch.odleglosc });
  }
  kandydaci.sort((a, b) => a.d - b.d);
  for (const { n, znaki } of kandydaci) {
    const { w, h } = n.userData.wymiary;
    const os = w >= h ? 0 : 1;
    znaki.updateMatrix();
    const p = znaki.geometry.attributes.position, v = new THREE.Vector3();
    const wsp = [], poprzek = [];
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(znaki.matrix);
      wsp.push(v.getComponent(os));
      poprzek.push(v.getComponent(1 - os));
    }
    const zakres = (a) => a.reduce(([lo, hi], x) => [Math.min(lo, x), Math.max(hi, x)], [Infinity, -Infinity]);
    const [min, max] = zakres(wsp), [pmin, pmax] = zakres(poprzek), N = 96;
    // ile liter: znaki są mniej więcej kwadratowe, więc długość napisu przez jego wysokość (w pionie: szerokość)
    const ileLiter = Math.round((max - min) / (pmax - pmin));
    if (ileLiter < 2) continue;
    const kosz = new Array(N).fill(0);
    for (const x of wsp) kosz[Math.min(N - 1, Math.floor(((x - min) / (max - min)) * N))]++;
    // przerwy (puste kosze) między kreskami; granice liter to ileLiter - 1 najszerszych przerw
    const przerwy = [];
    for (let i = 1; i < N; i++) {
      if (kosz[i] || !kosz[i - 1]) continue;
      let j = i;
      while (j < N && !kosz[j]) j++;
      if (j < N) przerwy.push([i, j]);
    }
    if (przerwy.length < ileLiter - 1) continue;
    const granice = przerwy.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])).slice(0, ileLiter - 1).sort((a, b) => a[0] - b[0]);
    const litery = [[0, granice[0][0]], ...granice.map((g, i) => [g[1], i + 1 < granice.length ? granice[i + 1][0] : N])];
    const [a, b] = litery[ileLiter > 2 ? 1 : ileLiter - 1]; // druga litera albo ostatnia z dwóch
    const od = min + ((max - min) * a) / N - 1e-3, doo = min + ((max - min) * b) / N + 1e-3;
    const uLitera = { value: 1 };
    const m = znaki.material;
    const mac = znaki.matrix.clone();
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uLitera = uLitera;
      sh.uniforms.uLiteraMac = { value: mac };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 uLiteraMac;\nvarying float vLiteraOs;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLiteraOs = (uLiteraMac * vec4(position, 1.0)).${'xy'[os]};`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uLitera;\nvarying float vLiteraOs;')
        .replace('#include <opaque_fragment>', `if (vLiteraOs > ${od.toFixed(4)} && vLiteraOs < ${doo.toFixed(4)}) outgoingLight *= uLitera;\n#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'neon-litera';
    m.needsUpdate = true;
    n.userData.wadliwa = n.userData.materialy.findIndex((x) => x.m === m);
    return { n, uLitera };
  }
  return null;
}

// Stan ruchu szyldu, liczony raz, gdy szyld pierwszy raz trafi do migotania (otoczenie doładowane w tle też).
function przygotujRuch(n, t) {
  const sw = n.getWorldPosition(new THREE.Vector3());
  const r = (n.userData.ruch = { odleglosc: sw.distanceTo(SRODEK_ZAPLONU), h: hash((n.userData.faza || 0) + 0.37), ziarno: (n.userData.faza || 0) % 50, miejsceProjektu: 0 });
  if (n.userData.projekt) r.miejsceProjektu = ruch.nr++ % 3;
  // szyld dołączony po zapłonie (otoczenie z drugiej fali) zapala się sam, gdy się pojawia
  if (ruch.zaplon && t > ruch.zaplon.start + ruch.zaplon.czas) r.wlasnyZaplon = t + 0.2 + 0.8 * r.h;
  const lampa = n.children.find((c) => c.isPointLight);
  if (lampa) r.lampa = { l: lampa, moc: lampa.intensity };
  n.userData.wadliwa = null; // losowe -1 albo indeks z model.js nic już nie znaczy; testy ustawiają -1 później
}

/** Stan ruchu do testów (narzedzia/test_neony_ruch.mjs): zapłon i przepalona litera. */
export function stanRuchu() {
  return {
    zaplon: ruch.zaplon && { ...ruch.zaplon },
    litera: ruch.litera && { szyld: ruch.litera.n.name, k: ruch.litera.uLitera.value },
    dzien: ruch.dzien,
  };
}

// Migotanie, zapłon, litera i poświata dla chwili t; wyroznione (pod kursorem, wybrany) świecą mocniej.
// Pętla klatek (main.js) podaje wszystkie szyldy; motyw (dzień/noc) i zapłon są wspólne, więc wywołanie na części
// szyldów (testy) liczy dzień tylko z nich.
export function migotanie(szyldy, t, wyroznione) {
  for (const n of szyldy) if (!n.userData.ruch) przygotujRuch(n, t);
  // papier: kolor kartki w jasnym motywie szkicu (szkic.js): dzień, bez ruchu
  const dzien = szyldy.some((n) => n.userData.papier);
  const spokoj = spokojnie.matches || zamrozone;
  if (!spokoj && !dzien && ruch.dzien !== false && szyldy.length) {
    // zmiana motywu na noc: zapłon po kolei od tej chwili; przy wczytaniu dopiero, gdy ekran ładowania znika
    // (main.js dodaje mu klasę koniec po pierwszej klatce, która kompiluje shadery; znika przez 0,8 s, styles.css):
    // do tego czasu start w nieskończoności, czyli boczne zgaszone, a projekty lekko przygaszone pod nakładką
    // Tak samo przy zmianie pory za ekranem przejścia (src/przejscie.js, #87): zapłon, gdy ekran znika, nie za nim.
    const ekran = typeof document !== 'undefined' && document.getElementById('ladowanie');
    const zaEkranem = ruch.dzien === null || (ekran && !ekran.classList.contains('koniec'));
    ruch.zaplon = zaEkranem ? { start: Infinity, czas: CZAS_ZAPLONU, ekran: null } : { start: t + 0.05, czas: CZAS_ZAPLONU };
    for (const n of szyldy) delete n.userData.ruch.wlasnyZaplon;
  }
  if (ruch.zaplon && ruch.zaplon.ekran === null) {
    const ekran = typeof document !== 'undefined' && document.getElementById('ladowanie');
    if (!ekran || ekran.classList.contains('koniec')) Object.assign(ruch.zaplon, { ekran: t, start: t + 0.6 });
  }
  ruch.dzien = dzien;
  if (!ruch.litera && szyldy.length !== ruch.szyldowLitery) {
    // szukamy znowu, gdy przybyło szyldów (w starym widoku ?szkic=0 pętla rusza przed wczytaniem modeli)
    ruch.szyldowLitery = szyldy.length;
    ruch.litera = wybierzLitere(szyldy);
  }
  const ruchome = !dzien && !spokoj;
  if (ruch.litera) ruch.litera.uLitera.value = ruchome && ruch.litera.n.userData.wadliwa !== -1 ? przebiegLitery(t) : 1;

  for (const n of szyldy) {
    const { materialy, papier, projekt } = n.userData;
    const r = n.userData.ruch;
    const wz = wyroznione.includes(n) ? 1.35 : 1;
    let k = 1, oddech = 1;
    if (ruchome && n.userData.wadliwa !== -1) {
      // migotanie: dwie warstwy szumu (wolniejsza i szybsza); projekty dziesięć razy słabiej
      const z = 0.6 * szum(t * 2.3, r.ziarno) + 0.4 * szum(t * 7.9, r.ziarno + 3.1);
      k = 1 + (projekt ? 0.014 : 0.06) * z;
      if (!projekt) {
        // rzadkie przysiadanie: co 5 s los, czasem na 50 do 150 ms do ok. 0,65
        const nr = Math.floor((t + r.ziarno) / 5), u = (t + r.ziarno) - nr * 5;
        const los = hash(nr * 1.3 + r.ziarno);
        if (los < 0.1) {
          const s = 1 + 3 * hash(nr * 2.1 + r.ziarno), d = 0.05 + 0.1 * hash(nr * 4.7 + r.ziarno);
          if (u > s && u < s + d) k *= 0.62 + 0.1 * los;
        }
      }
      // zapłon
      const start = r.wlasnyZaplon ?? (ruch.zaplon && ruch.zaplon.start + kolejZaplonu(n));
      if (start !== undefined && start !== null && t < start + 2) k *= projekt ? krzywaZaplonuProjektu(t - start) : krzywaZaplonu(t - start, r.h);
      // poświata oddycha powoli (±12%) i idzie za jasnością neonu
      oddech = (1 + 0.12 * szum(t * 0.55, r.ziarno + 9.4)) * k;
    }
    k *= wz;
    materialy.forEach(({ m, baza }) => {
      // na jasnej kartce przygaszona rurka blednie ku papierowi, zamiast ciemnieć: o zmierzchu i o świcie (kartka,
      // szkic.js) przy zapłonie i przysiadaniu; w dzień k = 1 (bez ruchu), więc tam to tylko zabezpieczenie
      const ku = papier || n.userData.kartka;
      if (ku && k < 1) m.color.copy(ku).lerp(baza, k);
      else m.color.copy(baza).multiplyScalar(k);
    });
    const kr = n.userData.kreskowanie;
    if (kr) kr.material.uniforms.uKrycie.value = kr.userData.krycie * oddech; // krycie bazowe z ustawMotywNeonu
    if (r.lampa) r.lampa.l.intensity = r.lampa.moc * oddech;
  }
}

// Tekstura wnętrza balkonu: rzeczy za szybą (półki, pudła, rośliny, pranie) w ciepłym świetle.
function teksturaBalkonu() {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 260;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 260);
  gr.addColorStop(0, '#fff0c8');
  gr.addColorStop(0.5, '#ffc070');
  gr.addColorStop(1, '#c87830');
  g.fillStyle = gr;
  g.fillRect(0, 0, 640, 260);
  const prost = (x, y, w, h, k) => { g.fillStyle = k; g.fillRect(x, y, w, h); };
  // regał z pudłami po lewej
  prost(20, 60, 150, 200, '#5a3a20');
  for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) prost(28 + i * 36, 70 + r * 46, 30, 36, ['#d04030', '#e0a030', '#3080c0', '#f0e0c0'][(r + i) % 4]);
  // pranie na sznurku
  g.strokeStyle = '#3a2a20'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(180, 40); g.quadraticCurveTo(400, 60, 620, 40); g.stroke();
  for (const [x, k] of [[210, '#f0f0f0'], [262, '#e04060'], [318, '#40a0e0'], [380, '#f0d040'], [440, '#ffffff'], [500, '#80c060']]) {
    prost(x, 46, 40, 58 + (x % 3) * 10, k);
  }
  // stół, krzesło, roślina, lampa
  prost(330, 170, 160, 14, '#4a2a18');
  prost(345, 184, 10, 76, '#4a2a18');
  prost(465, 184, 10, 76, '#4a2a18');
  prost(520, 150, 70, 110, '#3a4a2a');
  g.fillStyle = '#2a6a30';
  for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(555 + Math.sin(i) * 30, 140 - i * 8, 26, 10, i, 0, Math.PI * 2); g.fill(); }
  prost(240, 120, 60, 140, '#6a4a3a'); // szafka
  prost(250, 100, 40, 20, '#ffffff'); // lampka
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Podświetlony zabudowany balkon (zdjęcie 4): budynek po północnej stronie Changsha Street, na zachód od rogu,
// ok. 3. piętro. Celowo jasny i dobrze widoczny z kamery.
function zbudujBalkon(scena) {
  const g = new THREE.Group();
  g.name = 'swiecacy-balkon';
  const W = 6.6, H = 2.6, D = 1.4;
  const swiatloWnetrza = new THREE.Color(0.78, 0.68, 0.56); // pod progiem bloomu: rzeczy za szybą mają być czytelne
  // tylna ściana z rzeczami (tekstura) + boki i sufit w ciepłym świetle
  const tyl = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.1, H - 0.1), new THREE.MeshBasicMaterial({ map: teksturaBalkonu(), color: swiatloWnetrza }));
  tyl.position.z = -D / 2 + 0.05;
  g.add(tyl);
  const cieplo = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 0.45, 0.22) });
  for (const sx of [-1, 1]) {
    const bok = new THREE.Mesh(new THREE.PlaneGeometry(D, H), cieplo);
    bok.rotation.y = -sx * Math.PI / 2;
    bok.position.x = (sx * (W - 0.1)) / 2;
    g.add(bok);
  }
  const sufit = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 0.65, 0.4) }));
  sufit.rotation.x = Math.PI / 2;
  sufit.position.y = H / 2 - 0.05;
  g.add(sufit);
  // przedmioty bliżej szyby (bryły dają głębię)
  const ciemny = new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.9 });
  for (const [x, y, w, h, d] of [[-2.4, -0.75, 0.9, 1.0, 0.5], [1.6, -0.9, 1.2, 0.7, 0.4], [2.6, -0.55, 0.5, 1.4, 0.5]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ciemny);
    m.position.set(x, y, -0.05);
    g.add(m);
  }
  // świetlówki pod sufitem
  for (const x of [-1.7, 1.7]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.12), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.7, 3.2) }));
    s.position.set(x, H / 2 - 0.15, 0.2);
    g.add(s);
  }
  // szyba (lekki odblask) i aluminiowe ramy okien: przesuwne skrzydła w dwóch rzędach
  const szyba = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.12 }));
  szyba.position.z = D / 2;
  g.add(szyba);
  const geos = [];
  const zf = D / 2 + 0.03;
  for (let i = 0; i <= 8; i++) geos.push(pret(V(-W / 2 + (i * W) / 8, -H / 2, zf), V(-W / 2 + (i * W) / 8, H / 2, zf), i % 2 ? 0.025 : 0.04));
  for (const y of [-H / 2, -H / 2 + 0.95, -H / 2 + 1.0, H / 2]) geos.push(pret(V(-W / 2, y, zf), V(W / 2, y, zf), 0.04));
  // krata przeciwwłamaniowa w dolnym rzędzie
  for (let x = -W / 2; x <= W / 2; x += 0.18) geos.push(pret(V(x, -H / 2, zf + 0.08), V(x, -H / 2 + 0.95, zf + 0.08), 0.01));
  g.add(new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ color: 0xb8b8c0, roughness: 0.4, metalness: 0.8 })));
  // betonowa płyta pod i nad balkonem, klimatyzator na boku
  const beton = new THREE.MeshStandardMaterial({ color: 0x4a4246, roughness: 0.95 });
  for (const y of [-H / 2 - 0.15, H / 2 + 0.12]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.24, D + 0.2), beton);
    p.position.set(0, y, 0.05);
    g.add(p);
  }
  const klima = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 0.5), new THREE.MeshStandardMaterial({ color: 0xc8c4be, roughness: 0.6 }));
  klima.position.set(W / 2 + 0.6, -0.6, 0);
  g.add(klima);
  // światło padające na ulicę i fasadę
  const sw = new THREE.PointLight(0xffc27a, 40, 22, 2);
  sw.position.set(0, -0.2, D + 0.6);
  g.add(sw);
  const reflektor = new THREE.SpotLight(0xffc27a, 80, 30, 0.9, 0.6, 2);
  reflektor.position.set(0, 0.6, D / 2);
  reflektor.target.position.set(0, -10, 8);
  g.add(reflektor, reflektor.target);

  // fasada od Changsha Street po stronie północnej: z ≈ -9,4, balkon wystaje na południe (+z)
  g.position.set(-17.5, 10.2, -9.4 + D / 2);
  scena.add(g);
  return g;
}
