// Fragmenty sceny zbudowane w Blenderze (blender/skrypty) z wypalonym światłem: modele/*.glb.
// Model leży w tym samym układzie co makieta (x = wschód wzdłuż Changsha St, y = góra, z = południe wzdłuż
// Portland St), więc wstawiamy go bez przesuwania. Kostki makiety w strefach modelu są wyłączane
// (miasto.js, ulica.js, neony.js), żeby nic się nie dublowało.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { zWersja } from './wersja.js';

// Geometria modeli jest skompresowana (Draco); dekoder z tego samego CDN co three.js (wersja jak w importmap).
const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
export const ladowarka = () => new GLTFLoader().setDRACOLoader(draco);

// Prostokąty (x, z) zajęte przez bryły z modelu: tu makieta nie rysuje budynków, szyldów ani parteru.
export const STREFY_MODELU = [
  { x: [-31, -8], z: [3, 17.8] }, // róg SW: Cheung Hing House
  { x: [-31, -8], z: [-23, -9.5] }, // budynek ze świecącym balkonem (północna strona Changsha)
  { x: [-31, -8], z: [17.8, 40] }, // pierzeja Portland Street na południe od rogu (modele/portland.glb)
  { x: [-31, -4], z: [-80, -23] }, // Portland Street na północ, strona zachodnia (modele/pn.glb)
  { x: [-57, -31], z: [-52, -9.5] }, // Changsha Street na zachód, strona północna (modele/zach.glb)
  { x: [-57, -31], z: [3, 72] }, // Changsha Street na zachód, strona południowa i wieża za nią (modele/zach.glb)
  { x: [-31, -8], z: [40, 72] }, // Portland Street dalej na południe (modele/zach.glb)
  { x: [4, 56], z: [-52, -2] }, // wschód, na północ od Changsha: blok za skwerem, Changsha na wschód (modele/ne.glb)
  { x: [4, 56], z: [2, 75] }, // wschód, na południe od Changsha: fasady za skwerem, blok przy Portland (modele/se.glb)
];
export const wStrefie = (x, z, zapas = 0) =>
  STREFY_MODELU.some((s) => x > s.x[0] - zapas && x < s.x[1] + zapas && z > s.z[0] - zapas && z < s.z[1] + zapas);

// Jasność rurek na stronie: emisja z Blendera (moc) -> kolor > 1 dla bloomu (jak w neony.js: rama ~2, paski ~0,9).
const JASNOSC_NEONU = (moc) => Math.min(2.6, moc / 4.5);

/**
 * Wczytuje model i przygotowuje go dla makiety:
 * - wypalone obiekty (KHR_materials_unlit): bez tonemappingu, z mgłą; jasność = opcje.jasnosc
 * - neony: grupowane w szyldy jak w neony.js (userData.materialy, wymiary, projekt), żeby działało migotanie,
 *   bloom, podświetlenie pod kursorem i podjazd kamery.
 * - pojawianie (ms albo funkcja zwracająca ms): fragment doładowany w tle wchodzi łagodnie (przezroczystość 0 -> 1), bez skoku w kadrze.
 */
