/* FLOWCUT 0.3 — 30-track CC0 parkour library */
(function(){
'use strict';
const pane=document.getElementById('tab-music');
if(!pane)return;
const wrap=document.createElement('section');
wrap.className='flow-library';
wrap.innerHTML='<div class="sectionhead"><h3>🎧 PARKOUR MUSIC LIBRARY</h3><span class="tag">30 × CC0</span></div><div class="lib-controls"><input id="musicSearch" type="search" placeholder="Hľadať skladbu, autora..." aria-label="Hľadať hudbu"><select id="musicGenre" aria-label="Hudobný žáner"><option value="">Všetky žánre</option></select></div><div class="library-brief" id="libraryBrief">Otvor sekciu Hudba pre načítanie skladieb.</div><div id="libraryTracks" class="library-tracks"></div><p class="smallnote">30 skladieb s licenciou CC0. Skladba sa vloží do projektu až po kliknutí na Použiť. <a href="./music/LICENSES.md" target="_blank" rel="noopener">Autori a licencie</a>.</p>';
const musicLabel=document.getElementById('musicLabel');pane.append(wrap);
const uiEl=id=>document.getElementById(id);
const player=new Audio();player.preload='none';
let catalog=[],playingTrack=null,loaded=false;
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
  play.textContent=playingTrack===song.id&&!player.paused?'■':'▶';play.addEventListener('click',()=>preview(song));
  const detail=document.createElement('div');
  const title=document.createElement('strong');title.textContent=(song.featured?'★ ':'')+song.title;
  const author=document.createElement('small');author.textContent=song.artist+' · '+song.genre;
  detail.append(title,author);
  const use=document.createElement('button');use.type='button';use.className='use-btn';use.textContent='＋ Použiť';
  use.addEventListener('click',()=>selectSong(song));row.append(play,detail,use);list.append(row);
 }
 if(!found.length){const p=document.createElement('p');p.className='smallnote';p.textContent='Žiadna skladba nezodpovedá vyhľadávaniu.';list.append(p)}
}
async function preview(song){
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
uiEl('musicSearch').addEventListener('input',render);
uiEl('musicGenre').addEventListener('change',render);
document.addEventListener('flowcut-tool',e=>{
 if(e.detail==='music')init();
 else if(!player.paused){player.pause();playingTrack=null;render()}
});
document.addEventListener('flowcut-preview',()=>{if(!player.paused){player.pause();playingTrack=null;render()}});
document.getElementById('jumpMusic').addEventListener('click',init);
})();