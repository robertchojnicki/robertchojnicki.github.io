// Taksówki Hongkongu (zgłoszenie #42), wzór: zdjęcie właściciela reference/zdjecia/3-rog-z-taksowka.jpg.
// Dwa modele w barwach taksówek miejskich (czerwone nadwozie, srebrny dach, lampa TAXI, zielone naklejki na drzwiach),
// bez logo marki i bez prawdziwych numerów na tablicach:
// - 'crown': kanciasty sedan jak Toyota Crown Comfort (pierwszy plan zdjęcia): długa płaska maska, pionowy przód
//   z prostokątnymi reflektorami i kratką, lusterka na błotnikach, płaski bagażnik, gruby słupek C;
// - 'hybryda': wyższe, zaokrąglone auto jak Toyota Comfort Hybrid / JPN Taxi (po prawej na zdjęciu): krótka
//   opadająca maska, duża stroma szyba, owalne reflektory, wielka czarna kratka w zderzaku, czarne słupki
//   (dach jakby unosił się nad szybami), drzwi przesuwne z szyną, pionowe światła tylne przy klapie.
// Układ auta: x do przodu, y w górę, z w bok (środek auta na jezdni w (0, 0, 0)).
// W szkicu (src/szkic.js) bryły dostają płaskie kolory jak lekki kolorowy tusz na papierze (userData.taxiKolor
// materiału: czerwień, srebro, zieleń, szkło; kolory wierzchołków dają światło z góry), a detal rysuje kreska
// z userData.kreskiSzkicu. Geometrie i materiały są wspólne dla wszystkich taksówek danego modelu (budowane raz),
// a części tego samego materiału scalone: najwyżej 16 siatek na taksówkę.
import * as THREE from 'three';
import { paleta, naZmiane } from './motyw.js';

// czas budowy taksówek (ms, razem): test_taksowki.mjs liczy z niego udział w ładowaniu
export const CZAS_TAKSOWEK = { ms: 0 };

// Rysunek detali przypięty do obiektu (szkic.js zamienia go w kreski szkicu): odcinki w układzie obiektu,
// [ax, ay, az, bx, by, bz, grubość, jasność]. Pomocnicze funkcje dopisujące odcinki, łamane i okręgi.
// (Używa go też latarnia w src/ulica.js.)
export function rysunek(o) {
  const k = (o.userData.kreskiSzkicu ??= []);
  const odc = (a, b, g = 0.014, j = 0.75) => k.push([...a, ...b, g, j]);
  const lamana = (pkt, g, j, zamknieta = false) => {
    for (let i = 0; i + 1 < pkt.length; i++) odc(pkt[i], pkt[i + 1], g, j);
    if (zamknieta) odc(pkt[pkt.length - 1], pkt[0], g, j);
  };
  // okrąg w płaszczyźnie wyznaczonej przez osie a i b (wektory jednostkowe) wokół środka c
  const okrag = (c, r, a, b, n = 16, g, j, od = 0, dl = Math.PI * 2) => {
    const pkt = [];
    for (let i = 0; i <= n; i++) {
      const t = od + (dl * i) / n;
      pkt.push(c.map((x, q) => x + r * (Math.cos(t) * a[q] + Math.sin(t) * b[q])));
    }
    lamana(pkt, g, j);
  };
  return { odc, lamana, okrag };
}

// ---------- materiały (wspólne) ----------
// taxiKolor: kolor farby dla szkicu; taxiSila: ile koloru na jasnym papierze (0..1); taxiNoc: jasność koloru nocą
let MAT = null;
function materialy() {
  if (MAT) return MAT;
  const farba = (hex, rough, metal, sila, noc = 0.42) => {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, vertexColors: true });
    Object.assign(m.userData, { taxiKolor: new THREE.Color(hex), taxiSila: sila, taxiNoc: noc });
    return m;
  };
  const swiatlo = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });
  // lampa TAXI: jedna tekstura, napis na przodzie i tyle lampy, reszta ścian z pustej części
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff6e4'; g.fillRect(0, 0, 128, 64);
  g.fillStyle = '#c01010'; g.font = '900 30px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('TAXI', 64, 18);
  g.strokeStyle = '#c01010'; g.lineWidth = 2; g.strokeRect(3, 2, 122, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  MAT = {
    czerwien: farba(0xb00c18, 0.28, 0.3, 0.8, 0.5),
    srebro: farba(0xc8cacf, 0.3, 0.6, 0.32, 0.55),
    szyba: farba(0x2a3442, 0.08, 0.7, 0.5, 0.7),
    plastik: farba(0x2c2c30, 0.7, 0.1, 0.45, 0.7),
    zielen: farba(0x1f9a4c, 0.5, 0.0, 0.72, 0.55),
    tablica: farba(0xf2f2ee, 0.5, 0.0, 0.0, 0.5),
    kolo: farba(0xd0d2d6, 0.6, 0.3, 0.1, 0.5),
    reflektor: swiatlo(1.3, 1.28, 1.15),
    tyl: swiatlo(2.0, 0.1, 0.12),
    pomaranczowe: swiatlo(1.6, 0.75, 0.1),
    kogut: new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.8, 0.8, 0.8) }),
  };
  return MAT;
}

// ---------- geometria ----------
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const SWIATLO = new THREE.Vector3(0.35, 0.85, 0.4).normalize();

