// Latarnia na rogu (x -5,0, z 3,8), najbliższa w kadrze startowym (zgłoszenie #40). Model z Blendera
// (blender/skrypty/zbuduj.py, „latarnia na rogu”) ma ją jako gładki walec z prostym prętem i pudełkiem oprawy,
// zapieczony w siatce parteru. Tu wycinamy z modelu te trójkąty, a na ich miejscu ulica.js stawia latarnię
// z pełnym detalem (cokół z drzwiczkami, obejmy, wygięte ramię, tabliczka z numerem, naklejki).
// Wypalone w modelu światło latarni (plama na chodniku) zostaje.
import * as THREE from 'three';

// oko: punkt startowy kamery (x, z; src/main.js), z którego widać latarnię z bliska
export const LATARNIA_ROGU = { x: -5.0, z: 3.8, wysiegnik: [0.6, -0.8], wys: 10.5, oko: [1.0, -1.5] };

// Czy punkt (układ świata) należy do słupa, ramienia albo oprawy latarni z modelu (wymiary z zbuduj.py z zapasem:
// słup o promieniu 0,11 do wysokości wys, pręt ramienia 0,05 od wys - 0,3 do oprawy, oprawa 0,7 x 0,35 x 0,18 m
// w odległości 1,6 m wzdłuż wysięgnika).
const { x: LX, z: LZ, wysiegnik: [WX, WZ], wys: WYS } = LATARNIA_ROGU;
const GLOWA = new THREE.Vector3(LX + WX * 1.6, WYS, LZ + WZ * 1.6);
const A = new THREE.Vector3(LX, WYS - 0.3, LZ), AB = GLOWA.clone().setY(WYS + 0.1).sub(A);
const t = new THREE.Vector3();
function wLatarni(v) {
  if (v.y > -0.05 && v.y < WYS + 0.06 && Math.hypot(v.x - LX, v.z - LZ) < 0.135) return true; // słup
  const u = THREE.MathUtils.clamp(t.copy(v).sub(A).dot(AB) / AB.lengthSq(), 0, 1);
  if (t.copy(A).addScaledVector(AB, u).distanceTo(v) < 0.075) return true; // ramię
  return Math.abs(v.x - GLOWA.x) < 0.37 && Math.abs(v.z - GLOWA.z) < 0.2 && v.y > WYS - 0.14 && v.y < WYS + 0.12; // oprawa i klosz
}

// Usuwa z siatek modelu trójkąty, których wszystkie wierzchołki leżą w latarni. Zwraca liczbę usuniętych.
// Założenia (bohater.glb, 15.12.2026): siatki bez grup materiałów (jeden prymityw na siatkę) i bez geometrii
// wspólnej dla kilku węzłów; siatkę z grupami pomijamy, bo wycięcie przesunęłoby ich zakresy.
export function wytnijLatarnieModelu(korzen) {
  korzen.updateMatrixWorld(true);
  const okolica = new THREE.Box3(new THREE.Vector3(LX - 0.4, -0.1, Math.min(LZ, GLOWA.z) - 0.4), new THREE.Vector3(Math.max(LX, GLOWA.x) + 0.5, WYS + 0.3, Math.max(LZ, GLOWA.z) + 0.4));
  const box = new THREE.Box3(), v = new THREE.Vector3();
  let usuniete = 0;
  korzen.traverse((o) => {
    if (!o.isMesh || o.geometry.groups.length) return;
    const g = o.geometry, poz = g.attributes.position;
    if (!g.boundingBox) g.computeBoundingBox();
    if (!box.copy(g.boundingBox).applyMatrix4(o.matrixWorld).intersectsBox(okolica)) return;
    const w = new Uint8Array(poz.count);
    for (let i = 0; i < poz.count; i++) w[i] = wLatarni(v.fromBufferAttribute(poz, i).applyMatrix4(o.matrixWorld)) ? 1 : 0;
    const stary = g.index ? g.index.array : null;
    const n = stary ? stary.length : poz.count;
    const nowy = [];
    for (let i = 0; i < n; i += 3) {
      const a = stary ? stary[i] : i, b = stary ? stary[i + 1] : i + 1, c = stary ? stary[i + 2] : i + 2;
      if (w[a] && w[b] && w[c]) usuniete++;
      else nowy.push(a, b, c);
    }
    if (nowy.length === n) return;
    g.setIndex(nowy);
    g.computeBoundingBox();
    g.computeBoundingSphere();
  });
  return usuniete;
}
