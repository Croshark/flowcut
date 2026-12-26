# FLOWCUT PRO 0.26 — Reels Studio

[Otvoriť Flowcut](https://croshark.github.io/flowcut/) · Slovenský editor videa pre mobil a počítač. Pracuje lokálne v prehliadači. Zdrojové zábery zostávajú v zariadení.

Na mobile potiahni časovú os pod bielym kurzorom. Tlačidlá − a + menia mierku. Ťuknutím na pás vyberieš klip a príslušný nástroj. Ikona vľavo prepne stopu bez zmeny času. Hlasitosť hudby a pôvodného zvuku sa nastavuje pre každý klip samostatne. Pri projektovej hudbe sa na pôvodný zvuk uplatní aj spoločná hlasitosť videí.

## Rozpracované projekty

Flowcut ukladá potvrdené úpravy editora automaticky ako **Koncept**. Pred zatvorením počkaj na stav **Koncept uložený**. Pri odchode z upraveného projektu môžeš uložiť pomenovanú verziu, ponechať koncept alebo pokračovať v úpravách. Ručné uloženie nahradí uloženú verziu projektu a odstráni jeho pracovnú kópiu v jednej transakcii. V **Moje projekty** sú koncept aj posledná ručne uložená verzia označené časom.

Úložisko patrí konkrétnemu zariadeniu a prehliadaču. Vždy sa vráť cez ten istý prehliadač alebo ikonu aplikácie. Pri násilnom ukončení nemusí systém povoliť dialóg ani dokončenie posledného zápisu. Vymazanie dát stránky môže odstrániť všetky lokálne projekty. Originály a hotové MP4 si odlož zvlášť.

**Auto Reel** pod náhľadom ponúkne strih podľa pohybu, pri zvolenej skladbe skúsi odhad tempa. Dĺžky 15, 30, 45 a 60 sekúnd sú horné ciele. Pri režime Celý výber sa limit neuplatňuje. Skontroluj návrh a potvrď ho cez Použiť šablónu. Na mobile posúvaj klipy za úchyt ⠿, časovú os priblíž dvoma prstami alebo tlačidlami + a −.

## Prvý zostrih

1. Pridaj videá alebo fotografie. Pri parkoure nechaj pred odrazom a po dopade krátku rezervu.
2. V **Presnom strihu** posuň kurzor, nastav **Začiatok sem** a **Koniec sem**. **Ponechať výber** zanechá zelený úsek. **Vystrihnúť výber** ho odstráni a spojí zvyšok. Pre vnútorný výber sa dá spoj vopred prehrať. **Rozdeliť** použije iba pozíciu kurzora.
3. Vyber hudbu. V **Šablóny** vyskúšaj **Parkour Rush** na rýchle prechody, **Beat Drop** na strih podľa rytmu alebo **Afterglow** na teplý filmový vzhľad. Vyber jednotlivé zábery a posuň **Úsek v zábere** na chvíľu, ktorú chceš zachovať.
4. Pri strihu podľa BPM môžeš tempo zadať, vyťukať alebo odhadnúť zo skladby. Odhad analyzuje najviac 32 sekúnd od začiatku vybranej časti. Skontroluj rytmus v náhľade, najmä pri zmenách tempa a pri krátkych záberoch. Fotky sa môžu predĺžiť. Videá sa automaticky neslučkujú. Režim **Celý výber** zachová zdrojový rozsah, rýchlosť určí šablóna.
5. Stlač **Použiť šablónu**. V karte **Efekty** vieš zmeniť čas a intenzitu efektu. Pri Shockwave posuň stred vlny na miesto dopadu. Každý klip má jeden pohybový efekt, samostatný titulok a vstupný prechod.
6. Skontroluj zostrih **Od kurzora** alebo **Od začiatku**, ulož projekt a vyber **Export → Galéria, Súbory alebo Zdieľať**. Pre Instagram zvoľ **Export pre Reels · 1080p**. Tlačidlo **Exportovať video** použije tvoje nastavenia.

## Plynulý strih

- Samotné **Rozdeliť** ponechá nadväzujúce časti v jednom obrazovom a zvukovom toku, kým ich neupravíš samostatne. Pre spoj bez prechodového efektu vyber **Ostrý strih**. Zvolené prechody zo šablón zostávajú aktívne.
- Ak chceš odstrániť časť pohybu, v **Presnom strihu** označ začiatok a koniec vnútri záberu. **Prehrať spoj** ukáže sekundu pred a po vystrihnutí, ak je k dispozícii. **Doladiť spoj** porovná jas a zmenu pohybu na susedných snímkach a pri lepšej zhode posunie obe značky najviac o 0,1 s v čase projektu. Dĺžka zostáva rovnaká. Skontroluj náhľad a potvrď cez **Vystrihnúť výber** alebo použi **Vrátiť značky**.
- Pri skoku v pôvodnom zvuku sa hlasitosť na hranách upravuje počas najviac 3 ms. Súvislá hudba pokračuje bez reštartu. Náhľad si pripravuje snímky vopred a podľa veľkosti obrazovky zníži pracovné rozlíšenie. Na presné uloženie vyber **PRO**. Snímky exportuje vo zvolenom rozlíšení aj vtedy, keď zariadenie nestíha prehrávať náhľad v reálnom čase.

## Plynulý náhľad efektov

V karte **Efekty** stlač **Prehrať**. Flowcut najprv pripraví ukážku vybraného efektu bez hudby (najviac 2,5 s) a prehrá ju s cieľom 30 FPS. Príprava AI môže trvať niekoľko sekúnd. Posledná ukážka zostane v pamäti 45 sekúnd od konca prehrávania. Zmena obrazu alebo časovania vyvolá nový výpočet.

Aj bežný náhľad zostrihu pripravuje Duch salta AI a Neon Outline AI vopred do celkového rozsahu 120 snímok (4 sekundy efektov). Pri dlhších AI úsekoch závisí plynulosť od výkonu zariadenia. Náhľad náročných efektov používa najviac 30 FPS. Export **PRO** vždy počíta snímky v zvolenom rozlíšení a pri nastavených FPS.

## Náhľad a uloženie videa

- Tlačidlo so štyrmi rohmi zväčší náhľad vrátane efektov, textov a prechodov. V editore môžeš prehrávanie pozastaviť a potiahnuť časový posuvník. Ťuknutie do obrazu znovu ukáže ovládanie. Zväčšiť môžeš aj hotové video.
- Počas exportu nechaj obrazovku zapnutú. PRO ukazuje percentá podľa počtu spracovaných snímok, kompatibilný režim podľa času záznamu. Po spracovaní poslednej snímky ešte počkaj na dokončenie súboru a obrazovku **Video je pripravené**.
- Na výslednej obrazovke ťukni na zvýraznený cieľ alebo zvoľ iný. Na iPhone cez **Do galérie** vyber v systémovej ponuke **Uložiť video** pre Fotky. Cez **Do Súborov** vyber **Uložiť do Súborov** a priečinok. Cez **Zdieľať** zvolíš aplikáciu alebo príjemcu. Ak prehliadač nepodporuje zdieľanie videa, použi **Stiahnuť súbor**. V podporovaných prehliadačoch otvorí **Do Súborov** priamo výber priečinka a názvu.
- Stav pod názvom súboru potvrdí uloženie kópie v časti **Hotové videá** na tomto zariadení. Ak chýba miesto, ulož si výsledok mimo aplikácie pred zatvorením okna. Rovnaké možnosti sú dostupné aj v **Hotových videách**.

## Šablóny pre Reels

- V **Šablóny** je 20 štýlov. Čas na karte ukazuje predvolenú dĺžku zostrihu z vložených médií. V hornej ponuke náhľadu sa dá štýl zmeniť. **Porovnať** zobrazí pôvodnú snímku bez efektov. Vypnutie zvuku v náhľade neovplyvní export.
- **Beat Drop**, **Parkour Rush**, **Action Cut**, **Street Flow** a **Freerun Mix** dokážu z jedného videa vystrihnúť až štyri nadväzujúce časti. Počet závisí od dĺžky a tempa. Vypni **Viac strihov z jedného videa**, ak chceš jediný úsek. Voľba **Celý výber** ponechá celý zdrojový rozsah. Zmena šablóny po potvrdení pracuje už s novými klipmi. Pred návratom k pôvodnému videu použi **Späť**.
- V **Zábery** vyber konkrétny klip. Ak je v zdroji rezerva, posuň výber alebo použi **Nájsť pohyb**. Lokálny odhad porovná jas na najviac 36 malých snímkach. Pohyb kamery môže ovplyvniť výber. Pri zostrihu z jediného zdroja sa posúvajú všetky jeho časti spolu.
- Pri **Impact Wave** nastav čas dopadu posuvníkom alebo zastav náhľad a vyber **Nastaviť dopad na kurzor**. Ťuknutie do obrazu presunie stred vlny. Pri **Salto Ghost AI** a **Neon Trick** editor pred potvrdením skontroluje niekoľko snímok. Ak v niektorom klipe efekt nevidno, posuň úsek, prehraj ho alebo označ **Vynechať AI efekt v tomto zábere**.
- **Photo Story** ponechá celý obraz na mäkkom pozadí. Pohyb kamery sa dá vypnúť. **Slow Motion** používa 0,5×, **Night Session** chladné tiene a **Epic Finale** vyhradí záveru až 5,5 sekundy, ak má zdroj dostatok materiálu.
- V **Hudba → Hudba klipu** sa dá každému záberu vybrať iná skladba alebo ticho. Náhľad prehráva hudbu spolu s pôvodným zvukom podľa nastavení. **Zistiť BPM** použije hudbu prvého klipu, prípadne hudbu projektu. Jeden odhad tempa platí pre celý zostrih. Pri viacerých skladbách s rôznym tempom skladbu a strih skontroluj.

## Skratky

V editore otvorí T presný strih, S rozdelí klip a medzerník spustí alebo zastaví prehrávanie od kurzora. V presnom strihu šípky posúvajú po snímkach, I a O nastavia hranice, S rozdelí klip a medzerník prehrá výber. Escape zatvorí náhľad bez potvrdenia.

## Spracovanie a limity

- Presný strih číta časové značky zdrojových snímok vrátane premenlivého FPS. Ak ich nemožno načítať alebo zdroj presiahne 60 000 paketov, použije krok podľa snímkovej frekvencie projektu. Rez sa vykoná pri renderovaní. Výsledok sa znovu kóduje.
- PRO vytvorí MP4 s H.264 a pri projekte so zvukom aj AAC. Predvoľba Instagram nastaví 1080 × 1920, 30 FPS a automatický dátový tok. PRO potrebuje WebCodecs a vhodný videoenkodér. Pri chýbajúcom AAC sa načíta doplnok. Dlhé videá obmedzuje pamäť zariadenia. Kompatibilný režim používa MediaRecorder a podľa prehliadača vytvorí MP4 alebo WebM.
- Duch salta AI a Neon Outline AI využívajú MediaPipe a vyžadujú PRO export. Výsledok závisí od svetla, viditeľnosti a pohybu osoby. Pri výpadku masky sa efekt na snímke vynechá. Ak sa AI efekt v klipe nevykreslí ani raz, PRO zobrazí chybu. Echo Clone je alternatíva bez rozpoznávania osoby.
- Použitý softvér zahŕňa [Mediabunny](https://github.com/Vanilagy/mediabunny) a jeho AAC enkodér vo verzii 1.65.2, [MediaPipe](https://github.com/google-ai-edge/mediapipe) Tasks Vision 0.10.21 a model DeepLab V3. Prvé použitie týchto funkcií vyžaduje internet. Dostupné súbory sa ukladajú do vyrovnávacej pamäte prehliadača.
- Projekty a pripravené videá sú uložené v IndexedDB na danom zariadení. Vymazanie dát prehliadača ich môže odstrániť. Finálne video si ulož aj do Fotiek alebo Súborov. Uloženie do Fotiek a zdieľanie závisí od možností zariadenia.

## Hudobná knižnica: 30 MP3 skladieb

V karte **Hudba** nájdeš vyhľadávanie, filtre podľa šiestich hudobných kategórií, tlačidlo ▶ na vypočutie a **＋ Použiť** na vloženie skladby do projektu. Súbory sú fyzicky uložené v `music/tracks/`; načítajú sa až po výbere, aby aplikácia nemusela do iPhonu sťahovať približne 92 MB naraz. Po uložení projektu sa vybraný súbor uloží spolu s ním v IndexedDB pre neskoršie offline použitie.

Žánre: Elektronika / EDM (4), Street / Funk (4), Akčné / Triky (9), Retro / Breakbeat (3), Cinematic / Flow (5), Chill / Tréning (5). Ide o diela nezávislých autorov; nie o známe komerčné hity, Phonk skladby z hitparád ani Apple Music.

Zoznam skladieb, autorov, pôvodných zdrojov a licencií: [music/catalog.json](music/catalog.json), [music/LICENSES.md](music/LICENSES.md). Hudba bola prevzatá z verejných zdrojových repozitárov deklarujúcich **CC0 1.0**. Aj pri CC0 sa môže vyskytnúť nesprávny Content ID claim na sociálnej sieti.

### Moja knižnica (súkromná)

V karte Hudba otvor Moja knižnica a pridaj MP3/M4A/WAV zo zariadenia. Skladba sa uloží súkromne v IndexedDB a pri opakovanom otvorení editoru ju možno znovu prehrať alebo použiť v projekte. Bez účtu, bez nahrávania verejnej hudobnej knižnice. Vymazanie dát prehliadača odstráni aj vlastnú hudbu; originály si ponechaj. Zariadenia si knižnice automaticky nesynchronizujú.

## Nasadenie

Stránka: https://croshark.github.io/flowcut/

GitHub Pages: Settings → Pages → Deploy from a branch → main / (root).

Na iPhone otvoriť adresu v Safari → Zdieľať → Pridať na plochu. Aplikáciu možno používať aj na počítači.

## Vývoj a kontrola

Spusti `python3 -m http.server 8080` v koreňovom priečinku a otvor [lokálny editor](http://localhost:8080). Príkaz `node --test tests/*.test.js` overí strih, časovanie, zmeny šablón, prácu s fotografiami a odhad rytmu. Test `python3 tests/export_browser.py` vyžaduje Python Playwright a Chromium. Overí prehrávanie na celej obrazovke, kompatibilný export, jeho zrušenie, ciele uloženia a obnovenie videa. Systémové dialógy sú v teste simulované. Po zmene lokálnych súborov aktualizuj verziu cache v `sw.js`.

## Automatizácia knižnice

`scripts/sync_music.py` načíta 30 MP3 zo zdrojov vedených v katalógu a kontroluje ich formát. `.github/workflows/music-library.yml` ich dokáže automaticky doplniť pri zmene katalógu. Výsledné MP3 sú súčasťou repozitára, nevyžadujú Apple Music ani knižnicu tretích strán v prehliadači.