// Scala geometrie w jedną (bez indeksu: pozycje, normalne, kolory wierzchołków). Kolor = światło z góry
// (płaskie cieniowanie ścian w szkicu) razy ton geometrii (userData.ton: liczba albo [r, g, b], np. opona ciemniejsza).
function scal(lista) {
  const gs = lista.map((g) => {
    const t = g.userData.ton ?? 1;
    const x = g.index ? g.toNonIndexed() : g;
    x.computeVertexNormals();
    x.userData.ton = Array.isArray(t) ? t : [t, t, t];
    return x;
  });
  const n = gs.reduce((s, g) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  const v = new THREE.Vector3();
  for (const g of gs) {
    const p = g.attributes.position, q = g.attributes.normal;
    pos.set(p.array, o * 3);
    nor.set(q.array, o * 3);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(q, i);
      const s = 0.8 + 0.24 * Math.max(0, v.dot(SWIATLO));
      for (let k = 0; k < 3; k++) col[(o + i) * 3 + k] = s * g.userData.ton[k];
    }
    o += p.count;
  }
  const w = new THREE.BufferGeometry();
  w.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  w.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  w.setAttribute('color', new THREE.BufferAttribute(col, 3));
  w.computeBoundingSphere();
  return w;
}
const ton = (g, t) => { g.userData.ton = t; return g; };
const pudlo = (w, h, d, [x, y, z], t) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return t === undefined ? g : ton(g, t);
};
// Bryła z profilu bocznego (punkty i łuki nadkoli w THREE.Shape) wyciągnięta na szerokość 2*pol, z lekko
// zaokrąglonymi krawędziami (faza), potem ściśnięta w bok funkcją zwez(x, y) (zaokrąglenie narożników, pochylenie
// boków kabiny ku dachowi). Zaokrąglenie idzie do środka (bevelOffset): obrys z boku to dokładnie profil, więc szyby
// i kreski kładzione kilka mm nad profilem nie chowają się pod bryłą.
function bryla(ksztalt, pol, faza, zwez) {
  const g = new THREE.ExtrudeGeometry(ksztalt, { depth: 2 * (pol - faza), bevelEnabled: faza > 0, bevelThickness: faza, bevelSize: faza * 0.7, bevelOffset: -faza * 0.7, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -(pol - faza));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * zwez(p.getX(i), p.getY(i)));
  g.deleteAttribute('uv');
  return g;
}
const ksztalt = (punkty, nadkola = [], dol = 0.3) => {
  // punkty: obrys od przodu przy ziemi, w górę, przez dach do tyłu i w dół do tyłu przy ziemi; dół z nadkolami
  const s = new THREE.Shape();
  s.moveTo(...punkty[0]);
  for (const p of punkty.slice(1)) s.lineTo(...p);
  for (const [cx, cy, r] of [...nadkola].sort((a, b) => a[0] - b[0])) {
    const a = Math.asin((dol - cy) / r);
    s.lineTo(cx - r * Math.cos(a), dol);
    s.absarc(cx, cy, r, Math.PI - a, a, true);
  }
  s.closePath();
  return s;
};
// Płat na boku auta: wielokąt (x, y) położony na powierzchni z = s * zf(x, y), normalna na zewnątrz (strona s)
function platBoku(pkt, zf, s) {
  const tr = THREE.ShapeUtils.triangulateShape(pkt.map(([x, y]) => new THREE.Vector2(x, y)), []);
  const poz = [];
  for (const t of tr) {
    const [a, b, c] = t.map((i) => [pkt[i][0], pkt[i][1], s * zf(pkt[i][0], pkt[i][1])]);
    const n = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); // składowa z normalnej
    poz.push(...a, ...(n * s > 0 ? [...b, ...c] : [...c, ...b]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3));
  return g;
}
// Płat z czterech punktów 3D (szyba przednia, tylna), normalna zgodna z kierunkiem n
function plat4(a, b, c, d, n) {
  const poz = [];
  for (const [p, q, r] of [[a, b, c], [a, c, d]]) {
    const u = new THREE.Vector3(...q).sub(new THREE.Vector3(...p)), w = new THREE.Vector3(...r).sub(new THREE.Vector3(...p));
    const ok = u.cross(w).dot(new THREE.Vector3(...n)) > 0;
    poz.push(...p, ...(ok ? [...q, ...r] : [...r, ...q]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3));
  return g;
}
const prostokatZaokr = (cx, cy, w, h, r = 0.03, n = 3) => {
  const pkt = [];
  for (const [kx, ky, a0] of [[1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI], [1, -1, Math.PI * 1.5]]) {
    for (let i = 0; i <= n; i++) {
      const a = a0 + (Math.PI / 2) * (i / n);
      pkt.push([cx + kx * (w / 2 - r) + r * Math.cos(a), cy + ky * (h / 2 - r) + r * Math.sin(a)]);
    }
  }
  return pkt;
};
const kolko = (cx, cy, rx, ry = rx, n = 12) => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos((i / n) * Math.PI * 2), cy + ry * Math.sin((i / n) * Math.PI * 2)]);
// zagęszczenie łamanej (punkty co najwyżej co krok m), żeby kreska szła po zaokrąglonej powierzchni
const gesto = (pkt, krok = 0.25) => {
  const w = [pkt[0]];
  for (let i = 0; i + 1 < pkt.length; i++) {
    const [x0, y0] = pkt[i], [x1, y1] = pkt[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / krok));
    for (let k = 1; k <= n; k++) w.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
  }
  return w;
};

// Koło: opona (ciemna), felga i kołpak/piasta, w jednej geometrii (ton w kolorach wierzchołków)
function geoKola(R, szer, rFelgi) {
  const opona = new THREE.CylinderGeometry(R, R, szer, 18, 1);
  const bok = new THREE.CylinderGeometry(R * 0.93, R * 0.93, szer + 0.01, 18, 1, true);
  const felga = new THREE.CylinderGeometry(rFelgi, rFelgi * 0.96, szer + 0.025, 14);
  const piasta = new THREE.CylinderGeometry(0.06, 0.07, szer + 0.05, 8);
  const g = scal([ton(opona, 0.28), ton(bok, 0.22), ton(felga, 0.95), ton(piasta, 0.75)]);
  g.rotateX(Math.PI / 2);
  g.translate(0, R, 0);
  return g;
}

// ---------- rysunek wspólny ----------
const G = { kontur: 0.03, linia: 0.02, detal: 0.016, drobny: 0.013 }; // grubości (m): kreski 1,3-2,2 px w kadrze
function rysujKolo(r, xx, zz, R, rFelgi, szprychy) {
  const { odc, okrag } = r;
  const s = Math.sign(zz);
  const zo = zz + s * 0.105;
  const X = [1, 0, 0], Y = [0, 1, 0];
  okrag([xx, R, zo], R, X, Y, 14, G.kontur, 0.95);
  okrag([xx, R, zo + s * 0.012], rFelgi, X, Y, 12, G.linia, 0.85);
  okrag([xx, R, zo + s * 0.02], 0.065, X, Y, 6, G.drobny, 0.75);
  if (szprychy) {
    for (let i = 0; i < 5; i++) { // felga aluminiowa: pięć podwójnych ramion
      const a = (i / 5) * Math.PI * 2 + 0.3;
      for (const d of [-0.12, 0.12]) odc([xx + 0.07 * Math.cos(a + d * 1.4), R + 0.07 * Math.sin(a + d * 1.4), zo + s * 0.02], [xx + (rFelgi - 0.02) * Math.cos(a + d * 0.5), R + (rFelgi - 0.02) * Math.sin(a + d * 0.5), zo + s * 0.016], G.drobny, 0.7);
    }
  } else {
    // stalowa felga z kołpakiem: otwory wentylacyjne i śruby
    okrag([xx, R, zo + s * 0.016], rFelgi * 0.72, X, Y, 12, G.drobny, 0.55);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      odc([xx + rFelgi * 0.76 * Math.cos(a), R + rFelgi * 0.76 * Math.sin(a), zo + s * 0.016], [xx + rFelgi * 0.92 * Math.cos(a), R + rFelgi * 0.92 * Math.sin(a), zo + s * 0.014], G.drobny, 0.6);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      okrag([xx + 0.1 * Math.cos(a), R + 0.1 * Math.sin(a), zo + s * 0.02], 0.012, X, Y, 4, G.drobny, 0.6);
    }
  }
  // bieżnik na widocznej górze i przodzie opony
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * 0.2 + (i / 6) * Math.PI * 1.0;
    odc([xx + R * Math.cos(a), R + R * Math.sin(a), zz - 0.1], [xx + R * Math.cos(a), R + R * Math.sin(a), zz + 0.1], G.drobny, 0.45);
  }
}
// Rysunek dla dalekiej taksówki: tylko kontury i główne linie (grubość od G.linia), bez drobnego detalu. Kreski
// zamieniane w szkicu na wstęgi kosztują przy wczytaniu (pełny rysunek ok. 800-950 kresek na auto); z daleka drobny detal
// i tak zlewa się w kilka pikseli.
const daleko = (kreski) => kreski.filter((k) => k[6] >= G.linia);
// cień pod autem: skośne kreski na jezdni
// Pod autem cały obrys nadwozia (x0..x1, połowa szerokości W) kreskowany tym samym wzorem co cienie w reszcie szkicu
// (src/detale.js, cien: równoległe kreski po skosie 45°, co 0,09 m, grubość 0,012, przycięte do prostokąta), a przy
// oponach (styk z jezdnią) gęściej i ciemniej (#62). Co druga kreska grubością linii: zostaje też w rysunku dalekiej
// taksówki (daleko), która ma wtedy rzadszy szraf, jak cienie ścian z daleka.
// Jasność ujemna: szkic (src/szkic.js, uCienAut) rysuje te kreski tylko w dzień, o zmierzchu i świcie słabiej, nocą wcale.
function rysujCien(r, x0, x1, W, kola) {
  const y = 0.012, h = 2 * W, krok = 0.09, los = (i) => { const v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); };
  let i = 0;
  for (let u = x0 - h; u < x1; u += krok, i++) {
    // odcinek prostej (u + s, -W + s) przycięty do prostokąta
    const sa = Math.max(0, x0 - u), sb = Math.min(h, x1 - u);
    if (sb - sa < 0.04) continue;
    r.odc([u + sa, y, -W + sa], [u + sb, y, -W + sb], i % 2 ? 0.012 : G.linia, -0.42 * (0.7 + 0.3 * los(i)));
  }
  for (const [kx, kz] of kola) { // styk opony z jezdnią
    const s = Math.sign(kz);
    for (let k = -2; k <= 2; k++) {
      const xx = kx + k * 0.07 - 0.06;
      // trzy środkowe grubością linii: zostają też w rysunku dalekiej taksówki (daleko)
      r.odc([xx, y, s * Math.min(W - 0.01, Math.abs(kz) + 0.1)], [xx + 0.12, y, s * (Math.abs(kz) - 0.12)], Math.abs(k) <= 1 ? G.linia : 0.014, -0.6);
    }
  }
}
// prostokąt w płaszczyźnie (oś a, oś b) wokół środka c
const prostokat3 = (c, a, b, wa, wb) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => c.map((x, q) => x + (i * wa) / 2 * a[q] + (j * wb) / 2 * b[q]));

