// Neony projektów w szkicu: dalej świecą i dalej są klikalne, ale wyglądają jak część tego samego rysunku
// (decyzja właściciela 12.12.2026: kreskowanie w kolorach szkicu; ?neony=0 wraca do dawnych, gładkich neonów, tylko do porównań).
// Dlaczego wcześniej odstawały: idealnie proste rurki o równej grubości (bez ręki rysownika), pełne kolory dużo ponad
// progiem bloomu i szeroka, gładka poświata jak ze zdjęcia, obok cienkich, drżących kresek szkicu.
// Teraz: rurki jak pociągnięcia kredką (drżenie ręki, ziarno, rzadkie przerwy, drugie, przesunięte i ciemniejsze pociągnięcie obok),
// jasność ściszona tak, że ponad progiem bloomu jest tylko rdzeń, poświata słabsza (POSWIATA, main.js), a światło
// wokół szyldu narysowane ukośnym kreskowaniem w kolorze projektu, jak cienie na ścianach szkicu. Kolory z palety
// szkicu: jeden przygaszony kolor projektu plus błękit kreski zamiast tęczy (PALETA). Kreskowanie to zwykły
// kolor (nie dodawane światło), więc zadziała też na jasnym tle.
// Rurki zostają tymi samymi siatkami i materiałami (klik, migotanie i podświetlenie pod kursorem działają jak dotąd);
// zmieniamy ich kolor bazowy (userData.materialy[].baza) i dopisujemy kawałek shadera.
import * as THREE from 'three';

// Bloom dla całej sceny, gdy neony są w stylu szkicu (main.js); wcześniej 0,85 i 0,55.
export const POSWIATA = { strength: 0.55, radius: 0.3 };

// Każdy projekt ma jeden własny, przygaszony kolor (rozpoznawalny), a reszta rurek to jasny błękit kreski szkicu albo
// blady odcień koloru projektu: 2 do 3 barw zamiast tęczy. Najjaśniejszy jest napis (ponad progiem poświaty),
// rama i paski są ciemniejsze. Klucze to userData.projekt z modeli (fabryka to Akitara).
const PALETA = {
  fabryka: new THREE.Color().setHSL(356 / 360, 0.7, 0.62), // Akitara: koralowy róż
  redact: new THREE.Color().setHSL(268 / 360, 0.78, 0.64), // Redact: fiolet wpadający w błękit
  drokmo: new THREE.Color().setHSL(34 / 360, 0.7, 0.6), // Drokmo: bursztyn
};
// Odcienie projektów (HSL, w stopniach) dla jasnego motywu: ten sam kolor co PALETA, ale jak kredka na papierze.
const ODCIEN = { fabryka: 356, redact: 268, drokmo: 34 };
// Kolor z HSL w zapisie sRGB (jak w CSS), bo na jasnym papierze kolory idą 1:1, bez tonowania.
const hsl = (h, s, l) => new THREE.Color().setHSL(h / 360, s, l, THREE.SRGBColorSpace);

const GLSL_SZUM = /* glsl */ `
  float nsHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float nsSzum(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(nsHash(i), nsHash(i + vec3(1, 0, 0)), f.x), mix(nsHash(i + vec3(0, 1, 0)), nsHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(nsHash(i + vec3(0, 0, 1)), nsHash(i + vec3(1, 0, 1)), f.x), mix(nsHash(i + vec3(0, 1, 1)), nsHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
`;

// Kolor o zadanej luminancji (tak liczy próg bloomu: 0,299 R + 0,587 G + 0,114 B, próg 0,85). Napisy różnych
// kolorów mają wtedy tę samą siłę poświaty (przy największej składowej fiolet i róż wypadały pod progiem).
// Najjaśniejsza składowa najwyżej NAJWIECEJ: napis REDACT do luminancji 1,45 miał (1,78, 1,03, 2,64), tonowanie
// robiło z tego prawie biel, a poświata liter tuż przy słupie przed szyldem wyglądała jak biały rozbłysk (przegląd
// detali 12.12.2026). Z limitem napisy REDACT i AKITARA są trochę mniej przepalone, a dalej świecą (luminancja ok. 1,2,
// próg poświaty 0,85).
const NAJWIECEJ = 2.2;
function oLuminancji(kolor, lum) {
  const c = kolor.clone();
  const l = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b || 1;
  const max = Math.max(c.r, c.g, c.b) || 1;
  return c.multiplyScalar(Math.min(lum / l, NAJWIECEJ / max));
}

