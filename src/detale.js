// Warstwa detali szkicu (próbka, zgłoszenie #20): narożnik startowy (Cheung Hing House z AKITARA, REDACT i DROKMO)
// i najbliższe fasady narysowane gęsto, jak u rysownika, który dopracował pierwszy plan: okna z ramą i podziałem szyb,
// parapety, kraty w oknach, klimatyzatory na wspornikach, suszarki z praniem, rury spustowe, balkony, wsporniki
// szyldów, kable, rusztowanie z bambusa, na dachach zbiorniki na wodę i anteny, krótkie kreskowanie cienia pod
// wszystkim, co wystaje ze ściany.
// Wszystko to kreski (te same wstęgi co kontury w szkic.js, z najmniejszą grubością ok. 1,3 piksela, żeby z kadru
// startowego nie gasły) i trochę brył na papierze (klimatyzatory, płyty balkonów, zbiorniki), które zasłaniają kreski
// za sobą. Położenie bierzemy z prawdziwych ścian modeli (promień ze strony ulicy), więc detal leży na fasadzie.
// Na resztę makiety (zgłoszenie #26) ten sam detal rozlewa Rozlewanie niżej: fasady wykryte ze ścian modeli, część
// widoczna z punktu startowego, poziom detalu zależny od odległości, praca po kawałku po pierwszej klatce.
import * as THREE from 'three';

// Prostokąt (x, z) próbki narożnika: wsporniki szyldów i test_detale.mjs. Shader ściany (szkic.js) bierze już mapę
// detali (MapaDetali niżej), gdzie nie rysuje ogólnych okien.
export const STREFA_DETALI = { x: [-31, -8.2], z: [-11.5, 39.5] };
// Kierunek do światła rysownika: z południowego wschodu i z góry. Ściany od Portland Street (+x) w świetle, od
// Changsha Street (-z, ta z AKITARA) w cieniu: dwie strony narożnika różnią się w kadrze startowym.
export const SWIATLO = new THREE.Vector3(0.62, 0.62, 0.48).normalize();

// Fasady próbki: siatka modelu, linia fasady (x, z) od narożnika, normalna na zewnątrz, od jakiej wysokości są
// piętra (niżej parter z modelu), dodatki.
const FASADY = [
  { siatka: 'rog', od: [-9.3, 4.95], do: [-9.6, 17.7], n: [1, 0], dol: 4.6 },
  { siatka: 'rog', od: [-9.4, 4.95], do: [-29.4, 4.2], n: [0, -1], dol: 4.6, dach: true },
  { siatka: 'portland_bud', od: [-9.6, 18.1], do: [-10.1, 38.5], n: [1, 0], dol: 4.6, balkony: true, dach: true, rusztowanie: [28.6, 35.6] },
  { siatka: 'polnoc', od: [-9.0, -9.9], do: [-29.2, -10.6], n: [0, 1], dol: 4.6, dach: true },
];
const PIETRO = 3.05; // jak linie pięter w shaderze ściany (szkic.js)
const PIETRO0 = 3.2;
const UP = new THREE.Vector3(0, 1, 0);

/** Rysownik: lista kresek (format geometriaKresek z szkic.js) i bryły na papierze w jednej siatce. */
export class Rysunek {
  constructor(los) {
    this.los = los;
    // poziom detalu: 0 pełny (blisko, jak w próbce), 1 średni (bez rzeczy węższych niż 2-3 piksele), 2 daleki (same
    // obrysy); ustawiany dla każdego okna z odległości od punktu startowego kamery (LOD_PELNY, LOD_SREDNI)
    this.lod = 0;
    this.kreski = [];
    this.licz = { narysowane: 0 }; // wszystkie kreski od początku (do testu, że żadna nie przepada między paczkami)
    this.poz = [];
    this.ind = [];
  }
  // kreska od a do b z krótkim przedłużeniem na końcach (ręka rysownika); g: grubość (m), j: jasność 0..1
  k(a, b, g = 0.018, j = 0.75) {
    const d = new THREE.Vector3().subVectors(b, a);
    const dl = d.length();
    if (dl < 1e-3) return;
    d.divideScalar(dl);
    const e = Math.min(0.05, 0.12 * dl);
    this.licz.narysowane++;
    this.kreski.push({ a: a.clone().addScaledVector(d, -e * this.los()), b: b.clone().addScaledVector(d, e * this.los()), grubosc: g, jasnosc: j, zawsze: 2 });
  }
  lamana(pkt, g, j, zamknieta = false) {
    for (let i = 0; i + 1 < pkt.length; i++) this.k(pkt[i], pkt[i + 1], g, j);
    if (zamknieta) this.k(pkt[pkt.length - 1], pkt[0], g, j);
  }
  // krzywa f(s), s od 0 do 1, n odcinków
  krzywa(f, n, g, j) {
    const pkt = [];
    for (let i = 0; i <= n; i++) pkt.push(f(i / n));
    this.licz.narysowane += Math.max(n, 0);
    for (let i = 0; i < n; i++) this.kreski.push({ a: pkt[i], b: pkt[i + 1], grubosc: g, jasnosc: j, zawsze: 2 });
  }
  // czworokąt na papierze (dwa trójkąty, obie strony)
  czworokat(a, b, c, d) {
    const i = this.poz.length / 3;
    for (const p of [a, b, c, d]) this.poz.push(p.x, p.y, p.z);
    this.ind.push(i, i + 1, i + 2, i, i + 2, i + 3, i, i + 2, i + 1, i, i + 3, i + 2);
  }
  // prostopadłościan na papierze z konturem: f(u, v, d) to punkt w układzie fasady
  pudlo(f, [u0, u1], [v0, v1], [d0, d1], g = 0.02, j = 0.8) {
    const P = (a, b, c) => f(a ? u1 : u0, b ? v1 : v0, c ? d1 : d0);
    const r = [];
    for (let i = 0; i < 8; i++) r.push(P(i & 1, i & 2, i & 4));
    const sciany = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]];
    for (const [a, b, c, d] of sciany) this.czworokat(r[a], r[b], r[c], r[d]);
    for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) this.k(r[a], r[b], g, j);
  }
  // płaski kształt (wielokąt w układzie fasady) wypełniony papierem, z konturem
  plat(f, pkt2, g, j) {
    const pkt = pkt2.map(([a, b, c]) => f(a, b, c));
    const kontur = pkt2.map(([a, b]) => new THREE.Vector2(a, b));
    const tr = THREE.ShapeUtils.triangulateShape(kontur, []);
    const i0 = this.poz.length / 3;
    for (const p of pkt) this.poz.push(p.x, p.y, p.z);
    for (const [a, b, c] of tr) this.ind.push(i0 + a, i0 + b, i0 + c, i0 + a, i0 + c, i0 + b);
    this.lamana(pkt, g, j, true);
  }
  // kreskowanie cienia: równoległe krótkie kreski po skosie w prostokącie [u0, u1] x [v0, v1] na ścianie
  cien(f, [u0, u1], [v0, v1], krok = 0.09, j = 0.42) {
    if (this.lod > 0) return; // z daleka kreskowanie pod rzeczami zlewa się w szarą plamę
    const h = v1 - v0;
    for (let u = u0 - h; u < u1; u += krok) {
      // odcinek prostej u + s, v0 + s przycięty do prostokąta
      const sa = Math.max(0, u0 - u), sb = Math.min(h, u1 - u);
      if (sb - sa < 0.04) continue;
      this.k(f(u + sa, v0 + sa, 0.012), f(u + sb, v0 + sb, 0.012), 0.012, j * (0.7 + 0.3 * this.los()));
    }
  }
  siatka(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.poz, 3));
    g.setIndex(this.ind);
    const m = new THREE.Mesh(g, material);
    m.name = 'detale-papier';
    return m;
  }
}

// --- elementy fasady; f(u, v, d): u wzdłuż fasady (m), v w górę od linii piętra, d od ściany na zewnątrz ---

export function okno(R, f, ile, typ, w, s, h) {
  const r = R.los;
  const u0 = -w / 2, u1 = w / 2, v0 = s, v1 = s + h;
  const p = (u, v, d = 0.015) => f(u, v, d);
  // rama zewnętrzna i wewnętrzna (grubość ramy 6 cm)
  R.lamana([p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)], 0.022, 0.9, true);
  const q = 0.06;
  if (R.lod === 2) {
    // daleko: obrys, jeden podział i parapet
    if (typ === 'waskie') R.k(p(u0, v0 + h * 0.55), p(u1, v0 + h * 0.55), 0.016, 0.75);
    else R.k(p(0, v0), p(0, v1), 0.016, 0.75);
    R.k(p(u0 - 0.1, v0 - 0.03, 0.13), p(u1 + 0.1, v0 - 0.03, 0.13), 0.016, 0.85);
    ile.szyby += typ === 'waskie' ? 1 : 2;
    ile.okna++;
    return;
  }
  if (R.lod === 0) R.lamana([p(u0 + q, v0 + q), p(u1 - q, v0 + q), p(u1 - q, v1 - q), p(u0 + q, v1 - q)], 0.014, 0.6, true);
  // podział szyb
  const szyby = [];
  if (typ === 'przesuwne') {
    const n = 3;
    for (let i = 1; i < n; i++) { const u = u0 + q + ((w - 2 * q) * i) / n; R.k(p(u, v0 + q), p(u, v1 - q), 0.016, 0.75); }
    for (let i = 0; i < n; i++) szyby.push([u0 + q + ((w - 2 * q) * i) / n, v0 + q, u0 + q + ((w - 2 * q) * (i + 1)) / n, v1 - q]);
    // górny pas uchylny
    const vt = v1 - 0.38;
    R.k(p(u0 + q, vt), p(u1 - q, vt), 0.016, 0.75);
  } else if (typ === 'waskie') {
    const vt = v0 + h * 0.55;
    R.k(p(u0 + q, vt), p(u1 - q, vt), 0.016, 0.75);
    // żaluzja wentylacyjna nad poprzeczką
    for (let v = vt + 0.07; v < v1 - q - 0.03; v += R.lod ? 0.14 : 0.07) R.k(p(u0 + q + 0.02, v), p(u1 - q - 0.02, v), 0.011, 0.5);
    szyby.push([u0 + q, v0 + q, u1 - q, vt]);
  } else {
    // cztery skrzydła: słupek i ślemię, w górnych dwóch jeszcze szprosy
    const vt = v0 + h * 0.64;
    R.k(p(0, v0 + q), p(0, v1 - q), 0.016, 0.8);
    R.k(p(u0 + q, vt), p(u1 - q, vt), 0.016, 0.8);
    if (R.lod === 0) for (const uu of [u0 / 2, u1 / 2]) R.k(p(uu, vt), p(uu, v1 - q), 0.011, 0.5);
    szyby.push([u0 + q, v0 + q, 0, vt], [0, v0 + q, u1 - q, vt], [u0 + q, vt, 0, v1 - q], [0, vt, u1 - q, v1 - q]);
  }
  ile.szyby += szyby.length;
  // odblask szyby: dwie krótkie równoległe kreski po skosie; w niektórych zasłona
  for (const [a, b, c, d] of R.lod ? [] : szyby) {
    const x = r();
    if (x < 0.4) {
      const du = (c - a) * 0.35, dv = (d - b) * 0.3;
      const ua = a + (c - a) * (0.2 + 0.3 * r()), va = b + (d - b) * 0.25;
      R.k(p(ua, va), p(ua + du, va + dv), 0.01, 0.4);
      R.k(p(ua + 0.06, va), p(ua + 0.06 + du * 0.6, va + dv * 0.6), 0.01, 0.35);
    } else if (x > 0.78 && d - b > 0.5) {
      // zasłona zebrana do boku: trzy faliste pionowe kreski i opaska
      const bok = r() < 0.5 ? a + 0.04 : c - 0.04, kier = bok < (a + c) / 2 ? 1 : -1;
      for (let i = 0; i < 3; i++) {
        const uu = bok + kier * (0.03 + i * 0.045);
        R.krzywa((t) => p(uu + kier * 0.025 * Math.sin(t * 9 + i) - kier * 0.03 * Math.sin(t * Math.PI) * (t > 0.55 ? 1 : 0), d - 0.02 - t * (d - b - 0.05)), 5, 0.01, 0.45);
      }
    }
  }
  // parapet (wystaje 12 cm) i nadproże
  R.lamana([p(u0 - 0.1, v0 - 0.03), p(u0 - 0.1, v0 - 0.03, 0.13), p(u1 + 0.1, v0 - 0.03, 0.13), p(u1 + 0.1, v0 - 0.03)], 0.016, 0.85);
  if (R.lod === 0) R.k(p(u0 - 0.1, v0 - 0.1, 0.13), p(u1 + 0.1, v0 - 0.1, 0.13), 0.013, 0.6);
  R.k(p(u0 - 0.06, v1 + 0.12), p(u1 + 0.06, v1 + 0.12), 0.013, 0.55);
  // cień pod parapetem
  R.cien(f, [u0 - 0.05, u1 + 0.05], [v0 - 0.32, v0 - 0.1], 0.1, 0.35);
  ile.okna++;
}