// ================= Crown Comfort =================
function zbudujCrown() {
  const W = 0.835; // połowa szerokości nadwozia (1,67 m)
  const R = 0.32, KOLA = [1.42, -1.26];
  // profil nadwozia (czerwone do linii okien): pionowy przód, długa maska, płaski bagażnik
  const PRZOD = [[2.22, 0.3], [2.26, 0.4], [2.27, 0.56], [2.27, 0.79], [2.23, 0.845]];
  const MASKA = [[2.23, 0.845], [1.95, 0.87], [1.5, 0.895], [1.05, 0.925]];
  const BAGAZNIK = [[-1.5, 0.945], [-1.56, 0.955], [-2.12, 0.965], [-2.25, 0.945]];
  const TYL = [[-2.25, 0.945], [-2.3, 0.88], [-2.31, 0.56], [-2.29, 0.4], [-2.25, 0.3]];
  const profil = [...PRZOD, ...MASKA.slice(1), ...BAGAZNIK, ...TYL.slice(1)];
  const fB = (x, y) => (1 - 0.035 * smooth(0.8, 0.96, y) - 0.03 * (1 - smooth(0.3, 0.42, y)))
    * (x > 1.95 ? 1 - 0.07 * ((x - 1.95) / 0.35) ** 2 : x < -1.95 ? 1 - 0.06 * ((-1.95 - x) / 0.37) ** 2 : 1);
  const zB = (x, y) => W * fB(x, y);
  const nad = bryla(ksztalt(profil, KOLA.map((x) => [x, R + 0.01, 0.4])), W, 0.035, fB);
  // kabina: srebrny dach i słupki; szyby to płaty na niej
  const WC = 0.8, KAB = [[1.05, 0.915], [0.2, 1.455], [0.08, 1.49], [-0.92, 1.5], [-1.06, 1.475], [-1.5, 0.935]];
  const fC = (x, y) => 1 - 0.17 * Math.min(Math.max((y - 0.93) / 0.57, 0), 1);
  const zC = (x, y) => WC * fC(x, y);
  const kab = bryla(ksztalt(KAB), WC, 0.025, fC);
  const e = 0.006;
  // szyby boczne (drzwi przednie, tylne), przednia i tylna
  const SZ_P = [[0.93, 0.975], [0.24, 1.415], [-0.14, 1.43], [-0.14, 0.975]];
  const SZ_T = [[-0.26, 0.975], [-0.26, 1.43], [-0.9, 1.44], [-1.3, 0.975]];
  const szyby = [];
  for (const s of [1, -1]) for (const pk of [SZ_P, SZ_T]) szyby.push(platBoku(pk, (x, y) => zC(x, y) + e, s));
  const przednia = [[1.0, 0.95], [0.25, 1.43]], tylna = [[-1.46, 0.96], [-1.03, 1.46]];
  const naSzybe = ([[x0, y0], [x1, y1]], u, z, d = 0.006) => {
    const nx = y1 - y0, ny = -(x1 - x0), l = Math.hypot(nx, ny), sg = x1 > x0 ? 1 : -1;
    return [x0 + (x1 - x0) * u - (sg * nx * d) / l, y0 + (y1 - y0) * u - (sg * ny * d) / l, z];
  };
  for (const [kraw, n] of [[przednia, [0.53, 0.85, 0]], [tylna, [-0.75, 0.66, 0]]]) {
    const zd = zC(0, kraw[0][1]) - 0.07, zg = zC(0, kraw[1][1]) - 0.06;
    szyby.push(plat4(naSzybe(kraw, 0, -zd), naSzybe(kraw, 0, zd), naSzybe(kraw, 1, zg), naSzybe(kraw, 1, -zg), n));
  }
  // lampa TAXI: podstawa na dachu (srebrna), skrzynka z napisem osobno
  const dach = scal([kab, pudlo(0.3, 0.03, 0.46, [-0.42, 1.515, 0])]);
  // zderzaki z narożnikami, kratka, lusterka na błotnikach (nóżka i lusterko)
  const zderzak = scal([
    pudlo(0.12, 0.2, 1.62, [2.29, 0.41, 0]), pudlo(0.12, 0.2, 1.62, [-2.33, 0.41, 0]),
    ...[1, -1].flatMap((s) => [pudlo(0.3, 0.2, 0.05, [2.12, 0.41, s * 0.8]), pudlo(0.3, 0.2, 0.05, [-2.16, 0.41, s * 0.79])]),
  ]);
  const kratka = scal([pudlo(0.03, 0.17, 0.62, [2.272, 0.675, 0])]);
  const lusterko = scal([1, -1].flatMap((s) => [pudlo(0.018, 0.1, 0.018, [1.8, 0.93, s * 0.74]), pudlo(0.04, 0.065, 0.09, [1.8, 1.01, s * 0.755])]));
  const reflektor = scal([1, -1].map((s) => pudlo(0.03, 0.15, 0.27, [2.275, 0.675, s * 0.47])));
  const tyl = scal([1, -1].map((s) => pudlo(0.03, 0.2, 0.28, [-2.315, 0.75, s * 0.6])));
  const kierunek = scal([1, -1].flatMap((s) => [pudlo(0.03, 0.15, 0.085, [2.27, 0.675, s * 0.67]), pudlo(0.06, 0.15, 0.04, [2.2, 0.675, s * 0.785]), pudlo(0.03, 0.07, 0.28, [-2.315, 0.6, s * 0.6])]));
  const tablica = scal([pudlo(0.015, 0.13, 0.44, [2.356, 0.41, 0]), pudlo(0.015, 0.14, 0.4, [-2.317, 0.69, 0], [1, 0.82, 0.25])]);
  // naklejki: okrągła na drzwiach przednich, wydłużona na tylnych (jak na zdjęciu)
  const naklejka = scal([1, -1].flatMap((s) => [
    platBoku(kolko(0.45, 0.66, 0.07), (x, y) => zB(x, y) + 0.008, s),
    platBoku(prostokatZaokr(-0.66, 0.62, 0.44, 0.11, 0.04), (x, y) => zB(x, y) + 0.008, s),
  ]));

  // --- rysunek ---
  const wzor = { userData: {} };
  const r = rysunek(wzor);
  const { odc, lamana, okrag } = r;
  const bokB = (pkt, s, d = e) => gesto(pkt, 0.5).map(([x, y]) => [x, y, s * (zB(x, y) + d)]);
  const bokC = (pkt, s, d = e) => gesto(pkt, 0.45).map(([x, y]) => [x, y, s * (zC(x, y) + d)]);
  for (const s of [1, -1]) {
    // obrys boku: przód, maska, bagażnik, tył; próg i dół z nadkolami
    lamana(bokB([...PRZOD, ...MASKA.slice(1)], s), G.kontur, 0.95);
    lamana(bokB([[1.05, 0.925], [-1.5, 0.945]], s), G.kontur, 0.95);
    lamana(bokB([...BAGAZNIK, ...TYL.slice(1)], s), G.kontur, 0.95);
    for (const [a, b] of [[-2.25, -1.66], [-0.86, 1.02], [1.82, 2.22]]) lamana(bokB([[a, 0.31], [b, 0.31]], s), G.linia, 0.85);
    for (const x of KOLA) okrag([x, R + 0.01, s * (zB(x, 0.5) + e)], 0.42, [1, 0, 0], [0, 1, 0], 12, G.linia, 0.85, -0.08, Math.PI + 0.16);
    // przetłoczenie wzdłuż boku i listwa ochronna drzwi
    lamana(bokB([[2.18, 0.78], [-2.24, 0.8]], s), G.drobny, 0.55);
    lamana(bokB([[1.0, 0.5], [-0.86, 0.5]], s), G.detal, 0.7);
    lamana(bokB([[1.0, 0.535], [-0.86, 0.535]], s), G.drobny, 0.5);
    // drzwi: szczeliny, klamki, zamki; korek wlewu paliwa na tylnym błotniku
    lamana(bokB([[0.98, 0.33], [1.0, 0.925]], s), G.linia, 0.8);
    lamana(bokB([[-0.2, 0.33], [-0.2, 0.935]], s), G.linia, 0.8);
    lamana(bokB([[-1.36, 0.94], [-1.38, 0.7], [-1.0, 0.42], [-0.86, 0.33]], s), G.linia, 0.8);
    for (const x of [0.25, -0.95]) lamana(bokB([[x, 0.82], [x + 0.16, 0.82], [x + 0.16, 0.85], [x, 0.85], [x, 0.82]], s, 0.012), G.drobny, 0.85);
    okrag([-1.82, 0.8, s * (zB(-1.82, 0.8) + e)], 0.075, [1, 0, 0], [0, 1, 0], 10, G.drobny, 0.7);
    // szyby boczne z czarną ramką i słupek B; odblask
    for (const pk of [SZ_P, SZ_T]) lamana(bokC([...pk, pk[0]], s, e + 0.002), G.linia, 0.9);
    lamana(bokC([[-0.14, 0.975], [-0.14, 1.43]], s), G.detal, 0.7);
    lamana(bokC([[-0.26, 0.975], [-0.26, 1.43]], s), G.detal, 0.7);
    for (const [a, b] of [[[0.5, 1.03], [0.7, 1.2]], [[0.1, 1.05], [0.35, 1.3]], [[-0.55, 1.03], [-0.35, 1.3]]]) lamana(bokC([a, b], s, e + 0.003), G.drobny, 0.4);
    // kabina: krawędź dachu (rynienka) i słupki A, C
    lamana(bokC([[1.05, 0.925], [0.2, 1.455], [0.08, 1.49], [-0.92, 1.5], [-1.06, 1.475], [-1.5, 0.945]], s), G.kontur, 0.95);
    lamana(bokC([[0.16, 1.45], [-0.9, 1.465]], s), G.drobny, 0.6);
    // naklejki: obwódka i paski w środku
    lamana(bokB([...prostokatZaokr(-0.66, 0.62, 0.44, 0.11, 0.04), [-0.46, 0.635]], s, 0.012), G.drobny, 0.8);
    for (const y of [0.6, 0.64]) lamana(bokB([[-0.81, y], [-0.51, y]], s, 0.012), G.drobny, 0.5);
    lamana(bokB([...kolko(0.45, 0.66, 0.07), [0.52, 0.66]], s, 0.012), G.drobny, 0.8);
    // lusterko na błotniku
    lamana([[1.81, 0.89, s * 0.74], [1.81, 0.975, s * 0.745]], G.detal, 0.8);
    lamana(prostokat3([1.825, 1.01, s * 0.755], [0, 1, 0], [0, 0, 1], 0.065, 0.09), G.detal, 0.85, true);
    // kierunkowskaz boczny na błotniku
    lamana(bokB(prostokatZaokr(1.95, 0.72, 0.08, 0.035, 0.01), s, 0.01), G.drobny, 0.7);
  }
  // przód: maska (szczeliny przy błotnikach, przetłoczenie środkowe), kratka z poprzeczkami, reflektory, tablica
  const zM = (x, y) => zB(x, y) - 0.06;
  const yMaski = (x) => { for (let i = 0; i + 1 < MASKA.length; i++) { const [x0, y0] = MASKA[i], [x1, y1] = MASKA[i + 1]; if ((x - x0) * (x - x1) <= 0) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0) + 0.006; } return 0.9; };
  for (const s of [1, -1]) lamana(gesto([[2.2, 0], [1.06, 0]], 0.3).map(([x]) => [x, yMaski(x), s * zM(x, 0.88)]), G.linia, 0.8);
  lamana(gesto([[2.2, 0], [1.08, 0]], 0.3).map(([x]) => [x, yMaski(x) + 0.004, 0]), G.drobny, 0.45);
  lamana([[2.235, 0.85, -zM(2.23, 0.85)], [2.235, 0.85, zM(2.23, 0.85)]], G.linia, 0.85);
  const xp = 2.293; // przed kratką i reflektorami (ich przód w x = 2,287)
  lamana(prostokat3([xp, 0.675, 0], [0, 0, 1], [0, 1, 0], 0.62, 0.17), G.linia, 0.95, true);
  for (let y = 0.615; y < 0.75; y += 0.033) odc([xp + 0.002, y, -0.3], [xp + 0.002, y, 0.3], G.drobny, 0.7);
  odc([xp + 0.003, 0.6, 0], [xp + 0.003, 0.75, 0], G.drobny, 0.6);
  for (const s of [1, -1]) {
    lamana(prostokat3([xp, 0.675, s * 0.47], [0, 0, 1], [0, 1, 0], 0.27, 0.15), G.linia, 0.95, true);
    lamana(prostokat3([xp + 0.001, 0.675, s * 0.47], [0, 0, 1], [0, 1, 0], 0.2, 0.09), G.drobny, 0.55, true);
    lamana(prostokat3([xp, 0.675, s * 0.67], [0, 0, 1], [0, 1, 0], 0.085, 0.15), G.detal, 0.8, true);
    // obrys przodu nadwozia (narożniki)
    lamana(gesto([[2.27, 0.4], [2.27, 0.8]], 0.2).map(([x, y]) => [x + 0.03, y, s * zB(x, y)]), G.kontur, 0.9);
  }
  lamana([[2.3, 0.8, -zB(2.27, 0.8)], [2.3, 0.8, zB(2.27, 0.8)]], G.linia, 0.8);
  // zderzaki: obrys, listwa gumowa; tablice z ramką i kreskami zamiast znaków (bez prawdziwych numerów)
  for (const [x, xt, yt, wt, ht] of [[2.35 + e, 2.364 + e, 0.41, 0.44, 0.13], [-2.39 - e, -2.326 - e, 0.69, 0.4, 0.14]]) {
    lamana(prostokat3([x, 0.41, 0], [0, 0, 1], [0, 1, 0], 1.62, 0.2), G.linia, 0.9, true);
    odc([x, 0.45, -0.8], [x, 0.45, 0.8], G.drobny, 0.55);
    lamana(prostokat3([xt, yt, 0], [0, 0, 1], [0, 1, 0], wt, ht), G.detal, 0.9, true);
    for (const z of [-0.14, -0.07, 0.0, 0.07, 0.14]) odc([xt, yt - ht * 0.22, z - 0.018], [xt, yt + ht * 0.22, z + 0.012], G.drobny, 0.6);
  }
  // tył: klapa bagażnika, światła z podziałem, zamek
  const xt = -2.31 - e;
  lamana([[xt, 0.62, -0.42], [xt, 0.62, 0.42], [xt + 0.01, 0.93, 0.6], [xt + 0.01, 0.93, -0.6], [xt, 0.62, -0.42]], G.linia, 0.75);
  for (const s of [1, -1]) {
    lamana(prostokat3([xt - 0.006, 0.7, s * 0.6], [0, 0, 1], [0, 1, 0], 0.28, 0.27), G.linia, 0.95, true);
    odc([xt - 0.007, 0.64, s * 0.46], [xt - 0.007, 0.64, s * 0.74], G.drobny, 0.6);
    for (const z of [0.53, 0.67]) odc([xt - 0.007, 0.65, s * z], [xt - 0.007, 0.84, s * z], G.drobny, 0.45);
    lamana(gesto([[-2.31, 0.4], [-2.3, 0.88]], 0.2).map(([x, y]) => [x - e, y, s * zB(x, y)]), G.kontur, 0.9);
  }
  odc([xt, 0.88, -0.05], [xt, 0.88, 0.05], G.detal, 0.8);
  for (const s of [1, -1]) lamana(gesto([[-1.52, 0], [-2.12, 0]], 0.3).map(([x]) => [x, 0.965, s * (zB(x, 0.95) - 0.08)]), G.drobny, 0.6);
  // szyba przednia i tylna: rama, wycieraczki, odblaski
  for (const [kraw] of [[przednia], [tylna]]) {
    const zd = zC(0, kraw[0][1]) - 0.07, zg = zC(0, kraw[1][1]) - 0.06;
    lamana([naSzybe(kraw, 0, -zd, 0.012), naSzybe(kraw, 0, zd, 0.012), naSzybe(kraw, 1, zg, 0.012), naSzybe(kraw, 1, -zg, 0.012)], G.linia, 0.9, true);
    odc(naSzybe(kraw, 0.35, -0.35, 0.013), naSzybe(kraw, 0.65, 0.0, 0.013), G.drobny, 0.4);
    odc(naSzybe(kraw, 0.3, 0.1, 0.013), naSzybe(kraw, 0.5, 0.3, 0.013), G.drobny, 0.35);
  }
  for (const z of [-0.5, 0.12]) odc(naSzybe(przednia, 0.04, z, 0.016), naSzybe(przednia, 0.32, z + 0.38, 0.016), G.detal, 0.8);
  odc(naSzybe(tylna, 0.06, 0.05, 0.016), naSzybe(tylna, 0.3, 0.3, 0.016), G.drobny, 0.7);
  // dach: obrys, lampa TAXI (skrzynka, podstawa, napis widać na teksturze)
  lamana([[0.08, 1.506, -0.6], [0.08, 1.506, 0.6], [-0.92, 1.516, 0.6], [-0.92, 1.516, -0.6]], G.drobny, 0.55, true);
  lampaTaxi(r, -0.42, 1.53); // lampaX, lampaY niżej
  for (const x of KOLA) for (const s of [1, -1]) rysujKolo(r, x, s * 0.73, R, 0.21, false);
  rysujCien(r, -2.25, 2.2, W - 0.01, KOLA.flatMap((x) => [[x, 0.73], [x, -0.73]]));

  return {
    model: 'crown', szybaPrzodX: 1.05, kreski: wzor.userData.kreskiSzkicu, kreskiDaleko: daleko(wzor.userData.kreskiSzkicu), lampaX: -0.42, lampaY: 1.53,
    czesci: [['nadwozie', scal([nad]), 'czerwien'], ['dach', dach, 'srebro'], ['szyba', scal(szyby), 'szyba'], ['zderzak', zderzak, 'plastik'],
      ['kratka', kratka, 'plastik'], ['lusterko', lusterko, 'plastik'], ['reflektor', reflektor, 'reflektor'], ['swiatlo-tyl', tyl, 'tyl'],
      ['kierunkowskaz', kierunek, 'pomaranczowe'], ['tablica', tablica, 'tablica'], ['naklejka', naklejka, 'zielen']],
    kola: KOLA.flatMap((x) => [[x, 0.73], [x, -0.73]]), geoKola: geoKola(R, 0.2, 0.21),
  };
}

