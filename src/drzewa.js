// Drzewa skwerów (zgłoszenie #39): figowce jak na skwerach Hongkongu. Pień lekko pochylony, z rozszerzoną stopą,
// rozwidla się w 3-5 konarów; korona z kilku nieregularnych kęp liści na końcach konarów i jednej nad pniem;
// z konarów zwisają korzenie powietrzne; wokół pnia żeliwna krata z niską barierką albo murek z płytek. Każde drzewo inne
// (wysokość, pochylenie, liczba i rozłożenie kęp, osłona) z ziarna.
// Bryły to trzy siatki na drzewo (drewno, liście, osłona), każda o promieniu do 4 m: szkic (src/szkic.js,
// drobnaUliczna) kładzie je na papier, a cały rysunek (kora, kępy liści, kreskowanie cienia, krata z barierką) robi kreska
// z userData.kreskiSzkicu w układzie drzewa, jak przy latarni i taksówce. Bez szkicu (?szkic=0) drewno i liście
// zostają w kolorze.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const MAT = {
  drewno: new THREE.MeshStandardMaterial({ color: 0x2a1e18, roughness: 0.9 }),
  liscie: new THREE.MeshStandardMaterial({ color: 0x14301c, roughness: 0.9 }),
  krata: new THREE.MeshStandardMaterial({ color: 0x2c2c30, roughness: 0.6, metalness: 0.4 }),
  murek: new THREE.MeshStandardMaterial({ color: 0x6a6266, roughness: 0.9 }),
};

// generator z ziarnem (mulberry32): bliskie ziarna dają zupełnie inne drzewa
function losowy(ziarno) {
  let s = ziarno | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const GORA = V(0, 1, 0);

// Bryły jako proste listy { poz, ind } (bez normalnych i UV), scalane na końcu w jedną siatkę z indeksem: szybciej niż
// mergeGeometries na pełnych geometriach (budowa drzew liczy się do czasu ładowania).
function bryla(g) {
  const poz = Array.from(g.attributes.position.array), ind = Array.from(g.index.array);
  g.dispose();
  return { poz, ind };
}
function scal(lista) {
  const poz = [], ind = [];
  for (const b of lista) {
    const o = poz.length / 3;
    for (const v of b.poz) poz.push(v);
    for (const i of b.ind) ind.push(i + o);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3));
  g.setIndex(ind);
  g.computeVertexNormals();
  return g;
}

