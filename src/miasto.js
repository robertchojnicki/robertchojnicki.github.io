// Bryły budynków z danych 3D Lands Department (CSDI), już przeliczone na metry w układzie ulic:
// x = wzdłuż Changsha Street (na wschód), z = wzdłuż Portland Street (na południe), y = w górę, 0 = chodnik.
// Plik .bin: [liczba wierzchołków u32][liczba indeksów u32][xyz float32 ...][indeksy u32 ...]
import * as THREE from 'three';
import { zWersja } from './wersja.js';

// Spójne kawałki siatki (bryły: wspólne wierzchołki): korzeń bryły każdego trójkąta i pudło bryły w rzucie.
function bryly(poz, ind) {
  const nt = ind.length / 3;
  // klucz liczbowy z pozycji co 1 cm (x i z do ±655 m, y od -10 do 317 m: 17 + 15 + 17 bitów, dokładnie w liczbie JS;
  // dane: x i z do ±440 m, y od -6,4 do 179 m)
  const klucz = (v) => ((Math.round(poz[3 * v] * 100) + 65536) * 32768 + Math.round(poz[3 * v + 1] * 100) + 1024) * 131072 + Math.round(poz[3 * v + 2] * 100) + 65536;
  const id = new Map();
  const rodzic = [];
  const korzen = (x) => { while (rodzic[x] !== x) x = rodzic[x] = rodzic[rodzic[x]]; return x; };
  // węzeł każdego wierzchołka raz (klucz z pozycji: te same punkty w różnych wierzchołkach to jeden węzeł)
  const wezly = new Int32Array(poz.length / 3).fill(-1);
  const wezel = (v) => {
    if (wezly[v] < 0) { const k = klucz(v); if (!id.has(k)) { id.set(k, rodzic.length); rodzic.push(rodzic.length); } wezly[v] = id.get(k); }
    return wezly[v];
  };
  for (let t = 0; t < nt; t++) {
    const a = korzen(wezel(ind[3 * t]));
    for (let q = 1; q < 3; q++) { const b = korzen(wezel(ind[3 * t + q])); if (a !== b) rodzic[b] = a; }
  }
  const pudla = new Map();
  for (let t = 0; t < nt; t++) {
    const k = korzen(wezly[ind[3 * t]]);
    if (!pudla.has(k)) pudla.set(k, [1e9, -1e9, 1e9, -1e9]);
    const b = pudla.get(k);
    for (let q = 0; q < 3; q++) { const v = ind[3 * t + q]; b[0] = Math.min(b[0], poz[3 * v]); b[1] = Math.max(b[1], poz[3 * v]); b[2] = Math.min(b[2], poz[3 * v + 2]); b[3] = Math.max(b[3], poz[3 * v + 2]); }
  }
  const trojkatow = new Int32Array(nt);
  for (let t = 0; t < nt; t++) trojkatow[t] = korzen(wezly[ind[3 * t]]);
  return { trojkatow, pudla };
}

// Bryły do wydzielenia (src/budynki.js): spójne kawałki siatki, których środek pudła w rzucie leży najdalej 0,6 m od
// podanego punktu. Zwraca indeksy trójkątów każdej (Map id -> trójkąty) i resztę.
function wydzielBryly(poz, ind, wydziel) {
  const nt = ind.length / 3;
  const { trojkatow, pudla } = bryly(poz, ind);
  const ktora = new Map();
  for (const w of wydziel) {
    for (const [k, b] of pudla) if (Math.hypot((b[0] + b[1]) / 2 - w.punkt[0], (b[2] + b[3]) / 2 - w.punkt[1]) < 0.6) ktora.set(k, w.id);
  }
  const wynik = new Map(wydziel.map((w) => [w.id, []]));
  const zostaw = new Uint32Array(ind.length);
  let n = 0;
  for (let t = 0; t < nt; t++) {
    const w = ktora.get(trojkatow[t]);
    if (w) wynik.get(w).push(ind[3 * t], ind[3 * t + 1], ind[3 * t + 2]);
    else { zostaw[n++] = ind[3 * t]; zostaw[n++] = ind[3 * t + 1]; zostaw[n++] = ind[3 * t + 2]; }
  }
  return { wynik, zostaw: zostaw.slice(0, n) };
}

