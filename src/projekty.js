// Opisy projektów pokazywane po kliknięciu neonu (strona jest po angielsku, komentarze po polsku).
// Tylko opisy: bez kodu i danych z repozytoriów. Bez długiego myślnika.

export const PROJEKTY = {
  fabryka: {
    tytul: 'Akitara',
    napisNeonu: 'AKITARA',
    podpisNeonu: 'STUDIO',
    krotko: 'Short vertical animated films made by AI agents. The only step done by hand is approving the finished film.',
    tresc: `
      <p>Akitara Studio makes short vertical animated films for YouTube Shorts, TikTok, Instagram and Facebook.
      The first channel explains foreign and international law in English.</p>
      <p>AI agents write the scripts, voice them and animate every film in code with Remotion. A person watches
      each finished film and approves it before it goes out: that is the only step done by hand.</p>
      <p>We run the studio as a team of two. Nothing is published yet; the first film is in the works.
      The code is in a private repository for now.</p>
      <ul class="tagi"><li>AI</li><li>Remotion</li><li>TypeScript</li><li>ElevenLabs</li></ul>
    `,
  },
  redact: {
    tytul: 'Redact',
    napisNeonu: 'REDACT',
    podpisNeonu: '',
    krotko: 'Offline pseudonymisation of legal documents before they go to AI',
    tresc: `
      <p>For lawyers who want to use AI on a document without sending anyone's personal data. Names, PESEL
      numbers, addresses and account numbers become placeholders like [PESEL].</p>
      <p>Green is replaced automatically, yellow waits for your decision, blue is public and stays. You paste
      the AI's answer back and restore the real data by hand, because only you know who is who.</p>
      <p>Everything stays on the computer, offline, on macOS and Windows.
      The code is in a private repository for now.</p>
      <ul class="tagi"><li>Python</li><li>spaCy</li><li>privacy</li><li>law</li><li>offline</li></ul>
    `,
  },
  drokmo: {
    tytul: 'Drokmo',
    napisNeonu: 'DROKMO',
    podpisNeonu: '& MUU',
    krotko: 'Drokmo by day, Muu by night · an AI assistant on the Mac desktop',
    tresc: `
      <p>An AI assistant that lives on the Mac desktop as a small voxel Tibetan macaque: she breathes, blinks,
      follows the cursor, walks around and eats. From 9 pm to 7 am Muu, a red-shanked douc, takes the night shift.</p>
      <p>Both can talk, see the screen, manage the calendar and email, check legal documents against statutes
      and case law, and put together a morning newspaper. Nothing outside the chat happens without a click.</p>
      <p>Speaks Polish only and runs only on my Mac. The code is in a private repository for now.</p>
      <ul class="tagi"><li>Swift</li><li>Python</li><li>Claude</li><li>macOS</li></ul>
    `,
  },
};
