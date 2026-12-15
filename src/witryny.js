// Witryny z easter eggami pod trzema neonami projektów (zgłoszenie #21): AKITARA (storyboard, rolki filmu, mały ekran
// z zapętloną animacją, kartka APPROVED), REDACT (dokumenty z czarnymi paskami i [PESEL], pieczątki, niszczarka,
// laptop z przekreślonym Wi-Fi), DROKMO (makak z wokseli, Mac z poranną gazetą). Nocą (motyw ciemny) DROKMO zmienia się
// w MUU: neon czyta MUU, a w witrynie zamiast makaka siedzi Muu (duk czerwononogi). Klik w neon dalej otwiera Drokmo.
//
// Styl: ten sam szkic co reszta makiety (papier, niebieski tusz, jeden kolor projektu). Wszystko jest narysowane:
// - drobny detal (kartki, ekrany, napisy, korek tablicy) to rysunek na płótnie 2D w jednym atlasie. Atlas nie trzyma
//   kolorów, tylko ilość trzech „farb”: R = tusz, G = kolor projektu, B = światło (ekran, lampka); czarne = papier.
//   Kolory dobiera shader z palety motywu, więc zmiana motywu bez przeładowania nic nie przerysowuje;
// - bryły (pudła, walce, woksele) mają obrys liczony w shaderze w pikselach ekranu (krawędź ściany bryły), z daleka
//   gasnący, żeby drobne woksele nie zlewały się w plamę tuszu; boki odwrócone od światła mają kreskowanie;
// - całość to jedna scalona siatka (jedno wywołanie rysowania) plus szyby (drugie, przezroczyste) i rurki MUU.
// Postacie dnia i nocy są w tej samej siatce: atrybut mówi, w której porze wierzchołek istnieje (shader chowa resztę).
import * as THREE from 'three';
import { paleta, naZmiane, mieszajUniformy } from './motyw.js';

// ---------------------------------------------------------------------------------------------------------------
// Miejsca witryn (układ świata makiety: x wschód, y góra, z południe). Zmierzone promieniami w modelu (13.12.2026):
// - AKITARA: fasada północna (Changsha St) pod neonem nad ulicą (x -12,2): otwory parteru x od -11,05 do -14,35,
//   słup fasady przy z 4,4, ścianka sklepu za nią przy z 5,35; szyba w z 4,6, witryna 0,7 m w głąb;
// - REDACT i DROKMO: fasada wschodnia (Portland St), dwa otwarte sklepy z 4 x 2: z 8,8 do 11,95 (od lewej szafa do
//   z 9,65, więc witryna od 9,72) i z 12,4 do 15,45; słupy przy x -9,47, lada sklepu od x -10,5; szyba w x -9,6,
//   witryna 0,85 m w głąb (przed ladą).
// Podłoga chodnika pod nimi: y 0,16. Strop otworu: y 3,05.
const PODLOGA = 0.16;
export const MIEJSCA = [
  { projekt: 'fabryka', srodek: [-12.7, 4.6], normalna: [0, -1], szer: 3.3, glab: 0.7 },
  { projekt: 'redact', srodek: [-9.6, 10.8], normalna: [1, 0], szer: 2.16, glab: 0.85 },
  { projekt: 'drokmo', srodek: [-9.6, 13.92], normalna: [1, 0], szer: 3.0, glab: 0.85 },
];
const NR = { fabryka: 0, redact: 1, drokmo: 2 };
// wysokości w witrynie (od podłogi chodnika): cokół z blatem wystawy, szyba, pas szyldu nad szybą
const BLAT = 0.42;
const SZYBA_GORA = 2.45;
const PAS_GORA = 2.85;

// pora: w której porze istnieje część (0 zawsze, 1 dzień, 2 noc)
const ZAWSZE = 0, DZIEN = 1, NOC = 2;

