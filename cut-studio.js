/* Range editor. Boundaries are half-open in source time. Moving either
   mark is a draft. A committed trim, split or ripple delete costs one undo. */
const CutStudio = (() => {
  'use strict';
  const dialog=document.createElement('dialog');
  dialog.className='cine-modal';dialog.id='cutStudio';
  dialog.setAttribute('aria-labelledby','cutHeading');
  dialog.innerHTML=`
    <div class="reel-head">
      <h2 id="cutHeading">Presný strih</h2>
      <button id="cutReset">Obnoviť rozsah</button>
      <button id="cutClose" aria-label="Zavrieť">✕</button>
    </div>
    <div class="cut-content">
      <div class="cut-picture">
        <canvas id="cutCanvas"></canvas>
        <span id="cutLabel"></span><span id="cutCounter"></span>
      </div>
      <div class="cut-control">
        <div class="cut-controls">
          <button id="cutPrev" aria-label="Predošlá snímka">−1</button>
          <button id="cutListen">Prehrať výber</button>
          <button id="cutNext" aria-label="Ďalšia snímka">+1</button>
        </div>
        <div class="cut-row"><output id="cutPosition"></output><small id="cutStep"></small></div>
        <div id="cutFilm"><div id="cutTiles"></div><div class="cut-selection"></div>
          <input type="range" id="cutSeek" aria-label="Pozícia v zdrojovom zábere" step="any"></div>
        <div class="cut-row"><span id="cutA"></span><strong id="cutDuration"></strong><span id="cutB"></span></div>
        <div class="cut-controls marks">
          <button id="cutIn">Začiatok sem</button><button id="cutOut">Koniec sem</button>
        </div>
        <p id="cutHint" role="status"></p>
        <div class="cut-controls">
          <button id="cutReview" title="Prehrať spoj bez výberu">Prehrať spoj</button>
          <button id="cutMatch" title="Porovnať snímky v okolí strihu">Doladiť spoj</button>
        </div>
        <div class="cut-controls final">
          <button id="cutSplit">Rozdeliť</button>
          <button id="cutDelete" class="danger">Vystrihnúť výber</button>
          <button id="cutKeep" class="primary">Ponechať výber</button>
        </div>
        <small>Rozdeliť strihá na kurzore. Ďalšie dve voľby použijú zelený úsek. Zmenu vrátiš tlačidlom Späť.</small>
      </div>
    </div>`;
  document.body.append(dialog);
  const target=$('cutCanvas'), seek=$('cutSeek'), cache=new WeakMap();
  const secText=n=>n.toFixed(3).replace('.',',')+' s';
  let c,a,b,pos,manual=null,points=[],running=false,job=0,seekTimer;
  const epsilon=.00001;
  const canStep=()=>dialog.open&&!running;
  const nativeStep=()=>1/Number($('proFps').value||30)*c.speed;
  const minimum=()=>Math.min(.1,c.speed/(+$('proFps').value||30));
  const inside=(x,y)=>y-x>=minimum()-epsilon;
  const validRemoval=()=>inside(a,b)&&(inside(c.start,a)||inside(b,c.end))
    &&(a<=c.start+epsilon||inside(c.start,a))&&(b>=c.end-epsilon||inside(b,c.end));
  function hint(message,error=false){
    $('cutHint').textContent=message;
    $('cutHint').classList.toggle('fx-error',error);
  }
  async function timestamps(file) {
    if(cache.has(file))return cache.get(file);
    const M=await loadPrecision();
    const input=new M.Input({formats:M.ALL_FORMATS,source:new M.BlobSource(file)});
    try{
      const track=await input.getPrimaryVideoTrack();
      if(!track)throw Error('Chýba obrazová stopa.');
      const base=await track.getFirstTimestamp();
      const frames=[],sink=new M.EncodedPacketSink(track);
      for await(const packet of sink.packets(undefined,undefined,{metadataOnly:true})){
        if(frames.length>=60000)throw Error('Dlhý zdroj');
        frames.push(Math.max(0,packet.timestamp-base));
      }
      // Encoded order may differ from presentation order, e.g. AVC B-frames.
      const times=[...new Set(frames)].sort((x,y)=>x-y);
      cache.set(file,times);return times;
    }finally{input.dispose?.()}
  }
  function frameIndex(value){
    let lo=0,hi=points.length;
    while(lo<hi){
      const m=(lo+hi)>>1;
      if(points[m]<=value+epsilon)lo=m+1;else hi=m;
    }
    return Math.max(0,lo-1);
  }
  function sync(){
    const pct=n=>100*(n-c.start)/(c.end-c.start)+'%';
    $('cutFilm').style.setProperty('--from',pct(a));
    $('cutFilm').style.setProperty('--to',pct(b));
    $('cutPosition').textContent='Kurzor  '+secText(pos);
    $('cutCounter').textContent=points.length?'Snímka '+(frameIndex(pos)+1)+' / '+points.length:'Zdroj';
    $('cutA').textContent=secText(a);$('cutB').textContent=secText(b);
    $('cutDuration').textContent=secText((b-a)/c.speed);
    seek.value=pos;seek.disabled=running;
    for(const id of ['cutIn','cutOut','cutReset'])$(id).disabled=running;
    $('cutPrev').disabled=running||pos<=c.start+epsilon;
    $('cutNext').disabled=running||pos>=c.end-epsilon;
    $('cutSplit').disabled=running||!inside(c.start,pos)||!inside(pos,c.end);
    $('cutKeep').disabled=running||!inside(a,b)||(a===c.start&&b===c.end);
    $('cutDelete').disabled=running||!validRemoval();
    $('cutReview').disabled=running||!inside(c.start,a)||!inside(b,c.end)||!inside(a,b);
    $('cutMatch').disabled=$('cutReview').disabled;
    $('cutMatch').textContent=manual?'Vrátiť značky':'Doladiť spoj';
    $('cutListen').textContent=running?'Zastaviť':'Prehrať výber';
  }
  function cancel(){
    ++token;clearTimeout(seekTimer);v.pause();stopMusic();
    running=false;
  }
  async function paint(t){
    const time=Math.min(pos,Math.max(c.start,c.end-.001));
    await prepareFXPreview(c,time,t,target,clips);assert(t);
    const media=await load(c,time);assert(t);
    draw(c,media,(time-c.start)/c.speed,false,target,clips);
  }
  function go(x,delay=0){
    cancel();
    pos=fxClamp(x,c.start,c.end);sync();
    const t=token;
    seekTimer=setTimeout(()=>paint(t).catch(e=>{if(t===token)hint(e.message,true)}),delay);
  }
  function step(dir){
    if(!canStep())return;
    if(!points.length){go(pos+dir*nativeStep());return}
    const i=frameIndex(pos);
    const next=dir>0?points[i+1]??c.end:points[i]<pos-epsilon?points[i]:points[i-1]??c.start;
    go(next);
  }
  function mark(left){
    if(!canStep())return;
    if(left?!inside(pos,b):!inside(a,pos)){hint('Medzi značkami musí zostať aspoň jedna výstupná snímka.',true);return}
    manual=null;
    if(left)a=pos;else b=pos;
    sync();
    hint(!$('cutMatch').disabled?'Doladiť spoj porovná pohyb do 0,1 s na obe strany. Dĺžka výberu ostane rovnaká.':
      validRemoval()?'Zelený úsek môžeš ponechať alebo vystrihnúť.':'Skontroluj dĺžku zostávajúcich častí.');
  }
  async function matchSamples(clip,times,t){
    const samples=new Map(),tile=document.createElement('canvas');
    tile.width=48;tile.height=48;
    const g=tile.getContext('2d',{willReadFrequently:true});
    function read(m,time){
      assert(t);
      g.drawImage(m,0,0,48,48);
      const data=g.getImageData(0,0,48,48).data,luma=new Uint8Array(48*48);
      for(let i=0;i<luma.length;i++)luma[i]=(data[i*4]+2*data[i*4+1]+data[i*4+2])/4;
      samples.set(time,luma);
      hint('Porovnávam snímky · '+Math.floor(100*samples.size/times.length)+' %');
    }
    if(points.length&&window.VideoDecoder){
      const M=await loadPrecision();assert(t);
      const input=new M.Input({formats:M.ALL_FORMATS,source:new M.BlobSource(clip.file)});
      try{
        const track=await input.getPrimaryVideoTrack(),base=await track.getFirstTimestamp();
        const sink=new M.CanvasSink(track,{width:48,height:48,fit:'fill',poolSize:1});
        let i=0;
        for await(const frame of sink.canvasesAtTimestamps(times.map(x=>base+x))){
          assert(t);
          if(frame)read(frame.canvas,times[i]);
          i++;
        }
      }catch{assert(t)}finally{input.dispose?.()}
    }
    for(const time of times)if(!samples.has(time)){
      assert(t);read(await load(clip,time),time);
    }
    return samples;
  }
  async function match(){
    if(!canStep()||$('cutMatch').disabled)return;
    if(manual){
      [a,b]=manual;manual=null;go(b);
      hint('Pôvodné značky sú obnovené.');return;
    }
    cancel();running=true;sync();const t=token;
    try{
      const options=FlowCuts.joinOptions(c,a,b,studioClipPlan(clips)[idx].start,+$('proFps').value);
      const times=[...new Set(options.flatMap(x=>x.times))].sort((x,y)=>x-y);
      const samples=await matchSamples(c,times,t);assert(t);
      const best=FlowCuts.matchJoin(options,samples);
      if(!best){go(pos);hint('V okolí nie je vhodnejší spoj. Značky ostali na mieste.');return}
      manual=[a,b];a=best.left;b=best.right;go(b);
      const n=Math.abs(best.i),unit=n===1?'snímku':n<5?'snímky':'snímok';
      hint('Posun o '+n+' '+unit+(best.i<0?' skôr.':' neskôr.')+' Prehraj spoj a potom potvrď cez Vystrihnúť výber.');
    }catch(e){if(t===token){go(pos);hint('Značky ostali na mieste. '+e.message,true)}}
  }
  function survivors(){
    const items=[];
    if(inside(c.start,a))items.push(FlowReels.segment(c,c.start,a));
    if(inside(b,c.end))items.push(FlowReels.segment(c,b,c.end));
    if(items.length===2){
      items[0].clipFadeOut=0;items[1].clipFadeIn=0;items[1].transition='none';
      if(c.song)items[1].songAge=(items[0].songAge||0)+FlowReels.length(items[0]);
    }
    return items;
  }
  function remaining(){
    return FlowCuts.afterRemoval(studioClipPlan(clips),idx,(b-a)/c.speed);
  }
  function finish(mode){
    if(!canStep()||$(mode).disabled)return;
    const items=mode==='cutSplit'?FlowReels.parts(c,[c.start,pos,c.end],[c.speed,c.speed]):
      mode==='cutKeep'?[FlowReels.segment(c,a,b)]:survivors();
    if(!items.length)return;
    cancel();checkpoint();++job;
    const replacement=items.map((it,i)=>i?copyClip(it):it);
    if(mode==='cutDelete'&&replacement.length===2&&c.song)
      clips.splice(idx,clips.length-idx,...replacement,...remaining());
    else clips.splice(idx,1,...replacement);
    idx+=replacement.length-1;scrubPosition=current().start;
    dialog.close();$('result').classList.add('hidden');
    ui();preview();status(mode==='cutSplit'?'Klip rozdelený.':mode==='cutDelete'?'Výber odstránený. Zábery sa posunuli k sebe.':'Výber ponechaný.');
  }
  async function listen(join){
    if(running){go(pos);hint('Zastavené. Výber môžeš upraviť.');return}
    cancel();running=true;sync();const t=token;
    const items=join?survivors():[FlowReels.segment(c,a,b)];
    const project=[...clips.slice(0,idx),...items,...(join&&c.song?remaining():clips.slice(idx+1))];
    const plan=studioClipPlan(project);
    const returnTo=pos;
    try{
      await audio();assert(t);await prepareMusic();assert(t);
      monitor.gain.value=1;
      hint(join?'Spoj po vystrihnutí · posledná a prvá sekunda':'Prehrávam označený úsek.');
      const left=plan[idx],right=plan[idx+items.length-1];
      const at=join?Math.max(left.start,left.end-1):left.start;
      const end=join?Math.min(right.end,right.start+1):right.end;
      await FlowPlayback.play({t,list:project,plan,at,end,target,update(slot,local){
        pos=Math.min(slot.c.end,slot.c.start+local*slot.c.speed);
        seek.value=pos;
        $('cutPosition').textContent='Kurzor  '+secText(pos);
        $('cutCounter').textContent=join?(slot.index===idx?'Pred strihom':'Po strihu'):secText(local);
      }});
      assert(t);go(returnTo);hint('Náhľad dokončený. Výber môžeš ešte upraviť.');
    }catch(e){if(t===token){go(returnTo);hint(e.message,true)}}
  }
  function close(){
    cancel();++job;dialog.close();ui();preview();
  }
  function open(){
    if(!current()||busy||playing||current().kind!=='video')return;
    c=current();a=c.start;b=c.end;points=[];manual=null;
    clearTimeout(scrubTimer);stopAudioTrim();
    const id=++job;
    target.width=Math.round(canvas.width*640/Math.max(canvas.width,canvas.height));
    target.height=Math.round(canvas.height*640/Math.max(canvas.width,canvas.height));
    $('cutLabel').textContent='Klip '+(idx+1)+' · '+String(c.speed).replace('.',',')+'×';
    $('cutStep').textContent='Krok podľa FPS projektu';
    seek.min=a;seek.max=b;
    const tiles=$('cutTiles');tiles.replaceChildren();
    const frames=trimFilmCache.get(c.file);
    for(let i=0;i<8;i++){
      const img=document.createElement('img');img.alt='';
      const src=frames?.[Math.min(7,Math.floor(8*(a+(b-a)*(i+.5)/8)/c.duration))]||thumbs.get(c.id);
      if(src)img.src=src;tiles.append(img);
    }
    hint('Posuň kurzor, potom nastav začiatok a koniec výberu.');
    dialog.showModal();go(scrubPosition);
    timestamps(c.file).then(all=>{
      if(id!==job)return;
      points=all.filter(x=>x>=c.start-epsilon&&x<c.end-epsilon);
      if(points.length){
        $('cutStep').textContent='Krok po zdrojových snímkach';
        sync();
      }
    }).catch(()=>{if(id===job)$('cutStep').textContent='Náhradný krok · '+$('proFps').value+' FPS'});
  }
  $('openCutStudio').onclick=open;
  $('cutPrev').onclick=()=>step(-1);$('cutNext').onclick=()=>step(1);
  $('cutIn').onclick=()=>mark(true);$('cutOut').onclick=()=>mark(false);
  $('cutReset').onclick=()=>{manual=null;a=c.start;b=c.end;go(scrubPosition);hint('Obnovený celý rozsah klipu.')};
  $('cutClose').onclick=close;dialog.oncancel=e=>{e.preventDefault();close()};
  $('cutMatch').onclick=match;
  $('cutListen').onclick=()=>listen(false);$('cutReview').onclick=()=>listen(true);
  for(const id of ['cutKeep','cutDelete','cutSplit'])$(id).onclick=()=>finish(id);
  seek.oninput=()=>{
    if(!canStep())return;
    let x=+seek.value;
    if(points.length&&x<c.end-epsilon&&x>c.start+epsilon)x=points[frameIndex(x)];
    go(x,45);
  };
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.target.matches('textarea,select,input:not([type=range]),[contenteditable]'))return;
    const key=e.key.toLowerCase();
    if(dialog.open){
      const actions={arrowleft:()=>step(-1),arrowright:()=>step(1),i:()=>mark(true),o:()=>mark(false),s:()=>finish('cutSplit'),' ':()=>listen(false)};
      if(actions[key]){e.preventDefault();if(!e.repeat||key.startsWith('arrow'))actions[key]()}
    }else if(!document.querySelector('dialog[open]')&&!document.body.classList.contains('cine-home-mode')&&current()&&!busy&&!e.repeat){
      const actions={s:()=>$('split').click(),t:open,' ':()=>$(playing?'stop':'playCursor').click()};
      if(actions[key]&&!(key===' '&&e.target.matches('button'))){e.preventDefault();actions[key]()}
    }
  });
  return {open};
})();
