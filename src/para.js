// Para z kuchni (zgłoszenie #54): nad sklepami z jedzeniem z parterów (src/partery.js: jadłodajnie, herbaciarnie,
// piekarnie) z wylotu nad kasetonem unoszą się i rozwiewają kłęby pary. Styl szkicu jak reszta makiety: kłąb to
// półprzezroczysta plama papieru z kilku okrągłych płatów i przerywany obrys kredką w kolorze kreski, bez dymu
// z cząsteczek. W dzień plama jaśniejsza od papieru, nocą lekko podświetlona od dołu kolorem szyldów (pod progiem
// poświaty: świecą tylko neony projektów). Kłęby nie wchodzą na szyldy projektów: z punktu kamery startowej (w każdą
// stronę patrzenia) źródło, którego pióropusz nakładałby się na szyld albo stał bliżej niż 2,5 m od niego, odpada.
// Wszystkie kłęby w jednej siatce (jedno wywołanie rysowania), miejsca liczone na procesorze co klatkę (kilkadziesiąt
// kłębów). Ruch jest czystą funkcją czasu: ustaw(t); ?ruch=0 i prefers-reduced-motion zatrzymują parę w jednej chwili.
import * as THREE from 'three';
import { paleta, naZmiane, mieszajUniformy } from './motyw.js';

const JEDZENIE = ['jadlodajnia', 'herbaciarnia', 'piekarnia'];
const MAKS_ZRODEL = 7;
const KLEBOW = 9; // na źródło
const ZASIEG = 50; // m od kamery startowej (dalej i tak mgła)
const ODSTEP = 6; // m między źródłami
const WYLOT_Y = 3.05; // tuż nad kasetonem sklepu (src/partery.js: podłoga 0,16 + 2,92)
const CHWILA_STOP = 2.6; // s: chwila zamrożenia (kłęby w różnych fazach)
// nocne podświetlenie od dołu: ciepłe i chłodne odcienie szyldów
const ODCIENIE = [[1, 0.55, 0.35], [1, 0.4, 0.6], [0.45, 0.8, 1], [1, 0.8, 0.4]];

// los z ziarnem (stały układ przy każdym wczytaniu)
function losowe(ziarno) {
  let s = ziarno >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// Pióropusz źródła jako pudło (do odrzucenia źródeł blisko szyldów projektów): do 4 m w górę i 1,9 m w bok.
function pioropusz(z) {
  const c = new THREE.Vector3(z.x + z.n[0] * 0.6, z.y + 1.6, z.z + z.n[1] * 0.6);
  return new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(c.x, c.y + 0.4, c.z), new THREE.Vector3(3.8, 4.6, 3.8));
}
// zakres kątów (obrót, pochylenie) pudła widzianego z punktu oko; obrót względem kierunku do środka (bez skoku przez ±π)
function katy(oko, box) {
  const c = box.getCenter(new THREE.Vector3()).sub(oko);
  const y0 = Math.atan2(c.x, c.z);
  const w = { ya: Infinity, yb: -Infinity, pa: Infinity, pb: -Infinity, y0 };
  const d = new THREE.Vector3();
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    d.set(x, y, z).sub(oko);
    const yaw = Math.atan2(Math.sin(Math.atan2(d.x, d.z) - y0), Math.cos(Math.atan2(d.x, d.z) - y0));
    const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    w.ya = Math.min(w.ya, yaw); w.yb = Math.max(w.yb, yaw); w.pa = Math.min(w.pa, pitch); w.pb = Math.max(w.pb, pitch);
  }
  return w;
}
function zaslania(oko, a, b, zapas = 0.04) {
  const A = katy(oko, a), B = katy(oko, b);
  const dy = Math.atan2(Math.sin(A.y0 - B.y0), Math.cos(A.y0 - B.y0));
  const yawA = [dy + A.ya, dy + A.yb], yawB = [B.ya, B.yb];
  return yawA[0] < yawB[1] + zapas && yawB[0] < yawA[1] + zapas && A.pa < B.pb + zapas && B.pa < A.pb + zapas;
}

