// Kamera stoi na środku skrzyżowania: tylko obrót (360°), patrzenie w górę/dół w granicach i zoom (kąt widzenia).
// Bez chodzenia. Podjazd do neonu i powrót to płynne przejścia (własny prosty tween, bez bibliotek).
import * as THREE from 'three';

const LIMIT_POCHYLENIA = [-0.42, 1.05]; // rad: w dół / w górę
const LIMIT_FOV = [26, 72]; // górna granica rośnie na wąskim ekranie (ustawStart)
const BEZ_RUCHU = matchMedia('(prefers-reduced-motion: reduce)');

// Kadr na kilka punktów naraz (neon i witryna pod nim): z miejsca `pozycja` szuka obrotu i pochylenia, przy których
// wszystkie punkty mieszczą się w wolnej części ekranu przy najwęższym kącie widzenia (największe przybliżenie).
// okno: wolna część ekranu w układzie od -1 do 1 (x0 lewo, x1 prawo, y0 dół, y1 góra), np. bez panelu opisu.
// Zwraca { yaw, pitch, fov } (fov pionowy w stopniach) albo null, gdy się nie da (punkt za kamerą, okno puste).
export function dopasujKadr(pozycja, punkty, aspekt, okno) {
  const d = punkty.map((p) => [p.x - pozycja.x, p.y - pozycja.y, p.z - pozycja.z]);
  // najmniejszy tangens połowy pionowego kąta widzenia, przy którym punkty mieszczą się w oknie (Infinity: nie da się)
  const tangens = (yaw, pitch) => {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    let lo = 0, hi = Infinity;
    // punkt na ekranie: ndc = tx / (aspekt * t) i ty / t; warunek a <= ndc <= b daje przedział dla t
    const ogranicz = (tk, a, b) => {
      if (tk > 0) {
        if (b <= 0) return false;
        lo = Math.max(lo, tk / b);
        if (a > 0) hi = Math.min(hi, tk / a);
      } else if (tk < 0) {
        if (a >= 0) return false;
        lo = Math.max(lo, tk / a);
        if (b < 0) hi = Math.min(hi, tk / b);
      } else if (a > 0 || b < 0) return false;
      return true;
    };
    for (const [x, y, z] of d) {
      const x1 = x * cy - z * sy;
      const z1 = x * sy + z * cy;
      const y2 = y * cp + z1 * sp;
      const glebia = y * sp - z1 * cp; // odległość przed kamerą (kamera patrzy w -z)
      if (glebia < 0.1) return Infinity;
      if (!ogranicz(x1 / glebia / aspekt, okno.x0, okno.x1) || !ogranicz(y2 / glebia, okno.y0, okno.y1)) return Infinity;
    }
    return lo <= hi ? lo : Infinity;
  };
  // start: kierunek na środek punktów; potem siatka coraz drobniejsza wokół najlepszego
  const s = d.reduce((a, [x, y, z]) => [a[0] + x, a[1] + y, a[2] + z], [0, 0, 0]);
  let najlepszy = { yaw: Math.atan2(-s[0], -s[2]), pitch: Math.atan2(s[1], Math.hypot(s[0], s[2])), t: Infinity };
  najlepszy.t = tangens(najlepszy.yaw, najlepszy.pitch);
  for (const [zasieg, krok] of [[0.8, 0.04], [0.05, 0.005], [0.006, 0.0005]]) {
    const { yaw: y0, pitch: p0 } = najlepszy;
    for (let dy = -zasieg; dy <= zasieg + 1e-9; dy += krok) {
      for (let dp = -zasieg; dp <= zasieg + 1e-9; dp += krok) {
        const t = tangens(y0 + dy, p0 + dp);
        if (t < najlepszy.t) najlepszy = { yaw: y0 + dy, pitch: p0 + dp, t };
      }
    }
  }
  if (!Number.isFinite(najlepszy.t)) return null;
  return { yaw: najlepszy.yaw, pitch: najlepszy.pitch, fov: THREE.MathUtils.radToDeg(2 * Math.atan(najlepszy.t)) };
}

export class KameraNaRogu {
  static dopasujKadr = dopasujKadr; // dla main.js bez nowego importu

  constructor(kamera, element, pozycja, { yaw = 0, pitch = 0.12, fov = 62 } = {}) {
    this.kamera = kamera;
    this.el = element;
    this.dom = { pozycja: pozycja.clone(), yaw, pitch, fov };
    this.cel = { yaw, pitch, fov };
    this.stan = { pozycja: pozycja.clone(), yaw, pitch, fov };
    this.zablokowana = false;
    this.ruszona = false; // czy ktoś już obracał albo przybliżał (wtedy zmiana rozmiaru okna nie rusza kadru)
    this.limitFov = [...LIMIT_FOV];
    this.przejscie = null;
    this.wskazniki = new Map();
    this.poKliknieciu = () => {};
    this.poRuchu = () => {};
    this.#podepnij();
    this.#zastosuj();
  }