// lampa TAXI na dachu: skrzynka 0,2 x 0,16 x 0,56 m z napisem przodem i tyłem, kreski skrzynki i podstawy
function lampaTaxi(r, x, y) {
  const { lamana, odc } = r;
  const a = 0.11, h = 0.16, z = 0.28;
  for (const xx of [x + a + 0.004, x - a - 0.004]) {
    lamana([[xx, y, -z], [xx, y, z], [xx, y + h, z - 0.02], [xx, y + h, -z + 0.02]], G.linia, 0.9, true);
    lamana([[xx, y + 0.025, -z + 0.03], [xx, y + 0.025, z - 0.03]], G.drobny, 0.5);
  }
  for (const s of [1, -1]) {
    odc([x + a, y + h, s * (z - 0.02)], [x - a, y + h, s * (z - 0.02)], G.detal, 0.8);
    odc([x + a, y, s * z], [x - a, y, s * z], G.detal, 0.7);
  }
}

// ================= Comfort Hybrid (JPN Taxi) =================
function zbudujHybryde() {
  const W = 0.84;
  const R = 0.31, KOLA = [1.38, -1.37];
  const PRZOD = [[2.13, 0.26], [2.18, 0.34], [2.2, 0.48], [2.2, 0.62], [2.16, 0.73], [2.08, 0.82], [1.9, 0.895], [1.65, 0.955], [1.42, 1.0]];
  const TYL = [[-2.05, 1.05], [-2.14, 1.02], [-2.19, 0.9], [-2.2, 0.6], [-2.18, 0.34], [-2.12, 0.26]];
  const profil = [...PRZOD, [-1.8, 1.04], ...TYL];
  // zaokrąglone: mocniej zwężony u góry i u dołu, narożniki w rzucie z góry okrągłe
  const fB = (x, y) => (1 - 0.05 * smooth(0.78, 1.04, y) - 0.05 * (1 - smooth(0.26, 0.45, y)))
    * (x > 1.75 ? 1 - 0.13 * ((x - 1.75) / 0.45) ** 2 : x < -1.85 ? 1 - 0.1 * ((-1.85 - x) / 0.35) ** 2 : 1);
  const zB = (x, y) => W * fB(x, y);
  const nad = bryla(ksztalt(profil, KOLA.map((x) => [x, R + 0.01, 0.39]), 0.27), W, 0.06, fB);
  // kabina: wysoka, czarne słupki (bryła w kolorze szyby, ciemniej), srebrny dach osobno
  const WC = 0.815;
  const KAB = [[1.44, 0.99], [0.62, 1.66], [0.48, 1.7], [-1.72, 1.71], [-1.96, 1.67], [-2.1, 1.5], [-2.15, 1.04]];
  const fC = (x, y) => (1 - 0.14 * Math.min(Math.max((y - 1.0) / 0.7, 0), 1)) * (x < -1.9 ? 1 - 0.08 * ((-1.9 - x) / 0.25) ** 2 : 1);
  const zC = (x, y) => WC * fC(x, y);
  const kab = bryla(ksztalt(KAB), WC, 0.05, fC);
  // dach: srebrna płyta nad kabiną (zaokrąglona), z podstawą lampy
  // płyta ok. 9 cm z nawisem nad kabiną: srebrny pas nad czarnymi szybami widać też z wysokości oczu (jak na zdjęciu)
  const DACH = [[0.62, 1.64], [0.5, 1.71], [0.42, 1.745], [-1.72, 1.755], [-1.94, 1.72], [-2.02, 1.64]];
  const dachG = bryla(ksztalt([...DACH, [0.62, 1.64]]), 0.725, 0.03, () => 1);
  const e = 0.006;
  // szyby: przednia (duża, stroma), drzwi przednie, drzwi przesuwne, ćwiartka, klapa
  const SZ = [
    [[1.3, 1.05], [0.62, 1.6], [0.3, 1.61], [0.3, 1.05]],
    [[0.17, 1.05], [0.17, 1.61], [-0.9, 1.62], [-0.9, 1.05]],
    [[-1.02, 1.05], [-1.02, 1.62], [-1.62, 1.62], [-1.86, 1.45], [-1.9, 1.06]],
  ];
  const szyby = [ton(kab, 0.42)]; // słupki ciemniejsze od szyb
  for (const s of [1, -1]) for (const pk of SZ) szyby.push(platBoku(pk, (x, y) => zC(x, y) + e, s));
  const przednia = [[1.39, 1.03], [0.66, 1.63]], tylna = [[-2.14, 1.12], [-2.08, 1.55]];
  const naSzybe = ([[x0, y0], [x1, y1]], u, z, d = 0.006) => {
    const nx = y1 - y0, ny = -(x1 - x0), l = Math.hypot(nx, ny), sg = x1 > x0 ? 1 : -1;
    return [x0 + (x1 - x0) * u - (sg * nx * d) / l, y0 + (y1 - y0) * u - (sg * ny * d) / l, z];
  };
  for (const [kraw, n] of [[przednia, [0.63, 0.77, 0]], [tylna, [-1, 0.1, 0]]]) {
    const zd = zC(kraw[0][0], kraw[0][1]) - 0.08, zg = zC(kraw[1][0], kraw[1][1]) - 0.07;
    szyby.push(plat4(naSzybe(kraw, 0, -zd), naSzybe(kraw, 0, zd), naSzybe(kraw, 1, zg), naSzybe(kraw, 1, -zg), n));
  }
  const dach = scal([dachG, pudlo(0.3, 0.03, 0.46, [-0.55, 1.765, 0])]);
  // zderzaki: dolna część przodu i tyłu (ciemny plastik), wielka kratka w kształcie trapezu, lusterka przy szybie
  const zderzak = scal([
    pudlo(0.08, 0.12, 1.4, [2.15, 0.3, 0]), pudlo(0.1, 0.14, 1.5, [-2.16, 0.31, 0]),
    ...[1, -1].map((s) => pudlo(0.5, 0.06, 0.04, [-1.75, 0.3, s * 0.79])),
  ]);
  const kratkaG = scal([plat4([2.2 + e, 0.33, -0.42], [2.2 + e, 0.33, 0.42], [2.208 + e, 0.56, 0.5], [2.208 + e, 0.56, -0.5], [1, 0, 0]),
    plat4([2.19 + e, 0.66, -0.28], [2.19 + e, 0.66, 0.28], [2.168 + e, 0.715, 0.3], [2.168 + e, 0.715, -0.3], [1, 0.5, 0])]);
  const lusterko = scal([1, -1].flatMap((s) => [pudlo(0.12, 0.05, 0.1, [1.3, 1.05, s * 0.85]), pudlo(0.1, 0.12, 0.17, [1.28, 1.13, s * 0.93])]));
  const ref = [];
  for (const s of [1, -1]) {
    const g = new THREE.CylinderGeometry(0.085, 0.085, 0.03, 14);
    g.rotateZ(Math.PI / 2);
    g.scale(1, 1, 1.35);
    g.rotateZ(0.35); // przód reflektora lekko ku górze, jak przód auta
    g.translate(2.165, 0.725, s * 0.55);
    ref.push(g);
  }
  const reflektor = scal(ref);
  const tyl = scal([1, -1].map((s) => pudlo(0.04, 0.46, 0.08, [-2.16, 1.03, s * 0.7])));
  const kierunek = scal([1, -1].flatMap((s) => [pudlo(0.03, 0.05, 0.16, [2.17, 0.58, s * 0.6]), pudlo(0.03, 0.08, 0.16, [-2.205, 0.45, s * 0.62])]));
  const tablica = scal([pudlo(0.015, 0.12, 0.42, [2.212, 0.4, 0]), pudlo(0.015, 0.13, 0.4, [-2.21, 0.62, 0], [1, 0.82, 0.25])]);
  const naklejka = scal([1, -1].flatMap((s) => [
    platBoku(kolko(0.72, 0.74, 0.075), (x, y) => zB(x, y) + 0.008, s),
    platBoku(prostokatZaokr(-0.45, 0.7, 0.46, 0.1, 0.04), (x, y) => zB(x, y) + 0.008, s),
  ]));

  // --- rysunek ---
  const wzor = { userData: {} };
  const r = rysunek(wzor);
  const { odc, lamana, okrag } = r;
  const bokB = (pkt, s, d = e) => gesto(pkt, 0.4).map(([x, y]) => [x, y, s * (zB(x, y) + d)]);
  const bokC = (pkt, s, d = e) => gesto(pkt, 0.4).map(([x, y]) => [x, y, s * (zC(x, y) + d)]);
  for (const s of [1, -1]) {
    lamana(bokB(PRZOD, s), G.kontur, 0.95);
    lamana(bokB([[1.42, 1.0], [-1.8, 1.04], [-2.05, 1.05]], s), G.kontur, 0.95);
    lamana(bokB(TYL, s), G.kontur, 0.95);
    for (const [a, b] of [[-2.12, -1.76], [-0.98, 0.99], [1.77, 2.13]]) lamana(bokB([[a, 0.28], [b, 0.28]], s), G.linia, 0.85);
    for (const x of KOLA) okrag([x, R + 0.01, s * (zB(x, 0.5) + e)], 0.41, [1, 0, 0], [0, 1, 0], 12, G.linia, 0.85, -0.1, Math.PI + 0.2);
    // przetłoczenie (łuk nad tylnym kołem w górę ku tyłowi), próg
    lamana(bokB([[1.9, 0.82], [0.9, 0.84], [-0.9, 0.86], [-1.9, 0.9]], s), G.drobny, 0.55);
    lamana(bokB([[0.99, 0.4], [-0.98, 0.4]], s), G.drobny, 0.55);
    // drzwi przednie i przesuwne (szczeliny), szyna drzwi przesuwnych pod szybą ćwiartki, klamki
    lamana(bokB([[1.3, 0.3], [1.36, 0.7], [1.42, 1.0]], s), G.linia, 0.8);
    lamana(bokB([[0.24, 0.3], [0.24, 1.02]], s), G.linia, 0.85);
    lamana(bokB([[-0.98, 0.3], [-0.96, 1.03]], s), G.linia, 0.85);
    lamana(bokB([[-0.96, 0.98], [-1.95, 0.99]], s, 0.012), G.detal, 0.85);
    for (const x of [0.4, -0.86]) lamana(bokB([[x, 0.86], [x + (x > 0 ? 0.15 : 0.04), 0.86], [x + (x > 0 ? 0.15 : 0.04), 0.9], [x, 0.9], [x, 0.86]], s, 0.012), G.drobny, 0.85);
    okrag([-1.75, 0.78, s * (zB(-1.75, 0.78) + e)], 0.07, [1, 0, 0], [0, 1, 0], 10, G.drobny, 0.7);
    // szyby: obrys, słupki czarne (gęste kreski), odblaski
    for (const pk of SZ) lamana(bokC([...pk, pk[0]], s, e + 0.002), G.linia, 0.9);
    for (const [x0, x1] of [[0.3, 0.17], [-0.9, -1.02]]) for (let x = x1 + 0.02; x < x0; x += 0.05) lamana(bokC([[x, 1.05], [x, 1.61]], s), G.drobny, 0.55);
    for (const [a, b] of [[[0.9, 1.15], [1.05, 1.32]], [[-0.2, 1.1], [0.05, 1.4]], [[-1.3, 1.1], [-1.1, 1.4]]]) lamana(bokC([a, b], s, e + 0.003), G.drobny, 0.4);
    lamana(bokC([[1.44, 0.99], [0.62, 1.66], [0.48, 1.7], [-1.72, 1.71], [-1.96, 1.67], [-2.1, 1.5], [-2.15, 1.04]], s), G.kontur, 0.95);
    // naklejki
    lamana(bokB([...kolko(0.72, 0.74, 0.075), [0.795, 0.74]], s, 0.012), G.drobny, 0.8);
    okrag([0.72, 0.74, s * (zB(0.72, 0.74) + 0.012)], 0.045, [1, 0, 0], [0, 1, 0], 8, G.drobny, 0.5);
    lamana(bokB([...prostokatZaokr(-0.45, 0.7, 0.46, 0.1, 0.04), [-0.22, 0.715]], s, 0.012), G.drobny, 0.8);
    lamana(bokB([[-0.62, 0.7], [-0.28, 0.7]], s, 0.012), G.drobny, 0.5);
    // lusterko przy szybie
    lamana(prostokat3([1.34, 1.13, s * 0.94], [0, 1, 0], [0, 0, 1], 0.12, 0.17), G.detal, 0.85, true);
    odc([1.3, 1.05, s * 0.8], [1.3, 1.07, s * 0.88], G.detal, 0.8);
  }
  // przód: krótka maska opadająca ku przodowi (szczeliny), owalne reflektory, wąska kratka między nimi,
  // wielka kratka w zderzaku z siatką plastrów, tablica
  for (const s of [1, -1]) {
    lamana(gesto([[2.06, 0.83], [1.9, 0.9], [1.65, 0.96], [1.45, 1.0]], 0.15).map(([x, y]) => [x, y + 0.008, s * (zB(x, y) - 0.12)]), G.linia, 0.8);
    okrag([2.19, 0.73, s * 0.55], 0.09, [-0.34, 0.94, 0], [0, 0, 1.35], 14, G.linia, 0.95);
    okrag([2.192, 0.73, s * 0.55], 0.045, [-0.34, 0.94, 0], [0, 0, 1.35], 10, G.drobny, 0.6);
    lamana(gesto([[2.2, 0.36], [2.2, 0.64], [2.12, 0.78]], 0.12).map(([x, y]) => [x + e, y, s * zB(x, y)]), G.kontur, 0.9);
    lamana(prostokat3([2.172 + e, 0.58, s * 0.6], [0, 0, 1], [0, 1, 0], 0.16, 0.05), G.drobny, 0.7, true);
  }
  lamana([[2.2 + 2 * e, 0.33, -0.42], [2.2 + 2 * e, 0.33, 0.42], [2.208 + 2 * e, 0.56, 0.5], [2.208 + 2 * e, 0.56, -0.5]], G.linia, 0.95, true);
  for (let rz = 0; rz < 4; rz++) for (let z = -0.42 + (rz % 2 ? 0 : 0.04); z < 0.42; z += 0.08) { // plastry, co drugi rząd przesunięty
    const y = 0.37 + rz * 0.045;
    const zz = z * (1 + (y - 0.33) * 0.8);
    lamana([[2.21 + 2 * e, y, zz], [2.21 + 2 * e, y + 0.02, zz + 0.02], [2.21 + 2 * e, y, zz + 0.04]], G.drobny, 0.55);
  }
  lamana([[2.19 + 2 * e, 0.66, -0.28], [2.19 + 2 * e, 0.66, 0.28], [2.168 + 2 * e, 0.715, 0.3], [2.168 + 2 * e, 0.715, -0.3]], G.detal, 0.85, true);
  odc([2.18 + 2 * e, 0.688, -0.27], [2.18 + 2 * e, 0.688, 0.27], G.drobny, 0.6);
  odc([2.2 + e, 0.62, -0.62], [2.2 + e, 0.62, 0.62], G.drobny, 0.55);
  for (const [xt, yt, wt, ht] of [[2.222 + e, 0.4, 0.42, 0.12], [-2.22 - e, 0.62, 0.4, 0.13]]) {
    lamana(prostokat3([xt, yt, 0], [0, 0, 1], [0, 1, 0], wt, ht), G.detal, 0.9, true);
    for (const z of [-0.14, -0.07, 0.0, 0.07, 0.14]) odc([xt, yt - ht * 0.22, z - 0.018], [xt, yt + ht * 0.22, z + 0.012], G.drobny, 0.6);
  }
  // tył: klapa (szczeliny), pionowe światła przy słupkach, zderzak, wycieraczka tylnej szyby
  const xt = -2.19 - e;
  lamana([[xt, 0.48, -0.62], [xt, 0.48, 0.62], [-2.15 - e, 1.06, 0.66], [-2.15 - e, 1.06, -0.66], [xt, 0.48, -0.62]], G.linia, 0.75);
  for (const s of [1, -1]) {
    lamana(prostokat3([-2.18 - e, 1.03, s * 0.7], [0, 0, 1], [0, 1, 0], 0.08, 0.46), G.linia, 0.95, true);
    for (const y of [0.9, 1.15]) odc([-2.181 - e, y, s * 0.66], [-2.181 - e, y, s * 0.74], G.drobny, 0.55);
    lamana(gesto([[-2.2, 0.36], [-2.19, 0.9], [-2.14, 1.02]], 0.15).map(([x, y]) => [x - e, y, s * zB(x, y)]), G.kontur, 0.9);
    lamana(prostokat3([-2.205 - 2 * e, 0.45, s * 0.62], [0, 0, 1], [0, 1, 0], 0.16, 0.08), G.drobny, 0.7, true);
  }
  lamana(prostokat3([-2.21 - 2 * e, 0.31, 0], [0, 0, 1], [0, 1, 0], 1.5, 0.14), G.linia, 0.85, true);
  odc([xt, 0.8, -0.06], [xt, 0.8, 0.06], G.detal, 0.8);
  // szyby przednia i tylna: rama, wycieraczki, odblaski
  for (const kraw of [przednia, tylna]) {
    const zd = zC(kraw[0][0], kraw[0][1]) - 0.08, zg = zC(kraw[1][0], kraw[1][1]) - 0.07;
    lamana([naSzybe(kraw, 0, -zd, 0.012), naSzybe(kraw, 0, zd, 0.012), naSzybe(kraw, 1, zg, 0.012), naSzybe(kraw, 1, -zg, 0.012)], G.linia, 0.9, true);
    odc(naSzybe(kraw, 0.35, -0.3, 0.013), naSzybe(kraw, 0.62, 0.05, 0.013), G.drobny, 0.4);
  }
  for (const z of [-0.55, 0.08]) odc(naSzybe(przednia, 0.03, z, 0.016), naSzybe(przednia, 0.3, z + 0.42, 0.016), G.detal, 0.8);
  odc(naSzybe(tylna, 0.08, 0.0, 0.016), naSzybe(tylna, 0.45, 0.3, 0.016), G.drobny, 0.7);
  // dach srebrny: obrys płyty, lampa TAXI
  for (const s of [1, -1]) {
    lamana(gesto(DACH, 0.25).map(([x, y]) => [x, y + 0.004, s * 0.731]), G.linia, 0.85);
    lamana(gesto([[0.6, 1.645], [-2.0, 1.645]], 0.3).map(([x, y]) => [x, y, s * 0.731]), G.linia, 0.85); // dolna krawędź pasa
  }
  for (const x of [0.62 + 0.006, -2.02 - 0.006]) lamana([[x, 1.645, -0.7], [x, 1.645, 0.7]], G.linia, 0.8);
  lamana([[0.42, 1.752, -0.62], [0.42, 1.752, 0.62], [-1.72, 1.762, 0.62], [-1.72, 1.762, -0.62]], G.drobny, 0.5, true);
  lampaTaxi(r, -0.55, 1.78); // lampaX, lampaY niżej
  for (const x of KOLA) for (const s of [1, -1]) rysujKolo(r, x, s * 0.72, R, 0.2, true);
  rysujCien(r, -2.14, 2.14, W - 0.01, KOLA.flatMap((x) => [[x, 0.72], [x, -0.72]]));

  return {
    model: 'hybryda', szybaPrzodX: 1.42, kreski: wzor.userData.kreskiSzkicu, kreskiDaleko: daleko(wzor.userData.kreskiSzkicu), lampaX: -0.55, lampaY: 1.78,
    czesci: [['nadwozie', scal([nad]), 'czerwien'], ['dach', dach, 'srebro'], ['szyba', scal(szyby), 'szyba'], ['zderzak', zderzak, 'plastik'],
      ['kratka', kratkaG, 'plastik'], ['lusterko', lusterko, 'plastik'], ['reflektor', reflektor, 'reflektor'], ['swiatlo-tyl', tyl, 'tyl'],
      ['kierunkowskaz', kierunek, 'pomaranczowe'], ['tablica', tablica, 'tablica'], ['naklejka', naklejka, 'zielen']],
    kola: KOLA.flatMap((x) => [[x, 0.72], [x, -0.72]]), geoKola: geoKola(R, 0.19, 0.2),
  };
}