// Kolor przygaszony do jasności `max` (największa składowa) i rozbielony o `biel` (0..1).
function stonuj(kolor, max, biel = 0) {
  const c = kolor.clone();
  const m = Math.max(c.r, c.g, c.b) || 1;
  c.multiplyScalar(1 / m);
  c.lerp(new THREE.Color(1, 1, 1), biel);
  return c.multiplyScalar(max);
}

// Rurka jak pociągnięcie kredką: drżenie (przesunięcie w modelu), ziarno i rzadkie przerwy (w kolorze).
// drzenie: ile metrów rurka może odejść od swojego miejsca; seed: inne drżenie dla drugiego pociągnięcia.
// Na jasnym papierze przerwa w kresce to papier, nie ciemna plama: w nocy przygaszona rurka to zgaszone światło,
// a w dzień przyciemniony kolor wychodził jak ciemna plama (przegląd detali 12.12.2026, AKITARA pod STUDIO).
// Wspólne dla wszystkich rurek, ustawiane w ustawMotywNeonu.
const uNeonPapier = { value: new THREE.Color() };
const uNeonJasny = { value: 0 };
function rurkaKredka(mat, { drzenie = 0.03, seed = 0 } = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSeed = { value: seed };
    sh.uniforms.uDrzenie = { value: drzenie };
    sh.uniforms.uNeonPapier = uNeonPapier;
    sh.uniforms.uNeonJasny = uNeonJasny;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uSeed;\nuniform float uDrzenie;\nvarying vec3 vNsPoz;\n' + GLSL_SZUM)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec3 q = position * 0.9 + uSeed * 7.1;
          transformed += (vec3(nsSzum(q), nsSzum(q + 11.3), nsSzum(q + 23.7)) - 0.5) * 2.0 * uDrzenie;
          vNsPoz = position + uSeed * 3.3;
        }`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNsPoz;\nuniform vec3 uNeonPapier;\nuniform float uNeonJasny;\n' + GLSL_SZUM)
      .replace(
        '#include <opaque_fragment>',
        `{
          float ziarno = 0.65 + 0.5 * nsSzum(vNsPoz * 22.0); // średnio ok. 0,9
          float przerwa = smoothstep(0.1, 0.16, nsSzum(vNsPoz * 1.7 + 4.0));
          vec3 noc = outgoingLight * ziarno * mix(0.25, 1.0, przerwa);
          // dzień: ziarno i przerwa rozjaśniają kreskę ku papierowi (kredka), zamiast ją przyciemniać
          vec3 dzien = mix(uNeonPapier, outgoingLight, clamp(ziarno, 0.0, 1.0) * mix(0.25, 1.0, przerwa));
          outgoingLight = mix(noc, dzien, uNeonJasny);
        }
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'neon-kredka'; // jeden program dla wszystkich rurek; drżenie i ziarno w uniformach
  mat.needsUpdate = true;
}

// Prostokąt rurek szyldu w jego własnym układzie (lokalne +z to normalna szyldu, jak w neony.js i model.js).
function obrysSzyldu(s) {
  const box = new THREE.Box3();
  const b = new THREE.Box3();
  for (const c of s.children) {
    if (!c.isMesh) continue;
    c.updateMatrix();
    if (!c.geometry.boundingBox) c.geometry.computeBoundingBox();
    box.union(b.copy(c.geometry.boundingBox).applyMatrix4(c.matrix));
  }
  return box;
}

