'use strict';

const motionExport=$('motionExport'), finishedDialog=$('finishedLibrary');
let motionEncoding=false, motionCancelled=false, motionReadyFile=null;
let finishedRecords=[], finishedURLs=[], finishedPreviewURL=null, finishedSaved=false;
const exportSettings=[
  ['motionQuality','quality'],['motionFps','proFps'],
  ['motionBitrate','proBitrate'],['motionRatio','ratio']
];
const destinations={
  photos:{icon:'image',button:'saveToPhotos',name:'Galéria',action:'Do galérie',label:'Uložiť do galérie alebo Fotiek'},
  files:{icon:'folder',button:'saveToFiles',name:'Súbory',action:'Do Súborov',label:'Uložiť do Súborov'},
  share:{icon:'share',button:'motionShareNow',name:'Zdieľať',action:'Zdieľať',label:'Zdieľať video'}
};
function exportDestination(){
  return $('motionDestinations').querySelector('input:checked').value;
}
function fileShareable(file){
  try{
    return typeof navigator.share==='function' &&
      (!navigator.canShare||navigator.canShare({files:[file]}));
  }catch{return false}
}
function destinationHint(key,file){
  const canShare=file?fileShareable(file):typeof navigator.share==='function';
  if(key==='files'){
    if(typeof window.showSaveFilePicker==='function')return 'Vyberieš názov súboru a priečinok v zariadení.';
    return canShare?'V systémovej ponuke vyber „Uložiť do Súborov“ a zvoľ priečinok.':
      'Video sa stiahne cez prehliadač. Nájdeš ho medzi stiahnutými súbormi.';
  }
  if(key==='photos'){
    if(file&&!file.type.includes('mp4'))return 'Pre Fotky vytvor MP4 v režime PRO. Tento WebM môžeš uložiť do Súborov.';
    return canShare?'Na iPhone vyber v ponuke zdieľania „Uložiť video“. Video potom nájdeš vo Fotkách.':
      'Prehliadač nemá prístup ku galérii. Stiahni video a pridaj ho do Fotiek zo súboru.';
  }
  return canShare?'V systémovej ponuke si vyber aplikáciu alebo príjemcu.':
    'Zdieľanie tu nie je dostupné. Stiahni video a prilož ho v aplikácii, v ktorej ho chceš zdieľať.';
}
function highlightDestination(key){
  for(const [id,dest] of Object.entries(destinations)){
    $(dest.button).classList.toggle('primary',key===id);
  }
  $('finishedHint').textContent=destinationHint(key,motionReadyFile);
}
function motionExportMeta(){
  const [a,b]=$('motionRatio').value.split(':').map(Number), q=Number($('motionQuality').value);
  const w=a<=b?q:Math.round(q*a/b/2)*2,h=a<=b?Math.round(q*b/a/2)*2:q;
  $('motionExportInfo').textContent=w+' × '+h+' · '+$('motionFps').value+' FPS';
  $('motionExportDuration').textContent=sec(total());
  $('motionExportName').textContent=$('projectName').value.trim()||'FLOWCUT';
  const dest=exportDestination(), pro=$('qualityEngine').value==='precision';
  $('motionMeta').textContent=(pro?'PRO · MP4':'Reálny čas')+'  /  '+destinations[dest].name;
  $('destinationHint').textContent=destinationHint(dest);
}
function exportView(phase,message='',error=false){
  $('motionRecovery').classList.add('hidden');
  if(phase!=='setup')missingSource=null;
  motionExport.dataset.phase=phase;
  for(const [step,id] of [['setup','motionSetup'],['render','motionRendering'],['ready','motionReady']]){
    $(id).classList.toggle('hidden',step!==phase);
  }
  $('motionHeading').textContent={setup:'Export videa',render:'Spracúvam video',ready:'Video je pripravené'}[phase];
  $('motionExportStatus').textContent=message;
  $('motionExportStatus').classList.toggle('error',error);
  $('motionExportClose').disabled=phase==='render';
  if(motionExport.open)$('motionHeading').focus({preventScroll:true});
  motionExport.scrollTop=0;
}
function openMotionExport(){
  if(!clips.length||busy||playing||motionEncoding)return;
  stopAudioTrim();
  document.dispatchEvent(new Event('flowcut-preview'));
  for(const [sheet,editor] of exportSettings)$(sheet).value=$(editor).value;
  try{
    const cv=document.createElement('canvas'),q=Math.min(1,600/Math.max(canvas.width,canvas.height));
    cv.width=Math.max(2,Math.round(canvas.width*q));
    cv.height=Math.max(2,Math.round(canvas.height*q));
    cv.getContext('2d').drawImage(canvas,0,0,cv.width,cv.height);
    $('motionExportImage').src=cv.toDataURL('image/jpeg',.85);
  }catch{$('motionExportImage').src=thumbs.get(clips[0].id)||''}
  $('motionCaption').value=$('proCaption').value;
  $('motionSettings').open=false;
  $('captionPanel').open=false;
  motionExportMeta();
  missingSource=null;
  exportView('setup');
  motionExport.showModal();
  motionExport.scrollTop=0;
}