// Bryły tła daleko (#65, etap 2): każdy wierzchołek dostaje hasz swojej bryły (aBryla.x, z środka pudła bryły: ten sam
// przy każdym wczytaniu), żeby shader tła (src/szkic.js, SZ_BRYLY) dał jedną siatkę pięter i gęstość okien na całą bryłę.
// Na części brył (ok. 15%, test pilnuje 10-30%: wybrane 30% brył, z tego te z dachem nie mniejszym niż 8 m²) rzecz na dachu: zbiornik na wodę albo nadbudówka (aBryla.y = 1),
// prostopadłościan na najwyższej płaskiej części dachu, wzdłuż jej najdłuższej krawędzi.
const ZBIORNIK = { dl: 1, szer: 1, wys: 2.4 }, NADBUDOWKA = { dl: 1.7, szer: 1, wys: 2.9 };
function haszBryl(geo, poz, ind) {
  const { trojkatow, pudla } = bryly(poz, ind);
  const p = geo.attributes.position.array, nt = p.length / 9;
  const hasz = new Map();
  for (const [k, b] of pudla) {
    const x = Math.sin(((b[0] + b[1]) / 2) * 12.9898 + ((b[2] + b[3]) / 2) * 78.233) * 43758.5453;
    hasz.set(k, x - Math.floor(x));
  }
  // płaskie trójkąty dachów; na bryłę: największy z tych na najwyższym poziomie (do 0,5 m pod nim)
  const plaskie = [], najwyzej = new Map();
  for (let t = 0; t < nt; t++) {
    const o = 9 * t;
    const ax = p[o + 3] - p[o], ay = p[o + 4] - p[o + 1], az = p[o + 5] - p[o + 2];
    const bx = p[o + 6] - p[o], by = p[o + 7] - p[o + 1], bz = p[o + 8] - p[o + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, dl = Math.hypot(nx, ny, nz);
    if (dl < 1e-6 || Math.abs(ny / dl) < 0.95) continue;
    const y = (p[o + 1] + p[o + 4] + p[o + 7]) / 3, k = trojkatow[t];
    plaskie.push({ k, y, pole: dl / 2, o });
    najwyzej.set(k, Math.max(najwyzej.get(k) ?? -1e9, y));
  }
  const dach = new Map();
  for (const d of plaskie) if (d.y > najwyzej.get(d.k) - 0.5 && d.pole > (dach.get(d.k)?.pole ?? 0)) dach.set(d.k, d);
  const pozD = [], norD = [], brD = [];
  for (const [k, d] of dach) {
    const h = hasz.get(k);
    if ((h * 91.7) % 1 > 0.3) continue;
    // środek i najdłuższa krawędź trójkąta dachu: rzecz w środku ciężkości, wzdłuż krawędzi
    const v = [0, 1, 2].map((i) => [p[d.o + 3 * i], p[d.o + 3 * i + 1], p[d.o + 3 * i + 2]]);
    const c = [0, 1, 2].map((j) => (v[0][j] + v[1][j] + v[2][j]) / 3);
    let kier = [1, 0], naj = 0;
    for (let i = 0; i < 3; i++) {
      const e = [v[(i + 1) % 3][0] - v[i][0], v[(i + 1) % 3][2] - v[i][2]], l = Math.hypot(...e);
      if (l > naj) { naj = l; kier = [e[0] / l, e[1] / l]; }
    }
    if (d.pole < 8) continue; // za mały kawałek dachu (rzecz wisiałaby nad krawędzią)
    const rozm = Math.min(3.2, Math.max(1.5, Math.sqrt(d.pole) * 0.45));
    const typ = (h * 37.3) % 1 < 0.5 ? ZBIORNIK : NADBUDOWKA;
    if ((2 * d.pole) / naj < typ.szer * rozm) continue; // wąski trójkąt dachu: rzecz wystawałaby poza dach
    const a = (typ.dl * rozm) / 2, b = (typ.szer * rozm) / 2, wys = typ.wys * (0.85 + 0.3 * ((h * 53.1) % 1));
    const pk = (u, w, y) => [c[0] + kier[0] * u - kier[1] * w, c[1] + y, c[2] + kier[1] * u + kier[0] * w];
    const nar = [pk(-a, -b, 0), pk(a, -b, 0), pk(a, b, 0), pk(-a, b, 0)];
    const gor = nar.map((q) => [q[0], q[1] + wys, q[2]]);
    const sciana = (q0, q1, q2, q3) => {
      const n = [(q1[2] - q0[2]), 0, -(q1[0] - q0[0])], l = Math.hypot(n[0], n[2]) || 1;
      for (const q of [q0, q1, q2, q0, q2, q3]) { pozD.push(...q); norD.push(n[0] / l, 0, n[2] / l); brD.push(h, 1); }
    };
    for (let i = 0; i < 4; i++) sciana(nar[i], nar[(i + 1) % 4], gor[(i + 1) % 4], gor[i]);
    for (const q of [gor[0], gor[2], gor[1], gor[0], gor[3], gor[2]]) { pozD.push(...q); norD.push(0, 1, 0); brD.push(h, 1); }
  }
  // atrybuty: bryły, potem rzeczy na dachach
  const br = new Float32Array(nt * 6 + brD.length);
  for (let t = 0; t < nt; t++) for (let q = 0; q < 3; q++) br[6 * t + 2 * q] = hasz.get(trojkatow[t]);
  br.set(brD, nt * 6);
  const pozN = new Float32Array(p.length + pozD.length);
  pozN.set(p);
  pozN.set(pozD, p.length);
  const norN = new Float32Array(p.length + norD.length);
  norN.set(geo.attributes.normal.array);
  norN.set(norD, p.length);
  geo.setAttribute('position', new THREE.BufferAttribute(pozN, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(norN, 3));
  geo.setAttribute('aBryla', new THREE.BufferAttribute(br, 2));
  // rzeczy na dachach osobno: kontury tła (src/szkic.js) dorysowane w drugiej fali, po haszu
  const rzeczy = new THREE.BufferGeometry();
  rzeczy.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pozD), 3));
  return rzeczy;
}