// krata (klatka) przed oknem, 32 cm od ściany, z daszkiem
export function krata(R, f, ile, w, s, h) {
  const g = 0.32, u0 = -w / 2 - 0.08, u1 = w / 2 + 0.08, v0 = s - 0.06, v1 = s + h + 0.06;
  const p = (u, v, d) => f(u, v, d);
  R.lamana([p(u0, v0, g), p(u1, v0, g), p(u1, v1, g), p(u0, v1, g)], 0.018, 0.85, true);
  for (const [u, v] of [[u0, v0], [u1, v0], [u0, v1], [u1, v1]]) R.k(p(u, v, 0.02), p(u, v, g), 0.014, 0.7);
  // pręty co 11 cm (dalej rzadziej, żeby nie zlały się w plamę), dwie poprzeczki
  const krokPretow = [0.11, 0.17, 0.26][R.lod];
  for (let u = u0 + krokPretow; u < u1 - 0.05; u += krokPretow) R.k(p(u, v0, g), p(u, v1, g), 0.011, 0.6);
  for (const t of R.lod === 2 ? [0.5] : [0.33, 0.66]) R.k(p(u0, v0 + (v1 - v0) * t, g), p(u1, v0 + (v1 - v0) * t, g), 0.013, 0.7);
  if (R.lod === 0) for (const u of [u0, u1]) for (const d of [0.12, 0.22]) R.k(p(u, v0, d), p(u, v1, d), 0.01, 0.5);
  // daszek z blachy nad kratą
  R.lamana([p(u0 - 0.05, v1 + 0.22, 0.02), p(u0 - 0.05, v1 + 0.02, g + 0.08), p(u1 + 0.05, v1 + 0.02, g + 0.08), p(u1 + 0.05, v1 + 0.22, 0.02)], 0.016, 0.8);
  if (R.lod < 2) for (let u = u0; u <= u1; u += R.lod ? 0.4 : 0.2) R.k(p(u, v1 + 0.2, 0.04), p(u, v1 + 0.03, g + 0.06), 0.009, 0.4);
  // doniczki na dnie kraty
  if (R.los() < 0.4 && R.lod === 0) for (let u = u0 + 0.15; u < u1 - 0.15; u += 0.3 + 0.2 * R.los()) {
    R.lamana([p(u - 0.07, v0, g - 0.08), p(u - 0.05, v0 + 0.13, g - 0.08), p(u + 0.05, v0 + 0.13, g - 0.08), p(u + 0.07, v0, g - 0.08)], 0.011, 0.55);
    R.krzywa((t) => p(u + 0.09 * Math.cos(t * Math.PI), v0 + 0.13 + 0.12 * Math.sin(t * Math.PI) * (0.8 + 0.4 * Math.sin(t * 13)), g - 0.08), 6, 0.01, 0.5);
  }
  R.cien(f, [u0, u1], [v0 - 0.45, v0 - 0.08], 0.09, 0.4);
  ile.kraty++;
}

// klimatyzator okienny na dwóch wspornikach, z kratką, odpływem i cieniem na ścianie
export function klimatyzator(R, f, ile, uc, vc, { wOknie = false } = {}) {
  const w = 0.74, h = 0.48, g = wOknie ? 0.3 : 0.42;
  const u0 = uc - w / 2, u1 = uc + w / 2, v0 = vc - h / 2, v1 = vc + h / 2;
  const p = (u, v, d) => f(u, v, d);
  R.pudlo(f, [u0, u1], [v0, v1], [wOknie ? 0 : 0.02, g], 0.02, 0.85);
  const d = g + 0.004;
  if (R.lod === 2) { ile.klimatyzatory++; return; }
  // przód: pozioma przegroda, żaluzje u góry, kratka u dołu, pokrętło
  const vp = v0 + h * 0.45;
  R.k(p(u0 + 0.03, vp, d), p(u1 - 0.03, vp, d), 0.012, 0.65);
  for (let u = u0 + 0.07; u < u1 - 0.05; u += R.lod ? 0.15 : 0.06) R.k(p(u, vp + 0.04, d), p(u, v1 - 0.04, d), 0.009, 0.5);
  if (R.lod === 0) for (let v = v0 + 0.05; v < vp - 0.02; v += 0.045) R.k(p(u0 + 0.05, v, d), p(u1 - 0.18, v, d), 0.009, 0.5);
  R.lamana([p(u1 - 0.14, v0 + 0.05, d), p(u1 - 0.05, v0 + 0.05, d), p(u1 - 0.05, vp - 0.04, d), p(u1 - 0.14, vp - 0.04, d)], 0.009, 0.5, true);
  // boczne żeberka
  if (R.lod === 0) for (let t = 0.15; t < 0.9; t += 0.15) R.k(p(u1, v0 + 0.05, 0.05 + (g - 0.05) * t), p(u1, v1 - 0.05, 0.05 + (g - 0.05) * t), 0.008, 0.4);
  if (!wOknie) {
    // wsporniki: pozioma szyna pod spodem i skośna podpora do ściany
    for (const u of [u0 + 0.08, u1 - 0.08]) {
      R.k(p(u, v0 - 0.02, 0.01), p(u, v0 - 0.02, g + 0.04), 0.014, 0.75);
      R.k(p(u, v0 - 0.38, 0.01), p(u, v0 - 0.02, g), 0.013, 0.7);
    }
    R.cien(f, [u0 - 0.02, u1 + 0.02], [v0 - 0.55, v0 - 0.04], 0.08, 0.45);
  }
  // odpływ skroplin: cienka rurka w dół
  const ud = u0 + 0.1;
  R.krzywa((t) => p(ud + 0.04 * Math.sin(t * 5), v0 - t * (0.5 + R.los() * 0.8), 0.06), 4, 0.009, 0.45);
  ile.klimatyzatory++;
}

// suszarka na pranie: dwa, trzy kije wystające ze ściany z ubraniami
const UBRANIA = [
  [[-0.2, 0], [0.2, 0], [0.3, -0.12], [0.22, -0.18], [0.16, -0.1], [0.16, -0.55], [-0.16, -0.55], [-0.16, -0.1], [-0.22, -0.18], [-0.3, -0.12]], // koszula
  [[-0.15, 0], [0.15, 0], [0.16, -0.72], [0.04, -0.72], [0, -0.24], [-0.04, -0.72], [-0.16, -0.72]], // spodnie
  [[-0.17, 0], [0.17, 0], [0.17, -0.45], [-0.17, -0.45]], // ręcznik
  [[-0.12, 0], [0.12, 0], [0.13, -0.34], [-0.13, -0.34]], // podkoszulek
];
export function suszarka(R, f, ile, uc, v) {
  const n = 2 + Math.floor(R.los() * 2);
  const dl = 1.3 + R.los() * 0.5;
  for (let i = 0; i < n; i++) {
    const u = uc + (i - (n - 1) / 2) * 0.38;
    const kij = (d) => f(u, v - 0.04 * (d / dl) ** 2, d);
    R.krzywa((t) => kij(0.02 + t * dl), 3, 0.016, 0.8);
    R.k(f(u, v - 0.12, 0.02), kij(0.25), 0.01, 0.55); // uchwyt
    // ubrania wiszą w płaszczyźnie kija (u stałe): os 1 wzdłuż kija (d), os 2 w górę
    let d = 0.35 + R.los() * 0.2;
    while (d < dl - 0.2) {
      const ksz = UBRANIA[Math.floor(R.los() * UBRANIA.length)];
      const szer = Math.max(...ksz.map((x) => x[0])) * 2;
      if (d + szer > dl) break;
      const dc = d + szer / 2, vk = v - 0.04 * (dc / dl) ** 2;
      R.plat((a, b) => f(u, vk + b, dc + a), ksz.map(([a, b]) => [a, b]), 0.012, 0.7);
      // fałdy
      if (R.lod === 0) R.k(f(u, vk - 0.05, dc - szer * 0.15), f(u, vk - 0.3, dc - szer * 0.1), 0.008, 0.35);
      d += szer + 0.08 + R.los() * 0.15;
    }
  }
  ile.suszarki++;
}

// balkon: płyta na papierze, balustrada z tralkami, drzwi balkonowe
export function balkon(R, f, ile, w) {
  const u0 = -w / 2 + 0.05, u1 = w / 2 - 0.05, g = 0.95;
  R.pudlo(f, [u0, u1], [-0.14, 0], [0.02, g], 0.02, 0.85);
  const p = (u, v, d) => f(u, v, d);
  const vb = 1.05;
  R.lamana([p(u0, vb, 0.02), p(u0, vb, g), p(u1, vb, g), p(u1, vb, 0.02)], 0.02, 0.85);
  R.lamana([p(u0, 0.1, 0.02), p(u0, 0.1, g), p(u1, 0.1, g), p(u1, 0.1, 0.02)], 0.013, 0.6);
  for (let u = u0 + 0.1; u < u1 - 0.05; u += [0.1, 0.18, 0.28][R.lod]) R.k(p(u, 0.0, g), p(u, vb, g), 0.01, 0.55);
  if (R.lod === 0) for (const u of [u0, u1]) for (let d = 0.12; d < g - 0.05; d += 0.1) R.k(p(u, 0, d), p(u, vb, d), 0.009, 0.45);
  // drzwi balkonowe z dwoma skrzydłami i naświetlem
  const dw = Math.min(1.5, w - 0.7);
  R.lamana([p(-dw / 2, 0.02, 0.015), p(-dw / 2, 2.35, 0.015), p(dw / 2, 2.35, 0.015), p(dw / 2, 0.02, 0.015)], 0.02, 0.85);
  R.k(p(0, 0.02, 0.015), p(0, 2.0, 0.015), 0.014, 0.7);
  R.k(p(-dw / 2, 2.0, 0.015), p(dw / 2, 2.0, 0.015), 0.014, 0.7);
  // cień pod płytą
  R.cien(f, [u0, u1], [-0.6, -0.16], 0.08, 0.45);
  ile.okna++; // drzwi balkonowe to też okno (przeszklone skrzydła)
  // donice i stołek na balkonie
  for (let u = u0 + 0.25; u < u1 - 0.2 && R.lod === 0; u += 0.45 + R.los() * 0.4) {
    if (R.los() < 0.5) continue;
    R.lamana([p(u - 0.1, 0.0, g - 0.25), p(u - 0.08, 0.22, g - 0.25), p(u + 0.08, 0.22, g - 0.25), p(u + 0.1, 0.0, g - 0.25)], 0.011, 0.55);
    R.krzywa((t) => p(u + 0.14 * Math.cos(t * Math.PI), 0.22 + 0.2 * Math.sin(t * Math.PI) * (0.75 + 0.35 * Math.sin(t * 11)), g - 0.25), 7, 0.01, 0.5);
  }
  ile.balkony++;
}

// wywietrznik (okrągła kratka) albo skrzynka licznika na ścianie
export function drobiazg(R, f, u, v) {
  if (R.los() < 0.5) {
    const r = 0.13;
    R.krzywa((t) => f(u + r * Math.cos(t * 2 * Math.PI), v + r * Math.sin(t * 2 * Math.PI), 0.02), 12, 0.012, 0.7);
    R.k(f(u - r, v, 0.02), f(u + r, v, 0.02), 0.009, 0.5);
    R.k(f(u, v - r, 0.02), f(u, v + r, 0.02), 0.009, 0.5);
  } else {
    R.pudlo(f, [u - 0.18, u + 0.18], [v - 0.25, v + 0.25], [0.01, 0.14], 0.014, 0.7);
    R.k(f(u - 0.12, v + 0.1, 0.145), f(u + 0.12, v + 0.1, 0.145), 0.008, 0.45);
  }
}

// rura spustowa: dwie kreski, obejmy co 1,5 m, złączki na piętrach, kolano u góry
export function rura(R, f, ile, u, vOd, vDo) {
  const d = 0.11, r = 0.05;
  R.krzywa((t) => f(u - r, vOd + t * (vDo - vOd), d), Math.ceil((vDo - vOd) / 3), 0.014, 0.75);
  R.krzywa((t) => f(u + r, vOd + t * (vDo - vOd), d), Math.ceil((vDo - vOd) / 3), 0.014, 0.75);
  for (let v = vOd + 0.6; v < vDo - 0.2; v += 1.5) {
    R.k(f(u - r - 0.03, v, d), f(u + r + 0.03, v, d), 0.011, 0.6);
    R.k(f(u + r + 0.03, v, d), f(u + r + 0.03, v, 0.02), 0.009, 0.5);
  }
  for (let v = vOd + 1.9; v < vDo; v += PIETRO) {
    R.k(f(u - r - 0.015, v, d + 0.01), f(u + r + 0.015, v, d + 0.01), 0.011, 0.6);
    R.k(f(u - r - 0.015, v + 0.08, d + 0.01), f(u + r + 0.015, v + 0.08, d + 0.01), 0.011, 0.6);
  }
  // kolano do rynny na górze i wylot na dole
  R.krzywa((t) => f(u + 0.25 * (1 - Math.cos(t * Math.PI / 2)), vDo + 0.25 * Math.sin(t * Math.PI / 2), d), 4, 0.014, 0.7);
  R.lamana([f(u - r, vOd, d), f(u - r - 0.06, vOd - 0.15, d + 0.12), f(u + r + 0.06, vOd - 0.15, d + 0.12), f(u + r, vOd, d)], 0.012, 0.6);
  ile.rury++;
}