// Wybór źródeł: sklepy z jedzeniem najbliżej kamery startowej, co najmniej ODSTEP od siebie, z dala od szyldów projektów;
// najpierw te w kadrze startowym (obrót yaw, do ±0,65 rad: mieści się też w węższym kadrze), potem reszta dookoła.
function wybierzZrodla(lista, szyldy, oko, yaw) {
  const pudla = szyldy.map((s) => new THREE.Box3().setFromObject(s));
  const kandydaci = lista.filter((s) => JEDZENIE.includes(s.rodzaj)).map((s) => {
    const x = (s.a[0] + s.b[0]) / 2, z = (s.a[1] + s.b[1]) / 2;
    // wylot 0,3 m przed frontem (kaseton ma 0,27 m), nad górną krawędzią kasetonu
    return { x: x + s.normalna[0] * 0.3, y: WYLOT_Y, z: z + s.normalna[1] * 0.3, n: s.normalna, rodzaj: s.rodzaj, budynek: s.budynek, odl: Math.hypot(x - oko.x, z - oko.z) };
  }).filter((z) => z.odl < ZASIEG).sort((a, b) => a.odl - b.odl);
  const wKadrze = (z) => Math.abs(Math.atan2(Math.sin(Math.atan2(-(z.x - oko.x), -(z.z - oko.z)) - yaw), Math.cos(Math.atan2(-(z.x - oko.x), -(z.z - oko.z)) - yaw))) < 0.65;
  kandydaci.sort((a, b) => (wKadrze(b) - wKadrze(a)) || a.odl - b.odl);
  const wybrane = [];
  for (const z of kandydaci) {
    if (wybrane.length >= MAKS_ZRODEL) break;
    if (wKadrze(z) && wybrane.length >= MAKS_ZRODEL - 2) continue; // dwa miejsca zostają na parę dookoła
    if (wybrane.some((w) => Math.hypot(w.x - z.x, w.z - z.z) < ODSTEP)) continue;
    const p = pioropusz(z);
    if (pudla.some((b) => b.distanceToPoint(p.getCenter(new THREE.Vector3())) < 2.5 + 2.4 || zaslania(oko, p, b))) continue;
    wybrane.push(z);
  }
  return wybrane;
}

const VERT = /* glsl */ `
  attribute vec4 aKlab;   // środek (x, y, z), promień
  attribute vec4 aWyg;    // krycie, los, obrót, wiek (0..1)
  attribute vec3 aOdcien; // podświetlenie nocą
  varying vec2 vP;
  varying vec4 vWyg;
  varying vec3 vOdcien;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vP = position.xy * 2.0; // -1..1
    vWyg = aWyg;
    vOdcien = aOdcien;
    float c = cos(aWyg.z), s = sin(aWyg.z);
    vec2 r = mat2(c, s, -s, c) * position.xy * 2.0 * aKlab.w;
    vec4 mvPosition = modelViewMatrix * vec4(aKlab.xyz, 1.0);
    mvPosition.xy += r;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;
const FRAG = /* glsl */ `
  uniform vec3 uWypelnienie, uKreska, uSwiatlo;
  uniform float uNoc;
  varying vec2 vP;
  varying vec4 vWyg;
  varying vec3 vOdcien;
  #include <common>
  #include <fog_pars_fragment>
  float szum(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5);
    float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
    float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
    float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  void main() {
    float krycie = vWyg.x, los = vWyg.y, wiek = vWyg.w;
    // kłąb z trzech płatów (położenie płatów z losu kłębu), brzeg lekko falisty
    vec2 p = vP;
    float d = 9.0;
    for (int i = 0; i < 3; i++) {
      float a = los * 6.2832 + float(i) * 2.1;
      vec2 c = vec2(cos(a), sin(a)) * (0.28 + 0.08 * float(i));
      d = min(d, length(p - c) / (0.62 - 0.06 * float(i)));
    }
    d += (szum(p * 3.5 + los * 17.0) - 0.5) * 0.22;
    if (d > 1.15) discard;
    float plama = (1.0 - smoothstep(0.5, 1.0, d)) * krycie * 0.55;
    // obrys kredką: cienka kreska na brzegu, przerywana (rysownik nie domyka konturu), młody kłąb wyraźniej
    float w = fwidth(d) * 1.2 + 0.015;
    float linia = 1.0 - smoothstep(w * 0.4, w, abs(d - 0.9));
    float kat = atan(p.y, p.x);
    linia *= step(0.38, szum(vec2(kat * 2.2 + los * 9.0, los * 3.0)));
    // drugi, krótki łuk w środku (zawinięcie kłębu)
    float wn = abs(length(p - vec2(0.12, 0.1)) - 0.32);
    linia = max(linia, (1.0 - smoothstep(w * 0.4, w, wn)) * step(0.62, szum(vec2(kat * 1.7 + los * 5.0, 7.0))) * 0.7);
    float kreska = linia * krycie * pow(1.0 - wiek, 0.5) * 0.85;
    // nocą światło szyldów od dołu: najmocniej u młodego kłębu, przy dolnym brzegu
    vec3 wyp = uWypelnienie + uNoc * vOdcien * uSwiatlo * (1.0 - wiek) * smoothstep(0.6, -0.9, p.y);
    float a = plama + kreska * (1.0 - plama);
    if (a < 0.004) discard;
    vec3 kolor = (wyp * plama * (1.0 - kreska) + uKreska * kreska) / a;
    gl_FragColor = vec4(kolor, a);
    #include <fog_fragment>
  }
