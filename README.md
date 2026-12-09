# FLOWCUT 0.2 — Parkour video editor

Lokálna PWA v slovenčine. Import videí a fotiek, zostavenie klipov, pomer strán Reels 9:16, 1:1, 4:5 alebo 16:9, orezanie posuvníkom, rozdelenie, duplikovanie, presun, rýchlosť, farebné filtre a titulky. Hudobná stopa zo Súborov (MP3/M4A/WAV podľa dekodéra), hlasitosť hudby a pôvodného zvuku, čas vstupu, začiatok skladby, opakovanie a fade in/out. Text na jeden klip: farba, štýl, pozícia, veľkosť, čas začiatku a konca. Ukladá jeden posledný projekt s médiami do IndexedDB; údaje zostávajú v zariadení. Pozor na vymazanie údajov prehliadača.

## Nasadenie
1. Založ samostatný repozitár `flowcut` na GitHube. Nahraj obsah tohto ZIP do jeho koreňa (nie ZIP samotný). Nepridávaj osobné videá ani fotky.
2. V Settings → Pages zvoľ Deploy from a branch, main, / (root). GitHub Pages môže závisieť od viditeľnosti repozitára a plánu. Po zverejnení otvor adresu uvedenú v Pages.
3. Na iPhone otvor adresu v Safari → Zdieľať → Pridať na plochu. Pridaj videá z Fotiek/Súborov, hudbu zo Súborov.

## Export a obmedzenia
Export je v reálnom čase (30 fps, HD alebo Full HD). Preferuje H.264/AAC v MP4; ak prehliadač tieto kodeky nepodporuje, použije WebM. WebM môže vyžadovať konverziu na H.264/AAC MP4 pred Instagramom. Dlhé videá, HEVC/HDR/HEIC a export na iPhone treba overiť na reálnom zariadení; nechaj obrazovku zapnutú. Prechody medzi klipmi môžu pri načítaní pridať krátke medzery. Hudba z chráneného streamingu sa priamo neimportuje. Používaj skladby s príslušnými právami.

## Overenie
JavaScript syntax prešla kontrolou Node.js. V Chromium cez Playwright bol overený import testovacieho MP4, rozdelenie klipu, nastavenie titulku a hudby, zmena hlasitosti a reálny export WebM. Lokálne ukladanie v IndexedDB a Safari/iPhone neboli v tomto prostredí overené. Automatický strih do rytmu, viac hudobných/textových stôp, prechody a natívny MP4 enkóder nie sú implementované.