export async function wczytajModel(scena, url, { jasnosc = 1.0, pojawianie = 0, maleTekstury = false } = {}) {
  const gltf = await ladowarka().loadAsync(zWersja(url));
  if (maleTekstury) zmniejszTekstury(gltf.scene);
  const korzen = gltf.scene;
  korzen.name = 'model-' + url.split('/').pop();
  const wgSzyldu = new Map();
  korzen.updateMatrixWorld(true);
  const siatki = [];
  korzen.traverse((o) => o.isMesh && siatki.push(o));
  for (const o of siatki) {
    const m = o.material;
    if (o.userData.neon) {
      const klucz = o.userData.szyld || (o.name.startsWith('fabryka_dol') ? 'fabryka_dol' : o.name.split('_')[0]);
      if (!wgSzyldu.has(klucz)) wgSzyldu.set(klucz, []);
      wgSzyldu.get(klucz).push(o);
    } else if (m.isMeshBasicMaterial) {
      m.toneMapped = false;
      m.fog = true;
      m.color.setScalar(jasnosc);
      if (m.map) m.map.anisotropy = 8;
      o.userData.wypalony = true;
    } else if (m.transparent) {
      m.depthWrite = false; // szyba balkonu
      o.userData.bezOdbicia = true;
    }
  }
  const szyldy = [];
  for (const [klucz, czesci] of wgSzyldu) {
    const box = new THREE.Box3();
    czesci.forEach((c) => box.expandByObject(c));
    const srodek = box.getCenter(new THREE.Vector3());
    const rozm = box.getSize(new THREE.Vector3());
    const g = new THREE.Group();
    g.name = 'szyld-' + klucz;
    g.position.copy(srodek);
    // płaszczyzna szyldu: oś o najmniejszym rozmiarze w poziomie to normalna (lokalne +z jak w neony.js)
    if (rozm.x < rozm.z) g.rotation.y = Math.PI / 2;
    korzen.add(g);
    g.updateMatrixWorld(true);
    const materialy = [];
    for (const c of czesci) {
      const moc = c.material.emissiveIntensity || 4.5;
      const baza = c.material.emissive.clone().multiplyScalar(JASNOSC_NEONU(moc));
      const mb = new THREE.MeshBasicMaterial({ color: baza.clone() });
      c.material = mb;
      materialy.push({ m: mb, baza });
      const projekt = c.userData.projekt;
      delete c.userData.projekt; // projekt niesie grupa (raycast szuka go w górę drzewa)
      if (projekt) g.userData.projekt = projekt;
      g.attach(c);
    }
    g.userData.materialy = materialy;
    g.userData.wymiary = { w: Math.max(rozm.x, rozm.z), h: rozm.y };
    g.userData.wadliwa = Math.random() < 0.35 ? Math.floor(Math.random() * materialy.length) : -1;
    g.userData.faza = Math.random() * 100;
    szyldy.push(g);
  }
  const ms = typeof pojawianie === 'function' ? pojawianie() : pojawianie; // funkcja: decyzja dopiero po wczytaniu
  if (ms > 0) pojawSie(korzen, ms);
  scena.add(korzen);
  return { korzen, szyldy, klikalne: szyldy.filter((s) => s.userData.projekt) };
}

// Telefon: tekstury wypalone w Blenderze (2048 i 1024 px) zajmują w karcie graficznej ok. 280 MB, za dużo dla
// iPhone'a. Przed pierwszym rysowaniem zmniejszamy je o połowę boku (2048 -> 1024, 1024 -> 512), czyli do 1/4 pamięci.
// Tekstury szyldów (*_szyld, napisy) zostają w pełnym rozmiarze, żeby napisy były ostre. Same pliki .glb bez zmian.
function zmniejszTekstury(korzen) {
  const mniejsze = new Map(); // obraz -> zmniejszona kopia (kilka tekstur może mieć ten sam obraz)
  const gotowe = new Set(); // tekstura wspólna dla kilku siatek: zmniejszona tylko raz
  korzen.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      const t = m.map;
      const obraz = t?.image;
      if (!obraz || gotowe.has(t) || /szyld/.test(t.name) || obraz.width < 1024) continue;
      if (!mniejsze.has(obraz)) {
        const c = document.createElement('canvas');
        c.width = obraz.width / 2;
        c.height = obraz.height / 2;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(obraz, 0, 0, c.width, c.height);
        mniejsze.set(obraz, c);
      }
      t.image = mniejsze.get(obraz);
      t.needsUpdate = true;
      gotowe.add(t);
    }
  });
  for (const obraz of mniejsze.keys()) obraz.close?.(); // ImageBitmap z ładowarki: pełny rozmiar od razu zwolniony
}

// Łagodne pojawienie się fragmentu: materiały na chwilę przezroczyste, potem z powrotem jak były
// (własna pętla requestAnimationFrame, żeby pętla klatki w main.js nie musiała o tym wiedzieć).
function pojawSie(korzen, ms) {
  const mat = new Map();
  korzen.traverse((o) => o.isMesh && !mat.has(o.material) && mat.set(o.material, { transparent: o.material.transparent, opacity: o.material.opacity }));
  for (const [m, z] of mat) Object.assign(m, { transparent: true, opacity: 0, needsUpdate: !z.transparent });
  const t0 = performance.now();
  const krok = (teraz) => {
    const a = Math.min(1, (teraz - t0) / ms);
    for (const [m, z] of mat) m.opacity = z.opacity * a * a * (3 - 2 * a);
    if (a < 1) return requestAnimationFrame(krok);
    for (const [m, z] of mat) Object.assign(m, { transparent: z.transparent, opacity: z.opacity, needsUpdate: !z.transparent });
  };
  requestAnimationFrame(krok);
}