// zbiornik na wodę na stelażu z drabinką; f: układ fasady na dachu (v od dachu, d w głąb dachu ujemne)
export function zbiornik(R, f, ile, uc, dc) {
  const w = 1.9, g = 1.3, h = 1.25, nogi = 1.0;
  R.pudlo(f, [uc - w / 2, uc + w / 2], [nogi, nogi + h], [dc - g / 2, dc + g / 2], 0.02, 0.85);
  // obręcze i właz
  for (const t of [0.3, 0.7]) R.lamana([f(uc - w / 2, nogi + h * t, dc + g / 2 + 0.005), f(uc + w / 2, nogi + h * t, dc + g / 2 + 0.005)], 0.011, 0.55);
  R.lamana([f(uc - 0.25, nogi + h + 0.005, dc - 0.2), f(uc + 0.25, nogi + h + 0.005, dc - 0.2), f(uc + 0.25, nogi + h + 0.005, dc + 0.2), f(uc - 0.25, nogi + h + 0.005, dc + 0.2)], 0.011, 0.6, true);
  // nogi i krzyżulce
  const nn = [[uc - w / 2 + 0.1, dc - g / 2 + 0.1], [uc + w / 2 - 0.1, dc - g / 2 + 0.1], [uc - w / 2 + 0.1, dc + g / 2 - 0.1], [uc + w / 2 - 0.1, dc + g / 2 - 0.1]];
  for (const [u, d] of nn) R.k(f(u, 0, d), f(u, nogi, d), 0.016, 0.8);
  R.k(f(nn[2][0], 0, nn[2][1]), f(nn[3][0], nogi, nn[3][1]), 0.01, 0.5);
  R.k(f(nn[3][0], 0, nn[3][1]), f(nn[2][0], nogi, nn[2][1]), 0.01, 0.5);
  R.k(f(nn[1][0], 0, nn[1][1]), f(nn[3][0], nogi, nn[3][1]), 0.01, 0.5);
  // drabinka z boku
  const ud = uc + w / 2 + 0.12;
  for (const d of [dc - 0.15, dc + 0.15]) R.k(f(ud, 0, d), f(ud, nogi + h + 0.3, d), 0.012, 0.65);
  for (let v = 0.25; v < nogi + h + 0.2; v += 0.3) R.k(f(ud, v, dc - 0.15), f(ud, v, dc + 0.15), 0.009, 0.5);
  // rura wody w dół
  R.lamana([f(uc - w / 2 + 0.3, nogi, dc + g / 2), f(uc - w / 2 + 0.3, 0.2, dc + g / 2), f(uc - w / 2 + 0.3, 0.2, 0.3)], 0.012, 0.6);
  ile.zbiorniki++;
}

// antena telewizyjna: maszt z odciągami i poprzeczkami
export function antena(R, f, ile, uc, dc) {
  const h = 3 + R.los() * 1.8;
  R.k(f(uc, 0, dc), f(uc, h, dc), 0.016, 0.8);
  const n = 3 + Math.floor(R.los() * 3);
  for (let i = 0; i < n; i++) {
    const v = h - 0.15 - i * 0.32, s = 0.75 - i * 0.1;
    R.k(f(uc - s / 2, v, dc - 0.05), f(uc + s / 2, v, dc + 0.05), 0.011, 0.65);
    for (const e of [-s / 2, 0, s / 2]) R.k(f(uc + e, v - 0.08, dc), f(uc + e, v + 0.08, dc), 0.008, 0.45);
  }
  // odciągi
  for (const [du, dd] of [[1.2, 0.5], [-1.0, 0.7], [0.2, -1.1]]) R.k(f(uc, h * 0.65, dc), f(uc + du, 0, dc + dd), 0.008, 0.4);
  ile.anteny++;
}

// nadbudówka klatki schodowej z drzwiami
export function nadbudowka(R, f, uc, dc) {
  R.pudlo(f, [uc - 1.2, uc + 1.2], [0, 2.4], [dc - 1.0, dc + 1.0], 0.02, 0.8);
  R.lamana([f(uc - 0.4, 0, dc + 1.005), f(uc - 0.4, 2.0, dc + 1.005), f(uc + 0.4, 2.0, dc + 1.005), f(uc + 0.4, 0, dc + 1.005)], 0.014, 0.7);
  R.lamana([f(uc - 1.35, 2.4, dc - 1.15), f(uc - 1.35, 2.55, dc + 1.15), f(uc + 1.35, 2.55, dc + 1.15)], 0.013, 0.6);
}

// rusztowanie z bambusa przed fasadą: dwie warstwy pionów, poziome rygle, krzyżulce, siatka i daszek ochronny
function rusztowanie(R, f, ile, uOd, uDo, vOd, vDo) {
  const r = R.los;
  const krzyw = (a, b, g, j) => R.krzywa((t) => new THREE.Vector3().lerpVectors(a, b, t), Math.max(1, Math.ceil(a.distanceTo(b) / 1.5)), g, j);
  for (const d of [0.45, 1.1]) {
    for (let u = uOd; u <= uDo + 0.01; u += 1.05) krzyw(f(u + (r() - 0.5) * 0.06, vOd - 0.3, d), f(u + (r() - 0.5) * 0.06, vDo + 0.9, d), 0.022, 0.8);
    for (let v = vOd; v <= vDo; v += 0.72) krzyw(f(uOd - 0.3, v + (r() - 0.5) * 0.05, d), f(uDo + 0.3, v + (r() - 0.5) * 0.05, d), 0.018, 0.7);
  }
  // poprzeczki do ściany i między warstwami, wiązania na węzłach
  for (let u = uOd; u <= uDo + 0.01; u += 1.05) for (let v = vOd + 0.72; v <= vDo; v += 1.44) {
    R.k(f(u, v, 0.02), f(u, v, 1.15), 0.014, 0.6);
    R.k(f(u - 0.05, v - 0.05, 1.1), f(u + 0.05, v + 0.05, 1.1), 0.009, 0.5);
    R.k(f(u - 0.05, v + 0.05, 1.1), f(u + 0.05, v - 0.05, 1.1), 0.009, 0.5);
  }
  // krzyżulce po skosie na zewnętrznej warstwie
  for (let u = uOd; u < uDo - 1; u += 4.2) {
    krzyw(f(u, vOd, 1.12), f(Math.min(u + 4.2, uDo), Math.min(vOd + 5.8, vDo), 1.12), 0.016, 0.6);
    krzyw(f(Math.min(u + 4.2, uDo), vOd + 2.9, 1.12), f(u, Math.min(vOd + 8.7, vDo), 1.12), 0.016, 0.6);
  }
  // siatka osłonowa w górnej części: rzadkie, blade kreski po skosie
  for (let u = uOd - 2.5; u < uDo; u += 0.3) {
    const a = Math.max(0, uOd - u), b = Math.min(2.5, uDo - u);
    if (b - a > 0.1) R.k(f(u + a, vDo - 2.5 + a, 1.13), f(u + b, vDo - 2.5 + b, 1.13), 0.008, 0.3);
  }
  // daszek ochronny nad parterem: skośne deski
  const vd = vOd + 0.5;
  for (let u = uOd; u <= uDo; u += 0.35) R.k(f(u, vd, 1.1), f(u, vd + 0.9, 2.6), 0.012, 0.55);
  krzyw(f(uOd, vd + 0.9, 2.6), f(uDo, vd + 0.9, 2.6), 0.016, 0.7);
  krzyw(f(uOd, vd, 1.1), f(uDo, vd, 1.1), 0.016, 0.7);
  ile.rusztowania++;
}

// Siatka pocięta na kawałki 2 m w układzie świata (tylko do promieni przy budowie warstwy, nie do sceny):
// Mesh.raycast sprawdza każdy trójkąt siatki, której pudełko trafi promień, więc duże siatki kosztowały
// przy wczytaniu najwięcej. Ten sam materiał: ta sama strona trójkątów dla promienia.
const trojkatow = (o) => (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
function pociete(o) {
  const g = o.geometry, poz = g.attributes.position, n = trojkatow(o);
  const kubly = new Map(), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(poz, g.index ? g.index.getX(3 * k + j) : 3 * k + j).applyMatrix4(o.matrixWorld);
    const klucz = [0, 1, 2].map((os) => Math.floor((v[0].getComponent(os) + v[1].getComponent(os) + v[2].getComponent(os)) / 6)).join();
    if (!kubly.has(klucz)) kubly.set(klucz, []);
    kubly.get(klucz).push(...v[0].toArray(), ...v[1].toArray(), ...v[2].toArray());
  }
  return [...kubly.values()].map((t) => new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(t, 3)), o.material));
}

// siatki ścian z warstwą detali: tylko one dostają w szkicu kreskowanie strony cienia (narożnik z FASADY i ściany
// modeli otoczenia, na które detal rozlewa Rozlewanie niżej; kreskowanie i tak tylko tam, gdzie mapa detali)
export const SCIANY_DETALI = ['rog', 'polnoc', 'portland_bud', 'pn_bud', 'zach_bud', 'ne_bud', 'se_bud'];

/**
 * Buduje warstwę detali próbki. scena: po wczytaniu modeli bohater i portland (pierwsza fala).
 * Zwraca { kreski, siatka (bryły na papierze, bez materiału: material ustawia szkic.js), ile } albo null bez modeli.
 */
