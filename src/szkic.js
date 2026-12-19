// Makieta jako szkic (domyślny wygląd strony; ?szkic=0 wyłącza): cała scena to podkład (zagruntowane płótno) z niebieskimi liniami
// rysownika. Świecą wyłącznie neony projektów (klikalne); taksówki i przechodnie też są narysowani konturem.
// Na przyszłość zostaje wariant „niedokończonego obrazu” (CALY_SZKIC = false): środek namalowany, ku brzegom szkic.
// Jedna maska z szumu w przestrzeni świata decyduje wtedy, gdzie jest farba, a gdzie szkic.
// Kontury brył i linie perspektywy to osobne kreski (wstęgi) z tą samą maską, więc znikają pod farbą.
// Nic nie jest ponownie wypalane w Blenderze: wszystko dzieje się w shaderach w przeglądarce.
import * as THREE from 'three';
import { dodajPrzechodniow } from './przechodnie.js';
import { dodajJadacaTaksowke } from './jazda.js';
import { dopasujNeon, ustawMotywNeonu } from './neony-szkic.js';
import { paleta, dzienLinii } from './motyw.js';
import { MIEJSCA } from './witryny.js';
import { zbudujDetale, SWIATLO, SCIANY_DETALI, MapaDetali, Rozlewanie } from './detale.js';

// Decyzja właściciela (etap 4): cała scena szkicem. false = wariant mieszany, ustawiany liczbami niżej.
// Uwaga przy powrocie do false: taksówki też idą wtedy w szkic według maski (nie są już zawsze namalowane).
const CALY_SZKIC = true;
// Warstwa detali na całej makiecie (src/detale.js, Rozlewanie) budowana po pierwszej klatce kawałkami: zadania najwyżej
// tyle ms naraz, paczka kresek osobno (kilkanaście ms); między nimi przeglądarka rysuje klatki. Za ekranem ładowania
// (zgłoszenie #86) nikt klatek nie widzi: main.js ustawia wtedy detale.budzetMs większy, żeby skończyć szybciej.
const BUDZET_DETALI_MS = 6;
// ILE SZKICU w wariancie mieszanym: jedna liczba. Farba sięga ZASIEG_FARBY metrów poza rdzeń (skrzyżowanie, róg SW z szyldami,
// budynek ze świecącym balkonem); dalej zaczyna się szkic. Kiedy projekty się kończą, zwiększ zasięg:
// mniejsza liczba = więcej szkicu, 60 m to prawie cały obraz namalowany (oceniane na oko na zrzutach).
export const ZASIEG_FARBY = 5;
// Przy samej ziemi (do ok. 4 m) farba sięga dalej o STOPA_FARBY metrów: jezdnia, chodniki i parter zawsze dają
// trochę namalowanego oparcia na dole kadru, a szkic zaczyna się wyżej, jak u malarza, który zaczął od ulicy.
const STOPA_FARBY = 6;
const RDZEN = { x: [-31, 6], z: [-23.5, 18] }; // prostokąt (x, z) zawsze namalowany
let calySzkic = CALY_SZKIC; // ustawiane raz w naszkicuj()

// Kolory szkicu (papier, tusz na ścianach, kreska konturów) są w palecie motywu (motyw.js): noc albo dzień.
// Tu tylko to, co wspólne dla obu.
const KOLORY = {
  krycie: 0.95,
  grubosc: 1,
};

// Wspólny kod GLSL: szum i maska „farba / szkic”. Ta sama funkcja w ścianach, kreskach i odbiciach.
// Nazwy z przedrostkiem sz, żeby nie zderzyć się z kodem wstrzykniętym wcześniej (np. okna w miasto.js).
const GLSL_MASKA = /* glsl */ `
  uniform vec4 uRdzen;    // x0, x1, z0, z1: prostokąt zawsze namalowany
  uniform float uZasieg;  // ile metrów poza rdzeń sięga farba
  uniform float uStopa;   // o ile metrów dalej sięga farba przy samej ziemi
  float szHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float szSzum(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(szHash(i), szHash(i + vec3(1, 0, 0)), f.x), mix(szHash(i + vec3(0, 1, 0)), szHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(szHash(i + vec3(0, 0, 1)), szHash(i + vec3(1, 0, 1)), f.x), mix(szHash(i + vec3(0, 1, 1)), szHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float szFbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 2; i++) { s += a * szSzum(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
  // pole bez szumu: ujemne na farbie, dodatnie w szkicu; rośnie z odległością od rdzenia (i trochę z wysokością),
  // przy ziemi farba sięga dalej (uStopa)
  float szOdl(vec3 p) { // metry od rdzenia w poziomie (0 w środku)
    vec2 d = max(vec2(uRdzen.x - p.x, uRdzen.z - p.z), vec2(p.x - uRdzen.y, p.z - uRdzen.w));
    return length(max(d, 0.0));
  }
  float szPole(vec3 p) {
    float odl = szOdl(p);
    return 0.023 * (odl - uZasieg - uStopa * (1.0 - smoothstep(0.0, 4.0, p.y))) + 0.004 * max(p.y - 24.0, 0.0) * min(odl / 10.0, 1.0);
  }
  // 0 = farba, 1 = szkic. t: odległość od granicy (ujemna na farbie); suchy: pasmo tuż przed granicą (na farbie).
  // Pochodna liczona na początku, przed rozgałęzieniami (wewnątrz if byłaby niezdefiniowana).
  float maskaSzkicu(vec3 p, out float suchy, out float t) {
    float baza = szPole(p);
    float w = max(5.0 * fwidth(baza), 1e-4); // przejście na samym brzegu ma kilka pikseli
    suchy = 0.0;
    t = baza;
    // daleko od granicy szum niczego nie zmieni: oszczędzamy go
    // rdzeń zawsze namalowany; progi -0.21 i 0.25 to jednostki pola, nie metry
    if (baza < -0.21 || szOdl(p) <= 0.0) return 0.0;
    if (baza > 0.25) return 1.0; // szum przy tej odległości jest już przytłumiony (niżej) i nie sięga granicy
    float u = p.x + p.z; // współrzędna wzdłuż fasady (ciągła na rogu)
    float a = u * 0.8 + p.y * 0.6, b = -u * 0.6 + p.y * 0.8; // osie po skosie, wzdłuż ruchu pędzla
    // miękkie, nieregularne plamy farby (szum prawie bez rozciągania)
    float n1 = szFbm(vec3(a * 0.14, b * 0.3, 0.0));
    // głębiej w szkicu szum słabnie: plamy farby trzymają się granicy zamiast wisieć osobno na ścianach
    t = baza + 0.49 * (n1 - 0.375) * (1.0 - 0.6 * smoothstep(0.0, 0.25, baza));
    // pojedyncze pociągnięcia: wydłużone po skosie języki farby wchodzące w szkic, tylko przy granicy
    float smuga = szSzum(vec3(a * 0.2, b * 2.2, 5.0));
    t -= 0.13 * smoothstep(0.5, 0.85, smuga) * (1.0 - smoothstep(0.0, 0.16, abs(t)));
    // drobne poszarpanie brzegu (włosie pędzla), bez długich pasków
    t += 0.035 * (szSzum(vec3(a * 1.1, b * 2.0, 8.0)) - 0.5);
    // przy samym rdzeniu szum wygasa (3 m), żeby szkic nie urwał się na jego krawędzi prostą linią
    t = mix(baza, t, min(szOdl(p) / 3.0, 1.0));
    float szkic = smoothstep(-w, w, t);
    suchy = (1.0 - szkic) * clamp((t + 0.06) / 0.06, 0.0, 1.0);
    return szkic;
  }
`;

// Mgła z górną granicą (uMglaMax < 1): tło (bryły CSDI daleko za ulicami i ich kontury) zanika w głąb w kolor mgły,
// ale nie do końca, jak tło na obrazie z Berlina: blade, a dalej narysowane. Zamiast <fog_fragment> z three.js.
const GLSL_MGLA = /* glsl */ `
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, min(fogFactor, uMglaMax));
  #endif
`;
// Ile mgły najwyżej na tle: ściany brył CSDI i ich kontury. 1 = jak cała scena (tło znika), mniej = tło zostaje
// blade. Kontury mniej zamglone niż ściany: rysunek tła ma być widać, plamy brył nie.
// 0,5 (było 0,75): od #36 tło ma okna i kreskowanie, które przy 0,75 ginęły w szarości
const MGLA_TLA = 0.5;
const MGLA_KRESEK_TLA = 0.5;

// Kreskowanie cienia (zgłoszenie #66): wariant C wybrany przez właściciela (ton tuszem w plamach i kilka kresek
// akcentu, gęściej przy krawędziach ściany), na całej scenie. Dawny równy szraf zostaje tylko do porównań pod
// ?kreska=stary (jedna definicja w shaderze ścian, taka sama dla całej strony).
export const WARIANT_KRESKI = (new URLSearchParams(location.search).get('kreska') || '').toLowerCase() === 'stary' ? 'stary' : 'c';
const KRESKA_DEF = WARIANT_KRESKI === 'stary' ? '#define SZ_KRESKA_STARY\n' : '';

