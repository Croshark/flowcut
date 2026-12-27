/* Direct music placement and volume automation shared by both timelines. */
const AudioTimeline=(()=>{
 'use strict';
 const dialog=studioNode('dialog','cine-modal');
 dialog.id='audioAutomation';
 dialog.setAttribute('aria-labelledby','audioAutomationTitle');
 dialog.innerHTML='<h2 id="audioAutomationTitle">Hlasitosť v čase</h2>'+
  '<label>Stopa<select id="automationTrack"><option value="musicPoints">Hudba</option><option value="voicePoints">Pôvodný zvuk videa</option></select></label>'+
  '<label>Pozícia <output id="automationTime"></output><input id="automationPosition" type="range" min="0" step="0.01"></label>'+
  '<label>Hlasitosť <output id="automationLevelText"></output><input id="automationLevel" type="range" min="0" max="100" step="1"></label>'+
  '<p class="smallnote">Posuň pozíciu, nastav hlasitosť a ulož bod. Medzi bodmi sa bude meniť plynulo.</p>'+
  '<div class="actions"><button type="button" class="primary" id="automationSave">Uložiť bod</button>'+
  '<button type="button" id="automationRemove" hidden>Odstrániť bod</button>'+
  '<button type="button" id="automationClose">Hotovo</button></div><div id="automationList"></div>';
 document.body.append(dialog);
 const track=$('automationTrack'),position=$('automationPosition'),level=$('automationLevel');
 const points=()=>musicSettings[track.value]||[];
 const blocked=()=>busy||playing;
 const format=n=>Number(n.toFixed(2)).toLocaleString('sk-SK')+' s';
 const nearest=()=>points().find(point=>Math.abs(point.at-Number(position.value))<.005);
 function sync(loadLevel){
  $('automationTime').textContent=format(Number(position.value));
  if(loadLevel)level.value=Math.round(automationValue(points(),Number(position.value)));
  $('automationLevelText').textContent=level.value+' %';
  $('automationRemove').hidden=!nearest();
 }
 function list(){
  const host=$('automationList');host.replaceChildren();
  for(const point of points()){
   const button=studioNode('button','automation-point','◆ '+format(point.at)+' · '+point.level+' %');
   button.type='button';
   button.disabled=point.at>total();
   button.onclick=()=>{position.value=point.at;sync(true)};
   host.append(button);
  }
  sync(true);
 }
 function open(key,at=Number($('projectSeek').value)){
  if(blocked()||!clips.length||dialog.open)return;
  track.value=key;position.max=total();position.value=at;list();
  dialog.showModal();
 }
 track.onchange=list;position.oninput=()=>sync(true);level.oninput=()=>sync(false);
 $('automationSave').onclick=()=>{
  if(blocked())return;
  checkpoint();
  const old=nearest();
  const point={at:old?.at??Number(position.value),level:Number(level.value)};
  musicSettings[track.value]=[...points().filter(p=>p!==old),point].sort((a,b)=>a.at-b.at);
  $('result').classList.add('hidden');ui();list();
 };
 $('automationRemove').onclick=()=>{
  const point=nearest();
  if(!point||blocked())return;
  checkpoint();musicSettings[track.value]=points().filter(p=>p!==point);
  $('result').classList.add('hidden');ui();list();
 };
 $('automationClose').onclick=()=>{
  const at=Number(position.value);
  dialog.close();studioSeek(at);
 };
 function button(key){
  const button=studioNode('button','automation-open','◆ Hlasitosť v čase');
  button.type='button';
  button.disabled=blocked()||!clips.length;
  button.onclick=()=>open(key);
  return button;
 }
 function markers(rail,key,toPosition){
  for(const point of musicSettings[key]||[]){
   if(point.at>total())continue;
   const el=studioNode('button','automation-marker','◆');
   el.type='button';el.disabled=blocked();el.style.left=toPosition(point.at);
   el.title=format(point.at)+' · '+point.level+' %';
   el.setAttribute('aria-label','Bod hlasitosti '+el.title);
   el.onclick=()=>open(key,point.at);
   rail.append(el);
  }
 }
 function bind(el,slot,pixels,onTap){
  const c=slot.c,own=!!c.song;
  if(c.noSong||(!own&&!music))return;
  el.classList.add('music-draggable');
  el.title=(own?c.song.file.name:music.file.name)+' · Potiahni na posun';
  let drag,suppress=false;
  el.addEventListener('pointerdown',e=>{
   if(blocked()||!e.isPrimary||e.button!==0)return;
   e.stopPropagation();
   const px=pixels||el.parentElement.clientWidth/total();
   if(!px)return;
   el.setPointerCapture(e.pointerId);
   drag={id:e.pointerId,x:e.clientX,px,initial:own?c.songAt||0:musicSettings.musicAt||0,moved:false};
   drag.value=drag.initial;
   suppress=false;
  });
  el.addEventListener('pointermove',e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const dx=e.clientX-drag.x;
   if(!drag.moved&&Math.abs(dx)<5)return;
   drag.moved=true;
   const limit=own?slot.length:total();
   drag.value=Math.max(0,Math.min(Math.max(0,limit-.1),drag.initial+dx/drag.px));
   const delta=drag.value-drag.initial;
   const siblings=own?[el]:el.parentElement.querySelectorAll('.music-draggable[data-project="true"]');
   for(const block of siblings)block.style.transform='translateX('+delta*drag.px+'px)';
  });
  function reset(){
   const siblings=own?[el]:el.parentElement.querySelectorAll('.music-draggable[data-project="true"]');
   for(const block of siblings)block.style.transform='';
  }
  el.dataset.project=String(!own);
  el.addEventListener('pointerup',e=>{
   if(!drag||drag.id!==e.pointerId)return;
   e.stopPropagation();
   const {moved,value,initial}=drag;drag=null;reset();
   suppress=moved;
   if(!moved){onTap?.(e);return}
   if(blocked()||Math.abs(value-initial)<.0005)return;
   checkpoint();
   if(own)c.songAt=value;
   else musicSettings.musicAt=value;
   $('result').classList.add('hidden');ui();
   studioSeek((own?slot.start:0)+value);
  });
  el.addEventListener('pointercancel',()=>{drag=null;reset()});
  el.addEventListener('click',e=>{
   if(suppress){e.preventDefault();e.stopImmediatePropagation();suppress=false}
  },true);
 }
 queueMicrotask(()=>{studioSignature='';ui()});
 return {button,markers,bind};
})();
