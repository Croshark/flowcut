/* The edit model owns times and audio settings. Only the viewport is local. */
(()=>{
 'use strict';
 const root=studioNode('section','mobile-tracks');
 root.id='mobileTracks';
 root.setAttribute('aria-label','Časová os projektu');
 root.innerHTML='<div class="mt-top"><button id="mtLess" aria-label="Oddialiť">−</button><output id="mtTime"></output><button id="mtMore" aria-label="Priblížiť">+</button></div>'+
 '<div id="mtArea"><div id="mtRail"></div><div id="mtKeys"></div><i></i><button id="mtAdd" aria-label="Pridať záber">+</button></div>'+
 '<div id="mtTools"><strong></strong><button id="mtFirst"></button><input id="mtVolume" type="range" min="0" max="100"><output id="mtPct"></output><button id="mtEdit"></button><button id="mtTransition">Prechod</button></div>';
 document.querySelector('.studio-preview-group .pro-tools').before(root);
 const master=studioNode('button','mt-master');
 root.append(master);
 const levels=studioNode('div','mt-automation');root.append(levels);
 master.onclick=()=>{
  showTab('music');
  $('videoVol').scrollIntoView({block:'center',behavior:'smooth'});
 };
 const area=$('mtArea'),rail=$('mtRail'),tools=$('mtTools'),vol=$('mtVolume'),first=$('mtFirst'),edit=$('mtEdit');
 const lanes=['Efekty','Hudba','Video','Pôvodný zvuk'];
 const speaker='<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14"/></svg>';
 let lane=2,scale=80,pos=0,drag=null,queued=false,signature='',timer=0;
 const locked=()=>busy||playing;
 const keys=lanes.map((name,i)=>{
  const k=studioNode('button','mt-key');
  k.innerHTML=i===3?speaker:svgIcon(['spark','music','image'][i]);
  k.setAttribute('aria-label',name);
  k.onclick=()=>{lane=i;refresh()};
  $('mtKeys').append(k);return k;
 });
 const overlayKey=studioNode('span','mt-broll-key','B-roll');
 keys[2].before(overlayKey);
 function move(t){
  pos=Math.max(0,Math.min(t,+$('projectSeek').max));
  rail.style.transform='translate3d('+(-pos*scale)+'px,0,0)';
  $('mtTime').textContent=pos.toFixed(2)+' s  /  '+(+$('projectSeek').max).toFixed(2)+' s';
 }
 function zoom(f){scale*=f;refresh()}
 $('mtLess').onclick=()=>zoom(.5);
 $('mtMore').onclick=()=>zoom(2);
 $('mtAdd').onclick=()=>$('add').click();
 function panel(name){
  showTab(name);
  const el=document.querySelector('.workspace>.panel:nth-child(2)');
  window.scrollTo({top:window.scrollY+el.getBoundingClientRect().top-68,behavior:'smooth'});
 }
 function controls(){
  const c=current();if(!c)return;
  const audio=lane===1||lane===3, song=lane===1;
  const available=song?!c.noSong&&!!(music||c.song):c.kind==='video';
  const fx=c.fxType&&c.fxType!=='none';
  keys.forEach((k,i)=>k.setAttribute('aria-pressed',String(i===lane)));
  tools.dataset.lane=lane;
  const label=tools.querySelector('strong');
  label.textContent=lanes[lane]+' · '+(idx+1);
  first.hidden=false;edit.hidden=false;
  const transition=$('mtTransition');
  transition.hidden=lane!==2||clips.length<2;
  transition.onclick=()=>FlowTransitions.open(Math.max(1,idx));
  levels.hidden=lane!==1&&lane!==3;
  if(!levels.hidden&&typeof AudioTimeline!=='undefined'){
   const key=lane===1?'musicPoints':'voicePoints';
   if(levels.dataset.track!==key){levels.dataset.track=key;levels.replaceChildren(AudioTimeline.button(key))}
  }
  master.hidden=lane!==3||!available||!music||c.song||c.noSong;
  master.textContent='Spoločná hlasitosť videí · '+musicSettings.videoVol+' %   ›';
  vol.hidden=$('mtPct').hidden=!audio||!available;
  if(audio){
   first.hidden=!available;edit.hidden=!song;
   edit.textContent=available?'Zmeniť':'Pridať hudbu';
   edit.onclick=()=>panel('music');
   if(available){
    vol.value=$(song?'mixLevel':'mixSound').value;
    vol.setAttribute('aria-label',lanes[lane]+' – hlasitosť klipu '+(idx+1));
    $('mtPct').textContent=vol.value+' %';
    first.textContent=+vol.value?'Stíšiť':'Zapnúť';
    first.onclick=()=>{
     if(locked())return;
     checkpoint();
     if(song){
      if(+vol.value)c.lastSongLevel=+vol.value;
      c.songLevel=+vol.value?0:(c.lastSongLevel||+musicSettings.musicVol||70);
     }
     else{c.sound=+vol.value?'off':'on';if(!c.clipVolume)c.clipVolume=100}
     changed();
    };
   }else if(!song)label.textContent='Fotografia bez zvuku';
  }else{
   first.hidden=lane===0&&!fx;
   first.textContent=lane===2?'Rozdeliť':'Začiatok sem';
   first.onclick=()=>$(lane===2?'split':'fxAtCursor').click();
   edit.textContent=lane===2?(c.kind==='video'?'Presný strih':'Upraviť'):fx?'Upraviť':'Pridať efekt';
   edit.onclick=()=>lane===2&&c.kind==='video'?$('openCutStudio').click():panel(lane===2?'cut':'fx');
  }
  root.querySelectorAll('button,input').forEach(el=>el.disabled=locked());
  $('mtLess').disabled||=scale<=20;$('mtMore').disabled||=scale>=320;
  first.disabled||=lane===2&&$('split').disabled;
 }
 function changed(){$('result').classList.add('hidden');ui();schedule()}
 let adjusting=false;
 vol.oninput=()=>{
  if(locked())return;
  if(!adjusting){checkpoint();adjusting=true}
  const input=$(lane===1?'mixLevel':'mixSound');
  input.value=vol.value;input.oninput();$('mtPct').textContent=vol.value+' %';
 };
 vol.onchange=()=>{adjusting=false;changed()};
 function wave(el,p,a,b){
  const c=p.c,buf=c.song?clipBuffers.get(c.song.file)?.deref():musicBuffer;
  if(!buf)return;
  const bounds=audioBounds(buf.duration,c.song?{...musicDefaults,musicOffset:c.songOffset||0}:musicSettings);
  const d=bounds.b-bounds.a;if(d<=0)return;
  const strip=studioNode('canvas'),data=buf.getChannelData(0);
  strip.width=Math.min(900,Math.ceil((b-a)*scale/3));strip.height=22;
  const g=strip.getContext('2d');g.fillStyle='white';
  const from=c.song?(c.songAge||0)+a-p.start-(c.songAt||0):a-(+musicSettings.musicAt||0);
  for(let i=0;i<strip.width;i++){
   let peak=0;
   for(let j=0;j<24;j++){
    const t=bounds.a+(from+(i+j/24)*(b-a)/strip.width)%d;
    peak=Math.max(peak,Math.abs(data[Math.floor(t*buf.sampleRate)]||0));
   }
   g.fillRect(i,22-peak*22,1,peak*22);
  }
  el.append(strip);
 }
 function draw(plan){
  rail.replaceChildren();
  const ruler=studioNode('div','mt-ruler'),step=Math.max(1,80/scale);
  ruler.style.backgroundSize=step*scale/10+'px 7px';rail.append(ruler);
  const all=plan.at(-1).end;
  ruler.style.width=all*scale+'px';
  for(let t=0;t<=all;t+=step){
   let tick=studioNode('span','',t+'s');tick.style.left=t*scale+'px';ruler.append(tick);
  }
  const rows=lanes.map((name,i)=>{
   const row=studioNode('div','mt-row');row.dataset.lane=i;rail.append(row);return row;
  });
  const overlay=studioNode('div','mt-broll');
  rows[2].before(overlay);
  if(typeof BrollUI!=='undefined')BrollUI.draw(overlay,scale);
  function block(i,p,a,b,name,muted=false){
   if(b<=a)return;
   const el=studioNode('div','mt-block'+(muted?' muted':''));
   el.dataset.index=p.index;el.style.left=a*scale+'px';el.style.width=(b-a)*scale+'px';
   if(i===2){
    const c=p.c,frames=trimFilmCache.get(c.file)||[],thumb=thumbs.get(c.id);
    const count=Math.min(40,Math.ceil((b-a)*scale/38));
    for(let n=0;n<count;n++){
     const t=c.start+(n+.5)*(c.end-c.start)/count;
     const src=frames[Math.floor(8*t/(c.duration||c.end))]||thumb;
     if(src){const im=new Image();im.alt='';im.src=src;el.append(im)}
    }
   }else if(i===1)wave(el,p,a,b);
   el.append(studioNode('span','',name));
   if(i===2&&typeof BrollUI!=='undefined'){
    el.append(BrollUI.grip(p.c,e=>(e.clientX-overlay.getBoundingClientRect().left)/scale,e=>{
     const row=overlay.getBoundingClientRect(),bounds=area.getBoundingClientRect();
     return e.clientY>=row.top&&e.clientY<=row.bottom&&e.clientX>=bounds.left&&e.clientX<=bounds.right;
    }));
   }
   if(i===1&&typeof AudioTimeline!=='undefined')AudioTimeline.bind(el,p,scale,e=>{
    lane=1;studioSeek((e.clientX-rail.getBoundingClientRect().left)/scale);
   });
   rows[i].append(el);
  }
  for(const p of plan){
   const {c,start:a,end:b}=p;
   if(p.fx)block(0,p,...p.fx,fxDefinitions.find(f=>f.id===c.fxType)?.name||'Efekt');
   else block(0,p,a,b,'＋ Efekt',true);
   const level=c.songLevel??(c.song?musicDefaults.musicVol:musicSettings.musicVol);
   if(!c.noSong&&c.song)block(1,p,a+(c.songAt||0),b,c.song.file.name,!level);
   else if(!c.noSong&&music){
    const range=audioBounds(music.duration,musicSettings),at=+musicSettings.musicAt||0;
    block(1,p,Math.max(a,at),musicSettings.musicLoop==='yes'?b:Math.min(b,at+range.b-range.a),music.file.name,!level);
   }else block(1,p,a,b,'＋ Hudba',true);
   block(2,p,a,b,String(p.index+1));
   if(c.kind==='video'){
    const v=c.sound==='off'?0:c.clipVolume??100;
    block(3,p,a,b,'Pôvodný zvuk · '+v+' %',!v);
   }
  }
  if(typeof AudioTimeline!=='undefined'){
   const x=t=>t*scale+'px';
   AudioTimeline.markers(rows[1],'musicPoints',x);
   AudioTimeline.markers(rows[3],'voicePoints',x);
  }
  for(const p of plan.slice(1)){
   const marker=FlowTransitions.marker(p.index,p.c.transition);
   marker.style.left=p.start*scale+'px';
   marker.disabled=locked();
   rows[2].append(marker);
  }
 }
 function refresh(){
  queued=false;
  root.hidden=studioQuery.matches||!current();
  if(root.hidden){signature='';rail.replaceChildren();return}
  if(drag)return;
  move(+$('projectSeek').value);controls();
  const plan=studioClipPlan(clips);
  const sig=JSON.stringify([scale,locked(),broll.map(item=>[item.id,item.at,item.offset,item.length,item.file.name]),music?.file.name,music?.file.lastModified,music?.file.size,!!musicBuffer,musicSettings,plan.map(({c,start,end,fx})=>[c.id,c.start,c.end,start,end,fx,c.fxType,c.transition,c.sound,c.clipVolume,c.noSong,c.song?.file.name,c.songLevel,c.songAge,c.songOffset,c.songAt,!!thumbs.get(c.id),trimFilmCache.get(c.file)?.filter(Boolean).length])]);
  if(signature!==sig){signature=sig;draw(plan)}
  rail.querySelectorAll('.active').forEach(el=>el.classList.remove('active'));
  rail.querySelector('[data-lane="'+lane+'"] [data-index="'+idx+'"]')?.classList.add('active');
 }
 function schedule(){if(!queued){queued=true;requestAnimationFrame(refresh)}}
 area.onpointerdown=e=>{
  if(locked()||drag||e.target.closest('button')||!e.isPrimary)return;
  const row=e.target.closest('.mt-row');
  drag={id:e.pointerId,x:e.clientX,at:pos,lane:row?+row.dataset.lane:null,moved:false};
  area.setPointerCapture(e.pointerId);
 };
 area.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId||locked())return;
  const dx=drag.x-e.clientX;
  if(!drag.moved&&Math.abs(dx)<4)return;
  drag.moved=true;move(drag.at+dx/scale);
  if(!timer)timer=setTimeout(()=>{timer=0;if(drag)studioSeek(pos)},120);
 };
 area.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const d=drag;drag=null;clearTimeout(timer);timer=0;
  if(!locked()){
   if(!d.moved){
    if(d.lane!==null)lane=d.lane;
    move(d.at+(e.clientX-area.getBoundingClientRect().left-area.clientWidth/2)/scale);
   }
   studioSeek(pos);
   if(!d.moved&&d.lane===0&&(!current().fxType||current().fxType==='none'))panel('fx');
   if(!d.moved&&d.lane===1&&(current().noSong||(!current().song&&!music)))panel('music');
  }
  schedule();
 };
 area.onpointercancel=()=>{drag=null;clearTimeout(timer);timer=0;schedule()};
 const time=studioTimeAt;
 studioTimeAt=function(t,...args){time(t,...args);if(playing&&!root.hidden&&!drag)move(t)};
 const update=ui,paint=trimFilmPaint,locks=lock,mix=musicUI,effects=fxSync;
 ui=function(...a){update(...a);schedule()};
 trimFilmPaint=function(...a){paint(...a);schedule()};
 lock=function(...a){locks(...a);schedule()};
 musicUI=function(...a){mix(...a);schedule()};
 fxSync=function(...a){effects(...a);schedule()};
 studioQuery.addEventListener('change',schedule);refresh();
})();
