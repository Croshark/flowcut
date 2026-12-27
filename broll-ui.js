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
  '<canvas id="brollPreview" width="270" height="152" aria-label="Náhľad začiatku prekrytia" hidden></canvas>'+
  '<label id="brollSourceControl" hidden>Posuň začiatok v zdrojovom videu <output id="brollSourceTime"></output><input id="brollSourcePosition" type="range" min="0" step="0.01"></label>'+
  '<details id="brollExact"><summary>Presné časy</summary>'+
  '<label>Začiatok na časovej osi (s)<input id="brollAt" inputmode="decimal"></label>'+
  '<label>Začiatok v zdrojovom videu (s)<input id="brollOffset" inputmode="decimal"></label>'+
  '<label>Dĺžka prekrytia (s)<input id="brollLength" inputmode="decimal"></label></details>'+
  '<p id="brollStatus" class="smallnote" role="status"></p>'+
  '<div class="actions"><button type="button" class="primary" id="brollSave">Použiť</button>'+
  '<button type="button" id="brollDelete">Odstrániť</button>'+
  '<button type="button" id="brollClose">Zavrieť</button></div>';
 document.body.append(dialog);
 const field=$('brollSelect'),notice=$('brollStatus'),input=$('brollFile');
 const format=n=>String(Number(n.toFixed(3))).replace('.',',');
 const number=id=>$(id).value.trim()?Number($(id).value.trim().replace(',','.')):NaN;
 const blocked=()=>busy||playing;
 let edited,asset,read=0,reading=false,quick=false;
 let player,previewGeneration=0,queue=Promise.resolve();
 const sourcePosition=$('brollSourcePosition'),viewer=$('brollPreview');
 function resetPreview(){
  previewGeneration++;player?.close();player=null;queue=Promise.resolve();viewer.hidden=true;
 }
 function previewSource(){
  const show=!!asset&&!quick;
  $('brollSourceControl').hidden=!show||asset.kind!=='video';
  if(!show){viewer.hidden=true;return}
  const offset=number('brollOffset')||0;
  sourcePosition.max=Math.max(0,asset.duration-(number('brollLength')||0));
  sourcePosition.value=offset;
  $('brollSourceTime').textContent=format(offset)+' s';
  const id=++previewGeneration;
  player??=Broll.picturePlayer(asset);
  const local=player;
  queue=queue.then(async()=>{
   if(id!==previewGeneration)return;
   try{
    const media=await local.seek(offset);
    if(id===previewGeneration){Broll.paint(viewer,media);viewer.hidden=false}
   }catch{if(id===previewGeneration)viewer.hidden=true}
  });
 }
 sourcePosition.oninput=()=>{
  $('brollOffset').value=format(Number(sourcePosition.value));previewSource();
 };
 $('brollOffset').onchange=$('brollLength').onchange=previewSource;
 function populate(item){
  resetPreview();read++;reading=false;edited=item;
  $('brollExact').open=false;
  asset=item||null;
  field.value=item?.id||'';
  $('brollAt').value=format(item?.at??Math.min(Number($('projectSeek').value),Math.max(0,total()-.1)));
  $('brollOffset').value=format(item?.offset??0);
  $('brollLength').value=format(item?.length??Math.max(.1,Math.min(1,total()-number('brollAt'))));
  $('brollDelete').hidden=!item;
  $('brollName').textContent=item?.file.name||'Vyber súbor. Prekrytie bude bez zvuku.';
  $('brollOffset').disabled=item?.kind==='image';
  $('brollSave').disabled=!asset;
  notice.textContent='';previewSource();
 }
 function open(item,immediate=false){
  if(blocked()||!clips.length||dialog.open)return;
  quick=immediate;
  field.replaceChildren(new Option('Pridať nové prekrytie',''),...broll.map(row=>
   new Option(format(row.at)+' s · '+row.file.name,row.id)));
  populate(item);
  dialog.showModal();
  if(quick)browse();
 }
 field.onchange=()=>{quick=false;populate(broll.find(item=>item.id===field.value))};
 function browse(){input.value='';input.click()}
 $('brollBrowse').onclick=browse;
 input.addEventListener('cancel',()=>{if(quick)dialog.close()});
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
   resetPreview();
   asset={file,kind,duration,thumb:preview.toDataURL('image/jpeg',.65)};
   $('brollName').textContent=file.name;
   $('brollOffset').disabled=kind==='image';$('brollOffset').value='0';
   if(kind==='video'&&number('brollLength')>duration)$('brollLength').value=format(Math.floor(duration*1000)/1000);
   notice.textContent=kind==='video'?'Dĺžka zdroja '+format(duration)+' s.':'';
   if(quick&&addAsset(asset,number('brollAt'),0,Infinity)){dialog.close();return}
   quick=false;previewSource();
  }catch(error){if(serial===read)notice.textContent='Súbor sa nepodarilo pridať. '+error.message}
  finally{
   player.close();
   if(serial===read){reading=false;$('brollSave').disabled=!asset}
  }
 };
 $('brollClose').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{resetPreview();read++;reading=false;asset=null;edited=null;input.value=''});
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
 // Scale and snap the direct edits in output seconds.
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
 const minimum=.1;
 function addAsset(asset,at,offset,available){
  if(blocked()||total()<minimum)return false;
  at=clamp(at,0,total()-minimum);
  const length=Math.min(1,total()-at,available,asset.kind==='video'?asset.duration-offset:Infinity);
  if(length<minimum-1e-8)return false;
  checkpoint();
  broll=[...broll,{...asset,id:crypto.randomUUID(),at,offset,length}];
  refresh(at);
  return true;
 }
 function addClip(clip,at){
  if(!clip||!['video','image'].includes(clip.kind))return;
  const offset=clip.kind==='video'?clip.start:0;
  const asset={file:clip.file,kind:clip.kind,duration:clip.kind==='video'?clip.duration:0,thumb:thumbs.get(clip.id)||''};
  addAsset(asset,at,offset,clip.kind==='video'?clip.end-clip.start:Infinity);
 }
 function grip(clip,positionAt,inside){
  const button=studioNode('button','broll-grip','↥');
  button.type='button';
  button.title='Potiahni záber na stopu B-roll alebo ho pridaj klepnutím.';
  button.setAttribute('aria-label','Použiť záber ako B-roll');
  let drag;
  button.onpointerdown=e=>{
   if(blocked()||!e.isPrimary||e.button!==0)return;
   button.setPointerCapture(e.pointerId);
   drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  };
  button.onpointermove=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   if(!drag.ghost&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
   if(!drag.ghost){
    drag.ghost=studioNode('span','broll-ghost',clip.file.name);
    document.body.append(drag.ghost);
   }
   drag.ghost.style.left=e.clientX+'px';drag.ghost.style.top=e.clientY+'px';
   drag.ghost.classList.toggle('ready',inside(e));
  };
  button.onpointerup=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const moved=!!drag.ghost;
   drag.ghost?.remove();drag=null;
   if(!moved)addClip(clip,Number($('projectSeek').value));
   else if(inside(e))addClip(clip,positionAt(e));
  };
  button.onpointercancel=()=>{drag?.ghost?.remove();drag=null};
  button.onclick=e=>{if(e.detail===0)addClip(clip,Number($('projectSeek').value))};
  return button;
 }
 const clipType='application/x-flowcut-clip';
 function bindSource(el,clip){
  if(blocked()||!['video','image'].includes(clip.kind))return;
  el.draggable=true;
  el.ondragstart=e=>{e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData(clipType,clip.id)};
 }
 function acceptDrop(rail){
  rail.ondragover=e=>{
   if(!blocked()&&e.dataTransfer.types.includes(clipType)){e.preventDefault();e.dataTransfer.dropEffect='copy'}
  };
  rail.ondrop=e=>{
   if(blocked())return;
   const clip=clips.find(c=>c.id===e.dataTransfer.getData(clipType));if(!clip)return;
   e.preventDefault();
   const rect=rail.getBoundingClientRect();
   addClip(clip,(e.clientX-rect.left)/rect.width*total());
  };
 }
 function button(){
  const el=studioNode('button','broll-add','＋ B-roll');
  el.type='button';el.disabled=!clips.length||blocked();el.onclick=()=>open(undefined,true);
  el.title='Pridať prekrývací záber';
  return el;
 }
 function draw(rail,pixels){
  if(!pixels)acceptDrop(rail);
  const duration=total();
  for(const item of broll){
   if(item.at>=duration)continue;
   const el=studioNode('button','broll-block');
   el.type='button';el.disabled=blocked();
   const title=item.file.name+' · '+format(item.length)+' s';
   el.title=title+' · Potiahni stred na presun alebo okraj na skrátenie';
   el.setAttribute('aria-label',title);
   if(item.thumb){const image=studioNode('img');image.alt='';image.src=item.thumb;el.append(image)}
   el.append(studioNode('span','broll-caption',title));
   for(const edge of ['start','end']){
    const handle=studioNode('span','broll-handle');
    handle.dataset.edge=edge;handle.setAttribute('aria-hidden','true');
    el.append(handle);
   }
   const width=Math.min(duration-item.at,item.length);
   const place=n=>pixels?n*pixels+'px':(100*n/duration)+'%';
   el.style.left=place(item.at);el.style.width=place(width);
   let drag;
   el.onpointerdown=e=>{
    if(el.disabled||!e.isPrimary||e.button!==0)return;
    const px=pixels||rail.clientWidth/duration;
    if(px<=0)return;
    drag={id:e.pointerId,x:e.clientX,at:item.at,length:item.length,offset:item.offset,
     mode:e.target.dataset.edge||'move',px,moved:false};
    el.setPointerCapture(e.pointerId);
   };
   el.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const delta=e.clientX-drag.x;
    if(!drag.moved&&Math.abs(delta)<5)return;
    drag.moved=true;
    const shift=delta/drag.px,last=item.at+item.length;
    const min=item.length<minimum?item.length:minimum;
    if(drag.mode==='start'){
     const first=item.kind==='video'?Math.max(0,item.at-item.offset):0;
     drag.at=clamp(item.at+shift,first,last-min);
     drag.length=last-drag.at;
     drag.offset=item.kind==='video'?item.offset+drag.at-item.at:0;
    }else if(drag.mode==='end'){
     const available=item.kind==='video'?item.duration-item.offset:Infinity;
     drag.length=clamp(item.length+shift,min,Math.min(total()-item.at,available));
    }else drag.at=clamp(item.at+shift,0,Math.max(0,total()-item.length));
    el.style.left=place(drag.at);
    el.style.width=place(Math.min(total()-drag.at,drag.length));
    el.querySelector('.broll-caption').textContent=(drag.mode==='move'?format(drag.at)+' s':format(drag.length)+' s')+' · '+item.file.name;
   };
   el.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const {at,length,offset,moved,mode}=drag;drag=null;
    if(moved&&!blocked()&&(Math.abs(at-item.at)>.0005||Math.abs(length-item.length)>.0005)){
     checkpoint();
     broll=broll.map(existing=>existing===item?{...existing,at,length,offset:Math.max(0,offset)}:existing);
     refresh(mode==='end'?Math.max(at,at+length-.01):at);
    }else if(!moved)open(item);
   };
   el.onpointercancel=()=>{drag=null;el.style.left=place(item.at);el.style.width=place(width);el.querySelector('.broll-caption').textContent=title};
   el.onclick=e=>{if(e.detail===0)open(item)};
   rail.append(el);
  }
 }
 const mobileButton=button();$('mobileTracks').append(mobileButton);
 const lockBase=lock;lock=function(...args){lockBase(...args);mobileButton.disabled=!clips.length||blocked()};
 queueMicrotask(()=>{studioSignature='';studioMediaSignature='';ui()});
 return {draw,button,grip,bindSource};
})();
