// Adaptacyjna jakość: makieta ma być płynna także na słabym sprzęcie (zintegrowana grafika w starym laptopie,
// starszy telefon), a na mocnym wyglądać dokładnie jak dotąd.
// Po zniknięciu ekranu ładowania strona mierzy czas klatki (średnia z okien ok. 1 s). Gdy klatka jest za długa
// w kilku oknach z rzędu (z wysokiej jakości: ponad PROG_Z_WYSOKIEJ_MS, czyli poniżej ok. 30 klatek na sekundę;
// dalej: ponad CEL_MS, poniżej 40), schodzi o jeden stopień i mierzy dalej, aż będzie płynnie albo skończą się
// stopnie. Na mocnym sprzęcie klatki są krótkie, więc zostaje stopień 0, czyli wygląd jak dotąd.
// Kolejność obniżania (od najtańszej dla oka): rozdzielczość do 1x na Retinie, mniejszy budżet pikseli i poświata
// liczona w połowie rozdzielczości, jeszcze mniej pikseli, na końcu bez poświaty.
// Gdy obniżenie nie skraca klatki (ekran ogranicza tempo, np. tryb oszczędzania baterii w telefonie: 30 klatek),
// wraca do jakości sprzed tych kroków i przestaje dopasowywać, bo gorszy obraz nic by nie dał.
// ?jakosc=wysoka albo ?jakosc=niska (najniższy stopień, „najnizsza”) w adresie wymusza stopień (do testów i porównań),
// bez dopasowania. Dopasowanie nie wraca w górę: chwilowo zajęty sprzęt zostaje niżej do przeładowania strony.

// Stopnie: maxPr i minPr ograniczają pixelRatio, budzet to liczba pikseli na klatkę (jak dotąd w main.js: 2,4 mln),
// poswiata: 1 pełna, 0.5 liczona w połowie rozdzielczości (trochę szersza i miększa), 0 wyłączona.
export const STOPNIE = [
  { nazwa: 'wysoka', maxPr: 1.5, minPr: 1, budzet: 2.4e6, poswiata: 1 },
  { nazwa: 'retina-1x', maxPr: 1, minPr: 1, budzet: 2.4e6, poswiata: 1 },
  { nazwa: 'srednia', maxPr: 1, minPr: 0.75, budzet: 1.0e6, poswiata: 0.5 },
  { nazwa: 'niska', maxPr: 0.75, minPr: 0.5, budzet: 0.6e6, poswiata: 0.5 },
  { nazwa: 'najnizsza', maxPr: 0.6, minPr: 0.5, budzet: 0.35e6, poswiata: 0 },
];
const CEL_MS = 25; // średnia klatka powyżej tego: za wolno (mocny sprzęt ma ok. 16,7 ms, słaby 50 do 100 ms)
// Komputer opuszcza wysoką jakość dopiero przy wyraźnym szarpaniu: M1 (MacBook) w tej scenie ma czasem 25 do 30 ms
// przez kilka sekund i ma zostać ostry jak dotąd; słaby laptop ma 50 ms i więcej, więc i tak schodzi od razu.
// Telefon (ekran dotykowy) schodzi już przy CEL_MS: na małym ekranie krok z 1,5x do 1x prawie nie widać, a słabszy
// telefon ma zwykle 30 do 40 ms. Ekran ograniczony do 30 Hz (oszczędzanie baterii) i tak wraca na wysoką,
// bo obniżanie nie skraca klatki (niżej).
const PROG_Z_WYSOKIEJ_MS = 34;
const OKNO_MS = 1000; // jedno okno pomiaru: co najmniej tyle czasu i 10 klatek
// Po ekranie ładowania i po wczytaniu otoczenia klatki bywają długie przez samo wczytywanie (przesyłanie tekstur,
// kompilacja shaderów, otoczenie pojawia się 0,9 s i na końcu przejścia znowu kompiluje materiały): tego nie liczymy.
const ROZGRZEWKA_MS = 1000;
const ROZGRZEWKA_PO_WCZYTANIU_MS = 2500;
const LIMIT_MS = 90000; // po tym czasie dopasowanie kończy się tak czy inaczej