// lampa TAXI: skrzynka z UV tak, że napis jest tylko z przodu i z tyłu (ściany +x i -x), reszta z pustej części
let LAMPA = null;
function geoLampy() {
  if (LAMPA) return LAMPA;
  const g = new THREE.BoxGeometry(0.22, 0.16, 0.56);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const sciana = Math.floor(i / 4); // 0: +x, 1: -x, 2: +y, 3: -y, 4: +z, 5: -z
    if (sciana <= 1) uv.setXY(i, uv.getX(i), 0.45 + uv.getY(i) * 0.55);
    else uv.setXY(i, 0.5, 0.15);
  }
  LAMPA = g;
  return g;
}

const MODELE = {};
/**
 * Dodaje taksówkę do grupy: model 'crown' (Crown Comfort) albo 'hybryda' (Comfort Hybrid), w (x, z) na jezdni,
 * obrót wokół pionu (0: przodem na wschód, +x). daleko: uproszczony rysunek (taksówka daleko od kamery startowej).
 */
export function taksowka(grupa, [x, z], obrot = 0, model = 'crown', { daleko = false } = {}) {
  const t0 = performance.now();
  const M = materialy();
  const d = (MODELE[model] ??= model === 'hybryda' ? zbudujHybryde() : zbudujCrown());
  const t = new THREE.Group();
  t.name = 'taksowka'; // szkic.js rozpoznaje po nazwie: kolory i światła zostają w szkicu
  t.userData.model = d.model;
  t.userData.szybaPrzodX = d.szybaPrzodX;
  for (const [nazwa, geo, mat] of d.czesci) {
    const m = new THREE.Mesh(geo, M[mat]);
    m.name = nazwa;
    t.add(m);
  }
  const lampa = new THREE.Mesh(geoLampy(), M.kogut);
  lampa.name = 'kogut';
  lampa.position.set(d.lampaX, d.lampaY + 0.08, 0);
  t.add(lampa);
  for (const [kx, kz] of d.kola) {
    const k = new THREE.Mesh(d.geoKola, M.kolo);
    k.name = 'kolo';
    k.position.set(kx, 0, kz);
    t.add(k);
  }
  t.userData.kreskiSzkicu = daleko ? d.kreskiDaleko : d.kreski; // wspólne tablice modelu (tylko do odczytu)
  t.userData.daleko = daleko;
  t.position.set(x, 0, z);
  t.rotation.y = obrot;
  grupa.add(t);
  CZAS_TAKSOWEK.ms += performance.now() - t0;
  return t;
}

