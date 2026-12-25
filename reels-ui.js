/* Preview drafts use the same timeline math and canvas compositor as export.
   Only the explicit Apply action changes the project and adds an undo step. */
const ReelViewer = (() => {
  'use strict';
  const viewer = document.createElement('dialog');
  viewer.id='reelViewer'; viewer.className='cine-modal';
  viewer.setAttribute('aria-labelledby','reelName');
  viewer.innerHTML=`
    <div class="reel-head">
      <button id="reelBack" aria-label="Späť na šablóny">‹ Šablóny</button>
      <h2 id="reelName"></h2>
      <button id="reelCancel" aria-label="Zavrieť bez použitia">✕</button>
    </div>
    <div class="reel-body">
      <div class="reel-screen">
        <div class="reel-monitor"><canvas id="reelCanvas" width="360" height="640"></canvas>
          <span id="reelBadge">9 : 16</span><span id="reelSilent">Bez zvuku</span>
        </div>
        <div class="reel-transport">
          <button id="reelPlay" aria-label="Prehrať náhľad">▶︎</button>
          <input type="range" min="0" step=".01" id="reelSeek" aria-label="Čas náhľadu">
          <output id="reelClock"></output>
        </div>
        <p id="reelNote" role="status"></p>
      </div>
      <div class="reel-settings">
        <label>Štýl zostrihu<select id="reelStyle"></select></label>
        <div class="reel-fields">
          <label>Strih<select id="reelPace">
            <option value="auto">Podľa štýlu</option><option value="beat">Podľa BPM</option>
            <option value="keep">Celý výber</option>
          </select></label>
          <label>Prechody<select id="reelTransition"></select></label>
        </div>
        <div id="reelBeat">
          <div class="reel-fields">
            <label>Tempo (BPM)<input id="reelBpm" type="number" min="40" max="200" value="120" inputmode="numeric"></label>
            <label>Doby na záber<select id="reelBeats">
              <option>1</option><option>2</option><option selected>4</option><option>8</option><option>16</option>
            </select></label>
          </div>
          <div class="reel-fields"><button id="reelTap">Ťukaj do rytmu</button><button id="reelDetect">Zistiť BPM</button></div>
          <small id="reelMusicInfo"></small>
          <small id="reelBeatNote"></small>
        </div>
        <label id="reelTitleField">Úvodný titulok<input id="reelTitle" maxlength="70" placeholder="Bez titulku"></label>
        <div class="reel-row"><strong>Zábery</strong><small id="reelStats"></small></div>
        <div id="reelShots"></div>
        <label id="reelSlipField"><span>Úsek v zábere <output id="reelSlipTime"></output></span>
          <input type="range" id="reelSlip" min="0" max="1000" value="0" step="1">
        </label>
        <small id="reelSummary"></small>
      </div>
    </div>
    <div class="reel-footer"><small>Reels · 1080 × 1920 · 30 FPS</small>
      <button class="primary" id="reelApply">Použiť šablónu</button></div>`;
  document.body.append(viewer);

  const target=$('reelCanvas');
  const videoOnly = p => FlowReels.temporal.has(p.fx);
  const canUse = p => !videoOnly(p) || !clips.length || clips.some(c=>c.kind==='video');
  const groups = [
    ['Všetky',()=>true],
    ['Akcia',p=>['drop','rush','street','action','freerun','reel','training','slow'].includes(p.id)],
    ['Filmové',p=>['solar','sunset','mono','night','photo','clean','finale'].includes(p.id)],
    ['Efekty',p=>!!p.fx||!!FlowReels.visual(p).cycle]
  ];
  let preset,draft=[],timeline=[],duration=0,positions=[],position=0,shot=0;
  let running=false,taps=[],timer,ready=false,phase=0;

  function options(id,values) {
    for(const [key,name] of Object.entries(values)) $(id).add(new Option(name,key));
  }
  options('transition',FlowReels.transitions);
  options('reelTransition',FlowReels.transitions);
  options('textAnim',FlowReels.animations);
  $('quickTemplates').onclick=cineOpenTemplates;
  $('transitionAll').onclick=()=>{
    if(busy||playing||clips.length<2)return;
    checkpoint();
    for(let i=1;i<clips.length;i++)clips[i].transition=$('transition').value;
    ui();preview();status('Prechod nastavený na všetkých strihoch.');
  };
  function catalogue(group=0) {
    const filters=$('reelFilters');
    filters.replaceChildren();
    groups.forEach(([label],i)=>{
      const b=studioNode('button','',label);
      b.setAttribute('aria-pressed',String(i===group));
      b.onclick=()=>catalogue(i);
      filters.append(b);
    });
    const items=cinePresets.filter(groups[group][1]);
    cineCards($('cineGrid'),items);
    [...$('cineGrid').children].forEach((el,i)=>{
      const p=items[i];
      if(!canUse(p)){el.disabled=true;el.querySelector('small').textContent='Potrebuje video'}
    });
    cineDialog.scrollTop=0;
  }
  const time = s => s.toFixed(2).replace('.',',')+' s';
  function note(message,error=false){
    $('reelNote').textContent=message;
    $('reelNote').classList.toggle('fx-error',error);
  }
  function stop(){
    ++token;clearTimeout(timer);running=false;v.pause();stopMusic();v.muted=false;
    $('reelPlay').textContent='▶︎';$('reelPlay').setAttribute('aria-label','Prehrať náhľad');
  }
  function showShot(i){
    shot=i;
    const c=draft[i], src=FlowReels.sourceBounds(c);
    [...$('reelShots').children].forEach((el,j)=>el.setAttribute('aria-pressed',String(i===j)));
    $('reelSlipField').hidden=c.kind!=='video'||src.end-src.start-(c.end-c.start)<.015;
    $('reelSlipTime').textContent=time(c.start)+' – '+time(c.end);
    $('reelSlip').value=(positions[i]||0)*1000;
    const effect=fxDefinitions.find(f=>f.id===c.fxType)?.name;
    $('reelSummary').textContent=['Záber '+(i+1),c.kind==='image'?'Fotka':String(c.speed).replace('.',',')+'×',effect,
      c.kind==='video'?'Zdroj '+time(c.start)+' – '+time(c.end):''].filter(Boolean).join(' · ');
  }
  function sync(at){
    position=Math.max(0,Math.min(duration,at));
    $('reelClock').textContent=position.toFixed(1)+' / '+duration.toFixed(1)+' s';
    $('reelSeek').value=position;
    const item=timeline.find(x=>position<x.end)||timeline.at(-1);
    if(item.index!==shot)showShot(item.index);
    return item;
  }
  function renderError(e,t){
    if(t!==token)return;
    stop();ready=false;
    $('reelApply').disabled=true;
    note(e.message,true);
  }
  async function frameAt(at,t){
    const item=sync(at),c=item.c;
    const local=Math.max(0,Math.min(item.length-.001,position-item.start));
    const pos=c.start+local*c.speed;
    if(needsPersonAI(c)&&!aiModel)note('Načítavam rozpoznávanie osoby…');
    await prepareFXPreview(c,pos,t,target,draft);
    assert(t);
    const m=await load(c,pos);
    assert(t);
    draw(c,m,local,false,target,draft);
    ready=true;$('reelApply').disabled=false;
    if(fxEvidence==='mask-missing')note('V tomto zábere AI nevidí osobu. Posuň čas alebo skús iný štýl.',true);
    else note(needsPersonAI(c)?'AI · Rozpoznanie závisí od viditeľnosti osoby.':preset.desc);
    return item;
  }
  function seek(at,delay=0){
    stop();const t=token;
    sync(at);
    timer=setTimeout(()=>frameAt(at,t).catch(e=>renderError(e,t)),delay);
  }
  async function play(){
    if(running){stop();return}
    if(!timeline.length)return;
    stop();const t=token;
    running=true;$('reelPlay').textContent='Ⅱ';$('reelPlay').setAttribute('aria-label','Pozastaviť');
    try{
      const audible=music||timeline.some(x=>x.c.song);
      if(audible){await audio();assert(t);await prepareMusic();assert(t);monitor.gain.value=1}
      // First play starts at the head. Scrubbing lets the user audition a cut.
      let at=position>=duration-.04 || position<.65 ? 0 : position;
      while(at<duration-1e-6){
        const item=await frameAt(at,t),c=item.c;
        assert(t);
        const songBuffer=await clipBuffer(c);assert(t);
        const movie=c.kind==='video';
        const media=movie?v:await img(c);
        assert(t);
        if(movie){v.muted=true;v.playbackRate=c.speed;await v.play();assert(t)}
        if(audible)startMusicSegment(item,at-item.start,item.end-at,duration,songBuffer);
        const start=performance.now();
        while(true){
          assert(t);
          const elapsed=(performance.now()-start)/1000;
          const local=movie?Math.max(0,(v.currentTime-c.start)/c.speed):at-item.start+elapsed;
          if(local>=item.length-.008||(movie&&v.ended))break;
          if(elapsed>item.length+12)throw Error('Prehrávanie sa zastavilo. Skús iný úsek.');
          draw(c,media,local,false,target,draft);sync(item.start+local);
          await new Promise(resolve=>requestAnimationFrame(resolve));
        }
        v.pause();stopMusic();at=item.end;
      }
      sync(duration);stop();
    }catch(e){renderError(e,t)}
  }
  function rebuild(focus=shot){
    stop();ready=false;$('reelApply').disabled=true;
    const pace=$('reelPace').value;
    $('reelBeat').hidden=pace!=='beat';
    const bpm=Math.max(40,Math.min(200,+$('reelBpm').value||120)), beats=+$('reelBeats').value;
    try{
      draft=FlowReels.plan(clips,preset,{
        positions,phase,keep:pace==='keep',bpm:pace==='beat'?bpm:0,beats,
        transition:$('reelTransition').value,title:$('reelTitle').value
      });
    }catch(e){
      draft=[];timeline=[];$('reelPlay').disabled=true;
      note(e.message,true);return;
    }
    $('reelPlay').disabled=false;
    timeline=studioClipPlan(draft);duration=timeline.at(-1).end;
    $('reelStats').textContent=draft.length+'  ·  '+time(duration);
    $('reelSeek').max=duration;
    const beatsLimited=timeline.some(p=>p.length+.001<beats*60/bpm);
    $('reelBeatNote').textContent=time(beats*60/bpm)+' na záber. '+(beatsLimited?'Krátke zábery môžu posunúť strih. ':'')+'Začiatok hudby nastav v karte Hudba.';
    const shots=$('reelShots');shots.replaceChildren();
    for(const entry of timeline){
      const b=studioNode('button','',String(entry.index+1));
      const thumb=thumbs.get(entry.c.id)||trimFilmCache.get(entry.c.file)?.[0];
      if(thumb)b.style.backgroundImage='linear-gradient(#0003,#000c),url("'+thumb+'")';
      b.title=entry.c.file.name;
      b.append(studioNode('small','',time(entry.length)));
      b.onclick=()=>seek(entry.start+sample(entry.c));
      shots.append(b);
    }
    showShot(focus);
    const item=timeline[focus];
    seek(item.start+sample(item.c));
  }
  function sample(c){
    return c.fxType!=='none'?fxSampleTime(c):Math.min(.5,FlowReels.length(c)*.48);
  }
  function changeStyle(){
    preset=cinePresets.find(p=>p.id===$('reelStyle').value);
    $('reelName').textContent=preset.name;
    $('reelPace').value=preset.bpm?'beat':'auto';
    $('reelBpm').value=preset.bpm||120;$('reelBeats').value=preset.beats||4;
    $('reelTransition').value=FlowReels.visual(preset).transition;
    $('reelTransition').disabled=clips.length<2;
    const c=clips[0],custom=c.overlay&&c.autoTitle!==c.overlay;
    $('reelTitle').value=custom?c.overlay:preset.title;
    $('reelTitle').disabled=!!custom;
    $('reelTitleField').firstChild.textContent=custom?'Vlastný titulok · upravíš v karte Text':'Úvodný titulok';
    phase=0;
    $('reelDetect').disabled=!music;
    $('reelSilent').textContent=music||timeline.some(x=>x.c.song)?'Hudba':'Bez zvuku';
    $('reelMusicInfo').textContent=music?'Zisti tempo z vybratej skladby alebo ho zadaj ručne.':'Pre odhad tempa pridaj skladbu v karte Hudba.';
    taps=[];$('reelTap').textContent='Ťukaj do rytmu';
    rebuild(0);
  }
  function open(p){
    clearTimeout(scrubTimer);stopAudioTrim();stop();
    positions=clips.map(c=>{
      const s=FlowReels.sourceBounds(c),room=s.end-s.start-(c.end-c.start);
      return room>0?(c.start-s.start)/room:0;
    });
    const picker=$('reelStyle');picker.replaceChildren();
    for(const style of cinePresets){
      const opt=new Option(style.name,style.id);
      opt.disabled=!canUse(style);picker.add(opt);
    }
    picker.value=canUse(p)?p.id:'reel';
    viewer.showModal();viewer.scrollTop=0;changeStyle();
    if(!canUse(p))note('Vybraný efekt potrebuje video. Zobrazený je štýl pre fotky.',true);
  }
  function close(back=false){
    stop();viewer.close();draft=[];timeline=[];preview();
    if(back)cineOpenTemplates();
  }
  $('reelApply').onclick=()=>{
    if(!ready||busy||playing||!draft.length)return;
    stop();checkpoint();
    clips=draft;draft=[];timeline=[];viewer.close();
    $('ratio').value='9:16';$('quality').value='1080';$('proFps').value='30';$('proBitrate').value='auto';
    $('result').classList.add('hidden');
    if(!$('projectName').value.trim()||$('projectName').value==='Training day'||cinePresets.some(p=>p.name===$('projectName').value))$('projectName').value=preset.name;
    idx=0;scrubPosition=clips[0].start+sample(clips[0])*clips[0].speed;
    size();cineEditor();ui();preview();
    status(preset.name+' · '+time(total())+' · Zmenu môžeš vrátiť tlačidlom Späť.');
  };
  $('reelPlay').onclick=play;
  $('reelCancel').onclick=()=>close();
  $('reelBack').onclick=()=>close(true);
  viewer.oncancel=e=>{e.preventDefault();close()};
  $('reelSeek').oninput=e=>seek(+e.target.value,55);
  $('reelSlip').oninput=e=>{positions[shot]=+e.target.value/1000;rebuild()};
  $('reelStyle').onchange=changeStyle;
  for(const id of ['reelTransition','reelBeats','reelPace'])$(id).onchange=()=>rebuild();
  $('reelTitle').oninput=()=>rebuild(0);
  function manualBeat(){
    phase=0;
    if(music)$('reelMusicInfo').textContent='Ručné tempo od začiatku projektu.';
  }
  $('reelDetect').onclick=async()=>{
    if(!music)return;
    stop();const t=token;
    $('reelMusicInfo').textContent='Hľadám pravidelný rytmus…';
    try{
      await audio();assert(t);await prepareMusic();assert(t);
      const {a,b}=audioBounds(musicBuffer.duration,musicSettings);
      const beat=FlowReels.detectBeat(musicBuffer,a,b);
      if(!beat){$('reelMusicInfo').textContent='Rytmus nie je dostatočne pravidelný. Použi ťukanie.';return}
      phase=beat.phase+Number(musicSettings.musicAt||0);
      $('reelBpm').value=beat.bpm;
      $('reelMusicInfo').textContent='Odhad '+beat.bpm+' BPM · prvá doba približne '+time(phase)+'. Skontroluj náhľad.';
      rebuild();
    }catch(e){if(t===token)$('reelMusicInfo').textContent='Odhad sa nepodaril. Zadaj tempo ručne.'}
  };
  $('reelBpm').onchange=e=>{manualBeat();e.target.value=fxClamp(Math.round(+e.target.value)||120,40,200);rebuild()};
  $('reelTap').onclick=()=>{
    manualBeat();const now=performance.now();
    if(now-taps.at(-1)>1700)taps=[];
    taps.push(now);taps=taps.slice(-8);
    if(taps.length>1){
      $('reelBpm').value=fxClamp(Math.round(60000*(taps.length-1)/(now-taps[0])),40,200);
      rebuild();
    }
    $('reelTap').textContent=taps.length>1?'Ťukaj ďalej · '+$('reelBpm').value+' BPM':'Ešte raz…';
  };
  return {open,catalogue};
})();
