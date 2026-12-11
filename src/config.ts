/**
 * ALLE instelbare getallen en teksten van de adviesregels staan hier.
 * Pas ze aan en herstart de app (of `npm run app:dev`). De tests gebruiken
 * dezelfde waarden, dus draai daarna `npm test` om te zien of alles klopt.
 */

export type TipCategory = 'beweging' | 'ogen' | 'voeding' | 'lucht' | 'adem';

export interface Tip {
  id: string;
  cat: TipCategory;
  text: string;
}

export const CONFIG = {
  /** Advies voor de studieduur (minuten) */
  study: {
    defaultMin: 25, // standaardblok als er nog geen geschiedenis is
    minMin: 15, // nooit korter adviseren dan dit
    maxMin: 50, // nooit langer adviseren dan dit
    stepMin: 5, // stapgrootte bij langer/korter
    highFocus: 4, // gemiddelde focus >= dit => langer
    lowFocus: 2, // focus van het vorige blok <= dit => korter
    focusWindow: 3, // aantal laatste beoordeelde blokken voor het gemiddelde
    earlyStopRatio: 0.8, // gestopt voor 80% van het blok = "vroeg gestopt"
    lateHour: 22, // vanaf dit uur...
    lateUntilHour: 5, // ...tot dit uur 's ochtends geldt het als "laat"
    lateMaxMin: 20, // maximale blokduur als het laat is
  },

  /** Advies voor de pauzeduur (minuten) */
  breaks: {
    shortMin: 5, // korte pauze na een standaardblok (study.defaultMin)
    shortMinMin: 3,
    shortMaxMin: 10,
    longMin: 15, // lange pauze na een standaardblok
    longMinMin: 15,
    longMaxMin: 25,
    longEvery: 4, // lange pauze na zoveel blokken
    studyMinPerBreakMin: 5, // ± 1 min pauze per 5 min studie t.o.v. het standaardblok
    mealMin: 30, // maaltijdpauze
    lockSeconds: 60, // pauze-lock: "Verder studeren" zolang grijs
    breathingRounds: 4, // box breathing: 4 rondes...
    breathingStepSeconds: 4, // ...van 4 stappen x 4 seconden = 64 s
  },

  /** Grenzen per dag (minuten totale studietijd) */
  day: {
    mealAfterMin: 180, // na 3 uur: maaltijd/lange pauze voorstellen
    stopAfterMin: 360, // na 6 uur: vriendelijk voorstellen om te stoppen
  },

  /** Grenzen voor een duur die je zelf intypt */
  manual: { minMin: 1, maxMin: 180, stepMin: 5 },

  /** Blokken korter dan dit worden niet bewaard (per ongeluk gestart) */
  record: { minSeconds: 60 },

  /** Startgrootte van het zwevende venster (pixels); daarna onthoudt de app je eigen grootte */
  window: {
    floating: { w: 200, h: 200 },
  },

  /**
   * Online leaderbord (Supabase). Leeg laten = de functie is uitgeschakeld.
   * Zie README, "Online leaderbord instellen". De anon/publishable key is
   * bedoeld om publiek te zijn; de beveiliging zit in supabase/schema.sql.
   */
  online: {
    // Invullen hier, of in een bestand .env (zie .env.example)
    supabaseUrl: (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '',
    supabaseKey: (import.meta.env.VITE_SUPABASE_KEY as string | undefined) ?? '',
    /** Niet vaker dan dit automatisch je score doorsturen */
    minSyncSeconds: 60,
    maxNicknameLength: 24,
    maxGroupNameLength: 40,
  },

  /** Rangen op basis van je totale studietijd (in uren) */
  ranks: [
    { hours: 0, name: 'Starter' },
    { hours: 5, name: 'Leerling' },
    { hours: 20, name: 'Volhouder' },
    { hours: 50, name: 'Blokbeest' },
    { hours: 100, name: 'Kenner' },
    { hours: 200, name: 'Meester' },
    { hours: 400, name: 'Examenkoning' },
  ],

  /** Standaardinstellingen bij de eerste start */
  defaults: {
    subjects: ['Anatomie', 'Chemie', 'Fysiologie'],
    volume: 0.5,
    goal: { type: 'blocks' as 'blocks' | 'hours', value: 8 },
    accent: 'blauw',
    breakLock: false,
  },

  accents: {
    blauw: '#4f7cff',
    groen: '#1f9d6a',
    paars: '#8b5cf6',
    oranje: '#e9781c',
    roze: '#e0528a',
  } as Record<string, string>,

  tipCategoryLabels: {
    beweging: 'Beweging',
    ogen: 'Ogen',
    voeding: 'Drinken & snack',
    lucht: 'Frisse lucht',
    adem: 'Ademhaling',
  } as Record<TipCategory, string>,

  /** Pauzetips: er wordt telkens willekeurig één gekozen (nooit twee keer na elkaar dezelfde). */
  tips: [
    // beweging
    { id: 'b1', cat: 'beweging', text: 'Sta op en strek je armen 20 seconden hoog boven je hoofd.' },
    { id: 'b2', cat: 'beweging', text: 'Rol je schouders 10 keer naar achter en 10 keer naar voor.' },
    { id: 'b3', cat: 'beweging', text: 'Kantel je hoofd rustig naar links en naar rechts, 15 seconden per kant. Zo maak je je nek los.' },
    { id: 'b4', cat: 'beweging', text: 'Doe 20 squats. Je benen en je bloedsomloop zullen je dankbaar zijn.' },
    { id: 'b5', cat: 'beweging', text: 'Loop de trap een keer op en af.' },
    { id: 'b6', cat: 'beweging', text: 'Buig voorover en probeer je tenen te raken. Hou 20 seconden vast, knieën licht gebogen mag.' },
    { id: 'b7', cat: 'beweging', text: 'Wandel 2 minuten rond in je kamer of in de gang.' },
    { id: 'b8', cat: 'beweging', text: 'Doe 10 push-ups tegen de muur of tegen je bureau.' },
    { id: 'b9', cat: 'beweging', text: 'Draai je polsen en enkels rustig rond, 10 keer in elke richting.' },
    { id: 'b10', cat: 'beweging', text: 'Zet je handen in je onderrug en leun 3 keer zacht achterover.' },
    { id: 'b11', cat: 'beweging', text: 'Sta 30 seconden op één been, daarna op het andere.' },
    // ogen
    { id: 'o1', cat: 'ogen', text: '20-20-20-regel: kijk 20 seconden naar iets op minstens 6 meter afstand.' },
    { id: 'o2', cat: 'ogen', text: 'Sluit je ogen een minuut en leg je warme handpalmen erover.' },
    { id: 'o3', cat: 'ogen', text: 'Knipper 20 keer bewust na elkaar. Achter een scherm knipper je veel te weinig.' },
    { id: 'o4', cat: 'ogen', text: 'Kijk door het raam naar het verste punt dat je ziet en tel rustig tot 20.' },
    { id: 'o5', cat: 'ogen', text: 'Teken met je ogen langzaam een grote liggende acht, zonder je hoofd te bewegen.' },
    { id: 'o6', cat: 'ogen', text: 'Leg ook je gsm weg: geef je ogen een echte schermpauze.' },
    // voeding
    { id: 'v1', cat: 'voeding', text: 'Drink een groot glas water.' },
    { id: 'v2', cat: 'voeding', text: 'Vul je drinkfles bij en zet ze binnen handbereik.' },
    { id: 'v3', cat: 'voeding', text: 'Eet een stuk fruit, bijvoorbeeld een appel of een banaan.' },
    { id: 'v4', cat: 'voeding', text: 'Neem een handjevol noten voor energie die lang meegaat.' },
    { id: 'v5', cat: 'voeding', text: 'Zet een kop thee en drink die rustig op, weg van je bureau.' },
    { id: 'v6', cat: 'voeding', text: 'Knabbel een paar stukjes rauwe groenten, zoals wortel of komkommer.' },
    { id: 'v7', cat: 'voeding', text: 'Een yoghurt met wat havervlokken houdt je verzadigd tot het volgende blok.' },
    // lucht
    { id: 'l1', cat: 'lucht', text: 'Zet een raam wijd open en adem een minuut frisse lucht in.' },
    { id: 'l2', cat: 'lucht', text: 'Stap even naar buiten, al is het maar tot aan de voordeur.' },
    { id: 'l3', cat: 'lucht', text: 'Wandel een korte toer rond het huis of rond de blok.' },
    { id: 'l4', cat: 'lucht', text: 'Ga even op het balkon of in de tuin staan en kijk naar de lucht.' },
    { id: 'l5', cat: 'lucht', text: 'Zet twee ramen tegenover elkaar open: met wat tocht ververs je de lucht snel.' },
    // adem
    { id: 'a1', cat: 'adem', text: 'Box breathing: 4 tellen in, 4 vasthouden, 4 uit, 4 vasthouden. Start de oefening hieronder.' },
    { id: 'a2', cat: 'adem', text: 'Doe één minuut box breathing om je hoofd leeg te maken.' },
    { id: 'a3', cat: 'adem', text: 'Adem 5 keer diep in door je neus en langzaam uit door je mond. Maak de uitademing langer dan de inademing.' },
    { id: 'a4', cat: 'adem', text: 'Stress voor een examen? Een minuut box breathing kalmeert je hartslag.' },
  ] as Tip[],
};

export type Config = typeof CONFIG;
