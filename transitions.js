/* Each transition belongs to the clip that follows the cut. */
const FlowTransitions=(()=>{
 'use strict';
 const dialog=studioNode('dialog','cine-modal');
 dialog.id='cutTransitions';
 dialog.setAttribute('aria-labelledby','cutTransitionTitle');
 dialog.innerHTML='<h2 id="cutTransitionTitle">Prechod medzi zábermi</h2>'+
  '<p id="cutTransitionInfo" class="smallnote"></p>'+
  '<div id="cutTransitionOptions" role="group" aria-label="Typ prechodu"></div>'+
  '<div class="actions"><button type="button" class="primary" id="cutTransitionApply">Použiť</button>'+
  '<button type="button" id="cutTransitionPlay">Použiť a prehrať</button>'+
  '<button type="button" id="cutTransitionClose">Zrušiť</button></div>';
 document.body.append(dialog);

 const descriptions={
  none:'Okamžitý strih bez efektu',whip:'Rýchly pohyb do strany',push:'Priblíženie okolo strihu',
  burn:'Teplý filmový presvit',dip:'Stmavenie medzi zábermi',white:'Jemný prechod cez bielu',
  shutter:'Čierna clona sa zatvorí a otvorí'
 };
 let before,after,selected;
 const options=$('cutTransitionOptions');
 for(const [type,name] of Object.entries(FlowReels.transitions)){
  const button=studioNode('button','cut-transition-option');
  button.type='button';
  button.dataset.type=type;
  button.append(studioNode('strong','',name),studioNode('small','',descriptions[type]));
  options.append(button);
  button.onclick=()=>choose(type);
 }
 function choose(type){
  selected=type;
  for(const button of options.children)button.setAttribute('aria-pressed',String(button.dataset.type===type));
 }
 function open(index){
  if(busy||playing||index<1||!clips[index]||dialog.open)return;
  before=clips[index-1];
  after=clips[index];
  $('cutTransitionInfo').textContent='Záber '+index+' → '+(index+1);
  choose(Object.hasOwn(FlowReels.transitions,after.transition)?after.transition:'none');
  dialog.showModal();
 }
 function apply(play){
  const index=clips.indexOf(after);
  if(index<1||clips[index-1]!==before||busy||playing){dialog.close();return}
  if((after.transition||'none')!==selected){
   checkpoint();
   after.transition=selected;
   $('result').classList.add('hidden');
   ui();
  }
  dialog.close();
  const boundary=studioClipPlan(clips)[index].start;
  if(play){
   const start=boundary-Math.min(.7,FlowReels.length(before));
   playProject(true,{start,end:Math.min(total(),boundary+.7)});
  }else{
   studioSeek(boundary);
  }
  status(selected==='none'?'Ostrý strih bez efektu.':'Prechod nastavený · '+FlowReels.transitions[selected]+'.');
 }
 $('cutTransitionApply').onclick=()=>apply(false);
 $('cutTransitionPlay').onclick=()=>apply(true);
 $('cutTransitionClose').onclick=()=>dialog.close();
 function marker(index,type){
  const name=FlowReels.transitions[type]||FlowReels.transitions.none;
  const button=studioNode('button','cut-transition-marker',type&&type!=='none'?'◆':'◇');
  button.type='button';
  button.dataset.active=String(!!type&&type!=='none');
  button.title='Prechod '+index+' → '+(index+1)+' · '+name;
  button.setAttribute('aria-label',button.title);
  button.onclick=()=>open(index);
  return button;
 }
 return {open,marker};
})();
studioSignature='';
studioSync();