// Prosty los z ziarnem: rysunek wygląda tak samo przy każdym wczytaniu.
function losowe(ziarno) {
  let a = ziarno >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------------------------------------------
// ATLAS: rysunki na płótnie 2D. Kafle pakowane gilotyną (wolne prostokąty dzielone na prawo i w dół).
const ATLAS_W = 3072, ATLAS_H = 2048, ODSTEP = 6;
const KAFLE = new Map(); // nazwa -> { w, h, rysuj, x, y }
function kafel(nazwa, w, h, rysuj) {
  KAFLE.set(nazwa, { w, h, rysuj });
}

function upakuj() {
  const wolne = [{ x: 0, y: 0, w: ATLAS_W, h: ATLAS_H }];
  const lista = [...KAFLE.values()].sort((a, b) => b.h - a.h || b.w - a.w);
  for (const k of lista) {
    const w = k.w + ODSTEP, h = k.h + ODSTEP;
    let najl = -1, reszta = Infinity;
    wolne.forEach((f, i) => {
      if (f.w >= w && f.h >= h && f.w * f.h - w * h < reszta) { reszta = f.w * f.h - w * h; najl = i; }
    });
    if (najl < 0) throw new Error('witryny: atlas too small for tile ' + k.w + 'x' + k.h);
    const f = wolne.splice(najl, 1)[0];
    k.x = f.x + ODSTEP / 2;
    k.y = f.y + ODSTEP / 2;
    // podział: pas na prawo od kafla (jego wysokości) i cała reszta pod nim
    if (f.w - w > 8) wolne.push({ x: f.x + w, y: f.y, w: f.w - w, h });
    if (f.h - h > 8) wolne.push({ x: f.x, y: f.y + h, w: f.w, h: f.h - h });
  }
}

// Rysik: wszystkie pociągnięcia „trochę z ręki” (drżenie, nierówny koniec), w trzech farbach dodawanych do kanałów.
class Rysik {
  constructor(ctx, los) {
    this.g = ctx;
    this.los = los;
    this.farba('t');
  }
  r(a = 1) { return (this.los() * 2 - 1) * a; }
  // farba: 't' tusz, 'a' kolor projektu, 's' światło; krycie 0..1. 'p' papier: zamalowuje wszystkie farby.
  farba(f, krycie = 1) {
    const g = this.g;
    if (f === 'p') {
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = g.strokeStyle = '#000';
      return this;
    }
    g.globalCompositeOperation = 'lighter';
    const c = { t: '255,0,0', a: '0,255,0', s: '0,0,255' }[f];
    g.fillStyle = g.strokeStyle = `rgba(${c},${krycie})`;
    return this;
  }
  grubosc(w) { this.g.lineWidth = w; return this; }
  // linia z drżeniem ręki: kilka odcinków z przesunięciem w poprzek, lekko przedłużona na końcach
  linia(x0, y0, x1, y1, drz = 0.8) {
    const g = this.g;
    const dx = x1 - x0, dy = y1 - y0;
    const dl = Math.hypot(dx, dy) || 1;
    const nx = -dy / dl, ny = dx / dl;
    const przed = 1.5 + this.los() * 2;
    const n = Math.max(1, Math.ceil(dl / 30));
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const o = i === 0 || i === n ? 0 : this.r(drz);
      const e = i === 0 ? -przed / dl : i === n ? przed / dl : 0;
      const x = x0 + dx * (t + e) + nx * o, y = y0 + dy * (t + e) + ny * o;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
    return this;
  }
  lamana(pkt, drz = 0.6) {
    for (let i = 1; i < pkt.length; i++) this.linia(pkt[i - 1][0], pkt[i - 1][1], pkt[i][0], pkt[i][1], drz);
    return this;
  }
  prost(x, y, w, h, drz = 0.7) {
    return this.linia(x, y, x + w, y, drz).linia(x + w, y, x + w, y + h, drz).linia(x + w, y + h, x, y + h, drz).linia(x, y + h, x, y, drz);
  }
  wypelnij(x, y, w, h) { this.g.fillRect(x, y, w, h); return this; }
  kolo(x, y, r, wypelnij = false) {
    const g = this.g;
    g.beginPath();
    // koło z ręki: promień trochę pływa, koniec zachodzi na początek
    const n = Math.max(12, Math.round(r * 1.5));
    const f = this.los() * 6.28;
    for (let i = 0; i <= n + 1; i++) {
      const a = f + (i / n) * 6.2832;
      const rr = r * (1 + 0.04 * Math.sin(a * 3 + f));
      i ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    wypelnij ? g.fill() : g.stroke();
    return this;
  }
  luk(x, y, r, a0, a1) {
    const g = this.g;
    g.beginPath();
    g.arc(x, y, r, a0, a1);
    g.stroke();
    return this;
  }
  // kreskowanie prostokąta po skosie (kąt w stopniach), przycięte do prostokąta
  kreskuj(x, y, w, h, kat = 45, odstep = 6, grub = 1) {
    const g = this.g;
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.lineWidth = grub;
    const a = (kat * Math.PI) / 180;
    const dx = Math.cos(a), dy = Math.sin(a);
    const d = Math.hypot(w, h);
    const cx = x + w / 2, cy = y + h / 2;
    for (let s = -d / 2; s <= d / 2; s += odstep) {
      const px = cx - dy * s, py = cy + dx * s;
      const dl = d / 2 * (0.75 + 0.25 * this.los());
      this.linia(px - dx * dl, py - dy * dl, px + dx * dl, py + dy * dl, 0.5);
    }
    g.restore();
    return this;
  }
  tekst(s, x, y, px, { font = 'Arial, sans-serif', waga = 700, align = 'left', obrot = 0, obrys = false, szer } = {}) {
    const g = this.g;
    g.save();
    g.translate(x, y);
    if (obrot) g.rotate(obrot);
    g.font = `${waga} ${px}px ${font}`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    if (szer) {
      const m = g.measureText(s).width;
      if (m > szer) g.scale(szer / m, 1);
    }
    obrys ? g.strokeText(s, 0, 0) : g.fillText(s, 0, 0);
    g.restore();
    return this;
  }
  // wiersze „tekstu” z daleka: słowa jako krótkie, falujące kreski różnej długości
  wiersze(x, y, w, n, { odstep = 9, grub = 1.6, ostatni = 0.55 } = {}) {
    const g = this.g;
    g.lineWidth = grub;
    for (let i = 0; i < n; i++) {
      const yy = y + i * odstep;
      const koniec = i === n - 1 ? x + w * (ostatni + 0.3 * this.los()) : x + w * (0.9 + 0.1 * this.los());
      let xx = x + (i === 0 ? w * 0.06 : 0);
      while (xx < koniec - 4) {
        const dl = Math.min(koniec - xx, 6 + this.los() * 22);
        g.beginPath();
        for (let k = 0; k <= 4; k++) {
          const px = xx + (dl * k) / 4, py = yy + Math.sin(k * 2.1 + xx) * grub * 0.6;
          k ? g.lineTo(px, py) : g.moveTo(px, py);
        }
        g.stroke();
        xx += dl + 3 + this.los() * 3;
      }
    }
    return this;
  }
  // pinezka (kolor projektu) z obrysem i odblaskiem
  pinezka(x, y, r = 6) {
    this.farba('a', 0.9).kolo(x, y, r, true);
    this.farba('t').grubosc(1.4).kolo(x, y, r);
    this.farba('s', 0.6).kolo(x - r * 0.35, y - r * 0.35, r * 0.25, true);
    return this.farba('t');
  }
  // strzałka (ruch kamery w storyboardzie)
  strzalka(x0, y0, x1, y1, grot = 7) {
    this.linia(x0, y0, x1, y1, 0.4);
    const a = Math.atan2(y1 - y0, x1 - x0);
    this.linia(x1, y1, x1 - grot * Math.cos(a - 0.5), y1 - grot * Math.sin(a - 0.5), 0.2);
    return this.linia(x1, y1, x1 - grot * Math.cos(a + 0.5), y1 - grot * Math.sin(a + 0.5), 0.2);
  }
  // podpis odręczny (zawijas)
  podpis(x, y, w, h) {
    const g = this.g;
    g.beginPath();
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const px = x + t * w + Math.sin(t * 31) * w * 0.04;
      const py = y + Math.sin(t * 19 + 1) * h * (0.5 - 0.3 * t) + Math.cos(t * 7) * h * 0.2;
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.stroke();
    return this;
  }
  wifi(x, y, s) {
    for (let i = 1; i <= 3; i++) this.luk(x, y, s * i * 0.33, -Math.PI * 0.78, -Math.PI * 0.22);
    return this.kolo(x, y - s * 0.03, s * 0.07, true);
  }
}

// Kartka z tekstem (dokument): papier, obrys, nagłówek, wiersze; opcjonalnie czarne paski i znaczniki [PESEL].
function kartka(r, x, y, w, h, { tytul, paski = 0, pesel = 0, pieczec, obrot = 0, los } = {}) {
  const g = r.g;
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.rotate(obrot);
  g.translate(-w / 2, -h / 2);
  r.farba('p').wypelnij(0, 0, w, h);
  r.farba('s', 0.12).wypelnij(0, 0, w, h);
  r.farba('t').grubosc(1.6).prost(0, 0, w, h);
  // cień kartki: kreski przy prawym i dolnym brzegu
  r.grubosc(1).linia(w + 2, 4, w + 2, h + 2).linia(4, h + 2, w + 2, h + 2);
  const m = w * 0.1;
  let yy = m + 4;
  if (tytul) {
    r.farba('t').tekst(tytul, w / 2, yy + 4, Math.max(8, w * 0.075), { align: 'center', waga: 800, szer: w - 2 * m });
    yy += w * 0.12;
  }
  r.farba('t', 0.8);
  const nw = Math.floor((h - yy - m) / 8.5);
  r.wiersze(m, yy, w - 2 * m, nw, { odstep: 8.5, grub: 1.3 });
  // paski w miejscu nazwisk i znaczniki
  for (let i = 0; i < paski; i++) {
    const py = yy + Math.floor(los() * nw) * 8.5 - 3.5;
    const px = m + los() * (w - 2 * m - 40);
    r.farba('p').wypelnij(px - 1, py - 1, 32 + los() * 18, 9);
    r.farba('t').wypelnij(px, py, 30 + los() * 16, 7);
  }
  for (let i = 0; i < pesel; i++) {
    const py = yy + Math.floor(los() * nw) * 8.5 - 4;
    const px = m + los() * (w - 2 * m - 46);
    r.farba('p').wypelnij(px - 2, py - 1, 46, 10);
    r.farba('a').grubosc(1.2).prost(px - 1, py, 44, 8, 0.3);
    r.farba('a').tekst('[PESEL]', px + 21, py + 4.3, 7.5, { align: 'center', waga: 800, font: 'Courier New, monospace' });
  }
  if (pieczec) {
    g.save();
    g.translate(w * 0.62, h * 0.78);
    g.rotate(-0.25);
    r.farba('a', 0.85).grubosc(2.2).prost(-w * 0.3, -11, w * 0.6, 22, 0.8);
    r.grubosc(1).prost(-w * 0.3 + 3, -8, w * 0.6 - 6, 16, 0.5);
    r.tekst(pieczec, 0, 0, Math.min(11, w * 0.065), { align: 'center', waga: 900, szer: w * 0.52 });
    g.restore();
  }
  g.restore();
}

// Mała scenka w kadrze storyboardu (nauka: niebo, światło, planety, DNA...). x, y, w, h: kadr.
const SCENKI = [
  (r, x, y, w, h) => { // słońce i rozpraszane światło (dlaczego niebo jest niebieskie)
    r.kolo(x + w * 0.2, y + h * 0.3, h * 0.15);
    for (let i = 0; i < 8; i++) { const a = i * 0.785; r.linia(x + w * 0.2 + Math.cos(a) * h * 0.2, y + h * 0.3 + Math.sin(a) * h * 0.2, x + w * 0.2 + Math.cos(a) * h * 0.28, y + h * 0.3 + Math.sin(a) * h * 0.28, 0.2); }
    r.farba('a').strzalka(x + w * 0.32, y + h * 0.38, x + w * 0.6, y + h * 0.6);
    for (let i = 0; i < 9; i++) r.kolo(x + w * (0.55 + 0.4 * r.los()), y + h * (0.45 + 0.45 * r.los()), 1.5, true);
    r.farba('t').linia(x, y + h * 0.85, x + w, y + h * 0.8);
  },
  (r, x, y, w, h) => { // Ziemia z atmosferą
    r.kolo(x + w * 0.5, y + h * 0.55, h * 0.32);
    r.farba('a').kolo(x + w * 0.5, y + h * 0.55, h * 0.4);
    r.farba('t').lamana([[x + w * 0.38, y + h * 0.45], [x + w * 0.46, y + h * 0.4], [x + w * 0.5, y + h * 0.52], [x + w * 0.44, y + h * 0.64]]);
    r.strzalka(x + w * 0.05, y + h * 0.15, x + w * 0.3, y + h * 0.35);
  },
  (r, x, y, w, h) => { // pryzmat i tęcza
    r.lamana([[x + w * 0.35, y + h * 0.8], [x + w * 0.5, y + h * 0.2], [x + w * 0.65, y + h * 0.8], [x + w * 0.35, y + h * 0.8]]);
    r.linia(x + w * 0.05, y + h * 0.5, x + w * 0.42, y + h * 0.5);
    r.farba('a');
    for (let i = 0; i < 4; i++) r.linia(x + w * 0.58, y + h * 0.5, x + w * 0.95, y + h * (0.32 + i * 0.12));
    r.farba('t');
  },
  (r, x, y, w, h) => { // fala świetlna, krótka i długa
    const g = r.g;
    g.beginPath();
    for (let i = 0; i <= 40; i++) { const t = i / 40; const px = x + w * (0.05 + 0.9 * t), py = y + h * 0.35 + Math.sin(t * 25) * h * 0.1; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.stroke();
    r.farba('a');
    g.beginPath();
    for (let i = 0; i <= 40; i++) { const t = i / 40; const px = x + w * (0.05 + 0.9 * t), py = y + h * 0.7 + Math.sin(t * 9) * h * 0.12; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.stroke();
    r.farba('t').tekst('BLUE', x + w * 0.85, y + h * 0.18, 7, { align: 'center' }).tekst('RED', x + w * 0.85, y + h * 0.92, 7, { align: 'center' });
  },
  (r, x, y, w, h) => { // oko patrzące w niebo
    r.lamana([[x + w * 0.2, y + h * 0.55], [x + w * 0.5, y + h * 0.3], [x + w * 0.8, y + h * 0.55], [x + w * 0.5, y + h * 0.78], [x + w * 0.2, y + h * 0.55]]);
    r.kolo(x + w * 0.5, y + h * 0.55, h * 0.16);
    r.kolo(x + w * 0.5, y + h * 0.55, h * 0.06, true);
    r.farba('a').strzalka(x + w * 0.9, y + h * 0.1, x + w * 0.62, y + h * 0.38);
    r.farba('t');
  },
  (r, x, y, w, h) => { // rakieta
    r.lamana([[x + w * 0.5, y + h * 0.1], [x + w * 0.58, y + h * 0.3], [x + w * 0.58, y + h * 0.7], [x + w * 0.42, y + h * 0.7], [x + w * 0.42, y + h * 0.3], [x + w * 0.5, y + h * 0.1]]);
    r.kolo(x + w * 0.5, y + h * 0.38, h * 0.05);
    r.farba('a');
    for (let i = 0; i < 5; i++) r.linia(x + w * (0.45 + i * 0.025), y + h * 0.72, x + w * (0.4 + i * 0.05), y + h * (0.85 + 0.08 * r.los()));
    r.farba('t').tekst('PAN UP', x + w * 0.82, y + h * 0.5, 7, { align: 'center', obrot: -1.57 });
  },
  (r, x, y, w, h) => { // planeta z pierścieniem
    r.kolo(x + w * 0.5, y + h * 0.5, h * 0.24);
    const g = r.g;
    g.save();
    g.translate(x + w * 0.5, y + h * 0.5);
    g.scale(1, 0.3);
    r.farba('a').kolo(0, 0, h * 0.42);
    g.restore();
    r.farba('t');
    for (let i = 0; i < 6; i++) r.kolo(x + w * r.los(), y + h * r.los() * 0.3, 1, true);
  },
  (r, x, y, w, h) => { // DNA
    const g = r.g;
    for (const f of [0, Math.PI]) {
      g.beginPath();
      for (let i = 0; i <= 30; i++) { const t = i / 30; const px = x + w * (0.1 + 0.8 * t), py = y + h * 0.5 + Math.sin(t * 9 + f) * h * 0.25; i ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.stroke();
    }
    r.farba('a');
    for (let i = 1; i < 10; i++) { const t = i / 10; r.linia(x + w * (0.1 + 0.8 * t), y + h * 0.5 + Math.sin(t * 9) * h * 0.25, x + w * (0.1 + 0.8 * t), y + h * 0.5 + Math.sin(t * 9 + Math.PI) * h * 0.25, 0.2); }
    r.farba('t');
  },
  (r, x, y, w, h) => { // góry o zachodzie
    r.lamana([[x, y + h * 0.8], [x + w * 0.25, y + h * 0.35], [x + w * 0.4, y + h * 0.6], [x + w * 0.6, y + h * 0.25], [x + w, y + h * 0.75]]);
    r.farba('a').luk(x + w * 0.8, y + h * 0.7, h * 0.18, Math.PI, 0);
    r.farba('t').kreskuj(x + w * 0.45, y + h * 0.5, w * 0.3, h * 0.3, 60, 4);
  },
  (r, x, y, w, h) => { // atom
    const g = r.g;
    for (let i = 0; i < 3; i++) { g.save(); g.translate(x + w * 0.5, y + h * 0.5); g.rotate(i * 1.05); g.scale(1, 0.35); r.kolo(0, 0, h * 0.38); g.restore(); }
    r.farba('a').kolo(x + w * 0.5, y + h * 0.5, 3.5, true);
    r.farba('t');
  },
  (r, x, y, w, h) => { // chmury i deszcz
    for (const [cx, cy, s] of [[0.35, 0.35, 1], [0.6, 0.3, 1.2]]) {
      r.luk(x + w * cx, y + h * cy, h * 0.12 * s, Math.PI, 0);
      r.luk(x + w * (cx + 0.1), y + h * (cy - 0.05), h * 0.14 * s, Math.PI, 0);
      r.linia(x + w * (cx - 0.12), y + h * cy, x + w * (cx + 0.25), y + h * cy);
    }
    r.farba('a');
    for (let i = 0; i < 8; i++) { const px = x + w * (0.25 + 0.5 * r.los()), py = y + h * (0.5 + 0.3 * r.los()); r.linia(px, py, px - 3, py + 8, 0.1); }
    r.farba('t');
  },
  (r, x, y, w, h) => { // narrator: twarz z dymkiem
    r.kolo(x + w * 0.3, y + h * 0.55, h * 0.22);
    r.kolo(x + w * 0.25, y + h * 0.5, 1.5, true).kolo(x + w * 0.35, y + h * 0.5, 1.5, true);
    r.luk(x + w * 0.3, y + h * 0.58, h * 0.08, 0.3, 2.8);
    r.prost(x + w * 0.52, y + h * 0.15, w * 0.42, h * 0.32);
    r.farba('t', 0.7).wiersze(x + w * 0.56, y + h * 0.24, w * 0.34, 2, { odstep: 6, grub: 1 });
    r.farba('t');
  },
];

// Kafle atlasu. Rozmiary w pikselach atlasu: ściany ok. 360 px na metr, drobne rzeczy gęściej.
function zdefiniujKafle() {
  // jednolite kafle: papier, sam tusz, sam kolor projektu, samo światło
  kafel('papier', 8, 8, () => {});
  kafel('tusz', 8, 8, (r) => r.farba('t').wypelnij(0, 0, 8, 8));
  kafel('akcent', 8, 8, (r) => r.farba('a').wypelnij(0, 0, 8, 8));
  kafel('swiatlo', 8, 8, (r) => r.farba('s').wypelnij(0, 0, 8, 8));
  kafel('polswiatlo', 8, 8, (r) => r.farba('s', 0.45).wypelnij(0, 0, 8, 8));

  // --- AKITARA: tablica korkowa ze storyboardem (3,3 x 2,03 m widoczne nad blatem) ---
  kafel('sciana-fabryka', 1188, 731, (r, w, h) => {
    const los = r.los;
    // korek: drobne plamki
    for (let i = 0; i < 5200; i++) r.farba('t', 0.08 + 0.12 * los()).kolo(los() * w, los() * h, 0.6 + los() * 1.6, true);
    // rama tablicy
    r.farba('t').grubosc(3).prost(10, 10, w - 20, h - 20, 1).grubosc(1.4).prost(22, 22, w - 44, h - 44, 1);
    r.kreskuj(10, 10, w - 20, 12, 70, 5).kreskuj(10, h - 22, w - 20, 12, 70, 5);
    // tytuł na pasku papieru
    r.farba('p').wypelnij(40, 34, 640, 54);
    r.farba('s', 0.1).wypelnij(40, 34, 640, 54);
    r.farba('t').grubosc(1.5).prost(40, 34, 640, 54);
    r.tekst('STORYBOARD  EP. 12', 56, 54, 26, { waga: 900, font: 'Arial Black, Arial, sans-serif' });
    r.farba('a').tekst('"WHY IS THE SKY BLUE?"', 384, 54, 20, { waga: 800, font: 'Georgia, serif' });
    r.farba('t', 0.85).tekst('SCRIPT: AI AGENT   ANIMATION: REMOTION   LENGTH 0:58   9:16', 56, 78, 11, { waga: 700, font: 'Courier New, monospace' });
    r.pinezka(48, 40, 6).pinezka(672, 40, 6);
    // kadry 3 x 5
    const kx = 40, ky = 108, kw = 150, kh = 92, dx = 172, dy = 196;
    const srodki = [];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) {
      const n = j * 5 + i;
      const x = kx + i * dx + r.r(5), y = ky + j * dy + r.r(5);
      const obrot = r.r(0.035);
      const g = r.g;
      g.save();
      g.translate(x + kw / 2, y + 80);
      g.rotate(obrot);
      g.translate(-kw / 2, -80);
      // karta: kadr, numer, opis, czas
      r.farba('p').wypelnij(-6, -8, kw + 12, 176);
      r.farba('s', 0.12).wypelnij(-6, -8, kw + 12, 176);
      r.farba('t').grubosc(1.3).prost(-6, -8, kw + 12, 176, 0.5);
      r.grubosc(2).prost(0, 4, kw, kh, 0.6);
      r.grubosc(1.3);
      SCENKI[n % SCENKI.length](r, 0, 4, kw, kh);
      r.farba('t').tekst(`SC ${String(n + 1).padStart(2, '0')}`, 2, -1, 9, { waga: 800 });
      r.tekst(`0:${String(n * 4).padStart(2, '0')}`, kw - 2, -1, 8, { align: 'right', font: 'Courier New, monospace' });
      r.farba('t', 0.75).wiersze(4, kh + 18, kw - 8, 4, { odstep: 9, grub: 1.2 });
      // strzałki ruchu kamery na części kadrów
      if (n % 3 === 1) r.farba('a').grubosc(1.6).strzalka(kw * 0.15, kh * 0.9, kw * 0.5, kh * 0.92).tekst('PAN', kw * 0.6, kh * 0.94, 8);
      if (n % 4 === 2) r.farba('a').grubosc(1.6).prost(kw * 0.25, 4 + kh * 0.2, kw * 0.5, kh * 0.6, 1).tekst('ZOOM', kw * 0.5, kh * 0.16, 8, { align: 'center' });
      g.restore();
      r.pinezka(x + kw / 2, y - 2, 5.5);
      srodki.push([x + kw / 2, y - 2]);
    }
    // czerwona nitka między kadrami (kolejność ujęć) i karteczki z uwagami
    r.farba('a', 0.85).grubosc(1.4);
    for (const [a, b] of [[0, 6], [6, 12], [3, 9], [9, 13], [1, 7]]) {
      const [x0, y0] = srodki[a], [x1, y1] = srodki[b];
      const g = r.g;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo((x0 + x1) / 2, Math.max(y0, y1) + 24, x1, y1);
      g.stroke();
    }
    const notatki = [['timing', '+0.5 s'], ['more', 'stars!'], ['voice:', 'calm'], ['music', 'softer'], ['ok', 'v3']];
    notatki.forEach(([a, b], i) => {
      const x = 880 + (i % 2) * 70 + r.r(4), y = 120 + i * 92 + r.r(4);
      const g = r.g;
      g.save();
      g.translate(x, y);
      g.rotate(r.r(0.12));
      r.farba('p').wypelnij(0, 0, 62, 56);
      r.farba('a', 0.35).wypelnij(0, 0, 62, 56);
      r.farba('t').grubosc(1.2).prost(0, 0, 62, 56, 0.4);
      r.tekst(a, 31, 20, 12, { align: 'center', font: 'Comic Sans MS, Bradley Hand, cursive' }).tekst(b, 31, 38, 12, { align: 'center', font: 'Comic Sans MS, Bradley Hand, cursive' });
      g.restore();
    });
    // kolejka renderów z odhaczonymi odcinkami
    const qx = 1030, qy = 110;
    r.farba('p').wypelnij(qx - 8, qy - 6, 138, 300);
    r.farba('s', 0.12).wypelnij(qx - 8, qy - 6, 138, 300);
    r.farba('t').grubosc(1.4).prost(qx - 8, qy - 6, 138, 300);
    r.tekst('RENDER QUEUE', qx + 61, qy + 10, 12, { align: 'center', waga: 900 });
    for (let i = 0; i < 9; i++) {
      const y = qy + 34 + i * 28;
      r.farba('t').grubosc(1.2).prost(qx, y - 6, 12, 12, 0.3);
      if (i < 7) r.farba('a').grubosc(2).lamana([[qx + 2, y], [qx + 6, y + 5], [qx + 14, y - 8]], 0.2);
      r.farba('t').tekst(`EP. ${String(i + 4).padStart(2, '0')}`, qx + 20, y, 11, { font: 'Courier New, monospace' });
      if (i === 8) { r.grubosc(1).prost(qx + 66, y - 4, 54, 8, 0.2); r.farba('a').wypelnij(qx + 67, y - 3, 30, 6); }
      else r.farba('t', 0.7).tekst(i < 7 ? 'done' : 'review', qx + 118, y, 10, { align: 'right' });
    }
    r.pinezka(qx + 61, qy - 4, 6);
    // próbki kolorów i pasek filmu u dołu
    for (let i = 0; i < 7; i++) { r.farba('a', 0.2 + i * 0.12).kolo(1040 + (i % 4) * 30, 450 + Math.floor(i / 4) * 30, 11, true); r.farba('t').grubosc(1).kolo(1040 + (i % 4) * 30, 450 + Math.floor(i / 4) * 30, 11); }
    r.tekst('PALETTE', 1085, 520, 11, { align: 'center', waga: 800 });
    const fy = h - 100;
    r.farba('p').wypelnij(30, fy, w - 60, 54);
    r.farba('t').wypelnij(30, fy, w - 60, 54);
    for (let x = 36; x < w - 40; x += 14) { r.farba('p').wypelnij(x, fy + 4, 7, 6).wypelnij(x, fy + 44, 7, 6); }
    for (let x = 40, k = 0; x < w - 120; x += 96, k++) {
      r.farba('p').wypelnij(x, fy + 13, 86, 28);
      r.farba('s', 0.2).wypelnij(x, fy + 13, 86, 28);
      r.farba('t').grubosc(1);
      SCENKI[(k + 5) % SCENKI.length](r, x, fy + 13, 86, 28);
    }
    r.farba('a').grubosc(2).tekst('APPROVED = THE ONLY HUMAN STEP', w - 50, h - 32, 13, { align: 'right', waga: 900 });
  });

  // --- REDACT: ściana biura: segregatory, przypięte dokumenty z paskami i [PESEL], plakat „offline” ---
  kafel('sciana-redact', 778, 731, (r, w, h) => {
    const los = r.los;
    // tapeta: delikatne pionowe pasy
    r.farba('t', 0.12).grubosc(1);
    for (let x = 6; x < w; x += 18) r.linia(x, 0, x, h, 0.3);
    // półka z segregatorami
    r.farba('p').wypelnij(20, 18, w - 40, 128);
    r.farba('t').grubosc(2.2).linia(14, 148, w - 14, 148).grubosc(1.2).linia(14, 154, w - 14, 154);
    let x = 30;
    for (let i = 0; i < 16 && x < w - 60; i++) {
      const bw = 30 + los() * 14, bh = 100 + los() * 22;
      r.farba('p').wypelnij(x, 146 - bh, bw, bh);
      if (i % 4 === 2) r.farba('a', 0.4).wypelnij(x, 146 - bh, bw, bh);
      r.farba('t').grubosc(1.4).prost(x, 146 - bh, bw, bh, 0.4);
      r.farba('p').wypelnij(x + 5, 146 - bh + 14, bw - 10, 28);
      r.farba('t').grubosc(1).prost(x + 5, 146 - bh + 14, bw - 10, 28, 0.2);
      r.tekst(`CASE ${String(i + 1).padStart(2, '0')}`, x + bw / 2, 146 - bh + 28, 8, { align: 'center', obrot: 0, szer: bw - 12 });
      r.kolo(x + bw / 2, 146 - 24, 5);
      x += bw + 3;
    }
    // przypięte dokumenty
    const tytuly = ['AGREEMENT', 'COURT RULING', 'MEDICAL REPORT', 'INVOICE', 'WITNESS STATEMENT', 'POWER OF ATTORNEY'];
    const pieczecie = ['PSEUDONYMISED', 'OFFLINE ONLY', 'PSEUDONYMISED', '', 'CHECKED', ''];
    tytuly.forEach((t, i) => {
      const px = 26 + (i % 3) * 152 + r.r(8), py = 178 + Math.floor(i / 3) * 230 + r.r(8);
      kartka(r, px, py, 132, 196, { tytul: t, paski: 4 + (i % 3), pesel: 1 + (i % 2), pieczec: pieczecie[i], obrot: r.r(0.05), los });
      r.pinezka(px + 66, py + 4, 5);
    });
    // schemat: imię i nazwisko -> [NAME 1]
    const sx = 488, sy = 178;
    r.farba('p').wypelnij(sx, sy, 270, 150);
    r.farba('s', 0.12).wypelnij(sx, sy, 270, 150);
    r.farba('t').grubosc(1.5).prost(sx, sy, 270, 150);
    r.tekst('BEFORE', sx + 60, sy + 18, 11, { align: 'center', waga: 900 }).tekst('AFTER', sx + 205, sy + 18, 11, { align: 'center', waga: 900 });
    const wpisy = [['Jan Kowalski', '[NAME 1]'], ['PESEL 9001...', '[PESEL]'], ['ul. Polna 4', '[ADDRESS]'], ['+48 600 ...', '[PHONE]']];
    wpisy.forEach(([a, b], i) => {
      const y = sy + 44 + i * 26;
      r.farba('t').tekst(a, sx + 12, y, 11, { font: 'Courier New, monospace', szer: 104 });
      r.grubosc(1.2).strzalka(sx + 122, y, sx + 150, y, 5);
      r.farba('a').grubosc(1.2).prost(sx + 156, y - 8, 102, 16, 0.3).tekst(b, sx + 207, y, 11, { align: 'center', waga: 800, font: 'Courier New, monospace' });
    });
    r.pinezka(sx + 135, sy + 2, 6);
    // plakat: dane zostają na komputerze
    const ox = 492, oy = 350;
    r.farba('p').wypelnij(ox, oy, 262, 250);
    r.farba('s', 0.15).wypelnij(ox, oy, 262, 250);
    r.farba('t').grubosc(2).prost(ox, oy, 262, 250).grubosc(1).prost(ox + 7, oy + 7, 248, 236);
    r.tekst('YOUR DATA', ox + 131, oy + 34, 24, { align: 'center', waga: 900, font: 'Arial Black, Arial, sans-serif' });
    r.tekst('STAYS HERE', ox + 131, oy + 62, 24, { align: 'center', waga: 900, font: 'Arial Black, Arial, sans-serif' });
    // laptop i chmura przekreślona
    r.grubosc(1.8).prost(ox + 40, oy + 92, 80, 54).lamana([[ox + 28, oy + 152], [ox + 132, oy + 152], [ox + 124, oy + 146], [ox + 36, oy + 146], [ox + 28, oy + 152]]);
    r.farba('a').kolo(ox + 80, oy + 119, 13).lamana([[ox + 72, oy + 119], [ox + 78, oy + 126], [ox + 90, oy + 111]], 0.2);
    r.farba('t').luk(ox + 185, oy + 118, 18, Math.PI, 0).luk(ox + 207, oy + 112, 22, Math.PI * 1.1, -0.1).luk(ox + 228, oy + 122, 14, Math.PI * 1.3, 0.2).linia(ox + 166, oy + 122, ox + 244, oy + 124);
    r.farba('a').grubosc(4).linia(ox + 160, oy + 90, ox + 250, oy + 148);
    r.farba('t').grubosc(1.2).tekst('NO CLOUD  NO UPLOAD', ox + 131, oy + 180, 14, { align: 'center', waga: 800 });
    r.tekst('works offline on macOS and Windows', ox + 131, oy + 202, 11, { align: 'center', waga: 600 });
    r.farba('a').tekst('[PESEL] [NAME] [ADDRESS]', ox + 131, oy + 226, 12, { align: 'center', waga: 800, font: 'Courier New, monospace' });
    // znak „no Wi-Fi” i zegar
    r.farba('t').grubosc(2).wifi(560, 690, 44);
    r.farba('a').grubosc(3.5).linia(528, 652, 594, 700);
    r.farba('t').tekst('NO WI-FI NEEDED', 650, 678, 12, { align: 'left', waga: 900 });
    r.grubosc(1.6).kolo(724, 640, 22).linia(724, 640, 724, 624).linia(724, 640, 736, 646);
    for (let i = 0; i < 12; i++) { const a = i * 0.5236; r.linia(724 + Math.cos(a) * 18, 640 + Math.sin(a) * 18, 724 + Math.cos(a) * 21, 640 + Math.sin(a) * 21, 0); }
  });

  // --- DROKMO: ściana jak pulpit Maca: pasek menu, ikony, kalendarz, góry Daliang, ślady łapek ---
  kafel('sciana-drokmo', 1080, 731, (r, w, h) => {
    const los = r.los;
    // pasek menu
    r.farba('s', 0.18).wypelnij(0, 0, w, 30);
    r.farba('t').grubosc(1.2).linia(0, 30, w, 30);
    ['Drokmo', 'File', 'Edit', 'View', 'Window', 'Help'].forEach((s, i) => r.tekst(s, 20 + i * 70, 15, 13, { waga: i ? 500 : 900 }));
    r.tekst('Sun 13 Dec  7:02', w - 20, 15, 13, { align: 'right', waga: 600 });
    r.grubosc(1.4).wifi(w - 170, 22, 20);
    // góry Daliang w tle (tapeta), z kreskowaniem zboczy i mgłą
    const g = r.g;
    const gory = (y0, amp, f, kres) => {
      const pkt = [];
      for (let x = 0; x <= w; x += 12) pkt.push([x, y0 - amp * (0.5 + 0.5 * Math.sin(x * f + y0)) * (0.6 + 0.4 * Math.sin(x * f * 2.7))]);
      r.farba('t').grubosc(1.6).lamana(pkt, 1);
      if (kres) for (let i = 1; i < pkt.length; i += 2) r.grubosc(0.9).linia(pkt[i][0], pkt[i][1] + 4, pkt[i][0] - 10, pkt[i][1] + 34, 0.5);
    };
    gory(h - 210, 150, 0.006, true);
    gory(h - 150, 90, 0.011, true);
    gory(h - 95, 50, 0.017, false);
    r.farba('a').grubosc(1.4).kolo(w * 0.72, 190, 34).farba('a', 0.25).kolo(w * 0.72, 190, 33, true);
    r.farba('t');
    for (let i = 0; i < 6; i++) { const a = -0.3 - i * 0.5; r.linia(w * 0.72 + Math.cos(a) * 44, 190 + Math.sin(a) * 44, w * 0.72 + Math.cos(a) * 60, 190 + Math.sin(a) * 60, 0.2); }
    // ikony na pulpicie (lewa kolumna) z podpisami
    const ikony = [['Mail', 'koperta'], ['Calendar', 'kal'], ['Newspaper', 'gaz'], ['Notes', 'kart'], ['Documents', 'folder']];
    ikony.forEach(([n, t], i) => {
      const x = 34, y = 56 + i * 96;
      r.farba('p').wypelnij(x, y, 58, 52);
      r.farba('t').grubosc(1.6);
      if (t === 'koperta') r.prost(x + 4, y + 10, 50, 34).lamana([[x + 4, y + 10], [x + 29, y + 30], [x + 54, y + 10]]);
      if (t === 'kal') { r.prost(x + 6, y + 4, 46, 44); r.farba('a').wypelnij(x + 6, y + 4, 46, 12); r.farba('t').tekst('13', x + 29, y + 33, 20, { align: 'center', waga: 900 }); }
      if (t === 'gaz') { r.prost(x + 6, y + 4, 46, 44).wypelnij(x + 10, y + 9, 38, 5); r.wiersze(x + 10, y + 22, 38, 3, { odstep: 7, grub: 1 }); }
      if (t === 'kart') { r.prost(x + 10, y + 2, 38, 48); r.farba('a', 0.4).wypelnij(x + 10, y + 2, 38, 48); r.farba('t').wiersze(x + 14, y + 14, 30, 4, { odstep: 8, grub: 1 }); }
      if (t === 'folder') { r.lamana([[x + 4, y + 12], [x + 22, y + 12], [x + 26, y + 18], [x + 54, y + 18], [x + 54, y + 46], [x + 4, y + 46], [x + 4, y + 12]]); }
      r.farba('t').tekst(n, x + 29, y + 66, 11, { align: 'center', waga: 600 });
    });
    // kalendarz grudnia z zakreślonym 13
    const kx = 760, ky = 70;
    r.farba('p').wypelnij(kx, ky, 270, 232);
    r.farba('s', 0.12).wypelnij(kx, ky, 270, 232);
    r.farba('t').grubosc(1.6).prost(kx, ky, 270, 232);
    r.farba('a', 0.8).wypelnij(kx, ky, 270, 34);
    r.farba('t').tekst('DECEMBER', kx + 135, ky + 17, 18, { align: 'center', waga: 900 });
    ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach((d, i) => r.tekst(d, kx + 22 + i * 37, ky + 50, 11, { align: 'center', waga: 800 }));
    for (let d = 1; d <= 31; d++) {
      const p = d + 0, kol = (p - 1 + 1) % 7, wier = Math.floor((p - 1 + 1) / 7);
      const x = kx + 22 + kol * 37, y = ky + 78 + wier * 30;
      r.farba('t', 0.85).tekst(String(d), x, y, 12, { align: 'center', waga: 600 });
      if (d === 13) r.farba('a').grubosc(2).kolo(x, y, 13);
    }
    // ślady łapek przez ścianę
    for (let i = 0; i < 9; i++) {
      const x = 170 + i * 62, y = h - 64 - Math.sin(i * 0.9) * 24 - (i % 2) * 16;
      r.farba('t', 0.5).kolo(x, y, 7, true);
      for (let k = 0; k < 4; k++) r.kolo(x - 8 + k * 5.5, y - 11 - (k % 3 === 0 ? 0 : 3), 2.6, true);
    }
    // plakat „voxel macaque” z instrukcją
    const px = 140, py = 70;
    r.farba('p').wypelnij(px, py, 300, 180);
    r.farba('s', 0.12).wypelnij(px, py, 300, 180);
    r.farba('t').grubosc(1.8).prost(px, py, 300, 180);
    r.tekst('DROKMO', px + 150, py + 30, 30, { align: 'center', waga: 900, font: 'Arial Black, Arial, sans-serif' });
    r.farba('a').tekst('a voxel macaque on your desktop', px + 150, py + 58, 14, { align: 'center', waga: 700 });
    r.farba('t', 0.9).tekst('talks  checks mail  reads the morning paper', px + 150, py + 84, 11, { align: 'center', waga: 600 });
    // siatka wokseli
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) if ((i * 7 + j * 3) % 5 !== 0) r.farba('t').grubosc(1).prost(px + 60 + i * 16, py + 102 + j * 16, 16, 16, 0.2);
    r.farba('a', 0.6).wypelnij(px + 92, py + 118, 16, 16);
    r.farba('t').tekst('day: Drokmo', px + 220, py + 120, 12).tekst('night: Muu', px + 220, py + 142, 12);
    r.tekst('7:00', px + 286, py + 120, 11, { align: 'right' }).tekst('21:00', px + 286, py + 142, 11, { align: 'right' });
    // liście i figi (Muu je liście i figi) w rogu
    for (let i = 0; i < 8; i++) {
      const x = 520 + i * 26 + r.r(6), y = 110 + Math.sin(i) * 14;
      g.save(); g.translate(x, y); g.rotate(i * 0.7);
      g.scale(1, 0.45); r.farba('t').grubosc(1.4).kolo(0, 0, 12); g.restore();
    }
    for (let i = 0; i < 3; i++) r.farba('a', 0.55).kolo(560 + i * 34, 150, 9, true).farba('t').kolo(560 + i * 34, 150, 9);
    void los;
  });

  // --- drobne kafle ---
  // mały ekran AKITARA: 8 klatek zapętlonej animacji (planeta wokół słońca, smuga, oś czasu)
  kafel('ekran-petla', 8 * 128, 88, (r, w, h) => {
    for (let k = 0; k < 8; k++) {
      const x0 = k * 128;
      r.farba('s', 0.55).wypelnij(x0, 0, 128, 88);
      r.farba('t').grubosc(1.4);
      const cx = x0 + 58, cy = 38;
      r.kolo(cx, cy, 10).farba('a', 0.8).kolo(cx, cy, 9, true);
      r.farba('t', 0.5).grubosc(1);
      const g = r.g;
      g.save(); g.translate(cx, cy); g.scale(1, 0.42); r.kolo(0, 0, 40); g.restore();
      const a = (k / 8) * Math.PI * 2;
      const px = cx + Math.cos(a) * 40, py = cy + Math.sin(a) * 17;
      r.farba('t').grubosc(1.5).kolo(px, py, 5).farba('t', 0.6).kolo(px, py, 4.5, true);
      for (let s = 1; s < 5; s++) { const b = a - s * 0.18; r.farba('t', 0.5 - s * 0.1).kolo(cx + Math.cos(b) * 40, cy + Math.sin(b) * 17, 1.5, true); }
      // oś czasu z głowicą
      r.farba('t').grubosc(1).linia(x0 + 8, 76, x0 + 120, 76, 0.1);
      r.farba('a').grubosc(2).linia(x0 + 8 + k * 14, 70, x0 + 8 + k * 14, 82, 0);
      r.farba('t').tekst('LOOP', x0 + 120, 8, 8, { align: 'right', waga: 900 }).tekst(`0${k}/08`, x0 + 6, 8, 8, { font: 'Courier New, monospace' });
    }
  });
  // kartka APPROVED z podpisem
  kafel('approved', 300, 210, (r, w, h) => {
    r.farba('s', 0.15).wypelnij(0, 0, w, h);
    r.farba('t').grubosc(2).prost(4, 4, w - 8, h - 8);
    r.tekst('FINAL CUT  EP. 12', 16, 22, 15, { waga: 900 });
    r.tekst('"Why is the sky blue?"', 16, 42, 12, { waga: 600, font: 'Georgia, serif' });
    r.grubosc(1.3).prost(16, 56, 92, 66);
    SCENKI[0](r, 16, 56, 92, 66);
    ['script', 'voice', 'music', 'captions'].forEach((s, i) => {
      const y = 64 + i * 16;
      r.farba('t').grubosc(1.1).prost(122, y - 5, 10, 10, 0.2).tekst(s, 140, y, 11, { waga: 600 });
      r.farba('a').grubosc(1.8).lamana([[123, y], [127, y + 4], [134, y - 6]], 0.1);
    });
    const g = r.g;
    g.save(); g.translate(206, 148); g.rotate(-0.18);
    r.farba('a').grubosc(3.2).prost(-82, -22, 164, 44, 0.8).grubosc(1.3).prost(-76, -17, 152, 34, 0.4);
    r.tekst('APPROVED', 0, 1, 27, { align: 'center', waga: 900, font: 'Arial Black, Arial, sans-serif' });
    g.restore();
    r.farba('t').grubosc(1.6).podpis(20, 176, 100, 16).grubosc(1).linia(16, 190, 130, 190);
    r.tekst('approved by a human  13 DEC', 16, 200, 9, { waga: 600 });
  });
  // klaps
  kafel('klaps', 220, 170, (r, w, h) => {
    r.farba('t').wypelnij(0, 0, w, 36);
    for (let x = -30; x < w; x += 36) { r.farba('p'); const g = r.g; g.beginPath(); g.moveTo(x, 36); g.lineTo(x + 18, 36); g.lineTo(x + 36, 0); g.lineTo(x + 18, 0); g.fill(); }
    r.farba('t').grubosc(2).prost(2, 2, w - 4, h - 4);
    r.tekst('AKITARA', w / 2, 56, 20, { align: 'center', waga: 900, font: 'Arial Black, Arial, sans-serif' });
    r.grubosc(1).linia(6, 74, w - 6, 74).linia(w / 2, 74, w / 2, h - 6).linia(6, 116, w - 6, 116);
    r.tekst('SCENE', 12, 86, 10).tekst('12', w / 4, 102, 20, { align: 'center', waga: 900 });
    r.tekst('TAKE', w / 2 + 6, 86, 10).tekst('3', (3 * w) / 4, 102, 20, { align: 'center', waga: 900 });
    r.tekst('DIRECTOR: AI AGENT', 12, 130, 10, { waga: 700 }).tekst('CAMERA: REMOTION', 12, 148, 10, { waga: 700 });
  });
  // rolka filmu (tarcza) i taśma
  kafel('rolka', 192, 192, (r, w, h) => {
    const c = w / 2;
    r.farba('t').grubosc(2.4).kolo(c, c, 90).grubosc(1).kolo(c, c, 84);
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3; r.grubosc(1.8).kolo(c + Math.cos(a) * 52, c + Math.sin(a) * 52, 18); r.farba('t', 0.25).kolo(c + Math.cos(a) * 52, c + Math.sin(a) * 52, 17, true); r.farba('t'); }
    r.farba('t', 0.5).grubosc(1);
    for (let rr = 24; rr < 34; rr += 2.5) r.kolo(c, c, rr);
    r.farba('t').grubosc(2).kolo(c, c, 12).wypelnij(c - 3, c - 9, 6, 18);
    r.farba('a').tekst('EP.12', c, c + 72, 11, { align: 'center', waga: 900 });
  });
  kafel('tasma', 512, 56, (r, w, h) => {
    r.farba('t').wypelnij(0, 0, w, h);
    for (let x = 4; x < w; x += 13) r.farba('p').wypelnij(x, 4, 6, 6).wypelnij(x, h - 10, 6, 6);
    for (let x = 4, k = 0; x < w - 40; x += 62, k++) {
      r.farba('p').wypelnij(x, 14, 56, 28);
      r.farba('s', 0.3).wypelnij(x, 14, 56, 28);
      r.farba('t').grubosc(1);
      SCENKI[(k * 3) % SCENKI.length](r, x, 14, 56, 28);
    }
  });
  // monitor: tył i ramka (bok obudowy)
  kafel('obudowa', 96, 64, (r, w, h) => {
    r.farba('t', 0.4).grubosc(1);
    for (let y = 8; y < h; y += 8) r.linia(10, y, w - 10, y, 0.2);
  });

  // REDACT: ekran laptopa (aplikacja: dokument z [PESEL], przekreślone Wi-Fi, OFFLINE)
  kafel('laptop-ekran', 320, 204, (r, w, h) => {
    r.farba('s', 0.5).wypelnij(0, 0, w, h);
    r.farba('s', 0.25).wypelnij(0, 0, w, 18);
    r.farba('t').grubosc(1).linia(0, 18, w, 18);
    for (let i = 0; i < 3; i++) r.kolo(10 + i * 12, 9, 3.5);
    r.tekst('Redact', w / 2, 9, 10, { align: 'center', waga: 800 });
    // Wi-Fi przekreślone i OFFLINE
    r.grubosc(1.3).wifi(w - 62, 14, 16);
    r.farba('a').grubosc(2.2).linia(w - 72, 2, w - 52, 16);
    r.farba('a').tekst('OFFLINE', w - 8, 9, 9, { align: 'right', waga: 900 });
    // dokument po lewej
    r.farba('p').wypelnij(10, 26, 178, 170);
    r.farba('s', 0.15).wypelnij(10, 26, 178, 170);
    r.farba('t').grubosc(1).prost(10, 26, 178, 170, 0.2);
    r.tekst('AGREEMENT', 99, 38, 10, { align: 'center', waga: 900 });
    r.farba('t', 0.8).wiersze(18, 52, 162, 15, { odstep: 9, grub: 1.1 });
    const los = r.los;
    for (let i = 0; i < 7; i++) {
      const y = 48 + Math.floor(los() * 15) * 9, x = 20 + los() * 110;
      r.farba('p').wypelnij(x - 1, y - 1, 50, 9);
      r.farba('a', 0.35).wypelnij(x, y, 48, 7);
      r.farba('a').tekst(i % 2 ? '[PESEL]' : `[NAME ${1 + (i % 3)}]`, x + 24, y + 3.8, 7, { align: 'center', waga: 900, font: 'Courier New, monospace' });
    }
    // panel po prawej: znalezione dane i przycisk
    r.farba('t').tekst('FOUND', 200, 36, 9, { waga: 900 });
    [['names', '12'], ['PESEL', '3'], ['addresses', '2'], ['phones', '1']].forEach(([a, b], i) => {
      r.tekst(a, 200, 54 + i * 16, 9, { waga: 600 }).tekst(b, w - 10, 54 + i * 16, 9, { align: 'right', waga: 900 });
      r.farba('t', 0.4).linia(200, 61 + i * 16, w - 10, 61 + i * 16, 0.1).farba('t');
    });
    r.farba('a').wypelnij(200, 130, 110, 22);
    r.farba('p').tekst('COPY FOR AI CHAT', 255, 141, 9, { align: 'center', waga: 900 });
    // duże przekreślone Wi-Fi pod przyciskiem: działa bez sieci
    r.farba('t').grubosc(3).wifi(236, 200, 40);
    r.farba('a').grubosc(4).linia(214, 160, 258, 200);
    r.farba('t').tekst('no', 292, 176, 10, { align: 'center', waga: 900 }).tekst('network', 292, 190, 10, { align: 'center', waga: 900 });
    r.farba('t').grubosc(1).prost(200, 160, 110, 8, 0.1);
    r.farba('t').wypelnij(201, 161, 108, 6);
    r.tekst('100% local', 255, 180, 9, { align: 'center', waga: 700 });
  });
  kafel('klawiatura', 256, 160, (r, w, h) => {
    r.farba('t').grubosc(1);
    for (let j = 0; j < 5; j++) for (let i = 0; i < 13; i++) r.prost(10 + i * 18 + (j % 2) * 4, 8 + j * 16, 14, 12, 0.1);
    r.prost(10, 8 + 5 * 16, 70, 12, 0.1).prost(84, 8 + 5 * 16, 110, 12, 0.1);
    r.grubosc(1.3).prost(w / 2 - 50, 110, 100, 44, 0.3);
  });
  // niszczarka: front (napis, dioda, kratka) i wysypane paski
  kafel('niszczarka', 200, 220, (r, w, h) => {
    r.farba('t').grubosc(2).prost(3, 3, w - 6, h - 6);
    r.grubosc(1.4).linia(3, 60, w - 3, 60);
    r.tekst('SHRED', 20, 32, 22, { waga: 900, font: 'Arial Black, Arial, sans-serif' });
    r.farba('a').kolo(w - 30, 32, 8, true);
    r.farba('t').grubosc(1).kolo(w - 30, 32, 8);
    r.tekst('P-4', w - 56, 32, 11, { align: 'right', waga: 900 });
    for (let y = 80; y < h - 20; y += 10) r.grubosc(1.2).linia(24, y, w - 24, y, 0.2);
    r.tekst('auto  rev  fwd', w / 2, h - 12, 10, { align: 'center' });
  });
  kafel('paski-papieru', 128, 128, (r, w, h) => {
    for (let x = 2; x < w; x += 4.2) {
      r.farba('t', 0.35 + 0.4 * r.los()).grubosc(1);
      r.linia(x, 0, x + r.r(3), h, 1.2);
      if (r.los() < 0.3) r.farba('t').wypelnij(x - 1, r.los() * h, 3, 5);
      if (r.los() < 0.12) r.farba('a').wypelnij(x - 1, r.los() * h, 3, 6);
    }
  });
  // dokumenty na blacie (dwa wzory) i stos (bok)
  for (let i = 0; i < 3; i++) {
    kafel('dokument' + i, 140, 196, (r, w, h) => {
      kartka(r, 2, 2, w - 4, h - 4, { tytul: ['STATEMENT', 'CONTRACT', 'RULING'][i], paski: 5, pesel: 2, pieczec: i === 1 ? 'PSEUDONYMISED' : '', los: r.los });
    });
  }
  kafel('stos-bok', 128, 32, (r, w, h) => {
    r.farba('t', 0.7).grubosc(1);
    for (let y = 2; y < h; y += 3) r.linia(0, y, w, y + r.r(0.6), 0.3);
  });
  // pieczątka: odcisk na spodzie i tusz w poduszce
  kafel('pieczatka', 96, 96, (r, w, h) => {
    r.farba('a').grubosc(3).prost(8, 26, 80, 44, 0.6).tekst('[PESEL]', 48, 48, 15, { align: 'center', waga: 900, font: 'Courier New, monospace' });
  });
  kafel('poduszka', 96, 64, (r, w, h) => {
    r.farba('a', 0.75).wypelnij(8, 8, w - 16, h - 16);
    r.farba('t').grubosc(1.5).prost(8, 8, w - 16, h - 16).tekst('INK', w / 2, h / 2, 12, { align: 'center', waga: 900 });
  });

  // DROKMO: ekran Maca dniem (poranna gazeta) i nocą (Muu na dyżurze)
  kafel('mac-gazeta', 384, 240, (r, w, h) => {
    r.farba('s', 0.55).wypelnij(0, 0, w, h);
    r.farba('p').wypelnij(30, 14, w - 60, h - 20);
    r.farba('s', 0.42).wypelnij(30, 14, w - 60, h - 20);
    r.farba('t').grubosc(1.2).prost(30, 14, w - 60, h - 20, 0.2);
    r.tekst('THE MORNING PAPER', w / 2, 34, 24, { align: 'center', waga: 900, font: 'Georgia, Times New Roman, serif' });
    r.grubosc(1).linia(40, 48, w - 40, 48).linia(40, 51, w - 40, 51);
    r.tekst('Sunday, 13 December', 42, 60, 9, { waga: 600 }).tekst('read to you by Drokmo', w - 42, 60, 9, { align: 'right', waga: 600 });
    r.tekst('Three meetings, one parcel', 42, 80, 15, { waga: 900, font: 'Georgia, serif' });
    r.tekst('and a sunny afternoon', 42, 97, 15, { waga: 900, font: 'Georgia, serif' });
    r.farba('t', 0.8).wiersze(42, 114, 150, 10, { odstep: 9, grub: 1.1 });
    // zdjęcie: góry
    r.farba('t').grubosc(1.2).prost(206, 70, 136, 82);
    r.lamana([[206, 140], [236, 96], [256, 118], [290, 84], [342, 132]]);
    r.farba('a').kolo(312, 92, 9, true);
    r.farba('t', 0.8).wiersze(206, 164, 136, 5, { odstep: 9, grub: 1.1 });
    // pogoda i poczta
    r.farba('t').tekst('19 C', 42, h - 16, 10, { waga: 900 }).tekst('mail: 4 new', 100, h - 16, 10, { waga: 600 });
    r.farba('a').tekst('Good morning!', w - 42, h - 16, 11, { align: 'right', waga: 900 });
  });
  kafel('mac-noc', 384, 240, (r, w, h) => {
    r.farba('s', 0.16).wypelnij(0, 0, w, h);
    for (let i = 0; i < 70; i++) r.farba('s', 0.3 + 0.5 * r.los()).kolo(r.los() * w, r.los() * h * 0.7, 0.8 + r.los() * 1.2, true);
    r.farba('s', 0.85).kolo(300, 64, 30, true);
    r.farba('p').kolo(314, 54, 27, true);
    r.farba('s', 0.16).kolo(314, 54, 27, true);
    r.farba('t').tekst('Good night', 40, 120, 30, { waga: 900, font: 'Georgia, serif' });
    r.farba('a').tekst('Muu is on duty until 7:00', 42, 152, 14, { waga: 700 });
    r.farba('t', 0.8).tekst('leaves: 12   figs: 3   mail: quiet', 42, 176, 11, { waga: 600 });
    r.farba('s', 0.6).grubosc(1.2);
    for (let x = 0; x < w; x += 16) r.linia(x, h - 26 - Math.sin(x * 0.03) * 8, x + 16, h - 26 - Math.sin((x + 16) * 0.03) * 8, 0.2);
  });
  kafel('mac-klawiatura', 256, 96, (r, w, h) => {
    r.farba('t').grubosc(1);
    for (let j = 0; j < 5; j++) for (let i = 0; i < 14; i++) r.prost(6 + i * 17.5 + (j % 2) * 3, 6 + j * 17, 14, 13, 0.1);
  });
  // dymek „Hi!” dniem i nocą
  kafel('dymek-dzien', 300, 150, (r, w, h) => {
    r.farba('s', 0.2).wypelnij(0, 0, w, h);
    r.farba('t').grubosc(2.2).prost(4, 4, w - 8, h - 8, 1);
    r.tekst("Hi! I'm Drokmo.", w / 2, 50, 30, { align: 'center', waga: 900, font: 'Comic Sans MS, Bradley Hand, cursive' });
    r.farba('a').tekst('Want your morning paper?', w / 2, 98, 20, { align: 'center', waga: 700, font: 'Comic Sans MS, Bradley Hand, cursive' });
  });
  kafel('dymek-noc', 300, 150, (r, w, h) => {
    r.farba('s', 0.12).wypelnij(0, 0, w, h);
    r.farba('t').grubosc(2.2).prost(4, 4, w - 8, h - 8, 1);
    r.tekst("Hi, I'm Muu.", w / 2, 50, 30, { align: 'center', waga: 900, font: 'Comic Sans MS, Bradley Hand, cursive' });
    r.farba('a').tekst('The night shift is mine.', w / 2, 98, 20, { align: 'center', waga: 700, font: 'Comic Sans MS, Bradley Hand, cursive' });
  });
  kafel('kalendarzyk', 128, 140, (r, w, h) => {
    r.farba('a', 0.8).wypelnij(0, 0, w, 34);
    r.farba('t').grubosc(2).prost(2, 2, w - 4, h - 4);
    r.tekst('DEC', w / 2, 18, 18, { align: 'center', waga: 900 });
    r.tekst('13', w / 2, 86, 56, { align: 'center', waga: 900, font: 'Arial Black, Arial, sans-serif' });
    r.tekst('Sunday', w / 2, 124, 13, { align: 'center', waga: 600 });
  });
  kafel('gazeta', 256, 170, (r, w, h) => {
    r.farba('t').grubosc(1.6).prost(2, 2, w - 4, h - 4);
    r.tekst('THE MORNING PAPER', w / 2, 20, 17, { align: 'center', waga: 900, font: 'Georgia, serif' });
    r.grubosc(1).linia(8, 32, w - 8, 32);
    for (let k = 0; k < 3; k++) r.farba('t', 0.8).wiersze(10 + k * 82, 44, 72, 13, { odstep: 9, grub: 1 });
    r.farba('t').prost(92, 44, 72, 46);
  });
  kafel('kubek', 128, 96, (r, w, h) => {
    r.farba('t').grubosc(1.4).tekst('COFFEE', w / 2, 52, 22, { align: 'center', waga: 900 });
    r.farba('a').wypelnij(0, 76, w, 8);
  });

  // witryna: deski blatu, cokół, boczne ściany, sufit z szyną lamp, szyld nad szybą
  kafel('deski', 256, 128, (r, w, h) => {
    r.farba('t', 0.45).grubosc(1);
    for (let y = 0; y < h; y += 21) { r.linia(0, y, w, y + r.r(1), 0.4); for (let x = r.los() * 60; x < w; x += 70 + r.los() * 60) r.linia(x, y, x, y + 21, 0.2); }
    r.farba('t', 0.18);
    for (let i = 0; i < 40; i++) { const x = r.los() * w, y = r.los() * h; r.linia(x, y, x + 10 + r.los() * 20, y + r.r(1), 0.3); }
  });
  kafel('cokol', 256, 96, (r, w, h) => {
    r.farba('t').grubosc(1.6).prost(14, 14, w - 28, h - 28, 0.5).grubosc(1).prost(22, 22, w - 44, h - 44, 0.4);
    r.farba('t', 0.5).kreskuj(22, 22, w - 44, h - 44, 65, 7, 1);
  });
  kafel('bok', 128, 320, (r, w, h) => {
    r.farba('t', 0.3).grubosc(1);
    for (let x = 8; x < w; x += 16) r.linia(x, 0, x + r.r(1), h, 0.4);
    r.farba('t', 0.4).kreskuj(0, h * 0.55, w, h * 0.45, 60, 9, 1);
  });
  for (const [projekt, nazwa, opis] of [['fabryka', 'AKITARA STUDIO', 'short animated films  science  made with AI'], ['redact', 'REDACT', 'offline pseudonymisation of legal documents'], ['drokmo', 'DROKMO & MUU', 'a desktop assistant for the Mac']]) {
    kafel('pas-' + projekt, 1024, 88, (r, w, h) => {
      r.farba('s', 0.15).wypelnij(0, 0, w, h);
      r.farba('t').grubosc(2.4).prost(4, 4, w - 8, h - 8, 1).grubosc(1.2).prost(11, 11, w - 22, h - 22, 0.6);
      r.farba('a').tekst(nazwa, w / 2, 38, 40, { align: 'center', waga: 900, font: 'Arial Black, Arial, sans-serif', szer: w * 0.7 });
      r.farba('t').tekst(nazwa, w / 2, 38, 40, { align: 'center', waga: 900, font: 'Arial Black, Arial, sans-serif', szer: w * 0.7, obrys: true });
      r.farba('t').tekst(opis, w / 2, 70, 15, { align: 'center', waga: 700 });
      for (const x of [34, w - 34]) { r.kolo(x, h / 2, 10).kolo(x, h / 2, 3, true); }
    });
  }
  // szyba: odblaski (smugi światła po skosie) i napisy na szybie
  kafel('szyba', 256, 256, (r, w, h) => {
    for (const [x, s] of [[40, 26], [86, 10], [150, 34], [200, 8]]) {
      r.farba('s', 0.32).g.save();
      const g = r.g;
      g.beginPath();
      g.moveTo(x, h); g.lineTo(x + s, h); g.lineTo(x + s + 120, 0); g.lineTo(x + 120, 0); g.closePath();
      g.fill();
      g.restore();
    }
    r.farba('s', 0.7).grubosc(1.2);
    for (let i = 0; i < 6; i++) { const x = 20 + i * 40 + r.r(10); r.linia(x, h - 10, x + 70, h - 70, 0.3); }
  });
  for (const [projekt, linie] of [['fabryka', ['approved by a human', 'new episode every week']], ['redact', ['no cloud  no upload', 'open 9 to 6  offline 24/7']], ['drokmo', ['speaks Polish only', 'day: Drokmo  night: Muu']]]) {
    kafel('napis-szyby-' + projekt, 480, 120, (r, w, h) => {
      r.farba('a').tekst(linie[0], w / 2, 40, 34, { align: 'center', waga: 900, font: 'Georgia, serif', szer: w - 20 });
      r.farba('t').tekst(linie[0], w / 2, 40, 34, { align: 'center', waga: 900, font: 'Georgia, serif', szer: w - 20, obrys: true });
      r.farba('t').grubosc(1.5).linia(60, 70, w - 60, 70);
      r.tekst(linie[1], w / 2, 94, 20, { align: 'center', waga: 700, szer: w - 40 });
    });
  }
}

// Rysuje atlas: kanały R, G, B to farby; skala < 1 na telefonie (mniejsza tekstura, ten sam układ).
function narysujAtlas(skala) {
  zdefiniujKafle();
  upakuj();
  const c = document.createElement('canvas');
  c.width = Math.round(ATLAS_W * skala);
  c.height = Math.round(ATLAS_H * skala);
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  let ziarno = 21;
  for (const k of KAFLE.values()) {
    g.save();
    g.scale(skala, skala);
    g.translate(k.x, k.y);
    g.beginPath();
    g.rect(-1, -1, k.w + 2, k.h + 2);
    g.clip();
    const r = new Rysik(g, losowe(ziarno++ * 7919));
    g.lineWidth = 1.5;
    k.rysuj(r, k.w, k.h);
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

// Prostokąt kafla w UV (v rośnie w górę, płótno w dół; flipY tekstury odwraca).
function uvKafla(nazwa, [u0, v0, u1, v1] = [0, 0, 1, 1]) {
  const k = KAFLE.get(nazwa);
  if (!k) throw new Error('witryny: brak kafla ' + nazwa);
  const x0 = (k.x + u0 * k.w) / ATLAS_W, x1 = (k.x + u1 * k.w) / ATLAS_W;
  const y0 = 1 - (k.y + (1 - v0) * k.h) / ATLAS_H, y1 = 1 - (k.y + (1 - v1) * k.h) / ATLAS_H;
  return [x0, y0, x1, y1];
}

// ---------------------------------------------------------------------------------------------------------------
// GEOMETRIA: wszystko z czworokątów i trójkątów z atrybutami dla shadera.
// aLok: współrzędne w ścianie (0..1) do obrysu; aKolor: kolor wypełnienia (rgb liniowe) i jego siła;
// aInfo: x obrys (0 prostokąt, 1 koło, 2 bez, 3 tylko góra i dół), y pora, z projekt (0..2), w liczba klatek animacji.
class Budowa {
  constructor() {
    this.p = []; this.n = []; this.uv = []; this.lok = []; this.kol = []; this.info = []; this.idx = [];
    this.m = new THREE.Matrix4();
    this.mn = new THREE.Matrix3();
    this.stos = [];
    this.opcje = { kolor: null, pora: ZAWSZE, proj: 0, obrys: 0, klatki: 0, czesc: null };
    // co naprawdę trafiło do geometrii: kafel albo nazwana część -> liczba wierzchołków w porze [zawsze, dzień, noc]
    this.uzyte = {};
  }
  zapisz(nazwa, pora, n) {
    (this.uzyte[nazwa] ??= [0, 0, 0])[pora] += n;
  }
  // zagnieżdżone przekształcenie i opcje (kolor, pora, projekt) dla wszystkiego, co narysuje fn
  w(macierz, opcje, fn) {
    this.stos.push([this.m.clone(), this.opcje]);
    if (macierz) this.m.multiply(macierz);
    this.mn.getNormalMatrix(this.m);
    this.opcje = { ...this.opcje, ...opcje };
    fn();
    [this.m, this.opcje] = this.stos.pop();
    this.mn.getNormalMatrix(this.m);
  }
  wierzcholek(p, n, uv, lok, o) {
    const v = new THREE.Vector3(...p).applyMatrix4(this.m);
    const nn = new THREE.Vector3(...n).applyMatrix3(this.mn).normalize();
    this.p.push(v.x, v.y, v.z);
    this.n.push(nn.x, nn.y, nn.z);
    this.uv.push(uv[0], uv[1]);
    this.lok.push(lok[0], lok[1]);
    const k = o.kolor;
    this.kol.push(k ? k.r : 0, k ? k.g : 0, k ? k.b : 0, k ? o.silaKoloru ?? 1 : 0);
    this.info.push(o.obrys, o.pora, o.proj, o.klatki);
    if (o.czesc) this.zapisz('czesc:' + o.czesc, o.pora, 1);
    return this.p.length / 3 - 1;
  }
  // czworokąt a, b, c, d (przeciwnie do wskazówek patrząc od przodu), kafel z prostokątem UV
  quad(a, b, c, d, kaf = 'papier', opcje = {}) {
    const o = { ...this.opcje, ...opcje };
    const [u0, v0, u1, v1] = Array.isArray(kaf) ? kaf : uvKafla(kaf);
    if (!Array.isArray(kaf)) this.zapisz(kaf, o.pora, 4);
    const ab = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const ad = new THREE.Vector3(...d).sub(new THREE.Vector3(...a));
    const n = ab.clone().cross(ad).normalize().toArray();
    const i0 = this.wierzcholek(a, n, [u0, v0], [0, 0], o);
    this.wierzcholek(b, n, [u1, v0], [1, 0], o);
    this.wierzcholek(c, n, [u1, v1], [1, 1], o);
    this.wierzcholek(d, n, [u0, v1], [0, 1], o);
    this.idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  }
  // prostokąt pionowy zwrócony ku +z (plakat, kartka), środek w (x, y, z)
  plakat(x, y, z, w, h, kaf, opcje) {
    this.quad([x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], kaf, opcje);
  }
  // prostopadłościan (środek, rozmiar); sciany: { px, nx, py, ny, pz, nz } -> kafel; brak = papier
  pudlo([x, y, z], [sx, sy, sz], sciany = {}, opcje = {}) {
    const a = x - sx / 2, b = x + sx / 2, c = y - sy / 2, d = y + sy / 2, e = z - sz / 2, f = z + sz / 2;
    const k = (s) => (s in sciany ? sciany[s] : sciany.reszta ?? 'papier');
    if (k('pz') !== null) this.quad([a, c, f], [b, c, f], [b, d, f], [a, d, f], k('pz'), opcje);
    if (k('nz') !== null) this.quad([b, c, e], [a, c, e], [a, d, e], [b, d, e], k('nz'), opcje);
    if (k('px') !== null) this.quad([b, c, f], [b, c, e], [b, d, e], [b, d, f], k('px'), opcje);
    if (k('nx') !== null) this.quad([a, c, e], [a, c, f], [a, d, f], [a, d, e], k('nx'), opcje);
    if (k('py') !== null) this.quad([a, d, f], [b, d, f], [b, d, e], [a, d, e], k('py'), opcje);
    if (k('ny') !== null) this.quad([a, c, e], [b, c, e], [b, c, f], [a, c, f], k('ny'), opcje);
  }
  // walec wzdłuż osi y (środek podstawy dolnej), n boków; denka z kaflem (koło)
  walec([x, y, z], r, h, n = 14, { gora = 'papier', dol = 'papier', bok = 'papier', r2 = r } = {}, opcje = {}) {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const p = (a, rr, yy) => [x + Math.sin(a) * rr, yy, z + Math.cos(a) * rr];
      if (bok) {
        const [u0, v0, u1, v1] = uvKafla(bok);
        this.zapisz(bok, { ...this.opcje, ...opcje }.pora, 4);
        const uu0 = u0 + ((u1 - u0) * i) / n, uu1 = u0 + ((u1 - u0) * (i + 1)) / n;
        this.quad(p(a0, r, y), p(a1, r, y), p(a1, r2, y + h), p(a0, r2, y + h), [uu0, v0, uu1, v1], { obrys: 3, ...opcje });
      }
    }
    for (const [yy, kaf, rr, znak] of [[y + h, gora, r2, 1], [y, dol, r, -1]]) {
      if (!kaf) continue;
      const [u0, v0, u1, v1] = uvKafla(kaf);
      const o = { ...this.opcje, obrys: 1, ...opcje };
      this.zapisz(kaf, o.pora, n + 2);
      const s = this.wierzcholek([x, yy, z], [0, znak, 0], [(u0 + u1) / 2, (v0 + v1) / 2], [0.5, 0.5], o);
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const cx = Math.sin(a), cz = Math.cos(a);
        this.wierzcholek([x + cx * rr, yy, z + cz * rr], [0, znak, 0], [(u0 + u1) / 2 + cx * (u1 - u0) / 2, (v0 + v1) / 2 - cz * (v1 - v0) / 2], [0.5 + cx * 0.5, 0.5 + cz * 0.5], o);
      }
      for (let i = 0; i < n; i++) znak > 0 ? this.idx.push(s, s + 1 + i, s + 2 + i) : this.idx.push(s, s + 2 + i, s + 1 + i);
    }
  }
  // woksele: mapa "x,y,z" -> kolor; rysowane są tylko ściany bez sąsiada; v: bok woksela (m), początek: środek podstawy
  woksele(mapa, v) {
    const ma = (x, y, z) => mapa.has(`${x},${y},${z}`);
    for (const [klucz, kolor] of mapa) {
      const [x, y, z] = klucz.split(',').map(Number);
      const o = { kolor, silaKoloru: 0.85, obrys: 0 };
      const c = [x * v, y * v + v / 2, z * v];
      const sciany = {
        px: ma(x + 1, y, z) ? null : 'papier', nx: ma(x - 1, y, z) ? null : 'papier',
        py: ma(x, y + 1, z) ? null : 'papier', ny: ma(x, y - 1, z) ? null : 'papier',
        pz: ma(x, y, z + 1) ? null : 'papier', nz: ma(x, y, z - 1) ? null : 'papier',
      };
      this.pudlo(c, [v, v, v], sciany, o);
    }
  }
  geometria() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aLok', new THREE.Float32BufferAttribute(this.lok, 2));
    g.setAttribute('aKolor', new THREE.Float32BufferAttribute(this.kol, 4));
    g.setAttribute('aInfo', new THREE.Float32BufferAttribute(this.info, 4));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

const M = {
  t: (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z),
  ry: (a) => new THREE.Matrix4().makeRotationY(a),
  rx: (a) => new THREE.Matrix4().makeRotationX(a),
  rz: (a) => new THREE.Matrix4().makeRotationZ(a),
  s: (x, y, z) => new THREE.Matrix4().makeScale(x, y ?? x, z ?? x),
  i: (...m) => m.reduce((a, b) => a.multiply(b), new THREE.Matrix4()),
};
const kolor = (hex) => new THREE.Color(hex);

// ---------------------------------------------------------------------------------------------------------------
// POSTACIE Z WOKSELI. Prymitywy (elipsoidy) w jednostkach woksela, późniejsze przykrywają wcześniejsze;
// do tego pojedyncze woksele (oczy, nos). Siedzą przodem do szyby (+z).
function postac(prymitywy, pojedyncze = []) {
  const mapa = new Map();
  for (const { c, r, k, tylko } of prymitywy) {
    const kol = kolor(k);
    for (let x = Math.floor(c[0] - r[0]); x <= Math.ceil(c[0] + r[0]); x++)
      for (let y = Math.max(0, Math.floor(c[1] - r[1])); y <= Math.ceil(c[1] + r[1]); y++)
        for (let z = Math.floor(c[2] - r[2]); z <= Math.ceil(c[2] + r[2]); z++) {
          const d = ((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2;
          if (d > 1) continue;
          const klucz = `${x},${y},${z}`;
          if (tylko === 'przykryj' && !mapa.has(klucz)) continue; // tylko przemaluj (twarz, broda na powierzchni)
          mapa.set(klucz, kol);
        }
  }
  for (const [x, y, z, k] of pojedyncze) mapa.set(`${x},${y},${z}`, kolor(k));
  return mapa;
}
// Drokmo: samica makaka tybetańskiego, pulchna, siedzi; brązowe futro, jaśniejszy brzuch i bokobrody (broda),
// blada, różowawa twarz, ciemne dłonie i stopy, krótki ogon.
function makak() {
  const futro = '#7a5738', jasne = '#b8946d', broda = '#d8c3a3', twarz = '#e8bba6', pysk = '#d49d88', ucho = '#c99580', ciemne = '#4a3322', przedr = '#654630', czubek = '#5e4129';
  const p = [
    { c: [0, 7, -0.5], r: [5.2, 6, 4.2], k: futro },
    { c: [0, 6.5, 2], r: [3.4, 4.2, 2.4], k: jasne },
    { c: [0, 15, 0.6], r: [4.4, 4, 3.9], k: futro },
    { c: [0, 17.8, -0.2], r: [3.6, 1.4, 3.4], k: czubek },
    { c: [0, 13.6, 1.8], r: [5, 2.6, 3], k: broda },
    { c: [0, 12.2, 2.6], r: [3.2, 1.6, 2], k: broda },
    { c: [0, 14.9, 3.3], r: [2.9, 2.9, 1.4], k: twarz },
    { c: [0, 13.9, 4.4], r: [1.7, 1.2, 1], k: pysk },
    { c: [-4.4, 15.6, 0.4], r: [0.9, 1.3, 0.9], k: ucho },
    { c: [4.4, 15.6, 0.4], r: [0.9, 1.3, 0.9], k: ucho },
    { c: [-5, 9, 1.2], r: [1.6, 3, 1.7], k: futro },
    { c: [5, 9, 1.2], r: [1.6, 3, 1.7], k: futro },
    { c: [-4.2, 5, 3.2], r: [1.4, 2.6, 1.5], k: przedr },
    { c: [4.2, 5, 3.2], r: [1.4, 2.6, 1.5], k: przedr },
    { c: [-3, 2.4, 2.6], r: [2.3, 2.2, 3.2], k: futro },
    { c: [3, 2.4, 2.6], r: [2.3, 2.2, 3.2], k: futro },
    { c: [-3, 3.6, 5], r: [1.4, 0.9, 1.3], k: ciemne },
    { c: [3, 3.6, 5], r: [1.4, 0.9, 1.3], k: ciemne },
    { c: [-3.4, 0.7, 5.6], r: [1.5, 0.8, 1.5], k: ciemne },
    { c: [3.4, 0.7, 5.6], r: [1.5, 0.8, 1.5], k: ciemne },
    { c: [0, 2, -4.8], r: [1.1, 1.1, 1.3], k: futro },
  ];
  const oko = '#1d130c', brew = '#4a3322', nos = '#9c6555', usta = '#7a4a3e';
  const s = [
    [-1, 15, 4, oko], [1, 15, 4, oko], [-2, 15, 4, twarz], [2, 15, 4, twarz],
    [-2, 16, 4, brew], [-1, 16, 4, brew], [0, 16, 4, twarz], [1, 16, 4, brew], [2, 16, 4, brew],
    [0, 14, 5, nos], [-1, 13, 5, usta], [0, 13, 5, usta], [1, 13, 5, usta],
  ];
  return postac(p, s);
}
// Muu: samiec duka czerwononogiego. Szare futro, owalna pomarańczowa twarz, niebieskie powieki, ciemna czapka, białe
// bokobrody i przedramiona, czarne uda i dłonie, kasztanowe podudzia, długi biały ogon.
function duk() {
  const szare = '#8d9096', biale = '#f2f0ea', czarne = '#262427', kasztan = '#8e3a20', twarz = '#e48a35', czapka = '#2b2829';
  const p = [
    { c: [0, 7, 0], r: [4.8, 6.4, 3.8], k: szare },
    { c: [0, 6.5, 2.4], r: [3.2, 4.2, 2], k: '#a2a5aa' },
    { c: [0, 14.4, 0.3], r: [3.9, 3.7, 3.5], k: szare },
    { c: [0, 16.3, -0.1], r: [3.9, 1.6, 3.6], k: czapka },
    { c: [-3.3, 13.4, 1.6], r: [1.7, 2.6, 1.7], k: biale },
    { c: [3.3, 13.4, 1.6], r: [1.7, 2.6, 1.7], k: biale },
    { c: [0, 13.8, 3], r: [2.3, 2.8, 1.4], k: twarz },
    { c: [-4.6, 9.4, 0.8], r: [1.6, 2.6, 1.6], k: szare },
    { c: [4.6, 9.4, 0.8], r: [1.6, 2.6, 1.6], k: szare },
    { c: [-4.2, 5.2, 2.6], r: [1.5, 2.8, 1.5], k: biale },
    { c: [4.2, 5.2, 2.6], r: [1.5, 2.8, 1.5], k: biale },
    { c: [-3.3, 2.8, 4.1], r: [1.3, 1, 1.2], k: czarne },
    { c: [3.3, 2.8, 4.1], r: [1.3, 1, 1.2], k: czarne },
    { c: [-2.9, 2.5, 1.4], r: [2.1, 2, 2.6], k: czarne },
    { c: [2.9, 2.5, 1.4], r: [2.1, 2, 2.6], k: czarne },
    { c: [-3.1, 1.4, 4], r: [1.5, 1.6, 1.4], k: kasztan },
    { c: [3.1, 1.4, 4], r: [1.5, 1.6, 1.4], k: kasztan },
    { c: [-3.2, 0.4, 5.4], r: [1.3, 0.6, 1], k: czarne },
    { c: [3.2, 0.4, 5.4], r: [1.3, 0.6, 1], k: czarne },
  ];
  const oko = '#1c1a1c', powieka = '#4f7fcf', nos = '#c06a2c', usta = '#6c3f22';
  const s = [
    [-1, 14, 4, oko], [1, 14, 4, oko], [-1, 15, 4, powieka], [1, 15, 4, powieka], [-2, 15, 3, powieka], [2, 15, 3, powieka],
    [0, 13, 5, nos], [0, 12, 4, usta], [-1, 11, 4, biale], [0, 11, 4, biale], [1, 11, 4, biale],
  ];
  const mapa = postac(p, s);
  // długi biały ogon: od pleców w dół, po blacie cokołu i zwisa przez jego przednią krawędź
  const ogon = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const x = 4 + Math.sin(t * 3.2) * 5 + t * 4;
    const y = Math.max(0, 3 - t * 6) - Math.max(0, (t - 0.55) * 34);
    const z = -3.6 + t * 15;
    ogon.push([Math.round(x), Math.round(y), Math.round(z)]);
  }
  for (const [x, y, z] of ogon) mapa.set(`${x},${y},${z}`, kolor(biale));
  return mapa;
}

// ---------------------------------------------------------------------------------------------------------------
// WITRYNY: rama, cokół z blatem, ściany, szyld nad szybą, lampy; potem rzeczy danego projektu.
// Układ lokalny witryny: x w prawo (patrząc z ulicy), y w górę od chodnika, z na zewnątrz; szyba w z = 0,
// tylna ściana w z = -glab. Wszystko dla jednego projektu idzie z opcją proj (kolor projektu w shaderze).
function rama(b, szer, glab, projekt) {
  const W = szer / 2;
  // cokół pod szybą (z płycinami) i blat wystawy (deski)
  b.pudlo([0, BLAT / 2, -0.04], [szer, BLAT, 0.08], { pz: 'cokol' });
  b.pudlo([0, BLAT - 0.015, -glab / 2], [szer, 0.03, glab], { py: 'deski' });
  // tylna i boczne ściany (od blatu do szyldu), sufit z szyną lamp
  b.quad([-W, BLAT, -glab], [W, BLAT, -glab], [W, PAS_GORA, -glab], [-W, PAS_GORA, -glab], 'papier', { obrys: 2 });
  for (const s of [-1, 1]) {
    const x = s * W;
    const p = s < 0 ? [[x, BLAT, -glab], [x, BLAT, 0], [x, SZYBA_GORA, 0], [x, SZYBA_GORA, -glab]] : [[x, BLAT, 0], [x, BLAT, -glab], [x, SZYBA_GORA, -glab], [x, SZYBA_GORA, 0]];
    b.quad(...p, 'bok', { obrys: 2 });
  }
  b.quad([-W, SZYBA_GORA, 0], [W, SZYBA_GORA, 0], [W, SZYBA_GORA, -glab], [-W, SZYBA_GORA, -glab], 'papier', { obrys: 2 });
  // szyna i lampki (świecące denka)
  b.pudlo([0, SZYBA_GORA - 0.03, -glab * 0.45], [szer - 0.2, 0.03, 0.04], {});
  const n = Math.max(3, Math.round(szer / 0.6));
  for (let i = 0; i < n; i++) {
    const x = -W + 0.2 + ((szer - 0.4) * (i + 0.5)) / n;
    b.w(M.i(M.t(x, SZYBA_GORA - 0.06, -glab * 0.45), M.rx(0.5 * (i % 2 ? 1 : -1) * 0.6)), {}, () => {
      b.walec([0, -0.12, 0], 0.035, 0.12, 10, { dol: 'swiatlo', gora: null, r2: 0.045 });
    });
  }
  // rama: słupki, belka nad szybą, listwa pod szybą
  b.pudlo([-W + 0.04, (SZYBA_GORA + BLAT) / 2, 0.01], [0.08, SZYBA_GORA - BLAT + 0.06, 0.1], {});
  b.pudlo([W - 0.04, (SZYBA_GORA + BLAT) / 2, 0.01], [0.08, SZYBA_GORA - BLAT + 0.06, 0.1], {});
  b.pudlo([0, BLAT + 0.025, 0.02], [szer, 0.05, 0.1], {});
  b.pudlo([0, SZYBA_GORA + 0.02, 0.02], [szer, 0.06, 0.1], {});
  // pas szyldu nad szybą
  b.pudlo([0, (SZYBA_GORA + 0.05 + PAS_GORA) / 2, 0.04], [szer + 0.04, PAS_GORA - SZYBA_GORA - 0.05, 0.12], { pz: 'pas-' + projekt });
}

function witrynaFabryka(b, szer, glab) {
  const W = szer / 2, z0 = -glab;
  // tablica korkowa na tylnej ścianie
  b.plakat(0, (BLAT + SZYBA_GORA) / 2 + 0.03, z0 + 0.005, szer - 0.02, SZYBA_GORA - BLAT - 0.06, 'sciana-fabryka', { obrys: 2 });
  // biurko animatora po lewej: blat na nogach, monitor z pętlą, lampka, kubek z ołówkami
  b.pudlo([-W + 0.55, BLAT + 0.42, z0 + 0.3], [0.9, 0.03, 0.5], {});
  for (const [x, z] of [[-0.42, -0.22], [0.42, -0.22], [-0.42, 0.22], [0.42, 0.22]]) b.pudlo([-W + 0.55 + x, BLAT + 0.2, z0 + 0.3 + z], [0.025, 0.4, 0.025], {});
  b.w(M.i(M.t(-W + 0.5, BLAT + 0.435, z0 + 0.22), M.ry(0.25)), {}, () => {
    b.pudlo([0, 0.012, 0], [0.16, 0.024, 0.1], {});
    b.pudlo([0, 0.1, -0.02], [0.03, 0.18, 0.02], {});
    b.pudlo([0, 0.27, 0], [0.48, 0.32, 0.03], { pz: null, nz: 'obudowa' });
    b.quad([-0.22, 0.13, 0.016], [0.22, 0.13, 0.016], [0.22, 0.41, 0.016], [-0.22, 0.41, 0.016], uvKafla('ekran-petla', [0, 0, 1 / 8, 1]), { klatki: 8, obrys: 0, czesc: 'ekran-petla' });
    b.quad([-0.24, 0.11, 0.016], [0.24, 0.11, 0.016], [0.24, 0.13, 0.016], [-0.24, 0.13, 0.016], 'tusz', { obrys: 2 });
    b.quad([-0.24, 0.41, 0.016], [0.24, 0.41, 0.016], [0.24, 0.43, 0.016], [-0.24, 0.43, 0.016], 'tusz', { obrys: 2 });
  });
  // lampka kreślarska: podstawa, dwa ramiona, klosz
  b.w(M.t(-W + 0.92, BLAT + 0.435, z0 + 0.2), {}, () => {
    b.walec([0, 0, 0], 0.07, 0.02, 12);
    b.w(M.i(M.t(0, 0.02, 0), M.rz(0.35)), {}, () => b.pudlo([0, 0.17, 0], [0.018, 0.34, 0.018], {}));
    b.w(M.i(M.t(-0.115, 0.34, 0), M.rz(-1.1)), {}, () => b.pudlo([0, 0.13, 0], [0.018, 0.26, 0.018], {}));
    b.w(M.i(M.t(0.11, 0.42, 0.02), M.rz(2.4)), {}, () => b.walec([0, 0, 0], 0.03, 0.1, 12, { gora: null, dol: 'swiatlo', r2: 0.075 }));
  });
  b.walec([-W + 0.2, BLAT + 0.435, z0 + 0.42], 0.035, 0.09, 10, { gora: 'tusz' });
  for (let i = 0; i < 5; i++) b.w(M.i(M.t(-W + 0.2 + (i - 2) * 0.01, BLAT + 0.5, z0 + 0.42), M.rz((i - 2) * 0.12)), {}, () => b.pudlo([0, 0.06, 0], [0.008, 0.14, 0.008], { py: 'akcent' }));
  // rolki filmu: dwie stojące na blacie, jedna na trzpieniu, taśma rozwinięta z rolki po blacie
  const rolka = (m) => b.w(m, {}, () => b.walec([0, -0.02, 0], 0.17, 0.04, 20, { gora: 'rolka', dol: 'rolka', bok: 'stos-bok' }));
  rolka(M.i(M.t(-0.12, BLAT + 0.17, z0 + 0.38), M.rx(Math.PI / 2), M.rz(0.1)));
  rolka(M.i(M.t(0.18, BLAT + 0.15, z0 + 0.43), M.rx(Math.PI / 2 - 0.1), M.ry(0.3), M.s(0.88)));
  rolka(M.i(M.t(0.06, BLAT + 0.025, -0.24), M.ry(0.6)));
  b.w(M.i(M.t(0.05, BLAT + 0.006, -0.2), M.ry(-0.25)), {}, () => {
    b.quad([0.05, 0, 0.0], [0.95, 0, 0.05], [0.95, 0, -0.03], [0.05, 0, -0.08], 'tasma', { obrys: 2 });
  });
  // klaps oparty o tablicę
  b.w(M.i(M.t(0.62, BLAT + 0.17, z0 + 0.1), M.rx(-0.2), M.ry(-0.15)), {}, () => {
    b.pudlo([0, 0, 0], [0.3, 0.23, 0.015], { pz: 'klaps' });
    b.w(M.i(M.t(-0.15, 0.115, 0.01), M.rz(0.25)), {}, () => b.pudlo([0.15, 0.025, 0], [0.3, 0.045, 0.012], { pz: 'tusz' }));
  });
  // kartka APPROVED na sztaludze przy szybie: jedyny ręczny krok projektu
  b.w(M.i(M.t(W - 0.62, BLAT, -0.22), M.ry(-0.25)), {}, () => {
    for (const s of [-1, 1]) b.w(M.i(M.t(s * 0.15, 0.27, 0.03), M.rz(s * 0.12), M.rx(-0.12)), {}, () => b.pudlo([0, 0, 0], [0.02, 0.56, 0.02], {}));
    b.w(M.i(M.t(0, 0.25, -0.08), M.rx(0.35)), {}, () => b.pudlo([0, 0, 0], [0.02, 0.52, 0.02], {}));
    b.pudlo([0, 0.27, 0.05], [0.44, 0.02, 0.05], {});
    b.w(M.i(M.t(0, 0.43, 0.04), M.rx(-0.12)), {}, () => b.pudlo([0, 0, 0], [0.44, 0.31, 0.01], { pz: 'approved' }));
  });
  // stos kartek scenariusza i ołówek
  for (let i = 0; i < 6; i++) b.pudlo([W - 0.25 + 0.006 * i, BLAT + 0.006 + i * 0.008, -0.55], [0.22, 0.008, 0.3], { py: i === 5 ? 'dokument0' : 'papier', px: 'stos-bok', nx: 'stos-bok' });
  b.w(M.i(M.t(W - 0.26, BLAT + 0.06, -0.5), M.ry(0.7)), {}, () => b.pudlo([0, 0, 0], [0.18, 0.01, 0.01], { reszta: 'akcent' }));
  // kamera na statywie przy szybie (trzy nogi, głowica, korpus, obiektyw z osłoną)
  // stoi na środku witryny i celuje w sztalugę APPROVED, z dala od monitora z pętlą
  b.w(M.i(M.t(0.42, BLAT, -0.52), M.ry(1.25)), {}, () => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      b.w(M.i(M.t(Math.sin(a) * 0.13, 0.3, Math.cos(a) * 0.13), M.ry(a), M.rx(-0.38)), {}, () => b.pudlo([0, 0, 0], [0.016, 0.64, 0.016], {}));
    }
    b.pudlo([0, 0.62, 0], [0.05, 0.05, 0.05], {});
    b.pudlo([0, 0.72, -0.02], [0.13, 0.14, 0.22], { reszta: 'obudowa', pz: 'papier' });
    b.w(M.i(M.t(0, 0.72, 0.09), M.rx(Math.PI / 2)), {}, () => b.walec([0, 0, 0], 0.045, 0.09, 12, { gora: null, dol: 'tusz' }));
    b.w(M.i(M.t(0, 0.72, 0.2), M.rx(Math.PI / 2)), {}, () => b.walec([0, -0.02, 0], 0.05, 0.04, 12, { gora: 'tusz', dol: null, r2: 0.065 }));
    b.pudlo([0, 0.81, -0.04], [0.04, 0.03, 0.08], {});
    b.walec([0.07, 0.75, -0.08], 0.01, 0.01, 8, { gora: 'akcent' });
  });
  // taśmy filmu zwisające spod sufitu (klatki do przejrzenia) i puszki z filmem pod biurkiem
  // trzy taśmy na lewym marginesie tablicy (przed nagłówkiem i pierwszą kolumną kadrów, nad monitorem), w różnej
  // głębokości; z dala od kadrów storyboardu, karteczek, kolejki renderów i naklejki na szybie
  for (const [x, dl, obrot, z] of [[-W + 0.08, 0.9, 0.2, 0.25], [-W + 0.17, 0.7, -0.3, 0.25], [-W + 0.1, 0.5, 0.6, 0.45]]) {
    b.w(M.i(M.t(x, SZYBA_GORA - 0.02, z0 + z), M.ry(obrot)), {}, () => {
      b.quad([0.03, 0, 0], [0.03, -dl, 0], [-0.03, -dl, 0], [-0.03, 0, 0], uvKafla('tasma', [0, 0, Math.min(1, dl / 0.9), 1]), { obrys: 2 }); // klatki wzdłuż taśmy
      b.pudlo([0, 0.005, 0], [0.05, 0.01, 0.02], { reszta: 'akcent' });
    });
  }
  for (let i = 0; i < 4; i++) b.walec([-W + 0.4 + (i % 2) * 0.05, BLAT + i * 0.035, z0 + 0.32 + (i % 2) * 0.03], 0.13, 0.03, 16, { gora: i === 3 ? 'rolka' : 'papier', bok: 'stos-bok' });
}

function witrynaRedact(b, szer, glab) {
  const W = szer / 2, z0 = -glab;
  b.plakat(0, (BLAT + SZYBA_GORA) / 2 + 0.03, z0 + 0.005, szer - 0.02, SZYBA_GORA - BLAT - 0.06, 'sciana-redact', { obrys: 2 });
  // stolik: laptop offline, pieczątki, poduszka z tuszem, dokumenty
  b.pudlo([0.1, BLAT + 0.36, z0 + 0.42], [1.3, 0.03, 0.62], { py: 'deski' });
  for (const [x, z] of [[-0.6, -0.26], [0.6, -0.26], [-0.6, 0.26], [0.6, 0.26]]) b.pudlo([0.1 + x, BLAT + 0.17, z0 + 0.42 + z], [0.03, 0.34, 0.03], {});
  const blat = BLAT + 0.375;
  // laptop: podstawa z klawiaturą, klapa z ekranem aplikacji
  b.w(M.i(M.t(0.0, blat, z0 + 0.42), M.ry(0.28)), {}, () => {
    b.pudlo([0, 0.01, 0], [0.4, 0.02, 0.28], { py: 'klawiatura' });
    b.w(M.i(M.t(0, 0.02, -0.14), M.rx(-0.3)), {}, () => {
      b.pudlo([0, 0.13, -0.006], [0.4, 0.26, 0.012], { pz: null });
      b.quad([-0.19, 0.012, 0.001], [0.19, 0.012, 0.001], [0.19, 0.25, 0.001], [-0.19, 0.25, 0.001], 'laptop-ekran', { obrys: 0 });
    });
  });
  // pieczątki: rączka (walec), główka, stopka; jedna leży, odcisk [PESEL] widać od spodu
  const pieczatka = (m) => b.w(m, {}, () => {
    b.pudlo([0, 0.015, 0], [0.09, 0.03, 0.06], { ny: 'pieczatka', reszta: 'papier' });
    b.walec([0, 0.03, 0], 0.014, 0.08, 8);
    b.walec([0, 0.11, 0], 0.028, 0.035, 10, { gora: 'akcent' });
  });
  pieczatka(M.t(0.5, blat, z0 + 0.32));
  pieczatka(M.t(0.62, blat, z0 + 0.5));
  pieczatka(M.i(M.t(0.42, blat + 0.03, z0 + 0.6), M.rz(Math.PI / 2), M.ry(0.4)));
  b.pudlo([0.56, blat + 0.012, z0 + 0.66], [0.14, 0.024, 0.09], { py: 'poduszka' });
  b.w(M.i(M.t(-0.42, blat + 0.004, z0 + 0.5), M.ry(-0.3)), {}, () => b.pudlo([0, 0, 0], [0.2, 0.006, 0.28], { py: 'dokument1' }));
  for (let i = 0; i < 4; i++) b.pudlo([-0.46 + i * 0.004, blat + 0.012 + i * 0.008, z0 + 0.25], [0.2, 0.008, 0.27], { py: i === 3 ? 'dokument2' : 'papier', px: 'stos-bok', pz: 'stos-bok' });
  // niszczarka przy szybie: kosz z paskami, korpus z frontem, kartka wchodząca w szczelinę
  b.w(M.i(M.t(-W + 0.32, BLAT, -0.3), M.ry(0.35)), {}, () => {
    b.pudlo([0, 0.2, 0], [0.36, 0.4, 0.26], { pz: 'paski-papieru', px: 'paski-papieru', nx: 'paski-papieru', py: null });
    b.pudlo([0, 0.19, 0], [0.33, 0.37, 0.23], { py: 'paski-papieru', pz: null, px: null, nx: null, nz: null, ny: null });
    b.pudlo([0, 0.47, 0], [0.38, 0.14, 0.28], { pz: 'niszczarka', py: 'tusz' });
    b.pudlo([0, 0.545, 0], [0.32, 0.012, 0.05], { reszta: 'tusz' });
    b.w(M.i(M.t(0, 0.65, 0.01), M.rx(-0.12)), {}, () => b.pudlo([0, 0, 0], [0.21, 0.22, 0.003], { pz: 'dokument0', nz: 'dokument1' }));
    // paski wysypane z kosza na blat
    for (let i = 0; i < 14; i++) {
      const x = -0.15 + i * 0.024, d = 0.08 + (i % 4) * 0.04;
      b.w(M.i(M.t(x, 0.003, 0.15 + d / 2), M.ry((i % 5) * 0.2 - 0.4)), {}, () => b.pudlo([0, 0, 0], [0.008, 0.003, d], { py: i % 4 ? 'papier' : 'tusz' }));
    }
  });
  // pod stolikiem: pudło archiwum z teczkami, kosz ze zmiętymi kartkami
  b.pudlo([0.35, BLAT + 0.12, z0 + 0.4], [0.4, 0.24, 0.3], { pz: 'stos-bok', reszta: 'papier' });
  for (let i = 0; i < 5; i++) b.pudlo([0.22 + i * 0.06, BLAT + 0.27, z0 + 0.4], [0.012, 0.1, 0.26], { reszta: i % 2 ? 'papier' : 'akcent' });
  b.walec([-0.25, BLAT, z0 + 0.45], 0.1, 0.24, 14, { gora: null, bok: 'paski-papieru', r2: 0.12 });
  for (let i = 0; i < 6; i++) b.w(M.i(M.t(-0.25 + Math.sin(i * 2.3) * 0.06, BLAT + 0.22 + (i % 3) * 0.03, z0 + 0.45 + Math.cos(i * 2.3) * 0.06), M.ry(i), M.rx(i * 0.7)), {}, () => b.pudlo([0, 0, 0], [0.05, 0.045, 0.05], { reszta: 'dokument' + (i % 3) }));
  // kłódka przy laptopie
  b.w(M.t(-0.24, blat, z0 + 0.6), {}, () => {
    b.pudlo([0, 0.03, 0], [0.06, 0.05, 0.025], { pz: 'akcent' });
    b.w(M.rx(Math.PI / 2), {}, () => b.walec([0, -0.006, -0.07], 0.022, 0.012, 10, { gora: null, dol: null, bok: 'papier' }));
  });
  // przy szybie: tabliczka „[PESEL]” na stojaku
  b.w(M.i(M.t(W - 0.32, BLAT, -0.22), M.ry(-0.3)), {}, () => {
    b.pudlo([0, 0.01, 0], [0.18, 0.02, 0.1], {});
    b.w(M.rx(-0.25), {}, () => b.pudlo([0, 0.14, 0], [0.24, 0.22, 0.01], { pz: 'dokument2' }));
  });
}

function witrynaDrokmo(b, szer, glab) {
  const W = szer / 2, z0 = -glab;
  b.plakat(0, (BLAT + SZYBA_GORA) / 2 + 0.03, z0 + 0.005, szer - 0.02, SZYBA_GORA - BLAT - 0.06, 'sciana-drokmo', { obrys: 2 });
  // biurko z Makiem: ekran z poranną gazetą (dzień) albo nocnym ekranem Muu, nóżka, klawiatura, mysz
  b.pudlo([W - 0.75, BLAT + 0.4, z0 + 0.38], [1.2, 0.03, 0.6], { py: 'deski' });
  for (const [x, z] of [[-0.56, -0.26], [0.56, -0.26], [-0.56, 0.26], [0.56, 0.26]]) b.pudlo([W - 0.75 + x, BLAT + 0.2, z0 + 0.38 + z], [0.03, 0.4, 0.03], {});
  const blat = BLAT + 0.415;
  b.w(M.i(M.t(W - 0.78, blat, z0 + 0.3), M.ry(-0.18)), {}, () => {
    b.pudlo([0, 0.006, 0], [0.18, 0.012, 0.14], {});
    b.w(M.rx(-0.12), {}, () => b.pudlo([0, 0.12, -0.04], [0.14, 0.22, 0.015], {}));
    b.pudlo([0, 0.38, 0], [0.62, 0.44, 0.025], { pz: null });
    b.quad([-0.29, 0.2, 0.0126], [0.29, 0.2, 0.0126], [0.29, 0.56, 0.0126], [-0.29, 0.56, 0.0126], 'mac-gazeta', { obrys: 0, pora: DZIEN });
    b.quad([-0.29, 0.2, 0.0126], [0.29, 0.2, 0.0126], [0.29, 0.56, 0.0126], [-0.29, 0.56, 0.0126], 'mac-noc', { obrys: 0, pora: NOC });
    b.quad([-0.31, 0.16, 0.0126], [0.31, 0.16, 0.0126], [0.31, 0.2, 0.0126], [-0.31, 0.2, 0.0126], 'papier', { obrys: 2 });
    b.pudlo([0, 0.006, 0.22], [0.36, 0.012, 0.12], { py: 'mac-klawiatura' });
    b.w(M.t(0.27, 0.01, 0.22), {}, () => b.pudlo([0, 0, 0], [0.05, 0.02, 0.09], {}));
  });
  // kalendarzyk, gazeta, kubek kawy (dzień) / miska fig i liście (noc)
  b.w(M.i(M.t(W - 0.25, blat, z0 + 0.5), M.ry(-0.5)), {}, () => {
    b.w(M.rx(-0.3), {}, () => b.pudlo([0, 0.07, 0], [0.13, 0.14, 0.012], { pz: 'kalendarzyk' }));
    b.pudlo([0, 0.01, -0.03], [0.13, 0.02, 0.08], {});
  });
  b.w(M.i(M.t(W - 1.2, blat + 0.004, z0 + 0.52), M.ry(0.35)), {}, () => b.pudlo([0, 0, 0], [0.34, 0.008, 0.23], { py: 'gazeta' }));
  b.w(M.t(W - 0.42, blat, z0 + 0.58), { pora: DZIEN }, () => {
    b.walec([0, 0, 0], 0.045, 0.1, 12, { bok: 'kubek', gora: 'tusz' });
    b.w(M.t(0.055, 0.05, 0), {}, () => b.pudlo([0, 0, 0], [0.02, 0.06, 0.015], {}));
  });
  b.w(M.t(W - 0.42, blat, z0 + 0.58), { pora: NOC, czesc: 'figi' }, () => {
    b.walec([0, 0, 0], 0.08, 0.05, 14, { gora: 'tusz', r2: 0.11 });
    for (let i = 0; i < 4; i++) b.w(M.t(Math.cos(i * 1.6) * 0.05, 0.06, Math.sin(i * 1.6) * 0.05), { kolor: kolor('#6b3b6e'), silaKoloru: 0.8 }, () => b.pudlo([0, 0, 0], [0.04, 0.04, 0.04], {}));
    for (let i = 0; i < 5; i++) b.w(M.i(M.t(-0.14 + i * 0.03, 0.004, 0.06 - i * 0.02), M.ry(i * 0.9)), { kolor: kolor('#4d7a3a'), silaKoloru: 0.8 }, () => b.pudlo([0, 0, 0], [0.09, 0.004, 0.04], {}));
  });
  // postać na cokole przy szybie: makak z wokseli (dzień) albo Muu (noc)
  const V = 0.033;
  const cokol = [-W + 0.62, BLAT, -0.36];
  b.pudlo([cokol[0], cokol[1] + 0.16, cokol[2]], [0.48, 0.32, 0.4], { pz: 'cokol', px: 'cokol', nx: 'cokol' });
  b.w(M.i(M.t(cokol[0], cokol[1] + 0.32, cokol[2] - 0.02), M.ry(0.35)), { pora: DZIEN, czesc: 'makak' }, () => b.woksele(makak(), V));
  b.w(M.i(M.t(cokol[0], cokol[1] + 0.32, cokol[2] - 0.02), M.ry(0.35)), { pora: NOC, czesc: 'muu' }, () => b.woksele(duk(), V));
  // luźne klocki (woksele) przy cokole i mała wieża z nich: Drokmo jest „z klocków”
  const klocki = ['#7a5738', '#e8bba6', '#d8c3a3', '#4a3322', '#8d9096', '#e48a35', '#4f7fcf', '#f2f0ea'];
  for (let i = 0; i < 14; i++) {
    const x = cokol[0] - 0.3 + (i % 7) * 0.1 + Math.sin(i * 3.1) * 0.03, z = -0.12 - Math.floor(i / 7) * 0.09 + Math.cos(i * 2.2) * 0.02;
    b.w(M.i(M.t(x, BLAT + V / 2, z), M.ry(i * 0.6)), { kolor: kolor(klocki[i % klocki.length]) }, () => b.pudlo([0, 0, 0], [V, V, V], {}));
  }
  for (let i = 0; i < 5; i++) b.w(M.i(M.t(cokol[0] + 0.32, BLAT + V / 2 + i * V, -0.14), M.ry(i * 0.25)), { kolor: kolor(klocki[(i * 3) % klocki.length]) }, () => b.pudlo([0, 0, 0], [V, V, V], {}));
  // figowiec w donicy między cokołem a biurkiem: pień, gałęzie, liście z wokseli i kilka fig (Drokmo lubi figi)
  const ziarno = losowe(77);
  const fig = [-0.22, BLAT, z0 + 0.3];
  b.walec([fig[0], fig[1], fig[2]], 0.12, 0.24, 14, { gora: 'tusz', r2: 0.15 }, { kolor: kolor('#b5653e'), silaKoloru: 0.8 });
  b.w(null, { kolor: kolor('#6a4a30'), silaKoloru: 0.8 }, () => {
    b.pudlo([fig[0], fig[1] + 0.7, fig[2]], [0.035, 0.95, 0.035], {});
    for (const [rz, y, l] of [[0.7, 0.85, 0.32], [-0.8, 1.0, 0.3], [0.4, 1.15, 0.24], [-0.3, 1.25, 0.2]]) {
      b.w(M.i(M.t(fig[0], fig[1] + y, fig[2]), M.rz(rz)), {}, () => b.pudlo([0, l / 2, 0], [0.022, l, 0.022], {}));
    }
  });
  const liscie = ['#4d7a3a', '#5f8f45', '#3e6630', '#6fa052'];
  for (let i = 0; i < 120; i++) {
    const a = ziarno() * Math.PI * 2, r = 0.08 + ziarno() * 0.32, y = 0.95 + ziarno() * 0.62 - r * 0.4;
    const x = fig[0] + Math.cos(a) * r, z = fig[2] + Math.sin(a) * r * 0.55;
    const owoc = i % 11 === 0;
    b.w(M.i(M.t(x, fig[1] + y, z), M.ry(a), M.rz(ziarno() - 0.5)), { kolor: kolor(owoc ? '#6b3b6e' : liscie[i % 4]), silaKoloru: 0.85, obrys: 0 }, () => b.pudlo([0, 0, 0], owoc ? [0.035, 0.035, 0.035] : [0.07, 0.018, 0.05], {}));
  }
  // stos książek przy biurku i pudło z klockami pod blatem (część się wysypała)
  const ksiazki = [['#2f5d8a', 0.3, 0.05], ['#c9a227', 0.27, 0.04], ['#8a2f3b', 0.32, 0.06], ['#3f6b4a', 0.25, 0.045], ['#e8e2d0', 0.22, 0.035]];
  let yk = BLAT;
  ksiazki.forEach(([k, d, h], i) => {
    b.w(M.i(M.t(W - 1.55, yk + h / 2, z0 + 0.62), M.ry(i * 0.27 - 0.5)), { kolor: kolor(k), silaKoloru: 0.8 }, () => b.pudlo([0, 0, 0], [d, h, d * 0.72], { py: 'papier' }));
    yk += h;
  });
  b.w(M.i(M.t(W - 0.45, BLAT + 0.13, z0 + 0.36), M.ry(0.12)), { kolor: kolor('#b08a5a'), silaKoloru: 0.75 }, () => {
    b.pudlo([0, 0, 0], [0.36, 0.26, 0.3], { py: null });
    b.w(M.i(M.t(0, 0.13, 0.15), M.rx(-0.9)), {}, () => b.pudlo([0, 0, 0.09], [0.36, 0.006, 0.18], {}));
  });
  for (let i = 0; i < 18; i++) {
    const x = W - 0.45 + (ziarno() - 0.5) * 0.3, y = BLAT + 0.2 + ziarno() * 0.04, z = z0 + 0.36 + (ziarno() - 0.5) * 0.24;
    b.w(M.i(M.t(x, y, z), M.ry(ziarno() * 3)), { kolor: kolor(klocki[i % klocki.length]) }, () => b.pudlo([0, 0, 0], [V, V, V], {}));
  }
  for (let i = 0; i < 9; i++) {
    const x = W - 0.75 + ziarno() * 0.5, z = z0 + 0.62 + ziarno() * 0.25;
    b.w(M.i(M.t(x, BLAT + V / 2, z), M.ry(ziarno() * 3)), { kolor: kolor(klocki[(i * 5) % klocki.length]) }, () => b.pudlo([0, 0, 0], [V, V, V], {}));
  }
  // girlanda z chorągiewek nad biurkiem: sznurek i trójkąty w kolorach klocków
  const g0 = [-W + 1.05, SZYBA_GORA - 0.42, z0 + 0.06], g1 = [W - 0.2, SZYBA_GORA - 0.38, z0 + 0.06];
  const nG = 11;
  for (let i = 0; i < nG; i++) {
    const t0 = i / nG, t1 = (i + 0.85) / nG;
    const yA = g0[1] + (g1[1] - g0[1]) * t0 - Math.sin(Math.PI * t0) * 0.12, yB = g0[1] + (g1[1] - g0[1]) * t1 - Math.sin(Math.PI * t1) * 0.12;
    const xA = g0[0] + (g1[0] - g0[0]) * t0, xB = g0[0] + (g1[0] - g0[0]) * t1;
    b.w(null, { kolor: kolor(klocki[(i * 3 + 1) % klocki.length]), silaKoloru: 0.8, obrys: 0 }, () => {
      b.quad([xA, yA - 0.004, g0[2]], [xB, yB - 0.004, g0[2]], [xB, yB + 0.004, g0[2]], [xA, yA + 0.004, g0[2]], 'tusz');
      const xm = (xA + xB) / 2, ym = (yA + yB) / 2;
      b.quad([xA, yA, g0[2] + 0.002], [xm, ym - 0.13, g0[2] + 0.002], [xm, ym - 0.13, g0[2] + 0.002], [xB, yB, g0[2] + 0.002], 'papier');
    });
  }
  // dymek na patyku obok postaci
  b.w(M.i(M.t(cokol[0] + 0.42, BLAT, -0.3), M.ry(-0.2)), {}, () => {
    b.pudlo([0, 0.01, 0], [0.12, 0.02, 0.08], {});
    b.pudlo([0, 0.45, 0], [0.015, 0.86, 0.015], {});
    b.pudlo([0, 0.98, 0.01], [0.44, 0.22, 0.01], { pz: 'dymek-dzien' }, { pora: DZIEN });
    b.pudlo([0, 0.98, 0.01], [0.44, 0.22, 0.01], { pz: 'dymek-noc' }, { pora: NOC });
  });
  // w nocy księżyc i gwiazdy na żyłkach pod sufitem
  b.w(null, { pora: NOC, czesc: 'ksiezyc' }, () => {
    for (let i = 0; i < 6; i++) {
      const x = -W + 0.3 + i * (szer - 0.6) / 5, y = SZYBA_GORA - 0.25 - (i % 3) * 0.12, z = -glab * 0.55;
      b.pudlo([x, (y + SZYBA_GORA) / 2, z], [0.004, SZYBA_GORA - y, 0.004], {});
      if (i === 2) b.walec([x, y - 0.06, z], 0.07, 0.012, 14, { gora: 'swiatlo', dol: 'swiatlo', bok: 'polswiatlo' }, {});
      else b.w(M.i(M.t(x, y - 0.03, z), M.rz(0.785)), {}, () => b.pudlo([0, 0, 0], [0.045, 0.045, 0.008], { pz: 'swiatlo', nz: 'swiatlo', reszta: 'polswiatlo' }));
    }
  });
  // w dzień słońce na żyłce
  b.w(null, { pora: DZIEN }, () => {
    const x = 0.2, y = SZYBA_GORA - 0.35, z = -glab * 0.55;
    b.pudlo([x, (y + SZYBA_GORA) / 2, z], [0.004, SZYBA_GORA - y, 0.004], {});
    b.w(M.t(x, y - 0.09, z), {}, () => {
      b.walec([0, -0.006, 0], 0.08, 0.012, 16, { gora: 'akcent', dol: 'akcent' }, {});
      for (let i = 0; i < 8; i++) b.w(M.rz((i * Math.PI) / 4), {}, () => b.pudlo([0.12, 0, 0], [0.05, 0.012, 0.008], { reszta: 'akcent' }));
    });
  });
}

// Szyby (osobna, przezroczysta siatka): odblaski i napisy na szybie.
function szyby(b, szer) {
  const W = szer / 2;
  b.quad([-W + 0.08, BLAT + 0.05, 0.002], [W - 0.08, BLAT + 0.05, 0.002], [W - 0.08, SZYBA_GORA - 0.01, 0.002], [-W + 0.08, SZYBA_GORA - 0.01, 0.002], 'szyba', { obrys: 2 });
}
function napisSzyby(b, szer, projekt) {
  const W = szer / 2;
  const w = Math.min(1.1, szer * 0.42), h = w / 4;
  const x = W - 0.12 - w / 2, y = SZYBA_GORA - 0.2;
  b.quad([x - w / 2, y - h / 2, 0.004], [x + w / 2, y - h / 2, 0.004], [x + w / 2, y + h / 2, 0.004], [x - w / 2, y + h / 2, 0.004], 'napis-szyby-' + projekt, { obrys: 2 });
}

// ---------------------------------------------------------------------------------------------------------------
// SHADER
const VERT = /* glsl */ `
  attribute vec2 aLok;
  attribute vec4 aKolor;
  attribute vec4 aInfo;
  uniform float uNoc;
  uniform float uCzas;
  uniform float uKlatkaDu;
  varying vec2 vUv, vLok;
  varying vec4 vKolor;
  varying float vObrys, vProj;
  varying vec3 vPozW, vNorW;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vLok = aLok;
    vKolor = aKolor;
    vObrys = aInfo.x;
    vProj = aInfo.z;
    if (aInfo.w > 0.5) vUv.x += floor(mod(uCzas * 6.0, aInfo.w)) * uKlatkaDu; // klatki animacji obok siebie w atlasie
    vec4 w = modelMatrix * vec4(position, 1.0);
    vPozW = w.xyz;
    vNorW = normalize(mat3(modelMatrix) * normal);
    vec4 mvPosition = viewMatrix * w;
    gl_Position = projectionMatrix * mvPosition;
    // część z innej pory (postać dnia w nocy i odwrotnie): wszystkie wierzchołki w jeden punkt poza obrazem
    if ((aInfo.y > 0.5 && aInfo.y < 1.5 && uNoc > 0.5) || (aInfo.y > 1.5 && uNoc < 0.5)) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    #include <fog_vertex>
  }
`;
const FRAG = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform vec3 uPapier, uTusz, uKreska, uSwiatlo;
  uniform vec3 uAkcent0, uAkcent1, uAkcent2;
  uniform vec3 uPrzod0, uPrzod1, uPrzod2;
  uniform float uKolorNoc, uJasny;
  varying vec2 vUv, vLok;
  varying vec4 vKolor;
  varying float vObrys, vProj;
  varying vec3 vPozW, vNorW;
  #include <common>
  #include <fog_pars_fragment>
  float wHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  void main() {
    vec4 t = texture2D(uAtlas, vUv);
    // pochodne przed rozgałęzieniami
    vec2 fw = fwidth(vLok);
    float px = length(fwidth(vPozW));
    vec3 n = normalize(vNorW);
    if (!gl_FrontFacing) n = -n;
    // papier z ziarnem
    vec3 c = uPapier * (0.94 + 0.12 * wHash(floor(vPozW * 180.0)));
    // kolor wypełnienia (woksele, figi, liście): w nocy przygaszony, w dzień lekko w stronę papieru
    vec3 kol = mix(vKolor.rgb * uKolorNoc + uPapier * 0.35, mix(vKolor.rgb, uPapier, 0.12), uJasny);
    c = mix(c, kol, vKolor.a);
    // cień: ściany odwrócone od światła witryny (z góry, z przodu i trochę z prawej) kreskowane po skosie
    vec3 przod = vProj < 0.5 ? uPrzod0 : (vProj < 1.5 ? uPrzod1 : uPrzod2);
    vec3 swiatlo = normalize(przod * 0.55 + vec3(0.0, 0.8, 0.0) + cross(vec3(0.0, 1.0, 0.0), przod) * 0.3);
    float cien = clamp(0.5 - 0.7 * dot(n, swiatlo), 0.0, 1.0);
    float k = abs(fract((vPozW.x - vPozW.z) * 22.0 + vPozW.y * 22.0) - 0.5) / 22.0;
    float kresk = (1.0 - smoothstep(0.004, 0.004 + px * 1.2, k)) * (1.0 - smoothstep(0.004, 0.009, px));
    c = mix(c, uTusz, kresk * smoothstep(0.35, 0.75, cien) * 0.5);
    c *= 1.0 - 0.16 * cien;
    // farby z atlasu: światło, kolor projektu, tusz (tusz na wierzchu)
    c = mix(c, uSwiatlo, t.b);
    vec3 ak = vProj < 0.5 ? uAkcent0 : (vProj < 1.5 ? uAkcent1 : uAkcent2);
    c = mix(c, ak, t.g);
    c = mix(c, uTusz, t.r);
    // obrys ściany bryły w pikselach ekranu; z daleka (ściana mniejsza niż kilka pikseli) gaśnie
    float e = 1e3;
    if (vObrys < 0.5) { vec2 d = min(vLok, 1.0 - vLok) / max(fw, vec2(1e-5)); e = min(d.x, d.y); }
    else if (vObrys < 1.5) e = (0.5 - length(vLok - 0.5)) / max(max(fw.x, fw.y), 1e-5);
    else if (vObrys > 2.5) e = min(vLok.y, 1.0 - vLok.y) / max(fw.y, 1e-5);
    float linia = 1.0 - smoothstep(0.6, 1.6, e);
    float zanik = 1.0 - smoothstep(0.07, 0.22, max(fw.x, fw.y));
    c = mix(c, uKreska, linia * zanik * 0.95);
    #ifdef SZYBA
      // szyba: prawie przezroczysta, widać odblaski (światło) i napisy (tusz, kolor projektu)
      // nocą odblaski słabsze (światło jest w sklepie, nie na ulicy), żeby nie zamglić wnętrza
      float a = 0.05 + mix(0.22, 0.55, uJasny) * t.b + 0.9 * max(t.r, t.g);
      gl_FragColor = vec4(c, a);
    #else
      gl_FragColor = vec4(c, 1.0);
    #endif
    #include <fog_fragment>
  }
`;

// Kolory w motywie (paleta z motyw.js). Noc: wnętrze witryny jak oświetlony papier (jaśniejsze od ulicy), tusz i kreski
// poniżej progu poświaty (0,85), ekrany i lampki trochę jaśniejsze, ale też pod progiem. Dzień: kartka i kredka, wnętrze
// przygaszone, a kartki i ekrany jasne.
const ODCIEN = [356, 268, 34];
const CIEPLE_WNETRZE = new THREE.Color('#f0d9b0'); // zapalone wnętrze na jasnej kartce (zmierzch, świt)
// O zmierzchu i o świcie obie wersje zmieszane (mieszajUniformy w motyw.js): uJasny płynnie (kolor w shaderze),
// a uNoc (Muu albo makak) jak po tej stronie progu papieru, na której jest pora.
function ustawUniformy(u, p, noc) {
  u.uNoc.value = noc ? 1 : 0;
  u.uJasny.value = noc ? 0 : 1;
  if (noc) {
    // nocą sklep świeci: ciepłe wnętrze jaśniejsze od ciemnej ulicy, ale poniżej progu poświaty (bez białych plam)
    u.uPapier.value.setRGB(0.115, 0.1, 0.115);
    u.uTusz.value.copy(p.kreska).multiplyScalar(0.55);
    u.uKreska.value.copy(p.kreska).multiplyScalar(0.62);
    u.uSwiatlo.value.setRGB(0.74, 0.68, 0.6);
    u.uKolorNoc.value = 0.55;
    ODCIEN.forEach((h, i) => u['uAkcent' + i].value.setHSL(h / 360, 0.7, 0.55, THREE.SRGBColorSpace).multiplyScalar(0.85));
  } else {
    // wnętrze za szybą ciemniejsze od ulicy (jak sklep w dzień), żeby kartki i ekrany (światło) odcinały się z daleka;
    // o zmierzchu i o świcie (p.swiatla, motyw.js) sklep już świeci: wnętrze ciepłe i jaśniejsze, pod progiem poświaty
    u.uPapier.value.copy(p.papier).multiplyScalar(0.72);
    if (p.swiatla > 0) u.uPapier.value.lerp(CIEPLE_WNETRZE, 0.6 * p.swiatla);
    u.uTusz.value.copy(p.kreska).multiplyScalar(0.62);
    u.uKreska.value.copy(p.kreska);
    // kartki i ekrany jasne; gdy o zmierzchu i o świcie działa już poświata (p.swiatla), tuż pod jej progiem 0,85
    u.uSwiatlo.value.set(p.swiatla > 0 ? '#eeebe2' : '#f6f4ec');
    u.uKolorNoc.value = 1;
    ODCIEN.forEach((h, i) => u['uAkcent' + i].value.setHSL(h / 360, 0.72, 0.47, THREE.SRGBColorSpace));
  }
}

// ---------------------------------------------------------------------------------------------------------------
// NEON MUU: rurki liter M, U, U w płaszczyźnie napisu DROKMO, z tymi samymi materiałami co napis (kolor projektu,
// migotanie, kredka w dzień), nocą zamiast napisu DROKMO i podpisu „& MUU”.
class Lamana3 extends THREE.Curve {
  constructor(pkt) {
    super();
    this.pkt = pkt;
    this.dl = [0];
    for (let i = 1; i < pkt.length; i++) this.dl.push(this.dl[i - 1] + pkt[i].distanceTo(pkt[i - 1]));
  }
  getPoint(t, cel = new THREE.Vector3()) {
    const s = t * this.dl[this.dl.length - 1];
    let i = 1;
    while (i < this.dl.length - 1 && this.dl[i] < s) i++;
    const f = (s - this.dl[i - 1]) / (this.dl[i] - this.dl[i - 1] || 1);
    return cel.copy(this.pkt[i - 1]).lerp(this.pkt[i], f);
  }
}
function literyMuu({ x0, y0, wys, szer, odstep, z, r }) {
  const geos = [];
  const linie = [];
  // M: cztery kreski; U: dwa słupki i łuk (zaokrąglone narożniki jak wygięta rurka)
  linie.push([[0, 0], [0, 1], [0.5, 0.42], [1, 1], [1, 0]]);
  const u = [[0, 1], [0, 0.4]];
  for (let i = 1; i < 12; i++) { const a = Math.PI + (i / 12) * Math.PI; u.push([0.5 + 0.5 * Math.cos(a), 0.4 + 0.42 * Math.sin(a)]); }
  u.push([1, 0.4], [1, 1]);
  linie.push(u, u);
  linie.forEach((l, i) => {
    const pkt = l.map(([x, y]) => new THREE.Vector3(x0 + i * (szer + odstep) + x * szer, y0 + y * wys, z));
    geos.push(new THREE.TubeGeometry(new Lamana3(pkt), 90, r, 8, false));
  });
  const g = mergeGeos(geos);
  for (const x of geos) x.dispose();
  return g;
}
// scalenie geometrii rurek (bez dodatków three: same pozycje, normalne, uv i indeksy)
function mergeGeos(lista) {
  const atr = ['position', 'normal', 'uv'];
  const out = new THREE.BufferGeometry();
  const idx = [];
  let baza = 0;
  const dane = { position: [], normal: [], uv: [] };
  for (const g of lista) {
    const gi = g.index ? g.toNonIndexed() : g;
    for (const a of atr) dane[a].push(...gi.attributes[a].array);
    for (let i = 0; i < gi.attributes.position.count; i++) idx.push(baza + i);
    baza += gi.attributes.position.count;
  }
  out.setAttribute('position', new THREE.Float32BufferAttribute(dane.position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(dane.normal, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(dane.uv, 2));
  out.setIndex(idx);
  return out;
}
function neonMuu(scena) {
  const s = scena.getObjectByName('szyld-drokmo');
  if (!s) return null;
  const napis = s.children.find((c) => c.isMesh && /napis/.test(c.name) && !/_drugie/.test(c.name));
  if (!napis) return null;
  const drugie = s.children.find((c) => c.isMesh && c.name === napis.name + '_drugie');
  // pudło napisu DROKMO w układzie szyldu: litery MUU stoją w tej samej płaszczyźnie, przed tablicą szyldu
  napis.updateMatrix();
  napis.geometry.computeBoundingBox();
  const b = napis.geometry.boundingBox.clone().applyMatrix4(napis.matrix);
  const r = 0.034;
  // napis DROKMO ma 0,5 m wysokości; MUU wyższe (bez podpisu pod spodem), wyśrodkowane w ramie szyldu
  const wys = 0.84, szer = 0.62, odstep = 0.26;
  const calosc = 3 * szer + 2 * odstep;
  const geo = literyMuu({ x0: (b.min.x + b.max.x) / 2 - calosc / 2, y0: -wys / 2, wys, szer, odstep, z: b.max.z - r - 0.004, r });
  const muu = [];
  for (const [wzor, nazwa] of [[napis, 'drokmo_muu'], [drugie, 'drokmo_muu_drugie']]) {
    if (!wzor) continue;
    const m = new THREE.Mesh(geo, wzor.material); // ten sam materiał: kolor, migotanie i podświetlenie jak napis
    m.name = nazwa;
    // drugie pociągnięcie przesunięte względem napisu tak samo jak drugie pociągnięcie DROKMO
    if (wzor !== napis) m.position.copy(wzor.position).sub(napis.position);
    s.add(m);
    muu.push(m);
  }
  const dzienne = s.children.filter((c) => c.isMesh && (c === napis || c === drugie || /podpis/.test(c.name)));
  return { muu, dzienne };
}

// ---------------------------------------------------------------------------------------------------------------
/**
 * Buduje trzy witryny pod neonami projektów i neon MUU. Wołane raz, po szkicu (main.js).
 * maleTekstury: telefon (atlas w połowie rozdzielczości). Zwraca obiekt dla testów i konsoli (window.__makieta.witryny).
 */
export function zbudujWitryny(scena, { maleTekstury = false } = {}) {
  const atlas = narysujAtlas(maleTekstury ? 0.5 : 1);
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uAtlas: { value: null }, uNoc: { value: 1 }, uJasny: { value: 0 }, uCzas: { value: 0 }, uKlatkaDu: { value: 0 },
      uPapier: { value: new THREE.Color() }, uTusz: { value: new THREE.Color() }, uKreska: { value: new THREE.Color() }, uSwiatlo: { value: new THREE.Color() },
      uAkcent0: { value: new THREE.Color() }, uAkcent1: { value: new THREE.Color() }, uAkcent2: { value: new THREE.Color() }, uKolorNoc: { value: 1 },
      uPrzod0: { value: new THREE.Vector3() }, uPrzod1: { value: new THREE.Vector3() }, uPrzod2: { value: new THREE.Vector3() },
    },
  ]);
  uniforms.uAtlas.value = atlas;
  const ek = KAFLE.get('ekran-petla');
  uniforms.uKlatkaDu.value = (ek.w / 8) / ATLAS_W;
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, fog: true, side: THREE.DoubleSide });
  const matSzyby = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, fog: true, transparent: true, depthWrite: false, defines: { SZYBA: 1 }, side: THREE.DoubleSide });

  const bryly = new Budowa();
  const szklo = new Budowa();
  const lista = [];
  const wzory = { fabryka: witrynaFabryka, redact: witrynaRedact, drokmo: witrynaDrokmo };
  for (const m of MIEJSCA) {
    const n = new THREE.Vector3(m.normalna[0], 0, m.normalna[1]);
    uniforms['uPrzod' + NR[m.projekt]].value.copy(n);
    const prawo = new THREE.Vector3(0, 1, 0).cross(n);
    const baza = new THREE.Matrix4().makeBasis(prawo, new THREE.Vector3(0, 1, 0), n).setPosition(m.srodek[0], PODLOGA, m.srodek[1]);
    const opcje = { proj: NR[m.projekt], pora: ZAWSZE };
    bryly.w(baza, opcje, () => {
      rama(bryly, m.szer, m.glab, m.projekt);
      wzory[m.projekt](bryly, m.szer, m.glab);
    });
    szklo.w(baza, opcje, () => {
      szyby(szklo, m.szer);
      napisSzyby(szklo, m.szer, m.projekt);
    });
    const pudlo = new THREE.Box3(
      new THREE.Vector3(-m.szer / 2, 0, -m.glab).applyMatrix4(baza),
      new THREE.Vector3(m.szer / 2, PAS_GORA, 0).applyMatrix4(baza),
    );
    const naprawde = new THREE.Box3().setFromPoints([pudlo.min, pudlo.max]);
    lista.push({
      projekt: m.projekt, pudlo: naprawde, normalna: n, szerokosc: m.szer,
      srodekSzyby: new THREE.Vector3(0, (BLAT + SZYBA_GORA) / 2, 0.01).applyMatrix4(baza),
      rogiSzyby: [[-1, BLAT], [1, BLAT], [1, SZYBA_GORA], [-1, SZYBA_GORA]].map(([s, y]) => new THREE.Vector3((s * m.szer) / 2, y, 0.01).applyMatrix4(baza)),
    });
  }
  const grupa = new THREE.Group();
  grupa.name = 'witryny';
  const siatka = new THREE.Mesh(bryly.geometria(), mat);
  siatka.name = 'witryny-bryly';
  const szyba = new THREE.Mesh(szklo.geometria(), matSzyby);
  szyba.name = 'witryny-szyby';
  szyba.renderOrder = 2;
  for (const o of [siatka, szyba]) {
    o.raycast = () => {}; // ozdoba: kliknięcia i zasłanianie neonów jej nie widzą
    o.userData.bezOdbicia = true;
  }
  // animacja małego ekranu AKITARA: czas tylko w uniformie, bez zmian w pętli klatki. Przy prefers-reduced-motion
  // (sprawdzane w każdej klatce: przełączenie w trakcie też działa) i ?ruch=0 ekran stoi na pierwszej klatce (#51).
  const spokojnie = matchMedia('(prefers-reduced-motion: reduce)');
  const zamrozone = new URLSearchParams(location.search).get('ruch') === '0';
  siatka.onBeforeRender = () => { uniforms.uCzas.value = spokojnie.matches || zamrozone ? 0 : performance.now() / 1000; };
  grupa.add(siatka, szyba);
  scena.add(grupa);

  const muu = neonMuu(scena);
  const ustawMotyw = (p) => {
    const noc = mieszajUniformy(uniforms, ustawUniformy, p, ['uNoc']);
    if (muu) {
      for (const m of muu.muu) m.visible = noc;
      for (const m of muu.dzienne) m.visible = !noc;
    }
  };
  ustawMotyw(paleta());
  naZmiane(ustawMotyw);

  return {
    grupa,
    lista,
    atlas,
    // postać, którą shader pokazuje teraz: ta z nazwanych części, która ma geometrię w bieżącej porze
    postac: () => ['muu', 'makak'].filter((c) => {
      const u = bryly.uzyte['czesc:' + c] || [0, 0, 0];
      return u[ZAWSZE] + u[uniforms.uNoc.value > 0.5 ? NOC : DZIEN] > 0;
    }).join(','),
    // co naprawdę jest w geometrii (kafle atlasu i nazwane części, wierzchołki w porze [zawsze, dzień, noc]);
    // test sprawdza tu każdy easter egg ze zgłoszenia
    uzyte: bryly.uzyte,
    neonMuu: !!muu,
  };
}