// Advance on encoder acknowledgements (PRO) or the recorded timeline (MediaRecorder).
function exportProgress(done,totalUnits,unit){
  const value=totalUnits>0?Math.max(0,Math.min(100,100*done/totalUnits)):0;
  $('progress').value=value;
  if(!motionEncoding||motionCancelled)return;
  const percent=Math.floor(value);
  const count=totalUnits===0?'Pripravujem snímky…':unit==='frames'?done+' / '+totalUnits+' snímok':
    done.toFixed(1).replace('.',',')+' / '+totalUnits.toFixed(1).replace('.',',')+' s';
  $('motionProgress').value=value;
  $('motionProgress').setAttribute('aria-valuetext',percent+' %, '+count);
  $('motionPercent').textContent=percent+' %';
  $('motionCount').textContent=count;
}
function exportPhase(message){
  if(motionCancelled&&motionEncoding)return;
  status(message);
  if(motionEncoding)$('motionPhase').textContent=message;
}
// Probe only after a failure. A File can retain its name and size after the
// underlying photo-library item has become inaccessible.
async function probeSource(file){
  if(!file?.size)throw Error('Prázdny súbor');
  for(const start of new Set([0,Math.max(0,file.size-32)])){
    const part=file.slice(start,start+32);
    const bytes=await qualityTimeout(part.arrayBuffer(),5000,'Čítanie súboru');
    if(!bytes.byteLength)throw Error('Chýbajú dáta');
  }
}
async function unavailableSource(){
  const files=new Map();
  clips.forEach((c,i)=>{
    if(!files.has(c.file))files.set(c.file,{kind:c.kind,label:'Klip '+(i+1)});
    if(c.retainedSound&&!files.has(c.retainedSound.file))files.set(c.retainedSound.file,{kind:'audio',label:'Pôvodný zvuk pri klipe '+(i+1)});
    const song=c.noSong?null:c.song||music;
    if(song&&!files.has(song.file))files.set(song.file,{kind:'audio',label:'Hudba pri klipe '+(i+1)});
  });
  for(const item of broll)if(!files.has(item.file))files.set(item.file,{kind:item.kind,label:'Prekrývací záber'});
  for(const [file,info] of files){
    if(motionCancelled)break;
    try{await probeSource(file)}catch{return {...info,file}}
  }
  return null;
}
let missingSource=null;
async function offerRecovery(pro,error,report){
  const phase=$('motionPhase').textContent;
  $('motionPhase').textContent='Overujem dostupnosť zdrojov…';
  missingSource=await unavailableSource();
  if(motionCancelled){exportView('setup','Export je zastavený.');return}
  const ai=clips.some(needsPersonAI);
  const supported=!!(window.MediaRecorder&&canvas.captureStream);
  const retry=!missingSource&&!ai&&supported&&(pro||+$('motionQuality').value>720||+$('motionFps').value>30);
  const unknown=error?.name==='NotFoundError'||/object can not be found|object cannot be found/i.test(report);
  const message=missingSource?missingSource.label+' – súbor „'+missingSource.file.name+'“ sa nedá prečítať.':
    unknown?'Export sa prerušil. Posledný krok – '+phase:report||'Video sa nepodarilo vytvoriť.';
  exportView('setup',message,true);
  $('motionSettings').open=true;
  $('motionRecovery').classList.remove('hidden');
  $('recoverMedia').textContent=missingSource?.kind==='image'?'Vybrať náhradnú fotku':'Vybrať pôvodný súbor';
  $('recoverMedia').classList.toggle('hidden',!missingSource);
  $('recoverExport').classList.toggle('hidden',!retry);
  $('recoverExport').textContent=pro?'Skúsiť kompatibilný export':'Skúsiť HD 720p · 30 FPS';
  $('recoveryHint').textContent=missingSource?
    (missingSource.kind==='image'?'Vyber pôvodnú alebo inú fotku. Dĺžka a úpravy záberu zostanú zachované.':'Vyber rovnaký originál z Fotiek alebo Súborov. Strih a nastavenia zostanú zachované.'):
    retry?'Video sa vytvorí v reálnom čase. Nechaj aplikáciu otvorenú až do konca.':
    ai?'Duch AI a Neon AI potrebujú PRO. Skús HD 720p a 30 FPS.':
    'Skontroluj prehrávanie klipov aj hudby. Projekt zostal v editore.';
}
$('recoverExport').onclick=()=>{
  if(motionEncoding||busy||playing)return;
  if($('qualityEngine').value==='realtime')$('motionQuality').value='720';
  $('qualityEngine').value='realtime';
  motionEncode(false);
};
$('recoverMedia').onclick=()=>{
  if(!missingSource||motionEncoding)return;
  const input=$('recoverInput');
  input.accept=missingSource.kind+'/*';input.value='';input.click();
};
$('recoverInput').onchange=async e=>{
  let file=e.target.files[0];
  const source=missingSource;
  if(!file||!source||motionEncoding||busy||playing)return;
  const old=source.file;
  const notice=$('motionExportStatus');
  if(source.kind!=='image'&&(file.name!==old.name||file.size!==old.size)){
    notice.textContent='Nesúhlasí názov alebo veľkosť. Vyber originál „'+old.name+'“.';
    return;
  }
  let photo;
  try{
    if(source.kind==='image'){
      const bytes=await qualityTimeout(file.arrayBuffer(),20000,'Kopírovanie fotky');
      file=new File([bytes],file.name,{type:file.type,lastModified:file.lastModified});
      const url=URL.createObjectURL(file);
      photo=new Image();
      try{await event(photo,'load',()=>{photo.src=url})}
      finally{URL.revokeObjectURL(url)}
    }else await probeSource(file);
  }catch{
    notice.textContent=source.kind==='image'?'Fotku sa nepodarilo načítať. Skús JPG alebo PNG.':'Súbor sa stále nedá prečítať. Stiahni originál do zariadenia a skús znova.';
    return;
  }
  if(!motionExport.open||source!==missingSource||motionEncoding||busy||playing)return;
  checkpoint();
  for(const c of clips){
    if(c.file===old){
      const url=URL.createObjectURL(file);
      URL.revokeObjectURL(c.url);c.url=url;c.file=file;
      images.delete(c.id);thumbs.delete(c.id);
      if(photo){images.set(c.id,Promise.resolve(photo));makeThumb(c,photo)}
    }
    if(c.song?.file===old)c.song={...c.song,file};
    if(c.retainedSound?.file===old)c.retainedSound={...c.retainedSound,file};
  }
  if(broll.some(item=>item.file===old)){
    Broll.clearPreview();
    broll=broll.map(item=>item.file===old?{...item,file}:item);
  }
  if(music?.file===old){music={...music,file};musicBuffer=null}
  $('result').classList.add('hidden');
  missingSource=null;ui();preview();
  const saved=await Drafts.flush();
  if(motionExport.open&&!motionEncoding&&!missingSource)exportView('setup',saved?
    'Zdroj je pripojený a koncept uložený. Spusti export.':
    'Zdroj je pripojený. Koncept sa nepodarilo uložiť. Pred odchodom ho skús uložiť.',!saved);
};
async function motionEncode(instagram){
  if(motionEncoding||busy||playing||!clips.length)return;
  if(instagram){
    $('motionRatio').value='9:16';
    $('motionQuality').value='1080';
    $('motionFps').value='30';
    $('motionBitrate').value='auto';
  }
  const pro=$('qualityEngine').value==='precision';
  if(!pro&&clips.some(needsPersonAI)){
    $('motionSettings').open=true;
    exportView('setup','Duch AI a Neon AI vyžadujú režim PRO. Vyber ho v nastaveniach exportu.',true);
    return;
  }
  for(const [sheet,editor] of exportSettings)$(editor).value=$(sheet).value;
  motionExportMeta();
  motionCancelled=false;
  motionEncoding=true;
  const old=exportFile;
  $('motionCancel').disabled=false;
  exportView('render');
  exportProgress(0,pro?0:total(),pro?'frames':'time');
  exportPhase('Pripravujem export…');
  try{
    const error=await (pro?precisionExport():realtimeExport());
    $('motionCancel').disabled=true;
    if(motionCancelled){
      const message='Export je zastavený. Projekt ostal zachovaný.';
      status(message);
      exportView('setup',message);
      return;
    }
    const report=$('status').textContent;
    if(!exportFile||exportFile===old||$('result').classList.contains('hidden')){
      await offerRecovery(pro,error,report);
      return;
    }
    motionReadyFile=exportFile;
    $('motionPhase').textContent='Ukladám kópiu do Hotových videí…';
    await persistFinished(motionReadyFile);
    showFinishedExport(motionReadyFile);
    exportView('ready',pro&&aiStats.missed?report:'');
  }catch(e){
    exportView('setup',e.message||'Export zlyhal. Skús inú kvalitu videa.',true);
  }finally{motionEncoding=false}
}
function releaseFinishedPreview(){
  if(finishedPreviewURL){
    const player=$('finishedPreview');
    player.ondurationchange=null;
    player.pause();
    player.removeAttribute('src');
    player.load();
    URL.revokeObjectURL(finishedPreviewURL);
    finishedPreviewURL=null;
  }
  motionReadyFile=null;
}
function showFinishedExport(file){
  finishedPreviewURL=URL.createObjectURL(file);
  const player=$('finishedPreview'),expected=total(),notice=$('durationNotice');
  const retry=$('qualityEngine').value==='realtime'&&+$('motionQuality').value>720?
    'Skús HD 720p pri 30 FPS.':'Skontroluj obraz a zvuk pred zdieľaním.';
  notice.hidden=true;
  player.ondurationchange=()=>{
    const actual=player.duration;
    if(!Number.isFinite(actual)||actual<=0)return;
    notice.hidden=Math.abs(actual-expected)<=.5;
    if(!notice.hidden)notice.textContent='Video má '+actual.toFixed(1)+' s, projekt má '+expected.toFixed(1)+' s. '+retry;
  };
  player.src=finishedPreviewURL;
  $('finishedName').textContent=file.name+' · '+(file.size/1048576).toFixed(1)+' MB';
  $('finishedLocation').textContent=finishedSaved?
    'Kópia uložená vo Flowcute → Hotové videá na tomto zariadení.':
    'Kópiu sa nepodarilo uložiť do Flowcutu. Pred zatvorením si video ulož alebo stiahni.';
  $('finishedLocation').classList.toggle('warning',!finishedSaved);
  const mp4=file.type.includes('mp4');
  $('saveToPhotos').disabled=!mp4;
  highlightDestination(!mp4&&exportDestination()==='photos'?'files':exportDestination());
  if(!mp4)$('finishedHint').textContent=destinationHint('photos',file);
}
function directFinishedDownload(file,node){
  const u=URL.createObjectURL(file),a=document.createElement('a');
  a.href=u;a.download=file.name;
  (node.closest('dialog')||document.body).append(a);
  a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),120000);
  node.textContent='Stiahnutie spustené. Skontroluj priečinok Stiahnuté alebo vybraný priečinok.';
}
async function saveFinishedFile(file,node){
  let stream;
  try{
    const ext=file.type.includes('mp4')?'.mp4':'.webm';
    const target=await window.showSaveFilePicker({
      suggestedName:file.name,
      types:[{description:'Video',accept:{[file.type]:[ext]}}]
    });
    stream=await target.createWritable();
    await stream.write(file);
    await stream.close();
    node.textContent='Súbor '+target.name+' je uložený vo vybranom priečinku.';
  }catch(e){
    if(stream)try{await stream.abort()}catch{}
    node.textContent=e.name==='AbortError'?'Ukladanie zrušené.':
      'Súbor sa nepodarilo uložiť. Skús iný priečinok alebo použi tlačidlo Stiahnuť.';
  }
}
async function shareFinished(file,node,destination){
  if(!file)return;
  node.textContent='';
  if(destination==='files'&&typeof window.showSaveFilePicker==='function'){
    return saveFinishedFile(file,node);
  }
  if(destination==='photos'&&!file.type.includes('mp4')){
    node.textContent=destinationHint('photos',file);
    return;
  }
  if(!fileShareable(file)){
    if(destination==='files')directFinishedDownload(file,node);
    else node.textContent='Tento prehliadač nevie zdieľať súbor priamo. Použi tlačidlo Stiahnuť pod videom.';
    return;
  }
  try{
    node.textContent=destinationHint(destination,file);
    await navigator.share({files:[file]});
    // The share sheet doesn't report which app or folder was picked.
    node.textContent=destination==='photos'?'Ak si vybral „Uložiť video“, skontroluj Fotky.':
      destination==='files'?'Skontroluj vybraný priečinok v Súboroch.':'Systémová ponuka zdieľania je zatvorená.';
  }catch(e){
    node.textContent=e.name==='AbortError'?'Výber bol zrušený. Môžeš vybrať iný cieľ.':
      'Systém nemohol zdieľať video. Skús ho stiahnuť ako súbor.';
  }
}
for(const [key,dest] of Object.entries(destinations)){
  const input=$('motionDestinations').querySelector('input[value="'+key+'"]');
  input.nextElementSibling.insertAdjacentHTML('afterbegin',svgIcon(dest.icon));
  input.onchange=motionExportMeta;
  const action=$(dest.button);
  iconButton(action,dest.icon,dest.action);
  action.setAttribute('aria-label',dest.label);
  action.onclick=()=>{
    $('finishedPreview').pause();
    highlightDestination(key);
    motionExport.scrollTop=0;
    shareFinished(motionReadyFile,$('motionExportStatus'),key);
  };
}
if(typeof navigator.share!=='function')$('motionDestinations').querySelector('input[value="files"]').checked=true;
for(const [sheet] of exportSettings)$(sheet).onchange=motionExportMeta;
$('qualityEngine').onchange=motionExportMeta;
$('motionExportClose').innerHTML=svgIcon('close');
iconButton($('motionGallery'),'export','Exportovať video');
iconButton($('motionInstagram'),'instagram','Export pre Reels · 1080p');
$('export').onclick=openMotionExport;
$('cineNavExport').onclick=()=>{if(clips.length){cineEditor();openMotionExport()}else openFinished()};
$('motionExportClose').onclick=()=>{if(!motionEncoding)motionExport.close()};
motionExport.addEventListener('cancel',e=>{if(motionEncoding)e.preventDefault()});
motionExport.addEventListener('close',releaseFinishedPreview);
$('motionCancel').onclick=()=>{
  if(!motionEncoding||!busy)return;
  motionCancelled=true;++token;v.pause();stopMusic();
  $('motionCancel').disabled=true;
  $('motionPhase').textContent='Zastavujem export…';
};
$('motionInstagram').onclick=()=>motionEncode(true);
$('motionGallery').onclick=()=>motionEncode(false);
$('motionAgain').onclick=()=>{
  releaseFinishedPreview();
  $('motionSettings').open=true;
  exportView('setup');
};
$('motionCaption').oninput=()=>{$('proCaption').value=$('motionCaption').value};
$('motionCopy').onclick=async()=>{
  try{
    await navigator.clipboard.writeText($('motionCaption').value);
    $('motionExportStatus').textContent='Popis skopírovaný.';
    motionExport.scrollTop=0;
  }catch{
    $('motionCaption').select();
    $('motionExportStatus').textContent='Skopíruj označený text ručne.';
  }
};
$('motionDownload').onclick=()=>{
  if(motionReadyFile){
    motionExport.scrollTop=0;
    directFinishedDownload(motionReadyFile,$('motionExportStatus'));
  }
};

