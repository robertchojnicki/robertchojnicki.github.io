// Strona testowa modelu z Blendera (modele/bohater.glb): wypalone światło + osobne neony z poświatą.
// Kamera ta sama co w makiecie (src/kamera.js): stoi na środku skrzyżowania, obrót 360°, zoom.
// Parametry adresu (do zrzutów): ?yaw=2.3&pitch=0.28&fov=64, ?fps
import * as THREE from 'three';
import { ladowarka } from './model.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { KameraNaRogu } from './kamera.js';
import { zbudujNiebo } from './miasto.js';

const param = new URLSearchParams(location.search);
const liczba = (k, d) => (param.has(k) ? parseFloat(param.get(k)) : d);

const canvas = document.getElementById('scena');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scena = new THREE.Scene();
scena.fog = new THREE.FogExp2(0x0d0714, 0.006);
zbudujNiebo(scena);

const kamera = new THREE.PerspectiveCamera(64, 1, 0.1, 1500);
const sterowanie = new KameraNaRogu(kamera, canvas, new THREE.Vector3(-0.5, 1.65, -3.0), {
  yaw: liczba('yaw', 2.3), pitch: liczba('pitch', 0.28), fov: liczba('fov', 64),
});

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scena, kamera));
// próg 1.0: poświatę dostają tylko neony (wypalone tekstury mają jasność do 1)
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.9, 0.5, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const neony = [];
const info = document.getElementById('info');
const t0 = performance.now();

ladowarka().load(
  'modele/bohater.glb',
  (gltf) => {
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if (o.userData.neon) {
        // rurka neonowa: czysty kolor > 1 (ramka i znaki jaśniej niż paski w tle), żeby złapała bloom; miganie w pętli
        const baza = m.emissive.clone().multiplyScalar(Math.min(3.0, (m.emissiveIntensity || 6) / 6));
        o.material = new THREE.MeshBasicMaterial({ color: baza.clone() });
        neony.push({ o, baza, faza: Math.random() * 100, wadliwa: Math.random() < 0.3 });
      } else if (m.isMeshBasicMaterial) {
        // wypalona tekstura (KHR_materials_unlit): bez tonemappingu, światło jest już w obrazku
        m.toneMapped = false;
        m.fog = true;
        if (m.map) m.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
      } else if (m.transparent) {
        m.depthWrite = false; // szyba balkonu
      }
    });
    scena.add(gltf.scene);
    document.getElementById('ladowanie').style.display = 'none';
    info.textContent = `bohater.glb: ${((performance.now() - t0) / 1000).toFixed(1)} s, neony: ${neony.length}`;
    window.gotowe = true;
  },
  (e) => {
    if (e.total) document.getElementById('ladowanie').textContent = `Wczytywanie modelu… ${Math.round((100 * e.loaded) / e.total)}%`;
  },
  (err) => {
    document.getElementById('ladowanie').textContent = 'Błąd wczytywania modelu: ' + err.message;
    console.error(err);
  }
);

function rozmiar() {
  const w = window.innerWidth, h = window.innerHeight;
  const pr = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  bloom.resolution.set(w, h);
  kamera.aspect = w / h;
  kamera.updateProjectionMatrix();
}
window.addEventListener('resize', rozmiar);
rozmiar();

const fps = param.has('fps') ? document.getElementById('fps') : null;
if (fps) fps.hidden = false;
let n = 0, tf = performance.now();
const zegar = new THREE.Clock();
function klatka() {
  const t = zegar.getElapsedTime();
  sterowanie.aktualizuj();
  for (const { o, baza, faza, wadliwa } of neony) {
    let k = 1 + 0.035 * Math.sin(t * 11 + faza) * Math.sin(t * 3.1 + faza * 2);
    if (wadliwa) {
      const c = (t + faza) % 9;
      if (c < 0.6) k *= Math.sin(c * 60) > 0 ? 0.15 : 1;
      else if (c < 1.4) k *= 0.1;
    }
    o.material.color.copy(baza).multiplyScalar(k);
  }
  composer.render();
  if (fps && ++n % 30 === 0) {
    const teraz = performance.now();
    fps.textContent = `${Math.round((30 * 1000) / (teraz - tf))} fps`;
    tf = teraz;
  }
  requestAnimationFrame(klatka);
}
klatka();