export function zbudujDetale(scena, los) {
  const rog = scena.getObjectByName('rog');
  if (!rog) return null;
  scena.updateMatrixWorld(true);
  const R = new Rysunek(los);
  const ile = { okna: 0, szyby: 0, klimatyzatory: 0, kraty: 0, suszarki: 0, rury: 0, balkony: 0, wsporniki: 0, zbiorniki: 0, anteny: 0, rusztowania: 0, kable: 0, kreski: 0 };
  // przeszkody przed ścianą (szyldy, markizy, parter z modelu): tam okien nie rysujemy, żeby nie wchodziły na szyldy
  const przeszkody = [];
  for (const n of ['model-bohater.glb', 'model-portland.glb']) scena.getObjectByName(n)?.traverse((o) => {
    if (o.isMesh && o.name !== 'neon-swiatlo' && !/^(rog|portland_bud|polnoc|kable-modelu|ulica|portland_ulica)$/.test(o.name)) przeszkody.push(o);
  });
  const ray = new THREE.Raycaster();
  const nWorld = new THREE.Vector3();
  // pudełka przeszkód: promienie tylko do tych, których pudełko styka się z polem przed oknem (szybciej, wynik ten sam)
  // Szyldy (szyld-*) sprawdzamy samym pudełkiem: ich litery mają tysiące trójkątów, a promienie do nich kosztowały
  // przy wczytaniu najwięcej. Promienie zostają dla markiz, balkonów i parteru modelu.
  const wSzyldzie = (o) => { for (let x = o; x; x = x.parent) if (/^szyld-/.test(x.name)) return true; return false; };
  for (let i = przeszkody.length - 1; i >= 0; i--) if (wSzyldzie(przeszkody[i])) przeszkody.splice(i, 1);
  // Duże przeszkody (parter modelu, kilka tysięcy trójkątów) cięte raz na kawałki 2 m: promień sprawdza wtedy tylko
  // trójkąty w pobliżu, a nie całą siatkę (wynik ten sam)
  for (let i = przeszkody.length - 1; i >= 0; i--) if (trojkatow(przeszkody[i]) >= 400) przeszkody.splice(i, 1, ...pociete(przeszkody[i]));
  const pudla = przeszkody.map((o) => new THREE.Box3().setFromObject(o));
  const pole = new THREE.Box3();
  // szyldy całe: pudełko dokładne (okno za szyldem pomijamy) i z zapasem (wąski szyld prostopadły do ściany potrafi
  // wejść między promienie, a klimatyzator albo pranie z sąsiedniego okna wystaje poza komórkę: tam okno płaskie)
  const szyldyDokladnie = [], szyldy = [];
  scena.traverse((o) => {
    if (!/^szyld-/.test(o.name)) return;
    const b = new THREE.Box3().setFromObject(o);
    if (b.isEmpty()) return;
    szyldyDokladnie.push(b);
    szyldy.push(b.clone().expandByScalar(0.3));
  });
  const komorka = new THREE.Box3();
  const przySzyldzie = (punkty) => {
    komorka.makeEmpty();
    for (const q of punkty) komorka.expandByPoint(q);
    return szyldy.some((b) => b.intersectsBox(komorka));
  };
  const zaslonieta = (punkty, n) => {
    pole.makeEmpty();
    for (const q of punkty) pole.expandByPoint(q).expandByPoint(q.clone().addScaledVector(n, 3.5));
    if (szyldyDokladnie.some((b) => b.intersectsBox(pole))) return true;
    const blisko = przeszkody.filter((o, i) => pudla[i].intersectsBox(pole));
    if (!blisko.length) return false;
    return punkty.some((q) => {
      ray.set(q.clone().addScaledVector(n, 3.5), n.clone().negate());
      ray.far = 3.45;
      return ray.intersectObjects(blisko, false).length > 0;
    });
  };

  ile.fasady = [];
  const odcinki = []; // linie fasad z detalem (mapa detali w szkicu: tam bez ogólnych okien z shadera)
  const pocieteSciany = new Map();
  for (const F of FASADY) {
    const siatka = scena.getObjectByName(F.siatka);
    if (!siatka) continue;
    if (!pocieteSciany.has(F.siatka)) pocieteSciany.set(F.siatka, pociete(siatka)); // rog jest w FASADY dwa razy
    const kawalki = pocieteSciany.get(F.siatka);
    const okien0 = ile.okna, zaslonietych = { n: 0 };
    const A = new THREE.Vector3(F.od[0], 0, F.od[1]), B = new THREE.Vector3(F.do[0], 0, F.do[1]);
    const t = new THREE.Vector3().subVectors(B, A);
    const L = t.length();
    t.normalize();
    const n = new THREE.Vector3(F.n[0], 0, F.n[1]);
    // punkt na ścianie pod (u, y): promień z ulicy w ścianę tej siatki
    const sciana = (u, y) => {
      ray.set(A.clone().addScaledVector(t, u).setY(y).addScaledVector(n, 5), n.clone().negate());
      ray.far = 9;
      const h = ray.intersectObjects(kawalki, false)[0];
      if (!h) return null;
      nWorld.copy(h.face.normal); // kawałki są już w układzie świata
      if (nWorld.dot(n) < 0.9) return null;
      return h.point;
    };
    // wysokość fasady: najwyższy punkt, w który trafia promień (próbki w trzech miejscach)
    let gora = 0;
    // od góry co 2 m do pierwszego trafienia, potem w górę co 0,5 m (te same punkty siatki co przy pełnym przeglądzie)
    const yMax = F.dol + Math.floor((60 - 1e-6 - F.dol) / 0.5) * 0.5;
    for (const u of [L * 0.2, L * 0.5, L * 0.8]) {
      let y = yMax;
      while (y >= F.dol && !sciana(u, y)) y -= 2;
      if (y < F.dol) continue;
      while (y + 0.5 <= yMax && sciana(u, y + 0.5)) y += 0.5;
      gora = Math.max(gora, y);
    }
    if (gora < F.dol + 4) continue;
    const nBay = Math.max(1, Math.round((L - 0.8) / 1.6)); // przęsło ok. 1,6 m: gęsto, jak w kamienicach Mong Kok
    const bay = (L - 0.8) / nBay;
    const pietra = [];
    for (let k = 0; PIETRO0 + (k + 1) * PIETRO <= gora - 0.4; k++) if (PIETRO0 + k * PIETRO >= F.dol - 0.2) pietra.push(PIETRO0 + k * PIETRO);
    // układ fasady w miejscu (u, y0): f(du, v, d)
    const uklad = (punkt, u, y0) => (du, v, d) => punkt.clone().addScaledVector(t, du).setY(y0 + v).addScaledVector(n, d);

    // linie stropów: ciągłe, podwójne (gzyms), wzdłuż całej fasady
    for (const y of [...pietra, gora]) {
      const p0 = sciana(0.3, y + 0.5), p1 = sciana(L - 0.3, y + 0.5);
      if (!p0 || !p1) continue;
      for (const [dv, g, j] of [[0, 0.02, 0.85], [-0.2, 0.014, 0.6]]) R.k(p0.clone().setY(y + dv).addScaledVector(n, 0.03), p1.clone().setY(y + dv).addScaledVector(n, 0.03), g, j);
    }
    // narożnik i pilastry co trzy przęsła
    for (let i = 0; i <= nBay; i += 3) {
      const u = 0.4 + i * bay;
      const p = sciana(u, F.dol + 2);
      if (!p) continue;
      for (const du of [-0.14, 0.14]) R.k(p.clone().addScaledVector(t, du).setY(F.dol).addScaledVector(n, 0.03), p.clone().addScaledVector(t, du).setY(gora).addScaledVector(n, 0.03), 0.016, 0.7);
    }

    // typ okien w pionie (kolumnie): rzędy okien w kamienicy są podobne
    const typy = [];
    for (let i = 0; i < nBay; i++) {
      const x = R.los();
      typy.push(F.balkony && i % 3 === 1 ? 'balkon' : x < 0.5 ? 'okno4' : x < 0.85 ? 'przesuwne' : 'waskie');
    }
    for (let i = 0; i < nBay; i++) {
      const uc = 0.4 + (i + 0.5) * bay;
      const kolumnaKrat = R.los() < 0.45;
      for (const y0 of pietra) {
        const p = sciana(uc, y0 + 1.6);
        if (!p) continue;
        const f = uklad(p, 0, y0);
        // szyld albo markiza przed tym oknem: tylko drobiazg poza nimi
        const rogi = [[-0.8, 0.8], [0.8, 0.8], [-0.8, 2.5], [0.8, 2.5], [0, 1.6]].map(([du, v]) => f(du, v, 0.02));
        if (zaslonieta(rogi, n)) { zaslonietych.n++; continue; }
        const obrys = [];
        for (const du of [-bay / 2 - 0.35, bay / 2 + 0.35]) for (const v of [0.1, 3]) for (const d of [0, 1.3]) obrys.push(f(du, v, d));
        // przy szyldzie samo płaskie okno: bez balkonu, kraty, klimatyzatora i prania, które wystają przed szyld
        const plasko = przySzyldzie(obrys);
        const typ = plasko && typy[i] === 'balkon' ? 'okno4' : typy[i];
        if (typ === 'balkon') {
          balkon(R, f, ile, bay);
          if (R.los() < 0.5) suszarka(R, f, ile, 0, 2.3);
          continue;
        }
        const w = typ === 'przesuwne' ? Math.min(1.4, bay - 0.25) : typ === 'waskie' ? 0.6 : Math.min(1.2, bay - 0.4);
        const s = typ === 'waskie' ? 1.25 : 0.95, h = typ === 'waskie' ? 0.95 : 1.5;
        okno(R, f, ile, typ, w, s, h);
        if (plasko) continue;
        if (kolumnaKrat && typ !== 'waskie' && R.los() < 0.85) krata(R, f, ile, w, s, h);
        // klimatyzator: pod parapetem z boku albo wstawiony w okno
        const x = R.los();
        if (x < 0.5) klimatyzator(R, f, ile, (R.los() < 0.5 ? -1 : 1) * Math.max(0, bay / 2 - 0.5), s - 0.5);
        else if (x < 0.62 && typ === 'okno4') klimatyzator(R, f, ile, w / 4, s + 0.3, { wOknie: true });
        if (R.los() < 0.22) suszarka(R, f, ile, (R.los() - 0.5) * 0.4, s - 0.08);
        if (R.los() < 0.18) drobiazg(R, f, (R.los() < 0.5 ? -1 : 1) * (bay / 2 - 0.2), 2.2);
      }
    }
    ile.fasady.push({ siatka: F.siatka, dl: +L.toFixed(1), gora, przesel: nBay, pieter: pietra.length, okna: ile.okna - okien0, zasloniete: zaslonietych.n });
    odcinki.push({ a: [A.x, A.z], b: [B.x, B.z], gora: gora + (F.dach ? 4 : 1) });
    // rury spustowe przy co czwartej granicy przęseł (i przy narożniku)
    for (let i = 1; i < nBay; i += 4) {
      const u = 0.4 + i * bay;
      const p = sciana(u, F.dol + 2);
      if (p) rura(R, uklad(p, 0, 0), ile, 0, F.dol + 0.2, gora - 0.3);
    }
    // kable: wiązka trzech przewodów nad parterem z uchwytami i odejściami do okien
    {
      const p0 = sciana(0.5, F.dol + 0.4), p1 = sciana(L - 0.5, F.dol + 0.4);
      if (p0 && p1) {
        for (let c = 0; c < 3; c++) {
          const y = F.dol + 0.25 + c * 0.09;
          const n0 = Math.ceil(L / 3);
          for (let s = 0; s < n0; s++) {
            const a = p0.clone().lerp(p1, s / n0).setY(y).addScaledVector(n, 0.06 + c * 0.03), b = p0.clone().lerp(p1, (s + 1) / n0).setY(y).addScaledVector(n, 0.06 + c * 0.03);
            R.krzywa((q) => new THREE.Vector3().lerpVectors(a, b, q).setY(y - 0.12 * Math.sin(q * Math.PI)), 4, 0.012, 0.7);
          }
          ile.kable++;
        }
        for (let s = 0; s <= Math.ceil(L / 3); s++) {
          const q = p0.clone().lerp(p1, s / Math.ceil(L / 3));
          R.k(q.clone().setY(F.dol + 0.2).addScaledVector(n, 0.02), q.clone().setY(F.dol + 0.48).addScaledVector(n, 0.13), 0.012, 0.6);
        }
        for (let s = 0; s < 4; s++) {
          const q = p0.clone().lerp(p1, 0.15 + 0.23 * s + 0.05 * R.los());
          const y1 = F.dol + 2 + R.los() * 6;
          R.krzywa((x) => q.clone().setY(F.dol + 0.4 + (y1 - F.dol - 0.4) * x).addScaledVector(t, 0.3 * Math.sin(x * 3)).addScaledVector(n, 0.08), 5, 0.01, 0.55);
          R.pudlo(uklad(q.clone().setY(0), 0, 0), [-0.12, 0.12], [y1 - 0.15, y1 + 0.15], [0.01, 0.1], 0.012, 0.65);
          ile.kable++;
        }
      }
    }
    // dach: attyka z balustradą, zbiorniki, anteny, nadbudówka (od ulicy widać to nad krawędzią)
    if (F.dach) {
      const p0 = sciana(0.3, gora - 0.3), p1 = sciana(L - 0.3, gora - 0.3);
      if (p0 && p1) {
        const at = (a) => p0.clone().lerp(p1, a);
        R.k(at(0).setY(gora + 0.9), at(1).setY(gora + 0.9), 0.016, 0.75);
        R.k(at(0).setY(gora + 0.5), at(1).setY(gora + 0.5), 0.011, 0.5);
        const nSl = Math.ceil(L / 1.2);
        for (let s = 0; s <= nSl; s++) R.k(at(s / nSl).setY(gora), at(s / nSl).setY(gora + 0.9), 0.012, 0.6);
        const fd = (u, v, d) => p0.clone().addScaledVector(t, u).setY(gora + v).addScaledVector(n, d);
        zbiornik(R, fd, ile, L * 0.3, -2.2);
        zbiornik(R, fd, ile, L * 0.72, -3.0);
        for (const a of [0.12, 0.48, 0.6, 0.9]) antena(R, fd, ile, L * a, -1.2 - R.los() * 2);
        nadbudowka(R, fd, L * 0.85, -2.6);
      }
    }
    // rusztowanie na części fasady (od Portland, przy remoncie), od drugiego piętra, nad szyldami
    if (F.rusztowanie) {
      const [z0, z1] = F.rusztowanie;
      const u0 = (z0 - A.z) / t.z, u1 = (z1 - A.z) / t.z;
      const p = sciana((u0 + u1) / 2, F.dol + 2);
      // od wysokości nad szyldami parteru (daszek ochronny nie wchodzi przed szyldy: pomarańczowy przy z 37 na 5 m, różowy przy z 34 na 8 m)
      if (p) rusztowanie(R, uklad(p, 0, 0), ile, u0 - (u0 + u1) / 2, u1 - (u0 + u1) / 2, F.dol + 4.6, Math.min(gora - 2, 20));
    }
  }

  // detale próbki w obrysie szyldu z punktu startowego wypadają (wsporniki niżej zostają: to część szyldu)
  for (const _ of szyldyKamery().dodawaj(scena));
  bezSzyldow(R, ile);
  // wsporniki szyldów wystających nad ulicę (AKITARA i inne): belki do ściany i ukośne cięgna
  scena.traverse((o) => {
    if (!/^szyld-/.test(o.name)) return;
    const b = new THREE.Box3().setFromObject(o);
    if (b.isEmpty()) return;
    const sx = b.max.x - b.min.x, sz = b.max.z - b.min.z;
    // tylko szyldy w strefie próbki, ustawione w poprzek fasady (długie w kierunku od ściany)
    const c = b.getCenter(new THREE.Vector3());
    if (c.x < STREFA_DETALI.x[0] || c.x > STREFA_DETALI.x[1] + 4 || c.z < STREFA_DETALI.z[0] || c.z > STREFA_DETALI.z[1]) return;
    const wzdluzZ = sz > sx;
    const dl = Math.max(sx, sz);
    // wystający szyld jest długi w poprzek swojej fasady: nad Changsha Street (fasady z normalną z) wzdłuż z, nad
    // Portland Street (fasady z normalną x) wzdłuż x; płaskie szyldy na ścianie (REDACT, DROKMO) pomijamy
    const nadChangsha = c.z > -9 && c.z < 4.5;
    if (dl < 1.5 || wzdluzZ !== nadChangsha) return;
    // ściana: od strony budynku (z rogu SW w stronę -z, z budynku po północnej stronie w stronę +z, z Portland w +x)
    const odPolnocy = nadChangsha && c.z < -2.5;
    const sc = wzdluzZ ? new THREE.Vector3(c.x, 0, odPolnocy ? b.min.z - 0.1 : b.max.z + 0.1) : new THREE.Vector3(b.min.x - 0.1, 0, c.z);
    const kon = wzdluzZ ? new THREE.Vector3(c.x, 0, odPolnocy ? b.max.z + 0.1 : b.min.z - 0.1) : new THREE.Vector3(b.max.x + 0.1, 0, c.z);
    const yG = b.max.y + 0.08, yD = b.min.y - 0.08;
    for (const off of [-0.07, 0.07]) {
      const o2 = wzdluzZ ? new THREE.Vector3(off, 0, 0) : new THREE.Vector3(0, 0, off);
      R.k(sc.clone().add(o2).setY(yG), kon.clone().add(o2).setY(yG), 0.02, 0.85);
      R.k(sc.clone().add(o2).setY(yD), kon.clone().add(o2).setY(yD), 0.016, 0.7);
    }
    // cięgna od ściany (wyżej) do końca i środka szyldu, płytki kotwiące
    for (const a of [1, 0.55]) R.k(sc.clone().setY(yG + 1.8), sc.clone().lerp(kon, a).setY(yG), 0.012, 0.65);
    for (let a = 0.12; a < 1; a += 0.22) R.k(sc.clone().lerp(kon, a).setY(yG), sc.clone().lerp(kon, a).setY(yD), 0.01, 0.5);
    for (const y of [yG + 1.8, yG, yD]) {
      const q = sc.clone().setY(y);
      const ob = wzdluzZ ? new THREE.Vector3(0.15, 0, 0) : new THREE.Vector3(0, 0, 0.15);
      R.lamana([q.clone().sub(ob).setY(y - 0.12), q.clone().add(ob).setY(y - 0.12), q.clone().add(ob).setY(y + 0.12), q.clone().sub(ob).setY(y + 0.12)], 0.011, 0.6, true);
    }
    ile.wsporniki++;
  });

  ile.kreski = R.kreski.length;
  const siatka = R.siatka(null);
  return { kreski: R.kreski, siatka, ile, odcinki, fasady: FASADY };
}

