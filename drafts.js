/* One automatic working copy per project. A manual save replaces it atomically. */
const Drafts=(()=>{
 'use strict';
 const bar=document.createElement('div');
 bar.id='draftBar';
 bar.innerHTML='<button id="draftSave" type="button" aria-label="Uložiť projekt"><span id="draftState" role="status">Uložiť projekt</span></button><button id="autoReel" type="button">✦ Auto Reel</button>';
 $('fxVisibleStatus').before(bar);
 const prompt=document.createElement('dialog');
 prompt.id='draftPrompt';prompt.className='cine-modal';
 prompt.setAttribute('aria-labelledby','draftTitle');
 prompt.innerHTML=`<h2 id="draftTitle">Uložiť projekt?</h2>
 <label>Názov projektu<input id="draftName" maxlength="120"></label>
 <p id="draftInfo" role="status"></p>
 <button class="primary" id="draftConfirm">Uložiť a pokračovať</button>
 <button id="draftKeep">Ponechať koncept</button>
 <button id="draftCancel">Späť k úpravám</button>`;
 document.body.append(prompt);
 const badge=$('draftState'),files=new WeakMap();
 let acknowledged='',seq=0,base='',written='',pending='',revision=0,timer,failed=false,writing=Promise.resolve(true),connection;
 const signature=p=>JSON.stringify([p.clips,p.broll,p.music,p.musicSettings,p.name,p.caption,p.ratio,p.quality,p.proFps,p.proBitrate],(_,v)=>{
   if(!(v instanceof Blob))return v;
   if(!files.has(v))files.set(v,++seq);
   return files.get(v);
 });
 const failure='Neuložené · skús znova';
 const time=p=>new Date(p.updated).toLocaleString('sk-SK',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'});
 function display(text,error=false){
   failed=error;badge.textContent=text;bar.classList.toggle('failed',error);
 }
 function visible(){
   bar.hidden=!clips.length;
   $('draftSave').disabled=$('autoReel').disabled=busy||playing;
 }
 function reset(p){
   clearTimeout(timer);revision++;pending='';writing=Promise.resolve(true);
   acknowledged='';written=p?signature(cineData()):'';
   base=p&&!p.draft?written:'';
   display(p?.draft?'Koncept uložený · Uložiť':p?'Projekt uložený':'Uložiť projekt');
 }
 function data(){
   cineProjectId??=crypto.randomUUID?.()||Date.now()+'-'+Math.random();
   const p=cineData();
   p.selected=idx;p.cursor=scrubPosition;
   return p;
 }
 function write(p,manual){
   // Start the transaction synchronously if the page is going into background.
   if(!connection)return db().then(d=>{
     if(connection)d.close();
     else{connection=d;d.onclose=()=>{connection=null}}
     return write(p,manual);
   });
   return new Promise((resolve,reject)=>{
     let tx;
     try{tx=connection.transaction('projects','readwrite')}
     catch(e){connection=null;throw e}
     const s=tx.objectStore('projects');
     tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Prerušené ukladanie'));
     if(manual){s.put(p,'project:'+p.id);s.delete('draft:'+p.id)}
     else s.put({...p,draft:true},'draft:'+p.id);
   });
 }
 function flush(manual=false){
   clearTimeout(timer);
   if(!clips.length)return Promise.resolve(true);
   const p=data(),sig=signature(p);
   if(!manual){
     if(pending===sig)return writing;
     if(!pending&&written===sig&&!failed){
       display(base===sig?'Projekt uložený':'Koncept uložený · Uložiť');
       return Promise.resolve(true);
     }
   }
   pending=sig;const rev=++revision;
   display('Ukladám…');
   writing=write(p,manual).then(()=>{
     if(rev!==revision)return false;
     pending='';written=sig;
     if(manual)base=sig;
     if(clips.length&&signature(data())!==sig){observe();return false}
     display(manual?'Projekt uložený ✓':'Koncept uložený · Uložiť');
     if(manual){status('Projekt uložený v tomto zariadení.');cineRefresh()}
     return true;
   }).catch(e=>{
     if(rev===revision){
       pending='';display(failure,true);
       status('Ukladanie zlyhalo. Skontroluj voľné miesto a prístup k úložisku. '+e.message,true);
     }
     return false;
   });
   return writing;
 }
 function observe(){
   visible();
   if(!clips.length||busy||playing)return;
   const sig=signature(data());
   if(sig===(pending||written)){
     if(!pending&&!failed&&timer){clearTimeout(timer);timer=null;display(base===written?'Projekt uložený':'Koncept uložený · Uložiť')}
     return;
   }
   acknowledged='';if(!written&&!pending){flush();return}
   display('Ukladám…');clearTimeout(timer);timer=setTimeout(()=>flush(),300);
 }
 async function save(){
   if(!clips.length||busy||playing)return false;
   busy=true;lock();
   try{
     navigator.storage?.persist?.().catch(()=>{});
     return await flush(true);
   }finally{busy=false;ui()}
 }
 function guard(next){
   if(busy||playing||prompt.open)return;
   if(!clips.length||(!failed&&!pending&&written===signature(data())&&[base,acknowledged].includes(written))){next();return}
   flush();
   $('draftName').value=$('projectName').value;
   $('draftInfo').textContent='Koncept zostane v tomto zariadení. Uložením aktualizuješ verziu v Moje projekty.';
   prompt.showModal();
   const buttons=[...prompt.querySelectorAll('button')];
   let waiting=false;
   prompt.oncancel=e=>{if(waiting)e.preventDefault()};
   $('draftCancel').onclick=()=>prompt.close();
   async function proceed(manual){
     if(waiting)return;
     waiting=true;buttons.forEach(b=>b.disabled=true);
     $('draftName').disabled=true;
     $('projectName').value=$('draftName').value.trim()||'Môj Reel';
     const success=await (manual?save():flush());
     waiting=false;buttons.forEach(b=>b.disabled=false);$('draftName').disabled=false;
     if(!success){$('draftInfo').textContent='Uloženie zlyhalo. Zostaň v editore a skontroluj miesto v zariadení.';return}
     acknowledged=written;prompt.close();next();
   }
   $('draftConfirm').onclick=()=>proceed(true);
   $('draftKeep').onclick=()=>proceed(false);
 }
 function resume(p){
   if(!p?.clips?.length)return;
   guard(async()=>{
     const key=(p.draft?'draft:':'project:')+p.id;
     try{
       const fresh=p.id?await store('readonly',s=>s.get(key)):p;
       if(fresh){
         // Editing the last explicit save must not overwrite a newer draft.
         const hasDraft=fresh.id&&!fresh.draft&&await store('readonly',s=>s.getKey('draft:'+fresh.id));
         if(hasDraft){
           await cineRestore({...fresh,id:null,name:(fresh.name||'Môj Reel')+' · kópia'});
           if(cineProjectId!==fresh.id&&clips.length){
             reset();observe();
             status('Otvorená kópia. Pôvodný koncept zostal v Moje projekty.');
           }
         }else await cineRestore(fresh);
       }
       else if(p.id===cineProjectId)cineEditor();
       else{cineNote('Koncept sa zmenil. Vyber aktuálnu verziu.');cineRefresh()}
     }catch{cineNote('Projekt sa nepodarilo obnoviť.')}
   });
 }
 async function latest(){
   if(clips.length){cineEditor();return}
   try{
     const rows=await store('readonly',s=>s.getAll());
     const p=rows.filter(x=>x.clips?.length).sort((a,b)=>Number(!!b.draft)-Number(!!a.draft)||b.updated-a.updated)[0];
     if(p)resume(p);else cineNote('Najprv pridaj video alebo fotografiu.');
   }catch{cineNote('Projekty sa nepodarilo načítať.')}
 }
 function install(){
   const remove=$('remove').onclick;
   $('remove').onclick=()=>{if(clips.length>1)return remove();guard(()=>{remove();cineProjectId=null;reset()})};
   const baseUI=ui,baseLock=lock;
   ui=function(){baseUI();observe()};
   lock=function(){baseLock();visible()};
   $('studioProjectName').oninput=()=>{$('projectName').value=$('studioProjectName').value};
   for(const event of ['change','input','click'])document.addEventListener(event,e=>{
     if((e.target.closest('dialog')&&e.target.id!=='motionCaption')||e.target.closest('#draftBar'))return;
     if(e.type==='input'&&e.target.id==='overlay'&&current()&&!busy&&!playing){
       current().overlay=e.target.value;current().autoTitle='';current().titleAge=0;
     }
     queueMicrotask(observe);
   });
   $('autoReel').onclick=()=>{if(!busy&&!playing&&clips.length)ReelViewer.auto()};
   const background=()=>{if(clips.length)flush()};
   document.addEventListener('visibilitychange',()=>{if(document.hidden)background()});
   window.addEventListener('pagehide',background);
   window.addEventListener('beforeunload',e=>{
     if(!clips.length)return;
     if(pending||failed||signature(data())!==written){
       background();e.preventDefault();e.returnValue=true;
     }
   });
   $('draftSave').onclick=$('save').onclick=save;
   $('cineResume').onclick=latest;
   const home=cineHome;
   cineHome=()=>guard(home);
   studioProjectsButton.onclick=$('studioEmptyOpen').onclick=()=>cineHome();
   $('cineNew').onclick=()=>guard(()=>{if(cineNewCheck()){cinePending=null;$('files').click()}});
   $('cineCamera').onclick=()=>guard(()=>{if(cineNewCheck()){cinePending=null;$('cineCapture').click()}});
   $('new').onclick=()=>guard(()=>{if(cineNewCheck())home()});
   $('studioNewProject').onclick=()=>guard(()=>{if(cineNewCheck()){cinePending=null;studioProjectsDialog.close();studioEnter();$('files').click()}});
   visible();
   db().then(d=>{if(connection){d.close();return}connection=d;d.onclose=()=>{connection=null}})
     .catch(()=>display(failure,true));
   store('readonly',s=>s.getAll()).then(rows=>{
     const recent=rows.filter(p=>p.draft&&p.clips?.length).sort((a,b)=>b.updated-a.updated)[0];
     if(!recent||clips.length)return;
     const b=studioNode('button','resume-draft','↪ Pokračovať · '+recent.name+' · '+time(recent));
     b.onclick=()=>resume(recent);
     $('studioEmptyOpen').after(b);
     $('cineResume').textContent='Obnoviť koncept ›';
     $('cineResume').onclick=latest;
   }).catch(()=>{});
 }
 install();
 return {reset,resume,guard,time,flush};
})();

// On a phone, drag the grip to move a clip. The rest of the strip scrolls.
(()=>{
 const rail=$('timeline'),tools=document.createElement('div');
 tools.id='railTools';
 tools.innerHTML='<small>Ťahaj za ⠿ na presun</small><button aria-label="Oddialiť časovú os">−</button><output>1×</output><button aria-label="Priblížiť časovú os">＋</button>';
 rail.before(tools);
 let zoom=1,gesture,move;
 function paint(){
   tools.hidden=!clips.length;
   for(const [i,el] of [...rail.querySelectorAll('.clip')].entries()){
     if(!el.dataset.basis)el.dataset.basis=parseFloat(el.style.flexBasis)||112;
     el.style.flexBasis=(Number(el.dataset.basis)*zoom)+'px';
     if(clips.length>1&&!el.querySelector('.railGrip')){
       const grip=studioNode('span','railGrip','⠿');
       grip.dataset.index=i;el.append(grip);
     }
   }
   tools.querySelector('output').textContent=Number(zoom.toFixed(1))+'×';
 }
 function scale(n,x=rail.clientWidth/2){
   const ratio=(rail.scrollLeft+x)/Math.max(1,rail.scrollWidth);
   zoom=fxClamp(n,1,5);paint();rail.scrollLeft=ratio*rail.scrollWidth-x;
 }
 tools.firstElementChild.nextElementSibling.onclick=()=>scale(zoom/1.4);
 tools.lastElementChild.onclick=()=>scale(zoom*1.4);
 const distance=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
 rail.addEventListener('touchstart',e=>{
   if(e.touches.length===2){
     finish(false);gesture={gap:distance(e.touches)||1,zoom};e.preventDefault();
   }
 },{passive:false});
 rail.addEventListener('touchmove',e=>{
   const t=e.touches;
   if(gesture&&t.length===2){
     e.preventDefault();scale(gesture.zoom*distance(t)/gesture.gap,(t[0].clientX+t[1].clientX)/2-rail.getBoundingClientRect().left);
   }
 },{passive:false});
 rail.ontouchend=rail.ontouchcancel=()=>{gesture=null};
 rail.onpointerdown=e=>{
   if(busy||playing||!e.target.matches('.railGrip')||!e.isPrimary)return;
   e.preventDefault();rail.setPointerCapture(e.pointerId);
   move={from:+e.target.dataset.index,id:e.pointerId};
 };
 rail.onpointermove=e=>{
   if(move?.id!==e.pointerId)return;
   const box=rail.getBoundingClientRect();
   if(e.clientX<box.left+26)rail.scrollLeft-=12;
   if(e.clientX>box.right-26)rail.scrollLeft+=12;
   const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('#timeline .clip');
   move.to=[...rail.children].indexOf(hit);
   for(const el of rail.children)el.classList.toggle('railTarget',el===hit);
 };
 function finish(apply){
   if(!move)return;
   const {from,to}=move;move=null;
   for(const el of rail.children)el.classList.remove('railTarget');
   if(!apply||busy||playing||!(to>=0)||from===to||!clips[from])return;
   checkpoint();clips.splice(to,0,clips.splice(from,1)[0]);idx=to;scrubPosition=current().start;
   ui();preview();
 }
 rail.onpointerup=e=>{if(move?.id===e.pointerId)finish(true)};
 rail.onpointercancel=rail.onlostpointercapture=()=>finish(false);
 new MutationObserver(paint).observe(rail,{childList:true});paint();
})();