// Kolory rurek jednego szyldu w danym motywie (p: paleta z motyw.js). Noc ('swiatlo'): napis ponad progiem poświaty,
// reszta ciemniej. Jasny papier ('kredka'): nasycone, ciemniejsze kolory jak kredka, bez poświaty. O zmierzchu i o świcie
// neon świeci na jasnej kartce (koloryZmierzchu, zmieszane z nocnymi według p.papierDnia), mieszany z kredką według
// p.swiatlaNeonow (o zmierzchu od razu od 0,75: zapala się w kolorze neonu, o świcie gaśnie płynnie).
// Zwraca kolory części i kolor kreskowania.
function koloryRurek(projekt, p) {
  const s = swiatlaPalety(p);
  if (s <= 0) return koloryKredki(projekt, p);
  const w = p.papierDnia ?? (p.jasnyPapier ? 1 : 0);
  const swieci = w <= 0 ? koloryNocy(projekt, p) : w >= 1 ? koloryZmierzchu(projekt, p) : mieszajKolory(koloryNocy(projekt, p), koloryZmierzchu(projekt, p), w);
  return s >= 1 ? swieci : mieszajKolory(koloryKredki(projekt, p), swieci, s);
}
const mieszajKolory = (a, b, t) => Object.fromEntries(Object.keys(a).map((k) => [k, typeof a[k] === 'number' ? a[k] + (b[k] - a[k]) * t : a[k].clone().lerp(b[k], t)]));
// p.swiatlaNeonow (0..1) z palety pory; stare palety bez tego pola: według trybu neonów
const swiatlaPalety = (p) => p.swiatlaNeonow ?? p.swiatla ?? (p.neony === 'swiatlo' ? 1 : 0);
// Zapalony neon na jasnej kartce (zmierzch, świt; uwaga koordynatora 15.12.2026: o 18:30 neony ledwo świeciły): bez
// tonowania nocne kolory ponad 1 przepalały się do bieli i neon wyglądał jak w dzień. Tu rurki w pełnym kolorze
// projektu (napis tuż ponad progiem poświaty 0,85: świeci własnym kolorem, słabiej niż nocą), granatowa ramka jak
// kreska szkicu i gęstsze, nasycone kreskowanie wokół.
// kolor o luminancji poświaty lum, najjaśniejsza składowa najwyżej max (jak oLuminancji z innym limitem)
function doLuminancji(kolor, lum, max) {
  const c = stonuj(kolor, 1);
  return c.multiplyScalar(Math.min(lum / (0.299 * c.r + 0.587 * c.g + 0.114 * c.b), max));
}
function koloryZmierzchu(projekt, p) {
  const h = ODCIEN[projekt] ?? ODCIEN.fabryka;
  // nasycony odcień projektu (PALETA jest w HSL liniowym, po obcięciu do 1 wychodził blady róż); napis o luminancji
  // 0,95, najjaśniejsza składowa najwyżej 3,5: na ekranie pełny kolor, poświata w tym samym kolorze
  const wlasny = hsl(h, 0.9, 0.55);
  return {
    napis: doLuminancji(wlasny, 0.95, 3.5), podpis: stonuj(wlasny, 1.0, 0.1), ramka2: stonuj(wlasny, 0.9), ramka: p.kreska.clone(),
    pasekA: stonuj(wlasny, 0.9, 0.25), pasekB: p.tusz.clone(), kreskowanie: hsl(h, 0.85, 0.55), krycie: 0.85,
  };
}
function koloryNocy(projekt, p) {
  const wlasny = PALETA[projekt] || PALETA.fabryka;
  const blady = wlasny.clone().lerp(new THREE.Color(1, 1, 1), 0.45);
  // kreska szkicu rozjaśniona
  const tusz = p.kreska.clone().multiplyScalar(1 / Math.max(p.kreska.r, p.kreska.g, p.kreska.b)).lerp(new THREE.Color(1, 1, 1), 0.3);
  return {
    napis: oLuminancji(wlasny, 1.45), podpis: oLuminancji(blady, 1.15), ramka2: stonuj(wlasny, 0.95), ramka: stonuj(tusz, 1.0),
    pasekA: stonuj(blady, 0.75), pasekB: stonuj(tusz, 0.75), kreskowanie: stonuj(wlasny, 0.8), krycie: 0.6,
  };
}
function koloryKredki(projekt, p) {
  const h = ODCIEN[projekt] ?? ODCIEN.fabryka;
  return {
    napis: hsl(h, 0.8, 0.37), podpis: hsl(h, 0.65, 0.42), ramka2: hsl(h, 0.65, 0.45), ramka: p.kreska.clone(),
    pasekA: hsl(h, 0.55, 0.62), pasekB: p.tusz.clone(), kreskowanie: hsl(h, 0.72, 0.55), krycie: 0.55,
  };
}