  #podepnij() {
    const el = this.el;
    let start = null;
    let odlegloscSzczypania = 0;
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      this.wskazniki.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.wskazniki.size === 1) start = { x: e.clientX, y: e.clientY, t: performance.now(), ruch: 0, dotyk: e.pointerType !== 'mouse' };
      else if (start) start.ruch = Infinity; // drugi palec: szczypanie, nigdy stuknięcie (nawet bez ruchu)
      if (this.wskazniki.size === 2) odlegloscSzczypania = this.#rozstaw();
      el.classList.add('ciagniecie');
    });
    el.addEventListener('pointermove', (e) => {
      const p = this.wskazniki.get(e.pointerId);
      if (!p) {
        this.poRuchu(e);
        return;
      }
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      // ruch liczony jako największe oddalenie od miejsca dotknięcia, nie suma drgań: palec przy stuknięciu
      // drży o kilka pikseli w każdą stronę i suma szybko przekraczała próg (iPhone: stuknięcie w neon nie działało)
      if (start && this.wskazniki.size === 1) start.ruch = Math.max(start.ruch, Math.hypot(e.clientX - start.x, e.clientY - start.y));
      else if (start) start.ruch = Infinity; // dwa palce: szczypanie, nie stuknięcie
      if (this.zablokowana) return;
      if (this.wskazniki.size === 2 || start?.ruch > 6) this.ruszona = true; // drgnięcie przy stuknięciu w neon to nie ruch
      if (this.wskazniki.size === 2) {
        const r = this.#rozstaw();
        if (odlegloscSzczypania > 0) this.#zoom(odlegloscSzczypania / r);
        odlegloscSzczypania = r;
        return;
      }
      const czulosc = (0.0042 * this.cel.fov) / 60;
      this.cel.yaw += dx * czulosc;
      this.cel.pitch = THREE.MathUtils.clamp(this.cel.pitch + dy * czulosc, ...LIMIT_POCHYLENIA);
    });
    const koniec = (e) => {
      this.wskazniki.delete(e.pointerId);
      if (this.wskazniki.size < 2) odlegloscSzczypania = 0;
      if (this.wskazniki.size === 0) el.classList.remove('ciagniecie');
      // stuknięcie: mysz do 8 px i 500 ms, palec do 14 px i 700 ms
      const [maxRuch, maxCzas] = start?.dotyk ? [14, 700] : [8, 500];
      if (start && start.ruch < maxRuch && performance.now() - start.t < maxCzas && e.type === 'pointerup') this.poKliknieciu(e);
      start = null;
    };
    el.addEventListener('pointerup', koniec);
    el.addEventListener('pointercancel', koniec);
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (this.zablokowana) return;
        this.ruszona = true;
        this.#zoom(Math.exp(e.deltaY * 0.0012));
      },
      { passive: false }
    );
    // klawiatura: strzałki obracają, +/- zoom
    window.addEventListener('keydown', (e) => {
      if (this.zablokowana) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-'].includes(e.key)) this.ruszona = true;
      const k = 0.12;
      if (e.key === 'ArrowLeft') this.cel.yaw += k;
      else if (e.key === 'ArrowRight') this.cel.yaw -= k;
      else if (e.key === 'ArrowUp') this.cel.pitch = Math.min(this.cel.pitch + k, LIMIT_POCHYLENIA[1]);
      else if (e.key === 'ArrowDown') this.cel.pitch = Math.max(this.cel.pitch - k, LIMIT_POCHYLENIA[0]);
      else if (e.key === '+' || e.key === '=') this.#zoom(0.9);
      else if (e.key === '-') this.#zoom(1.1);
    });
  }

  #rozstaw() {
    const [a, b] = [...this.wskazniki.values()];
    return Math.hypot(a.x - b.x, a.y - b.y) || 1;
  }

  #zoom(mnoznik) {
    this.cel.fov = THREE.MathUtils.clamp(this.cel.fov * mnoznik, ...this.limitFov);
  }

  // Widok startowy zależny od kształtu ekranu (main.js, przy każdej zmianie rozmiaru). Dopóki nikt nie ruszał
  // kamery, kadr przeskakuje od razu do nowego startu; potem zmienia się tylko granica zoomu.
  ustawStart({ yaw, pitch, fov }) {
    this.limitFov = [LIMIT_FOV[0], Math.max(LIMIT_FOV[1], fov)];
    // po obrocie telefonu do poziomu kąt z pionu (90) nie może zostać ponad nową granicą
    this.dom.fov = Math.min(this.dom.fov, this.limitFov[1]);
    if (!this.zablokowana) this.cel.fov = Math.min(this.cel.fov, this.limitFov[1]);
    if (this.ruszona) return;
    Object.assign(this.dom, { yaw, pitch, fov }); // powrót z neonu trafi w start dla nowego kształtu ekranu
    if (this.zablokowana || this.przejscie) return;
    Object.assign(this.cel, { yaw, pitch, fov });
    Object.assign(this.stan, { yaw, pitch, fov });
    this.#zastosuj();
  }

  // Płynny przelot do pozy {pozycja, yaw, pitch, fov}. Przy prefers-reduced-motion bez przelotu: kamera staje
  // w nowym kadrze w następnej klatce (zgłoszenie #51).
  #lec(dokad, czas, gotowe) {
    if (BEZ_RUCHU.matches) czas = 1;
    const z = { pozycja: this.stan.pozycja.clone(), yaw: this.stan.yaw, pitch: this.stan.pitch, fov: this.stan.fov };
    // najkrótsza droga obrotu
    let dYaw = (dokad.yaw - z.yaw) % (Math.PI * 2);
    if (dYaw > Math.PI) dYaw -= Math.PI * 2;
    if (dYaw < -Math.PI) dYaw += Math.PI * 2;
    this.przejscie = { z, dokad: { ...dokad, yaw: z.yaw + dYaw }, uplyw: 0, ostatnio: performance.now(), czas, gotowe };
  }

  // przesuniecie: o ile (ułamek kąta widzenia) przesunąć cel w lewo (x) i w górę (y) kadru, żeby nie zasłonił go panel
  podjedzDo(punkt, normalna, odleglosc, gotowe, przesuniecie = { x: 0, y: 0 }) {
    if (this.zablokowana === false) {
      this.dom = { pozycja: this.stan.pozycja.clone(), yaw: this.cel.yaw, pitch: this.cel.pitch, fov: this.cel.fov };
    }
    this.zablokowana = true;
    const poz = punkt.clone().addScaledVector(normalna, odleglosc);
    poz.y = Math.max(1.4, poz.y - odleglosc * 0.12);
    const kier = punkt.clone().sub(poz);
    const fov = 50;
    const fovPoziomy = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * this.kamera.aspect);
    const yaw = Math.atan2(-kier.x, -kier.z) - przesuniecie.x * fovPoziomy;
    const pitch = Math.atan2(kier.y, Math.hypot(kier.x, kier.z)) - przesuniecie.y * THREE.MathUtils.degToRad(fov);
    this.#lec({ pozycja: poz, yaw, pitch, fov }, 1500, gotowe);
  }

  // Przelot do gotowego kadru { pozycja, yaw, pitch, fov } (np. z dopasujKadr: neon razem z witryną); powrót jak z podjedzDo.
  przelecDo(kadr, gotowe) {
    if (this.zablokowana === false) {
      this.dom = { pozycja: this.stan.pozycja.clone(), yaw: this.cel.yaw, pitch: this.cel.pitch, fov: this.cel.fov };
    }
    this.zablokowana = true;
    this.#lec({ pozycja: kadr.pozycja.clone(), yaw: kadr.yaw, pitch: kadr.pitch, fov: kadr.fov }, 1700, gotowe);
  }

  wroc(gotowe) {
    this.#lec({ ...this.dom }, 1300, () => {
      this.zablokowana = false;
      this.cel = { yaw: this.dom.yaw, pitch: this.dom.pitch, fov: this.dom.fov };
      gotowe && gotowe();
    });
  }

  aktualizuj() {
    if (this.przejscie) {
      const p = this.przejscie;
      const { z, dokad: d, czas, gotowe } = p;
      // czas przelotu rośnie najwyżej o 50 ms na klatkę: po długiej klatce (np. pierwsze rysowanie nowej części
      // miasta) kamera jedzie dalej płynnie, zamiast przeskoczyć prawie do celu
      const teraz = performance.now();
      p.uplyw += Math.min(teraz - p.ostatnio, 50);
      p.ostatnio = teraz;
      let t = Math.min(1, p.uplyw / czas);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; // easeInOutCubic
      this.stan.pozycja.lerpVectors(z.pozycja, d.pozycja, e);
      this.stan.yaw = z.yaw + (d.yaw - z.yaw) * e;
      this.stan.pitch = z.pitch + (d.pitch - z.pitch) * e;
      this.stan.fov = z.fov + (d.fov - z.fov) * e;
      if (t >= 1) {
        this.przejscie = null;
        this.cel = { yaw: this.stan.yaw, pitch: this.stan.pitch, fov: this.stan.fov };
        gotowe && gotowe();
      }
    } else if (!this.zablokowana) {
      // bezwładność: stan dogania cel
      const k = 0.14;
      this.stan.yaw += (this.cel.yaw - this.stan.yaw) * k;
      this.stan.pitch += (this.cel.pitch - this.stan.pitch) * k;
      this.stan.fov += (this.cel.fov - this.stan.fov) * k;
    }
    this.#zastosuj();
  }

  #zastosuj() {
    const k = this.kamera;
    k.position.copy(this.stan.pozycja);
    k.rotation.set(this.stan.pitch, this.stan.yaw, 0, 'YXZ');
    if (Math.abs(k.fov - this.stan.fov) > 1e-3) {
      k.fov = this.stan.fov;
      k.updateProjectionMatrix();
    }
  }
}