// ---------------------------------------------------------------------------------------------------------------
// Rozlanie na całą makietę (zgłoszenie #26): ten sam rysunek na każdej fasadzie widocznej z punktu startowego.
// Fasady modeli otoczenia (pn, zach, ne, se: jedna siatka na model, bez normalnych) nie są wypisane ręcznie, tylko
// znalezione w siatkach: pionowe trójkąty w jednej płaszczyźnie i ciągłe wzdłuż niej to fasada; zostają te, które
// widać z punktu startowego kamery (kamera stoi na skrzyżowaniu, obraca się i przybliża). Budowa idzie po pierwszej
// klatce, w kawałkach po kilka milisekund (szkic.js), od fasad najbliższych: ładowanie strony nie rośnie, a otoczenie
// doładowane w tle dostaje detal, gdy przyjdzie. Z daleka rysunek jest prostszy (Rysunek.lod), żeby kreski nie zlały
// się w szarą plamę i żeby nie było ich za dużo dla telefonu.

// punkt startowy kamery: kopia z main.js, zmieniać razem; kamera z niego nie wychodzi poza podjazdy do neonów
const KAMERA_START = new THREE.Vector3(1.0, 1.65, -1.5);
// modele z Blendera: kopia PIERWSZE i W_TLE z main.js, zmieniać razem; detal jest gotowy, gdy wszystkie przyszły
// i zostały narysowane
const MODELE = ['bohater', 'portland', 'pn', 'zach', 'ne', 'se'];
const SCIANA = new RegExp(`^(${SCIANY_DETALI.join('|')})$`);
// w modelach to nie przeszkody przed oknami: ulica pod spodem, kable nad ulicą (cienkie, daleko od ścian), światło neonów
const NIE_PRZESZKODA = /^(ulica|portland_ulica|kable-modelu|neon-swiatlo)$/;
const ZASIEG = 85; // m (w poziomie) od punktu startowego: dalej detal ginie we mgle, a fasady i tak są ledwo widoczne
const DALEKO = 100; // m: okien dalej nie rysujemy (wysokie wieże)

/**
 * Trójkąty kilku siatek w układzie świata w siatce komórek 4 x 4 m (rzut z góry), do promieni przy budowie detalu.
 * Mesh.raycast sprawdza każdy trójkąt siatki, której kulę trafi promień, a siatka modelu otoczenia to cały kwartał
 * (do 66 tys. trójkątów): tu promień sprawdza tylko trójkąty w komórkach, przez które przechodzi.
 */
class Trojkaty {
  constructor(k = 4) {
    this.k = k;
    this.w = []; // 9 liczb na trójkąt
    this.kom = new Map();
    this.ile = 0;
    this.znak = new Uint32Array(4096);
    this.stempel = 0;
  }
  klucz(i, j) { return (i + 4096) * 8192 + (j + 4096); }
  // dodaje trójkąty siatki od numeru od, najwyżej ile; zwraca numer następnego do dodania
  dodaj(o, od, ile) {
    const g = o.geometry, p = g.attributes.position, ix = g.index, n = (ix ? ix.count : p.count) / 3;
    const e = o.matrixWorld.elements, k = this.k, w = this.w;
    const doT = Math.min(n, od + ile);
    for (let t = od; t < doT; t++) {
      const b = w.length;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let j = 0; j < 3; j++) {
        const v = ix ? ix.getX(3 * t + j) : 3 * t + j;
        const x = p.getX(v), y = p.getY(v), z = p.getZ(v);
        const X = e[0] * x + e[4] * y + e[8] * z + e[12], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
        w.push(X, e[1] * x + e[5] * y + e[9] * z + e[13], Z);
        if (X < x0) x0 = X; if (X > x1) x1 = X; if (Z < z0) z0 = Z; if (Z > z1) z1 = Z;
      }
      // daleko od skrzyżowania: niepotrzebne (ani fasady z detalem, ani nic, co by je zasłaniało)
      if (Math.max(Math.abs(x0 + x1) / 2 - KAMERA_START.x, Math.abs(z0 + z1) / 2 - KAMERA_START.z) - (x1 - x0 + z1 - z0) / 2 > ZASIEG + 30) { w.length = b; continue; }
      const id = this.ile++;
      for (let i = Math.floor(x0 / k); i <= Math.floor(x1 / k); i++) for (let j = Math.floor(z0 / k); j <= Math.floor(z1 / k); j++) {
        const kl = this.klucz(i, j);
        let l = this.kom.get(kl);
        if (!l) this.kom.set(kl, (l = []));
        l.push(id);
      }
    }
    if (this.znak.length < this.ile) { const z = new Uint32Array(this.ile * 2); z.set(this.znak); this.znak = z; }
    return doT;
  }
  // przecięcie promienia z trójkątem t (Möller-Trumbore, obie strony): odległość albo -1
  przetnij(t, o, d) {
    const w = this.w, b = 9 * t;
    const e1x = w[b + 3] - w[b], e1y = w[b + 4] - w[b + 1], e1z = w[b + 5] - w[b + 2];
    const e2x = w[b + 6] - w[b], e2y = w[b + 7] - w[b + 1], e2z = w[b + 8] - w[b + 2];
    const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-9) return -1;
    const inv = 1 / det;
    const sx = o.x - w[b], sy = o.y - w[b + 1], sz = o.z - w[b + 2];
    const u = (sx * px + sy * py + sz * pz) * inv;
    if (u < 0 || u > 1) return -1;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const v = (d.x * qx + d.y * qy + d.z * qz) * inv;
    if (v < 0 || u + v > 1) return -1;
    return (e2x * qx + e2y * qy + e2z * qz) * inv;
  }
  // pozioma składowa normalnej trójkąta wzdłuż (hx, hz), w wartości bezwzględnej (siatki bez stałego kierunku ścian)
  wzdluz(t, hx, hz) {
    const w = this.w, b = 9 * t;
    const e1x = w[b + 3] - w[b], e1y = w[b + 4] - w[b + 1], e1z = w[b + 5] - w[b + 2];
    const e2x = w[b + 6] - w[b], e2y = w[b + 7] - w[b + 1], e2z = w[b + 8] - w[b + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    return Math.abs(nx * hx + nz * hz) / (Math.hypot(nx, ny, nz) || 1);
  }
  // trójkąty w komórkach pod prostokątem (x0..x1, z0..z1) w rzucie z góry, każdy raz
  wPolu(x0, x1, z0, z1) {
    const k = this.k, stempel = ++this.stempel, wynik = [];
    for (let i = Math.floor(x0 / k); i <= Math.floor(x1 / k); i++) for (let j = Math.floor(z0 / k); j <= Math.floor(z1 / k); j++) {
      const l = this.kom.get(this.klucz(i, j));
      if (l) for (const t of l) if (this.znak[t] !== stempel) { this.znak[t] = stempel; wynik.push(t); }
    }
    return wynik;
  }
  // najbliższe trafienie promienia (o, d: d długości 1) do far; warunek(t) odsiewa trójkąty. Zwraca odległość albo -1.
  rzuc(o, d, far, warunek) {
    const k = this.k, hl = Math.hypot(d.x, d.z), krok = k * 0.45;
    const stempel = ++this.stempel;
    let best = far, jest = false;
    const odwiedz = (i, j) => {
      const l = this.kom.get(this.klucz(i, j));
      if (!l) return;
      for (const t of l) {
        if (this.znak[t] === stempel) continue;
        this.znak[t] = stempel;
        const h = this.przetnij(t, o, d);
        if (h > 1e-4 && h < best && (!warunek || warunek(t))) { best = h; jest = true; }
      }
    };
    const n = hl < 1e-6 ? 0 : Math.ceil((far * hl) / krok);
    let pi = null, pj = null;
    for (let s = 0; s <= n; s++) {
      const tt = hl < 1e-6 ? 0 : Math.min(far, (s * krok) / hl);
      const i = Math.floor((o.x + d.x * tt) / k), j = Math.floor((o.z + d.z * tt) / k);
      if (i !== pi || j !== pj) {
        odwiedz(i, j);
        if (pi !== null && i !== pi && j !== pj) { odwiedz(pi, j); odwiedz(i, pj); } // przejście po skosie przez róg komórki
        pi = i; pj = j;
      }
      if (jest && best < tt - k * 1.5) break;
    }
    return jest ? best : -1;
  }
}

/**
 * Rzut trójkątów na płaszczyznę jednej fasady: u wzdłuż fasady od punktu A, y w górę, g odległość od płaszczyzny ku
 * ulicy. Siatka komórek 1 m w (u, y). Promień prostopadły do fasady to tu punkt w trójkącie (dokładnie to samo co
 * promień), a pytanie „czy coś stoi przed tym prostokątem ściany” to przecięcie prostokątów.
 */
class Rzut {
  constructor(A, t, n) {
    this.A = A; this.t = t; this.n = n;
    this.tr = []; // [u0, y0, g0, u1, y1, g1, u2, y2, g2, uMin, uMax, yMin, yMax, gMin, gMax]
    this.kom = new Map();
  }
  dodaj(T, id, gOd = -Infinity, gDo = Infinity, uOd = -Infinity, uDo = Infinity) {
    const w = T.w, b = 9 * id, { A, t, n } = this;
    const q = [];
    for (let j = 0; j < 3; j++) {
      const x = w[b + 3 * j] - A.x, y = w[b + 3 * j + 1], z = w[b + 3 * j + 2] - A.z;
      q.push(x * t.x + z * t.z, y, x * n.x + z * n.z);
    }
    const uMin = Math.min(q[0], q[3], q[6]), uMax = Math.max(q[0], q[3], q[6]);
    const yMin = Math.min(q[1], q[4], q[7]), yMax = Math.max(q[1], q[4], q[7]);
    const gMin = Math.min(q[2], q[5], q[8]), gMax = Math.max(q[2], q[5], q[8]);
    if (gMax < gOd || gMin > gDo || uMax < uOd || uMin > uDo) return;
    const i = this.tr.length;
    this.tr.push([...q, uMin, uMax, yMin, yMax, gMin, gMax]);
    for (let a = Math.floor(uMin); a <= Math.floor(uMax); a++) for (let c = Math.floor(yMin); c <= Math.floor(yMax); c++) {
      const k = a * 1000 + c;
      let l = this.kom.get(k);
      if (!l) this.kom.set(k, (l = []));
      l.push(i);
    }
  }
  // odległości g trójkątów, które przykrywają punkt (u, y), z przedziału (gOd, gDo); pierwsza znaleziona albo null
  wPunkcie(u, y, gOd, gDo, najblizsza = false) {
    const l = this.kom.get(Math.floor(u) * 1000 + Math.floor(y));
    if (!l) return null;
    let wynik = null;
    for (const i of l) {
      const r = this.tr[i];
      if (u < r[9] || u > r[10] || y < r[11] || y > r[12]) continue;
      const d = (r[4] - r[7]) * (r[0] - r[6]) + (r[6] - r[3]) * (r[1] - r[7]);
      if (Math.abs(d) < 1e-9) continue;
      const l1 = ((r[4] - r[7]) * (u - r[6]) + (r[6] - r[3]) * (y - r[7])) / d;
      const l2 = ((r[7] - r[1]) * (u - r[6]) + (r[0] - r[6]) * (y - r[7])) / d;
      const l3 = 1 - l1 - l2;
      if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
      const g = l1 * r[2] + l2 * r[5] + l3 * r[8];
      if (g <= gOd || g >= gDo) continue;
      if (!najblizsza) return g;
      if (wynik === null || g > wynik) wynik = g;
    }
    return wynik;
  }
  // czy jakiś trójkąt bliżej niż gDo od ściany zachodzi na prostokąt [u0, u1] x [y0, y1] (pudełkiem trójkąta)
  wProstokacie(u0, u1, y0, y1, gDo) {
    for (let a = Math.floor(u0); a <= Math.floor(u1); a++) for (let c = Math.floor(y0); c <= Math.floor(y1); c++) {
      const l = this.kom.get(a * 1000 + c);
      if (!l) continue;
      for (const i of l) {
        const r = this.tr[i];
        if (r[9] <= u1 && r[10] >= u0 && r[11] <= y1 && r[12] >= y0 && r[13] < gDo && r[14] > 0.02) return true;
      }
    }
    return false;
  }
}

