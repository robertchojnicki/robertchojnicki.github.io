// Poziom ulicy: mokry asfalt z odbiciami, oznakowanie, chodniki, parter ze sklepami (markiza wokół rogu, witryny,
// lodówki, stołki, rolety), klimatyzatory, kable, taksówki, minibus, skwery, latarnie.
// Układ: x = Changsha Street (wschód), z = Portland Street (południe), y = w górę, 0 = jezdnia.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { LATARNIA_ROGU } from './latarnia-rogu.js';
import { taksowka, rysunek, kogutySwiatlo } from './taksowki.js';
import { drzewo } from './drzewa.js';

// Granice wyliczone z danych 3D i OSM (metry, w przybliżeniu):
export const UKLAD = {
  portland: { jezdnia: [-4.5, 3.5], fasadaZach: -8.0 },
  changsha: { jezdnia: [-7.5, 1.5], fasadaPoln: -9.4, fasadaPold: 5.0 },
};

const mat = (color, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const swiecacy = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });
const OBROT = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 };

function box(grupa, [w, h, d], [x, y, z], material) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  grupa.add(m);
  return m;
}

function plotno(w, h, rysuj, { powtarzaj = false, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  rysuj(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (powtarzaj) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
// powtarzalny pseudolosowy generator (ta sama scena przy każdym wczytaniu)
function losowy(ziarno) {
  let s = ziarno;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

// ---------- tekstury (rysowane w canvas, bez plików) ----------
const TEKSTURY = {};
const RYSUNKI = {
  // wnętrze jadłodajni: kafelki, zdjęcia potraw w menu, lada z garnkami
  jadlodajnia: (r) => plotno(512, 384, (g, w, h) => {
    g.fillStyle = '#f6efe0'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d8d0c0'; g.lineWidth = 2;
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let i = 0; i < 12; i++) {
      const x = 20 + (i % 6) * 80, y = 30 + Math.floor(i / 6) * 70;
      g.fillStyle = '#ffffff'; g.fillRect(x, y, 70, 60);
      g.fillStyle = ['#d06030', '#e0a040', '#b03020', '#f0c060', '#80a040'][i % 5]; g.fillRect(x + 6, y + 6, 58, 34);
      g.fillStyle = '#c01818'; g.fillRect(x + 6, y + 46, 40, 8);
    }
    g.fillStyle = '#8a8a90'; g.fillRect(0, 250, w, 134);
    for (let i = 0; i < 5; i++) { g.fillStyle = '#c0c0c8'; g.fillRect(40 + i * 90, 210, 60, 50); }
  }),
  // sklep: regały z kolorowymi towarami
  sklep: (r) => plotno(512, 384, (g, w, h) => {
    g.fillStyle = '#eef4ff'; g.fillRect(0, 0, w, h);
    for (let p = 0; p < 5; p++) {
      const y = 40 + p * 68;
      g.fillStyle = '#9098a8'; g.fillRect(0, y + 50, w, 6);
      for (let x = 6; x < w - 20; x += 14 + r() * 16) {
        g.fillStyle = `hsl(${Math.floor(r() * 360)}, 70%, ${45 + r() * 25}%)`;
        const hh = 20 + r() * 28; g.fillRect(x, y + 50 - hh, 10 + r() * 10, hh);
      }
    }
  }),
  // roleta zamkniętego sklepu: blacha falista, naklejki, zacieki
  roleta: (r) => plotno(256, 256, (g, w, h) => {
    g.fillStyle = '#6a6a70'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) { g.fillStyle = y % 16 ? '#5a5a60' : '#7c7c84'; g.fillRect(0, y, w, 4); }
    for (let i = 0; i < 6; i++) { g.fillStyle = ['#e8e0c8', '#f0f0f0', '#e0c040'][i % 3]; g.fillRect(r() * 220, 40 + r() * 160, 18 + r() * 30, 14 + r() * 26); }
    g.fillStyle = 'rgba(40,30,20,0.25)'; for (let i = 0; i < 20; i++) g.fillRect(r() * w, 0, 2 + r() * 4, r() * h);
    g.fillStyle = '#3a3a40'; g.fillRect(0, h - 14, w, 14);
  }, { powtarzaj: true }),
  // przód lodówki z napojami
  lodowka: () => plotno(128, 256, (g, w, h) => {
    g.fillStyle = '#dff4ff'; g.fillRect(0, 0, w, h);
    for (let p = 0; p < 5; p++) for (let i = 0; i < 6; i++) {
      g.fillStyle = ['#d02020', '#20a040', '#f0c020', '#2060d0', '#f08020'][(p + i) % 5];
      g.fillRect(8 + i * 19, 20 + p * 46, 13, 34);
    }
    g.strokeStyle = '#a0a8b0'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  }),
  // przód klimatyzatora: kratka i wentylator, rdzawy zaciek
  klima: () => plotno(128, 96, (g, w, h) => {
    g.fillStyle = '#d4d0ca'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5a5a5e'; g.beginPath(); g.arc(78, 48, 36, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#c8c4be'; g.lineWidth = 2;
    for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(78, 48, 6 + i * 4, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = '#b8b4ae'; for (let y = 10; y < 86; y += 6) g.fillRect(8, y, 26, 3);
    g.fillStyle = 'rgba(90,60,30,0.35)'; g.fillRect(0, h - 10, w, 10);
  }),
  // asfalt: ziarno, łaty, pęknięcia
  asfalt: (r) => plotno(512, 512, (g, w, h) => {
    g.fillStyle = '#26232a'; g.fillRect(0, 0, w, h);
    const d = g.getImageData(0, 0, w, h);
    for (let i = 0; i < d.data.length; i += 4) { const v = (r() - 0.5) * 26; d.data[i] += v; d.data[i + 1] += v; d.data[i + 2] += v; }
    g.putImageData(d, 0, 0);
    for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(${r() > 0.5 ? 10 : 50},${r() > 0.5 ? 10 : 46},50,0.25)`; g.fillRect(r() * w, r() * h, 40 + r() * 120, 30 + r() * 90); }
    g.strokeStyle = 'rgba(8,8,10,0.6)'; g.lineWidth = 1.5;
    for (let i = 0; i < 10; i++) { g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); }
  }, { powtarzaj: true }),
  // maska kałuż: miękkie plamy (kanał R), bezszwowa
  kaluze: (r) => plotno(256, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      const x = r() * w, y = r() * h, rr = 10 + r() * 40;
      for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr);
        gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(x + ox - rr, y + oy - rr, rr * 2, rr * 2);
      }
    }
  }, { powtarzaj: true, srgb: false }),
  // pachołek: czerwono-białe pasy
  pacholek: () => plotno(64, 64, (g, w, h) => {
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#f4f4f4' : '#e03020'; g.fillRect(0, (i * h) / 4, w, h / 4); }
  }),
  // listwa markizy z falbanką
  falbanka: () => plotno(256, 64, (g, w, h) => {
    g.fillStyle = '#1a1c3a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e8e4ff';
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.arc(x + 16, h - 8, 16, 0, Math.PI); g.fill(); }
    g.fillStyle = '#1a1c3a';
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.arc(x + 16, h - 8, 11, 0, Math.PI); g.fill(); }
  }, { powtarzaj: true }),
};
function tekstura(nazwa) {
  if (!TEKSTURY[nazwa]) TEKSTURY[nazwa] = RYSUNKI[nazwa](losowy(nazwa.length * 977 + 13));
  return TEKSTURY[nazwa];
}
function teksturaPowtorzona(nazwa, rx, ry) {
  const t = tekstura(nazwa).clone();
  t.needsUpdate = true;
  t.repeat.set(rx, ry);
  return t;
}

function teksturaTablicy(napis, tlo, kolor) {
  return plotno(512, 112, (g, w, h) => {
    g.fillStyle = tlo; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = kolor; g.font = '900 60px "Arial Black", Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(napis, w / 2, h / 2 + 3);
  });
}

// ---------- parter ----------
// Sklep: wnęka z jasnym wnętrzem (albo roletą), filary, kaseton z napisem nad wejściem.
function sklep(grupa, { x, z, szer, twarz, rodzaj = 'jadlodajnia', napis = '', tlo = '#fff3d8', kolor = '#b01010', jasnosc = 0.85 }) {
  const s = new THREE.Group();
  const H = 3.3;
  jasnosc *= 0.55; // wnętrza tuż pod progiem bloomu, żeby było widać, co w środku
  if (rodzaj === 'roleta') {
    const t = teksturaPowtorzona('roleta', szer / 2.5, 1);
    box(s, [szer - 0.2, H - 0.1, 0.06], [0, H / 2, -0.15], new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.5 }));
    box(s, [szer - 0.1, 0.3, 0.3], [0, H + 0.05, -0.05], mat(0x3a3a40, 0.6, 0.5)); // skrzynka rolety
  } else {
    // wnętrze: tylna ściana z teksturą, boki, jasny sufit
    const tyl = new THREE.Mesh(new THREE.PlaneGeometry(szer - 0.25, H - 0.15), new THREE.MeshBasicMaterial({ map: tekstura(rodzaj), color: new THREE.Color(jasnosc, jasnosc, jasnosc) }));
    tyl.position.set(0, H / 2, -1.6);
    s.add(tyl);
    const bokMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(jasnosc * 0.7, jasnosc * 0.65, jasnosc * 0.55) });
    for (const sx of [-1, 1]) {
      const bok = new THREE.Mesh(new THREE.PlaneGeometry(1.6, H - 0.15), bokMat);
      bok.rotation.y = -sx * Math.PI / 2;
      bok.position.set((sx * (szer - 0.25)) / 2, H / 2, -0.8);
      s.add(bok);
    }
    const sufit = new THREE.Mesh(new THREE.PlaneGeometry(szer - 0.25, 1.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.9, 0.8) }));
    sufit.rotation.x = Math.PI / 2;
    sufit.position.set(0, H - 0.1, -0.8);
    s.add(sufit);
    box(s, [szer * 0.45, 1.0, 0.6], [-szer * 0.18, 0.5, -0.9], mat(0x8a8a92, 0.4, 0.6)); // lada
  }
  for (const sx of [-1, 1]) box(s, [0.3, H + 0.6, 0.35], [(sx * szer) / 2, (H + 0.6) / 2, 0], mat(0x3a3236, 0.9)); // filary
  if (napis) {
    const bok = mat(0x2a2a30);
    const tab = new THREE.Mesh(new THREE.BoxGeometry(szer - 0.1, 0.8, 0.25), [
      bok, bok, bok, bok,
      new THREE.MeshBasicMaterial({ map: teksturaTablicy(napis, tlo, kolor), color: new THREE.Color(1, 1, 1) }),
      bok,
    ]);
    tab.position.set(0, H + 0.45, 0.15);
    s.add(tab);
  }
  s.position.set(x, 0.15, z);
  s.rotation.y = OBROT[twarz];
  grupa.add(s);
  return s;
}

function lodowka(grupa, [x, z], twarz, w = 0.9) {
  const l = new THREE.Group();
  box(l, [w, 1.95, 0.7], [0, 0.98, 0], mat(0xe0e0e6, 0.4, 0.3));
  const front = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, 1.75), new THREE.MeshBasicMaterial({ map: tekstura('lodowka'), color: new THREE.Color(0.6, 0.6, 0.65) }));
  front.position.set(0, 1.0, 0.36);
  l.add(front);
  box(l, [w, 0.25, 0.72], [0, 2.0, 0], swiecacy(0.9, 0.15, 0.15)); // podświetlony daszek
  l.position.set(x, 0.15, z);
  l.rotation.y = OBROT[twarz];
  grupa.add(l);
}

// Stosy plastikowych stołków (zwężające się kwadratowe bryły), czerwone i niebieskie.
function stolki(grupa, stosy) {
  const geo = new THREE.CylinderGeometry(0.17, 0.22, 0.12, 4, 1, true);
  geo.rotateY(Math.PI / 4);
  [0xd8303a, 0x3050c0].forEach((kolor, k) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: kolor, roughness: 0.45, side: THREE.DoubleSide }), 200);
    const o = new THREE.Object3D();
    let n = 0;
    stosy.forEach(([x, z, wys], i) => {
      if (i % 2 !== k) return;
      for (let j = 0; j < wys; j++) {
        o.position.set(x, 0.21 + j * 0.07, z);
        o.rotation.y = (i * 0.3) % 0.4;
        o.updateMatrix();
        m.setMatrixAt(n++, o.matrix);
      }
    });
    m.count = n;
    grupa.add(m);
  });
}

// Markiza zawinięta wokół rogu: pochyły pas wzdłuż obu fasad, falbanka, żarówki pod krawędzią.
function markiza(grupa, rog, odcinki) {
  const tkanina = new THREE.MeshStandardMaterial({ color: 0x1c1e3c, roughness: 0.7, side: THREE.DoubleSide });
  const glebokosc = 1.9, spadek = 0.28, gora = 3.9;
  const zarowki = [];
  for (const { od, do: dokad, twarz } of odcinki) {
    const dl = Math.hypot(dokad[0] - od[0], dokad[1] - od[1]);
    const g = new THREE.Group();
    const dach = new THREE.Mesh(new THREE.PlaneGeometry(dl, glebokosc), tkanina);
    dach.rotation.x = -Math.PI / 2 + spadek;
    dach.position.set(0, gora - (Math.sin(spadek) * glebokosc) / 2, (Math.cos(spadek) * glebokosc) / 2);
    g.add(dach);
    const brzeg = Math.cos(spadek) * glebokosc;
    const yBrzeg = gora - Math.sin(spadek) * glebokosc;
    const listwa = new THREE.Mesh(new THREE.PlaneGeometry(dl, 0.38), new THREE.MeshStandardMaterial({ map: teksturaPowtorzona('falbanka', dl / 1.2, 1), roughness: 0.7, side: THREE.DoubleSide }));
    listwa.position.set(0, yBrzeg - 0.19, brzeg);
    g.add(listwa);
    g.position.set((od[0] + dokad[0]) / 2, 0, (od[1] + dokad[1]) / 2);
    g.rotation.y = OBROT[twarz];
    g.updateMatrixWorld(true);
    for (let s = -dl / 2 + 0.3; s < dl / 2; s += 0.5) zarowki.push(new THREE.Vector3(s, yBrzeg - 0.45, brzeg - 0.15).applyMatrix4(g.matrixWorld));
    grupa.add(g);
  }
  // narożnik: kwadrat dachu nad samym rogiem
  const naroznik = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 1.85), tkanina);
  naroznik.rotation.x = -Math.PI / 2;
  naroznik.position.set(rog[0] + 0.92, gora - Math.sin(spadek) * glebokosc + 0.02, rog[1] - 0.92);
  grupa.add(naroznik);
  const zar = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 6, 4), swiecacy(2, 1.7, 1.1), zarowki.length);
  const o = new THREE.Object3D();
  zarowki.forEach((p, i) => { o.position.copy(p); o.updateMatrix(); zar.setMatrixAt(i, o.matrix); });
  grupa.add(zar);
}

// ---------- pojazdy ----------
// Taksówki (Crown Comfort i Comfort Hybrid) są w src/taksowki.js.

function minibus(grupa, [x, z], obrot = 0) {
  const b = new THREE.Group();
  box(b, [6.8, 2.1, 2.1], [0, 1.35, 0], mat(0xe9dcb8, 0.5, 0.1));
  box(b, [6.82, 0.35, 2.12], [0, 2.3, 0], mat(0xb31b1b, 0.5, 0.1)); // czerwony dach
  box(b, [6.0, 0.7, 2.14], [-0.2, 1.75, 0], new THREE.MeshStandardMaterial({ color: 0x0c1016, roughness: 0.1, metalness: 0.6 }));
  box(b, [0.05, 0.4, 1.6], [3.42, 2.0, 0], swiecacy(1.6, 0.2, 0.2));
  for (const zz of [-0.75, 0.75]) box(b, [0.05, 0.2, 0.3], [3.41, 0.8, zz], swiecacy(1.3, 1.3, 1.1));
  for (const [xx, zz] of [[2.2, 1], [2.2, -1], [-2.2, 1], [-2.2, -1]]) {
    const k = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.25, 14), mat(0x111111));
    k.rotation.x = Math.PI / 2;
    k.position.set(xx, 0.38, zz);
    b.add(k);
  }
  b.position.set(x, 0, z);
  b.rotation.y = obrot;
  b.name = 'minibus'; // szkic.js chowa go po nazwie (w szkicu tylko taksówki)
  grupa.add(b);
}

// ---------- drobne rzeczy ----------
// Latarnia uliczna: cokół z drzwiczkami, słup zwężający się ku górze z obejmami, wygięte ramię z ozdobną podporą,
// oprawa z kloszem i tabliczką z numerem. Słup złożony z kilku krótkich odcinków, żeby szkic traktował go jak drobną
// rzecz na papierze (szkic.js, drobnaUliczna), a nie jak ścianę z oknami. swiatlo: punktowe światło (stary widok).
// blisko: [x, z] punktu, z którego oglądamy latarnię z bliska (punkt startowy kamery; latarnia najbliższa w kadrze
// startowym, zgłoszenie #40, src/latarnia-rogu.js): tabliczka z numerem, drzwiczki i naklejki jako bryły zwrócone
// ku temu punktowi, obrys słupa i kreskowanie cienia widziane z niego, więcej obejm.
function latarnia(grupa, [x, z], wysiegnik = [1, 0], wys = 9, { swiatlo = true, blisko = null } = {}) {
  const l = new THREE.Group();
  l.name = 'latarnia';
  const stal = mat(0x4a4a50, 0.6, 0.5);
  const czesc = (geo, m, nazwa, [px, py, pz]) => {
    const c = new THREE.Mesh(geo, m);
    c.name = nazwa;
    c.position.set(px, py, pz);
    l.add(c);
    return c;
  };
  czesc(new THREE.CylinderGeometry(0.22, 0.26, 0.9, 8), stal, 'podstawa', [0, 0.45, 0]);
  czesc(new THREE.CylinderGeometry(0.28, 0.3, 0.08, 8), stal, 'podstawa', [0, 0.04, 0]);
  // słup z odcinków po ok. 2,6 m, od 0,14 do 0,08 m promienia
  const n = Math.ceil((wys - 0.9) / 2.6);
  const r = (y) => 0.14 - (0.06 * (y - 0.9)) / (wys - 0.9);
  for (let i = 0; i < n; i++) {
    const y0 = 0.9 + ((wys - 0.9) * i) / n, y1 = 0.9 + ((wys - 0.9) * (i + 1)) / n;
    czesc(new THREE.CylinderGeometry(r(y1), r(y0), y1 - y0, 8), stal, 'slup', [0, (y0 + y1) / 2, 0]);
  }
  // ramię: łuk w górę i w bok, oprawa z kloszem
  const [dx, dz] = wysiegnik;
  const dl = 1.7;
  const luk = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, wys - 0.3, 0), new THREE.Vector3(dx * 0.2, wys + 0.45, dz * 0.2), new THREE.Vector3(dx * dl, wys + 0.25, dz * dl));
  czesc(new THREE.TubeGeometry(luk, 10, 0.045, 6), stal, 'ramie', [0, 0, 0]);
  const glowa = czesc(new THREE.BoxGeometry(0.75, 0.16, 0.34), stal, 'klosz', [dx * (dl + 0.25), wys + 0.2, dz * (dl + 0.25)]);
  glowa.rotation.y = Math.atan2(-dz, dx);
  const szklo = czesc(new THREE.BoxGeometry(0.6, 0.05, 0.26), swiecacy(4, 3.4, 2.4), 'klosz-szklo', [dx * (dl + 0.25), wys + 0.1, dz * (dl + 0.25)]);
  szklo.rotation.y = glowa.rotation.y;
  if (swiatlo) {
    const s = new THREE.PointLight(0xffd9a8, 90, 30, 2);
    s.position.set(dx * (dl + 0.25), wys - 0.4, dz * (dl + 0.25));
    l.add(s);
  }
  // --- rysunek detali (układ latarni: oś słupa w (0, 0)) ---
  const { odc, lamana, okrag } = rysunek(l);
  const prost = [-dz, 0, dx]; // w poprzek ramienia
  const P = (a, y, b = 0) => [dx * a + prost[0] * b, y, dz * a + prost[2] * b];
  // cokół: drzwiczki rewizyjne z zawiasami, śruby w stopie, obejmy na słupie
  // ku: kierunek do punktu oglądania z bliska, bok: w poprzek niego
  const ku = blisko && new THREE.Vector2(blisko[0] - x, blisko[1] - z).normalize();
  const bok = blisko && [-ku.y, 0, ku.x];
  // drzwiczki od strony chodnika; oglądane z bliska: lekko z boku od strony punktu oglądania
  const tw = blisko ? [ku.x * 0.94 + bok[0] * 0.34, 0, ku.y * 0.94 + bok[2] * 0.34] : [-dx, 0, -dz];
  const bw = blisko ? [-tw[2], 0, tw[0]] : prost; // w poprzek drzwiczek
  const rD = blisko ? 0.262 : 0.235; // przed bryłą drzwiczek, gdy jest
  const D = (b, y) => [tw[0] * rD + bw[0] * b, y, tw[2] * rD + bw[2] * b];
  lamana([D(-0.1, 0.2), D(0.1, 0.2), D(0.1, 0.68), D(-0.1, 0.68)], 0.011, 0.7, true);
  odc(D(0.06, 0.45), D(0.06, 0.5), 0.012, 0.8);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    okrag([0.24 * Math.cos(a), 0.085, 0.24 * Math.sin(a)], 0.025, [1, 0, 0], [0, 0, 1], 6, 0.008, 0.55);
  }
  const obejmy = [0.9, 2.4, 2.55, wys - 0.6];
  // blisko: obejmy także na łączeniach odcinków słupa
  if (blisko) for (let i = 1; i < n; i++) obejmy.push(0.9 + ((wys - 0.9) * i) / n);
  for (const y of obejmy) okrag([0, y, 0], r(y) + 0.015, [1, 0, 0], [0, 0, 1], 12, 0.011, 0.7);
  okrag([0, 0.9, 0], 0.24, [1, 0, 0], [0, 0, 1], 12, 0.012, 0.75);
  // tabliczka z numerem latarni (od strony jezdni) i naklejka od chodnika
  if (blisko) latarniaZBliska(l, { P, D, odc, lamana, okrag, r, wys, rot: Math.atan2(-dz, dx), prost, tw, bw, ku: [ku.x, 0, ku.y], bok });
  else {
    lamana([P(0.135, 2.7, -0.08), P(0.135, 2.7, 0.08), P(0.135, 3.1, 0.08), P(0.135, 3.1, -0.08)], 0.011, 0.75, true);
    for (const y of [2.8, 2.9, 3.0]) odc(P(0.136, y, -0.05), P(0.136, y, 0.05), 0.008, 0.5);
    lamana([P(-0.13, 1.6, -0.06), P(-0.13, 1.6, 0.06), P(-0.12, 1.85, 0.06), P(-0.12, 1.85, -0.06)], 0.009, 0.5, true);
  }
  l.userData.detale = { obejmy: obejmy.length }; // liczba obejm w rysunku, dla narzedzia/test_latarnia.mjs
  // ozdobna podpora pod ramieniem: łuk z zawijasem
  const pod = (t) => P(0.12 + 0.95 * t, wys - 0.95 + 0.9 * Math.sin(t * Math.PI * 0.5) - 0.05 * Math.sin(t * 9));
  for (let i = 0; i < 10; i++) odc(pod(i / 10), pod((i + 1) / 10), 0.012, 0.7);
  okrag(P(0.32, wys - 0.82), 0.1, [dx, 0, dz], [0, 1, 0], 10, 0.01, 0.6, 0, Math.PI * 1.6);
  for (const t of [0.35, 0.6, 0.82]) odc(pod(t), [luk.getPoint(t * 0.9).x, luk.getPoint(t * 0.9).y, luk.getPoint(t * 0.9).z], 0.009, 0.5);
  // ramię: dwie kreski wzdłuż łuku
  for (const b of [-0.045, 0.045]) for (let i = 0; i < 10; i++) {
    const a = luk.getPoint(i / 10), c = luk.getPoint((i + 1) / 10);
    odc([a.x, a.y + b, a.z], [c.x, c.y + b, c.z], 0.011, 0.7);
  }
  // oprawa: obrys z daszkiem, klosz pod spodem z żebrami, zawias
  const g0 = dl - 0.12, g1 = dl + 0.62, yG = wys + 0.28, yD = wys + 0.12;
  lamana([P(g0, yD, -0.17), P(g1, yD, -0.17), P(g1, yD, 0.17), P(g0, yD, 0.17)], 0.013, 0.8, true);
  lamana([P(g0, yG, -0.15), P(g1 - 0.05, yG + 0.03, -0.15), P(g1 - 0.05, yG + 0.03, 0.15), P(g0, yG, 0.15)], 0.013, 0.8, true);
  for (const b of [-0.17, 0.17]) { odc(P(g0, yD, b), P(g0, yG, b * 0.9), 0.012, 0.75); odc(P(g1, yD, b), P(g1 - 0.05, yG + 0.03, b * 0.9), 0.012, 0.75); }
  lamana([P(g0 + 0.07, yD - 0.06, -0.12), P(g1 - 0.07, yD - 0.06, -0.12), P(g1 - 0.07, yD - 0.06, 0.12), P(g0 + 0.07, yD - 0.06, 0.12)], 0.011, 0.7, true);
  for (let a = g0 + 0.15; a < g1 - 0.08; a += 0.1) odc(P(a, yD - 0.06, -0.12), P(a, yD - 0.06, 0.12), 0.008, 0.45);
  okrag(P(g0 + 0.05, yG + 0.02), 0.035, [dx, 0, dz], [0, 1, 0], 6, 0.009, 0.6);
  // stożek światła narysowany rzadkimi, bladymi kreskami (jak rysownik zaznacza snop); oglądana z bliska bez niego:
  // oprawa zwrócona ku punktowi oglądania, więc snop spadałby przez słup i drzwiczki
  if (!blisko) for (const b of [-0.35, 0, 0.35]) odc(P(dl + 0.25, yD - 0.1, b * 0.3), P(dl + 0.25 + b, 0.2, b * 1.6), 0.008, 0.22);
  l.position.set(x, 0, z);
  grupa.add(l);
}

// Detale latarni oglądanej z bliska: bryły tabliczki z numerem, drzwiczek i trzech naklejek oraz ich rysunek,
// obrys słupa i cokołu widziany z punktu oglądania (kamera tylko się obraca, nie przesuwa), kreskowanie cienia
// po jednej stronie słupa, spawy przy cokole.
const ZNAKI_7 = { E: 'adefg', 2: 'abdeg', 4: 'bcfg', 1: 'bc', 7: 'abc' }; // segmenty jak w wyświetlaczu
function latarniaZBliska(l, { P, D, odc, lamana, okrag, r, wys, rot, prost, tw, bw, ku, bok }) {
  const blacha = mat(0xe9e6dc, 0.6, 0.3);
  const plyta = (nazwa, [w, h, d], srodek, m, obrot) => {
    const c = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    c.name = nazwa;
    c.position.set(...srodek);
    c.rotation.y = obrot;
    l.add(c);
    return c;
  };
  // punkt na słupie: kąt a od kierunku ku punktowi oglądania (dodatni ku stronie „bok”), promień rr
  const naSlupie = (a, rr, y) => [(Math.cos(a) * ku[0] + Math.sin(a) * bok[0]) * rr, y, (Math.cos(a) * ku[2] + Math.sin(a) * bok[2]) * rr];
  // obrys po bokach widzianych z punktu oglądania: gruba kreska i druga, cieńsza, trochę do środka (jak rysownik
  // poprawiający linię), na słupie odcinkami po 0,5 m, na cokole od stopy do obejmy
  for (const s of [-1, 1]) {
    for (const [k, g, j] of [[(Math.PI / 2) * s, 0.024, 0.95], [(Math.PI / 2 - 0.35) * s, 0.012, 0.6]]) {
      odc(naSlupie(k, 0.265, 0.06), naSlupie(k, 0.235, 0.92), g, j);
      for (let y = 0.9; y < wys - 0.35; y += 0.5) {
        const y1 = Math.min(y + 0.52, wys - 0.3);
        odc(naSlupie(k, r(y) + 0.004, y), naSlupie(k, r(y1) + 0.004, y1), g, j);
      }
    }
  }
  okrag([0, 0.08, 0], 0.27, [1, 0, 0], [0, 0, 1], 14, 0.014, 0.8); // stopa cokołu
  // kreskowanie cienia na stronie „bok” (ukośne kreski co ok. 0,16 m) i gęściej przy cokole
  for (let y = 1.0; y < wys - 0.9; y += 0.16) odc(naSlupie(0.55, r(y) + 0.006, y), naSlupie(1.4, r(y + 0.12) + 0.006, y + 0.12), 0.012, 0.65);
  for (let y = 0.14; y < 0.86; y += 0.07) odc(naSlupie(0.75, 0.25, y), naSlupie(1.35, 0.235, y + 0.06), 0.011, 0.55);
  // tabliczka z numerem od strony jezdni (oś x bryły wzdłuż ramienia)
  const yT = 2.9, rT = r(yT) + 0.008;
  plyta('tabliczka', [0.012, 0.36, 0.17], P(rT, yT), blacha, rot);
  const T = (b, y) => P(rT + 0.008, y, -b); // b w prawo patrząc na tabliczkę od jezdni
  lamana([T(-0.085, yT - 0.18), T(0.085, yT - 0.18), T(0.085, yT + 0.18), T(-0.085, yT + 0.18)], 0.011, 0.8, true);
  odc(T(-0.07, yT + 0.1), T(0.07, yT + 0.1), 0.008, 0.55); // pasek nad numerem
  for (const b of [-0.07, 0.07]) for (const y of [yT - 0.155, yT + 0.155]) okrag(T(b, y), 0.006, [prost[0], 0, prost[2]], [0, 1, 0], 5, 0.006, 0.6); // nity
  // numer „E2417” cyframi z siedmiu odcinków, dwa wiersze: E24 / 17
  const znak = (ch, b0, y0, w = 0.032, h = 0.06) => {
    const p = { a: [[0, h], [w, h]], b: [[w, h], [w, h / 2]], c: [[w, h / 2], [w, 0]], d: [[0, 0], [w, 0]], e: [[0, h / 2], [0, 0]], f: [[0, h], [0, h / 2]], g: [[0, h / 2], [w, h / 2]] };
    for (const s of ZNAKI_7[ch]) odc(T(b0 + p[s][0][0], y0 + p[s][0][1]), T(b0 + p[s][1][0], y0 + p[s][1][1]), 0.008, 0.85);
  };
  ['E', '2', '4'].forEach((ch, i) => znak(ch, -0.06 + i * 0.043, yT));
  ['1', '7'].forEach((ch, i) => znak(ch, -0.04 + i * 0.043, yT - 0.1));
  // drzwiczki rewizyjne w cokole: bryła, zawiasy, zamek, napis nad zamkiem
  plyta('drzwiczki', [0.02, 0.5, 0.21], [tw[0] * 0.245, 0.44, tw[2] * 0.245], blacha, Math.atan2(-tw[2], tw[0]));
  for (const y of [0.27, 0.61]) odc(D(-0.1, y), D(-0.1, y + 0.05), 0.014, 0.8);
  okrag(D(0.06, 0.47), 0.016, bw, [0, 1, 0], 6, 0.009, 0.75);
  odc(D(-0.08, 0.66), D(0.08, 0.66), 0.007, 0.45);
  // trzy naklejki na stronie widocznej z punktu oglądania: ogłoszenie, mała wyżej, zdarta niżej; w szkicu zostaje
  // ślad ich koloru jak u taksówek (userData.sladKoloru, src/szkic.js), więc odróżniają się od papieru słupa;
  // bez szkicu zwykły materiał z oświetleniem (nocą nie świecą)
  const kolory = [0xf2c81a, 0x3a8fd0, 0xd8402e];
  const NAKL = [[0.11, 0.3, -0.45, 1.62], [0.08, 0.14, 0.5, 2.1], [0.09, 0.12, 0.15, 1.18]]; // szerokość, wysokość, kąt, y
  NAKL.forEach(([w, h, kat, y], i) => {
    const rr = r(y) + 0.004;
    const [kx, , kz] = naSlupie(kat, 1, 0);
    plyta('naklejka', [0.004, h, w], [kx * rr, y, kz * rr], mat(kolory[i], 0.7), Math.atan2(-kz, kx)).userData.sladKoloru = true;
    const bx = [-kz, 0, kx]; // w poprzek naklejki
    const N = (b, yy) => [kx * (rr + 0.004) + bx[0] * b, yy, kz * (rr + 0.004) + bx[2] * b];
    const obrys = i === 2 // zdarta: brak rogu
      ? [N(-w / 2, y - h / 2), N(w / 2, y - h / 2), N(w / 2, y + h / 4), N(w / 6, y + h / 2), N(-w / 2, y + h / 2)]
      : [N(-w / 2, y - h / 2), N(w / 2, y - h / 2), N(w / 2, y + h / 2), N(-w / 2, y + h / 2)];
    lamana(obrys, 0.01, 0.7, true);
    // ogłoszenie: nagłówek w ramce, pod nim wiersze „słów” różnej długości, numer telefonu na dole i zagięty róg
    if (i === 0) {
      lamana([N(-w / 2 + 0.01, y + h / 2 - 0.01), N(w / 2 - 0.01, y + h / 2 - 0.01), N(w / 2 - 0.01, y + h / 2 - 0.06), N(-w / 2 + 0.01, y + h / 2 - 0.06)], 0.009, 0.7, true);
      odc(N(-w / 2 + 0.022, y + h / 2 - 0.035), N(w / 2 - 0.022, y + h / 2 - 0.035), 0.016, 0.8);
      odc(N(w / 2 - 0.035, y - h / 2), N(w / 2, y - h / 2 + 0.035), 0.009, 0.7); // zagięty róg
    }
    const od = i === 0 ? 0.08 : 0.02, wiersze = Math.round((h - od) / 0.026);
    for (let k = 1; k < wiersze; k++) {
      const yy = y + h / 2 - od - ((k - 0.5) * (h - od - 0.02)) / wiersze;
      let b = -w / 2 + 0.012;
      for (let s = 0; s < 3 && b < w / 2 - 0.03; s++) { // dwa, trzy „słowa” w wierszu
        const dl = 0.012 + 0.022 * (((k * 5 + s * 3 + i * 7) % 4) / 3);
        odc(N(b, yy), N(Math.min(b + dl, w / 2 - 0.012), yy), 0.008, 0.6);
        b += dl + 0.01;
      }
    }
    if (i === 0) for (let s = 0; s < 3; s++) odc(N(-w / 2 + 0.015 + s * 0.03, y - h / 2 + 0.02), N(-w / 2 + 0.035 + s * 0.03, y - h / 2 + 0.02), 0.012, 0.8); // telefon
  });
  // spawy przy cokole
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    odc([0.15 * Math.cos(a), 0.92, 0.15 * Math.sin(a)], [0.15 * Math.cos(a + 0.3), 0.95, 0.15 * Math.sin(a + 0.3)], 0.008, 0.5);
  }
}

function hydrant(grupa, [x, z]) {
  const zolty = mat(0xf2c418, 0.45, 0.1);
  const h = new THREE.Group();
  const korpus = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.62, 12), zolty);
  korpus.position.y = 0.46;
  const czapa = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), zolty);
  czapa.position.y = 0.77;
  const podst = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12), zolty);
  podst.position.y = 0.19;
  h.add(korpus, czapa, podst);
  for (const r of [0, Math.PI]) {
    const kr = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 8), zolty);
    kr.rotation.z = Math.PI / 2;
    kr.position.set(Math.cos(r) * 0.2, 0.55, Math.sin(r) * 0.2);
    h.add(kr);
  }
  h.position.set(x, 0, z);
  grupa.add(h);
}

function pacholek(grupa, [x, z]) {
  const p = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.75, 12, 1, true), new THREE.MeshStandardMaterial({ map: tekstura('pacholek'), roughness: 0.5 }));
  p.position.set(x, 0.55, z);
  const pod = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 0.45), mat(0x222222));
  pod.position.set(x, 0.18, z);
  grupa.add(p, pod);
}

// Skwer („sitting-out area”) – niskie murki, ławki, drzewa. Drzewa trafiają do listy sadzonki (posadzDrzewa niżej).
function skwer(grupa, [x0, z0, x1, z1], sadzonki) {
  box(grupa, [x1 - x0, 0.12, z1 - z0], [(x0 + x1) / 2, 0.21, (z0 + z1) / 2], mat(0x2b2a2e, 0.95));
  const murek = mat(0x4a4246, 0.9);
  box(grupa, [x1 - x0, 0.7, 0.3], [(x0 + x1) / 2, 0.5, z0], murek);
  box(grupa, [x1 - x0, 0.7, 0.3], [(x0 + x1) / 2, 0.5, z1], murek);
  box(grupa, [0.3, 0.7, z1 - z0], [x0, 0.5, (z0 + z1) / 2], murek);
  for (let x = x0 + 3; x < x1 - 1; x += 5.5) {
    // drzewa z src/drzewa.js: każde z własnym ziarnem (inny kształt), krata i murek na przemian
    const n = Math.round(x * 10 + z0);
    sadzonki.push(() => drzewo(grupa, [x, z0 + (z1 - z0) * 0.3], { s: 0.9 + Math.sin(x) * 0.12, ziarno: n, oslona: n % 2 ? 'murek' : 'krata' }));
    sadzonki.push(() => drzewo(grupa, [x + 2.5, z0 + (z1 - z0) * 0.72], { s: 0.82 + Math.cos(x) * 0.12, ziarno: n + 101, oslona: n % 2 ? 'krata' : 'murek' }));
    box(grupa, [1.8, 0.45, 0.5], [x + 1.2, 0.37, (z0 + z1) / 2], mat(0x5a3a26));
  }
}

// Kable: zwisające przewody w poprzek ulic i wiązki wzdłuż fasad nad parterem.
function kable(grupa, bezRogu = false) {
  const r = losowy(4242);
  const pkt = [];
  const zwis = (a, b, sag, n = 10) => {
    const p = (t) => new THREE.Vector3().lerpVectors(a, b, t).add(new THREE.Vector3(0, -sag * 4 * t * (1 - t), 0));
    for (let i = 0; i < n; i++) pkt.push(p(i / n), p((i + 1) / n));
  };
  for (let i = 0; i < 22; i++) { // w poprzek Portland Street
    const z = -45 + i * 4.4 + r() * 2, y = 5 + r() * 6;
    zwis(new THREE.Vector3(-7.9, y, z), new THREE.Vector3(5.5, y - 1 - r(), z + (r() - 0.5) * 6), 0.6 + r() * 0.8);
  }
  for (let i = 0; i < 14; i++) { // w poprzek Changsha Street
    const x = -40 + i * 2.4 + r() * 1.5, y = 5 + r() * 5;
    zwis(new THREE.Vector3(x, y, -9.3), new THREE.Vector3(x + (r() - 0.5) * 4, y - 0.5 * r(), 4.9), 0.5 + r() * 0.6);
  }
  for (let k = 0; k < (bezRogu ? 0 : 6); k++) { // wiązki wzdłuż fasad rogu (w modelu z Blendera, gdy bezRogu)
    const y = 4.3 + k * 0.12;
    for (let s = 0; s < 6; s++) zwis(new THREE.Vector3(-7.85, y, 5.5 + s * 4), new THREE.Vector3(-7.85, y, 9.5 + s * 4), 0.15 + 0.05 * k, 6);
    for (let s = 0; s < 5; s++) zwis(new THREE.Vector3(-8.5 - s * 4, y, 4.85), new THREE.Vector3(-12.5 - s * 4, y, 4.85), 0.15 + 0.05 * k, 6);
  }
  grupa.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pkt), new THREE.LineBasicMaterial({ color: 0x07070a })));
}

// Wycinek siatki: tylko trójkąty, których pudełko dotyka `pudlo` (w układzie świata). Ta sama macierz i materiał,
// kolejność trójkątów zachowana, więc promień w pudle trafia dokładnie w to samo miejsce co w całej siatce.
function wycinekSiatki(siatka, pudlo) {
  siatka.updateMatrixWorld(true);
  const poz = siatka.geometry.attributes.position;
  const ind = siatka.geometry.index;
  const v = new THREE.Vector3();
  const b = new THREE.Box3();
  const wynik = [];
  const n = ind ? ind.count : poz.count;
  for (let i = 0; i < n; i += 3) {
    b.makeEmpty();
    for (let k = 0; k < 3; k++) b.expandByPoint(v.fromBufferAttribute(poz, ind ? ind.getX(i + k) : i + k).applyMatrix4(siatka.matrixWorld));
    if (!b.intersectsBox(pudlo)) continue;
    for (let k = 0; k < 3; k++) {
      const j = ind ? ind.getX(i + k) : i + k;
      wynik.push(poz.getX(j), poz.getY(j), poz.getZ(j));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(wynik, 3));
  const m = new THREE.Mesh(geo, siatka.material);
  m.matrixAutoUpdate = false;
  m.matrix.copy(siatka.matrixWorld);
  m.matrixWorld.copy(siatka.matrixWorld);
  return m;
}

// Klimatyzatory: w rzędach pod oknami (co przęsło 1,9 m, co piętro 2,95 m), przyklejane do prawdziwych ścian
// promieniem z ulicy (po wczytaniu budynków). Każdy ze wspornikiem pod spodem.
export function klimatyzatory(grupa, budynki, pomin) {
  const MAX = 1400;
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.78, 0.52, 0.42), new THREE.MeshStandardMaterial({ map: tekstura('klima'), roughness: 0.65, metalness: 0.1 }), MAX);
  const wspornik = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.04, 0.5), mat(0x3a3a3e, 0.6, 0.6), MAX);
  const ray = new THREE.Raycaster();
  ray.far = 45;
  const o = new THREE.Object3D();
  const r = losowy(777);
  const kolor = new THREE.Color();
  const dol = new THREE.Vector3(0, -1, 0);
  let n = 0;
  const linie = [
    { p: (t) => [-1.5, t], d: [-1, 0], od: -50, do: 50 }, // zachodnia strona Portland
    { p: (t) => [t, -2], d: [0, -1], od: -48, do: -9 }, // północna strona Changsha
    { p: (t) => [t, -2], d: [0, 1], od: -48, do: -9 }, // południowa strona Changsha
    { p: (t) => [8, t], d: [1, 0], od: -45, do: 40 }, // budynki za skwerami (od Nathan Road)
  ];
  for (const l of linie) {
    // Wszystkie promienie tej linii leżą w jednym prostopadłościanie (wzdłuż linii, ray.far w głąb, przez piętra 2..15).
    // Promień sprawdzamy tylko z trójkątami, które go dotykają: wynik taki sam jak z całym miastem, a ładowanie
    // krótsze (promień przez całe miasto to wszystkie trójkąty; na słabym procesorze to były sekundy).
    const [x0, z0] = l.p(l.od), [x1, z1] = l.p(l.do);
    const pudlo = new THREE.Box3(new THREE.Vector3(Math.min(x0, x1), 2 * 2.95 + 0.95, Math.min(z0, z1)), new THREE.Vector3(Math.max(x0, x1), 15 * 2.95 + 0.95, Math.max(z0, z1)));
    pudlo.union(pudlo.clone().translate(new THREE.Vector3(l.d[0] * ray.far, 0, l.d[1] * ray.far))).expandByScalar(0.01);
    const sciany = wycinekSiatki(budynki, pudlo);
    for (let t = l.od; t < l.do; t += 1.9) {
      const pion = r() < 0.75; // ten pion okien ma klimatyzatory
      for (let pietro = 2; pietro < 16 && n < MAX; pietro++) {
        if (!pion || r() < 0.35) continue;
        const [x, z] = l.p(t);
        ray.set(new THREE.Vector3(x, pietro * 2.95 + 0.95, z), new THREE.Vector3(l.d[0], 0, l.d[1]));
        const hit = ray.intersectObject(sciany, false)[0];
        if (!hit || hit.distance < 1) continue;
        if (pomin) {
          // promień przeszedł przez strefę modelu z Blendera (tam klimatyzatory są w modelu)
          let wStrefie = false;
          for (let s = 0; s <= hit.distance; s += 0.5) {
            if (pomin(x + l.d[0] * s, z + l.d[1] * s)) { wStrefie = true; break; }
          }
          if (wStrefie) continue;
        }
        const nrm = hit.face.normal.clone();
        if (Math.abs(nrm.y) > 0.3) continue;
        o.position.copy(hit.point).addScaledVector(nrm, 0.24);
        o.lookAt(o.position.clone().add(nrm));
        o.updateMatrix();
        inst.setMatrixAt(n, o.matrix);
        inst.setColorAt(n, kolor.setScalar(0.75 + r() * 0.3));
        o.position.addScaledVector(dol, 0.29);
        o.updateMatrix();
        wspornik.setMatrixAt(n, o.matrix);
        n++;
      }
    }
  }
  inst.count = wspornik.count = n;
  grupa.add(inst, wspornik);
  return n;
}

// ---------- mokry asfalt ----------
// Warstwa odbić: Reflector (scena w lustrze, w połowie rozdzielczości) dodawany do asfaltu,
// mocniej w kałużach, z lekkim falowaniem od deszczu.
function odbicia(grupa) {
  const shader = {
    name: 'MokryAsfalt',
    uniforms: {
      color: { value: null },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      tKaluze: { value: tekstura('kaluze') },
      uCzas: { value: 0 },
    },
    vertexShader: `
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      varying vec2 vPoz;
      void main() {
        vUv = textureMatrix * vec4(position, 1.0);
        vPoz = (modelMatrix * vec4(position, 1.0)).xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform sampler2D tKaluze;
      uniform float uCzas;
      varying vec4 vUv;
      varying vec2 vPoz;
      void main() {
        float kaluza = smoothstep(0.25, 0.65, texture2D(tKaluze, vPoz * 0.045).r);
        vec2 fala = vec2(texture2D(tKaluze, vPoz * 0.35 + vec2(uCzas * 0.03, 0.0)).r,
                         texture2D(tKaluze, vPoz * 0.35 + vec2(0.0, uCzas * 0.025)).r) - 0.5;
        vec4 uv = vUv;
        uv.xy += fala * mix(0.018, 0.004, kaluza) * uv.w;
        vec3 odb = texture2DProj(tDiffuse, uv).rgb;
        gl_FragColor = vec4(odb * mix(0.16, 0.8, kaluza), 1.0);
      }`,
  };
  const skala = 0.5; // połowa rozdzielczości ekranu (w pikselach CSS) - odbicia i tak są rozmyte falą
  const lustro = new Reflector(new THREE.PlaneGeometry(220, 220), {
    shader,
    textureWidth: Math.round(window.innerWidth * skala),
    textureHeight: Math.round(window.innerHeight * skala),
    clipBias: 0.003,
  });
  lustro.rotation.x = -Math.PI / 2;
  lustro.position.y = 0.012;
  Object.assign(lustro.material, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  lustro.renderOrder = 1;
  lustro.name = 'odbicia';
  // W lustrze pomijamy rzeczy oznaczone userData.bezOdbicia (dalekie miasto, deszcz): mało widać, a kosztują.
  const rysuj = lustro.onBeforeRender;
  lustro.onBeforeRender = function (renderer, scena, kamera) {
    const ukryte = [];
    scena.traverseVisible((o) => { if (o.userData.bezOdbicia) ukryte.push(o); });
    ukryte.forEach((o) => (o.visible = false));
    rysuj.call(this, renderer, scena, kamera);
    ukryte.forEach((o) => (o.visible = true));
  };
  grupa.add(lustro);
  return lustro;
}

// ---------- oznakowanie ----------
function liniaPodwojna(grupa, a, b, material) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const dl = Math.hypot(dx, dz);
  const nx = (-dz / dl) * 0.11, nz = (dx / dl) * 0.11;
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(dl, 0.1), material);
    m.rotation.set(-Math.PI / 2, 0, Math.atan2(-dz, dx));
    m.position.set((a[0] + b[0]) / 2 + nx * s, 0.008, (a[1] + b[1]) / 2 + nz * s);
    grupa.add(m);
  }
}
function lukPodwojny(grupa, [cx, cz], r, katOd, katDl, material) {
  for (const rr of [r - 0.11, r + 0.11]) {
    const m = new THREE.Mesh(new THREE.RingGeometry(rr - 0.05, rr + 0.05, 20, 1, katOd, katDl), material);
    m.rotation.x = -Math.PI / 2;
    m.position.set(cx, 0.008, cz);
    grupa.add(m);
  }
}
function napisJezdnia(grupa, tekst, [x, z], obrot, szer = 3.4) {
  const tex = plotno(512, 160, (g, w, h) => {
    g.fillStyle = '#ffffff';
    g.font = '700 66px Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(tekst, w / 2, h / 2);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(szer, szer * 0.31), new THREE.MeshStandardMaterial({ map: tex, color: 0xb8b8b8, roughness: 0.5, transparent: true, depthWrite: false }));
  m.geometry.rotateX(-Math.PI / 2);
  m.rotation.y = obrot;
  m.position.set(x, 0.009, z);
  grupa.add(m);
}
function strzalka(grupa, [x, z], obrot, material) {
  const ks = new THREE.Shape();
  ks.moveTo(0, -0.9); ks.lineTo(0.35, -0.3); ks.lineTo(0.1, -0.3); ks.lineTo(0.1, 0.9); ks.lineTo(-0.1, 0.9); ks.lineTo(-0.1, -0.3); ks.lineTo(-0.35, -0.3); ks.closePath();
  const geo = new THREE.ShapeGeometry(ks);
  geo.rotateX(-Math.PI / 2);
  geo.scale(1.4, 1, 1.6);
  const m = new THREE.Mesh(geo, material);
  m.name = 'strzalka'; // test_jazda.mjs: kierunek ruchu
  m.rotation.y = obrot;
  m.position.set(x, 0.009, z);
  grupa.add(m);
}

export function zbudujUlice(scena, { pomin } = {}) {
  // pomin(x, z): strefa modelu z Blendera - tam parter, latarnia i wiązki kabli są w modelu
  const bezRogu = !!pomin;
  const g = new THREE.Group();
  g.name = 'ulica';
  const { portland: P, changsha: C } = UKLAD;

  // jezdnia: asfalt z fakturą + warstwa odbić
  const ziemia = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ map: teksturaPowtorzona('asfalt', 90, 90), color: 0x9a96a4, roughness: 0.42, metalness: 0.1 }));
  ziemia.rotation.x = -Math.PI / 2;
  ziemia.position.y = -0.01;
  g.add(ziemia);
  const lustro = odbicia(g);

  // chodniki w czterech narożnikach z krawężnikiem
  const chodnik = new THREE.MeshStandardMaterial({ map: teksturaPowtorzona('asfalt', 14, 14), color: 0x8a8090, roughness: 0.55 });
  const kraweznik = mat(0x6a6670, 0.7);
  const naroza = [
    [-60, P.jezdnia[0], -80, C.jezdnia[0]],
    [-60, P.jezdnia[0], C.jezdnia[1], 90],
    [P.jezdnia[1], 40, -80, C.jezdnia[0]],
    [P.jezdnia[1], 40, C.jezdnia[1], 90],
  ];
  for (const [x0, x1, z0, z1] of naroza) {
    box(g, [x1 - x0, 0.15, z1 - z0], [(x0 + x1) / 2, 0.075, (z0 + z1) / 2], chodnik);
    const xk = x1 === P.jezdnia[0] ? x1 : x0;
    const zk = z1 === C.jezdnia[0] ? z1 : z0;
    box(g, [0.16, 0.16, z1 - z0], [xk, 0.08, (z0 + z1) / 2], kraweznik);
    box(g, [x1 - x0, 0.16, 0.16], [(x0 + x1) / 2, 0.08, zk], kraweznik);
  }

  // podwójne żółte linie przy krawężnikach (zakaz postoju), łuk na rogu przy hydrancie (zdjęcie 4)
  const zolta = new THREE.MeshStandardMaterial({ color: 0xc8a018, roughness: 0.5, emissive: 0x2a2000 });
  liniaPodwojna(g, [P.jezdnia[0] + 0.35, bezRogu ? 40 : C.jezdnia[1] + 1.5], [P.jezdnia[0] + 0.35, 70], zolta);
  liniaPodwojna(g, [P.jezdnia[0] + 0.35, -70], [P.jezdnia[0] + 0.35, C.jezdnia[0] - 1.5], zolta);
  liniaPodwojna(g, [-60, C.jezdnia[0] + 0.35], [P.jezdnia[0] - 1.6, C.jezdnia[0] + 0.35], zolta);
  liniaPodwojna(g, [P.jezdnia[1] - 0.35, -70], [P.jezdnia[1] - 0.35, C.jezdnia[0] - 1.6], zolta);
  liniaPodwojna(g, [P.jezdnia[1] + 1.6, C.jezdnia[0] + 0.35], [40, C.jezdnia[0] + 0.35], zolta);
  lukPodwojny(g, [P.jezdnia[1] + 1.25, C.jezdnia[0] - 1.25], 1.25 - 0.35, Math.PI / 2, Math.PI / 2, zolta);
  // przejścia dla pieszych i napisy LOOK LEFT / LOOK RIGHT (zdjęcie 5)
  const biala = new THREE.MeshStandardMaterial({ color: 0xb0b0b0, roughness: 0.5 });
  for (let x = P.jezdnia[0] + 0.5; x < P.jezdnia[1]; x += 1.1) box(g, [0.5, 0.012, 3], [x, 0.006, C.jezdnia[1] + 2.2], biala);
  for (let z = C.jezdnia[0] + 0.5; z < C.jezdnia[1]; z += 1.1) box(g, [3, 0.012, 0.5], [P.jezdnia[0] - 2.2, 0.006, z], biala);
  napisJezdnia(g, 'LOOK RIGHT 望右', [-2.7, C.jezdnia[1] + 5.0], -Math.PI / 2);
  napisJezdnia(g, 'LOOK LEFT 望左', [1.8, C.jezdnia[1] + 5.0], Math.PI / 2);
  napisJezdnia(g, 'LOOK LEFT 望左', [P.jezdnia[0] - 2.2, C.jezdnia[0] + 1.0], Math.PI, 2.8);
  napisJezdnia(g, 'LOOK RIGHT 望右', [P.jezdnia[0] - 2.2, C.jezdnia[1] - 1.0], 0, 2.8);
  // kierunki z OpenStreetMap (#62): grot strzałki przy obrocie 0 wskazuje +z (południe)
  strzalka(g, [-0.5, 14], Math.PI, biala); // ruch na Portland: na północ
  strzalka(g, [-0.5, -16], Math.PI, biala);
  strzalka(g, [-20, -3], -Math.PI / 2, biala); // Changsha na zachód od Portland: na zachód
  strzalka(g, [20, -3], Math.PI / 2, biala); // Changsha na wschód od Portland: na wschód

  if (!bezRogu) {
  // ---- parter rogu SW (Cheung Hing House): fasada od Portland x = -8, od Changsha z = 5 ----
  sklep(g, { x: -8.0, z: 7.5, szer: 3.0, twarz: '+x', rodzaj: 'jadlodajnia', napis: '小食 · 燒烤', jasnosc: 1.0 });
  sklep(g, { x: -8.0, z: 10.8, szer: 3.6, twarz: '+x', rodzaj: 'jadlodajnia', napis: '包子 餃子', tlo: '#7fd6ff', kolor: '#c01818' });
  sklep(g, { x: -8.0, z: 14.8, szer: 4.2, twarz: '+x', rodzaj: 'sklep', napis: '今夜', tlo: '#3a0a18', kolor: '#ff50c0', jasnosc: 0.7 });
  sklep(g, { x: -8.0, z: 19.2, szer: 4.4, twarz: '+x', rodzaj: 'roleta' });
  sklep(g, { x: -8.0, z: 23.6, szer: 4.2, twarz: '+x', rodzaj: 'sklep', napis: '雜貨', tlo: '#ffe8a0', kolor: '#203080' });
  sklep(g, { x: -10.5, z: 5.0, szer: 4.6, twarz: '-z', rodzaj: 'jadlodajnia', napis: '粥 · 麵 · 飯', jasnosc: 0.95 });
  sklep(g, { x: -15.4, z: 5.0, szer: 5.0, twarz: '-z', rodzaj: 'roleta' });
  sklep(g, { x: -20.6, z: 5.0, szer: 5.2, twarz: '-z', rodzaj: 'roleta' });
  sklep(g, { x: -25.8, z: 5.0, szer: 5.0, twarz: '-z', rodzaj: 'roleta' });
  markiza(g, [-8.0, 5.0], [
    { od: [-8.0, 5.0], do: [-8.0, 17.0], twarz: '+x' },
    { od: [-8.0, 5.0], do: [-13.0, 5.0], twarz: '-z' },
  ]);
  lodowka(g, [-6.9, 12.6], '+x');
  lodowka(g, [-6.9, 13.5], '+x', 0.8);
  box(g, [1.3, 0.85, 0.7], [-6.6, 0.58, 16.0], mat(0xf0f0f4, 0.35)); // zamrażarka skrzyniowa
  box(g, [0.6, 0.5, 0.45], [-6.4, 0.4, 17.2], mat(0xf4f4f4, 0.6)); // pudła styropianowe
  box(g, [0.6, 0.5, 0.45], [-6.5, 0.9, 17.2], mat(0xf4f4f4, 0.6));
  stolki(g, [[-6.7, 6.0, 9], [-6.2, 6.1, 7], [-6.7, 6.6, 11], [-6.2, 6.7, 6], [-6.7, 7.2, 8], [-6.2, 7.3, 10], [-9.6, 3.9, 8], [-10.2, 3.9, 6]]);
  }
  // ---- po północnej stronie Changsha i dalej na północ wzdłuż Portland ----
  if (!bezRogu) {
    sklep(g, { x: -12.0, z: -9.4, szer: 4.0, twarz: '+z', rodzaj: 'sklep', napis: '便利店', tlo: '#f4f4f4', kolor: '#1a6a2a' });
    sklep(g, { x: -17.0, z: -9.4, szer: 4.6, twarz: '+z', rodzaj: 'roleta' });
    sklep(g, { x: -22.0, z: -9.4, szer: 4.6, twarz: '+z', rodzaj: 'jadlodajnia', napis: '串燒', tlo: '#2a0a10', kolor: '#ff6060', jasnosc: 0.75 });
    sklep(g, { x: -27.0, z: -9.4, szer: 4.6, twarz: '+z', rodzaj: 'roleta' });
  }
  if (!bezRogu) { // w modelu: parter budynku z balkonem i wieży od Portland (modele/pn.glb)
    sklep(g, { x: -8.0, z: -15.0, szer: 4.0, twarz: '+x', rodzaj: 'jadlodajnia', napis: '茶餐廳' });
    sklep(g, { x: -8.0, z: -19.4, szer: 4.0, twarz: '+x', rodzaj: 'roleta' });
    sklep(g, { x: -8.0, z: -23.8, szer: 4.0, twarz: '+x', rodzaj: 'sklep', napis: '藥房', tlo: '#d0ffe0', kolor: '#106030' });
    sklep(g, { x: -8.0, z: -28.2, szer: 4.0, twarz: '+x', rodzaj: 'roleta' });
  }

  // pachołki, żółty hydrant na rogu północno-wschodnim, słupki ze znakami
  // pachołek i słupek ze znakiem przy rogu SW stoją poza drogą wzroku z punktu startowego na witryny (zgłoszenie #26:
  // słupek przecinał napis w witrynie)
  for (const p of [[-4.0, 9], [-4.0, 18], [2.8, 6.0], [-5.1, 20.6]]) pacholek(g, p);
  hydrant(g, [4.4, -8.4]);
  for (const [x, z] of [[-4.9, 2.3], [4.1, -8.0], [4.1, 2.0]]) {
    box(g, [0.08, 3.0, 0.08], [x, 1.6, z], mat(0x6a6a70, 0.5, 0.4));
    box(g, [0.6, 0.6, 0.04], [x, 2.9, z], mat(0x2050c0, 0.5));
  }

  // taksówki (zgłoszenie #42): na przemian kanciasty sedan 'crown' (Crown Comfort) i wyższa 'hybryda' (Comfort Hybrid),
  // jak na zdjęciu wzorcowym. Postój wzdłuż Changsha (południowa strona, przodem na zachód) i ruch na Portland
  // (jednokierunkowa na północ, OSM; #62: wszystkie przodem zgodnie z ruchem); dwie pierwsze na zachodnim pasie są w kadrze
  // startowym przodem do kamery (crown lekko skręca jak ten na pierwszym planie zdjęcia, dalej za nim hybryda)
  // dalej niż 20 m od kamery startowej (src/main.js, punkt (1, -1,5)) uproszczony rysunek: tańsze wczytanie
  const stojace = [];
  const T = (p, obrot, model) => stojace.push(taksowka(g, p, obrot, model, { daleko: Math.hypot(p[0] - 1, p[1] + 1.5) > 20 }));
  [-13, -19.6, -26.3, -33].forEach((x, i) => T([x, 0.4], Math.PI, i % 2 ? 'crown' : 'hybryda')); // odstępy ok. 2 m
  T([-2.6, 12], Math.PI / 2 + 0.2, 'crown');
  T([-3.2, 26], Math.PI / 2, 'hybryda');
  minibus(g, [-1.0, -18], Math.PI / 2);
  T([1.8, 33], Math.PI / 2, 'crown');
  T([1.8, 40], Math.PI / 2, 'hybryda');
  // ruch na Changsha na wschód od Portland (od skrzyżowania na wschód) i na Portland na północ (zgłoszenie #26: więcej
  // taksówek w kadrze po obrocie)
  T([12, -5.6], 0, 'hybryda');
  T([24, -1.4], 0, 'crown');
  T([1.4, -34], Math.PI / 2 + 0.03, 'hybryda');
  // lampy TAXI stojących świecą nocą i o zmierzchu (#62), jedna siatka na wszystkie
  g.add(kogutySwiatlo(stojace));

  // skwery po wschodniej stronie Portland Street
  // drzewa skwerów stoją poza kadrem startowym: main.js sadzi je (posadzDrzewa) po pierwszym obrazie, przed drugą
  // falą modeli, której doładowanie daje im szkic; budowa drzew nie wydłuża ładowania (zgłoszenie #39)
  const sadzonki = [];
  skwer(g, [6.5, -17, 26, -8.6], sadzonki);
  skwer(g, [6.0, 4.6, 22, 30], sadzonki);
  g.userData.posadzDrzewa = () => {
    if (!sadzonki.length) return;
    g.userData.posadzone = performance.now(); // dla testu (narzedzia/test_drzewa.mjs): po pierwszym obrazie
    for (const f of sadzonki.splice(0)) f();
  };

  // latarnia na rogu, najbliższa w kadrze startowym: przy modelu z Blendera jego gładki słup jest wycinany
  // (src/latarnia-rogu.js), a tu stoi ta z detalami bez światła punktowego (model ma wypalone); bez modelu
  // (?model=0) ta sama latarnia ze światłem
  latarnia(g, [LATARNIA_ROGU.x, LATARNIA_ROGU.z], LATARNIA_ROGU.wysiegnik, LATARNIA_ROGU.wys, { swiatlo: !bezRogu, blisko: LATARNIA_ROGU.oko });
  // latarnie w strefach modelu są w modelu (wypalone światło)
  const latarniaMakiety = (p, ...r) => { if (!(pomin && pomin(p[0], p[1], 2))) latarnia(g, p, ...r); };
  latarniaMakiety([4.0, -9.0], [-1, 0], 9);
  if (!bezRogu) latarnia(g, [-5.0, 32], [1, 0], 9); // bezRogu: w modelu (modele/portland.glb)
  latarniaMakiety([-30, 3.0], [0, -1], 9);
  // latarnia na chodniku Portland pod rogiem SW, w kadrze startowym (próbka detali, zgłoszenie #20); bez światła
  // punktowego: w szkicu go nie widać, a każde światło podraża rysowanie wszystkich materiałów
  latarnia(g, [-4.85, 18.2], [1, 0], 8.6, { swiatlo: false });
  // latarnie na chodniku po wschodniej stronie Portland i na północnym chodniku Changsha na zachodzie (zgłoszenie #26),
  // też bez światła punktowego; poza drogą wzroku z punktu startowego na witryny rogu SW
  for (const z of [-38, -24, 14, 27, 40]) latarnia(g, [4.3, z], [-1, 0], 8.8, { swiatlo: false });
  latarnia(g, [-44, -8.7], [0, 1], 8.8, { swiatlo: false });

  // ogólna poświata wystaw (zamiast osobnego światła dla każdego sklepu)
  for (const [x, z] of bezRogu ? [] : [[-6.2, 10], [-11, 6.4], [-14, -8]]) {
    const l = new THREE.PointLight(0xffeccc, 14, 14, 2);
    l.position.set(x, 2.8, z);
    g.add(l);
  }
  kable(g, bezRogu);
  scena.add(g);
  g.userData.lustro = lustro;
  return g;
}
