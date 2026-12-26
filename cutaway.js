/* Replace picture over a selected interval, retaining the original timeline sound. */
(()=>{
 'use strict';
 const dialog=studioNode('dialog','cine-modal');
 dialog.id='cutawayDialog';
 dialog.setAttribute('aria-labelledby','cutawayTitle');
 dialog.innerHTML='<h2 id="cutawayTitle">Vložiť obraz, ponechať zvuk</h2>'+
  '<label>Začiatok na časovej osi (s)<input type="text" inputmode="decimal" id="cutawayTimelineAt"></label>'+
  '<p id="cutawayAt" class="smallnote"></p>'+
  '<label>Náhradný záber<select id="cutawaySource"></select></label>'+
  '<button type="button" id="cutawayBrowse">Vybrať iné video</button>'+
  '<input type="file" id="cutawayFile" accept="video/*,.mov,.mp4,.m4v,.mkv,.webm" hidden>'+
  '<p id="cutawayName" class="smallnote"></p>'+
  '<label>Začiatok v náhradnom videu (s)<input type="text" inputmode="decimal" id="cutawayOffset" value="0"></label>'+
  '<label>Dĺžka vloženého obrazu (s)<input type="text" inputmode="decimal" id="cutawayLength" value="1"></label>'+
  '<p id="cutawayStatus" class="smallnote" role="status"></p>'+
  '<button type="button" id="cutawayFit" hidden></button>'+
  '<div class="actions"><button type="button" class="primary" id="cutawayApply">Vložiť obraz</button>'+
  '<button type="button" id="cutawayClose">Zrušiť</button></div>';
 document.body.append(dialog);
 const openButton=studioNode('button','', 'Vložiť obraz · ponechať zvuk');
 openButton.id='openCutaway';
 $('split').after(openButton);
 const mobile=studioNode('button','','Vložiť obraz · ponechať zvuk');
 mobile.id='mtCutaway';
 $('mobileTracks').append(mobile);
 let target, chosenFile, running=false;
 const notice=$('cutawayStatus'), source=$('cutawaySource'), upload=$('cutawayFile');
 const timelineAt=$('cutawayTimelineAt'), length=$('cutawayLength'), sourceAt=$('cutawayOffset');
 const fit=$('cutawayFit');
 const number=value=>value.trim()===''?NaN:Number(value.trim().replace(',','.'));
 const display=value=>value.toFixed(2).replace('.',',');
 const floorMillis=value=>Math.floor((value+1e-8)*1000)/1000;
 function timeHint(){
  const start=number(timelineAt.value);
  $('cutawayAt').textContent=Number.isFinite(start)&&start>=0&&start<=total()?
   'Na osi zostáva '+display(total()-start)+' s. Vložený obraz môže pokračovať cez viac klipov.':
   'Zadaj pozíciu na časovej osi od 0 do '+display(total())+' s.';
 }
 function suggest(label,action){
  fit.textContent=label;fit.hidden=false;
  fit.onclick=()=>{action();fit.hidden=true;notice.textContent='';timeHint()};
 }
 for(const field of [timelineAt,length,sourceAt])field.oninput=()=>{
  fit.hidden=true;notice.textContent='';timeHint();
 };
 function open(){
  if(current()?.kind!=='video'||busy||playing)return;
  target=current();
  const slot=studioClipPlan(clips)[idx];
  const at=slot.start+Math.max(0,Math.min(slot.length,(scrubPosition-target.start)/target.speed));
  timelineAt.value=String(at);timeHint();
  fit.hidden=true;
  source.replaceChildren(new Option('Vyber video z projektu',''));
  clips.forEach((clip,i)=>{
   if(clip.kind==='video'&&clip!==target)source.add(new Option((i+1)+' · '+clip.file.name,clip.id));
  });
  chosenFile=null;upload.value='';notice.textContent='';$('cutawayName').textContent='';
  $('cutawayOffset').value='0';$('cutawayLength').value='1';
  dialog.showModal();
 }
 openButton.onclick=mobile.onclick=open;
 $('cutawayBrowse').onclick=()=>{upload.value='';upload.click()};
 upload.onchange=()=>{
  if(!upload.files[0])return;
  chosenFile=upload.files[0];source.value='';fit.hidden=true;notice.textContent='';
  $('cutawayName').textContent=chosenFile.name;
  $('cutawayOffset').value='0';
 };
 source.onchange=()=>{
  const clip=clips.find(c=>c.id===source.value);
  chosenFile=clip?.file;fit.hidden=true;notice.textContent='';
  $('cutawayName').textContent='';
  $('cutawayOffset').value=clip?.start??0;
 };
 $('cutawayClose').onclick=()=>dialog.close();
 dialog.addEventListener('cancel',e=>{if(running)e.preventDefault()});
 function sync(){
  const unavailable=current()?.kind!=='video';
  for(const button of [openButton,mobile]){
   button.hidden=unavailable;button.disabled=busy||playing;
  }
 }
 const baseLock=lock;lock=function(...args){baseLock(...args);sync()};
 sync();

 function affectedClips(at,end){
  return studioClipPlan(clips).filter(slot=>slot.end>at+1e-7&&slot.start<end-1e-7);
 }

 async function soundsFor(slots){
  const files=new Map(), sounds=new Map();
  for(const {c} of slots){
   if(c.retainedSound){sounds.set(c,c.retainedSound);continue}
   if(c.kind!=='video')continue;
   if(!files.has(c.file)){
    const extracted=await extractVideoSound(c.file,progress=>{
     notice.textContent='Zachovávam pôvodný zvuk · '+Math.floor(progress*100)+' %';
    },{allowSilent:true});
    files.set(c.file,extracted?{file:extracted.file,offset:-extracted.delay,factor:1}:null);
   }
   sounds.set(c,files.get(c.file));
  }
  return sounds;
 }

 function buildReplacement(slots,sounds,at,end,offset,file,duration,urls){
  const replacement=[];
  let firstInsert=-1;
  for(const slot of slots){
   const {c}=slot;
   const a=Math.max(slot.start,at),b=Math.min(slot.end,end);
   const start=a-slot.start>1e-7?c.start+(a-slot.start)*c.speed:c.start;
   const stop=slot.end-b>1e-7?c.start+(b-slot.start)*c.speed:c.end;
   const points=[c.start];
   if(start>c.start)points.push(start);
   const insertIndex=points.length-1;
   points.push(stop);
   if(stop<c.end)points.push(c.end);
   const parts=FlowReels.parts(c,points,points.slice(1).map(()=>c.speed));
   const retained=sounds.get(c);
   for(let i=0;i<parts.length;i++){
    const part=parts[i];
    if(i!==insertIndex){
     const copy=copyClip(part);urls.push(copy.url);
     if(retained)copy.retainedSound=retained;
     replacement.push(copy);
     continue;
    }
    const sourceStart=offset+a-at;
    const url=URL.createObjectURL(file);urls.push(url);
    const insert={...part,id:crypto.randomUUID(),file,url,duration,kind:'video',start:sourceStart,
     end:sourceStart+FlowReels.length(part),speed:1};
    if(retained)insert.retainedSound={...retained,factor:retained.factor*c.speed,
     offset:retained.offset+(part.start-sourceStart*c.speed)*retained.factor};
    else insert.sound='off';
    if(firstInsert>=0){insert.transition='none';insert.clipFadeIn=0}
    else firstInsert=replacement.length;
    if(b<end-1e-7)insert.clipFadeOut=0;
    replacement.push(insert);
   }
  }
  return {replacement,firstInsert};
 }

 $('cutawayApply').onclick=async()=>{
  if(running||busy||playing||current()!==target)return;
  fit.hidden=true;
  if(!chosenFile){notice.textContent='Vyber náhradné video.';return}
  const seconds=number(length.value),offset=number(sourceAt.value),at=number(timelineAt.value);
  if(!Number.isFinite(seconds)||seconds<.1||!Number.isFinite(offset)||offset<0||
     !Number.isFinite(at)||at<0||at>total()){
   notice.textContent='Skontroluj začiatky a zadaj dĺžku aspoň 0,1 s.';return;
  }
  const end=at+seconds,remaining=total()-at;
  if(end>total()+1e-7){
   notice.textContent='Do konca projektu zostáva '+display(remaining)+' s. Skráť záber alebo posuň jeho začiatok na osi skôr.';
   if(total()>=seconds)suggest('Posunúť začiatok skôr',()=>{timelineAt.value=String(floorMillis(total()-seconds))});
   return;
  }
  const slots=affectedClips(at,end), picked=chosenFile;
  running=busy=true;lock();
  for(const el of dialog.querySelectorAll('button,input,select'))el.disabled=true;
  const probeURL=URL.createObjectURL(picked), urls=[];
  const probe=document.createElement('video');probe.preload='metadata';probe.playsInline=true;
  let committed=false;
  try{
   notice.textContent='Overujem náhradný záber…';
   if(slots.some(({c})=>c.kind==='video'&&!c.retainedSound))await audio();
   try{await event(probe,'loadedmetadata',()=>probe.src=probeURL)}
   catch{throw Error('Náhradné video sa nedá načítať. Skús ten istý súbor zo Súborov alebo verziu MP4.')}
   const duration=probe.duration;
   if(!Number.isFinite(duration)||duration<=0)throw Error('Náhradné video nemá čitateľnú dĺžku.');
   if(offset+seconds>duration+1e-7){
    const available=Math.max(0,duration-offset);
    notice.textContent='Od '+display(offset)+' s má náhradné video len '+display(available)+' s. Zvoľ skorší začiatok alebo kratšiu dĺžku.';
    if(duration>=seconds)suggest('Posunúť začiatok v náhradnom videu',()=>{sourceAt.value=String(floorMillis(duration-seconds))});
    return;
   }
   const sounds=await soundsFor(slots);
   const {replacement,firstInsert}=buildReplacement(slots,sounds,at,end,offset,picked,duration,urls);
   busy=false;checkpoint();
   const index=slots[0].index;
   clips.splice(index,slots.length,...replacement);
   for(const {c} of slots){
    URL.revokeObjectURL(c.url);images.delete(c.id);thumbs.delete(c.id);
   }
   idx=index+firstInsert;scrubPosition=current().start;
   $('result').classList.add('hidden');
   committed=true;dialog.close();preview();
   status('Náhradný obraz vložený. Pôvodný zvuk pokračuje.');
  }catch(error){notice.textContent=error.message}
  finally{
   probe.removeAttribute('src');probe.load();URL.revokeObjectURL(probeURL);
   if(!committed)for(const url of urls)URL.revokeObjectURL(url);
   running=busy=false;
   for(const el of dialog.querySelectorAll('button,input,select'))el.disabled=false;
   ui();
  }
 };
})();