// Wygląd szkicu na ścianie: podkład z fakturą płótna, linie pięter, obrysy okien, trochę kreskowania.
const GLSL_SCIANA = /* glsl */ `
  uniform vec3 uPapier;
  uniform vec3 uTusz;
  uniform sampler2D uMapaDetali; // rzut z góry: gdzie fasady z warstwą detali (src/detale.js, MapaDetali)
  uniform vec4 uMapaObszar;      // x0, z0, 1/szerokość, 1/długość mapy (m)
  uniform vec3 uSwiatlo;      // kierunek do światła rysownika (strona cienia dostaje kreskowanie)
#ifdef SZ_WLASNA
  // budynki z własną siatką pięter i odcieniem tynku (bryły CSDI z rysunkiem, src/budynki.js, #65): w atrybutach
  // wierzchołków, więc każdy budynek inny w jednej siatce. vSiatka: x pierwsza linia piętra, y wysokość piętra (m);
  // vTynk mnoży papier ściany. Bez tej definicji wszystko jak dotąd (3,2 + 3,05 m).
  varying vec2 vSiatka;
  varying vec3 vTynk;
  #define SZ_P0 vSiatka.x
  #define SZ_PH vSiatka.y
#else
  #define SZ_P0 3.2
  #define SZ_PH 3.05
#endif
  float kreskaSdf(float d, float px, float w) { return 1.0 - smoothstep(w, w + px * 1.2, d); }
  // Daleko (tło): rzadkie linie pięter. Co któreś piętro, tak żeby odstęp na ekranie był co najmniej ok. 7 pikseli;
  // linie, które przy większej odległości odpadają, gasną płynnie (bez skoku na ścianie). Cienkie (ok. 1 piksel),
  // z przerwami, jak u rysownika, który tło tylko zaznacza.
  // ph, p0: wysokość piętra i pierwsza linia (budynki z własną siatką pięter i bryły tła z haszem bryły)
  float liniePieterDaleko(vec3 p, float hor, float px, float ph, float p0) {
    float poziom = log2(max(1.0, 7.0 * px / ph));
    float krok = ph * exp2(floor(poziom));
    float y = (p.y - p0) / krok;
    float id = floor(y + 0.5);
    float d = abs(y - id) * krok; // metry od najbliższej linii
    float l = 1.0 - smoothstep(0.35 * px, 1.1 * px, d);
    // linie spoza rzadszego zestawu (nieparzyste) gasną, zanim zostaną pominięte
    l *= mod(id, 2.0) < 0.5 ? 1.0 : 1.0 - fract(poziom);
    l *= step(0.4, szSzum(vec3(hor * 0.06, id * 1.7, 3.0))); // przerwy
    return 0.6 * l * (0.5 + 0.5 * szHash(vec3(id, 4.0, 2.0)));
  }
  float liniePieterDaleko(vec3 p, float hor, float px) { return liniePieterDaleko(p, hor, px, SZ_PH, SZ_P0); }
  // Kreskowanie strony cienia po skosie co 20 cm. Odstęp i szerokość kreski z fwCien (ile kresek na piksel, pochodna
  // na ekranie), nie z rozmiaru piksela w metrach: ściana widziana bardzo z ukosa (Changsha z kadru startowego) ma duży
  // piksel w metrach, a kreski są tam gęste. Gdy kreski zbliżają się do siebie na mniej niż ok. minPx pikseli, co druga
  // płynnie gaśnie (jak linie pięter w tle), więc z daleka i z ukosa zostaje równy, rzadszy szraf zamiast szarej mory.
  float kreskowanieCienia(vec3 p, float hor, float fwCien, float minPx) {
    float poz = log2(max(1.0, fwCien * minPx));
    float sk = exp2(floor(poz));
    float hc = (p.y - hor * 0.8) * 5.0 / sk;
    float fwc = fwCien / sk;
    float idc = floor(hc + 0.5);
    float pol = max(0.07, 0.55 * fwc);
    float k = (1.0 - smoothstep(pol, pol + fwc, abs(hc - idc))) * (mod(idc, 2.0) < 0.5 ? 1.0 : 1.0 - fract(poz));
    return k * (1.0 - smoothstep(4.0, 6.0, poz));
  }
#ifndef SZ_KRESKA_STARY
  // Kreskowanie cienia „jak u rysownika” (zgłoszenie #66, wariant C):
  // kreski z przerwami, różnej długości i nacisku, gęstsze przy krawędziach ściany (koniec fasady, góra, pod gzymsem
  // piętra), rzadsze na środku; z daleka zamiast kresek delikatny ton. Wszystko w przestrzeni świata, bez czasu,
  // więc wzór stoi przy obrocie kamery i zmianie pory (poziom szczegółu przechodzi płynnie, jak w kreskowanieCienia).
  // Ściany ukośne: współrzędna wzdłuż ściany to rzut na jej poziomą styczną (nie x albo z jak w hor), więc pola
  // i kąt kresek są te same na ścianie pod każdym kątem. Liczone przed rozgałęzieniem, razem z pochodnymi.
  float szHorS;
  vec2 szFwSY; // fwidth wzdłuż ściany i w pionie, liczone przed rozgałęzieniem (pochodne w if są niezdefiniowane)
  float szMapaS(vec2 xz) {
    vec2 uv = (xz - uMapaObszar.xy) * uMapaObszar.zw;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
    return step(0.5, texture2D(uMapaDetali, uv).b);
  }
  // Bliskość krawędzi (0..1): x koniec fasady (kawałek dalej wzdłuż ściany nie ma już ściany budynku), y góra fasady,
  // z spód gzymsu piętra (pod linią piętra, gdzie wystają gzymsy i balkony). Brzeg strefy poszarpany szumem.
  // Końce i góra z kanałów B i A mapy (ściany modeli z kreskowaniem, MapaDetali.dodajSciany), nie ze strefy detali:
  // ściana ciągnie się dalej niż jej detale, a koniec strefy w środku ściany dawał szew.
  // siatka: x wysokość pierwszej linii piętra, y wysokość piętra, z przesunięcie przęseł wzdłuż ściany (m); ściany
  // z detalami mają siatkę 3,2 + 3,05 m jak warstwa detali, tło własną na każdej ścianie (wygladTla).
  vec3 szBrzegi(vec3 p, vec3 n, bool mapa, vec3 siatka) {
    float lq = mod(p.y - siatka.x, siatka.y);
    float gzyms = 1.0 - smoothstep(0.15, 1.1, siatka.y - lq);
    if (!mapa) return vec3(0.0, 0.0, gzyms);
    vec2 uv = (p.xz - uMapaObszar.xy) * uMapaObszar.zw;
    // poza mapą nie ma ścian z kreskowaniem (krawędź mapy przez clamp dałaby tam fałszywy koniec fasady)
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec3(0.0, 0.0, gzyms);
    vec4 mD = texture2D(uMapaDetali, uv);
    if (mD.b < 0.5) return vec3(0.0, 0.0, gzyms);
    vec2 t2 = normalize(vec2(-n.z, n.x) + 1e-5);
    float r = 0.5 * szSzum(p * 1.3 + 4.0);
    float bok = 0.0;
    for (int i = 0; i < 3; i++) {
      float d = 1.1 + 0.75 * float(i) + r;
      bok += (1.0 - min(szMapaS(p.xz + t2 * d), szMapaS(p.xz - t2 * d))) / 3.0;
    }
    float gora = 1.0 - smoothstep(0.5, 2.6 + r, mD.a * 127.5 - p.y);
    return vec3(bok, gora, gzyms);
  }
  // Kreskowanie blokami, jak rysownik: ściana podzielona na pola (przęsło ok. 1,8 m wzdłuż ściany, przesunięte w każdym
  // piętrze, i piętro z siatki ściany). W polu jeden blok równoległych kresek wisi spod gzymsu w dół, na głębokość
  // zależną od gęstości: przy końcu fasady i pod dachem całe piętro, na środku ściany płytko albo wcale. Kąt bloku
  // trochę inny w każdym polu, kreski w bloku kończą się nierówno (różna długość), mają swój nacisk i gasną ku dołowi.
  // Rozsiane po ścianie pojedyncze kreski wyglądały jak deszcz, a równy szraf jak tapeta.
  // wsp: x gęstość bazowa, y rozrzut losowy pola, z waga końca fasady, w waga góry fasady; b: szBrzegi w tym punkcie
  // (liczone raz na piksel dla wszystkich warstw wariantu). Gęstość liczy się w punkcie piksela, nie w środku pola,
  // więc przy końcu fasady dół bloku bywa lekko pochylony albo falisty; to zamierzona nierówność, nie szum.
  // Poziom szczegółu jak w kreskowanieCienia: co druga linia gaśnie płynnie, gdy linie są bliżej niż minPx pikseli;
  // los zależy od numeru linii na najgęstszym poziomie, więc linie, które zostają, się nie zmieniają.
  float blokKresek(vec3 p, float hor, float kat0, float odstep, float minPx, float ziarno, vec4 wsp, vec3 b, vec3 siatka) {
    float pietro = floor((p.y - siatka.x) / siatka.y);
    float hp = szHash(vec3(pietro, ziarno, 3.0));
    float xq = (hor + siatka.z + 1.8 * hp) / 1.8;
    vec2 pole = vec2(floor(xq), pietro);
    float hpole = szHash(vec3(pole, ziarno + 9.0));
    float gest = clamp(wsp.x + wsp.y * hpole + wsp.z * b.x + wsp.w * b.y, 0.0, 1.0);
    float kat = kat0 + 0.3 * (szHash(vec3(pole, ziarno + 5.0)) - 0.5);
    vec2 d = vec2(cos(kat), sin(kat)), m = vec2(-d.y, d.x);
    vec2 sy = vec2(hor, p.y);
    float fw = (abs(m.x) * szFwSY.x + abs(m.y) * szFwSY.y) / odstep;
    float poz = log2(max(1.0, fw * minPx));
    float sk = exp2(floor(poz));
    float u = dot(sy, m) / (odstep * sk);
    float fwc = fw / sk;
    float idc = floor(u + 0.5);
    float hl = szHash(vec3(idc * sk, pole.x * 7.0 + pole.y, ziarno));
    // głębokość kreski spod gzymsu (m) i jej boki w polu: każda kreska trochę inna
    // (kwadrat gęstości: pola na środku ściany płytko pod gzymsem, przy krawędziach dalej całe piętro)
    float glab = siatka.y * gest * gest * (0.7 + 0.6 * hl);
    float podGzymsem = siatka.x + siatka.y * (pietro + 1.0) - 0.06 - p.y;
    float wPolu = fract(xq) * 1.8;
    // brzegi bloku miękkie na ok. 1,5 piksela (z daleka bez schodków, które chodziłyby przy obrocie)
    float mx = max(0.05, 1.5 * szFwSY.x), my = max(0.05, 1.5 * szFwSY.y);
    float boki = smoothstep(0.0, mx, wPolu - 0.25 * fract(hl * 5.3)) * smoothstep(0.0, mx, 1.8 - 0.25 * fract(hl * 9.7) - wPolu);
    float wBloku = smoothstep(0.0, my, podGzymsem) * smoothstep(0.0, max(0.2, my), glab - podGzymsem) * boki * step(0.1, fract(hl * 3.3));
    float nacisk = (0.5 + 0.5 * fract(hl * 13.1)) * (0.75 + 0.25 * gest);
    float dol = smoothstep(0.0, 0.6, glab - podGzymsem); // ku dołowi kreska słabnie i cienieje
    float pol = max(0.06, 0.5 * fwc) * (0.55 + 0.45 * nacisk) * (0.6 + 0.4 * dol);
    float k = 1.0 - smoothstep(pol, pol + fwc, abs(u - idc));
    k *= wBloku * nacisk * (0.5 + 0.5 * dol) * (mod(idc, 2.0) < 0.5 ? 1.0 : 1.0 - fract(poz));
    return k * (1.0 - smoothstep(2.5, 4.0, poz));
  }
  // Tusz cienia (0..1): kreski i ton. mapa: czy szukać końców fasady w mapie detali (tło jej nie ma),
  // siatka: piętra i przęsła ściany (patrz szBrzegi).
  // Nocą tusz jest jasny na ciemnym papierze: ton ściszony, żeby strona cienia nie wyszła jaśniejsza od strony światła
  // (jak w wygladTla: papier nocy ma jasność ok. 0,06, dnia ok. 0,5); przejście płynne, bez skoku przy zmianie pory
  float szCiszejNoca() { return 1.0 - 0.7 * (1.0 - smoothstep(0.15, 0.25, dot(uPapier, vec3(0.3333)))); }
  // Ton cienia w plamach: z bliska podkład pod kreskami (kreskiRysownika), z daleka sam, gdzie szczegóły ściany gasną
  // (wygladSzkicu, detal < 1), więc przejście jest płynne, a ściana w cieniu nie robi się z odległości papierowo jasna.
  float tonDaleko(vec3 p) { return (0.1 + 0.12 * szSzum(p * 0.3 + 11.0)) * szCiszejNoca(); }
  float kreskiRysownika(vec3 p, vec3 n, float hor, float minPx, bool mapa, vec3 siatka) {
    vec3 b = szBrzegi(p, n, mapa, siatka);
    // C: ton (laserunek tuszem w plamach, ciemniejszy pod gzymsem i przy krawędziach) i kilka kresek akcentu: krótkie
    // poziome pod gzymsami części pól, pionowe przy końcu fasady
    float k = 0.85 * blokKresek(p, hor, 0.12, 0.07, minPx, 4.0, vec4(0.15, 0.45, 0.3, 0.3), b, siatka);
    k = max(k, 0.8 * blokKresek(p, hor, 1.45, 0.1, minPx, 5.0, vec4(-0.5, 0.2, 1.3, 0.2), b, siatka));
    // ton ciemniejszy pod gzymsem i przy krawędziach
    float ton = tonDaleko(p) + (0.12 * b.z + 0.06 * max(b.x, b.y)) * szCiszejNoca();
    return max(k, ton);
  }
#endif
#if defined(SZ_TLO) || defined(SZ_WLASNA)
  // (SZ_WLASNA: ściany brył z rysunkiem poza strefą rysunku, np. wieże nad ok. 30 m, src/budynki.js, #65: ten sam język
  // co tło, z daleka czytelny, ale na siatce pięter i w tynku budynku; parter i pierwsza linia piętra z siatki)
  #ifdef SZ_WLASNA
    #define TLO_PARTER SZ_P0
    #define TLO_P0 SZ_P0
  #else
    #define TLO_PARTER 4.6
    #define TLO_P0 3.2
  #endif
  // Bryły tła (dane CSDI, zgłoszenie #36): ten sam język co fasady z warstwą detali, w uproszczeniu i tym prościej,
  // im dalej. Siatka okien (przęsło 1,9 m, piętro 3,05 m) z obrysem, część z podziałem szyby, pod częścią okien
  // klimatyzator (pudełko z kratką), na niższych piętrach pionowe szyldy (ramka i pola znaków), w parterze pas kasetonów
  // i podziały sklepów, strona cienia kreskowana jak ściany z detalem (rzadziej). Poziom szczegółu z wielkości piętra
  // i przęsła na ekranie, osobno w pionie i w poziomie (szFwTlo: metry na piksel wzdłuż ściany i w górę, liczone przed
  // rozgałęzieniem): ściana widziana z ukosa ma przęsła ściśnięte, ale piętra dalej duże. Obrysy okien od ok. 12 px
  // piętra, niżej okno jako plamka tuszu, poniżej ok. 4 px (albo gdy przęsła zlewają się) same linie pięter.
  vec2 szFwTlo;
  #ifdef SZ_BRYLY
  // bryły tła daleko (#65, etap 2): hasz bryły (x) i rzecz na dachu (y: zbiornik, nadbudówka) z atrybutu aBryla
  // (src/miasto.js), żeby siatka pięter i gęstość okien były jedne na całą bryłę, a nie osobne na każdej ścianie
  varying vec2 vBryla;
  #endif
  vec3 wygladTla(vec3 p, vec3 n, float px, float fwCien) {
    float hor = abs(n.x) > abs(n.z) ? p.z : p.x;
    float duze = szSzum(p * 0.11 + 3.0);
    vec3 papier = uPapier * (0.8 + 0.36 * duze);
  #ifdef SZ_WLASNA
    papier *= vTynk;
  #endif
  #ifdef SZ_BRYLY
    float hB = vBryla.x;
    // bryły różnią się trochę tonem papieru (stary tynk, nowszy blok), z umiarem
    papier *= 0.95 + 0.08 * fract(hB * 5.13);
    // rzecz na dachu: sam podkład ze stroną cienia (obrys to kontur), bez okien
    if (vBryla.y > 0.5) return papier * (1.0 - 0.12 * (1.0 - smoothstep(-0.3, 0.05, dot(n, uSwiatlo))));
  #endif
    if (n.y > 0.7 || n.y < -0.7) return papier; // dachy: sam podkład (obrys dachu to kontur z konturyTla)
    float pxX = max(szFwTlo.x, 1e-4), pxY = max(szFwTlo.y, 1e-4);
    // każda ściana ma własne przesunięcie przęseł i trochę inną wysokość piętra (hasz z płaszczyzny ściany: odległość
    // od początku układu wzdłuż normalnej, stała na całej ścianie): bez tego okna wszystkich brył o tym samym kierunku
    // leżały na jednej siatce świata, jak tapeta naciągnięta na kilka budynków
    vec2 nPoz = normalize(n.xz + 1e-5);
    // (fasada złożona z kilku prawie współliniowych ścian może mieć na ich styku szew: przesunięcie okien zmienia się)
    float hSciany = szHash(vec3(floor(dot(p.xz, nPoz) / 1.5), floor(nPoz * 4.0 + 0.5)));
    float idSciany = dot(floor(n * 3.0 + 0.5), vec3(1.0, 17.0, 289.0)) + floor(hSciany * 97.0);
  #ifdef SZ_BRYLY
    vec2 krok = vec2(1.9, 2.85 + 0.4 * fract(hB * 7.3)); // jedna wysokość piętra na całą bryłę
    float progOkna = 0.14 + 0.34 * step(0.6, fract(hB * 13.7)) * fract(hB * 31.1); // część brył z rzadszymi oknami
  #elif defined(SZ_WLASNA)
    vec2 krok = vec2(1.9, SZ_PH);
    float progOkna = 0.14;
  #else
    vec2 krok = vec2(1.9, 2.85 + 0.4 * fract(hSciany * 7.3));
    float progOkna = 0.14;
  #endif
    vec2 q = vec2(hor + 1.9 * hSciany, p.y - TLO_P0);
    vec2 id = floor(q / krok);
    vec2 lq = q - id * krok;
    float pietroPx = krok.y / pxY, przesloPx = krok.x / pxX;
    float lodObrys = smoothstep(8.0, 13.0, pietroPx) * smoothstep(7.0, 11.0, przesloPx);
    float lodPlama = smoothstep(2.5, 4.5, pietroPx) * smoothstep(2.5, 4.0, przesloPx);
    // kreska ok. 1 piksela jak kontury modeli obok (szerokość 2,5 cm z bliska dawała grube, zaokrąglone „ikonki” okien)
    float w = max(0.006, px * 0.15), wy = max(0.006, pxY * 0.15), wx = max(0.006, pxX * 0.15);
    float nadParterem = step(TLO_PARTER, p.y);
    float h = szHash(vec3(id, 11.0 + idSciany));
    // okno: prostokąt w przęśle; nie każde (ściana bez okna, zamurowane)
    vec2 dd = abs(lq - vec2(0.95, 1.6)) - vec2(0.55, 0.7);
    float wOknie = 1.0 - smoothstep(-0.5 * px, 0.5 * px, max(dd.x, dd.y));
    float jest = step(progOkna, h) * nadParterem;
    float okno = kreskaSdf(abs(length(max(dd, 0.0)) + min(max(dd.x, dd.y), 0.0)), px, w) * 0.6;
    okno = max(okno, kreskaSdf(abs(lq.x - 0.95), pxX, wx * 0.7) * step(0.55, h) * step(dd.y, 0.0) * 0.6); // podział szyby
    // klimatyzator: pudełko pod oknem z prawej, z kratką (pionowe kreski)
    vec2 ka = abs(lq - vec2(1.35, 0.55)) - vec2(0.33, 0.24);
    float wKlim = step(0.7, fract(h * 7.1)) * nadParterem;
    float klim = kreskaSdf(abs(length(max(ka, 0.0)) + min(max(ka.x, ka.y), 0.0)), px, w);
    klim = max(klim, kreskaSdf(abs(fract((lq.x - 1.02) / 0.22) - 0.5) * 0.22, pxX, wx * 0.6) * step(max(ka.x, ka.y), -0.06) * 0.7);
    // szyld: w części pasów po 7,6 m pionowa tablica na niższych piętrach (od 4,6 m do 9-16 m), przed oknami
    float pas = floor(hor / 7.6);
    float hs = szHash(vec3(pas, idSciany, 5.0));
    float jestSzyld = step(0.45, hs);
    float sx = (pas + 0.25 + 0.5 * fract(hs * 13.7)) * 7.6;
    float gora = 9.0 + 7.0 * fract(hs * 3.3);
    vec2 sd = abs(vec2(hor - sx, p.y - 0.5 * (TLO_PARTER + gora))) - vec2(0.65, 0.5 * (gora - TLO_PARTER));
    float wSzyldzie = jestSzyld * (1.0 - smoothstep(-0.5 * px, 0.5 * px, max(sd.x, sd.y)));
    float ramka = kreskaSdf(abs(length(max(sd, 0.0)) + min(max(sd.x, sd.y), 0.0)), px, w * 1.2);
    // pola znaków: kwadraty co 1,1 m w pionie, w środku kreska znaku (znak w uproszczeniu)
    vec2 zd = abs(vec2(hor - sx, fract((p.y - TLO_PARTER) / 1.1) * 1.1 - 0.55)) - vec2(0.38, 0.38);
    float znak = kreskaSdf(abs(length(max(zd, 0.0)) + min(max(zd.x, zd.y), 0.0)), px, w * 0.8);
    znak = max(znak, kreskaSdf(abs(hor - sx + 0.1 * sin(p.y * 7.0)), pxX, wx * 0.7) * step(max(zd.x, zd.y), 0.0));
    znak *= step(sd.y, -0.25) * 0.7;
    float szyld = jestSzyld * max(ramka, mix(0.2 * wSzyldzie, znak, lodObrys));
    // z bliska obrysy okien i klimatyzatorów, dalej same blade plamki okien (rytm fasady zostaje)
    float rys = max(okno * jest, klim * wKlim * smoothstep(16.0, 24.0, pietroPx)) * (1.0 - wSzyldzie);
    float plama = 0.16 * wOknie * jest * (1.0 - wSzyldzie);
    float fasada = max(mix(plama, max(rys, 0.1 * wOknie * jest), lodObrys), szyld);
    // linie pięter (gzymsy), z przerwami; parter: pas kasetonów sklepów (3,3-4,6 m) i podziały sklepów co dwa przęsła
    float pietro = kreskaSdf(min(lq.y, krok.y - lq.y), pxY, wy * 0.8) * step(0.3, szSzum(vec3(q.x * 0.5, id.y, 2.0))) * 0.55;
    float parter = max(kreskaSdf(abs(p.y - TLO_PARTER), pxY, wy), kreskaSdf(abs(p.y - TLO_PARTER + 1.3), pxY, wy * 0.8) * 0.7);
    parter = max(parter, kreskaSdf(abs(fract(hor / 3.8 + 0.5) - 0.5) * 3.8, pxX, wx * 0.8) * step(p.y, TLO_PARTER) * 0.6 * lodPlama);
    pietro = max(pietro * lodObrys, parter * step(p.y, TLO_PARTER + 0.1));
    float cien = 1.0 - smoothstep(-0.3, 0.05, dot(n, uSwiatlo));
  #ifndef SZ_KRESKA_STARY
    float kresk = cien > 0.0 ? kreskiRysownika(p, n, szHorS, 9.0, false, vec3(3.2, krok.y, 1.9 * hSciany)) * cien * 0.75 : 0.0;
  #else
    float kresk = kreskowanieCienia(p, hor, fwCien, 9.0) * cien * 0.65;
  #endif
    papier *= 1.0 - 0.07 * cien; // strona cienia trochę ciemniejsza: bryła ma dwie strony także tam, gdzie kreskowanie gaśnie
    float tusz = max(max(fasada * lodPlama, pietro), kresk);
  #ifdef SZ_BRYLY
    tusz = max(tusz, liniePieterDaleko(p, hor, pxY, krok.y, 3.2) * (1.0 - lodObrys));
  #else
    tusz = max(tusz, liniePieterDaleko(p, hor, pxY) * (1.0 - lodObrys));
  #endif
    // nocą jasny tusz na ciemnym papierze odcina się mocniej niż granat na kartce: kreski tła ściszone, żeby nie były
    // głośniejsze od pierwszego planu, a podkład rozjaśniony równym tonem tuszu (bez kresek), żeby bryły nie były
    // ciemnymi sylwetkami (papier nocy ma jasność ok. 0,06, dnia ok. 0,5)
    float noc = 1.0 - step(0.2, dot(uPapier, vec3(0.3333)));
    papier = mix(papier, uTusz, 0.22 * noc);
    tusz *= 1.0 - 0.5 * noc;
    return mix(papier, uTusz, tusz);
  }
#endif
  // px: rozmiar piksela w metrach, liczony przed rozgałęzieniem (pochodne w if są niezdefiniowane);
  // fwCien: ile kresek kreskowania cienia przypada na piksel (też liczone przed rozgałęzieniem)
  vec3 wygladSzkicu(vec3 p, vec3 n, float px, float fwCien) {
    float hor = abs(n.x) > abs(n.z) ? p.z : p.x;
    // zagruntowane płótno: nierówny grunt (duże plamy jaśniej/ciemniej), ślady pędzla gruntującego po skosie,
    // drobny splot płótna (gaśnie z odległości, żeby nie migotał)
    float duze = szSzum(p * 0.11 + 3.0);
    // bardzo daleko (piksel ponad ~10 cm, ok. 100 m od oka) szczegóły gasną płynnie, a dalej liczy się sam grunt (taniej)
    float detal = 1.0 - smoothstep(0.1, 0.16, px);
    float pionowa = step(abs(n.y), 0.7); // ściana (nie dach, nie jezdnia)
  #if defined(SZ_CIEN) && !defined(SZ_KRESKA_STARY)
    // kreskowanie cienia na całej ścianie budynku odwróconej od światła, nie tylko w strefie detali (koniec strefy
    // w środku ściany dawał szew), a z daleka, gdzie szczegóły gasną, zostaje sam ton
    float cienS = pionowa * (1.0 - smoothstep(-0.3, 0.05, dot(n, uSwiatlo)));
    if (detal <= 0.0) return mix(uPapier * (0.76 + 0.42 * duze), uTusz, max(pionowa * liniePieterDaleko(p, hor, px), cienS > 0.0 ? tonDaleko(p) * cienS : 0.0));
  #else
    if (detal <= 0.0) return mix(uPapier * (0.76 + 0.42 * duze), uTusz, pionowa * liniePieterDaleko(p, hor, px));
  #endif
    float slady = szSzum(vec3((hor + p.y) * 0.5, (p.y - hor) * 3.5, 2.0));
    float splot = sin(hor * 105.0) * sin(p.y * 105.0) * (1.0 - smoothstep(0.012, 0.03, px));
    float ziarno = 0.76 + 0.42 * duze + 0.1 * (slady - 0.5) + 0.04 * splot;
    vec3 papier = uPapier * ziarno;
  #ifdef SZ_WLASNA
    papier *= vTynk;
  #endif
    if (n.y > 0.7 || n.y < -0.7) return papier; // dachy, jezdnia i spody: sam podkład
    // lekkie drżenie ręki
    vec2 q = vec2(hor, p.y - SZ_P0);
    float drzenie = szSzum(vec3(q * 0.5, 1.0)); // jeden szum na obie osie (taniej)
    // druga oś z tego samego szumu, ale płynnie (sinus): fract(drzenie * 7.3) skakał co kawałek o kilka cm w pionie
    // i linie pięter szły schodkami
    q += 0.05 * (vec2(drzenie, 0.5 + 0.5 * sin(drzenie * 6.2832)) - 0.5);
    float w = max(0.018, px * 0.45);
    vec2 krok = vec2(1.8, SZ_PH);
    vec2 id = floor(q / krok);
    vec2 lq = q - id * krok;
    // linie pięter: przerywane, różnej siły
    float pietro = kreskaSdf(min(lq.y, krok.y - lq.y), px, w) * step(0.28, szSzum(vec3(q.x * 0.6, id.y, 2.0)));
    pietro *= 0.6 + 0.4 * szHash(vec3(id.y, 4.0, 1.0));
    // okna: obrys prostokąta, nie każde narysowane (rysownik zaczął i przerwał)
    vec2 c = vec2(0.9, 1.6), hs = vec2(0.55, 0.75);
    vec2 dd = abs(lq - c) - hs;
    float sdf = abs(length(max(dd, 0.0)) + min(max(dd.x, dd.y), 0.0));
    float okno = kreskaSdf(sdf, px, w * 0.8) * step(0.62, szHash(vec3(id, 9.0))) * 0.5;
    // strefa detali: prawdziwe okna, kraty i klimatyzatory rysuje warstwa detali, więc ogólnych okien tu nie ma; ściana
    // odwrócona od światła dostaje gęste kreskowanie po skosie co 20 cm (gaśnie, gdy kreski byłyby gęściej niż co ok.
    // 3 piksele, żeby nie robiło się mory)
    // (mapa detali: R fasada z detalem obok, G do jakiej wysokości co 0,5 m; bez mipmap, więc odczyt w rozgałęzieniu
    // jest bezpieczny)
    vec2 mUv = (p.xz - uMapaObszar.xy) * uMapaObszar.zw;
    vec4 mD = texture2D(uMapaDetali, clamp(mUv, 0.0, 1.0));
    float wDetalach = step(0.5, mD.r) * step(p.y, mD.g * 127.5) * step(0.0, mUv.x) * step(mUv.x, 1.0) * step(0.0, mUv.y) * step(mUv.y, 1.0);
    okno *= 1.0 - wDetalach;
    // tylko ściany budynków próbki (SZ_CIEN): szyldy i reszta w strefie bez kreskowania, inaczej znaki małych
    // szyldów (np. 參茸海味 od Portland) ginęły pod kreskami
  #if defined(SZ_CIEN) && !defined(SZ_KRESKA_STARY)
    float cien = cienS;
  #elif defined(SZ_CIEN)
    float cien = wDetalach * (1.0 - smoothstep(-0.3, 0.05, dot(n, uSwiatlo)));
  #else
    float cien = 0.0;
  #endif
  #ifndef SZ_KRESKA_STARY
    float kreskCien = cien > 0.0 ? kreskiRysownika(p, n, szHorS, 5.0, true, vec3(SZ_P0, SZ_PH, 0.0)) * cien : 0.0;
  #else
    float kreskCien = kreskowanieCienia(p, hor, fwCien, 5.0) * cien * 0.9;
  #endif
    // kreskowanie po skosie w kilku plamach (cień)
    float plama = smoothstep(0.58, 0.72, szSzum(p * 0.16 + 9.0));
    float k = abs(fract((hor + p.y) * 2.4) - 0.5) / 2.4;
  #ifndef SZ_KRESKA_STARY
    // od #66 bez plam równych kresek po skosie: strona światła czysta, cień robi kreskiRysownika
    float kresk = 0.0;
  #else
    float kresk = kreskaSdf(k, px, w * 0.7) * plama * 0.3;
  #endif
    float tusz = max(max(max(pietro, okno), kresk), kreskCien);
  #if defined(SZ_CIEN) && !defined(SZ_KRESKA_STARY)
    float tonD = cien > 0.0 && detal < 1.0 ? tonDaleko(p) * cien : 0.0;
    return mix(papier, uTusz, max(tusz * detal, max(liniePieterDaleko(p, hor, px), tonD) * (1.0 - detal)));
  #else
    return mix(papier, uTusz, max(tusz * detal, liniePieterDaleko(p, hor, px) * (1.0 - detal)));
  #endif
  }
`;

