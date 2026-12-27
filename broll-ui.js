const BrollUI=(()=>{
 'use strict';
 const dialog=studioNode('dialog','cine-modal');
 dialog.id='brollDialog';
 dialog.setAttribute('aria-labelledby','brollTitle');
 dialog.innerHTML='<h2 id="brollTitle">Prekrývací záber (B-roll)</h2>'+
  '<label>Prekrytie<select id="brollSelect"></select></label>'+
  '<button type="button" id="brollBrowse">Vybrať video alebo fotku</button>'+
  '<input type="file" id="brollFile" accept="image/*,video/*,.mov,.mp4,.m4v,.webm" hidden>'+
  '<p id="brollName" class="smallnote"></p>'+
  '<label>Začiatok na časovej osi (s)<input id="brollAt" inputmode="decimal"></label>'+
  '<label>Začiatok v zdrojovom videu (s)<input id="brollOffset" inputmode="decimal"></label>'+
  '<label>Dĺžka prekrytia (s)<input id="brollLength" inputmode="decimal"></label>'+
  '<p id="brollStatus" class="smallnote" role="status"></p>'+
  '<div class="actions"><button type="button" class="primary" id="brollSave">Použiť</button>'+
  '<button type="button" id="brollDelete">Odstrániť</button>'+
  '<button type="button" id="brollClose">Zavrieť</button></div>';
 document.body.append(dialog);
 const field=$('brollSelect'),notice=$('brollStatus'),input=$('brollFile');
 const format=n=>String(Number(n.toFixed(3))).replace('.',',');
 const number=id=>$(id).value.trim()?Number($(id).value.trim().replace(',','.')):NaN;
 const blocked=()=>busy||playing;
 let edited,asset,read=0,reading=false;
 function populate(item){
  read++;reading=false;edited=item;
  asset=item||null;
  field.value=item?.id||'';
  $('brollAt').value=format(item?.at??Math.min(Number($('projectSeek').value),Math.max(0,total()-.1)));
  $('brollOffset').value=format(item?.offset??0);
  $('brollLength').value=format(item?.length??Math.max(.1,Math.min(1,total()-number('brollAt'))));
  $('brollDelete').hidden=!item;
  $('brollName').textContent=item?.file.name||'Vyber súbor. Prekrytie bude bez zvuku.';
  $('brollOffset').disabled=item?.kind==='image';
  $('brollSave').disabled=!asset;
  notice.textContent='';
 }
 function open(item){
  if(blocked()||!clips.length||dialog.open)return;
  field.replaceChildren(new Option('Pridať nové prekrytie',''),...broll.map(row=>
   new Option(format(row.at)+' s · '+row.file.name,row.id)));
  populate(item);
  dialog.showModal();
 }
 field.onchange=()=>populate(broll.find(item=>item.id===field.value));
 $('brollBrowse').onclick=()=>{input.value='';input.click()};
 input.onchange=async()=>{
  const file=input.files[0];if(!file)return;
  const serial=++read;
  reading=true;$('brollSave').disabled=true;notice.textContent='Načítavam náhľad…';
  const kind=file.type.startsWith('image/')||/\.(jpe?g|png|heic|heif|webp|gif)$/i.test(file.name)?'image':'video';
  const player=Broll.picturePlayer({file,kind});
  try{
   const media=await player.seek(0);
   if(serial!==read||!dialog.open)return;
   const duration=kind==='video'?media.duration:0;
   if(kind==='video'&&(!Number.isFinite(duration)||duration<.1))
    throw Error('Video musí mať aspoň 0,1 s.');
   const preview=document.createElement('canvas');
   preview.width=96;preview.height=54;
   preview.getContext('2d').drawImage(media,0,0,96,54);
   asset={file,kind,duration,thumb:preview.toDataURL('image/jpeg',.65)};
   $('brollName').textContent=file.name;
   $('brollOffset').disabled=kind==='image';$('brollOffset').value='0';
   if(kind==='video'&&number('brollLength')>duration)$('brollLength').value=format(Math.floor(duration*1000)/1000);
   notice.textContent=kind==='video'?'Dĺžka zdroja '+format(duration)+' s.':'';
  }catch(error){if(serial===read)notice.textContent='Súbor sa nepodarilo pridať. '+error.message}
  finally{
   player.close();
   if(serial===read){reading=false;$('brollSave').disabled=!asset}
  }
 };
 $('brollClose').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{read++;reading=false;asset=null;edited=null;input.value=''});
 function refresh(at){
  $('result').classList.add('hidden');
  ui();studioSeek(at);
 }
 $('brollSave').onclick=()=>{
  if(reading||blocked()||!asset)return;
  const at=number('brollAt'),length=number('brollLength'),offset=asset.kind==='image'?0:number('brollOffset');
  if(![at,length,offset].every(Number.isFinite)||at<0||offset<0||length<.1){
   notice.textContent='Zadaj platné časy a dĺžku aspoň 0,1 s.';return;
  }
  if(at+length>total()+.00001){
   notice.textContent='Maximálna dĺžka od tejto pozície je '+format(Math.max(0,total()-at))+' s.';return;
  }
  if(asset.kind==='video'&&offset+length>asset.duration+.00001){
   notice.textContent='V zdrojovom videu zostáva od tejto pozície '+format(Math.max(0,asset.duration-offset))+' s.';return;
  }
  checkpoint();
  const item={id:edited?.id||crypto.randomUUID(),file:asset.file,kind:asset.kind,duration:asset.duration,
   thumb:asset.thumb,at,length,offset};
  broll=edited?broll.map(existing=>existing===edited?item:existing):[...broll,item];
  dialog.close();refresh(at);
 };
 $('brollDelete').onclick=()=>{
  if(!edited||blocked())return;
  checkpoint();
  const at=edited.at;
  broll=broll.filter(item=>item!==edited);
  Broll.clearPreview();dialog.close();refresh(at);
 };
 function button(){
  const el=studioNode('button','broll-add','＋ B-roll');
  el.type='button';el.disabled=!clips.length||blocked();el.onclick=()=>open();
  el.title='Pridať prekrývací záber';
  return el;
 }
 function draw(rail,pixels){
  const duration=total();
  for(const item of broll){
   if(item.at>=duration)continue;
   const el=studioNode('button','broll-block');
   el.type='button';el.disabled=blocked();
   const title=item.file.name+' · '+format(item.length)+' s';
   el.title=title+' · Ťukni na úpravu alebo potiahni';
   el.setAttribute('aria-label',title);
   if(item.thumb){const image=studioNode('img');image.alt='';image.src=item.thumb;el.append(image)}
   el.append(studioNode('span','',title));
   const width=Math.min(duration-item.at,item.length);
   const place=n=>pixels?n*pixels+'px':(100*n/duration)+'%';
   el.style.left=place(item.at);el.style.width=place(width);
   let drag;
   el.onpointerdown=e=>{
    if(el.disabled||!e.isPrimary||e.button!==0)return;
    const px=pixels||rail.clientWidth/duration;
    if(px<=0)return;
    drag={id:e.pointerId,x:e.clientX,at:item.at,px,moved:false};
    el.setPointerCapture(e.pointerId);
   };
   el.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const delta=e.clientX-drag.x;
    if(!drag.moved&&Math.abs(delta)<5)return;
    drag.moved=true;
    drag.at=Math.max(0,Math.min(Math.max(0,total()-item.length),item.at+delta/drag.px));
    el.style.left=place(drag.at);
   };
   el.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const {at,moved}=drag;drag=null;
    if(moved&&Math.abs(at-item.at)>.0005&&!blocked()){
     checkpoint();
     broll=broll.map(existing=>existing===item?{...existing,at}:existing);
     refresh(at);
    }else if(!moved)open(item);
   };
   el.onpointercancel=()=>{drag=null;el.style.left=place(item.at)};
   el.onclick=e=>{if(e.detail===0)open(item)};
   rail.append(el);
  }
 }
 const mobileButton=button();$('mobileTracks').append(mobileButton);
 const lockBase=lock;lock=function(...args){lockBase(...args);mobileButton.disabled=!clips.length||blocked()};
 queueMicrotask(()=>{studioSignature='';ui()});
 return {draw,button};
})();