// ---------- światła (zgłoszenie #62) ----------
// Świecące nakładki na reflektory, tylne światła i lampę TAXI: poza szkicem (userData.bezSzkicu, src/szkic.js), nocą
// i o zmierzchu ponad progiem poświaty (0,85, src/main.js), w dzień schowane (widać zwykłe części auta w szkicu). Ta sama
// geometria co część auta, przesunięta ku kamerze w buforze głębi (polygonOffset), więc zakrywa ją bez migotania.
// Ile świecą: światła witryn z src/motyw.js (paleta().swiatla: 0 dzień .. 1 noc; o zmierzchu zapalają się wcześnie).
const KOLORY_SWIATEL = { reflektor: new THREE.Color(1.0, 0.94, 0.8), tyl: new THREE.Color(1.0, 0.06, 0.05), kogut: new THREE.Color(1.0, 0.93, 0.8) };
// gdy świeci, zawsze ponad progiem poświaty: reflektory i tylne 1 .. 1,9, lampa TAXI 1 .. 1,35 (czerwony napis zostaje czytelny)
const jasnoscSwiatla = (s, rodzaj) => rodzaj === 'kogut' ? 1.0 + 0.35 * s : 1.0 + 0.9 * s;
const SWIECI_OD = 0.02; // światła witryn, od których zapalają się światła taksówek
const matSwiatla = (kolor, map = null) => new THREE.MeshBasicMaterial({ color: kolor.clone(), map, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
const nakladka = (geo, mat) => {
  const m = new THREE.Mesh(geo, mat);
  Object.assign(m.userData, { bezSzkicu: true, bezOdbicia: true, swiatloTaksowki: true });
  m.raycast = () => {};
  return m;
};
const ustawMaterial = (m, rodzaj, s) => m.color.copy(KOLORY_SWIATEL[rodzaj]).multiplyScalar(jasnoscSwiatla(s, rodzaj));
const jasnoscMaterialu = (m) => Math.max(m.color.r, m.color.g, m.color.b);

/**
 * Światła jadącej taksówki (src/jazda.js): grupa nakładek na reflektory, tylne światła i lampę TAXI w układzie auta
 * (jazda.js stawia ją razem z autem; osobno, bo taksówka ma najwyżej 16 siatek). ustaw(s): ile świecą (0 zgaszone);
 * stan(): jasność każdego rodzaju (0, gdy zgaszone).
 */
export function swiatlaTaksowki(t) {
  const M = materialy();
  const mats = { reflektor: matSwiatla(KOLORY_SWIATEL.reflektor), tyl: matSwiatla(KOLORY_SWIATEL.tyl), kogut: matSwiatla(KOLORY_SWIATEL.kogut, M.kogut.map) };
  const grupa = new THREE.Group();
  grupa.name = 'swiatla-jazdy';
  const RODZAJ = { reflektor: 'reflektor', 'swiatlo-tyl': 'tyl', kogut: 'kogut' };
  for (const c of t.children) {
    const rodzaj = RODZAJ[c.name];
    if (!rodzaj) continue;
    const n = nakladka(c.geometry, mats[rodzaj]);
    n.name = c.name + '-swiatlo';
    n.position.copy(c.position);
    n.rotation.copy(c.rotation);
    grupa.add(n);
  }
  let swieci = false;
  return {
    grupa,
    ustaw(s) {
      swieci = s > SWIECI_OD;
      grupa.visible = swieci;
      for (const [rodzaj, m] of Object.entries(mats)) ustawMaterial(m, rodzaj, s);
    },
    stan: () => ({ reflektory: swieci ? jasnoscMaterialu(mats.reflektor) : 0, tylne: swieci ? jasnoscMaterialu(mats.tyl) : 0, kogut: swieci ? jasnoscMaterialu(mats.kogut) : 0 }),
  };
}

/**
 * Lampy TAXI stojących taksówek (#62: nocą i o zmierzchu świecą, reflektory zgaszone): jedna siatka na wszystkie
 * (InstancedMesh, jedno wywołanie rysowania) w tej samej grupie co taksówki (ich macierze względem niej).
 */
export function kogutySwiatlo(taksowki) {
  const mat = matSwiatla(KOLORY_SWIATEL.kogut, materialy().kogut.map);
  const im = new THREE.InstancedMesh(geoLampy(), mat, taksowki.length);
  Object.assign(im.userData, { bezSzkicu: true, bezOdbicia: true, swiatloTaksowki: true });
  im.raycast = () => {};
  im.name = 'koguty-swiatlo';
  const mx = new THREE.Matrix4();
  taksowki.forEach((t, i) => {
    const l = t.getObjectByName('kogut');
    t.updateMatrix();
    l.updateMatrix();
    im.setMatrixAt(i, mx.multiplyMatrices(t.matrix, l.matrix));
  });
  im.computeBoundingSphere();
  const ustaw = (p) => {
    const s = p.swiatla ?? 0;
    im.visible = s > SWIECI_OD;
    ustawMaterial(mat, 'kogut', s);
  };
  ustaw(paleta());
  naZmiane(ustaw);
  return im;
}
