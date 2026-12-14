# Studietimer

Een lichte studietimer met een zwevend venster dat altijd bovenop je andere vensters blijft.
Het is een **web-app die je in Microsoft Edge installeert**: vanilla TypeScript en gewone CSS, zonder framework en zonder libraries.
De hele app weegt ongeveer 55 kB.
Na de installatie werkt hij volledig offline. Je gegevens blijven lokaal in Edge op je computer. Geen account, geen telemetrie.
Alleen als je zelf een vriendengroep maakt of ermee meedoet, gaan er enkele getallen online (zie 4b).

> **Waarom geen Tauri-installer?** Op Windows 11 met **Smart App Control** worden zelfgebouwde, niet-ondertekende programma's geblokkeerd.
> Een web-app in Edge (dat door Microsoft ondertekend is) heeft daar geen last van. Er hoeft ook niets van Rust of Visual Studio geïnstalleerd te zijn.

## Wat zit erin?

- **Zwevend venster** (knop *Zwevend* of `C`): een klein venster met enkel de tijd en een dunne voortgangsring. Het blijft altijd bovenaan, ook boven andere programma's. Edge onthoudt de plaats, de app onthoudt de grootte.
- **Hoofdvenster** met knoppen, advies, statistieken en instellingen.
- **Sneltoetsen**: `Spatie` = start/pauze, `Esc` = stop, `C` = zwevend venster openen/sluiten.
- **Taakbalk**: de resterende tijd staat in de venstertitel, en de resterende minuten als getal op het app-icoon.
- **Melding + zacht geluid** aan het einde van een blok of pauze. Het volume is instelbaar en er is een stille modus.
- **Vakken** kiezen en zelf toevoegen, een **taakje per blok** en een **focusscore** (1–5) na elk blok.
- **Slimme adviezen** (op regels gebaseerd) voor de duur van blokken en pauzes, met 33 pauzetips en een box-breathing-oefening.
- **Dagdoel**, **statistieken** (SVG-grafiekjes), een **streak**, **thema's** (licht/donker + accentkleuren), **CSV-export** en een **back-up**.
- **Rangen** en een optioneel **online leaderbord** met vriendengroepen.

---

## 1. Eenmalig: Node.js installeren

Node.js heb je alleen nodig om de app te bouwen en te testen. De app zelf draait in Edge.

```powershell
winget install OpenJS.NodeJS.LTS
```

Sluit PowerShell daarna en open het opnieuw. Ga dan in de projectmap staan:

```powershell
npm install
```

Dat installeert drie ontwikkeltools (TypeScript, Vite en Vitest) in `node_modules`. In de app zelf komt geen enkele externe library.

## 2. De app installeren in Edge

```powershell
npm start
```

Dat bouwt de app en opent hem op http://localhost:4173 in je standaardbrowser. Open dat adres in **Microsoft Edge** als je standaardbrowser een andere is.

1. Klik in de adresbalk op het icoon **App beschikbaar / Installeren** (of kies *menu ⋯ → Apps → Deze site als app installeren*).
2. Klik op **Installeren**. Studietimer krijgt een eigen venster en verschijnt in het Startmenu. Je kan hem ook aan de taakbalk vastmaken.
3. Klik één keer op **Start**. Edge vraagt dan of de app meldingen mag tonen: kies **Toestaan**.
4. Stop de server met `Ctrl+C` in PowerShell. **De app blijft werken**, ook zonder internet. Hij heeft alle bestanden lokaal bewaard.

Open de app voortaan gewoon via het Startmenu of de taakbalk.

> Belangrijk: open hem altijd via **hetzelfde adres** (`http://localhost:4173`). Edge koppelt je gegevens aan dat adres.

### Een update installeren

Heb je iets aangepast (bv. in `src/config.ts`)? Draai dan opnieuw `npm start` en open de app één keer terwijl de server draait.
Sluit de app en open hem nog eens: dan heb je de nieuwe versie. Daarna mag de server weer uit.

### Online zetten met GitHub Pages (gratis, nodig om te delen met vrienden)

GitHub bouwt de app zelf met de workflow in `.github/workflows/pages.yml`. Je hebt geen Git op je computer nodig.