// Kreski (kontury i perspektywa): wstęgi w przestrzeni świata ustawione bokiem do kamery.
const KRESKA_VERT = /* glsl */ `
  attribute vec3 aKier;
  attribute float aStrona;
  attribute vec3 aStyl; // x: grubość (m), y: jasność, z: zanik ku końcowi (linie perspektywy)
  attribute float aT;   // 0..1 wzdłuż całej kreski
  attribute float aZawsze; // 1: kontur drobnej rzeczy narysowanej na papierze, widoczny niezależnie od maski
  uniform float uGrubosc;
  uniform float uWysokosc; // wysokość obrazu w pikselach CSS (onBeforeRender)
  uniform float uDosun; // 1 = dosuwanie kreski ku kamerze (niżej), 0 = bez (porównanie w teście)
  varying vec3 vPozW;
  varying float vStrona, vJas, vT, vZanik, vZawsze, vCienAuta;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
    vec3 doKam = cameraPosition - w;
    float odl = length(doKam);
    // kierunek kreski w świecie: rysunek jadącej taksówki (src/jazda.js) jest w układzie auta, które się obraca (#62)
    vec3 bok = normalize(cross(normalize(mat3(modelMatrix) * aKier), doKam) + 1e-5);
    // ołówek cieńszy na końcach; nigdy węższy niż ok. 1 piksel
    float zwez = 0.4 + 0.6 * smoothstep(0.0, 0.08, aT) * (1.0 - smoothstep(0.92, 1.0, aT));
    zwez *= 1.0 - 0.75 * aT * aStyl.z; // linie perspektywy chudną ku punktowi zbiegu
    // rozmiar piksela (m) w tej odległości: tuż przy kamerze kreska w metrach (do 8 cm) robiła się grubym, rozmytym
    // pasem jak marker, więc z bliska nie szerzej niż ok. 3 piksele (widać z niej ok. 2, brzegi są miękkie)
    float glab = max(-(viewMatrix * vec4(w, 1.0)).z, 0.01);
    float piksel = 2.0 * glab / (projectionMatrix[1][1] * uWysokosc);
    float sz = min(max(aStyl.x * uGrubosc * zwez, odl * 0.0015), 3.0 * piksel);
    // detal (aZawsze 2, src/detale.js): równa kreska od ok. 1,3 do 2,2 piksela w każdej odległości. Cieńsza wychodziła
    // z kadru startowego jako blada, rozmyta szarość (brzegi wstęgi są miękkie), więc detal było widać dopiero z bliska.
    if (aZawsze > 1.5) sz = clamp(aStyl.x * uGrubosc * zwez, 1.3 * piksel, 2.2 * piksel);
    w += bok * aStrona * sz * 0.5;
    // ujemna jasność: kreska cienia taksówki na jezdni (src/taksowki.js, rysujCien), gaśnie z porą (uCienAut, #62)
    vPozW = w; vStrona = aStrona; vJas = abs(aStyl.y); vCienAuta = step(aStyl.y, 0.0); vT = aT; vZanik = aStyl.z; vZawsze = aZawsze;
    // Kreska leży w ścianie (gzyms, linia piętra), a do tego drży w poprzek o kilka cm, także w głąb ściany: przy
    // patrzeniu po skosie ściana zasłaniała ją kawałkami (schodki i przerwy, migotanie przy obrocie). Dosuwamy
    // wierzchołek po promieniu ku kamerze (na ekranie bez zmian): 8 cm plus 1,2% odległości, ale najwyżej 14 cm
    // (i najwyżej połowa drogi). Limit: kaseton sklepu (sklep() w ulica.js) ma przód 27,5 cm przed ścianą, a kreska
    // krawędzi ściany już sama wychodzi ku niemu do ok. 12 cm (drżenie w geometriaKresek do 6,25 cm, przesunięcie
    // drugiego pociągnięcia w konturyBryly do 6 cm na ścianie wzdłuż osi, a kasetony stoją tylko na takich).
    // Przy dawnym limicie 25 cm (25 + 12 > 27,5) kreska zza szyldu czasem przebijała go, zależnie od losowania
    // (zgłoszenie #25). 14 + 12,25 = 26,25 < 27,5, a gzymsy dalej nie są zasłaniane (test_detale_b, części 5 i 6).
    float dosun = uDosun * min(min(0.08 + 0.012 * odl, 0.14), 0.5 * odl);
    w = cameraPosition + (w - cameraPosition) * (1.0 - dosun / max(length(w - cameraPosition), 1e-3));
    vec4 mvPosition = viewMatrix * vec4(w, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;
const KRESKA_FRAG = /* glsl */ `
  uniform vec3 uKolor;
  uniform float uKrycie;
  uniform float uMglaMax;
  uniform float uCienAut; // 1 w dzień, 0 nocą: cień taksówek tylko w dzień (o zmierzchu i świcie płynnie)
  varying vec3 vPozW;
  varying float vStrona, vJas, vT, vZanik, vZawsze, vCienAuta;
  #include <common>
  #include <fog_pars_fragment>
  ${GLSL_MASKA}
  void main() {
    float suchy, t;
    float m = max(maskaSzkicu(vPozW, suchy, t), min(vZawsze, 1.0)); // przed discard: w masce jest fwidth
    // detal: twardszy brzeg i równiejsze ziarno (kreska cienkopisu, nie gasnąca w szarość)
    float detal = step(1.5, vZawsze);
    float brzeg = 1.0 - smoothstep(mix(0.3, 0.6, detal), 1.0, abs(vStrona));
    if (brzeg < 0.02 || m < 0.5) discard; // pod farbą kreski nie ma
    float ziarno = mix(0.55, 0.8, detal) + mix(0.45, 0.2, detal) * szSzum(vPozW * 7.0 + vec3(vT * 40.0));
    float a = uKrycie * brzeg * ziarno * (0.45 + 0.55 * vJas) * m;
    a *= mix(1.0, uCienAut, vCienAuta);
    a *= mix(1.0, pow(clamp(1.0 - vT, 0.0, 1.0), 2.2), vZanik); // clamp: pow z ujemnej daje NaN, a bloom rozlewa go w czarny prostokąt
    if (a < 0.01) discard;
    gl_FragColor = vec4(uKolor * (0.7 + 0.55 * vJas), a);
    ${GLSL_MGLA}
  }