`;

/**
 * Buduje parę nad sklepami z jedzeniem. partery: wynik zbudujPartery (lista sklepów, siatka drugiej fali);
 * szyldy: neony projektów (klikalne) do ominięcia; oko i yaw: miejsce i obrót kamery startowej.
 * Zwraca grupę 'para' (userData: ustaw(t), kleby(), zrodla, kolory() dla testów).
 */
export function zbudujPare(scena, partery, { szyldy = [], oko, yaw = 2.2 }) {
  const zrodla = wybierzZrodla(partery.lista, szyldy, oko, yaw);
  const los = losowe(20261215);
  // tło drugiej fali (src/partery.js): źródła przed nim dopiero, gdy jest widoczne (bez pary przed pustym miejscem)
  const tlo = partery.grupa.children[1];
  const naPierwszejFali = (z) => z.x > -31 && z.x < -6.5 && z.z > -23 && z.z < 40;
  for (const z of zrodla) {
    z.okres = 4.2 + los() * 1.4;
    z.faza = los();
    z.wiatr = (los() < 0.5 ? -1 : 1) * (0.5 + los() * 0.6); // w bok wzdłuż fasady (m na całe życie kłębu)
    z.odcien = ODCIENIE[Math.floor(los() * ODCIENIE.length)];
    z.pierwsza = naPierwszejFali(z);
    z.losy = Array.from({ length: KLEBOW }, () => [los(), los(), los()]);
  }
  const n = zrodla.length * KLEBOW;
  const geo = new THREE.InstancedBufferGeometry();
  const kw = new THREE.PlaneGeometry(1, 1);
  geo.index = kw.index;
  geo.setAttribute('position', kw.attributes.position);
  const aKlab = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const aWyg = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const aOdcien = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  zrodla.forEach((z, j) => { for (let i = 0; i < KLEBOW; i++) aOdcien.setXYZ(j * KLEBOW + i, ...z.odcien); });
  geo.setAttribute('aKlab', aKlab);
  geo.setAttribute('aWyg', aWyg);
  geo.setAttribute('aOdcien', aOdcien);
  geo.instanceCount = n;
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uWypelnienie: { value: new THREE.Color() }, uKreska: { value: new THREE.Color() }, uSwiatlo: { value: new THREE.Color() }, uNoc: { value: 0 },
  }]);
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: true });
  const siatka = new THREE.Mesh(geo, mat);
  siatka.name = 'para-kleby';
  siatka.frustumCulled = false; // kłęby rozsiane po całym skrzyżowaniu, miejsca zmieniane co klatkę
  siatka.raycast = () => {};
  siatka.renderOrder = 3; // po kreskach szkicu
  const grupa = new THREE.Group();
  grupa.name = 'para';
  grupa.userData.bezOdbicia = true;
  grupa.add(siatka);
  scena.add(grupa);

  // stan kłębów w chwili t: miejsce, promień, krycie, obrót, wiek
  const kleby = [];
  const ustaw = (t) => {
    kleby.length = 0;
    const widacTlo = !tlo || tlo.visible;
    zrodla.forEach((z, j) => {
      const tx = -z.n[1], tz = z.n[0]; // wzdłuż fasady
      for (let i = 0; i < KLEBOW; i++) {
        const [l1, l2, l3] = z.losy[i];
        const a = (((t / z.okres + z.faza + (i + l1 * 0.5) / KLEBOW) % 1) + 1) % 1; // wiek kłębu 0..1
        const wGore = 3.3 * (1 - (1 - a) ** 1.7) * (0.85 + 0.3 * l2);
        const odFasady = 0.55 * a ** 0.6;
        const wBok = z.wiatr * a * a + 0.14 * Math.sin(6.2832 * (a * 1.3 + l3));
        const r = 0.3 + 1.25 * a ** 0.8 + 0.12 * l2;
        const krycie = smooth(0, 0.16, a) * (1 - smooth(0.45, 1, a)) * (0.75 + 0.25 * l3) * (z.pierwsza || widacTlo ? 1 : 0);
        const k = { x: z.x + z.n[0] * odFasady + tx * wBok, y: z.y + wGore, z: z.z + z.n[1] * odFasady + tz * wBok, r, krycie, obrot: l1 * 6.28 + a * (l2 - 0.5) * 1.5, wiek: a, los: l3 };
        kleby.push(k);
        const q = j * KLEBOW + i;
        aKlab.setXYZW(q, k.x, k.y, k.z, k.r);
        aWyg.setXYZW(q, k.krycie, k.los, k.obrot, k.wiek);
      }
    });
    aKlab.needsUpdate = true;
    aWyg.needsUpdate = true;
  };

  let noc = false;
  // jedna z dwóch wersji (noc albo dzień); o zmierzchu i o świcie zmieszane (mieszajUniformy w motyw.js, zgłoszenie #52),
  // podświetlenie od dołu (uNoc) słabnie płynnie
  const ustawUniformy = (u, p, nocna) => {
    if (nocna) {
      u.uWypelnienie.value.copy(p.papier).multiplyScalar(4.0);
      u.uKreska.value.copy(p.kreska).multiplyScalar(0.38);
      u.uSwiatlo.value.setRGB(0.22, 0.17, 0.17);
    } else {
      u.uWypelnienie.value.copy(p.papier).lerp(new THREE.Color(1, 1, 1), 0.35);
      u.uKreska.value.copy(p.kreska);
      u.uSwiatlo.value.setRGB(0, 0, 0);
    }
    u.uNoc.value = nocna ? 1 : 0;
  };
  const ustawMotyw = (p) => { noc = mieszajUniformy(uniforms, ustawUniformy, p); };
  ustawMotyw(paleta());
  naZmiane(ustawMotyw);

  grupa.userData.zrodla = zrodla.map(({ x, y, z, rodzaj, budynek }) => ({ x, y, z, rodzaj, budynek }));
  grupa.userData.ustaw = ustaw;
  grupa.userData.kleby = () => kleby.map((k) => ({ ...k }));
  // kolory pary (test): najjaśniejsza składowa (nocą z podświetleniem od dołu), jasność wypełnienia i papieru
  grupa.userData.kolory = () => {
    const u = uniforms, p = paleta();
    const lum = (c) => 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
    const sw = Math.max(...ODCIENIE.flat()) * Math.max(u.uSwiatlo.value.r, u.uSwiatlo.value.g, u.uSwiatlo.value.b);
    const max = Math.max(u.uWypelnienie.value.r, u.uWypelnienie.value.g, u.uWypelnienie.value.b) + u.uNoc.value * sw;
    return { noc, max: +Math.max(max, u.uKreska.value.r, u.uKreska.value.g, u.uKreska.value.b).toFixed(3), wypelnienie: +lum(u.uWypelnienie.value).toFixed(3), papier: +lum(p.papier).toFixed(3) };
  };

  ustaw(CHWILA_STOP);
  const zamrozone = new URLSearchParams(location.search).get('ruch') === '0';
  const spokojnie = matchMedia('(prefers-reduced-motion: reduce)');
  const t0 = performance.now();
  let stoi = false, tloPrzed = !tlo || tlo.visible;
  const krok = () => {
    const stop = zamrozone || spokojnie.matches;
    const widacTlo = !tlo || tlo.visible;
    if (stop && (!stoi || widacTlo !== tloPrzed)) ustaw(CHWILA_STOP);
    else if (!stop) ustaw((performance.now() - t0) / 1000);
    stoi = stop;
    tloPrzed = widacTlo;
    requestAnimationFrame(krok);
  };
  requestAnimationFrame(krok);
  return grupa;
}
