// Bryły budynków z danych 3D Lands Department (CSDI), już przeliczone na metry w układzie ulic:
// x = wzdłuż Changsha Street (na wschód), z = wzdłuż Portland Street (na południe), y = w górę, 0 = chodnik.
// Plik .bin: [liczba wierzchołków u32][liczba indeksów u32][xyz float32 ...][indeksy u32 ...]
import * as THREE from 'three';
import { zWersja } from './wersja.js';

async function wczytajSiatke(url, pomin) {
  const bufor = await (await fetch(zWersja(url))).arrayBuffer();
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
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(poz, 3));
  geo.setIndex(new THREE.BufferAttribute(ind, 1));
  geo = geo.toNonIndexed(); // płaskie ściany: osobne normalne dla ścian i dachów
  geo.computeVertexNormals();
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

export async function zbudujMiasto(scena, { pomin } = {}) {
  const [blisko, daleko] = await Promise.all([wczytajSiatke('dane/blisko.bin', pomin), wczytajSiatke('dane/daleko.bin', pomin)]);
  const budynki = new THREE.Mesh(blisko, materialZOknami({ jasnosc: 1.0 }));
  budynki.name = 'budynki-blisko';
  scena.add(budynki);
  const tlo = new THREE.Mesh(daleko, materialZOknami({ jasnosc: 0.8, kolor: 0x1c1724 }));
  tlo.name = 'budynki-daleko';
  scena.add(tlo);
  return { budynki, tlo };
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