/**
 * Mapa detali: rzut z góry (komórki 0,5 m), gdzie leżą fasady z warstwą detali. Shader ściany (szkic.js) nie rysuje
 * tam ogólnych okien. Kanał R: fasada z detalem w promieniu ok. 1 m; G: do jakiej wysokości (co 0,5 m), wyżej
 * zostają okna z shadera. Kanał B: ściana budynku z kreskowaniem cienia w promieniu ok. 1 m (dodajSciany, z trójkątów
 * modelu), A: do jakiej wysokości sięga ta ściana (co 0,5 m); z nich shader bierze koniec i górę fasady (#66).
 */
export class MapaDetali {
  constructor() {
    this.x0 = -100; this.z0 = -100; this.kom = 0.5;
    this.szer = 400; this.dl = 400; // 200 x 200 m wokół skrzyżowania
    this.dane = new Uint8Array(this.szer * this.dl * 4);
    this.tekstura = new THREE.DataTexture(this.dane, this.szer, this.dl, THREE.RGBAFormat);
    this.tekstura.magFilter = this.tekstura.minFilter = THREE.NearestFilter;
    this.tekstura.generateMipmaps = false;
    this.tekstura.needsUpdate = true;
    this.obszar = new THREE.Vector4(this.x0, this.z0, 1 / (this.szer * this.kom), 1 / (this.dl * this.kom));
  }
  dodaj(odcinki) {
    const r = 1.0, k = this.kom;
    for (const { a: [ax, az], b: [bx, bz], gora } of odcinki) {
      const L = Math.hypot(bx - ax, bz - az), g = Math.min(255, Math.ceil(gora / 0.5));
      for (let s = 0; s <= L; s += k / 2) {
        const x = ax + ((bx - ax) * s) / L, z = az + ((bz - az) * s) / L;
        for (let i = Math.floor((x - r - this.x0) / k); i <= Math.floor((x + r - this.x0) / k); i++) for (let j = Math.floor((z - r - this.z0) / k); j <= Math.floor((z + r - this.z0) / k); j++) {
          if (i < 0 || j < 0 || i >= this.szer || j >= this.dl) continue;
          if (Math.hypot(this.x0 + (i + 0.5) * k - x, this.z0 + (j + 0.5) * k - z) > r) continue;
          const q = 4 * (j * this.szer + i);
          this.dane[q] = 255;
          this.dane[q + 1] = Math.max(this.dane[q + 1], g);
        }
      }
    }
    this.tekstura.needsUpdate = true;
  }
  // Ściany budynku z siatki o (trójkąty prawie pionowe): ich rzut z góry to odcinek, a wysokość to najwyższy wierzchołek.
  // Najpierw rdzeń (komórki, przez które idzie ściana, z najwyższą wysokością), potem raz poszerzenie o ok. 1 m
  // w prostokącie zmienionych komórek, więc wiele drobnych trójkątów jednej ściany kosztuje mało.
  dodajSciany(o) {
    const P = o.geometry.attributes.position, I = o.geometry.index;
    if (!P) return;
    if (!this.rdzen) this.rdzen = new Uint8Array(this.szer * this.dl);
    o.updateWorldMatrix(true, false);
    const m = o.matrixWorld, k = this.kom;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    let i0 = this.szer, i1 = -1, j0 = this.dl, j1 = -1;
    const n = I ? I.count : P.count;
    for (let t = 0; t + 2 < n; t += 3) {
      A.fromBufferAttribute(P, I ? I.getX(t) : t).applyMatrix4(m);
      B.fromBufferAttribute(P, I ? I.getX(t + 1) : t + 1).applyMatrix4(m);
      C.fromBufferAttribute(P, I ? I.getX(t + 2) : t + 2).applyMatrix4(m);
      e1.subVectors(B, A).cross(e2.subVectors(C, A));
      const dl = e1.length();
      if (dl < 1e-6 || Math.abs(e1.y) > 0.3 * dl) continue; // dach, podłoga albo zdegenerowany
      // rzut trójkąta na ziemię: odcinek między najdalszymi wierzchołkami
      let [p, q] = [A, B];
      const d = (u, v) => Math.hypot(u.x - v.x, u.z - v.z);
      if (d(B, C) > d(p, q)) [p, q] = [B, C];
      if (d(A, C) > d(p, q)) [p, q] = [A, C];
      const h = Math.min(255, Math.ceil(Math.max(A.y, B.y, C.y) / 0.5));
      const L = d(p, q);
      for (let s = 0; s <= L; s += k / 2) {
        const f = L > 0 ? s / L : 0;
        const i = Math.floor((p.x + (q.x - p.x) * f - this.x0) / k), j = Math.floor((p.z + (q.z - p.z) * f - this.z0) / k);
        if (i < 0 || j < 0 || i >= this.szer || j >= this.dl) continue;
        const c = j * this.szer + i;
        if (this.rdzen[c] >= h) continue;
        this.rdzen[c] = h;
        if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j;
      }
    }
    if (i1 < 0) return;
    const r = Math.ceil(1.0 / k);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const h = this.rdzen[j * this.szer + i];
      if (!h) continue;
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        if ((di * di + dj * dj) * k * k > 1.0) continue;
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= this.szer || jj >= this.dl) continue;
        const q4 = 4 * (jj * this.szer + ii);
        this.dane[q4 + 2] = 255;
        if (this.dane[q4 + 3] < h) this.dane[q4 + 3] = h;
      }
    }
    this.tekstura.needsUpdate = true;
  }
}

/**
 * Rozlewanie detalu na fasady modeli (poza ręcznie opisanym narożnikiem z FASADY). Praca w zadaniach (generatorach),
 * wykonywanych po kawałku w krok(); szkic.js odbiera gotowe paczki kresek i brył.
 * ile: liczniki warstwy detali narożnika (dopisujemy do nich), reczne: FASADY narożnika (tych fasad nie powtarzamy).
 */