export class Jakosc {
  /**
   * renderer, composer, bloom: z main.js; rozmiar: funkcja main.js, która ustawia rozdzielczość
   * (woła pixelRatio() i poRozmiarze() z tej klasy).
   */
  constructor({ renderer, composer, bloom, rozmiar }) {
    Object.assign(this, { renderer, composer, bloom, rozmiar });
    const wybor = new URLSearchParams(location.search).get('jakosc');
    this.tryb = wybor === 'wysoka' || wybor === 'niska' ? 'forced' : 'auto'; // napisy dla konsoli po angielsku, jak strona
    this.stopien = wybor === 'niska' ? STOPNIE.length - 1 : 0;
    this.zakonczone = this.tryb === 'forced';
    this.powod = this.tryb === 'forced' ? 'forced in URL' : null;
    this.historia = [];
    this.wszystkoWczytane = false;
    this.okno = [];
    this.wolneOkna = 0;
    this.dobreOkna = 0;
    this.bezPoprawy = 0;
    this.pominKlatek = 0;
    this.rozgrzewkaDo = 0;
    this.przedKrokami = null; // stopień sprzed kroków, które nie skróciły klatki
    // Poświata wyłączona przez jakość nie może wrócić, gdy ktoś inny (np. zmiana motywu) ustawi bloom.enabled = true:
    // pole enabled pamięta życzenie reszty strony, a jakość dokłada swoje „nie”.
    this.chcePoswiaty = bloom.enabled;
    Object.defineProperty(bloom, 'enabled', {
      get: () => this.chcePoswiaty && STOPNIE[this.stopien].poswiata > 0,
      set: (v) => { this.chcePoswiaty = v; },
      configurable: true,
    });
    this.progZWysokiej = matchMedia('(pointer: coarse)').matches ? CEL_MS : PROG_Z_WYSOKIEJ_MS;
    // Karta w tle: klatki stoją. Czas w ukryciu nie liczy się do limitu, a po powrocie jest nowa rozgrzewka
    // (otoczenie doczytane w tle kompiluje shadery dopiero na pierwszych widocznych klatkach).
    // Strona otwarta od razu w karcie w tle (cmd+klik) startuje ukryta, bez zdarzenia „hidden”.
    this.wTle = document.hidden;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.wTle = true;
      this.#nowyPomiar();
    });
    // Zmiana rozmiaru okna albo obrót telefonu: nowe bufory, pomiar od nowa (inny rozmiar to inny koszt klatki).
    window.addEventListener('resize', () => {
      this.#nowyPomiar();
      this.pominKlatek = 2;
      this.poKroku = undefined;
    });
  }

  /** pixelRatio dla okna w × h na bieżącym stopniu (stopień 0: jak dotąd, Retina do 1,5x, budżet ok. 2,4 mln pikseli). */
  pixelRatio(w, h, stopien = this.stopien) {
    const s = STOPNIE[stopien];
    return Math.max(s.minPr, Math.min(window.devicePixelRatio, s.maxPr, Math.sqrt(s.budzet / (w * h))));
  }

  /** Po composer.setSize(): poświata w połowie rozdzielczości na niższych stopniach. */
  poRozmiarze(w, h, pr) {
    if (STOPNIE[this.stopien].poswiata === 0.5) this.bloom.setSize(Math.round((w * pr) / 2), Math.round((h * pr) / 2));
  }

  /** Pierwsza klatka narysowana i ekran ładowania znika: od teraz mierzymy. */
  start(teraz = performance.now()) {
    this.t0 = teraz;
    this.#nowyPomiar();
  }

  /** Druga fala modeli (otoczenie) wczytana: po rozgrzewce dopasowanie może się zakończyć. */
  wczytane(teraz = performance.now()) {
    this.wszystkoWczytane = true;
    this.rozgrzewkaDo = teraz + ROZGRZEWKA_PO_WCZYTANIU_MS;
    this.dobreOkna = this.wolneOkna = 0; // okna sprzed wczytania oceniane łagodniej: liczymy od nowa
    this.#nowyPomiar();
  }

  /** Wołane raz na klatkę z pętli main.js. */
  klatka(teraz) {
    if (this.zakonczone || this.t0 === undefined) return;
    if (this.wTle && !document.hidden) {
      this.wTle = false;
      this.t0 += teraz - (this.ostatnia ?? this.t0); // czas w tle nie liczy się do limitu
      this.rozgrzewkaDo = teraz + (this.wszystkoWczytane ? ROZGRZEWKA_PO_WCZYTANIU_MS : ROZGRZEWKA_MS);
      this.poprzednia = undefined;
    }
    this.ostatnia = teraz;
    if (teraz - this.t0 > LIMIT_MS) return this.#koniec('time limit');
    const dt = this.poprzednia === undefined ? null : teraz - this.poprzednia;
    this.poprzednia = teraz;
    if (dt === null || teraz - this.t0 < ROZGRZEWKA_MS || teraz < this.rozgrzewkaDo || this.pominKlatek-- > 0) return;
    this.okno.push(dt);
    const suma = this.okno.reduce((a, b) => a + b, 0);
    // bardzo wolny sprzęt: wystarczą 3 klatki, jeśli trwały razem 2,5 s
    if (!((suma >= OKNO_MS && this.okno.length >= 10) || (suma >= 2500 && this.okno.length >= 3))) return;
    // Średnia, nie mediana: przy bardzo słabej grafice przeglądarka potrafi dać serię szybkich klatek i potem długie
    // zatrzymanie, a liczy się, ile klatek naprawdę widać. Przy wielu klatkach (płynny sprzęt) bez najdłuższych 10%,
    // żeby pojedyncze szarpnięcia (kompilacja shadera, inny program na chwilę zajmuje kartę) nie obniżały jakości.
    const t = [...this.okno].sort((a, b) => a - b);
    const zostaw = this.okno.length >= 20 ? t.slice(0, Math.ceil(t.length * 0.9)) : t;
    const klatka = +(zostaw.reduce((a, b) => a + b, 0) / zostaw.length).toFixed(1);
    this.okno = [];
    this.historia.push({ t: Math.round(teraz - this.t0), klatka, stopien: this.stopien });
    this.#ocen(klatka);
  }

  #ocen(klatka) {
    // poprzedni krok w dół nie skrócił klatki o co najmniej 10%: ekran albo procesor ogranicza tempo, nie grafika
    if (this.poKroku !== undefined) {
      if (klatka > this.poKroku * 0.9) {
        if (this.bezPoprawy++ === 0) this.przedKrokami = this.historia.at(-2)?.stopien ?? 0;
        if (this.bezPoprawy >= 2) {
          this.#ustaw(this.przedKrokami);
          return this.#koniec('lowering did not help');
        }
      } else this.bezPoprawy = 0;
      this.poKroku = undefined;
    }
    // Dopóki otoczenie się wczytuje, schodzimy tylko przy bardzo długich klatkach (słaby sprzęt widać od razu),
    // bo na mocnym samo wczytywanie potrafi na kilka sekund wydłużyć klatkę.
    const prog = this.stopien === 0 ? this.progZWysokiej : CEL_MS;
    if (klatka <= (this.wszystkoWczytane ? prog : 2 * prog)) {
      this.wolneOkna = 0;
      this.dobreOkna = (this.dobreOkna || 0) + 1;
      // płynnie przez 3 okna z rzędu, gdy wszystko już wczytane: koniec dopasowania
      if (this.wszystkoWczytane && this.dobreOkna >= 3) this.#koniec('smooth');
      return;
    }
    this.dobreOkna = 0;
    // dwa wolne okna z rzędu (jedno bywa wolne przez samo wczytywanie: otoczenie, tekstury); z wysokiej jakości trzy,
    // bo to najbardziej widoczny krok, a mocny sprzęt zajęty na chwilę czymś innym też potrafi dać dwa gorsze okna
    if (++this.wolneOkna < (this.stopien === 0 ? 3 : 2)) return;
    this.wolneOkna = 0;
    const nastepny = this.#nastepnyStopien();
    if (nastepny === null) {
      if (this.wszystkoWczytane) this.#koniec('lowest level');
      return;
    }
    this.poKroku = klatka;
    this.#ustaw(nastepny);
  }

  // następny stopień, który coś zmienia przy tym oknie (na ekranie 1x stopień „retina-1x” nic nie daje,
  // a przy wyłączonej poświacie, w dzień z neonami jak kredka, krok zmieniający tylko poświatę też nic nie daje)
  #nastepnyStopien() {
    const w = window.innerWidth, h = window.innerHeight;
    const poswiata = (n) => (this.chcePoswiaty ? STOPNIE[n].poswiata : 0);
    const prTeraz = this.pixelRatio(w, h);
    for (let n = this.stopien + 1; n < STOPNIE.length; n++) {
      if (Math.abs(this.pixelRatio(w, h, n) - prTeraz) > 0.01 || poswiata(n) !== poswiata(this.stopien)) return n;
    }
    return null;
  }

  #ustaw(stopien) {
    if (stopien === this.stopien) return;
    this.stopien = stopien;
    this.rozmiar();
    this.#nowyPomiar();
    this.pominKlatek = 2; // pierwsze klatki po zmianie rozmiaru buforów bywają dłuższe
  }

  #nowyPomiar() {
    this.okno = [];
    this.poprzednia = undefined;
  }

  #koniec(powod) {
    this.zakonczone = true;
    this.powod = powod;
  }

  /** Stan do testów i do konsoli (window.__makieta.jakosc.stan()). */
  stan() {
    const s = STOPNIE[this.stopien];
    return {
      tryb: this.tryb,
      stopien: this.stopien,
      stopni: STOPNIE.length,
      nazwa: s.nazwa,
      pixelRatio: this.renderer.getPixelRatio(),
      poswiata: s.poswiata,
      zakonczone: this.zakonczone,
      powod: this.powod,
      historia: this.historia,
    };
  }
}