// Completed exports have a separate lifetime from projects and their drafts.
function finishedFile(rec){
  return rec.file instanceof File?rec.file:new File([rec.file],rec.name,{type:rec.type});
}
async function persistFinished(file){
  finishedSaved=false;
  const rec={
    recordType:'finished-video', id:crypto.randomUUID?.()||String(Date.now()),
    name:file.name, type:file.type, file, created:Date.now(), duration:total(),
    bytes:file.size, thumb:$('motionExportImage').src
  };
  try{
    await store('readwrite',o=>o.put(rec,'finished:'+rec.id));
    finishedSaved=true;
    refreshFinished().catch(()=>{});
  }catch{ /* The ready screen keeps the in-memory file and warns before leaving. */ }
}
function releaseFinishedList(){
  for(const video of $('finishedList').querySelectorAll('video')){
    video.pause();video.removeAttribute('src');video.load();
  }
  for(const url of finishedURLs)URL.revokeObjectURL(url);
  finishedURLs=[];
  $('finishedList').replaceChildren();
}
function showFinishedList(){
  releaseFinishedList();
  const list=$('finishedList');
  if(!finishedRecords.length){list.textContent='Zatiaľ nemáš uložený export.';return}
  for(const rec of finishedRecords){
    const file=finishedFile(rec), url=URL.createObjectURL(file);
    finishedURLs.push(url);
    const row=studioNode('div','finished-row'), player=studioNode('div','finished-player');
    const video=document.createElement('video');
    video.controls=true;video.playsInline=true;video.preload='none';video.src=url;
    if(rec.thumb)video.poster=rec.thumb;
    video.onplay=()=>{for(const other of list.querySelectorAll('video'))if(other!==video)other.pause()};
    const expand=studioNode('button','expand-control');
    expand.innerHTML=svgIcon('expand');
    expand.title='Celá obrazovka';
    expand.setAttribute('aria-label','Celá obrazovka');
    expand.onclick=()=>openFullVideo(video);
    player.append(video,expand);
    const title=studioNode('h3','',rec.name);
    const meta=studioNode('small','',new Date(rec.created).toLocaleString('sk-SK')+' · '+(rec.bytes/1048576).toFixed(1)+' MB');
    const actions=studioNode('div','destination-grid'), tools=studioNode('div','finished-tools');
    const feedback=studioNode('p','smallnote');
    feedback.setAttribute('role','status');
    for(const [key,dest] of Object.entries(destinations)){
      const button=document.createElement('button');
      iconButton(button,dest.icon,dest.action);
      button.setAttribute('aria-label',dest.label);
      button.disabled=key==='photos'&&!file.type.includes('mp4');
      button.onclick=()=>{video.pause();shareFinished(file,feedback,key)};
      actions.append(button);
    }
    const download=studioNode('button','','Stiahnuť'), del=studioNode('button','danger','Odstrániť');
    download.onclick=()=>directFinishedDownload(file,feedback);
    del.onclick=async()=>{
      if(!confirm('Odstrániť túto lokálnu kópiu z FLOWCUT?'))return;
      try{
        await store('readwrite',o=>o.delete('finished:'+rec.id));
        await refreshFinished();
        if(finishedDialog.open)showFinishedList();
      }catch(e){feedback.textContent=e.message}
    };
    tools.append(download,del);
    row.append(player,title,meta,actions,feedback,tools);
    list.append(row);
  }
}
async function refreshFinished(){
  const items=await store('readonly',o=>o.getAll());
  finishedRecords=items.filter(x=>x?.recordType==='finished-video'&&x.file).sort((a,b)=>b.created-a.created);
  const home=$('finishedHome');
  home.replaceChildren();
  if(!finishedRecords.length){
    home.append(studioNode('div','cine-empty','Dokončené exporty sa automaticky zobrazia tu.'));
    return;
  }
  for(const rec of finishedRecords.slice(0,3)){
    const b=document.createElement('button');
    if(rec.thumb){const im=document.createElement('img');im.src=rec.thumb;im.alt='';b.append(im)}
    b.append(studioNode('strong','',rec.name),studioNode('small','',(rec.bytes/1048576).toFixed(1)+' MB'));
    b.onclick=openFinished;b.title=rec.name;
    home.append(b);
  }
}
async function openFinished(){
  if(busy||playing)return;
  $('finishedStatus').textContent='';
  if(!finishedDialog.open)finishedDialog.showModal();
  try{await refreshFinished();if(finishedDialog.open)showFinishedList()}
  catch(e){$('finishedStatus').textContent='Knižnicu nemožno načítať. '+e.message}
}
$('finishedOpen').onclick=openFinished;
$('finishedClose').onclick=()=>finishedDialog.close();
finishedDialog.addEventListener('close',releaseFinishedList);
const finishRefreshBase=cineRefresh;
cineRefresh=async function(){await finishRefreshBase();try{await refreshFinished()}catch{}};
refreshFinished().catch(()=>{});
