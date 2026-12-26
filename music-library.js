/* FLOWCUT 0.3 — 30-track CC0 parkour library */
(function(){
'use strict';
const pane=document.getElementById('tab-music');
if(!pane)return;
const wrap=document.createElement('section');
wrap.className='flow-library';
wrap.innerHTML='<div class="sectionhead"><h3>🎧 PARKOUR MUSIC LIBRARY</h3><span class="tag">30 × CC0</span></div><div class="lib-controls"><input id="musicSearch" type="search" placeholder="Hľadať skladbu, autora..." aria-label="Hľadať hudbu"><select id="musicGenre" aria-label="Hudobný žáner"><option value="">Všetky žánre</option></select></div><div class="library-brief" id="libraryBrief">Otvor sekciu Hudba pre načítanie skladieb.</div><div id="libraryTracks" class="library-tracks"></div><p class="smallnote">30 skladieb s licenciou CC0. Skladba sa vloží do projektu až po kliknutí na Použiť. <a href="./music/LICENSES.md" target="_blank" rel="noopener">Autori a licencie</a>.</p>';

const personal=document.createElement('section');
personal.className='flow-library personal-library';
personal.innerHTML='<div class="sectionhead"><h3>🎵 MOJA KNIŽNICA</h3><span class="tag">SÚKROMNÉ</span></div><div class="actions personal-actions"><button type="button" class="primary" id="personalMusicAdd">＋ Pridať skladbu</button><input id="personalMusicFile" type="file" accept="audio/*,.mp3,.m4a,.wav,.aac,.flac,.ogg" hidden></div><div id="personalMusicStatus" class="library-brief" role="status">Načítavam tvoje skladby…</div><div id="personalTracks" class="library-tracks"></div><p class="smallnote">Skladby zostanú v tomto zariadení aj po zatvorení aplikácie. Nie sú zverejnené. Pri zmazaní dát prehliadača môžu zmiznúť.</p>';
pane.append(personal,wrap);
const uiEl=id=>document.getElementById(id);
const player=new Audio();player.preload='none';
let catalog=[],playingTrack=null,loaded=false;
let personalTracks=[],personalPlaying=null,personalURL=null;
const mix=document.createElement('section');
mix.className='flow-library clip-mixer';
mix.innerHTML=`
 <div class="sectionhead"><h3>Hudba klipu</h3><span class="tag" id="mixNumber"></span></div>
 <label>Vybraný záber<select id="mixClip"></select></label>
 <label>Skladba pre tento záber<select id="mixSong"></select></label>
 <button type="button" id="mixAdd">＋ Vybrať zo súborov</button>
 <input type="file" id="mixFile" accept="audio/*,.mp3,.m4a,.wav" hidden>
 <details>
  <summary>Zvuk z videa</summary>
  <label>Použiť zvuk<select id="videoSoundScope">
   <option value="clip">Len na vybranom zábere</option>
   <option value="project">Ako spoločnú stopu projektu</option>
  </select></label>
  <small>Spoločná stopa nahradí spoločnú hudbu a hrá aj pod fotkami, ktoré ju používajú.</small>
  <label>Video v projekte<select id="videoSoundSource"></select></label>
  <div class="actions">
   <button type="button" id="videoSoundUse">Použiť jeho zvuk</button>
   <button type="button" id="videoSoundBrowse">Vybrať iné video</button>
  </div>
  <input type="file" id="videoSoundFile" accept="video/*,.mov,.mp4,.m4v,.webm,.mkv" hidden>
  <small id="videoSoundStatus" class="library-brief" role="status"></small>
 </details>
 <label>Hudba <output id="mixLevelText"></output><input type="range" min="0" max="100" id="mixLevel"></label>
 <label>Pôvodný zvuk klipu <output id="mixSoundText"></output><input type="range" min="0" max="100" id="mixSound"></label>
 <label>Od sekundy v skladbe<input type="number" id="mixOffset" min="0" step="0.1"></label>
 <small id="mixHint" role="status"></small>`;
pane.prepend(mix);
function mixSync(){
 const c=current();mix.hidden=!c;if(!c)return;
 uiEl('mixNumber').textContent=(idx+1)+' / '+clips.length;
 uiEl('mixClip').replaceChildren(...clips.map((n,i)=>new Option((i+1)+' · '+n.file.name,i,false,i===idx)));
 const choices=[new Option(music?'Z projektu · '+music.file.name:'Podľa projektu (bez hudby)','project'),new Option('Bez hudby','mute')];
 if(c.song)choices.push(new Option('♫ '+c.song.file.name,'own'));
 for(const s of personalTracks)choices.push(new Option(s.title||s.name,s.id));
 uiEl('mixSong').replaceChildren(...choices);
 uiEl('mixSong').value=c.noSong?'mute':c.song?'own':'project';
 for(const el of mix.querySelectorAll('input,button,select'))el.disabled=busy||playing;
 const videoSource=uiEl('videoSoundSource'),previous=videoSource.value;
 const videos=clips.filter(clip=>clip.kind==='video');
 videoSource.replaceChildren(...videos.map(clip=>new Option(clip.file.name,clip.id)));
 if(!videos.length)videoSource.add(new Option('V projekte nie je video',''));
 if(videos.some(clip=>clip.id===previous))videoSource.value=previous;
 videoSource.disabled||=!videos.length;
 uiEl('videoSoundUse').disabled||=!videos.length;
 uiEl('mixLevel').disabled||=!!c.noSong||(!c.song&&!music);
 uiEl('mixLevel').value=(!music&&!c.song||c.noSong)?0:c.songLevel??(c.song?70:musicSettings.musicVol);
 uiEl('mixSound').value=c.sound==='off'?0:c.clipVolume??100;
 uiEl('mixSound').parentElement.hidden=c.kind!=='video';
 uiEl('mixOffset').parentElement.hidden=!c.song;
 uiEl('mixOffset').value=c.songOffset||0;
 uiEl('mixOffset').max=Math.max(0,(c.song?.duration||0)-.05);
 uiEl('mixHint').textContent=c.song?'Skladba sa opakuje do konca záberu.':c.noSong?'V tomto zábere je hudba vypnutá.':'Vyber vlastnú skladbu alebo nastav spoločnú hudbu nižšie.';
 for(const id of ['mixLevel','mixSound'])uiEl(id+'Text').textContent=uiEl(id).value+' %';
}
const syncLock=lock;
lock=function(){syncLock();mixSync()};
const syncMusic=musicUI;
musicUI=function(){syncMusic();mixSync()};
uiEl('mixClip').onchange=e=>{if(!busy&&!playing){idx=Number(e.target.value);scrubPosition=current().start;ui();preview()}};
async function assignSong(file){
 const c=current();if(!c||busy||playing)return;
 checkpoint();busy=true;lock();mixSync();
 try{
  await audio();const buffer=await ac.decodeAudioData(await file.arrayBuffer());
  if(typeof WeakRef==='function')clipBuffers.set(file,new WeakRef(buffer));
  c.song={file,duration:buffer.duration};c.noSong=false;c.songAge=0;c.songOffset=0;
  status('Skladba priradená ku klipu '+(idx+1)+'.');
 }catch(e){status('Skladbu sa nepodarilo načítať. Skús inú MP3.',true)}
 finally{busy=false;ui()}
}
uiEl('mixSong').onchange=e=>{
 const c=current(),id=e.target.value;if(!c||busy||playing||id==='own')return;
 const s=personalTracks.find(item=>item.id===id);
 if(s)return assignSong(new File([s.blob],s.name,{type:s.type||'audio/mpeg'}));
 checkpoint();delete c.song;delete c.songLevel;delete c.songAge;delete c.songOffset;c.noSong=id==='mute';ui();
};
uiEl('mixAdd').onclick=()=>uiEl('mixFile').click();
uiEl('mixFile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)assignSong(f)};
uiEl('mixOffset').onchange=e=>{
 if(!current()?.song||busy||playing)return;checkpoint();current().songAge=0;
 current().songOffset=Math.max(0,Math.min(+e.target.max,+e.target.value||0));ui();
};
for(const id of ['mixLevel','mixSound']){
 const el=uiEl(id);
 el.onpointerdown=()=>checkpoint();
 el.oninput=()=>{
  const c=current();if(!c||busy||playing)return;
  if(id==='mixLevel')c.songLevel=+el.value;
  else{c.clipVolume=+el.value;c.sound='on'}
  uiEl(id+'Text').textContent=el.value+' %';
 };
 el.onchange=()=>ui();
}
async function useVideoSound(video){
 const target=current();
 if(!video||!target||busy||playing)return;
 const forProject=uiEl('videoSoundScope').value==='project';
 const notice=uiEl('videoSoundStatus');
 busy=true;lock();
 notice.textContent='Načítavam zvuk videa…';
 let input;
 try{
  await audio();
  const M=await loadPrecision();
  input=new M.Input({formats:M.ALL_FORMATS,source:new M.BlobSource(video)});
  const track=await input.getPrimaryAudioTrack();
  if(!track)throw Error('Toto video neobsahuje zvukovú stopu.');
  const output=new M.Output({format:new M.WavOutputFormat(),target:new M.BufferTarget()});
  const extract=await M.Conversion.init({
   input,output,tracks:'primary',video:{discard:true},
   audio:{codec:'pcm-s16',numberOfChannels:2,sampleRate:48000}
  });
  if(!extract.isValid)throw Error('Zvukový formát tohto videa sa nepodarilo spracovať.');
  extract.onProgress=progress=>{
   notice.textContent='Spracúvam zvuk · '+Math.floor(progress*100)+' %';
  };
  await extract.execute();
  const bytes=output.target.buffer;
  if(!bytes?.byteLength)throw Error('Vo videu sa nepodarilo prečítať zvuk.');
  const file=new File([bytes],video.name.replace(/\.[^.]+$/,'')+' – zvuk.wav',{type:'audio/wav'});
  const buffer=await ac.decodeAudioData(bytes);
  busy=false;
  checkpoint();
  if(forProject){
   music={file,duration:buffer.duration};
   musicBuffer=buffer;
   Object.assign(musicSettings,{musicOffset:0,musicEnd:0,musicAt:0,musicLoop:'no'});
  }else{
   if(typeof WeakRef==='function')clipBuffers.set(file,new WeakRef(buffer));
   target.song={file,duration:buffer.duration};
   target.noSong=false;target.songAge=0;target.songOffset=0;
  }
  $('result').classList.add('hidden');
  notice.textContent=forProject?'Zvuk bol pridaný ako spoločná stopa.':'Zvuk bol pridaný k vybranému záberu.';
 }catch(error){
  notice.textContent='Zvuk sa nepodarilo pridať. '+error.message;
 }finally{
  input?.dispose();
  busy=false;ui();
 }
}
uiEl('videoSoundUse').onclick=()=>useVideoSound(
 clips.find(clip=>clip.id===uiEl('videoSoundSource').value)?.file
);
uiEl('videoSoundBrowse').onclick=()=>uiEl('videoSoundFile').click();
uiEl('videoSoundFile').onchange=e=>{
 const file=e.target.files[0];e.target.value='';
 if(file)useVideoSound(file);
};

mixSync();
const personalPlayer=new Audio();personalPlayer.preload='none';
const local=t=>'./'+t.path;
const remote=t=>t.downloadUrl;
const countText=()=>catalog.length+' skladieb · '+new Set(catalog.map(t=>t.genre)).size+' žánrov · CC0';
async function init(){
 if(loaded)return;
 loaded=true;uiEl('libraryBrief').textContent='Načítavam skladby…';
 try{
  const response=await fetch('./music/catalog.json',{cache:'no-cache'});
  if(!response.ok)throw Error('HTTP '+response.status);
  const json=await response.json();
  if(!Array.isArray(json.tracks)||json.tracks.length<30)throw Error('Neúplný katalóg');
  catalog=json.tracks;const select=uiEl('musicGenre');
  const genres=[...new Set(catalog.map(t=>t.genre))];
  for(const name of genres){const opt=document.createElement('option');opt.value=name;opt.textContent=name;select.append(opt)}
  uiEl('libraryBrief').textContent=countText();render();
 }catch(e){loaded=false;uiEl('libraryBrief').textContent='Nepodarilo sa načítať knižnicu: '+e.message}
}
function render(){
 const search=uiEl('musicSearch').value.toLocaleLowerCase('sk').trim(),genre=uiEl('musicGenre').value;
 const found=catalog.filter(t=>(!genre||t.genre===genre)&&(!search||(t.title+' '+t.artist+' '+t.genre).toLocaleLowerCase('sk').includes(search)));
 const list=uiEl('libraryTracks');list.replaceChildren();
 for(const song of found){
  const row=document.createElement('div');row.className='library-track';
  const play=document.createElement('button');play.type='button';play.className='preview-btn';play.title='Prehrať ukážku';
  play.textContent=playingTrack===song.id&&!player.paused?'■':'▶';play.addEventListener('click',()=>previewCatalog(song));
  const detail=document.createElement('div');
  const title=document.createElement('strong');title.textContent=(song.featured?'★ ':'')+song.title;
  const author=document.createElement('small');author.textContent=song.artist+' · '+song.genre;
  detail.append(title,author);
  const use=document.createElement('button');use.type='button';use.className='use-btn';use.textContent='＋ Použiť';
  use.addEventListener('click',()=>selectSong(song));row.append(play,detail,use);list.append(row);
 }
 if(!found.length){const p=document.createElement('p');p.className='smallnote';p.textContent='Žiadna skladba nezodpovedá vyhľadávaniu.';list.append(p)}
}
async function previewCatalog(song){
 stopPersonalPreview();renderPersonal();
 if(typeof stopAudioTrim==='function')stopAudioTrim();
 if(playingTrack===song.id&&!player.paused){player.pause();render();return}
 player.pause();playingTrack=song.id;
 player.onerror=null;
 let fallback=false;
 player.onerror=()=>{
  if(fallback){status('Ukážka skladby nie je dostupná.',true);return}
  fallback=true;player.src=remote(song);player.play().catch(e=>status('Ukážku nemožno prehrať: '+e.message,true));
 };
 player.src=local(song);
 try{await player.play()}catch(e){if(!fallback){fallback=true;player.src=remote(song);await player.play().catch(err=>status('Náhľad zlyhal: '+err.message,true))}}
 render();
}
player.onended=()=>{playingTrack=null;render()};
async function selectSong(song){
 stopPersonalPreview();renderPersonal();
 if(busy||playing){status('Najprv zastav aktuálny náhľad alebo export.',true);return}
 player.pause();if(typeof checkpoint==='function')checkpoint();busy=true;lock();
 uiEl('libraryBrief').textContent='Sťahujem '+song.title+'…';
 try{
  let resp=await fetch(local(song)).catch(()=>null);
  if(!resp||!resp.ok)resp=await fetch(remote(song));
  if(!resp.ok)throw Error('HTTP '+resp.status);
  const blob=await resp.blob();
  if(blob.size<1024||blob.size>35*1024*1024)throw Error('Nepodporovaná veľkosť súboru');
  const filename=(song.title.replace(/[^\p{L}\p{N}_. -]/gu,'').trim()||'flowcut')+'.mp3';
  const file=new File([blob],filename,{type:'audio/mpeg'});
  await audio();
  const buffer=await ac.decodeAudioData(await file.arrayBuffer());
  stopMusic();music={file,duration:buffer.duration};musicBuffer=buffer;
  musicSettings.musicOffset=0;musicSettings.musicEnd=0;musicSettings.musicAt=0;
  status('Pridaná skladba: '+song.title+' ('+song.artist+'). Ulož projekt, aby hudba ostala v zariadení.');
 }catch(e){status('Hudbu nemožno vložiť: '+e.message,true)}
 finally{busy=false;uiEl('libraryBrief').textContent=countText();ui()}
}

function stopPersonalPreview(){
 personalPlayer.pause();if(personalPlayer.getAttribute('src')){personalPlayer.removeAttribute('src');personalPlayer.load();}
 if(personalURL){URL.revokeObjectURL(personalURL);personalURL=null}
 personalPlaying=null;
}
function personalMessage(message){uiEl('personalMusicStatus').textContent=message;}
function renderPersonal(){
 mixSync();
 const list=uiEl('personalTracks');list.replaceChildren();
 for(const song of personalTracks){
  const row=document.createElement('div');row.className='library-track personal-track';
  const play=document.createElement('button');play.type='button';play.className='preview-btn';play.title='Prehrať skladbu';play.setAttribute('aria-label','Prehrať '+song.title);play.textContent=personalPlaying===song.id&&!personalPlayer.paused?'■':'▶';play.onclick=()=>previewPersonal(song);
  const detail=document.createElement('div');const title=document.createElement('strong');title.textContent=song.title;
  const author=document.createElement('small');author.textContent=song.artist+(song.duration?' · '+Math.floor(song.duration/60)+':'+String(Math.floor(song.duration%60)).padStart(2,'0'):'');detail.append(title,author);
  const controls=document.createElement('div');controls.className='personal-track-actions';
  const use=document.createElement('button');use.type='button';use.className='use-btn';use.textContent='＋ Použiť';use.onclick=()=>usePersonal(song);
  const remove=document.createElement('button');remove.type='button';remove.className='personal-remove';remove.textContent='×';remove.title='Odstrániť skladbu z knižnice';remove.setAttribute('aria-label','Odstrániť '+song.title);remove.onclick=async()=>{if(!confirm('Odstrániť skladbu „'+song.title+'“ z osobnej knižnice?'))return;try{if(personalPlaying===song.id)stopPersonalPreview();await FlowcutPersonalMusic.remove(song.id);await refreshPersonal()}catch(e){personalMessage('Skladbu sa nepodarilo odstrániť: '+e.message)}};
  controls.append(use,remove);row.append(play,detail,controls);list.append(row);
 }
 if(!personalTracks.length){const p=document.createElement('p');p.className='smallnote';p.textContent='Zatiaľ nemáš uloženú vlastnú skladbu. Pridaj MP3 zo Súborov.';list.append(p)}
}
async function refreshPersonal(){
 try{personalTracks=await FlowcutPersonalMusic.list();personalMessage(personalTracks.length+' vlastných skladieb · uložené v zariadení');renderPersonal()}
 catch(e){personalMessage('Osobnú knižnicu nemožno otvoriť: '+e.message)}
}
async function previewPersonal(song){
 if(typeof stopAudioTrim==='function')stopAudioTrim();
 if(personalPlaying===song.id&&!personalPlayer.paused){stopPersonalPreview();renderPersonal();return}
 player.pause();playingTrack=null;render();
 stopPersonalPreview();personalURL=URL.createObjectURL(song.blob);personalPlayer.src=personalURL;personalPlaying=song.id;
 try{await personalPlayer.play()}catch(e){stopPersonalPreview();personalMessage('Skladbu nemožno prehrať: '+e.message)}
 renderPersonal();
}
personalPlayer.onended=()=>{stopPersonalPreview();renderPersonal()};
async function usePersonal(song){
 if(busy||playing){status('Najprv zastav aktuálny náhľad alebo export.',true);return}
 stopPersonalPreview();renderPersonal();player.pause();playingTrack=null;render();if(typeof checkpoint==='function')checkpoint();busy=true;lock();
 try{
  const file=new File([song.blob],song.name,{type:song.type||'audio/mpeg'});
  await audio();const buffer=await ac.decodeAudioData(await file.arrayBuffer());stopMusic();
  music={file,duration:buffer.duration};musicBuffer=buffer;musicSettings.musicOffset=0;musicSettings.musicEnd=0;musicSettings.musicAt=0;
  status('Pridaná skladba: '+song.title+'. Ulož projekt, aby hudba ostala aj v projekte.');
 }catch(e){status('Hudbu nemožno vložiť: '+e.message,true)}
 finally{busy=false;ui()}
}
uiEl('personalMusicAdd').onclick=()=>uiEl('personalMusicFile').click();
uiEl('personalMusicFile').onchange=async()=>{
 const input=uiEl('personalMusicFile'),file=input.files[0];input.value='';if(!file)return;
 if(busy||playing){personalMessage('Najprv zastav aktuálny náhľad alebo export.');return}
 if(file.size>FlowcutPersonalMusic.MAX){personalMessage('Skladba musí mať najviac 35 MB.');return}
 busy=true;lock();personalMessage('Ukladám '+file.name+'…');
 try{await audio();const decoded=await ac.decodeAudioData(await file.arrayBuffer());await FlowcutPersonalMusic.save(file,{duration:decoded.duration});
  if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
  await refreshPersonal();status('Skladba je uložená v osobnej knižnici.');
 }catch(e){personalMessage('Skladbu sa nepodarilo uložiť: '+e.message)}
 finally{busy=false;ui()}
};
document.addEventListener('flowcut-tool',e=>{if(e.detail==='music')refreshPersonal();else{stopPersonalPreview();renderPersonal()}});
document.addEventListener('flowcut-preview',()=>{stopPersonalPreview();renderPersonal()});
document.getElementById('jumpMusic').addEventListener('click',refreshPersonal);
refreshPersonal();


// A link works in Safari. The same code also works in a standalone PWA
// whose local database can be separate from the browser's database.
const collection=document.createElement('dialog');
collection.className='cine-modal';collection.id='musicCollection';
collection.innerHTML=`<div class="sectionhead"><h2>Moja knižnica</h2><button type="button" aria-label="Zavrieť">✕</button></div>
<p role="status">Vlož súkromný odkaz alebo kód kolekcie.</p>
<form><label>Prístupový kód<input type="password" required autocomplete="off" autocapitalize="off" spellcheck="false"></label>
<button type="submit" class="primary">Odomknúť kolekciu</button></form>
<div class="library-tracks"></div><p class="smallnote">Súkromný odkaz si odlož. Na ďalšom zariadení ním obnovíš celú kolekciu.</p>`;
document.body.append(collection);
const unlockButton=document.createElement('button');
unlockButton.type='button';unlockButton.id='unlockMusic';unlockButton.textContent='Odomknúť kolekciu';
uiEl('personalMusicStatus').before(unlockButton);
const msg=collection.querySelector('[role=status]'),form=collection.querySelector('form');
const codeField=form.querySelector('input'),dismiss=collection.querySelector('button');
let unlocking=false;
function openCollection(){
 msg.textContent='Vlož súkromný odkaz alebo kód kolekcie.';
 form.hidden=false;codeField.value='';collection.querySelector('.library-tracks').replaceChildren();
 collection.showModal();
}
unlockButton.onclick=openCollection;
dismiss.onclick=()=>collection.close();
collection.onclose=()=>{codeField.value=''};
async function unlock(value){
 if(unlocking)return;
 unlocking=true;form.hidden=true;msg.textContent='Načítavam skladby…';
 try{
  const code=value.trim().split('#music=').pop();
  const items=await FlowcutPersonalMusic.unlockCollection(code,(i,n)=>{msg.textContent='Načítavam skladby · '+i+' / '+n});
  if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
  await refreshPersonal();
  msg.textContent='Uložené skladby · '+items.length+'. V editore ich nájdeš v časti Hudba → Moja knižnica.';
  for(const item of items){
   const row=document.createElement('p');
   row.textContent=item.title+' · '+item.artist;
   collection.querySelector('.library-tracks').append(row);
  }
 }catch(e){msg.textContent='Kolekciu sa nepodarilo odomknúť. Skontroluj kód, pripojenie a miesto v zariadení.';form.hidden=false}
 finally{unlocking=false;codeField.value=''}
}
form.onsubmit=e=>{e.preventDefault();unlock(codeField.value)};
if(location.hash.startsWith('#music=')){
 const code=location.hash.slice(7);
 history.replaceState(null,'',location.pathname+location.search);
 openCollection();unlock(code);
}

uiEl('musicSearch').addEventListener('input',render);
uiEl('musicGenre').addEventListener('change',render);
document.addEventListener('flowcut-tool',e=>{
 if(e.detail==='music')init();
 else if(!player.paused){player.pause();playingTrack=null;render()}
});
document.addEventListener('flowcut-preview',()=>{if(!player.paused){player.pause();playingTrack=null;render()}});
document.getElementById('jumpMusic').addEventListener('click',init);
})();