1. Maak een gratis account op [github.com](https://github.com) als je er nog geen hebt.
2. Klik rechtsboven op **+ → New repository**. Geef hem de naam `studietimer`, kies **Public** (Pages is gratis voor publieke repositories) en klik op **Create repository**.
3. Klik op de link **uploading an existing file**. Sleep **de inhoud** van de map `voor-github` naar het venster, dus niet de map zelf, en klik op **Commit changes**.
   Controleer daarna of de map `.github` er tussen staat. Staat hij er niet, sleep die map dan apart.
4. Ga naar **Settings → Pages** en kies bij *Source* voor **GitHub Actions**.
5. Ga naar **Actions**. Klik op de workflow **GitHub Pages** en dan op **Run workflow** (of wacht tot hij vanzelf start). Na 1–2 minuten staat er een groen vinkje.
6. Je app staat nu op `https://<jouw-gebruikersnaam>.github.io/studietimer/`. Open dat adres in Edge en installeer de app zoals hierboven.

**Leaderbord koppelen:** ga naar **Settings → Secrets and variables → Actions → tabblad Variables → New repository variable** en maak er twee aan:
`VITE_SUPABASE_URL` en `VITE_SUPABASE_KEY` (de anon/publishable key, zie 4b). Klik daarna in **Actions** opnieuw op **Run workflow**.

**Later iets aanpassen:** open het bestand op github.com, klik op het potloodje, pas aan en kies *Commit changes*. GitHub bouwt en publiceert dan automatisch opnieuw.
De geïnstalleerde app neemt de nieuwe versie over na twee keer opnieuw openen.

**Je gegevens meenemen:** de online versie heeft een eigen opslag, los van `localhost`. Kies in de oude app **Instellingen → Back-up maken**
en in de nieuwe **Back-up terugzetten**. Daarna mag je de oude app verwijderen.

## 3. Ontwikkelen en testen

| Commando | Wat |
|---|---|
| `npm run dev` | ontwikkelserver met live herladen op http://localhost:1420 (zonder offline-modus) |
| `npm test` | unit tests (timer, adviesregels, statistieken, CSV) |
| `npm run build` | typecheck + productiebuild in `dist/` |
| `npm run serve` | de build serveren op http://localhost:4173 |
| `npm start` | build + serve |

De tests staan in `tests/`:

| Bestand | Wat |
|---|---|
| `timer.test.ts` | timer met tijdstempels: pauzeren, slaapstand, een klok die terugspringt, opmaak |
| `advice.test.ts` | alle adviesregels voor studie en pauze, plus de tips |
| `stats.test.ts` | statistieken, streak, dagdoel, CSV-export |
| `social.test.ts` | rangen, score, leaderbord-volgorde, groepscodes |
| `online.test.ts` | verzoeken naar Supabase (met een nagebootste server): login, token vernieuwen, foutmeldingen |

## 4. Je gegevens

- Ze staan in de lokale opslag van Edge voor `http://localhost:4173`, alleen op deze computer.
- **Instellingen → Back-up maken** downloadt alles als één JSON-bestand. Met **Back-up terugzetten** zet je het terug, ook op een andere computer.
- Let op: als je in Edge *Browsegegevens wissen → Cookies en andere sitegegevens* kiest, ben je je geschiedenis kwijt. Maak dus af en toe een back-up.
- **Exporteer naar CSV** geeft je sessiegeschiedenis als een Excel-vriendelijk bestand (puntkomma's en decimale komma's).

## 4b. Rangen en online leaderbord met vrienden

Het tabblad **Vrienden** toont altijd je **rang**. Die hangt af van je totale studietijd, werkt offline en de grenzen staan in `CONFIG.ranks`:

| Rang | vanaf |
|---|---|
| Starter | 0 u |
| Leerling | 5 u |
| Volhouder | 20 u |
| Blokbeest | 50 u |
| Kenner | 100 u |
| Meester | 200 u |
| Examenkoning | 400 u |

Het **leaderbord** is optioneel en heeft een gratis online database nodig (Supabase). Zolang je die niet instelt, stuurt de app niets naar het internet.

**Wat er online komt** (alleen zichtbaar voor leden van je groep): je bijnaam, je studietijd en je aantal blokken deze week, je totale studietijd en je reeks.
Je vakken, taken, focusscores en tijdstippen komen er niet op, en je e-mailadres ook niet. Iedereen krijgt een anoniem account, zonder e-mail of wachtwoord.

### Eenmalig instellen (± 10 minuten)

1. Maak een gratis account op [supabase.com](https://supabase.com) en klik op **New project**. Kies als regio bv. *Frankfurt* (EU).
   Het databasewachtwoord dat Supabase vraagt, heeft de app niet nodig. Bewaar het wel veilig.
2. Ga naar **SQL Editor → New query**, plak de volledige inhoud van [`supabase/schema.sql`](supabase/schema.sql) en klik op **Run**.
   Dat maakt de tabellen en de beveiligingsregels: je ziet alleen groepen waar je lid van bent en je kan alleen je eigen score aanpassen.
3. Ga naar **Authentication → Sign In / Providers** en zet **Allow anonymous sign-ins** aan. Klik op **Save**.
4. Ga naar **Project Settings → API** en kopieer:
   - de **Project URL** (`https://….supabase.co`);
   - de **anon / publishable key**. Die sleutel is bedoeld om publiek in een app te staan.
     Gebruik **nooit** de *service_role / secret key*.
5. Kopieer `.env.example` naar `.env` en vul beide waarden in. Vul ze anders rechtstreeks in bij `online` in `src/config.ts`.
6. Bouw opnieuw met `npm start` en werk de app bij (zie "Een update installeren").

### Vrienden laten meedoen

Je vrienden kunnen niet aan `localhost` op jouw computer. Zet de app daarom online, bijvoorbeeld op GitHub Pages (zie hierboven), met je `.env` ingevuld bij het bouwen.
Iedereen installeert de app dan vanaf dat adres.

- Jij: **Vrienden → bijnaam → Groep maken**. Daarna kopieert **Uitnodiging kopiëren** een tekst met de groepscode (en de link) die je via WhatsApp kan sturen.
- Je vriend: **Vrienden → bijnaam → code invullen → Meedoen**.

Je score wordt automatisch doorgestuurd na elk blok, bij het openen van de app en bij het openen van het tabblad. Er is geen polling op de achtergrond.
Het bord rangschikt op **totale studietijd**: die telt altijd op en reset nooit. Onder elke naam staat ook hoeveel er deze week (vanaf maandag 00:00) bijkwam; bij gelijke totaaltijd wint wie deze week meer deed.

**Goed om te weten**
- Een gratis Supabase-project wordt gepauzeerd na een week zonder gebruik. Klik dan in het dashboard op **Restore**.
- Je anonieme account zit in Edge op deze computer. Wis je de sitegegevens, dan krijg je een nieuw account: doe dan opnieuw mee met de code.
- Valsspelen kan, want de app vertrouwt de cijfers van elke speler. Het is een vriendenbord, geen wedstrijd met prijzen.

---

## 5. De adviesregels (en hoe je ze aanpast)

**Alle getallen staan in [`src/config.ts`](src/config.ts).** De logica staat in [`src/core/advice.ts`](src/core/advice.ts).
Pas je een getal aan, draai dan `npm test`. Sommige tests verwachten de standaardwaarden; pas die mee aan als je bewust iets wijzigt.
Installeer daarna de update zoals hierboven beschreven.

### Advies voor de studieduur — `adviseStudy()`

Voor elke start toont de app: *"Advies: 30 min. Je laatste 3 sessies had je een hoge focus."*
Je kan de duur altijd zelf aanpassen met − / + of door een getal in te typen. Met *Advies gebruiken* ga je terug naar het advies.

1. **Basis** = de geplande duur van je vorige blok. Zonder geschiedenis: `study.defaultMin` (25).
2. **Korter** (`− study.stepMin`, maar nooit onder `study.minMin` = 15) als je **vorige** blok:
   - een focus ≤ `study.lowFocus` (2) kreeg, **of**
   - **vroeg gestopt** werd: gestopt (Esc of Stop) vóór `study.earlyStopRatio` (80%) van de geplande tijd.
3. **Langer** (`+ study.stepMin`, maar nooit boven `study.maxMin` = 50) als de **gemiddelde focus van je laatste `study.focusWindow` (3) beoordeelde blokken** ≥ `study.highFocus` (4) is.
4. **Laat op de avond**: tussen `study.lateHour` (22u) en `study.lateUntilHour` (5u) is het advies maximaal `study.lateMaxMin` (20).

Regel 2 gaat voor regel 3. Regel 4 wordt altijd als laatste toegepast.

**Focusvraag**: na elk blok vraagt de app *"Hoe was je focus? 1–5"* (één klik). Had je een taakje ingevuld, dan vink je ook af of het gelukt is.
Blokken korter dan `record.minSeconds` (60 s) worden niet bewaard, omdat ze waarschijnlijk per ongeluk gestart werden.

### Advies voor de pauze — `adviseBreak()`

Na een blok (dat afloopt of dat je overslaat) start de pauze automatisch. Na **Stop** start er geen pauze.

1. **Korte pauze**: `breaks.shortMin` (5 min), aangepast aan de duur van het vorige blok:
   **± 1 min per `breaks.studyMinPerBreakMin` (5) min** t.o.v. het standaardblok van 25 min.
   Dus 25 → 5 min, 35 → 7 min, 50 → 10 min, 15 → 3 min. Begrensd tussen `shortMinMin` en `shortMaxMin`.
2. **Lange pauze** na `breaks.longEvery` (4) volwaardige blokken (niet vroeg gestopt) sinds de laatste lange pauze van vandaag:
   `breaks.longMin` (15) met dezelfde aanpassing, begrensd tussen `longMinMin` (15) en `longMaxMin` (25).
3. **Maaltijd**: heb je vandaag al `day.mealAfterMin` (180 min = 3 u) gestudeerd en nog geen maaltijdpauze genomen,
   dan stelt de app een maaltijdpauze van `breaks.mealMin` (30 min) voor. Die telt ook als lange pauze.
4. **Stoppen**: vanaf `day.stopAfterMin` (360 min = 6 u) zegt de app vriendelijk dat het tijd is om te stoppen.

**Pauzetips**: bij elke pauze toont de app één willekeurige tip uit `CONFIG.tips` (nooit twee keer na elkaar dezelfde).
De categorieën zijn beweging, ogen, drinken & snack, frisse lucht en ademhaling. Voeg gerust tips toe: elke tip heeft een unieke `id`, een `cat` en een `text`.
Bij een ademhalingstip (en altijd via de link) kan je een **box breathing**-oefening van 1 minuut starten: 4 rondes van 4 × 4 seconden (`breaks.breathingRounds`, `breaks.breathingStepSeconds`).

**Pauze-lock** (optioneel, in Instellingen): tijdens de pauze is *Verder studeren* de eerste `breaks.lockSeconds` (60) seconden grijs.

### Wat telt als "blok" in de statistieken?

Een studiesessie die niet vroeg gestopt werd. De studie**tijd** telt wel alle sessies mee.
De **streak** is het aantal dagen na elkaar met minstens één studiesessie. Heb je vandaag nog niet gestudeerd, dan telt de reeks vanaf gisteren.

---

## 6. Efficiëntie: hoe het licht blijft

- **Timer met tijdstempels**: de app bewaart alleen wanneer het blok startte en hoeveel tijd er al verstreken was, en berekent de rest telkens uit `Date.now()`. Er loopt dus niets uit, ook niet na slaapstand of als het venster verborgen is. Zelfs het sluiten van de app overleeft hij.
- **Verversen**: één `setTimeout` die precies afgaat wanneer de getoonde seconde verandert, en alleen als er een venster zichtbaar is én de timer loopt. Is het zwevende venster open, dan loopt de klok in dát venster, zodat hij ook doorloopt als het hoofdvenster geminimaliseerd is.
- **Einde van een blok**: een kleine Web Worker. Browsers remmen timers in verborgen vensters sterk af (tot 1x per minuut), maar timers in een worker niet. De melding komt dus op tijd.
- **Verborgen**: titel en badge worden maar elke 30 s bijgewerkt.
- **Geen oneindige animaties**: in rust doet de app niets.
- **Geluid**: een belletje gemaakt met WebAudio, zonder audiobestand. De AudioContext wordt na het afspelen meteen gepauzeerd.

## 7. Projectstructuur

```
studietimer/
├─ index.html
├─ public/
│  ├─ manifest.webmanifest   maakt de app installeerbaar
│  ├─ sw.js                  service worker: offline-modus + klik op melding
│  └─ icons/
├─ src/
│  ├─ main.ts                opstart
│  ├─ app.ts                 controller: acties, sneltoetsen, verversen
│  ├─ config.ts              ALLE instelbare getallen + pauzetips
│  ├─ state.ts               opslagformaat + standaardwaarden
│  ├─ core/                  pure logica (100% testbaar)
│  │  ├─ timer.ts            timer met tijdstempels
│  │  ├─ advice.ts           adviesregels
│  │  ├─ stats.ts            statistieken, streak, dagdoel
│  │  ├─ csv.ts              export
│  │  ├─ format.ts           opmaak van tijd/getallen
│  │  └─ types.ts
│  ├─ services/              alles wat met de browser/het systeem praat
│  │  ├─ storage.ts          lokale opslag
│  │  ├─ notify.ts           melding + geluid
│  │  ├─ alarm.ts + alarm.worker.ts   eind-alarm in een worker
│  │  ├─ pip.ts              zwevend venster (Document Picture-in-Picture)
│  │  ├─ status.ts           venstertitel + badge op het taakbalkicoon
│  │  └─ pwa.ts              service worker + offline-bestanden
│  ├─ ui/                    HTML-templates + SVG-grafiekjes
│  └─ styles/base.css        thema's (licht/donker + accentkleuren)
└─ tests/
```

## 8. Goed om te weten

- **Het zwevende venster** werkt in Edge en Chrome (versie 116+). Het heeft een smalle titelbalk van Edge. Daarmee versleep je het, en via de rand maak je het groter of kleiner. Sluit je het hoofdvenster, dan sluit het zwevende venster ook.
- **Geen systeemvak-icoon en geen globale sneltoets**: dat kan een web-app niet. De resterende tijd zie je in de taakbalk (titel + badge) en in het zwevende venster.
- **Meldingen**: zijn ze per ongeluk geblokkeerd? Zet ze terug aan via *menu ⋯ van de app → App-instellingen → Meldingen* (of het slotje links van de adresbalk).
- **Geluid**: de melding van Windows is stil gezet; je hoort het belletje van de app, dat de volume-instelling en de stille modus volgt.
