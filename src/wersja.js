// Wersja plików strony (zgłoszenie #22): ten sam znacznik ?v= co w index.html (import map) dopisany do adresów modeli
// i danych, żeby przeglądarka nie łączyła nowych modułów ze starymi plikami zapamiętanymi wcześniej (GitHub Pages nie
// pozwala ustawić nagłówków). Wersję bierze z własnego adresu; wczytany bez ?v= (np. test-blender.html) nic nie dopisuje.
// Jak podbić wersję: README, „Wersja plików”.
const V = new URL(import.meta.url).searchParams.get('v');
export const zWersja = (adres) => (V ? `${adres}${adres.includes('?') ? '&' : '?'}v=${encodeURIComponent(V)}` : adres);