`;

// Prosty generator liczb losowych z ziarnem: szkic wygląda tak samo po każdym odświeżeniu.
function losowe(ziarno) {
  return () => {
    ziarno = (ziarno + 0x6d2b79f5) | 0;
    let t = Math.imul(ziarno ^ (ziarno >>> 15), 1 | ziarno);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const wRdzeniu = (p) => !calySzkic && p.x >= RDZEN.x[0] && p.x <= RDZEN.x[1] && p.z >= RDZEN.z[0] && p.z <= RDZEN.z[1];
// Ta sama maska co w GLSL, bez szumu: do decyzji, które krawędzie i szyldy są w szkicu.
function poleSzkicuJS(p) {
  if (calySzkic) return 1;
  const dx = Math.max(RDZEN.x[0] - p.x, p.x - RDZEN.x[1], 0);
  const dz = Math.max(RDZEN.z[0] - p.z, p.z - RDZEN.z[1], 0);
  const odl = Math.hypot(dx, dz);
  const stopa = STOPA_FARBY * (1 - THREE.MathUtils.smoothstep(p.y, 0, 4));
  return 0.023 * (odl - ZASIEG_FARBY - stopa) + 0.004 * Math.max(p.y - 24, 0) * Math.min(odl / 10, 1);
}

// Buduje geometrię wstęg z listy kresek {a, b, grubosc, jasnosc, zanik}; każda kreska lekko drży.
// krok: długość odcinka długiej kreski (m); tło ma dłuższe odcinki (mniej trójkątów, z daleka drżenia i tak nie widać).
function geometriaKresek(kreski, los, krok = 2.5) {
  const poz = [], kier = [], strona = [], styl = [], tt = [], zaw = [], ind = [];
  for (const { a, b, grubosc, jasnosc, zanik = 0, zawsze = 0 } of kreski) {
    const dl = a.distanceTo(b);
    const n = Math.max(1, Math.ceil(dl / (dl > 12 ? krok : 1.2)));
    const d = new THREE.Vector3().subVectors(b, a).normalize();
    // drżenie prostopadle do kreski, narastające łagodnie (ręka, nie szum)
    const prost = new THREE.Vector3().crossVectors(d, Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
    let drz = 0;
    const punkty = [];
    for (let i = 0; i <= n; i++) {
      drz = drz * 0.6 + (los() - 0.5) * 0.05;
      punkty.push(new THREE.Vector3().lerpVectors(a, b, i / n).addScaledVector(prost, i === 0 || i === n ? 0 : drz));
    }
    for (let i = 0; i < n; i++) {
      const p0 = punkty[i], p1 = punkty[i + 1];
      const k = new THREE.Vector3().subVectors(p1, p0).normalize();
      const base = poz.length / 3;
      for (const [p, s, t] of [[p0, -1, i / n], [p0, 1, i / n], [p1, -1, (i + 1) / n], [p1, 1, (i + 1) / n]]) {
        poz.push(p.x, p.y, p.z);
        kier.push(k.x, k.y, k.z);
        strona.push(s);
        styl.push(grubosc, jasnosc, zanik);
        tt.push(t);
        zaw.push(zawsze);
      }
      ind.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3));
  g.setAttribute('aKier', new THREE.Float32BufferAttribute(kier, 3));
  g.setAttribute('aStrona', new THREE.Float32BufferAttribute(strona, 1));
  g.setAttribute('aStyl', new THREE.Float32BufferAttribute(styl, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(tt, 1));
  g.setAttribute('aZawsze', new THREE.Float32BufferAttribute(zaw, 1));
  g.setIndex(ind);
  return g;
}

// Głębie witryn pod neonami projektów (MIEJSCA z src/witryny.js: środek szyby w (x, z), normalna ku ulicy, szerokość).
// Kontury parteru z modelu leżące w ich głębi (boki i tył otworu sklepu) przebijały się przez witrynę, bo kreski są
// dosuwane ku kamerze o kilkanaście cm, i z kadru startowego wyglądały jak słupek przed szybą AKITARA.
// Wycina z kresek części leżące w głębi witryn (od szyby do 0,95 m w głąb, od chodnika do pasa z napisem nad szybą).
function bezGlebiWitryn(kreski) {
  const wynik = [];
  for (const k of kreski) {
    let t0 = 0, t1 = 1; // przedział kreski w pudle którejś witryny (metoda płyt)
    let wPudle = null;
    for (const { srodek: [x, z], normalna: [nx, nz], szer } of MIEJSCA) {
      // układ witryny: s wzdłuż szyby, g w głąb (od szyby), y w górę
      const lok = (p) => [(p.x - x) * -nz + (p.z - z) * nx, -((p.x - x) * nx + (p.z - z) * nz), p.y];
      const a = lok(k.a), b = lok(k.b);
      const min = [-szer / 2 - 0.12, 0.01, 0.25], max = [szer / 2 + 0.12, 0.95, 3.05];
      let w0 = 0, w1 = 1;
      for (let i = 0; i < 3 && w0 <= w1; i++) {
        const d = b[i] - a[i];
        if (Math.abs(d) < 1e-9) { if (a[i] < min[i] || a[i] > max[i]) w1 = -1; continue; }
        const q0 = (min[i] - a[i]) / d, q1 = (max[i] - a[i]) / d;
        w0 = Math.max(w0, Math.min(q0, q1)); w1 = Math.min(w1, Math.max(q0, q1));
      }
      if (w0 <= w1) { t0 = w0; t1 = w1; wPudle = true; break; }
    }
    if (!wPudle) { wynik.push(k); continue; }
    const dl = k.a.distanceTo(k.b);
    // zostają kawałki przed pudłem i za nim (dłuższe niż 5 cm)
    if (t0 * dl > 0.05) wynik.push({ ...k, b: k.a.clone().lerp(k.b, t0 - 0.02 / dl) });
    if ((1 - t1) * dl > 0.05) wynik.push({ ...k, a: k.a.clone().lerp(k.b, t1 + 0.02 / dl) });
  }
  return wynik;
}

// Kontury bryły: krawędzie ostre (EdgesGeometry) leżące w szkicu, najdłuższe najpierw (limit na bryłę),
// z przedłużeniem na końcach jak u rysownika i czasem drugim, cieńszym pociągnięciem obok.
const KRESEK_NA_BRYLE = 1500;
// Opcje dla drobnej rzeczy na papierze: zawsze (kreski widoczne niezależnie od maski) i krótsze krawędzie.
function konturyBryly(siatka, los, { zawsze = 0, minDl = 1.6 } = {}) {
  const krawedzie = new THREE.EdgesGeometry(siatka.geometry, 28);
  const p = krawedzie.attributes.position;
  const kandydaci = [];
  const srodek = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 2) {
    const a = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(siatka.matrixWorld);
    const b = new THREE.Vector3().fromBufferAttribute(p, i + 1).applyMatrix4(siatka.matrixWorld);
    const dl = a.distanceTo(b);
    if (dl < minDl) continue; // drobiazgi (klimatyzatory, wnęki okien) pomijamy, szkic ma być lekki
    if (zawsze) { kandydaci.push({ a, b, dl }); continue; }
    if (wRdzeniu(a) && wRdzeniu(b)) continue; // rdzeń jest zawsze namalowany
    if (poleSzkicuJS(srodek.addVectors(a, b).multiplyScalar(0.5)) < -0.21) continue; // na pewno pod farbą (próg jak w GLSL)
    kandydaci.push({ a, b, dl });
  }
  krawedzie.dispose();
  kandydaci.sort((x, y) => y.dl - x.dl);
  const kreski = [];
  for (const { a, b, dl } of kandydaci.slice(0, KRESEK_NA_BRYLE)) {
    const d = new THREE.Vector3().subVectors(b, a).normalize();
    const krotka = Math.min(1, dl / 2); // przy drobnych rzeczach przedłużenie proporcjonalnie mniejsze
    const przed = (0.1 + los() * (dl > 4 ? 0.9 : 0.3)) * krotka;
    const za = (0.1 + los() * (dl > 4 ? 0.9 : 0.3)) * krotka;
    const a2 = a.clone().addScaledVector(d, -przed), b2 = b.clone().addScaledVector(d, za);
    kreski.push({ a: a2, b: b2, grubosc: 0.03 + los() * 0.05, jasnosc: 0.5 + los() * 0.5, zawsze });
    if (dl > 2 && los() < 0.3) {
      const off = new THREE.Vector3(los() - 0.5, los() - 0.5, los() - 0.5).multiplyScalar(0.12);
      kreski.push({ a: a2.clone().add(off).addScaledVector(d, los() * 0.6), b: b2.clone().add(off).addScaledVector(d, -los() * 1.2), grubosc: 0.02 + los() * 0.02, jasnosc: 0.2 + los() * 0.3, zawsze });
    }
  }
  return kreski;
}

// Bryły tła (dane CSDI: budynki-blisko i budynki-daleko z miasto.js) to po jednej wielkiej siatce na całe miasto,
// więc nie idą zwykłą drogą (limit promienia bryły). Rysujemy je rzadko, jak tło na obrazie z Berlina: narożniki
// i obrysy dachów, nie każda krawędź, cienko (grubość i tak ok. 1 piksela z tej odległości); linie pięter dorysowuje
// shader ściany (liniePieterDaleko). Podstawy brył przy ziemi pomijamy: gęste i zasłonięte przez pierwszy plan.
const KRESEK_TLA = 6000;
function konturyTla(siatka, los) {
  const krawedzie = new THREE.EdgesGeometry(siatka.geometry, 28);
  const p = krawedzie.attributes.position;
  const kreski = [];
  for (let i = 0; i < p.count; i += 2) {
    const a = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(siatka.matrixWorld);
    const b = new THREE.Vector3().fromBufferAttribute(p, i + 1).applyMatrix4(siatka.matrixWorld);
    const dl = a.distanceTo(b);
    if (dl < 3 || Math.max(a.y, b.y) < 1.5) continue;
    const pion = Math.abs(b.y - a.y) > 0.9 * dl;
    if (los() > (pion ? 0.6 : 0.75)) continue; // rysownik nie domyka każdej krawędzi
    const d = new THREE.Vector3().subVectors(b, a).normalize();
    const zapas = dl > 8 ? 1.5 : 0.5;
    kreski.push({
      a: a.clone().addScaledVector(d, -los() * zapas),
      b: b.clone().addScaledVector(d, los() * zapas),
      grubosc: 0.05 + los() * 0.06,
      jasnosc: 0.3 + los() * 0.45,
      dl,
    });
  }
  krawedzie.dispose();
  if (kreski.length > KRESEK_TLA) kreski.sort((x, y) => y.dl - x.dl).length = KRESEK_TLA;
  return kreski;
}

// Linie perspektywy wzdłuż czterech wylotów ulic: linie fasad na kilku wysokościach biegną do punktów zbiegu
// na wysokości oczu (ok. 300 m dalej), wygaszane ku końcowi. Pod farbą znikają, więc widać je tylko w szkicu.
function liniePerspektywy(los) {
  const oczy = 1.65;
  const wyloty = [
    { kier: [-1, 0], linie: [-9.4, 5.0], od: RDZEN.x[0] }, // Changsha na zachód: fasady północna i południowa
    { kier: [1, 0], linie: [-9.4, 5.0], od: RDZEN.x[1] }, // Changsha na wschód
    { kier: [0, 1], linie: [-8.0, 4.5], od: RDZEN.z[1] }, // Portland na południe: fasady zachodnia i wschodnia
    { kier: [0, -1], linie: [-8.0, 4.5], od: RDZEN.z[0] }, // Portland na północ
  ];
  const kreski = [];
  for (const { kier: [kx, kz], linie, od } of wyloty) {
    const zbieg = kx ? new THREE.Vector3(kx * 300, oczy, -2) : new THREE.Vector3(-2, oczy, kz * 300);
    for (const l of linie) {
      for (const y of [4, 10, 17, 26, 36]) {
        if (los() < 0.3) continue;
        const start = kx ? new THREE.Vector3(od + kx * 4, y, l) : new THREE.Vector3(l, y, od + kz * 4);
        const d = new THREE.Vector3().subVectors(zbieg, start).normalize();
        kreski.push({ a: start, b: start.clone().addScaledVector(d, 50 + los() * 40), grubosc: 0.014 + los() * 0.016, jasnosc: 0.25 + los() * 0.3, zanik: 1 });
      }
    }
  }
  return kreski;
}

// Czy obiekt (albo jego przodek) jest poza zwykłym przejściem: przechodnie (obrys osobno, bo się ruszają),
// same kreski i lustro odbić.
function osobno(o) {
  for (let x = o; x; x = x.parent) {
    if (x.userData.bezSzkicu) return true; // światła jadącej taksówki i lampy TAXI (src/taksowki.js, #62)
    if (x.name === 'przechodnie' || x.name === 'szkic-kreski' || x.name === 'odbicia' || x.name === 'szkic-detale' || x.name === 'para') return true;
    if (x.name === 'minibus' && calySzkic) return true; // schowany w całym szkicu (punkt 5a): bez konturów
  }
  return false;
}
function wTaksowce(o) {
  for (let x = o; x; x = x.parent) if (x.name === 'taksowka') return true;
  return false;
}
// Kolor świecącego elementu ściszony do śladu w linii (poniżej progu bloomu 0,85): kogut, światła taksówki,
// neony, które nie są projektami.
function slad(kolor, jasnosc = 0.4) {
  const c = kolor.clone();
  const max = Math.max(c.r, c.g, c.b);
  return max > 0 ? c.multiplyScalar(jasnosc / max) : c;
}
const doSzkicu = (m) => m && (m.isMeshBasicMaterial || m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial);

function zUlicy(o) {
  if (o.isInstancedMesh || !o.geometry.attributes.position) return false;
  for (let p = o.parent; p; p = p.parent) if (p.name === 'ulica') return true;
  return false;
}
// Mała siatka z ulica.js (promień do 4 m): drzewo, pachołek, słupek, ławka.
// Położenie liczone po początku obiektu: działa, bo geometrie w ulica.js nie są przesuwane (translate).
function drobnaUliczna(o) {
  if (!zUlicy(o)) return false;
  if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
  return o.geometry.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z) < 4;
}

// Kable nad Changsha Street z modelu (blender/skrypty/zbuduj.py, cienkie rurki) są wtopione w siatkę `parter` razem
// z resztą parteru, więc szkic malował je jak ściany: w nocy kolorem ciemnego papieru, czyli ciemnymi ukośnymi
// pasami na tle szyldu REDACT (przegląd detali 12.12.2026). Wydzielamy je na stronie, bez ponownego wypalania:
// kabel to spójny kawałek siatki długi (przekątna pudła ponad 3 m) i cienki: pole powierzchni na metr długości poniżej
// 0,2 m² (rurka o promieniu do ok. 3 cm; słupy, ściany i bryły mają dużo więcej). Zwraca siatkę z kablami albo null.
function wydzielKable(o, material) {
  const g = o.geometry;
  const p = g.attributes.position, ix = g.index;
  if (!ix) return null;
  // wierzchołki w tym samym miejscu to jeden punkt (siatka po Draco ma wierzchołki rozcięte na szwach UV)
  const id = new Int32Array(p.count);
  const miejsca = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${Math.round(p.getX(i) * 1000)},${Math.round(p.getY(i) * 1000)},${Math.round(p.getZ(i) * 1000)}`;
    if (!miejsca.has(k)) miejsca.set(k, i);
    id[i] = miejsca.get(k);
  }
  const rodzic = new Int32Array(p.count).map((_, i) => i);
  const korzen = (x) => { while (rodzic[x] !== x) x = rodzic[x] = rodzic[rodzic[x]]; return x; };
  for (let t = 0; t < ix.count; t += 3) {
    const a = korzen(id[ix.getX(t)]);
    for (let q = 1; q < 3; q++) { const b = korzen(id[ix.getX(t + q)]); if (a !== b) rodzic[b] = a; }
  }
  const pudla = new Map();
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const r = korzen(id[i]);
    if (!pudla.has(r)) pudla.set(r, new THREE.Box3());
    pudla.get(r).expandByPoint(v.fromBufferAttribute(p, i));
  }
  // pole powierzchni kawałka: rurka o promieniu 2 cm ma ok. 0,13 m² na metr długości, ściany i bryły dużo więcej
  const pola = new Map();
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for (let t = 0; t < ix.count; t += 3) {
    const r = korzen(id[ix.getX(t)]);
    A.fromBufferAttribute(p, ix.getX(t)); B.fromBufferAttribute(p, ix.getX(t + 1)); C.fromBufferAttribute(p, ix.getX(t + 2));
    pola.set(r, (pola.get(r) || 0) + B.sub(A).cross(C.sub(A)).length() / 2);
  }
  const kabel = new Set();
  const rozm = new THREE.Vector3();
  for (const [r, b] of pudla) {
    const max = b.getSize(rozm).length(); // przekątna: kabel po skosie ma długość bliską przekątnej pudła
    if (max > 3 && pola.get(r) / max < 0.2) kabel.add(r);
  }
  if (!kabel.size) return null;
  const zostaje = [], kable = [];
  for (let t = 0; t < ix.count; t += 3) (kabel.has(korzen(id[ix.getX(t)])) ? kable : zostaje).push(ix.getX(t), ix.getX(t + 1), ix.getX(t + 2));
  g.setIndex(zostaje);
  const gk = new THREE.BufferGeometry();
  gk.setAttribute('position', p);
  if (g.attributes.normal) gk.setAttribute('normal', g.attributes.normal);
  gk.setIndex(kable);
  const m = new THREE.Mesh(gk, material);
  m.name = 'kable-modelu';
  return m;
}