// (wydziel i zHaszem mogą być obietnicami: plik pobiera się od razu, równolegle z modułami, które je rozstrzygają)
async function wczytajSiatke(url, pomin, wydziel, zHaszem) {
  const bufor = await (await fetch(zWersja(url))).arrayBuffer();
  [wydziel, zHaszem] = await Promise.all([wydziel, zHaszem]);
  const [nv, ni] = new Uint32Array(bufor, 0, 2);
  const poz = new Float32Array(bufor, 8, nv * 3);
  let ind = new Uint32Array(bufor, 8 + nv * 12, ni);
  if (pomin) {
    // bez trójkątów, których środek leży w strefie modelu z Blendera (tam stoją wypalone bryły)
    const zostaw = [];
    for (let t = 0; t < ni; t += 3) {
      let cx = 0, cz = 0;
      for (let k = 0; k < 3; k++) { cx += poz[ind[t + k] * 3]; cz += poz[ind[t + k] * 3 + 2]; }
      if (!pomin(cx / 3, cz / 3)) zostaw.push(ind[t], ind[t + 1], ind[t + 2]);
    }
    ind = new Uint32Array(zostaw);
  }
  // bryły z własnym rysunkiem (src/budynki.js): trójkąty osobno (płaskie, xyz po trzy wierzchołki), bez nich w siatce
  const wydzielone = new Map();
  const t0 = performance.now(); // czas wydzielania brył (koszt przed pierwszym obrazem, narzedzia/test_budynki.mjs)
  if (wydziel?.length) {
    const { wynik, zostaw } = wydzielBryly(poz, ind, wydziel);
    for (const [id, tr] of wynik) wydzielone.set(id, Float32Array.from(tr.flatMap((v) => [poz[3 * v], poz[3 * v + 1], poz[3 * v + 2]])));
    ind = zostaw;
  }
  const ms = performance.now() - t0;
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(poz, 3));
  geo.setIndex(new THREE.BufferAttribute(ind, 1));
  geo = geo.toNonIndexed(); // płaskie ściany: osobne normalne dla ścian i dachów
  geo.computeVertexNormals();
  // hasz brył tła: w drugiej fali (haszujTlo); do tego czasu aBryla = 0 w buforze (jedna siatka pięter, bez rzeczy
  // na dachach; nie domyślna wartość atrybutu z WebGL, którą mogą zmienić inne materiały)
  if (zHaszem) {
    geo.userData.doHaszu = { poz, ind };
    geo.setAttribute('aBryla', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
  }
  geo.userData.wydzielone = wydzielone;
  geo.userData.msBryl = Math.round(ms * 10) / 10;
  return geo;
}

