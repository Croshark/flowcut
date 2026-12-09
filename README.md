# FLOWCUT 0.3 — Parkour Video Editor

PWA video editor v slovenčine, určený pre mobilné parkourové videá a Instagram Reels. Importuje zábery z iPhonu, vie orezávať a deliť klipy, spomaľovať video, pridávať textové titulky a miešať originálny zvuk s hudbou. Pracuje lokálne v prehliadači; fotografie a videá sa neodosielajú na server.

## Hudobná knižnica: 30 MP3 skladieb

V karte **Hudba** nájdeš vyhľadávanie, filtre podľa šiestich hudobných kategórií, tlačidlo ▶ na vypočutie a **＋ Použiť** na vloženie skladby do projektu. Súbory sú fyzicky uložené v `music/tracks/`; načítajú sa až po výbere, aby aplikácia nemusela do iPhonu sťahovať približne 92 MB naraz. Po uložení projektu sa vybraný súbor uloží spolu s ním v IndexedDB pre neskoršie offline použitie.

Žánre: Elektronika / EDM (4), Street / Funk (4), Akčné / Triky (9), Retro / Breakbeat (3), Cinematic / Flow (5), Chill / Tréning (5). Ide o diela nezávislých autorov; nie o známe komerčné hity, Phonk skladby z hitparád ani Apple Music.

Zoznam skladieb, autorov, pôvodných zdrojov a licencií: [music/catalog.json](music/catalog.json), [music/LICENSES.md](music/LICENSES.md). Hudba bola prevzatá z verejných zdrojových repozitárov deklarujúcich **CC0 1.0**. Aj pri CC0 sa môže vyskytnúť nesprávny Content ID claim na sociálnej sieti.

## Nasadenie

Stránka: https://croshark.github.io/flowcut/

GitHub Pages: Settings → Pages → Deploy from a branch → main / (root).

Na iPhone otvoriť adresu v Safari → Zdieľať → Pridať na plochu. Aplikáciu možno používať aj na počítači.

## Hudba, projekty, export

- Vlastné MP3/M4A/WAV importovať cez tlačidlo **Pridať hudbu**.
- Skladbu z knižnice vybrať cez **＋ Použiť**, nastaviť hlasitosť, vstup, offset, fade-in a fade-out.
- Projekt manuálne uložiť. Momentálne sa ukladá iba posledný projekt (IndexedDB). Vymazanie dát Safari môže vymazať projekt.
- Export závisí od MediaRecorder podpory prehliadača; MP4 sa používa, keď je dostupné, inak WebM. Export MP4 na Safari/iPhone a zdieľanie do Instagramu ešte vyžadujú test na skutočnom zariadení.

## Automatizácia knižnice

`scripts/sync_music.py` načíta 30 MP3 zo zdrojov vedených v katalógu a kontroluje ich formát. `.github/workflows/music-library.yml` ich dokáže automaticky doplniť pri zmene katalógu. Výsledné MP3 sú súčasťou repozitára, nevyžadujú Apple Music ani knižnicu tretích strán v prehliadači.