// Szyldy w widoku z punktu startowego: mapa kątowa (obrót w poziomie i pochylenie z kamery, komórki ok. 0,34 stopnia)
// z trójkątów siatek szyldów, w komórce najmniejsza odległość szyldu (w dm, +1; 0 to brak szyldu). Szyld wystający nad
// ulicę albo widziany z ukosa wchodzi przed ścianę dalej niż rzut przeszkód fasady, więc detale w jego obrysie z kamery
// wypadają. Szyldy otoczenia są w grupach po kilkadziesiąt na całej ulicy, stąd trójkąty, a nie pudełka grup.
const KOM_SZYLDU = 0.006;
// najwięcej kresek w jednej paczce (jedna wstęga i jedna siatka papieru w szkic.js)
const PACZKA = 8000;
// Poziom detalu okna z odległości od punktu startowego. Kamera przybliża do fov 26 (kamera.js), ok. 2,6 raza wobec
// startowego: okno w 45 m wygląda wtedy jak z ok. 17 m, więc do 45 m pełny detal; do 80 m bez rzeczy węższych niż
// 2-3 piksele przy największym przybliżeniu; dalej same obrysy.
export const LOD_PELNY = 45, LOD_SREDNI = 80;
class MapaSzyldow {
  constructor() {
    this.szer = Math.ceil((2 * Math.PI) / KOM_SZYLDU);
    this.wys = Math.ceil(Math.PI / KOM_SZYLDU);
    this.d = new Uint16Array(this.szer * this.wys);
    this.znane = new WeakSet();
  }
  #kat(x, y, z) {
    const C = KAMERA_START;
    const dx = x - C.x, dy = y - C.y, dz = z - C.z;
    return [Math.floor((Math.atan2(dx, dz) + Math.PI) / KOM_SZYLDU), Math.floor((Math.atan2(dy, Math.hypot(dx, dz)) + Math.PI / 2) / KOM_SZYLDU), Math.hypot(dx, dy, dz)];
  }
  // trójkąt w mapie kątowej: komórki, których środek leży w trójkącie, i komórki jego wierzchołków (prostokąt
  // otaczający trójkąt z ukosa albo pudełko szyldu przy kamerze zajmowały kilka razy więcej i wycinały całe fasady za nim)
  #wpisz(A, B, C) {
    const i0 = Math.min(A[0], B[0], C[0]), i1 = Math.max(A[0], B[0], C[0]), j0 = Math.min(A[1], B[1], C[1]), j1 = Math.max(A[1], B[1], C[1]);
    if (i1 - i0 > 100 || j1 - j0 > 100) return; // przez szew za kamerą albo tuż przy kamerze
    const w = Math.min(65535, Math.round(Math.min(A[2], B[2], C[2]) * 10) + 1);
    const ustaw = (i, j) => { const q = j * this.szer + i; if (!this.d[q] || this.d[q] > w) this.d[q] = w; };
    for (const P of [A, B, C]) ustaw(P[0], P[1]);
    const det = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
    if (!det) return;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const u = ((B[0] - i) * (C[1] - j) - (C[0] - i) * (B[1] - j)) / det;
      const v = ((C[0] - i) * (A[1] - j) - (A[0] - i) * (C[1] - j)) / det;
      if (u >= 0 && v >= 0 && u + v <= 1) ustaw(i, j);
    }
  }
  // dopisuje siatki szyldów, których jeszcze nie ma (szyldy doczytanych modeli dochodzą przy kolejnych wywołaniach),
  // trójkąt po trójkącie; generator: oddaje sterowanie co kilka tysięcy trójkątów
  *dodawaj(scena) {
    const v = new THREE.Vector3();
    const wSzyldzie = (o) => { for (let x = o; x; x = x.parent) if (/^szyld-/.test(x.name)) return true; return false; };
    const siatki = [];
    scena.traverse((o) => { if (o.isMesh && !this.znane.has(o) && o.name !== 'neon-swiatlo' && wSzyldzie(o)) siatki.push(o); });
    let licz = 0;
    for (const o of siatki) {
      this.znane.add(o);
      o.updateMatrixWorld();
      const P = o.geometry.attributes.position, I = o.geometry.index;
      const n = I ? I.count : P.count;
      for (let t = 0; t + 2 < n; t += 3) {
        const w = [0, 1, 2].map((q) => { v.fromBufferAttribute(P, I ? I.getX(t + q) : t + q).applyMatrix4(o.matrixWorld); return this.#kat(v.x, v.y, v.z); });
        this.#wpisz(w[0], w[1], w[2]);
        if (++licz % 3000 === 0) yield;
      }
    }
  }
  // punkt w obrysie szyldu z kamery (z zapasem jednej komórki), na głębokości szyldu albo za nim (bliżej o ponad 2 m
  // to już inna, bliższa ściana, która i tak zasłania szyld)
  zaslania(x, y, z) {
    const [i, j, dl] = this.#kat(x, y, z);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const ii = (i + a + this.szer) % this.szer, jj = j + b;
      if (jj < 0 || jj >= this.wys) continue;
      const w = this.d[jj * this.szer + ii];
      if (w && dl >= (w - 1) / 10 - 2) return true;
    }
    return false;
  }
  // szyld z kamery w tym miejscu, przed punktem o najwyżej zapas metrów (szyld na tej ścianie albo wystający z niej)
  przed(x, y, z, zapas) {
    const [i, j, dl] = this.#kat(x, y, z);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const ii = (i + a + this.szer) % this.szer, jj = j + b;
      if (jj < 0 || jj >= this.wys) continue;
      const w = this.d[jj * this.szer + ii];
      if (w && (w - 1) / 10 >= dl - zapas && (w - 1) / 10 <= dl + 0.5) return true;
    }
    return false;
  }
}
let mapaSzyldow = null;
export const szyldyKamery = () => (mapaSzyldow ||= new MapaSzyldow());
// usuwa z rysunku kreski i trójkąty papieru, które z punktu startowego leżą w obrysie szyldu (mapa szyldów już
// uzupełniona: w Rozlewanie zadaniem po kawałku, w próbce narożnika od razu)
// (ile.szyldy: ile kresek było i ile wypadło, do testu, że filtr nie wycina całych fasad)
export function bezSzyldow(R, ile) {
  const M = szyldyKamery();
  const przed = R.kreski.length;
  R.kreski = R.kreski.filter(({ a, b }) => !M.zaslania(a.x, a.y, a.z) && !M.zaslania(b.x, b.y, b.z) && !M.zaslania((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2));
  const P = R.poz, ind = [];
  for (let i = 0; i < R.ind.length; i += 3) {
    const [a, b, c] = [3 * R.ind[i], 3 * R.ind[i + 1], 3 * R.ind[i + 2]];
    if (!M.zaslania((P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3)) ind.push(R.ind[i], R.ind[i + 1], R.ind[i + 2]);
  }
  R.ind = ind;
  if (ile) {
    ile.szyldy ||= { kresek: 0, wycietych: 0 };
    ile.szyldy.kresek += przed;
    ile.szyldy.wycietych += przed - R.kreski.length;
  }
}

export class Rozlewanie {
  constructor(scena, los, ile, reczne = FASADY) {
    this.scena = scena;
    this.los = los;
    this.ile = ile;
    this.reczne = reczne.map((F) => ({ a: new THREE.Vector2(...F.od), b: new THREE.Vector2(...F.do), n: new THREE.Vector2(...F.n) }));
    this.sciany = new Trojkaty();
    this.przeszkody = new Trojkaty();
    this.zadania = [];
    this.modele = new Set();
    this.R = new Rysunek(los);
    this.odcinki = [];
    this.rusztowan = 0;
    this.czasy = { szyldy: 0, siatka: 0, wykryj: 0, fasady: 0 }; // ms pracy wg rodzaju zadania (do pomiarów)
  }
  // jest jeszcze praca: zadania albo niewydana paczka
  get czeka() { return this.zadania.length > 0 || this.R.kreski.length > 0 || this.odcinki.length > 0; }
  get gotowe() { return !this.czeka && this.modele.size === MODELE.length; }
  // nowe modele w scenie (pierwsza fala przy budowie szkicu, otoczenie po doładowaniu)
  dodajModele() {
    for (const m of MODELE) {
      if (this.modele.has(m)) continue;
      const korzen = this.scena.getObjectByName(`model-${m}.glb`);
      if (!korzen) continue;
      this.modele.add(m);
      korzen.updateMatrixWorld(true);
      const sciany = [], przeszkody = [];
      korzen.traverse((o) => {
        if (!o.isMesh) return;
        if (SCIANA.test(o.name)) sciany.push(o);
        else if (!NIE_PRZESZKODA.test(o.name)) przeszkody.push(o);
      });
      this.#zadanie('szyldy', szyldyKamery().dodawaj(this.scena)); // przed fasadami tego modelu
      for (const o of przeszkody) this.#zadanie('siatka', this.#wSiatke(this.przeszkody, o));
      for (const o of sciany) this.#zadanie('siatka', this.#wSiatke(this.sciany, o, true));
    }
  }
  // pracuje najwyżej budzet ms; zwraca paczkę { kreski, siatka (bryły na papierze, bez materiału), odcinki } albo null
  // Paczka (filtr szyldów, bryły) powstaje w osobnym wywołaniu, bez pracy zadań: jedno wywołanie to albo najwyżej
  // budzet ms zadań, albo jedna paczka (do PACZKA kresek, w szkic.js jeszcze geometria wstęg: łącznie kilkanaście ms).
  krok(budzet = 6) {
    if (this.R.kreski.length >= PACZKA || (!this.zadania.length && (this.R.kreski.length || this.odcinki.length))) return this.#paczka();
    const t0 = performance.now();
    while (this.zadania.length && performance.now() - t0 < budzet) {
      const z = this.zadania[0], t1 = performance.now();
      if (z.next().done) this.zadania.shift();
      this.czasy[z.rodzaj] += performance.now() - t1;
    }
    return null;
  }
  // Rysunek opróżniany w miejscu, a nie podmieniany: zadanie fasady przerwane w połowie trzyma go przez przerwy
  // i po podmianie dopisywałoby resztę fasady do rysunku już wydanego (te kreski i bryły przepadały, zależnie od
  // tego, kiedy wypadła paczka)
  #paczka() {
    const R = this.R;
    const P = new Rysunek(this.los);
    P.kreski = R.kreski; P.poz = R.poz; P.ind = R.ind;
    R.kreski = []; R.poz = []; R.ind = [];
    const k = (this.ile.kreskiRozlania ||= { narysowane: 0, wydane: 0 });
    k.wydane += P.kreski.length;
    k.narysowane = R.licz.narysowane;
    bezSzyldow(P, this.ile);
    const paczka = { kreski: P.kreski, siatka: P.poz.length ? P.siatka(null) : null, odcinki: this.odcinki };
    this.odcinki = [];
    return paczka;
  }
  // po rozlaniu: siatki trójkątów ścian i przeszkód (kilkanaście MB) nie są już potrzebne
  zwolnij() {
    this.sciany = this.przeszkody = null;
    this.zadania = [];
  }

  #zadanie(rodzaj, g) {
    g.rodzaj = rodzaj;
    this.zadania.push(g);
  }
  *#wSiatke(T, o, sciana = false) {
    const od = T.ile;
    const n = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
    for (let t = 0; t < n; ) {
      t = T.dodaj(o, t, 3000);
      yield;
    }
    if (sciana) this.#zadanie('wykryj', this.#wykryj(o.name, od, T.ile));
  }

  // fasady siatki: trójkąty od..doT w this.sciany
  *#wykryj(nazwa, od, doT) {
    const W = this.sciany.w, C = KAMERA_START;
    const grupy = new Map();
    for (let t = od; t < doT; t++) {
      const b = 9 * t;
      const e1x = W[b + 3] - W[b], e1y = W[b + 4] - W[b + 1], e1z = W[b + 5] - W[b + 2];
      const e2x = W[b + 6] - W[b], e2y = W[b + 7] - W[b + 1], e2z = W[b + 8] - W[b + 2];
      const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      const dl = Math.hypot(nx, ny, nz);
      if (dl < 0.04 || Math.abs(ny) > 0.2 * dl) continue; // drobny albo nie pionowy (dach, gzyms od spodu)
      const hl = Math.hypot(nx, nz);
      let hx = nx / hl, hz = nz / hl;
      const cx = (W[b] + W[b + 3] + W[b + 6]) / 3, cz = (W[b + 2] + W[b + 5] + W[b + 8]) / 3;
      if ((C.x - cx) * hx + (C.z - cz) * hz < 0) { hx = -hx; hz = -hz; } // strona ku skrzyżowaniu
      const kat = Math.round((Math.atan2(hz, hx) * 90) / Math.PI); // co 2 stopnie
      let g = grupy.get(kat);
      if (!g) grupy.set(kat, (g = { t: [], pole: 0, hx: 0, hz: 0 }));
      const pole = dl / 2;
      g.t.push(t); g.pole += pole; g.hx += hx * pole; g.hz += hz * pole;
      if ((t - od) % 4000 === 3999) yield;
    }
    // sąsiednie kąty (o 2 stopnie) to ten sam kierunek ściany; potem w kierunku podział na płaszczyzny: trójkąty
    // posortowane po odległości płaszczyzny, przerwa ponad 0,6 m to już inna ściana (równoległe ściany kilka metrów
    // dalej nie mogą się zlać w jedną, bo detal wylądowałby w uśrednionym miejscu, w powietrzu)
    const rodzic = new Map([...grupy.keys()].map((k) => [k, k]));
    const korzen = (k) => { while (rodzic.get(k) !== k) k = rodzic.get(k); return k; };
    for (const kat of grupy.keys()) for (const dk of [-1, 1]) {
      const s = kat + dk === 91 ? -89 : kat + dk === -90 ? 90 : kat + dk;
      if (grupy.has(s)) rodzic.set(korzen(s), korzen(kat));
    }
    const kierunki = new Map();
    for (const [kat, g] of grupy) {
      const r = korzen(kat);
      if (!kierunki.has(r)) kierunki.set(r, { t: [], hx: 0, hz: 0 });
      const k = kierunki.get(r);
      for (const t of g.t) k.t.push(t);
      k.hx += g.hx; k.hz += g.hz;
    }
    const klastry = [];
    for (const k of kierunki.values()) {
      const hl = Math.hypot(k.hx, k.hz), hx = k.hx / hl, hz = k.hz / hl;
      const lista = k.t.map((t) => {
        const b = 9 * t;
        const e1x = W[b + 3] - W[b], e1y = W[b + 4] - W[b + 1], e1z = W[b + 5] - W[b + 2];
        const e2x = W[b + 6] - W[b], e2y = W[b + 7] - W[b + 1], e2z = W[b + 8] - W[b + 2];
        const pole = Math.hypot(e1y * e2z - e1z * e2y, e1z * e2x - e1x * e2z, e1x * e2y - e1y * e2x) / 2;
        const off = (hx * (W[b] + W[b + 3] + W[b + 6]) + hz * (W[b + 2] + W[b + 5] + W[b + 8])) / 3;
        return { t, off, pole };
      }).sort((p, q) => p.off - q.off);
      // płaszczyzny po kolei od największej: przedział 0,25 m z największym polem ścian i wszystko w 0,45 m od niego
      // (uskoki fasady co kilkadziesiąt cm łańcuchem połączyłyby się w jedną ścianę w uśrednionym miejscu)
      const kosze = new Map();
      for (const p of lista) { const b = Math.round(p.off / 0.25); kosze.set(b, (kosze.get(b) || 0) + p.pole); }
      const wolne = new Set(lista);
      for (let i = 0; i < 40 && wolne.size; i++) {
        let naj = null, max = 0;
        for (const [b, pole] of kosze) if (pole > max) { max = pole; naj = b; }
        if (naj === null || max < 8) break;
        const c = { t: [], pole: 0, hx: k.hx, hz: k.hz, d: 0 };
        for (const p of wolne) {
          if (Math.abs(p.off - naj * 0.25) > 0.45) continue;
          c.t.push(p.t); c.pole += p.pole; c.d += p.off * p.pole;
          wolne.delete(p);
          const b = Math.round(p.off / 0.25);
          kosze.set(b, kosze.get(b) - p.pole);
        }
        kosze.delete(naj);
        if (c.t.length) klastry.push(c);
      }
    }
    yield;
    const kandydaci = [];
    for (const c of klastry) {
      if (c.pole < 25) continue;
      const hl = Math.hypot(c.hx, c.hz);
      const h = new THREE.Vector3(c.hx / hl, 0, c.hz / hl), tv = new THREE.Vector3(-h.z, 0, h.x), d = c.d / c.pole;
      // odcinki trójkątów wzdłuż ściany, sklejone przy przerwach do 1 m
      const przedzialy = c.t.map((t) => {
        let u0 = Infinity, u1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (let j = 0; j < 3; j++) {
          const u = tv.x * W[9 * t + 3 * j] + tv.z * W[9 * t + 3 * j + 2], y = W[9 * t + 3 * j + 1];
          u0 = Math.min(u0, u); u1 = Math.max(u1, u); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        }
        return { t, u0, u1, y0, y1 };
      }).sort((a, b) => a.u0 - b.u0);
      const odcinki = [];
      for (const p of przedzialy) {
        const o = odcinki.at(-1);
        if (o && p.u0 <= o.u1 + 1.0) { o.u1 = Math.max(o.u1, p.u1); o.y0 = Math.min(o.y0, p.y0); o.y1 = Math.max(o.y1, p.y1); o.t.push(p); }
        else odcinki.push({ u0: p.u0, u1: p.u1, y0: p.y0, y1: p.y1, t: [p] });
      }
      for (const o of odcinki) {
        if (o.u1 - o.u0 < 3.5 || o.y1 < 7.5 || o.y1 - Math.max(o.y0, 0) < 5) continue;
        const F = { siatka: nazwa, h, tv, d, u0: o.u0, u1: o.u1, gora: o.y1, t: o.t };
        if (this.#reczna(F)) continue;
        if (!this.#widoczna(F)) continue;
        kandydaci.push(F);
      }
      yield;
    }
    for (const F of kandydaci) F.odl = this.#odleglosc(F);
    kandydaci.sort((a, b) => a.odl - b.odl);
    for (const F of kandydaci) if (F.odl < ZASIEG) this.#zadanie('fasady', this.#fasada(F));
  }
  // punkt na płaszczyźnie fasady (u wzdłuż, y w górę)
  #punkt(F, u, y) { return new THREE.Vector3(F.h.x * F.d + F.tv.x * u, y, F.h.z * F.d + F.tv.z * u); }
  #odleglosc(F) {
    const a = this.#punkt(F, F.u0, 0), b = this.#punkt(F, F.u1, 0);
    const C = new THREE.Vector3(KAMERA_START.x, 0, KAMERA_START.z);
    return new THREE.Line3(a, b).closestPointToPoint(C, true, new THREE.Vector3()).distanceTo(C);
  }
  // ta fasada jest już w narożniku (FASADY): równoległa i blisko jego linii
  #reczna(F) {
    const s = this.#punkt(F, (F.u0 + F.u1) / 2, 0);
    const m = new THREE.Vector2(s.x, s.z);
    return this.reczne.some(({ a, b, n }) => {
      if (Math.abs(n.x * F.h.x + n.y * F.h.z) < 0.95) return false;
      const ab = b.clone().sub(a), t = THREE.MathUtils.clamp(m.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1);
      return a.clone().addScaledVector(ab, t).distanceTo(m) < 1.5;
    });
  }
  // czy fasadę widać z punktu startowego: promienie z kamery w punkty fasady; przycina fasadę do widocznej części
  #widoczna(F) {
    const C = KAMERA_START, L = F.u1 - F.u0;
    const n = Math.max(4, Math.min(16, Math.ceil(L / 3)));
    const widac = [];
    const d = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const u = F.u0 + 0.3 + ((L - 0.6) * (i + 0.5)) / n;
      for (const y of [6, 12, 20, 32, 48]) {
        if (y > F.gora - 0.5) break;
        const p = this.#punkt(F, u, y).addScaledVector(F.h, 0.3);
        d.subVectors(p, C);
        const dl = d.length();
        d.divideScalar(dl);
        if (this.sciany.rzuc(C, d, dl - 0.5) < 0) { widac.push(u); break; }
      }
    }
    if (widac.length < 2) return false;
    const krok = (L - 0.6) / n;
    F.u0 = Math.max(F.u0, Math.min(...widac) - krok);
    F.u1 = Math.min(F.u1, Math.max(...widac) + krok);
    return F.u1 - F.u0 >= 3.5;
  }
  // górna krawędź ściany w miejscu u (trójkąty fasady przecięte pionem u)
  #gora(F, u) {
    const W = this.sciany.w;
    let g = -Infinity;
    for (const p of F.t) {
      if (p.u1 < u || p.u0 > u) continue;
      const b = 9 * p.t;
      for (let j = 0; j < 3; j++) {
        const a = b + 3 * j, c = b + 3 * ((j + 1) % 3);
        const ua = F.tv.x * W[a] + F.tv.z * W[a + 2], uc = F.tv.x * W[c] + F.tv.z * W[c + 2];
        if ((ua - u) * (uc - u) > 0 || ua === uc) continue;
        g = Math.max(g, W[a + 1] + ((W[c + 1] - W[a + 1]) * (u - ua)) / (uc - ua));
      }
    }
    return g;
  }

  // rysunek jednej fasady: to samo co w zbudujDetale, ale z promieniami we własną siatkę trójkątów i po kolumnie
  *#fasada(F) {
    const R = this.R, ile = this.ile, C = KAMERA_START;
    const n = F.h, t = F.tv, L = F.u1 - F.u0, dol = 4.6;
    const A = this.#punkt(F, F.u0, 0);
    const okien0 = ile.okna;
    let zasloniete = 0;
    const lody = [0, 0, 0]; // okna wg poziomu detalu
    ile.lodOd ||= [0, null, null];
    // ściana fasady i przeszkody przed nią (szyldy, markizy, parter z modelu do 3,6 m od ściany) w rzucie na fasadę
    const B0 = A.clone().addScaledVector(t, L), A1 = A.clone().addScaledVector(n, 3.6), B1 = B0.clone().addScaledVector(n, 3.6);
    const rzutSciany = new Rzut(A, t, n), rzutPrzeszkod = new Rzut(A, t, n);
    for (const p of F.t) rzutSciany.dodaj(this.sciany, p.t);
    const xs = [A.x, B0.x, A1.x, B1.x], zs = [A.z, B0.z, A1.z, B1.z];
    for (const q of this.przeszkody.wPolu(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs))) rzutPrzeszkod.dodaj(this.przeszkody, q, 0.02, 3.6, -1, L + 1);
    yield;
    // punkt na ścianie pod (u, y): ściana tej fasady najbliżej ulicy (jak promień z ulicy w ścianę)
    const sciana = (u, y) => {
      const g = rzutSciany.wPunkcie(u, y, -2, 2, true);
      return g === null ? null : A.clone().addScaledVector(t, u).setY(y).addScaledVector(n, g);
    };
    // coś przed punktami ściany (szyld, markiza, parter z modelu) bliżej niż dl od ściany
    const przed = (punkty, dl) => punkty.some(([u, v, g]) => rzutPrzeszkod.wPunkcie(u, v, g, g + dl) !== null);
    const uklad = (punkt, y0) => (du, v, d) => punkt.clone().addScaledVector(t, du).setY(y0 + v).addScaledVector(n, d);
    const nBay = Math.max(1, Math.round((L - 0.8) / 1.6));
    const bay = (L - 0.8) / nBay;
    const gory = [];
    for (let i = 0; i < nBay; i++) gory.push(this.#gora(F, F.u0 + 0.4 + (i + 0.5) * bay));
    const pietraKolumny = (g) => {
      const p = [];
      for (let k = 0; PIETRO0 + (k + 1) * PIETRO <= g - 0.4; k++) if (PIETRO0 + k * PIETRO >= dol - 0.2) p.push(PIETRO0 + k * PIETRO);
      return p;
    };
    const odl = (p) => p.distanceTo(C);
    const srodek = this.#punkt(F, (F.u0 + F.u1) / 2, 10);
    const balkony = R.los() < 0.4;
    let gMax = dol + 1;
    const typy = [];
    for (let i = 0; i < nBay; i++) {
      const x = R.los();
      typy.push(balkony && i % 3 === 1 ? 'balkon' : x < 0.5 ? 'okno4' : x < 0.85 ? 'przesuwne' : 'waskie');
    }
    const zDetalem = new Array(nBay).fill(false); // kolumny, w których powstało choć jedno okno albo balkon
    for (let i = 0; i < nBay; i++) {
      const uc = 0.4 + (i + 0.5) * bay;
      const kolumnaKrat = R.los() < 0.45;
      for (const y0 of pietraKolumny(gory[i])) {
        const p = sciana(uc, y0 + 1.6);
        if (!p) continue;
        const od = odl(p);
        if (od > DALEKO) break;
        R.lod = od < LOD_PELNY ? 0 : od < LOD_SREDNI ? 1 : 2;
        lody[R.lod]++;
        if (R.lod) ile.lodOd[R.lod] = Math.min(ile.lodOd[R.lod] ?? Infinity, Math.round(od)); // najbliższe okno z uboższym detalem
        gMax = Math.max(gMax, y0 + PIETRO);
        const f = uklad(p, y0);
        const gs = p.clone().sub(A).dot(n); // ściana w tym miejscu względem płaszczyzny fasady
        const rogi = [[-0.8, 0.8], [0.8, 0.8], [-0.8, 2.5], [0.8, 2.5], [0, 1.6]].map(([du, v]) => [uc + du, y0 + v, gs + 0.02]);
        if (przed(rogi, 3.5)) { zasloniete++; continue; }
        zDetalem[i] = true;
        // przy szyldzie albo markizie samo płaskie okno (nic nie wystaje przed szyld): cokolwiek bliżej niż 1,4 m od
        // ściany na wysokości przęsła z zapasem (także szyld prostopadły do ściany, który promienie by ominęły)
        const plasko = rzutPrzeszkod.wProstokacie(uc - bay / 2 - 0.35, uc + bay / 2 + 0.35, y0 + 0.1, y0 + 3, gs + 1.4);
        const typ = plasko && typy[i] === 'balkon' ? 'okno4' : typy[i];
        if (typ === 'balkon') {
          balkon(R, f, ile, bay);
          if (R.lod < 2 && R.los() < 0.5) suszarka(R, f, ile, 0, 2.3);
          continue;
        }
        const w = typ === 'przesuwne' ? Math.min(1.4, bay - 0.25) : typ === 'waskie' ? 0.6 : Math.min(1.2, bay - 0.4);
        const s = typ === 'waskie' ? 1.25 : 0.95, h = typ === 'waskie' ? 0.95 : 1.5;
        okno(R, f, ile, typ, w, s, h);
        if (plasko) continue;
        if (kolumnaKrat && typ !== 'waskie' && R.los() < 0.85) krata(R, f, ile, w, s, h);
        const x = R.los();
        if (x < 0.5) klimatyzator(R, f, ile, (R.los() < 0.5 ? -1 : 1) * Math.max(0, bay / 2 - 0.5), s - 0.5);
        else if (x < 0.62 && typ === 'okno4') klimatyzator(R, f, ile, w / 4, s + 0.3, { wOknie: true });
        if (R.lod < 2 && R.los() < 0.22) suszarka(R, f, ile, (R.los() - 0.5) * 0.4, s - 0.08);
        if (R.lod === 0 && R.los() < 0.18) drobiazg(R, f, (R.los() < 0.5 ? -1 : 1) * (bay / 2 - 0.2), 2.2);
      }
      yield;
    }
    R.lod = odl(srodek) < LOD_PELNY ? 0 : 1;
    // linie stropów (gzyms podwójny) na odcinkach kolumn, które sięgają danego piętra; pilastry co trzy przęsła
    const poziomy = new Set(gory.flatMap((g) => pietraKolumny(Math.min(g, gMax + 0.4))));
    for (const y of poziomy) {
      let start = null;
      for (let i = 0; i <= nBay; i++) {
        const jest = i < nBay && gory[i] > y + 0.5 && y < gMax;
        if (jest && start === null) start = i;
        if (!jest && start !== null) {
          const a = A.clone().addScaledVector(t, 0.4 + start * bay).addScaledVector(n, 0.03), b = A.clone().addScaledVector(t, 0.4 + i * bay).addScaledVector(n, 0.03);
          for (const [dv, g, j] of R.lod ? [[0, 0.02, 0.85]] : [[0, 0.02, 0.85], [-0.2, 0.014, 0.6]]) R.k(a.clone().setY(y + dv), b.clone().setY(y + dv), g, j);
          start = null;
        }
      }
    }
    for (let i = 0; i <= nBay; i += 3) {
      const g = Math.min(gory[Math.min(i, nBay - 1)], gMax);
      if (g < dol + 3) continue;
      const p = A.clone().addScaledVector(t, 0.4 + i * bay).addScaledVector(n, 0.03);
      for (const du of R.lod ? [0] : [-0.14, 0.14]) R.k(p.clone().addScaledVector(t, du).setY(dol), p.clone().addScaledVector(t, du).setY(g), 0.016, 0.7);
    }
    // rury spustowe przy co czwartej granicy przęseł
    for (let i = 1; i < nBay; i += 4) {
      const g = Math.min(gory[i], gMax);
      const p = sciana(0.4 + i * bay, dol + 2);
      if (p && g > dol + 4 && odl(p) < 60) rura(R, uklad(p.setY(0), 0), ile, 0, dol + 0.2, g - 0.3);
    }
    yield;
    // kable nad parterem (blisko skrzyżowania)
    if (odl(srodek) < 45) {
      const p0 = A.clone().addScaledVector(t, 0.5), p1 = A.clone().addScaledVector(t, L - 0.5);
      const n0 = Math.ceil(L / 3);
      for (let c = 0; c < 3; c++) {
        const y = dol + 0.25 + c * 0.09;
        for (let s = 0; s < n0; s++) {
          const a = p0.clone().lerp(p1, s / n0).setY(y).addScaledVector(n, 0.06 + c * 0.03), b = p0.clone().lerp(p1, (s + 1) / n0).setY(y).addScaledVector(n, 0.06 + c * 0.03);
          R.krzywa((q) => new THREE.Vector3().lerpVectors(a, b, q).setY(y - 0.12 * Math.sin(q * Math.PI)), 4, 0.012, 0.7);
        }
        ile.kable++;
      }
      for (let s = 0; s <= n0; s++) {
        const q = p0.clone().lerp(p1, s / n0);
        R.k(q.clone().setY(dol + 0.2).addScaledVector(n, 0.02), q.clone().setY(dol + 0.48).addScaledVector(n, 0.13), 0.012, 0.6);
      }
    }
    // dach (niski budynek o równym dachu): attyka z balustradą, zbiornik, anteny
    const gMin = Math.min(...gory), gTop = Math.max(...gory);
    let dach = false;
    if (gTop - gMin < 1.5 && gTop < 40 && gTop <= gMax + 0.5 && odl(srodek) < 70) {
      dach = true;
      const at = (a) => A.clone().addScaledVector(t, 0.3 + (L - 0.6) * a);
      R.k(at(0).setY(gTop + 0.9), at(1).setY(gTop + 0.9), 0.016, 0.75);
      const nSl = Math.ceil(L / (R.lod ? 2 : 1.2));
      for (let s = 0; s <= nSl; s++) R.k(at(s / nSl).setY(gTop), at(s / nSl).setY(gTop + 0.9), 0.012, 0.6);
      const fd = (u, v, d) => A.clone().addScaledVector(t, u).setY(gTop + v).addScaledVector(n, d);
      if (L > 6) zbiornik(R, fd, ile, L * (0.25 + 0.5 * R.los()), -2.4);
      for (const a of [0.15, 0.55, 0.85]) if (R.los() < 0.7) antena(R, fd, ile, L * a, -1.2 - R.los() * 2);
    }
    // rusztowanie z bambusa: na dwóch bliskich, długich fasadach (remonty są w Mong Kok wszędzie), ale nie na ścianie
    // z szyldem w jego obrysie (rusztowanie przechodziłoby przez szyld wystający ze ściany)
    if (this.rusztowan < 2 && L > 10 && odl(srodek) < 55 && gMax > dol + 9 && R.los() < 0.5) {
      const p = sciana(L / 2, dol + 2);
      const uOd = -L / 2 + 1, uDo = Math.min(L / 2 - 1, -L / 2 + 13), vOd = dol + 4.6, vDo = Math.min(gMax - 2, 20);
      const f = p && uklad(p.setY(0), 0), M = szyldyKamery();
      let wolne = !!p;
      for (let u = uOd - 0.5; wolne && u <= uDo + 0.5; u += 0.8) for (let v = vOd - 0.5; wolne && v <= vDo + 1; v += 0.8) {
        const q = f(u, v, 1.1);
        if (M.przed(q.x, q.y, q.z, 4)) wolne = false;
      }
      if (wolne) {
        this.rusztowan++;
        rusztowanie(R, f, ile, uOd, uDo, vOd, vDo);
      }
    }
    // odcinki mapy detali tylko na ciągach kolumn z detalem: w kolumnach pustych (ściana cofnięta, coś przed oknami)
    // shader ściany rysuje dalej swoje ogólne okna
    const gora = gMax + (dach ? 4 : 1);
    for (let i = 0; i < nBay; i++) {
      if (!zDetalem[i]) continue;
      let j = i;
      while (j + 1 < nBay && zDetalem[j + 1]) j++;
      const u0 = i === 0 ? 0 : 0.4 + i * bay, u1 = j === nBay - 1 ? L : 0.4 + (j + 1) * bay;
      const P0 = A.clone().addScaledVector(t, u0), P1 = A.clone().addScaledVector(t, u1);
      this.odcinki.push({ a: [P0.x, P0.z], b: [P1.x, P1.z], gora });
      i = j;
    }
    ile.fasady.push({ siatka: F.siatka, dl: +L.toFixed(1), gora: +gMax.toFixed(1), odl: Math.round(F.odl), przesel: nBay, okna: ile.okna - okien0, zasloniete, lody });
  }
}
