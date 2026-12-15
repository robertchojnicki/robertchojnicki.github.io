// Podpis autora jako easter egg (zgłoszenie #43): imię i nazwisko drobną kursywą wpisane w płytę chodnika przy rogu
// startowym, jak w świeży beton (miejsce wybrane przez właściciela 14.12.2026). Z kadru startowego to kilka pikseli
// skróconych perspektywą, czytelne dopiero po spojrzeniu w dół i przybliżeniu (kąt widzenia blisko 26°).
// Kolor kreski szkicu z bieżącego motywu (motyw.js), zmienia się razem z motywem. ShaderMaterial: szkic.js go nie
// przerabia (doSzkicu bierze tylko materiały Mesh*), więc napis zostaje taki, jak go narysowano.
// Sprawdza narzedzia/test_podpis.mjs.
import * as THREE from 'three';
import { paleta, naZmiane } from './motyw.js';

export const NAPIS = 'Robert Chojnicki';

// p środek napisu (na chodniku przy rogu, od kamery startowej tuż za słupem na rogu, tak że słup nie zasłania pierwszej
// litery; krawężnik ok. 0,35 m od końca napisu; chodnik ma 0,16 m), n normalna powierzchni,
// gora kierunek „w górę” liter (od kamery startowej, żeby napis czytało się stamtąd), wys wysokość płaszczyzny
// napisu w metrach (od wydłużeń górnych po dolne; wielkie litery to ok. 60% z tego)
export const MIEJSCE = { p: [-7.1, 0.16, 2.35], n: [0, 1, 0], gora: [-0.82, 0, 0.57], wys: 0.22 };

// Płótno dopasowane do napisu (litery wypełniają je od wydłużeń górnych po dolne), krój systemowy, bez pobierania.
// Zwraca też, jaką część wysokości płaszczyzny zajmują wielkie litery (do testu: wysokość liter na ekranie).
function tekstura() {
  const FONT = 'italic 700 140px Georgia, "Times New Roman", serif';
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = FONT;
  const m = g.measureText(NAPIS);
  const gora = Math.ceil(m.actualBoundingBoxAscent) + 6, dol = Math.ceil(m.actualBoundingBoxDescent) + 6;
  c.width = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + 12;
  c.height = gora + dol;
  g.font = FONT; // zmiana rozmiaru płótna zeruje ustawienia kontekstu
  g.fillStyle = '#fff';
  g.textBaseline = 'alphabetic';
  g.fillText(NAPIS, 6 + m.actualBoundingBoxLeft, gora);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  return { t, aspekt: c.width / c.height, wielkie: g.measureText('R').actualBoundingBoxAscent / c.height };
}

/** Dodaje napis do sceny w MIEJSCE. Zwraca siatkę (nazwa podpis-autora). */
export function zbudujPodpis(scena) {
  const m = MIEJSCE;
  const { t, aspekt, wielkie } = tekstura();
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMapa: { value: t }, uKolor: { value: new THREE.Color() } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D uMapa; uniform vec3 uKolor; varying vec2 vUv; void main() { float a = texture2D(uMapa, vUv).a; if (a < 0.02) discard; gl_FragColor = vec4(uKolor, a); }',
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const ustawKolor = (p) => mat.uniforms.uKolor.value.copy(p.kreska);
  ustawKolor(paleta());
  naZmiane(ustawKolor);
  const siatka = new THREE.Mesh(new THREE.PlaneGeometry(m.wys * aspekt, m.wys), mat);
  siatka.name = 'podpis-autora';
  siatka.userData.napis = NAPIS;
  siatka.userData.wielkie = wielkie; // ułamek wysokości płaszczyzny: wielkie litery (narzedzia/test_podpis.mjs)
  siatka.userData.bezOdbicia = true;
  const n = new THREE.Vector3(...m.n).normalize();
  const gora = new THREE.Vector3(...m.gora).normalize();
  const prawo = new THREE.Vector3().crossVectors(gora, n).normalize();
  siatka.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(prawo, gora, n));
  siatka.position.set(...m.p).addScaledVector(n, 0.015);
  scena.add(siatka);
  return siatka;
}