// Materiał ścian z oknami rysowanymi w shaderze (siatka pięter i przęseł, część okien zapalona).
function materialZOknami({ jasnosc = 1, kolor = 0x2a2230 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color: kolor, roughness: 0.92, metalness: 0.0 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uJasnosc = { value: jasnosc };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSwiat;\nvarying vec3 vNormalSwiat;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSwiat = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvNormalSwiat = normalize(mat3(modelMatrix) * objectNormal);'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSwiat;
        varying vec3 vNormalSwiat;
        uniform float uJasnosc;
        float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec3 n = normalize(vNormalSwiat);
          float sciana = 1.0 - smoothstep(0.35, 0.6, abs(n.y));
          vec2 t = normalize(vec2(-n.z, n.x) + 1e-5);
          float u = dot(vSwiat.xz, t);
          float v = vSwiat.y - 0.4;
          float wysPietra = 2.95;
          float szerPrzesla = 1.9;
          vec2 kom = vec2(floor(u / szerPrzesla), floor(v / wysPietra));
          vec2 f = vec2(fract(u / szerPrzesla), fract(v / wysPietra));
          float okno = step(0.2, f.x) * step(f.x, 0.8) * step(0.32, f.y) * step(f.y, 0.8);
          float idSciany = dot(floor(n * 3.0 + 0.5), vec3(1.0, 17.0, 289.0));
          float h = hash13(vec3(kom, idSciany));
          float nadParterem = step(4.6, vSwiat.y);
          float zapalone = step(0.72, h) * okno * nadParterem * sciana;
          vec3 cieple = vec3(1.0, 0.62, 0.32);
          vec3 zimne = vec3(0.62, 0.86, 1.0);
          vec3 swiatlo = mix(cieple, zimne, step(0.86, h)) * (0.05 + 0.16 * fract(h * 7.3));
          totalEmissiveRadiance += swiatlo * zapalone * uJasnosc;
          // ciemne szyby i pasy między piętrami: trochę faktury na ścianach
          diffuseColor.rgb *= mix(1.0, 0.45, okno * nadParterem * sciana);
          totalEmissiveRadiance += vec3(0.010, 0.012, 0.02) * okno * nadParterem * sciana * (1.0 - zapalone);
          diffuseColor.rgb *= 0.85 + 0.3 * hash13(vec3(floor(vSwiat.xz / 9.0), idSciany));
        }`
      );
  };
  return mat;
}

/**
 * Bryły CSDI: blisko i daleko. pomin(x, z): bez trójkątów w strefach modeli; wydziel: lista { id, punkt: [x, z] }
 * brył z dane/blisko.bin, które dostają własny rysunek (src/budynki.js): ich trójkąty wracają w wydzielone
 * (Map id -> Float32Array xyz po trzy wierzchołki), a w siatce budynki-blisko ich nie ma.
 */
// Hasz brył tła daleko i rzeczy na dachach (#65, etap 2): w drugiej fali ładowania, za ekranem ładowania (src/main.js).
// Zwraca siatkę samych rzeczy na dachach (do konturów tła w szkicu) albo null.
export function haszujTlo(tlo) {
  const geo = tlo?.geometry, z = geo?.userData.doHaszu;
  if (!z) return null;
  const t0 = performance.now();
  const rzeczy = haszBryl(geo, z.poz, z.ind);
  geo.computeBoundingSphere();
  delete geo.userData.doHaszu;
  geo.userData.msHasz = Math.round((performance.now() - t0) * 10) / 10;
  const siatka = new THREE.Mesh(rzeczy);
  siatka.matrixWorld.copy(tlo.matrixWorld);
  return siatka;
}
export async function zbudujMiasto(scena, { pomin, wydziel, haszDaleko } = {}) {
  const [blisko, daleko] = await Promise.all([wczytajSiatke('dane/blisko.bin', pomin, wydziel), wczytajSiatke('dane/daleko.bin', pomin, null, haszDaleko)]);
  const budynki = new THREE.Mesh(blisko, materialZOknami({ jasnosc: 1.0 }));
  budynki.name = 'budynki-blisko';
  scena.add(budynki);
  const tlo = new THREE.Mesh(daleko, materialZOknami({ jasnosc: 0.8, kolor: 0x1c1724 }));
  tlo.name = 'budynki-daleko';
  if (await haszDaleko) tlo.material.userData.szkicBryly = true; // (obietnica: już rozstrzygnięta przy wczytaniu)
  scena.add(tlo);
  return { budynki, tlo, wydzielone: blisko.userData.wydzielone };
}

// Niebo: gradient od uDol (przy horyzoncie) do uGora. Domyślnie ciemna noc z łuną miasta; szkic (szkic.js) ustawia
// kolory z palety motywu (motyw.js). W jasnym motywie niebo to dalej płótno szkicu, nie płaska plama:
// uZiarno: nierówny grunt i ukośne ślady pędzla gruntującego (jak papier na ścianach),
// uKreski: kreski konstrukcyjne rysownika: siatka linii perspektywy wzdłuż ulic nad dachami (jak siatka na obrazie
// z Berlina) i kilka poziomych kresek nisko. 0 wyłącza, wtedy shader ich nie liczy.
export function zbudujNiebo(scena) {
  const geo = new THREE.SphereGeometry(900, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uGora: { value: new THREE.Color(0.012, 0.01, 0.035) },
      uDol: { value: new THREE.Color(0.16, 0.06, 0.1) },
      uZiarno: { value: 0 },
      uKreski: { value: 0 },
      uKolorKresek: { value: new THREE.Color() },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP;
      uniform vec3 uGora, uDol, uKolorKresek;
      uniform float uZiarno, uKreski;
      float nHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float nSzum(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(nHash(i), nHash(i + vec2(1, 0)), f.x), mix(nHash(i + vec2(0, 1)), nHash(i + vec2(1, 1)), f.x), f.y);
      }
      // kreska o stałej grubości px pikseli ekranu (z wygładzeniem na 1 piksel), niezależnie od kąta patrzenia:
      // grubość w jednostkach v rosła przy patrzeniu w górę (siatka na płaszczyźnie g rozciąga się nad głową)
      // i kreski robiły się grubymi, rozmytymi pasami
      float linia(float v, float px) {
        float k = abs(fract(v) - 0.5); // odległość od najbliższej kreski (w środku komórki: v = n + 0,5)
        float aa = max(length(vec2(dFdx(v), dFdy(v))), 1e-6); // zmiana v na piksel w poprzek kreski
        return 1.0 - smoothstep(0.5 * px - 0.5, 0.5 * px + 0.5, k / aa);
      }
      void main(){
        vec3 d = normalize(vP);
        float h = d.y;
        vec3 c = mix(uDol, uGora, smoothstep(-0.02, 0.35, h));
        // współrzędne na niebie: q dookoła (ciągłe, bez szwu)
        vec2 q = vec2(d.x, d.z) / max(0.25, sqrt(1.0 - h * h));
        // g: punkt na płaszczyźnie nad miastem (rzut przez środek): proste na tej płaszczyźnie są prostymi na ekranie,
        // więc siatka na niej wygląda jak linie perspektywy zbiegające się wzdłuż ulic (osie x i z)
        vec2 g = vec2(d.x, d.z) / max(h, 0.03);
        if (uZiarno > 0.0) {
          // grunt: duże jaśniejsze i ciemniejsze plamy oraz ukośne smugi pędzla, jak płótno na obrazie z Berlina
          float duze = nSzum(q * 1.6 + h * 2.0) * 0.65 + nSzum(q * 4.3 - h * 5.0) * 0.35;
          vec2 sk = vec2(g.x + g.y, g.y - g.x) * 2.2;
          float smuga = nSzum(vec2(sk.x * 0.35, sk.y * 4.0)) * (1.0 - smoothstep(0.3, 1.2, fwidth(sk.y) * 4.0));
          c *= 1.0 + uZiarno * (0.24 * (duze - 0.5) + 0.1 * (smuga - 0.5));
        }
        if (uKreski > 0.0) {
          // siatka konstrukcyjna nad dachami: rzadkie linie wzdłuż obu ulic, każda z przerwami i inną siłą
          float k = 0.0;
          for (int os = 0; os < 2; os++) {
            float u = (os == 0 ? g.x : g.y) * 0.9 + 0.08 * (nSzum(vec2(os == 0 ? g.y : g.x, float(os) * 5.0) * 0.7) - 0.5);
            float id = floor(u);
            float wzdluz = os == 0 ? g.y : g.x;
            float l = linia(u, 1.3) * step(0.45, nHash(vec2(id, 11.0 + float(os))));
            l *= step(0.38, nSzum(vec2(id * 3.1 + float(os) * 7.0, wzdluz * 0.35))); // przerwy
            l *= (0.35 + 0.65 * nHash(vec2(id, 5.0 + float(os)))) * (1.0 - smoothstep(0.15, 0.45, fwidth(u)));
            k = max(k, l);
          }
          // kilka długich poziomych kresek nisko nad dachami (wysokość oczu rysownika)
          float v = h * 30.0 + 0.5 * nSzum(q * 1.3);
          float idv = floor(v);
          float poz = linia(v, 1.3) * step(0.5, nHash(vec2(idv, 7.0))) * step(0.4, nSzum(q * 2.0 + vec2(idv * 1.7, idv * 0.9)));
          poz *= (0.4 + 0.6 * nHash(vec2(idv, 3.0))) * (1.0 - smoothstep(0.1, 0.4, h));
          k = max(k, poz) * smoothstep(0.0, 0.04, h); // nie wchodzą pod horyzont
          c = mix(c, uKolorKresek, 0.55 * uKreski * k);
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const niebo = new THREE.Mesh(geo, mat);
  niebo.name = 'niebo';
  scena.add(niebo);
  return niebo;
}