// Podmienia kolory rurek szyldu na paletę motywu. Rurki rozpoznajemy po nazwach siatek z Blendera
// (napis, podpis, ramka, ramka2, paskiN); projekt spoza palety dostaje kolor Akitary.
// Drugie pociągnięcia (wpis.jak) biorą kolor swojej rurki: w nocy ciemniejszy, na jasnym papierze bledszy.
function koloruj(s, p) {
  const k = koloryRurek(s.userData.projekt, p);
  for (const wpis of s.userData.materialy) {
    if (wpis.jak !== undefined) {
      const rurka = s.userData.materialy[wpis.jak].baza;
      // drugie pociągnięcie: w nocy ciemniejsze, na jasnej kartce bledsze (zgaszone mocniej, zapalone mniej ku papierowi)
      const sw = swiatlaPalety(p), w = p.papierDnia ?? (p.jasnyPapier ? 1 : 0);
      const kredka = rurka.clone().lerp(p.papier, 0.35);
      const swieci = stonuj(rurka, 0.55, 0.1).lerp(rurka.clone().lerp(p.papier, 0.2), w);
      wpis.baza = sw >= 1 && w <= 0 ? stonuj(rurka, 0.55, 0.1) : sw <= 0 ? kredka : kredka.lerp(swieci, sw);
      continue;
    }
    const nazwa = s.children.find((c) => c.material === wpis.m)?.name || '';
    const nr = +(nazwa.match(/paski(\d+)/)?.[1] ?? 0);
    if (/napis/.test(nazwa)) wpis.baza = k.napis;
    else if (/podpis/.test(nazwa)) wpis.baza = k.podpis;
    else if (/ramka2/.test(nazwa)) wpis.baza = k.ramka2;
    else if (/ramka/.test(nazwa)) wpis.baza = k.ramka;
    else wpis.baza = (nr % 2 ? k.pasekB : k.pasekA).clone(); // paski: na zmianę kreska szkicu i blady kolor projektu
  }
  return k;
}

const KRESKOWANIE_VERT = /* glsl */ `
  varying vec2 vP;
  uniform vec2 uRozmiar;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vP = (uv - 0.5) * uRozmiar;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;
// Kreskowanie: ukośne kreski w kolorze neonu, gęstsze i mocniejsze przy szyldzie, o różnej długości,
// przy samym szyldzie druga warstwa w poprzek. Wewnątrz prostokąta nic (tam są napisy).
const KRESKOWANIE_FRAG = /* glsl */ `
  uniform vec3 uKolor;
  uniform vec2 uPol;
  uniform float uZasieg;
  uniform float uSeed;
  uniform float uKrycie;
  varying vec2 vP;
  #include <common>
  #include <fog_pars_fragment>
  ${GLSL_SZUM}
  float kreski(vec2 p, vec2 kier, float gestosc, float grub, float seed) {
    float u = dot(p, kier) * gestosc;            // w poprzek kresek
    float v = dot(p, vec2(-kier.y, kier.x));     // wzdłuż kreski
    float id = floor(u);
    float drz = 0.12 * (nsSzum(vec3(v * 0.8, id, seed)) - 0.5); // drżenie ręki
    float k = abs(fract(u + drz) - 0.5) / gestosc;
    float aa = fwidth(u) / gestosc;
    float linia = 1.0 - smoothstep(grub, grub + aa * 1.2, k);
    linia *= 1.0 - smoothstep(0.12, 0.3, fwidth(u)); // z daleka (kreski gęściej niż co ~4 px) gasną zamiast migotać
    float dlugosc = step(0.38, nsSzum(vec3(v * 0.45 + id * 3.1, id * 0.7, seed + 9.0))); // przerwy: kreski różnej długości
    return linia * dlugosc * (0.6 + 0.4 * nsHash(vec3(id, seed, 1.0)));
  }
  void main() {
    vec2 d2 = abs(vP) - uPol;
    float d = length(max(d2, 0.0)) + min(max(d2.x, d2.y), 0.0);
    if (d < 0.0) discard;
    float n = nsSzum(vec3(vP * 0.6, uSeed));
    float zasieg = uZasieg * (0.55 + 0.7 * n);
    float sila = 1.0 - smoothstep(0.0, zasieg, d);
    if (sila <= 0.0) discard;
    float k1 = kreski(vP, normalize(vec2(1.0, 1.0)), 3.6, 0.008, uSeed);
    float k2 = kreski(vP, normalize(vec2(1.0, -0.35)), 5.0, 0.006, uSeed + 4.0) * (1.0 - smoothstep(0.0, zasieg * 0.3, d));
    float a = uKrycie * max(k1 * sila, k2) * (0.35 + 0.65 * sila);
    if (a < 0.01) discard;
    gl_FragColor = vec4(uKolor, a);
    #include <fog_fragment>
  }