/**
 * Włącza szkic w całej scenie (domyślnie; ?szkic=0 wyłącza).
 * szyldy: lista szyldów z neony.js / model.js (migotanie): świecą tylko projekty, reszta to kontur.
 * neony: neony projektów w stylu szkicu (neony-szkic.js); false = dawne, gładkie neony (?neony=0).
 * Fragmenty doładowane później (otoczenie w tle) przekazuje się do odswiez(szyldy) z wyniku.
 */
// Pudła styropianowe, wiaderka i stołki z parteru modelu stojące tuż przed szybami witryn (do 1,4 m od szyby, do
// 1,6 m wysokości) zasłaniały je z punktu startowego (zgłoszenie #26): w szkicu ich nie ma. Pudła (x, y, z) przed
// szybami; z siatek parteru znikają trójkąty leżące w całości w którymś z nich.
const PRZED_WITRYNAMI = [
  { x: [-14.4, -11.0], y: [0.1, 1.6], z: [3.2, 4.52] }, // AKITARA (fabryka)
  { x: [-9.15, -8.2], y: [0.1, 1.6], z: [8.9, 10.5] }, // REDACT
  { x: [-9.15, -8.2], y: [0.1, 1.6], z: [12.2, 12.9] }, // DROKMO
];
function bezRzeczyPrzedWitrynami(scena) {
  const v = new THREE.Vector3();
  const wPudle = (p) => PRZED_WITRYNAMI.some((b) => p.x > b.x[0] && p.x < b.x[1] && p.y > b.y[0] && p.y < b.y[1] && p.z > b.z[0] && p.z < b.z[1]);
  scena.traverse((o) => {
    if (!o.isMesh || !/(^|_)parter$/.test(o.name) || !o.geometry.index) return;
    o.updateMatrixWorld();
    const P = o.geometry.attributes.position, I = o.geometry.index;
    const zostaw = [];
    for (let i = 0; i < I.count; i += 3) {
      let wszystkie = true;
      for (let j = 0; j < 3 && wszystkie; j++) wszystkie = wPudle(v.fromBufferAttribute(P, I.getX(i + j)).applyMatrix4(o.matrixWorld));
      if (!wszystkie) zostaw.push(I.getX(i), I.getX(i + 1), I.getX(i + 2));
    }
    if (zostaw.length < I.count) o.geometry.setIndex(zostaw);
  });
}

