/* A draft shares media with the editor until the user applies it. */
const ReelViewer = (() => {
  'use strict';
  const viewer=document.createElement('dialog');
  viewer.id='reelViewer';viewer.className='cine-modal';
  viewer.setAttribute('aria-label','Náhľad šablóny');
  viewer.innerHTML=`
    <div class="reel-head">
      <button id="reelBack" aria-label="Späť na šablóny">‹ Šablóny</button>
      <select id="reelStyle" aria-label="Štýl zostrihu"></select>
      <button id="reelCancel" aria-label="Zavrieť bez použitia">✕</button>
    </div>
    <div class="reel-body">
      <div class="reel-screen">
        <div class="reel-monitor">
          <div class="reel-picture">
            <canvas id="reelCanvas" width="360" height="640"></canvas>
            <i id="reelPoint" aria-hidden="true" hidden></i>
          </div>
          <button id="reelOriginal" aria-pressed="false">Porovnať</button>
          <button id="reelSilent" aria-pressed="false">Zvuk</button>
          <span id="reelBadge"></span>
        </div>
        <div class="reel-transport">
          <button id="reelPlay" aria-label="Prehrať náhľad">▶︎</button>
          <div class="reel-rail"><div id="reelTicks"></div>
            <input type="range" min="0" step=".001" id="reelSeek" aria-label="Čas náhľadu">
          </div>
          <output id="reelClock"></output>
        </div>
        <p id="reelNote" role="status"></p>
      </div>
      <div class="reel-settings">
        <div class="reel-tabs" role="group" aria-label="Nastavenia šablóny">
          <button id="reelStyleTab" aria-controls="reelEdit">Strih a štýl</button>
          <button id="reelShotTab" aria-controls="reelDetails">Zábery</button>
        </div>
        <div id="reelEdit" class="reel-options">
          <div id="autoOptions" hidden>
            <label>Maximálna dĺžka<select id="autoLength"><option value="15">15 s</option><option value="30">30 s</option><option value="45">45 s</option><option value="60">60 s</option></select></label>
            <button id="autoScan">Nájsť akciu vo videách</button>
            <small id="autoInfo"></small></div>
          <label class="reel-check" id="reelSplitField"><input type="checkbox" id="reelSplit">Viac strihov z jedného videa</label>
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
            <small id="reelMusicInfo"></small><small id="reelBeatNote"></small>
          </div>
          <label>Formát obrazu<select id="reelFit">
            <option value="auto">Podľa šablóny</option>
            <option value="cover">Vyplniť 9 : 16</option>
            <option value="soft">Celý záber na mäkkom pozadí</option>
            <option value="contain">Celý záber bez orezania</option>
          </select></label>
          <label class="reel-check" id="reelMotionField"><input type="checkbox" id="reelMotion" checked>Jemný pohyb kamery</label>
          <label id="reelTitleField">Úvodný titulok<input id="reelTitle" maxlength="70" placeholder="Bez titulku"></label>
          <small id="reelHint"></small>
        </div>
        <div id="reelDetails" class="reel-options" hidden>
          <div id="reelShots" aria-label="Zábery v zostrihu"></div>
          <small id="reelSummary"></small>
          <div id="reelImpact" hidden>
            <label>Okamih dopadu <output id="reelImpactTime"></output>
              <input type="range" min="0" step=".001" id="reelHit">
            </label>
            <button id="reelMark">Nastaviť dopad na kurzor</button>
            <small id="reelAim">Ťukni v obraze na miesto dopadu.</small>
          </div>
          <label class="reel-check" id="reelSkipField"><input type="checkbox" id="reelSkip">Vynechať AI efekt v tomto zábere</label>
          <div id="reelSlipField">
            <label><span id="reelSlipLabel">Úsek v zábere</span><output id="reelSlipTime"></output>
              <input type="range" id="reelSlip" min="0" max="1000" value="0" step="1">
            </label>
            <button id="reelFind">Nájsť pohyb</button>
            <small id="reelFindNote"></small>
          </div>
        </div>
      </div>
    </div>
    <div class="reel-footer"><small>9 : 16 · 30 FPS<br><strong id="reelStats"></strong></small>
      <button class="primary" id="reelApply">Použiť šablónu</button></div>`;
  document.body.append(viewer);
  const target=$('reelCanvas');
  const canUse=p=>!FlowReels.requiresVideo(p)||!clips.length||clips.some(c=>c.kind==='video');
  const groups=[
    ['Všetky',()=>true],
    ['Akcia',p=>['drop','rush','street','action','freerun','reel','training','slow','impactwave'].includes(p.id)],
    ['Filmové',p=>['solar','sunset','mono','night','photo','clean','finale','motionflow'].includes(p.id)],
    ['Efekty',p=>!!p.fx||!!FlowReels.visual(p).cycle]
  ];
  let preset,draft=[],timeline=[],duration=0,positions=[],position=0,shot=0;
  let running=false,taps=[],timer,ready=false,phase=0,marks=[],skipFX=[];
  let comparing=false,muted=false,playFrom=0,checking=false,selectedGroup=0;
  const verified=new Set();
  const time=s=>s.toFixed(2).replace('.',',')+' s';
  const singleEdit=()=>clips.length===1&&draft.length>1;
  const aiStyle=()=>aiPersonFX.has(preset.fx);
  const details=()=>!$('reelDetails').hidden;
  const sourceIndex=i=>singleEdit()?0:i;
  const seconds=s=>s.toFixed(1).replace('.',',');
  function options(id,values){
    for(const [key,name] of Object.entries(values))$(id).add(new Option(name,key));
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
  function catalogue(group=0){
    selectedGroup=group;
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
      if(!canUse(p)){el.disabled=true;el.querySelector('small').textContent='Potrebuje video';return}
      if(!clips.length)return;
      const list=FlowReels.montage(clips,p,{bpm:p.bpm,beats:p.beats});
      const length=list.reduce((s,c)=>s+FlowReels.length(c),0);
      el.prepend(studioNode('span','reel-length',seconds(length)+' s'));
      if(clips.every(c=>c.kind==='image')){
        el.querySelector('span:not(.reel-length)').textContent=p.id==='drop'?'RYTMUS / FOTKY':'FOTKY / '+FlowReels.transitions[FlowReels.visual(p).transition].toUpperCase();
      }
    });
    cineDialog.scrollTop=0;
  }
  function note(message,error=false){
    $('reelNote').textContent=message;
    $('reelNote').classList.toggle('fx-error',error);
  }
  function stop(){
    ++token;clearTimeout(timer);running=false;v.pause();stopMusic();v.muted=false;
    if(monitor)monitor.gain.value=1;
    $('reelPlay').textContent='▶︎';$('reelPlay').setAttribute('aria-label','Prehrať náhľad');
    $('reelFind').disabled=false;
    if(checking){checking=false;$('reelApply').textContent='Použiť šablónu'}
    updatePoint();
  }
  function updatePoint(){
    const c=draft[shot],point=$('reelPoint');
    const on=c?.fxType==='shock'&&details()&&!running&&!comparing;
    point.hidden=!on;target.classList.toggle('aiming',on);
    if(on){point.style.left=c.fxX+'%';point.style.top=c.fxY+'%'}
  }
  function panel(show){
    $('reelDetails').hidden=!show;$('reelEdit').hidden=show;
    $('reelStyleTab').setAttribute('aria-pressed',String(!show));
    $('reelShotTab').setAttribute('aria-pressed',String(show));
    viewer.querySelector('.reel-settings').scrollTop=0;
    updatePoint();
    if(show)revealShot();
  }
  function revealShot(){
    const row=$('reelShots'),el=row.children[shot];
    if(!el||!row.clientWidth)return;
    if(el.offsetLeft<row.scrollLeft||el.offsetLeft+el.offsetWidth>row.scrollLeft+row.clientWidth)
      row.scrollLeft=el.offsetLeft-(row.clientWidth-el.offsetWidth)/2;
  }
  function spanFor(i){
    const src=FlowReels.sourceBounds(clips[sourceIndex(i)]);
    const start=singleEdit()?draft[0].start:draft[i].start;
    const end=singleEdit()?draft.at(-1).end:draft[i].end;
    return {src,start,end,room:src.end-src.start-(end-start)};
  }
  function showShot(i){
    if(shot!==i)$('reelFindNote').textContent='';
    shot=i;
    const c=draft[i],{start,end,room}=spanFor(i);
    [...$('reelShots').children].forEach((el,j)=>el.setAttribute('aria-pressed',String(i===j)));
    $('reelSlipField').hidden=c.kind!=='video'||room<.015;
    $('reelSlipLabel').textContent=singleEdit()?'Posunúť celý zostrih':'Úsek v zdrojovom videu';
    $('reelSlipTime').textContent=time(start)+' – '+time(end);
    $('reelSlip').value=(positions[sourceIndex(i)]||0)*1000;
    $('reelImpact').hidden=!FlowReels.impactTypes.has(c.fxType);
    $('reelHit').max=Math.max(0,FlowReels.length(c)-.08);
    $('reelHit').value=c.fxFrom;
    $('reelImpactTime').textContent=time(c.fxFrom)+' od začiatku záberu';
    $('reelAim').hidden=c.fxType!=='shock';
    $('reelSkipField').hidden=!aiStyle()||c.kind!=='video';
    $('reelSkip').checked=!!skipFX[i];
    const effect=fxDefinitions.find(f=>f.id===c.fxType)?.name;
    const speed=c.kind==='image'?'Fotka':String(c.speed).replace('.',',')+'×';
    $('reelBadge').textContent=(i+1)+' / '+draft.length+'  ·  '+speed;
    $('reelSummary').textContent=['Záber '+(i+1),speed,effect,c.kind==='video'?'Zdroj '+time(c.start)+' – '+time(c.end):''].filter(Boolean).join(' · ');
    updatePoint();revealShot();
  }
  function sync(at){
    position=Math.max(0,Math.min(duration,at));
    $('reelClock').textContent=seconds(position)+' / '+seconds(duration)+' s';
    $('reelSeek').value=position;
    const item=timeline.find(x=>position<x.end)||timeline.at(-1);
    if(item.index!==shot)showShot(item.index);
    return item;
  }
  function renderError(e,t){
    if(t!==token)return;
    stop();ready=false;
    $('reelApply').disabled=true;
    if(aiStyle())panel(true);
    note(e.message,true);
  }
  function compare(value){
    comparing=value;
    $('reelOriginal').textContent=value?'Späť na štýl':'Porovnať';
    $('reelOriginal').setAttribute('aria-pressed',String(value));updatePoint();
  }
  function trackAudio(){
    const audible=draft.some(c=>(c.kind==='video'&&originalLevel(c)>0)||
      (!c.noSong&&(c.song||music)&&(c.songLevel??(c.song?70:musicSettings.musicVol))>0));
    $('reelSilent').disabled=!audible;
    $('reelSilent').textContent=!audible?'Bez zvuku':muted?'Stlmené':'Zvuk';
    $('reelSilent').setAttribute('aria-pressed',String(muted));
    $('reelSilent').setAttribute('aria-label',muted?'Zapnúť zvuk náhľadu':'Vypnúť zvuk náhľadu');
    if(running&&monitor)monitor.gain.value=muted?0:1;
  }
  async function frameAt(at,t){
    const item=sync(at),c=item.c;
    const local=Math.max(0,Math.min(item.length-.001,position-item.start));
    const pos=c.start+local*c.speed;
    if(comparing){
      const m=await load(c,pos);assert(t);
      const original={...c,...proDefaults,...FlowReels.fxDefaults,rotation:c.rotation||0,mirror:c.mirror||'no',fit:'contain',look:'none',overlay:'',transition:'none'};
      draw(original,m,local,false,target,[original]);
      note('Pôvodná snímka bez úprav.');return item;
    }
    if(needsPersonAI(c)&&!aiModel)note('Načítavam rozpoznávanie osoby…');
    await prepareFXPreview(c,pos,t,target,draft);assert(t);
    const m=await load(c,pos);assert(t);
    draw(c,m,local,false,target,draft);
    ready=true;$('reelApply').disabled=checking;
    if(needsPersonAI(c)&&fxEvidence==='rendered')verified.add(item.index);
    if(fxEvidence==='mask-missing')note('V tejto snímke nevidno osobu. Posuň záber alebo vynechaj AI efekt.',true);
    else if(c.fxType==='shock')note('Dopad v čase '+time(c.fxFrom)+' · miesto upravíš v časti Zábery.');
    else if(needsPersonAI(c))note(fxEvidence==='rendered'?'AI rozpoznala osobu v tejto snímke.':'Na stopu treba viac snímok s pohybom.');
    else if(FlowReels.visual(preset).cycle){
      const effect=fxDefinitions.find(f=>f.id===c.fxType);
      note('Záber '+(item.index+1)+' · '+(effect?.name||'Bez efektu')+' · '+time(item.length));
    }else note(preset.desc);
    return item;
  }
  function seek(at,delay=0,resume=at){
    stop();const t=token;
    sync(at);playFrom=resume;
    if(!comparing){ready=false;$('reelApply').disabled=true}
    timer=setTimeout(()=>frameAt(at,t).catch(e=>renderError(e,t)),delay);
  }
  async function play(){
    if(running){playFrom=position;stop();return}
    if(!timeline.length)return;
    stop();compare(false);const t=token;
    running=true;updatePoint();$('reelPlay').textContent='Ⅱ';$('reelPlay').setAttribute('aria-label','Pozastaviť');
    try{
      await audio();assert(t);
      if(music&&timeline.some(x=>!x.c.noSong&&!x.c.song)){await prepareMusic();assert(t)}
      trackAudio();
      let at=playFrom>=duration-.005?0:playFrom;
      while(at<duration-1e-6){
        const item=await frameAt(at,t),c=item.c;assert(t);
        const songBuffer=await clipBuffer(c);assert(t);
        const movie=c.kind==='video',media=movie?v:await img(c);
        assert(t);
        gain.gain.value=movie?originalLevel(c):0;
        if(movie){v.muted=false;v.playbackRate=c.speed;await v.play();assert(t)}
        startMusicSegment(item,at-item.start,item.end-at,duration,songBuffer);
        const start=performance.now();
        while(true){
          assert(t);
          const elapsed=(performance.now()-start)/1000;
          const local=movie?Math.max(0,(v.currentTime-c.start)/c.speed):at-item.start+elapsed;
          if(local>=item.length-.008||(movie&&v.ended))break;
          if(elapsed>item.length+12)throw Error('Prehrávanie sa zastavilo. Skús iný úsek.');
          draw(c,media,local,false,target,draft);
          if(needsPersonAI(c)&&fxEvidence==='rendered')verified.add(item.index);
          sync(item.start+local);
          await new Promise(resolve=>requestAnimationFrame(resolve));
        }
        v.pause();stopMusic();at=item.end;
      }
      sync(duration);playFrom=0;stop();
    }catch(e){renderError(e,t)}
  }
  function sample(c){
    return c.fxType!=='none'?fxSampleTime(c):Math.min(.5,FlowReels.length(c)*.48);
  }
  function optionsForPlan(){
    const pace=$('reelPace').value;
    return {
      positions,phase,keep:pace==='keep',split:$('reelSplit').checked,
      bpm:pace==='beat'?fxClamp(+$('reelBpm').value||120,40,200):0,
      beats:+$('reelBeats').value,transition:$('reelTransition').value,
      fit:$('reelFit').value,motion:$('reelMotion').checked,
      title:$('reelTitle').disabled?'':$('reelTitle').value,
      impacts:marks,skipFX
    };
  }
  function rebuild(focus=shot,delay=0,aim=false){
    stop();compare(false);ready=false;$('reelApply').disabled=true;verified.clear();
    const opts=optionsForPlan();
    $('reelBeat').hidden=!opts.bpm;
    try{
      const limit=$('autoOptions').hidden?0:Number($('autoLength').value);
      draft=FlowReels.limitedMontage(clips,preset,opts,limit);
      $('autoLength').disabled=opts.keep;
      if(limit)$('autoInfo').textContent=opts.keep?'Celý výber nemá časový limit.':'Kratšie zábery sa neopakujú. Skontroluj dĺžku pred potvrdením.';
    }catch(e){
      draft=[];timeline=[];$('reelPlay').disabled=true;
      note(e.message,true);return;
    }
    $('reelPlay').disabled=false;
    timeline=studioClipPlan(draft);duration=timeline.at(-1).end;
    focus=Math.min(focus,draft.length-1);
    $('reelStats').textContent=draft.length+(draft.length===1?' záber':draft.length<5?' zábery':' záberov')+' · '+time(duration);
    $('reelShotTab').textContent='Zábery ('+draft.length+')';
    $('reelSeek').max=duration;
    $('reelTransition').disabled=draft.length<2;
    $('reelSplitField').hidden=!preset.split||clips.length!==1||clips[0].kind!=='video'||opts.keep;
    $('reelMotionField').hidden=!preset.motion;
    let hint='';
    if(singleEdit())hint='Jeden zdroj, '+draft.length+' nadväzujúce časti. V časti Zábery môžeš posunúť celý výber.';
    else if(!$('reelSplitField').hidden&&opts.split)hint='Na ďalší strih je video krátke. Skús kratší interval alebo pridaj záber.';
    else if(clips.some(c=>c.kind==='image')&&FlowReels.requiresVideo(preset))hint='Na fotkách sa spomalenie ani stopa pohybu nepoužijú.';
    $('reelHint').textContent=hint;
    if(opts.bpm){
      const seconds=opts.beats*60/opts.bpm;
      const shortened=timeline.some(p=>p.length+.001<seconds);
      $('reelBeatNote').textContent=time(seconds)+' na záber.'+(shortened?' Krátky zdroj alebo posun doby upravil dĺžku.':'');
    }
    const shots=$('reelShots'),ticks=$('reelTicks'),scroll=shots.scrollLeft;
    shots.replaceChildren();ticks.replaceChildren();
    for(const entry of timeline){
      const b=studioNode('button','',String(entry.index+1));
      const frames=trimFilmCache.get(entry.c.file);
      const center=(entry.c.start+entry.c.end)/2;
      const thumb=frames?.[Math.min(frames.length-1,Math.floor(center/entry.c.duration*frames.length))]||thumbs.get(entry.c.id);
      if(thumb)b.style.backgroundImage='linear-gradient(#0003,#000c),url("'+thumb+'")';
      b.title=entry.c.file.name;
      b.append(studioNode('small','',time(entry.length)));
      b.onclick=()=>{compare(false);seek(entry.start+sample(entry.c),0,entry.start)};
      shots.append(b);
      if(entry.index){
        const line=studioNode('i','');line.style.left=(100*entry.start/duration)+'%';ticks.append(line);
      }
    }
    shots.scrollLeft=scroll;
    showShot(focus);
    const item=timeline[focus];
    const at=aim?item.c.fxFrom:sample(item.c);
    seek(item.start+at,delay,item.start+(aim?Math.max(0,at-.5):0));
  }
  function beatSource(){
    // A clip song overrides the project song. Do not analyze an inaudible track.
    const c=clips[0];
    if(c.song&&!c.noSong&&(c.songLevel??70)>0)return c;
    if(music&&clips.some(x=>!x.song&&!x.noSong&&(x.songLevel??musicSettings.musicVol)>0))return music;
    return null;
  }
  function changeStyle(){
    preset=cinePresets.find(p=>p.id===$('reelStyle').value);
    viewer.style.setProperty('--reel-accent',FlowReels.visual(preset).accent);
    $('reelPace').value=preset.bpm?'beat':'auto';
    $('reelBpm').value=preset.bpm||120;$('reelBeats').value=preset.beats||4;
    $('reelTransition').value=FlowReels.visual(preset).transition;
    $('reelSplit').checked=true;
    const c=clips[0],custom=c.overlay&&c.autoTitle!==c.overlay;
    $('reelTitle').value=custom?c.overlay:preset.title;
    $('reelTitle').disabled=!!custom;
    $('reelTitleField').firstChild.textContent=custom?'Vlastný titulok · upravíš v karte Text':'Úvodný titulok';
    phase=0;marks=[];skipFX=[];
    const song=beatSource();
    $('reelDetect').disabled=!song;
    $('reelMusicInfo').textContent=song?(song===music?'Hudba projektu':'Hudba prvého klipu')+' · '+(song.song||song).file.name:'Vyber hudbu v editore alebo zadaj tempo ručne.';
    taps=[];$('reelTap').textContent='Ťukaj do rytmu';
    $('reelFindNote').textContent='';
    rebuild(0);trackAudio();
    panel(preset.id==='impactwave'||aiStyle());
  }
  function open(p,automatic=false){
    $('autoOptions').hidden=!automatic;
    clearTimeout(scrubTimer);stopAudioTrim();stop();
    document.dispatchEvent(new Event('flowcut-preview'));
    positions=clips.map(c=>{
      const s=FlowReels.sourceBounds(c),room=s.end-s.start-(c.end-c.start);
      return room>0?(c.start-s.start)/room:0;
    });
    const picker=$('reelStyle');picker.replaceChildren();
    for(const style of cinePresets){
      const opt=new Option(style.name,style.id);
      opt.disabled=!canUse(style);picker.add(opt);
    }
    $('reelFit').value='auto';$('reelMotion').checked=true;muted=false;
    picker.value=canUse(p)?p.id:'photo';
    viewer.showModal();viewer.scrollTop=0;changeStyle();
    if(!canUse(p))$('reelHint').textContent=p.name+' potrebuje video. Zobrazená je Photo Story pre fotky.';
  }
  function close(back=false){
    stop();viewer.close();draft=[];timeline=[];preview();
    if(back){catalogue(selectedGroup);cineDialog.showModal()}
  }
  // Test actual composited samples, including history for Ghost. Never silently
  // substitute a full-frame copy for a missing person mask.
  async function checkPeople(t){
    checking=true;$('reelApply').disabled=true;$('reelApply').textContent='Overujem AI…';
    for(const item of timeline){
      if(!needsPersonAI(item.c)||verified.has(item.index))continue;
      for(const local of [sample(item.c),item.length*.55,item.length*.84]){
        await frameAt(item.start+local,t);assert(t);
        if(verified.has(item.index))break;
      }
      if(!verified.has(item.index)){
        stop();panel(true);playFrom=item.start;ready=true;$('reelApply').disabled=false;
        note('Záber '+(item.index+1)+' · AI efekt sa vo vzorkách neukázal. Posuň úsek, prehraj ho alebo tu vynechaj efekt.',true);
        return false;
      }
    }
    return true;
  }
  $('reelApply').onclick=async()=>{
    if(!ready||busy||playing||checking||!draft.length)return;
    stop();compare(false);const t=token;
    if(draft.some(needsPersonAI)){
      try{if(!await checkPeople(t))return;assert(t)}
      catch(e){renderError(e,t);return}
    }
    stop();checkpoint();
    // New clips need their own IDs and object URLs so that deleting one
    // segment cannot revoke the source of the other segments.
    clips=singleEdit()?draft.map((c,i)=>i?copyClip(c):c):draft;
    draft=[];timeline=[];viewer.close();
    $('ratio').value='9:16';$('quality').value='1080';$('proFps').value='30';$('proBitrate').value='auto';
    $('result').classList.add('hidden');
    if(!$('projectName').value.trim()||$('projectName').value==='Training day'||cinePresets.some(p=>p.name===$('projectName').value))$('projectName').value=preset.name;
    idx=0;scrubPosition=clips[0].start+sample(clips[0])*clips[0].speed;
    size();cineEditor();ui();preview();
    status(preset.name+' · '+time(total())+' · Zmenu môžeš vrátiť tlačidlom Späť.');
  };
  $('reelPlay').onclick=play;
  $('reelSilent').onclick=()=>{muted=!muted;trackAudio()};
  $('reelOriginal').onclick=()=>{compare(!comparing);seek(position,0,running?position:playFrom)};
  $('reelCancel').onclick=()=>close();
  $('reelBack').onclick=()=>close(true);
  viewer.oncancel=e=>{e.preventDefault();close()};
  $('reelStyleTab').onclick=()=>panel(false);
  $('reelShotTab').onclick=()=>panel(true);
  $('reelSeek').oninput=e=>seek(+e.target.value,55);
  $('reelSlip').oninput=e=>{
    positions[sourceIndex(shot)]=+e.target.value/1000;
    $('reelFindNote').textContent='';rebuild(shot,70);
  };
  function markImpact(time,x,y,delay=0){
    const c=draft[shot];
    if(!c||!FlowReels.impactTypes.has(c.fxType))return;
    marks[shot]={time,x:x??c.fxX,y:y??c.fxY};rebuild(shot,delay,x===undefined);
  }
  $('reelMark').onclick=()=>markImpact(position-timeline[shot].start);
  $('reelHit').oninput=e=>markImpact(+e.target.value,undefined,undefined,50);
  target.onclick=e=>{
    if($('reelPoint').hidden)return;
    const rect=target.getBoundingClientRect();
    markImpact(draft[shot].fxFrom,Math.round(100*(e.clientX-rect.left)/rect.width),Math.round(100*(e.clientY-rect.top)/rect.height));
  };
  $('reelSkip').onchange=e=>{skipFX[shot]=e.target.checked;rebuild()};
  $('reelStyle').onchange=changeStyle;
  for(const id of ['reelTransition','reelBeats','reelPace','reelSplit','reelFit','reelMotion']){
    $(id).onchange=()=>{
      if(['reelPace','reelBeats','reelSplit'].includes(id))marks=[];
      rebuild(id==='reelSplit'?0:shot);
    };
  }
  $('reelTitle').oninput=()=>rebuild(0,90);
  function manualBeat(){
    phase=0;marks=[];
    $('reelMusicInfo').textContent='Ručné tempo od začiatku projektu.';
  }
  $('reelDetect').onclick=async()=>{
    const track=beatSource();if(!track)return;
    stop();const t=token;
    $('reelMusicInfo').textContent='Hľadám pravidelný rytmus…';
    try{
      await audio();assert(t);
      let buffer,a,b,offset=0;
      if(track===music){
        await prepareMusic();assert(t);buffer=musicBuffer;
        ({a,b}=audioBounds(buffer.duration,musicSettings));offset=Number(musicSettings.musicAt||0);
      }else{
        buffer=await clipBuffer(track);assert(t);
        ({a,b}=audioBounds(buffer.duration,{musicOffset:track.songOffset||0}));
        a+=(track.songAge||0)%(b-a);
      }
      const beat=FlowReels.detectBeat(buffer,a,b);
      if(!beat){$('reelMusicInfo').textContent='Rytmus nie je dostatočne pravidelný. Použi ťukanie.';return}
      phase=beat.phase+offset;marks=[];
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
  async function motionPeak(c,src,t,line){
    const probe=document.createElement('canvas');
    probe.width=48;probe.height=48;
    const ctx=probe.getContext('2d',{willReadFrequently:true});
    const samples=[],count=Math.min(36,Math.max(12,Math.ceil((src.end-src.start)*3)));

      for(let j=0;j<count;j++){
        if(line)line.textContent='Hľadám pohyb v zariadení · '+(j+1)+' / '+count;
        const time=src.start+(src.end-src.start-.001)*j/(count-1);
        const m=await load({...c,...src},time);assert(t);
        ctx.drawImage(m,0,0,48,48);
        const data=ctx.getImageData(0,0,48,48).data,pixels=new Uint8Array(48*48);
        for(let k=0;k<pixels.length;k++)pixels[k]=(data[k*4]+2*data[k*4+1]+data[k*4+2])/4;
        samples.push({time,pixels});
      }
    return FlowReels.findMotion(samples);
  }
  $('autoScan').onclick=async()=>{
    stop();compare(false);const t=token;
    $('reelApply').disabled=true;
    const next=positions.slice(),seen=new Set();
    try{
      for(const entry of timeline){
        const i=sourceIndex(entry.index),c=clips[i];
        if(c.kind!=='video'||seen.has(i))continue;
        seen.add(i);
        const {src,room,start,end}=spanFor(entry.index);
        if(room<.015)continue;
        note('Hľadám pohyb · video '+(i+1)+' / '+clips.length);
        const peak=await motionPeak(c,src,t);assert(t);
        if(peak!==null)next[i]=fxClamp((peak-src.start-(end-start)*.5)/room,0,1);
      }
      positions=next;rebuild(0);
      $('autoInfo').textContent='Výber skontroluj v časti Zábery. Pohyb kamery môže ovplyvniť odhad.';
    }catch(e){if(t===token){rebuild();$('autoInfo').textContent='Pohyb sa nedal určiť. Použi posuvník v časti Zábery.'}}
  };
  $('autoLength').onchange=()=>rebuild(0);
  async function auto(){
    const song=beatSource(),video=clips.some(c=>c.kind==='video');
    open(cinePresets.find(p=>p.id===(video?song?'drop':'rush':'photo')),true);
    if(song&&video){
      const currentDraft=draft;
      await $('reelDetect').onclick();
      if(!viewer.open||$('autoOptions').hidden||preset.id!=='drop'||running)return;
      if(draft===currentDraft&&$('reelMusicInfo').textContent.startsWith('Hľadám'))return;
    }
    if(video)$('autoScan').click();
  }
  $('reelFind').onclick=async()=>{
    const i=sourceIndex(shot),c=clips[i],{src,room,start,end}=spanFor(shot);
    if(c.kind!=='video'||room<.015)return;
    stop();compare(false);const t=token;
    $('reelFind').disabled=true;$('reelApply').disabled=true;
    const line=$('reelFindNote');
    try{
      const peak=await motionPeak(c,src,t,line);assert(t);

      if(peak!==null){
        positions[i]=fxClamp((peak-src.start-(end-start)*.5)/room,0,1);
        line.textContent='Odhad pohybu pri '+time(peak)+'. Polohu môžeš doladiť posuvníkom.';
        rebuild(shot);
      }else line.textContent='Výrazný pohyb sa nenašiel. Výber zostal nezmenený.';
    }catch(e){if(t===token)line.textContent='Pohyb sa nedal určiť. Použi posuvník.'}
    finally{if(t===token){$('reelFind').disabled=false;seek(position,0,playFrom)}}
  };
  return {open,catalogue,auto};
})();