// walec między punktami a i b (promienie ra przy a, rb przy b)
function walec(a, b, ra, rb, n = 7) {
  const d = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.CylinderGeometry(rb, ra, d.length(), n, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(GORA, d.clone().normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return bryla(g);
}
function pudlo([w, h, d], [x, y, z]) { return bryla(new THREE.BoxGeometry(w, h, d).translate(x, y, z)); }

// kula z podziałem (42 wierzchołki, 80 trójkątów), wspólna dla wszystkich kęp
let KULA = null;
function kula() {
  if (KULA) return KULA;
  const g = new THREE.IcosahedronGeometry(1, 1);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  KULA = bryla(mergeVertices(g));
  return KULA;
}
// kępa liści: kula z wierzchołkami odsuniętymi losowo, spłaszczona
function kepa(c, r, splaszcz, los) {
  const { poz, ind } = kula();
  const p = new Array(poz.length);
  for (let i = 0; i < poz.length; i += 3) {
    const o = (0.9 + los() * 0.16) * r;
    p[i] = poz[i] * o + c.x;
    p[i + 1] = poz[i + 1] * o * splaszcz + c.y;
    p[i + 2] = poz[i + 2] * o + c.z;
  }
  return { poz: p, ind };
}

// rysunek: odcinki w układzie drzewa, jak rysunek() w ulica.js, ale na Vector3 (kopia, żeby ulica.js zmieniać jak
// najmniej; ulicę przebudowuje osobna praca)
function rysunek(o) {
  const k = (o.userData.kreskiSzkicu ??= []);
  const odc = (a, b, g = 0.014, j = 0.75) => k.push([a.x, a.y, a.z, b.x, b.y, b.z, g, j]);
  const lamana = (pkt, g, j, zamknieta = false) => {
    for (let i = 0; i + 1 < pkt.length; i++) odc(pkt[i], pkt[i + 1], g, j);
    if (zamknieta) odc(pkt[pkt.length - 1], pkt[0], g, j);
  };
  return { odc, lamana };
}

// Drzewo w (x, z) na posadzce o wysokości y0. s: skala, ziarno: kształt, oslona: 'krata' albo 'murek'.
export function drzewo(grupa, [x, z], { s: skala = 1, ziarno = 1, oslona = 'krata', y0 = 0.27 } = {}) {
  const los = losowy(ziarno * 7919 + 13);
  const s = skala * (0.88 + los() * 0.26); // własna wielkość drzewa
  const d = new THREE.Group();
  d.name = 'drzewo';
  const { odc, lamana } = rysunek(d);
  const czesci = { konary: 0, kepy: 0, korzenie: 0, oslona }; // dla testu (narzedzia/test_drzewa.mjs)

  // ---- pień: od stopy w górę, lekko pochylony i wygięty ----
  const hP = (1.7 + los() * 0.6) * s;
  const kier = los() * Math.PI * 2, pochyl = (0.08 + los() * 0.14) * s;
  const pien = [];
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    pien.push(V(Math.cos(kier) * pochyl * t * t + Math.sin(t * 5 + kier) * 0.03 * s, y0 + hP * t, Math.sin(kier) * pochyl * t * t));
  }
  const rP = (t) => (0.2 - 0.07 * t) * s;
  const drewno = [];
  for (let i = 0; i < 4; i++) drewno.push(walec(pien[i], pien[i + 1], rP(i / 4), rP((i + 1) / 4)));
  // stopa pnia rozszerzona (korzenie wchodzą w ziemię)
  drewno.push(walec(V(pien[0].x, y0 - 0.02, pien[0].z), V(pien[0].x, y0 + 0.35 * s, pien[0].z), 0.32 * s, rP(0.2), 9));
  const szczyt = pien[4];

  // ---- konary i kępy liści ----
  const nK = 3 + Math.floor(los() * 3); // 3-5 konarów
  const kepy = []; // { c, r, sp }
  // grono kęp: główna kępa i kilka mniejszych przy niej (wyżej i w bok), żeby obrys korony był nierówny jak listowie
  const grono = (c, r, n) => {
    kepy.push({ c, r, sp: 0.66 + los() * 0.14 });
    for (let i = 0; i < n; i++) {
      const a = los() * Math.PI * 2, rr = r * (0.55 + los() * 0.2);
      kepy.push({ c: c.clone().add(V(Math.cos(a) * r * 0.7, (0.15 + los() * 0.35) * r, Math.sin(a) * r * 0.7)), r: rr, sp: 0.7 + los() * 0.15 });
    }
  };
  const konary = [];
  for (let i = 0; i < nK; i++) {
    const a = kier + (i / nK) * Math.PI * 2 + (los() - 0.5) * 0.9;
    const wzn = 0.55 + los() * 0.45; // kąt nad poziomem
    const dl = (1.1 + los() * 0.7) * s;
    const start = pien[3 + (i % 2)].clone();
    const kat = V(Math.cos(a) * Math.cos(wzn), Math.sin(wzn), Math.sin(a) * Math.cos(wzn));
    const srodek = start.clone().addScaledVector(kat, dl * 0.5).add(V(0, 0.12 * s, 0));
    const koniec = start.clone().addScaledVector(kat, dl);
    drewno.push(walec(start, srodek, 0.1 * s, 0.075 * s, 6), walec(srodek, koniec, 0.075 * s, 0.04 * s, 5));
    konary.push([start, srodek, koniec]);
    // gałązka w bok z połowy konaru
    const bok = srodek.clone().add(V(Math.cos(a + 1.2) * 0.5 * s, 0.35 * s, Math.sin(a + 1.2) * 0.5 * s));
    drewno.push(walec(srodek, bok, 0.045 * s, 0.025 * s, 5));
    konary.push([srodek, bok]);
    grono(koniec.clone().add(V(0, 0.3 * s, 0)), (0.7 + los() * 0.25) * s, 2 + Math.floor(los() * 2));
  }
  czesci.konary = nK;
  // kępa nad pniem, wyżej (spina koronę)
  grono(szczyt.clone().add(V(0, 1.2 * s, 0)), (0.85 + los() * 0.25) * s, 3);
  czesci.kepy = kepy.length;

  const geoDrewno = scal(drewno);
  const geoLiscie = scal(kepy.map((q) => kepa(q.c, q.r, q.sp, los)));
  const mD = new THREE.Mesh(geoDrewno, MAT.drewno);
  mD.name = 'drzewo-drewno';
  const mL = new THREE.Mesh(geoLiscie, MAT.liscie);
  mL.name = 'drzewo-korona';
  d.add(mD, mL);

  // ---- rysunek: kora ----
  // pionowe, lekko faliste bruzdy wokół pnia i kilka sęków
  const nB = 7;
  for (let b = 0; b < nB; b++) {
    const ka = (b / nB) * Math.PI * 2 + los() * 0.3;
    const pkt = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const q = Math.min(3, Math.floor(t * 4)), u = t * 4 - q;
      const c = pien[q].clone().lerp(pien[q + 1], u);
      const rr = rP(t) * 1.03 + (t < 0.12 ? (0.12 - t) * 1.0 * s : 0);
      const aa = ka + Math.sin(t * 9 + b) * 0.12;
      pkt.push(V(c.x + Math.cos(aa) * rr, c.y, c.z + Math.sin(aa) * rr));
    }
    lamana(pkt, 0.012, 0.7);
  }
  for (let i = 0; i < 4; i++) {
    const t = 0.25 + los() * 0.6, a = los() * Math.PI * 2;
    const c = pien[Math.floor(t * 4)].clone().lerp(pien[Math.floor(t * 4) + 1], t * 4 - Math.floor(t * 4));
    const rr = rP(t) * 1.04, sek = [];
    for (let j = 0; j <= 6; j++) {
      const f = (j / 6) * Math.PI * 2;
      sek.push(V(c.x + Math.cos(a + Math.cos(f) * 0.3) * rr, c.y + Math.sin(f) * 0.06 * s, c.z + Math.sin(a + Math.cos(f) * 0.3) * rr));
    }
    lamana(sek, 0.01, 0.6);
  }
  // korzenie u stopy: kilka łuków rozchodzących się po posadzce
  for (let i = 0; i < 5; i++) {
    const a = kier + (i / 5) * Math.PI * 2 + los() * 0.5;
    const pkt = [];
    for (let j = 0; j <= 4; j++) {
      const t = j / 4, rr = (0.2 + t * 0.4) * s;
      pkt.push(V(pien[0].x + Math.cos(a + t * 0.3) * rr, y0 + 0.3 * s * (1 - t) * (1 - t) + 0.01, pien[0].z + Math.sin(a + t * 0.3) * rr));
    }
    lamana(pkt, 0.012, 0.7);
  }
  // konary: dwie kreski wzdłuż (po bokach) i przewężenia
  for (const kon of konary) {
    for (let i = 0; i + 1 < kon.length; i++) {
      const a = kon[i], b = kon[i + 1];
      const dd = new THREE.Vector3().subVectors(b, a).normalize();
      const bok = new THREE.Vector3().crossVectors(dd, GORA).normalize();
      if (bok.lengthSq() < 0.5) bok.set(1, 0, 0);
      const ra = (i === 0 ? 0.1 : 0.06) * s;
      for (const z of [-1, 1]) odc(a.clone().addScaledVector(bok, z * ra), b.clone().addScaledVector(bok, z * ra * 0.6), 0.011, 0.7);
    }
  }

  // ---- rysunek: korona ----
  // na powierzchni każdej kępy: łuki „miseczki” (dolne brzegi kiści liści, jak rysownik szkicuje listowie),
  // gęściej po stronie cienia i od spodu; spód kępy domknięty falbaną z łuków; po stronie cienia krótkie
  // ukośne kreskowanie. Kreski lekko nad powierzchnią (siatka na papierze zasłania te z tyłu).
  const cien = V(0.45, -0.75, 0.5).normalize(); // strona cienia (słońce z góry, od północnego zachodu)
  const nPow = V(), a1 = V(), a2 = V(), pP = V();
  for (const q of kepy) {
    const ile = Math.round(30 * (q.r / s) * (q.r / s)) + 6;
    for (let i = 0; i < ile; i++) {
      // punkt na elipsoidzie kępy (rozkład równomierny na sferze, potem spłaszczenie)
      const u = los() * 2 - 1, f = los() * Math.PI * 2, rr = Math.sqrt(1 - u * u);
      nPow.set(rr * Math.cos(f), u, rr * Math.sin(f));
      const wCieniu = nPow.dot(cien);
      if (wCieniu < -0.6 && los() < 0.35) continue; // strona światła: trochę rzadziej
      pP.set(nPow.x * q.r * 1.07, nPow.y * q.r * q.sp * 1.07, nPow.z * q.r * 1.07).add(q.c);
      a1.crossVectors(GORA, nPow);
      if (a1.lengthSq() < 0.01) a1.set(1, 0, 0);
      a1.normalize();
      a2.crossVectors(nPow, a1).normalize(); // w górę po powierzchni
      const w = (0.16 + los() * 0.12) * s;
      const luk = [];
      for (let j = 0; j <= 4; j++) {
        const t = Math.PI * (j / 4);
        luk.push(pP.clone().addScaledVector(a1, Math.cos(t) * w).addScaledVector(a2, -Math.sin(t) * w * 0.55));
      }
      lamana(luk, 0.011 + los() * 0.004, 0.55 + Math.max(0, wCieniu) * 0.35);
      // kreskowanie cienia: 2-3 krótkie równoległe kreski pod łukiem
      if (wCieniu > 0.1) {
        const hk = a1.clone().multiplyScalar(0.7).addScaledVector(a2, -0.7);
        const nh = wCieniu > 0.45 ? 3 : 2;
        for (let h = 0; h < nh; h++) {
          const o = pP.clone().addScaledVector(a2, -w * (0.5 + h * 0.25)).addScaledVector(a1, (h - (nh - 1) / 2) * w * 0.3);
          odc(o.clone().addScaledVector(hk, -w * 0.45), o.clone().addScaledVector(hk, w * 0.45), 0.009, 0.45 + wCieniu * 0.3);
        }
      }
    }
    // falbana pod dużą kępą: pierścień z łuków na wysokości ok. 1/3 od spodu
    if (q.r < 0.65 * s) continue;
    const nF = Math.round(8 + 8 * (q.r / s));
    const yF = q.c.y - q.r * q.sp * 0.62, rF = q.r * 0.8;
    for (let i = 0; i < nF; i++) {
      const f0 = (i / nF) * Math.PI * 2, f1 = ((i + 1) / nF) * Math.PI * 2;
      const luk = [];
      for (let j = 0; j <= 3; j++) {
        const f = f0 + ((f1 - f0) * j) / 3;
        luk.push(V(q.c.x + Math.cos(f) * rF * 1.02, yF - Math.sin((Math.PI * j) / 3) * 0.1 * s, q.c.z + Math.sin(f) * rF * 1.02));
      }
      lamana(luk, 0.013, 0.8);
    }
  }

  // ---- korzenie powietrzne figowca: cienkie, lekko faliste kreski zwisające z konarów ----
  for (let i = 0; i < konary.length; i += 2) {
    const [a, b] = konary[i];
    const n = 2 + Math.floor(los() * 3);
    for (let j = 0; j < n; j++) {
      const p = a.clone().lerp(b, 0.3 + los() * 0.6);
      const dl = (0.5 + los() * 0.8) * s;
      const pkt = [];
      for (let m = 0; m <= 4; m++) pkt.push(V(p.x + Math.sin(m * 1.7 + j) * 0.03, p.y - (dl * m) / 4, p.z + Math.cos(m * 1.3 + j) * 0.03));
      lamana(pkt, 0.009, 0.55);
      czesci.korzenie++;
    }
  }

  // ---- osłona pnia ----
  const pod = [];
  if (oslona === 'krata') {
    // żeliwna krata w posadzce: kwadratowa rama, otwór na pień, promieniste pręty i dwa pierścienie
    const R = 0.75 * s, rO = 0.3 * s, yk = y0 + 0.025;
    pod.push(pudlo([2 * R, 0.04, 2 * R], [0, y0 + 0.005, 0]));
    const naroz = [V(-R, yk, -R), V(R, yk, -R), V(R, yk, R), V(-R, yk, R)];
    lamana(naroz, 0.014, 0.8, true);
    lamana(naroz.map((p) => p.clone().multiplyScalar(0.93).setY(yk)), 0.01, 0.6, true);
    for (const rr of [rO, rO + (R - rO) * 0.4, rO + (R - rO) * 0.75]) {
      const pkt = [];
      for (let i = 0; i <= 20; i++) pkt.push(V(Math.cos((i / 20) * Math.PI * 2) * rr, yk, Math.sin((i / 20) * Math.PI * 2) * rr));
      lamana(pkt, 0.01, 0.7);
    }
    for (let i = 0; i < 16; i++) {
      const f = (i / 16) * Math.PI * 2, c = Math.cos(f), sn = Math.sin(f);
      const m = R * 0.93 / Math.max(Math.abs(c), Math.abs(sn)); // do ramy
      odc(V(c * rO, yk, sn * rO), V(c * m, yk, sn * m), 0.009, 0.6);
    }
    // niska żeliwna barierka wokół kraty (jak przy drzewach na chodnikach Hongkongu): słupki w narożnikach z gałkami,
    // dwie poręcze i gęste pionowe pręty; wystaje nad murek skweru, więc osłonę widać z ulicy
    const B = R + 0.06, H = 0.95 * s, nar = [[-B, -B], [B, -B], [B, B], [-B, B]];
    for (const [px, pz] of nar) {
      pod.push(pudlo([0.07, H, 0.07], [px, y0 + H / 2, pz]));
      odc(V(px - 0.035, y0, pz), V(px - 0.035, y0 + H, pz), 0.012, 0.8);
      odc(V(px + 0.035, y0, pz), V(px + 0.035, y0 + H, pz), 0.012, 0.8);
      const g = [];
      for (let i = 0; i <= 8; i++) { const f = (i / 8) * Math.PI * 2; g.push(V(px + Math.cos(f) * 0.05, y0 + H + 0.05 + Math.sin(f) * 0.05, pz)); }
      lamana(g, 0.01, 0.75);
    }
    for (let k = 0; k < 4; k++) {
      const [ax, az] = nar[k], [bx, bz] = nar[(k + 1) % 4];
      const wzdl = ax === bx; // bok wzdłuż z
      for (const y of [y0 + H - 0.03, y0 + H * 0.42]) {
        pod.push(pudlo(wzdl ? [0.04, 0.04, 2 * B] : [2 * B, 0.04, 0.04], [(ax + bx) / 2, y, (az + bz) / 2]));
        odc(V(ax, y + 0.02, az), V(bx, y + 0.02, bz), 0.012, 0.8);
        odc(V(ax, y - 0.02, az), V(bx, y - 0.02, bz), 0.009, 0.55);
      }
      const n = Math.round((2 * B) / 0.13);
      for (let i = 1; i < n; i++) {
        const t = i / n, px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
        odc(V(px, y0 + 0.06, pz), V(px, y0 + H - 0.05, pz), 0.009, 0.65);
      }
    }
  } else {
    // murek wokół pnia: niski kwadrat z płytek z jaśniejszą czapą; w środku ziemia
    const R = 0.8 * s, gr = 0.16, h = 0.42;
    for (const [w, dd, px, pz] of [[2 * R, gr, 0, -R], [2 * R, gr, 0, R], [gr, 2 * R - gr, -R, 0], [gr, 2 * R - gr, R, 0]]) {
      pod.push(pudlo([w, h, dd], [px, y0 + h / 2, pz]));
    }
    const yC = y0 + h;
    for (const rr of [R + gr / 2, R - gr / 2]) lamana([V(-rr, yC, -rr), V(rr, yC, -rr), V(rr, yC, rr), V(-rr, yC, rr)], 0.013, 0.8, true);
    const zew = R + gr / 2;
    for (const [ax, az, bx, bz, nx, nz] of [[-zew, -zew, zew, -zew, 0, -1], [zew, -zew, zew, zew, 1, 0], [zew, zew, -zew, zew, 0, 1], [-zew, zew, -zew, -zew, -1, 0]]) {
      const A = V(ax, 0, az), B = V(bx, 0, bz);
      odc(A.clone().setY(y0 + 0.01), B.clone().setY(y0 + 0.01), 0.013, 0.8); // dół ściany
      odc(A.clone().setY(yC - 0.06), B.clone().setY(yC - 0.06), 0.009, 0.55); // spód czapy
      odc(A.clone().setY(yC), A.clone().setY(y0), 0.012, 0.75); // narożnik
      // spoiny płytek: rząd w połowie wysokości i pionowe co ok. 0,3 m, przesunięte w rzędach
      odc(A.clone().setY(y0 + h * 0.45), B.clone().setY(y0 + h * 0.45), 0.008, 0.45);
      const n = Math.round((2 * zew) / 0.3);
      for (let i = 1; i < n; i++) {
        const p = A.clone().lerp(B, i / n).add(V(nx * 0.005, 0, nz * 0.005));
        const p2 = A.clone().lerp(B, Math.min(1, (i + 0.5) / n)).add(V(nx * 0.005, 0, nz * 0.005));
        odc(p.clone().setY(y0 + 0.01), p.clone().setY(y0 + h * 0.45), 0.008, 0.45);
        if (i < n - 1) odc(p2.clone().setY(y0 + h * 0.45), p2.clone().setY(yC - 0.06), 0.008, 0.45);
      }
    }
    // ziemia w środku: kilka grudek
    for (let i = 0; i < 9; i++) {
      const a = los() * Math.PI * 2, rr = (0.3 + los() * 0.4) * s, c = V(Math.cos(a) * rr, yC - 0.08, Math.sin(a) * rr);
      odc(c, c.clone().add(V(0.05, 0, 0.02)), 0.01, 0.5);
    }
  }
  const mO = new THREE.Mesh(scal(pod), oslona === 'krata' ? MAT.krata : MAT.murek);
  mO.name = 'drzewo-oslona';
  d.add(mO);

  d.userData.czesci = czesci;
  d.position.set(x, 0, z);
  grupa.add(d);
  return d;
}
