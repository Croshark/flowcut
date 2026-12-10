# FLOWCUT PRO 2.0 – preview / etapa 1

## Implementované
- Modul `pro2-core.js` oddeľuje výpočet časovej osi, diagnostiku rozlíšenia/FPS a heuristiku návrhu intervalu triku od DOM editora.
- MediaPipe Pose Landmarker Lite (tasks-vision 0.10.21): voliteľná segmentačná maska osoby pre Ghost/Neon, návrh intervalu salta na základe viditeľnosti kĺbov a orientácie trupu. Používateľ musí interval potvrdiť.
- Časové stopy Video / Text / Efekty / Hudba zobrazujú aktuálne intervaly a umožňujú vybrať existujúce nástroje; nejde zatiaľ o nezávislé editovateľné vrstvy.
- Mediabunny: diagnostika zdrojového súboru (približné FPS z paketov), upozornenie pri zväčšení rozlíšenia/FPS; zdieľanie pôvodného súboru bez prekódovania.
- Zachované existujúce presné renderovanie, knižnica exportov a projektový formát.

## Externé projekty a zdroje
- https://github.com/google-ai-edge/mediapipe — Pose Landmarker, Apache-2.0; model a runtime sa načítavajú na požiadanie.
- https://github.com/Vanilagy/mediabunny — existujúca knižnica renderera; použitá aj na diagnostiku.
- https://github.com/OpenCut-app/OpenCut — referencia pre návrh vrstiev; zdrojový kód projektu sa nekopíruje.
- https://github.com/pixijs/pixijs — kandidát pre GPU efekty, zatiaľ nie je súčasťou tejto zmeny.

## Testy a akceptácia
Spusti `node tests/pro2-core.test.cjs`. Jednotkové testy overujú časové intervaly pri strihu a rýchlosti, záchyt otočenia na syntetických bodoch, odmietnutie stojacej osoby a upozornenia na rozlíšenie.
Na fyzickom iPhone treba otestovať: import MP4/MOV; parametre originálu; ručný Ghost/Neon s každou maskou; návrh intervalu triku; prehrávanie; PRO MP4 export so zvukom; uloženie do Fotiek. Model môže minúť otočenú, zakrytú alebo vzdialenú postavu; bez detekcie sa efekt vynechá. AI analýza skúma len klipy do 20 s.
Na testovacej verzii sa nesmú sľubovať automatické rozpoznanie všetkých trikov, vyššia kvalita exportu, RIFE, upscaling, PixiJS alebo hotový viacstopový editor.