`;

// Płaszczyzna w płaszczyźnie szyldu, większa od niego o zasięg kreskowania.
function plaszczyzna(s, { zasieg, kolor, krycie, seed }) {
  const box = obrysSzyldu(s);
  const pol = new THREE.Vector2((box.max.x - box.min.x) / 2 + 0.12, (box.max.y - box.min.y) / 2 + 0.12);
  const rozmiar = new THREE.Vector2(2 * (pol.x + zasieg * 1.3), 2 * (pol.y + zasieg * 1.3));
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { uKolor: { value: kolor }, uPol: { value: pol }, uZasieg: { value: zasieg }, uSeed: { value: seed }, uKrycie: { value: krycie }, uRozmiar: { value: rozmiar } },
    ]),
    vertexShader: KRESKOWANIE_VERT,
    fragmentShader: KRESKOWANIE_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(rozmiar.x, rozmiar.y), mat);
  quad.name = 'neon-swiatlo';
  // środek prostokąta rurek; w głębi na środku (szyld dwustronny: plama wychodzi z obu stron skrzynki)
  quad.position.set((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, (box.min.z + box.max.z) / 2);
  quad.renderOrder = 1;
  quad.raycast = () => {}; // klik przechodzi do rurek, światło nie łapie myszy
  s.add(quad);
  return quad;
}

/**
 * Dopasowuje neon projektu (grupę szyldu z userData.materialy) do szkicu. Wołane raz na szyld (szkic.js).
 * p: paleta motywu (motyw.js). Zwraca nowe materiały (drugie pociągnięcia), które szkic ma zostawić w spokoju.
 */
export function dopasujNeon(s, p) {
  if (s.userData.neonSzkic) return [];
  s.userData.neonSzkic = true;
  const nowe = [];
  const seed = (s.userData.faza || 0) % 10;
  const kopie = [...s.userData.materialy];
  for (const wpis of kopie) rurkaKredka(wpis.m, { drzenie: 0.025, seed });
  // drugie, przesunięte i ciemniejsze pociągnięcie obok (rysownik poprawia linię), poniżej progu bloomu
  for (const wpis of kopie) {
    const c = s.children.find((x) => x.material === wpis.m);
    if (!c) continue;
    const m2 = new THREE.MeshBasicMaterial({ color: wpis.baza.clone() });
    rurkaKredka(m2, { drzenie: 0.035, seed: seed + 5 });
    const druga = new THREE.Mesh(c.geometry, m2);
    druga.name = c.name + '_drugie';
    druga.position.copy(c.position).add(new THREE.Vector3(0.035, -0.03, 0.012));
    druga.quaternion.copy(c.quaternion);
    druga.scale.copy(c.scale).multiplyScalar(1.004);
    s.add(druga);
    s.userData.materialy.push({ m: m2, baza: wpis.baza.clone(), jak: s.userData.materialy.indexOf(wpis) }); // mruga razem ze swoją rurką
    nowe.push(m2);
  }
  s.userData.kreskowanie = plaszczyzna(s, { zasieg: 1.3, kolor: new THREE.Color(), krycie: 0.6, seed });
  ustawMotywNeonu(s, p);
  return nowe;
}

/** Kolory neonu projektu (już dopasowanego) w motywie p; też przy zmianie motywu bez przeładowania. */
export function ustawMotywNeonu(s, p) {
  uNeonPapier.value.copy(p.papier);
  // ziarno i przerwy ku papierowi na jasnej kartce (także zapalony neon o zmierzchu), w nocy przygaszenie
  uNeonJasny.value = 1 - swiatlaPalety(p) * (1 - (p.papierDnia ?? (p.jasnyPapier ? 1 : 0)));
  const k = koloruj(s, p);
  const u = s.userData.kreskowanie.material.uniforms;
  u.uKolor.value.copy(k.kreskowanie);
  u.uKrycie.value = k.krycie;
  s.userData.kreskowanie.userData.krycie = k.krycie; // bazowe krycie: migotanie (neony.js) każe poświacie oddychać wokół niego
}
