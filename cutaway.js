/* Replace picture over a selected interval, retaining the original timeline sound. */
(()=>{
 'use strict';
 const dialog=studioNode('dialog','cine-modal');
 dialog.id='cutawayDialog';
 dialog.setAttribute('aria-labelledby','cutawayTitle');
 dialog.innerHTML='<h2 id="cutawayTitle">Vložiť obraz, ponechať zvuk</h2>'+
  '<p id="cutawayAt" class="smallnote"></p>'+
  '<label>Náhradný záber<select id="cutawaySource"></select></label>'+
  '<button type="button" id="cutawayBrowse">Vybrať iné video</button>'+
  '<input type="file" id="cutawayFile" accept="video/*,.mov,.mp4,.m4v,.mkv,.webm" hidden>'+
  '<p id="cutawayName" class="smallnote"></p>'+
  '<label>Začiatok v náhradnom videu (s)<input type="number" id="cutawayOffset" min="0" step="0.01" value="0"></label>'+
  '<label>Dĺžka vloženého obrazu (s)<input type="number" id="cutawayLength" min="0.1" step="0.01" value="1"></label>'+
  '<p id="cutawayStatus" class="smallnote" role="status"></p>'+
  '<div class="actions"><button type="button" class="primary" id="cutawayApply">Vložiť obraz</button>'+
  '<button type="button" id="cutawayClose">Zrušiť</button></div>';
 document.body.append(dialog);
 const openButton=studioNode('button','', 'Vložiť obraz · ponechať zvuk');
 openButton.id='openCutaway';
 $('split').after(openButton);
 const mobile=studioNode('button','','Vložiť obraz · ponechať zvuk');
 mobile.id='mtCutaway';
 $('mobileTracks').append(mobile);
 let target, cursor, chosenFile, running=false;
 const notice=$('cutawayStatus'), source=$('cutawaySource'), upload=$('cutawayFile');
 function open(){
  if(current()?.kind!=='video'||busy||playing)return;
  target=current();cursor=scrubPosition;
  const at=studioClipPlan(clips)[idx].start+(cursor-target.start)/target.speed;
  $('cutawayAt').textContent='Čas na osi '+at.toFixed(2)+' s. Dĺžka projektu zostane rovnaká.';
  source.replaceChildren(new Option('Vyber video z projektu',''));
  clips.forEach((clip,i)=>{
   if(clip.kind==='video'&&clip!==target)source.add(new Option((i+1)+' · '+clip.file.name,clip.id));
  });
  chosenFile=null;notice.textContent='';$('cutawayName').textContent='';
  $('cutawayOffset').value='0';$('cutawayLength').value='1';
  dialog.showModal();
 }
 openButton.onclick=mobile.onclick=open;
 $('cutawayBrowse').onclick=()=>{upload.value='';upload.click()};
 upload.onchange=()=>{
  if(!upload.files[0])return;
  chosenFile=upload.files[0];source.value='';
  $('cutawayName').textContent=chosenFile.name;
  $('cutawayOffset').value='0';
 };
 source.onchange=()=>{
  const clip=clips.find(c=>c.id===source.value);
  chosenFile=clip?.file;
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

 $('cutawayApply').onclick=async()=>{
  if(running||busy||playing||current()!==target)return;
  if(!chosenFile){notice.textContent='Vyber náhradné video.';return}
  const seconds=Number($('cutawayLength').value),offset=Number($('cutawayOffset').value);
  if(!Number.isFinite(seconds)||seconds<.1||!Number.isFinite(offset)||offset<0){
   notice.textContent='Zadaj platný začiatok a dĺžku aspoň 0,1 s.';return;
  }
  // Suppress tiny numerical fragments at the ends of the original.
  const start=Math.max(target.start,cursor);
  const end=start+seconds*target.speed;
  if(end>target.end+1e-6){
   notice.textContent='V tomto mieste už klip nemá '+seconds+' s. Posuň kurzor skôr alebo skráť vložený obraz.';return;
  }
  const picked=chosenFile;
  running=busy=true;lock();
  for(const el of dialog.querySelectorAll('button,input,select'))el.disabled=true;
  const url=URL.createObjectURL(picked);
  const probe=document.createElement('video');probe.preload='metadata';probe.playsInline=true;
  let committed=false;
  try{
   notice.textContent='Overujem náhradný záber…';
   if(!target.retainedSound)await audio();
   await event(probe,'loadedmetadata',()=>probe.src=url);
   const duration=probe.duration;
   if(!Number.isFinite(duration)||offset+seconds>duration+1e-6)
    throw Error('Náhradné video je od zvoleného začiatku príliš krátke.');
   let retained=target.retainedSound;
   if(!retained){
    const {file,delay}=await extractVideoSound(target.file,progress=>{
     notice.textContent='Zachovávam pôvodný zvuk · '+Math.floor(progress*100)+' %';
    });
    retained={file,offset:-delay,factor:1};
   }
   const points=[target.start];
   if(start-target.start>1e-6)points.push(start);
   const insertIndex=points.length-1;
   points.push(Math.min(target.end,end));
   if(target.end-end>1e-6)points.push(target.end);
   const parts=FlowReels.parts(target,points,points.slice(1).map(()=>target.speed));
   const previousUrl=target.url;
   const inserted=parts[insertIndex];
   const cutaway={...inserted,id:crypto.randomUUID(),file:picked,url,duration,start:offset,
    end:offset+(inserted.end-inserted.start)/target.speed,speed:1,
    retainedSound:{...retained,factor:retained.factor*target.speed,
     offset:retained.offset+(inserted.start-offset*target.speed)*retained.factor}};
   const replacement=parts.map((part,i)=>i===insertIndex?cutaway:
    {...copyClip(part),retainedSound:retained});
   busy=false;checkpoint();
   const index=clips.indexOf(target);
   clips.splice(index,1,...replacement);
   URL.revokeObjectURL(previousUrl);
   images.delete(target.id);thumbs.delete(target.id);
   idx=index+insertIndex;scrubPosition=cutaway.start;
   $('result').classList.add('hidden');
   committed=true;dialog.close();preview();
   status('Náhradný obraz vložený. Pôvodný zvuk pokračuje.');
  }catch(error){notice.textContent=error.message}
  finally{
   probe.removeAttribute('src');probe.load();
   if(!committed)URL.revokeObjectURL(url);
   running=busy=false;
   for(const el of dialog.querySelectorAll('button,input,select'))el.disabled=false;
   ui();
  }
 };
})();