export function naszkicuj(scena, szyldy = [], { caly = CALY_SZKIC, neony = true } = {}) {
  calySzkic = caly;
  bezRzeczyPrzedWitrynami(scena);
  const wspolne = caly
    ? { // rdzeń daleko poza sceną i zasięg 0: pole wszędzie dodatnie, czyli sam szkic
        uRdzen: { value: new THREE.Vector4(1e6, 1e6, 1e6, 1e6) },
        uZasieg: { value: 0 },
        uStopa: { value: 0 },
      }
    : {
        uRdzen: { value: new THREE.Vector4(RDZEN.x[0], RDZEN.x[1], RDZEN.z[0], RDZEN.z[1]) },
        uZasieg: { value: ZASIEG_FARBY },
        uStopa: { value: STOPA_FARBY },
      };
  const p0 = paleta();
  const uPapier = { value: p0.papier.clone() };
  const uTusz = { value: p0.tusz.clone() };
  // mapa detali (src/detale.js): pusta, dopóki warstwa detali nie powstanie (bez modeli jej nie ma)
  const mapaDetali = new MapaDetali();
  const uMapaDetali = { value: mapaDetali.tekstura };
  const uMapaObszar = { value: mapaDetali.obszar };
  const uSwiatlo = { value: SWIATLO.clone() };

  // 1. materiały: wygląd zwykły (farba) albo podkład z liniami (szkic), według maski.
  // Materiał podmieniamy w miejscu (dopisujemy do onBeforeCompile), więc wspólne materiały działają wszędzie.
  const przerobione = new Set();
  const obcyKod = new Set(); // materiały, które miały własny kod w shaderze przed szkicem (np. okna z miasto.js)
  const przerob = (mat) => {
    if (przerobione.has(mat)) return;
    przerobione.add(mat);
    const wczesniej = mat.onBeforeCompile; // np. okna rysowane w shaderze w miasto.js
    if (wczesniej !== THREE.Material.prototype.onBeforeCompile) obcyKod.add(mat);
    // klucz liczony TERAZ: domyślny klucz to tekst onBeforeCompile, który zaraz podmienimy (inaczej materiały
    // z oknami z miasto.js i zwykłe dostałyby ten sam program)
    const kluczWczesniej = mat.customProgramCacheKey();
    mat.onBeforeCompile = (sh, renderer) => {
      wczesniej?.call(mat, sh, renderer);
      Object.assign(sh.uniforms, wspolne, { uPapier, uTusz, uMapaDetali, uMapaObszar, uSwiatlo, uMglaMax: { value: mat.userData.szkicTlo ? MGLA_TLA : 1 } });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPozW;\nvarying vec3 vNormW;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          {
            vec4 szP = vec4(transformed, 1.0);
            vec3 szN = normal;
            #ifdef USE_INSTANCING
              szP = instanceMatrix * szP;
              szN = mat3(instanceMatrix) * szN;
            #endif
            vPozW = (modelMatrix * szP).xyz;
            vNormW = normalize(mat3(modelMatrix) * szN);
          }`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPozW;\nvarying vec3 vNormW;\nuniform float uMglaMax;\n' + KRESKA_DEF + GLSL_MASKA + GLSL_SCIANA)
        .replace(
          '#include <opaque_fragment>',
          `{
            float px = length(fwidth(vPozW));
            #ifdef SZ_PLASKA
              // siatka bez normalnych w pliku: płaska normalna ściany z pochodnych położenia (przed rozgałęzieniami)
              vec3 szNormalna = normalize(cross(dFdx(vPozW), dFdy(vPozW)));
            #else
              vec3 szNormalna = normalize(vNormW);
            #endif
            float szHor = abs(szNormalna.x) > abs(szNormalna.z) ? vPozW.z : vPozW.x;
            float szFwCien = fwidth((vPozW.y - szHor * 0.8) * 5.0);
            #if defined(SZ_TLO) || defined(SZ_WLASNA)
              szFwTlo = vec2(fwidth(szHor), fwidth(vPozW.y));
            #endif
            #ifndef SZ_KRESKA_STARY
              // styczna ze znakiem jak hor: na ścianach wzdłuż osi szHorS == szHor (siatka tła i okien bez zmian).
              // Znak zmienia się przy 45 stopniach: na płaskiej ścianie normalna jest stała, więc skok wypada tylko na
              // krawędzi dwóch ścian; ściana prawie dokładnie pod 45 stopni z wygładzoną normalną mogłaby dostać pas.
              vec2 szT = vec2(-szNormalna.z, szNormalna.x) * (abs(szNormalna.x) > abs(szNormalna.z) ? sign(szNormalna.x) : -sign(szNormalna.z));
              szHorS = dot(vPozW.xz, normalize(szT + 1e-5));
              szFwSY = vec2(fwidth(szHorS), fwidth(vPozW.y));
            #endif
            float suchy, t;
            float m = maskaSzkicu(vPozW, suchy, t);
            outgoingLight *= 1.0 - 0.1 * suchy * suchy; // farba trochę gęstsza i ciemniejsza na brzegu pociągnięcia
            if (m > 0.0) {
              // tuż za granicą cienka laserunkowa warstwa farby na płótnie, potem czysty szkic
              #ifdef SZ_TLO
              vec3 szWyglad = wygladTla(vPozW, szNormalna, px, szFwCien);
              #elif defined(SZ_WLASNA)
              // ściany brył z rysunkiem (src/budynki.js): w strefie rysunku (mapa detali) jak ściany modeli, poza nią
              // (boki, tył, wieże nad rysunkiem) jak tło, na siatce pięter i w tynku budynku
              vec2 szUv = (vPozW.xz - uMapaObszar.xy) * uMapaObszar.zw;
              vec4 szMd = texture2D(uMapaDetali, clamp(szUv, 0.0, 1.0));
              bool szRys = szMd.r > 0.5 && vPozW.y <= szMd.g * 127.5 + 0.5 && szUv == clamp(szUv, 0.0, 1.0);
              vec3 szWyglad = szRys ? wygladSzkicu(vPozW, szNormalna, px, szFwCien) : wygladTla(vPozW, szNormalna, px, szFwCien);
              #else
              vec3 szWyglad = wygladSzkicu(vPozW, szNormalna, px, szFwCien);
              #endif
              vec3 szkic = mix(szWyglad, outgoingLight, 0.25 * (1.0 - smoothstep(0.0, 0.05, t)));
              outgoingLight = mix(outgoingLight, szkic, m);
            }
          }
          #include <opaque_fragment>`,
        );
      if (mat.userData.szkicTlo) sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', GLSL_MGLA);
      if (mat.userData.szkicPlaska) sh.fragmentShader = '#define SZ_PLASKA\n' + sh.fragmentShader;
      if (mat.userData.szkicCien) sh.fragmentShader = '#define SZ_CIEN\n' + sh.fragmentShader;
      if (mat.userData.szkicTlo) sh.fragmentShader = '#define SZ_TLO\n' + sh.fragmentShader;
      if (mat.userData.szkicBryly) {
        // bryły tła daleko z haszem bryły (src/miasto.js, atrybut aBryla)
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec2 aBryla;\nvarying vec2 vBryla;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBryla = aBryla;');
        sh.fragmentShader = '#define SZ_BRYLY\n' + sh.fragmentShader;
      }
      if (mat.userData.szkicSiatka) {
        // własna siatka pięter i odcień tynku każdego budynku (src/budynki.js): atrybuty aSiatka i aTynk siatki
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec2 aSiatka;\nattribute vec3 aTynk;\nvarying vec2 vSiatka;\nvarying vec3 vTynk;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSiatka = aSiatka;\nvTynk = aTynk;');
        sh.fragmentShader = '#define SZ_WLASNA\n' + sh.fragmentShader;
      }
    };
    // kolory i zasięg są w uniformach, shader ten sam; tło ma inną mgłę, siatki bez normalnych płaską normalną
    mat.customProgramCacheKey = () => kluczWczesniej + '|szkic' + (mat.userData.szkicTlo ? '|tlo' : '') + (mat.userData.szkicPlaska ? '|plaska' : '') + (mat.userData.szkicCien ? '|cien' : '') + (mat.userData.szkicSiatka ? '|wlasna' : '') + (mat.userData.szkicBryly ? '|bryly' : '');
    mat.needsUpdate = true;
  };

  // 2. kreski: kontury brył (w szkicu) i linie perspektywy wzdłuż ulic
  const los = losowe(20261211);
  const matKresek = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uKolor: { value: p0.kreska.clone() }, uKrycie: { value: KOLORY.krycie }, uGrubosc: { value: KOLORY.grubosc }, uMglaMax: { value: 1 }, uWysokosc: { value: 900 }, uDosun: { value: 1 }, uCienAut: { value: 1 - (p0.swiatla ?? 0) } }]),
    vertexShader: KRESKA_VERT,
    fragmentShader: KRESKA_FRAG,
    transparent: true,
    depthWrite: false,
    fog: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  Object.assign(matKresek.uniforms, wspolne);
  // wysokość obrazu dla grubości kreski w pikselach (wspólna dla kresek tła); odczyt przed każdym rysowaniem kresek
  const uWysokosc = matKresek.uniforms.uWysokosc;
  const rozmiarObrazu = new THREE.Vector2();
  const wysokoscObrazu = (renderer) => { uWysokosc.value = Math.max(1, renderer.getSize(rozmiarObrazu).y); };
  // kontury brył tła: ten sam shader i kolor (wspólny uniform), mgła z limitem (tło blade, ale narysowane)
  const matKresekTla = matKresek.clone();
  Object.assign(matKresekTla.uniforms, wspolne, { uKolor: matKresek.uniforms.uKolor, uMglaMax: { value: MGLA_KRESEK_TLA }, uWysokosc, uDosun: matKresek.uniforms.uDosun, uCienAut: matKresek.uniforms.uCienAut });
  const kreskiGrupa = new THREE.Group();
  kreskiGrupa.name = 'szkic-kreski';
  kreskiGrupa.userData.bezOdbicia = true; // cienkich kresek w mokrym asfalcie i tak nie widać, a to drugi przebieg
  scena.add(kreskiGrupa);
  const dodajKreski = (kreski, tlo = false, l = los) => {
    if (!tlo) kreski = bezGlebiWitryn(kreski);
    if (!kreski.length) return null;
    const linie = new THREE.Mesh(geometriaKresek(kreski, l, tlo ? 8 : 2.5), tlo ? matKresekTla : matKresek);
    if (tlo) linie.name = 'szkic-kreski-tla';
    linie.frustumCulled = false; // wstęgi rozszerzają się w shaderze
    linie.onBeforeRender = wysokoscObrazu;
    linie.renderOrder = 2;
    kreskiGrupa.add(linie);
    return linie;
  };
  dodajKreski(liniePerspektywy(los));

  // 3. szyldy w szkicu. Cały szkic: neony projektów świecą dalej,
  //    pozostałe rurki zostają słabym śladem swojego koloru. Wariant mieszany: w szkicu sam niebieski obrys (rama).
  const tusz = p0.tusz.clone().multiplyScalar(1.3);
  // szyld, który nie jest projektem: ślad koloru rurki zbliżony do tuszu (liczony od nowa przy zmianie motywu).
  // Na jasnym papierze ślad ściszony do 0,3 wychodził ciemnobrązowy z pomarańczu (czarna ramka 找換店), a z białego
  // szary jak papier (napis rozmyty w szarą plamę): tam kolor jak kredka, tego samego odcienia, a biel to tusz.
  const hslRurki = {};
  // O zmierzchu i o świcie na jasnej kartce (p.swiatlaNeonow > 0) szyld się zapala: pełny, jasny kolor rurki zamiast kredki
  // (uwaga koordynatora 15.12.2026: o 18:30 szyldy z lewej wyglądały jak w dzień), według p.swiatlaNeonow.
  const sladSzyldu = (wpis, p = paleta()) => {
    if (!p.jasnyPapier) return slad(wpis.oryg, 0.3).lerp(tusz, 0.4);
    wpis.oryg.getHSL(hslRurki, THREE.SRGBColorSpace);
    if (hslRurki.s < 0.25) return p.tusz.clone();
    const kredka = new THREE.Color().setHSL(hslRurki.h, 0.6, 0.45, THREE.SRGBColorSpace).lerp(p.tusz, 0.25);
    const sw = p.swiatlaNeonow ?? p.swiatla ?? 0;
    return sw > 0 ? kredka.lerp(new THREE.Color().setHSL(hslRurki.h, 0.95, 0.55, THREE.SRGBColorSpace), sw) : kredka;
  };
  const srodek = new THREE.Vector3();
  const wygaszone = new Set();
  const neonowe = new Set(); // materiały rurek: rządzi nimi migotanie (neony.js), nie maska
  const wygasSzyldy = (lista) => {
    for (const s of lista) {
      for (const { m } of s.userData.materialy) neonowe.add(m);
      if (wygaszone.has(s)) continue;
      if (caly) {
        wygaszone.add(s);
        const pt = paleta();
        s.userData.papier = pt.neony === 'kredka' ? pt.papier : null; // jak w ustawMotyw niżej
        s.userData.kartka = pt.jasnyPapier ? pt.papier : null;
        if (!s.userData.projekt) {
          for (const wpis of s.userData.materialy) {
            wpis.oryg = wpis.baza.clone();
            wpis.baza = sladSzyldu(wpis, pt);
          }
        } else if (neony) for (const m of dopasujNeon(s, pt)) neonowe.add(m); // neon projektu w stylu szkicu (neony-szkic.js)
        continue;
      }
      s.getWorldPosition(srodek);
      if (poleSzkicuJS(srodek) < 0.0) continue; // środek szyldu za średnią granicą farby: gaśnie w całości
      const maRame = s.children.some((c) => c.name.includes('ramka'));
      for (const c of s.children) {
        const wpis = s.userData.materialy.find((x) => x.m === c.material);
        if (wpis) wpis.baza = !maRame || c.name.includes('ramka') ? tusz.clone() : new THREE.Color(0, 0, 0);
      }
      wygaszone.add(s);
    }
  };

  // 4. przejście po scenie: nowe siatki dostają maskę i kontury (wołane też po doładowaniu otoczenia)
  // Rzeczy uliczne daleko od lamp nocą byłyby czarnymi plamami: w szkicu rysujemy je na papierze (podkład i kontur),
  // a w farbie dostają trochę własnego światła, jak na obrazie. Nawierzchnia, oznakowanie i rzeczy z własnym
  // świeceniem zostają bez zmian. Lampy zbierane raz: modele doładowane w tle nie mają świateł.
  const lampy = [];
  scena.updateMatrixWorld(true);
  scena.traverse((o) => { if (o.isPointLight || o.isSpotLight) lampy.push(o.getWorldPosition(new THREE.Vector3())); });
  const zDalaOdLamp = (p) => lampy.every((l) => l.distanceTo(p) > 12);
  const kula = new THREE.Sphere();
  const pudlo = new THREE.Box3();
  // Czy rzecz z ulicy ma dostać własne światło: bryła (nie płaska nawierzchnia ani pasy), z dala od lamp;
  // drobne wszędzie, średnie (murki skwerów) tylko poza rdzeniem.
  const doDoswietlenia = (o, drobna) => {
    if (!zUlicy(o)) return false;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    kula.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
    if (kula.radius > 12) return false;
    pudlo.setFromObject(o);
    if (pudlo.max.y - pudlo.min.y < 0.3) return false; // płaskie: pasy, zebry, krawężniki
    if (!drobna && wRdzeniu(kula.center)) return false;
    return zDalaOdLamp(kula.center);
  };
  const kopie = new Map(); // oryginał -> doświetlona kopia (wspólne materiały dają jedną kopię)
  const matPapier = new THREE.MeshBasicMaterial({ color: p0.papier.clone().multiplyScalar(1.15 + (1.04 - 1.15) * p0.papierDnia) });
  // Taksówka na papierze: kogut i światła (materiały bez oświetlenia, czyli świecące) zostają śladem koloru, a farba
  // (materiały z userData.taxiKolor z src/taksowki.js: czerwone nadwozie, srebrny dach, zielone naklejki, szyby) jak
  // lekki kolorowy tusz na papierze, z cieniowaniem z kolorów wierzchołków (zgłoszenie #42). Nocą kolor ściemniony
  // (taxiNoc) i lekko wtopiony w papier, pod progiem poświaty.
  const sladyTaksowki = new Map();
  // tekstura taksówki przyciemniona do szarości (noc) albo lekko przygaszona (jasny papier); światła jako ślad koloru
  const kolorTaksowki = (k) => {
    const m = k.userData.zrodlo, p = paleta();
    const farba = m.userData.taxiKolor;
    if (farba) {
      if (p.jasnyPapier) k.color.copy(matPapier.color).lerp(farba, m.userData.taxiSila ?? 0.5);
      else k.color.copy(farba).multiplyScalar(m.userData.taxiNoc ?? 0.4).lerp(p.papier, 0.2);
    } else if (m.map) k.color.copy(p.jasnyPapier ? new THREE.Color(0.55, 0.56, 0.6) : new THREE.Color(0.16, 0.17, 0.2));
    else k.color.copy(slad(m.color, p.jasnyPapier ? 0.5 : 0.22)).lerp(matPapier.color, 0.3);
  };
  const materialTaksowki = (m, kazdy = false) => {
    if (Array.isArray(m)) return m.map((x) => materialTaksowki(x, kazdy));
    if (!m || !(m.isMeshBasicMaterial || m.userData.taxiKolor || kazdy)) return matPapier;
    if (!sladyTaksowki.has(m)) {
      const k = new THREE.MeshBasicMaterial({ map: m.map, vertexColors: !!m.userData.taxiKolor });
      k.userData.zrodlo = m;
      kolorTaksowki(k);
      sladyTaksowki.set(m, k);
    }
    return sladyTaksowki.get(m);
  };
  const doswietl = (o) => {
    const podmien = (m) => {
      if (!m || !m.emissive || m.emissive.getHex() !== 0 || obcyKod.has(m) || (!przerobione.has(m) && m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile)) return m; // obcy kod w shaderze (np. okna z miasto.js): kopia by go zgubiła
      if (kopie.has(m)) return kopie.get(m);
      const k = m.clone(); // własna kopia: ten sam materiał może mieć rzecz stojąca przy lampie
      k.emissive.copy(m.color).multiplyScalar(0.28);
      // bardzo ciemne kolory (korony drzew) podciągnięte do widocznej jasności, z zachowaniem odcienia
      const jas = Math.max(k.emissive.r, k.emissive.g, k.emissive.b);
      if (jas > 0 && jas < 0.03) k.emissive.multiplyScalar(0.03 / jas);
      k.emissive.add(new THREE.Color(0.012, 0.014, 0.02));
      if (m.map) k.emissiveMap = m.map;
      kopie.set(m, k);
      return k;
    };
    o.material = Array.isArray(o.material) ? o.material.map(podmien) : podmien(o.material);
  };
  const obejrzane = new Set();
  // Kable z modelu (wydzielKable) i kable nad ulicą (ulica.js, 6a niżej): jeden kolor w motywie. Dzień: ciemny tusz
  // (jak dotąd kable ulicy); noc: tusz szkicu. Wcześniej kable ulicy w nocy zostawały prawie czarne (0x07070a), czyli
  // ciemne kreski na tle neonów (przegląd detali 12.12.2026, REDACT), a kable modelu miały kolor ciemnego papieru.
  const matKabli = new THREE.MeshBasicMaterial({ color: new THREE.Color(), fog: true });
  const kolorKabli = (p) => p.tusz.clone().lerp(p.kreska.clone().lerp(new THREE.Color(0, 0, 0), 0.4), dzienLinii(p.dzien)); // o zmierzchu jak kreski
  matKabli.color.copy(kolorKabli(p0));
  let kresek = 0;
  let poOdswiezeniu = null; // warstwa detali (4a): nowe modele otoczenia też dostają detal
  const wlasnyRysunek = (o) => { for (let x = o; x; x = x.parent) if (x.userData.kreskiSzkicu) return true; return false; };
  const odswiez = (lista = szyldy) => {
    wygasSzyldy(lista);
    scena.updateMatrixWorld(true);
    const noweKreski = [], noweKreskiTla = [];
    scena.traverse((o) => {
      // rysunek detali przypięty do rzeczy (taksówka, latarnia w ulica.js): odcinki w układzie obiektu, w świat raz
      if (o.userData.kreskiSzkicu && !obejrzane.has(o) && !osobno(o) && (o.userData.jedzie || o.userData.rysunekOsobno)) {
        // jadąca taksówka (src/jazda.js): rysunek w układzie auta, osobna siatka obok niej (shader kresek bierze
        // modelMatrix); jazda.js przestawia ją razem z autem (userData.kreskiJazdy), a samo auto ma tylko swoje części
        obejrzane.add(o);
        const lok = o.userData.kreskiSzkicu.map(([ax, ay, az, bx, by, bz, g = 0.016, j = 0.75]) => ({ a: new THREE.Vector3(ax, ay, az), b: new THREE.Vector3(bx, by, bz), grubosc: g, jasnosc: j, zawsze: 2 }));
        const linie = new THREE.Mesh(geometriaKresek(lok, los), matKresek);
        linie.name = 'kreski-jazdy';
        linie.userData.czescJazdy = true; // test_jazda.mjs: rysunek należy do auta
        linie.userData.bezOdbicia = true;
        linie.frustumCulled = false;
        linie.onBeforeRender = wysokoscObrazu;
        linie.renderOrder = 2;
        linie.raycast = () => {};
        obejrzane.add(linie);
        linie.position.copy(o.position);
        linie.rotation.copy(o.rotation);
        linie.visible = o.visible;
        o.parent.add(linie);
        o.userData.kreskiJazdy = linie;
        kresek += lok.length;
      }
      if (o.userData.kreskiSzkicu && !obejrzane.has(o) && !osobno(o)) {
        obejrzane.add(o);
        for (const [ax, ay, az, bx, by, bz, g = 0.016, j = 0.75] of o.userData.kreskiSzkicu) {
          noweKreski.push({ a: new THREE.Vector3(ax, ay, az).applyMatrix4(o.matrixWorld), b: new THREE.Vector3(bx, by, bz).applyMatrix4(o.matrixWorld), grubosc: g, jasnosc: j, zawsze: 2 });
        }
      }
      if (!o.isMesh || obejrzane.has(o)) return;
      obejrzane.add(o);
      if (osobno(o)) return;
      if (caly && o.name === 'parter' && o.userData.wypalony) { // w wariancie mieszanym kable w farbie zostają
        const k = wydzielKable(o, matKabli);
        if (k) {
          obejrzane.add(k);
          k.userData.bezOdbicia = true;
          o.add(k); // ten sam układ co parter
        }
      }
      // drobne rzeczy uliczne (drzewa, pachołki, słupki) w całości: namalowane albo narysowane na papierze,
      // bez odłamków na granicy (decyduje maska przy ziemi pod obiektem, z zapasem 0.12 na szum granicy:
      // na papier idą tylko rzeczy wyraźnie w szkicu)
      if (drobnaUliczna(o)) {
        o.getWorldPosition(srodek);
        srodek.y = 0;
        if (!wRdzeniu(srodek) && poleSzkicuJS(srodek) >= 0.12) {
          // sladKoloru (naklejki na latarni z ulica.js): ślad koloru jak taksówka, z każdego materiału, nie tylko świecącego
          o.material = wTaksowce(o) || o.userData.sladKoloru ? materialTaksowki(o.material, !!o.userData.sladKoloru) : matPapier;
          // rzecz z własnym rysunkiem (taksówka, latarnia): bez konturów z EdgesGeometry, które przy wielu
          // zaokrąglonych częściach kosztują przy wczytaniu, a rysunek i tak jest dokładniejszy
          if (!wlasnyRysunek(o)) noweKreski.push(...konturyBryly(o, los, { zawsze: 1, minDl: 0.25 }));
        } else if (doDoswietlenia(o, true)) doswietl(o);
        return;
      }
      if (!caly && doDoswietlenia(o, false)) doswietl(o);
      const materialy = Array.isArray(o.material) ? o.material : [o.material];
      const doPrzerobki = materialy.filter((m) => doSzkicu(m) && !neonowe.has(m));
      if (!doPrzerobki.length) return;
      const tlo = /^budynki-/.test(o.name); // bryły tła z miasto.js
      if (tlo) doPrzerobki.forEach((m) => (m.userData.szkicTlo = true));
      // modele otoczenia (ne, se, pn, zach) są bez normalnych (mniejsze pliki, blender/skrypty/eksport.py), a szkic
      // po normalnej wybiera kierunek kresek na ścianie i odróżnia dachy: bez niej ściany zwrócone na wschód i zachód
      // miały poziome smugi. Normalna liczona w shaderze z płaszczyzny trójkąta (computeVertexNormals po Draco
      // uśredniał ją przez narożniki brył i okna przeskakiwały w środku ściany). Flaga leży na materiale: materiały
      // każdego .glb są jego własne, a modele otoczenia są w całości bez normalnych, więc nie miesza się to z siatkami
      // z normalnymi; flagę trzeba ustawić przed pierwszym przerob (później nie zmieni już programu).
      if (!o.geometry.attributes.normal) doPrzerobki.forEach((m) => (m.userData.szkicPlaska = true));
      // kreskowanie strony cienia tylko na ścianach budynków z warstwą detali (flaga przed pierwszym przerob)
      if (caly && (SCIANY_DETALI.includes(o.name) || o.userData.scianaDetali)) {
        doPrzerobki.forEach((m) => (m.userData.szkicCien = true));
        mapaDetali.dodajSciany(o); // koniec i góra fasady dla kreskowania cienia (kanały B i A mapy)
      }
      doPrzerobki.forEach(przerob);
      if (tlo) {
        noweKreskiTla.push(...konturyTla(o, los));
        return;
      }
      // kontury tylko dla brył, nie dla powtarzanych drobiazgów i nie dla płaszczyzny ziemi (900 m)
      if (o.isInstancedMesh || !o.geometry.attributes.position) return;
      o.geometry.computeBoundingSphere();
      const r = o.geometry.boundingSphere.radius;
      if (r < 1 || r > 200 || wlasnyRysunek(o)) return;
      noweKreski.push(...konturyBryly(o, los));
    });
    kresek += noweKreski.length + noweKreskiTla.length;
    dodajKreski(noweKreski);
    dodajKreski(noweKreskiTla, true);
    poOdswiezeniu?.();
  };
  odswiez(szyldy);

  // 4a. warstwa detali (src/detale.js): gęste kreski z kształtu fasad i bryły na papierze. Narożnik startowy od razu
  //     (pierwszy obraz), reszta makiety (Rozlewanie) po pierwszej klatce, po kilka ms na raz, najbliższe fasady
  //     najpierw; otoczenie doładowane w tle dostaje detal w odswiez. detale.gotowe: wszystko narysowane.
  const t0Detali = performance.now();
  const detale = caly ? zbudujDetale(scena, losowe(20261213)) : null;
  let rozlew = null, wToku = false, przyjmij = null;
  if (detale) {
    const t1Detali = performance.now();
    const grupa = new THREE.Group();
    grupa.name = 'szkic-detale';
    grupa.userData.bezOdbicia = true;
    detale.obiekty = [grupa];
    scena.add(grupa);
    // paczka kresek i brył na papierze: jedna wstęga kresek i jedna siatka brył (po dwa wywołania rysowania)
    const losKresekDetali = losowe(20261227); // własny los: kolejność paczek nie zmienia drżenia innych kresek
    przyjmij = ({ kreski, siatka, odcinki }, narozniki = false) => {
      if (siatka) {
        siatka.material = matPapier;
        grupa.add(siatka);
      }
      const k = dodajKreski(kreski, false, losKresekDetali);
      if (k) {
        k.name = 'szkic-kreski-detale';
        detale.obiekty.push(k);
      }
      kresek += kreski.length;
      mapaDetali.dodaj(odcinki);
      if (narozniki) return;
      detale.ile.kreski += kreski.length;
      detale.odcinki.push(...odcinki);
    };
    przyjmij(detale, true);
    detale.ile.ms = { budowa: Math.round(t1Detali - t0Detali), kreski: Math.round(performance.now() - t1Detali) };
    rozlew = new Rozlewanie(scena, losowe(20261226), detale.ile, detale.fasady);
    const t0Rozlania = { start: 0, praca: 0, paczki: 0 };
    const pracuj = () => {
      const t = performance.now();
      if (!t0Rozlania.start) t0Rozlania.start = t;
      const paczka = rozlew.krok(detale.budzetMs || BUDZET_DETALI_MS);
      if (paczka) {
        const t2 = performance.now();
        przyjmij(paczka);
        t0Rozlania.paczki += performance.now() - t2;
      }
      t0Rozlania.praca += performance.now() - t;
      if (rozlew.czeka) return void setTimeout(pracuj, 0);
      wToku = false;
      detale.gotowe = rozlew.gotowe;
      if (detale.gotowe) { rozlew.zwolnij(); poOdswiezeniu = null; } // wszystkie modele są: nic już nie dojdzie
      detale.ile.ms.rozlanie = { praca: Math.round(t0Rozlania.praca), calosc: Math.round(performance.now() - t0Rozlania.start), ...Object.fromEntries(Object.entries(rozlew.czasy).map(([k, v]) => [k, Math.round(v)])), paczki: Math.round(t0Rozlania.paczki) };
    };
    detale.gotowe = false;
    detale.dalej = () => {
      if (detale.gotowe) return;
      rozlew.dodajModele();
      if (wToku || !rozlew.czeka) return;
      wToku = true;
      setTimeout(pracuj, 0); // po bieżącym zadaniu: pierwsza klatka (main.js) jest już narysowana
    };
    detale.dalej();
    poOdswiezeniu = detale.dalej;
  }

  // 5. odbicia w mokrym asfalcie gasną w szkicu (papier nie odbija neonów). Cały szkic: lustro wyłączone,
  //    bo nic by nie odbiło, a drugi przebieg sceny kosztuje.
  const lustro = scena.getObjectByName('odbicia');
  if (lustro && caly) lustro.visible = false;
  else if (lustro) {
    const m = lustro.material;
    Object.assign(m.uniforms, wspolne);
    m.fragmentShader = GLSL_MASKA + m.fragmentShader.replace(
      /gl_FragColor = vec4\(odb \* ([^;]*), 1\.0\);/,
      'float suchy, t;\n        float szM = maskaSzkicu(vec3(vPoz.x, 0.0, vPoz.y), suchy, t);\n        gl_FragColor = vec4(odb * $1 * (1.0 - szM), 1.0);',
    );
    m.needsUpdate = true;
  }

  // 5a. minibus (ulica.js): w całym szkicu tylko taksówki (decyzja właściciela 11.12.2026); na papierze wychodził
  //     jak pusta skrzynia na środku Portland Street. W ?szkic=0 zostaje.
  const minibus = scena.getObjectByName('minibus');
  if (minibus && caly) minibus.visible = false;

  // 5b. niebo: różowa łuna miasta przy horyzoncie w wąskich wylotach ulic wyglądała jak płaska ściana bez szkicu;
  //     w całym szkicu łuna ma ton podkładu
  //     (kolory nieba z palety motywu, ustawiane w ustawMotyw niżej)
  const niebo = caly ? scena.getObjectByName('niebo') : null;

  // 6. trzech przechodniów. Cały szkic: papier z obrysem (odwrócona, lekko pogrubiona bryła w kolorze kreski),
  //    który rusza się razem z rękami i nogami; kontury z kresek są nieruchome, więc tu się nie nadają.
  const przechodnie = dodajPrzechodniow(scena);
  let matObrys = null;
  // detale ubrania i rzeczy (kołnierz, zamek, mankiety, pasek torby, kubek): tusz w kolorze obrysu
  const matTuszPrzechodniow = new THREE.MeshBasicMaterial({ color: p0.kreska.clone().multiplyScalar(0.75) });
  if (caly) {
    matObrys = new THREE.MeshBasicMaterial({ color: p0.kreska.clone().multiplyScalar(0.75), side: THREE.BackSide });
    matObrys.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normal * 0.012;');
    };
    const siatki = [];
    przechodnie.traverse((o) => { if (o.isMesh) siatki.push(o); });
    for (const o of siatki) {
      if (o.userData.tusz) { o.material = matTuszPrzechodniow; continue; }
      o.material = matPapier;
      o.add(new THREE.Mesh(o.geometry, matObrys));
    }
  }

  // 6a. kable nad ulicą (ulica.js, linie): kolor kabli w motywie (kolorKabli wyżej)
  const kable = new Set(); // materiały linii kabli
  scena.traverse((o) => { if (o.isLine && o.material?.isLineBasicMaterial && !osobno(o)) kable.add(o.material); });

  // 7. motyw (motyw.js): wszystkie kolory szkicu na raz, także przy zmianie pory dnia bez przeładowania (o zmierzchu
  //    i o świcie paleta ma własne barwy kartki i nieba, p.papierDnia; neony według p.swiatlaNeonow)
  const ustawMotyw = (p) => {
    for (const m of kable) m.color.copy(kolorKabli(p));
    uPapier.value.copy(p.papier);
    matKabli.color.copy(kolorKabli(p));
    uTusz.value.copy(p.tusz);
    matKresek.uniforms.uKolor.value.copy(p.kreska);
    matKresek.uniforms.uCienAut.value = 1 - (p.swiatla ?? 0); // cień taksówek gaśnie, gdy zapalają się witryny
    tusz.copy(p.tusz).multiplyScalar(1.3);
    matPapier.color.copy(p.papier).multiplyScalar(1.15 + (1.04 - 1.15) * p.papierDnia);
    for (const k of sladyTaksowki.values()) kolorTaksowki(k);
    if (matObrys) matObrys.color.copy(p.kreska).multiplyScalar(0.75);
    matTuszPrzechodniow.color.copy(p.kreska).multiplyScalar(0.75);
    for (const s of wygaszone) {
      // migotanie (neony.js): papier = neony zgaszone (dzień, bez ruchu); kartka = jasna kartka, ku której przygasa
      // zapalony neon o zmierzchu i o świcie (zamiast czernieć przy zapłonie i przysiadaniu)
      s.userData.papier = p.neony === 'kredka' ? p.papier : null;
      s.userData.kartka = p.jasnyPapier ? p.papier : null;
      if (!s.userData.projekt) for (const wpis of s.userData.materialy) wpis.baza = sladSzyldu(wpis, p);
      else if (s.userData.neonSzkic) ustawMotywNeonu(s, p);
    }
    if (scena.fog) scena.fog.color.copy(p.mgla);
    if (niebo) {
      const u = niebo.material.uniforms;
      u.uGora.value.copy(p.niebo.gora);
      u.uDol.value.copy(p.niebo.dol);
      u.uZiarno.value = p.niebo.ziarno;
      u.uKreski.value = p.niebo.kreski;
      u.uKolorKresek.value.copy(p.niebo.kolorKresek);
    }
  };
  ustawMotyw(p0);

  // jedna taksówka jedzie (zgłoszenie #54), dodawana po pierwszym obrazie (main.js), rysunek w odswiez (wyżej)
  const dodajJazde = caly ? () => dodajJadacaTaksowke(scena) : null;
  // rysunek budynków z brył CSDI (src/budynki.js), dokładany w drugiej fali: paczki jak z warstwy detali
  const dodajDetale = detale ? (paczki) => { for (const p of paczki) przyjmij(p, true); } : null;
  // kontury tła dla siatki dodanej po pierwszym szkicu (rzeczy na dachach brył daleko, src/miasto.js haszujTlo);
  // własny los, żeby kontury reszty (także otoczenia z drugiej fali) zostały takie same
  const losKonturow = losowe(20261230);
  const dodajKonturyTla = (siatka) => { const k = konturyTla(siatka, losKonturow); kresek += k.length; dodajKreski(k, true, losKonturow); return k.length; };
  return { kreska: WARIANT_KRESKI, dodajDetale, dodajKonturyTla, mapaDetali, swiatloSzkicu: uSwiatlo, kreski: kreskiGrupa, przechodnie, odswiez, dodajJazde, ileKresek: () => kresek, wygaszoneSzyldy: wygaszone, uniformy: wspolne, ustawMotyw, detale, przechodnieTusz: matTuszPrzechodniow };
}
