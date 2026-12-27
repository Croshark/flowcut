/* One presentation clock for the editor, cut review, template player and
   realtime recording. Decoding/seeking never drives the project clock. */
const FlowPlayback=(()=>{
  'use strict';
  let active;
  const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  function stop(){
    if(!active)return;
    const run=active;
    active=null;
    if(run.cache)EffectPreview.idle(run.cache);
    run.closed=true;
    for(const node of run.nodes){
      try{node.stop()}catch{}
      node.disconnect();
    }
    run.nodes.clear();
    for(const clean of run.cleanup)clean();
  }
  function keep(run,src){
    if(!src)return;
    run.nodes.add(src);
    src.onended=()=>{src.disconnect();run.nodes.delete(src)};
  }
  function check(run){
    assert(run.t);
    if(run.closed)throw Error('Zastavené');
    if(run.error)throw run.error;
  }
  function previewSize(run){
    if(run.begin||run.target!==canvas)return;
    const {width,height}=canvas;
    const long=Math.max(width,height);
    const display=Math.max(canvas.clientHeight,canvas.clientWidth);
    const cap=Math.min(run.heavy?640:run.fps>30?720:960,Math.max(640,display*1.6));
    if(long<=cap)return;
    canvas.width=Math.round(width*cap/long);
    canvas.height=Math.round(height*cap/long);
    ctx.imageSmoothingQuality='medium';
    run.cleanup.push(()=>{
      const last=document.createElement('canvas');
      last.width=canvas.width;last.height=canvas.height;
      last.getContext('2d').drawImage(canvas,0,0);
      canvas.width=width;canvas.height=height;
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(last,0,0,width,height);
    });
  }
  function present(run,view,at,medium){
    check(run);
    const local=Math.max(0,at-view.start);
    if(!run.previous)previewSize(run);
    if(run.previous!==view){
      if(run.previous)resetFX(view.c);
      run.previous=view;
    }
    const index=Math.floor((at-run.at)*30+1e-6);
    const cached=run.cache?.get(index);
    if(cached&&cached.view.c.id===view.c.id&&Math.abs(cached.time-local)<1/30+1e-7){
      EffectPreview.paint(cached,run.target);
      if(run.target===canvas)fxReport(view.c,local);
    }else if(run.cache&&needsPersonAI(view.c)){
      // The active range has already been rendered. No segmentation or
      // ghost history is needed before that range during live playback.
      view.plain??={...view.c,fxType:'none'};
      view.plainList??=run.pictures.map(c=>c===view.c?view.plain:c);
      draw(view.plain,medium,local,false,run.target,view.plainList);
    }else draw(view.c,medium,local,false,run.target,run.pictures);
    if(run.overlay){
      run.overlay.draw(run.target,at);
      if(run.target===canvas)updateFXMonitor();
    }
    while(run.index+1<run.plan.length&&at>=run.plan[run.index].end-1e-9)run.index++;
    const slot=run.plan[run.index];
    run.update(slot,Math.max(0,at-slot.start),at);
  }
  function start(run){
    run.started=true;
    run.begin?.();
    run.zero=ac.currentTime;
  }
  async function* frames(run,M,limit){
    const {at,end,fps,target}=run;
    for(const p of run.views){
      check(run);
      const first=Math.max(0,Math.ceil((p.start-at)*fps-1e-8));
      const last=Math.ceil((Math.min(end,p.end)-at)*fps-1e-8);
      if(last<=first)continue;
      if(p.c.kind==='image'){
        const medium=await img(p.c);
        for(let k=first;k<last;k++)yield {at:at+k/fps,view:p,medium};
        continue;
      }
      const w=await p.track.getDisplayWidth(),h=await p.track.getDisplayHeight();
      const longEdge=Math.min(Math.max(w,h),Math.max(target.width,target.height),run.begin?2160:run.heavy?640:960);
      const options=w>h?{width:longEdge}:{height:longEdge};
      // A decoded canvas remains owned by the queue until it has been drawn.
      const sink=new M.CanvasSink(p.track,{...options,poolSize:limit+2});
      const times=Array.from({length:last-first},(_,i)=>
        p.base+FlowCuts.sampleTime(p.c,Math.max(0,at+(first+i)/fps-p.start)));
      let k=first;
      for await(const frame of sink.canvasesAtTimestamps(times)){
        check(run);
        if(!frame?.canvas)throw Error('Chýba snímka zdrojového videa.');
        yield {at:at+k++/fps,view:p,medium:frame.canvas};
      }
      if(k!==last)throw Error('Nepodarilo sa prečítať celý úsek videa.');
    }
  }
  async function buffered(run){
    const {t,at,end,plan,fps}=run;
    const M=await qualityTimeout(loadPrecision(),2200,'Príprava náhľadu');
    check(run);
    const inputs=new Map();
    const release=()=>{for(const input of inputs.values())input.dispose?.();inputs.clear()};
    run.cleanup.push(release);
    await openTracks(M,run.views,inputs,t);
    check(run);
    // Keep a short, bounded lead. Use the same timeline and audio mix as PRO.
    const limit=run.begin?5:(fps>30?16:10);
    const queue=[],samples=frames(run,M,limit);
    let nextAudio=at, audioBusy=false, reading=false, done=false;
    const fill=async()=>{
      if(reading||done)return;
      reading=true;
      try{
        while(!run.closed&&queue.length<limit){
          const sample=await samples.next();
          if(sample.done){done=true;break}
          queue.push(sample.value);
        }
      }finally{reading=false}
    };
    run.cleanup.push(()=>{samples.return().catch(()=>{});queue.length=0});
    const block=async()=>{
      const origin=nextAudio;
      nextAudio=Math.min(end,origin+6);
      const buffer=await precisionAudio(M,plan,inputs,nextAudio-origin,t,origin);
      check(run);
      return {buffer,origin};
    };
    const playBlock=({buffer,origin})=>{
      if(!buffer||run.closed)return;
      const src=ac.createBufferSource();
      src.buffer=buffer;src.connect(musicGain);
      const when=run.zero+(origin-at),late=Math.max(0,ac.currentTime-when);
      if(late>=buffer.duration){src.disconnect();return}
      keep(run,src);
      src.start(when+late,late);
    };
    const [opening]=await Promise.all([block(),fill()]);
    check(run);
    if(!queue.length)throw Error('Prázdny náhľad.');
    const first=queue.shift();
    present(run,first.view,first.at,first.medium);
    start(run);
    playBlock(opening);
    const fail=e=>{if(!run.closed)run.error=e};
    while(true){
      check(run);
      const now=at+(ac.currentTime-run.zero);
      if(now>=end)break;
      if(!audioBusy&&nextAudio<end-1e-8&&nextAudio-now<3){
        audioBusy=true;
        block().then(playBlock).catch(fail).finally(()=>{audioBusy=false});
      }
      let frame;
      while(queue.length&&queue[0].at<=now+1e-6)frame=queue.shift();
      if(frame)present(run,frame.view,frame.at,frame.medium);
      if(!reading&&!done&&queue.length<limit)fill().catch(fail);
      await nextPaint();
    }
  }

  // Native fallback for missing WebCodecs, offline use and unsupported formats.
  // The next player seeks while the current one is still visible. A normal
  // split shares one decoder, even when its parts have different visual grades.
  async function native(run){
    const {plan,at,end}=run;
    if(run.overlays.length){
      run.overlay=Broll.native(run.overlays,at,end,!!run.begin);
      run.cleanup.push(()=>run.overlay.close());
      await run.overlay.ready();check(run);
    }
    const runs=FlowCuts.sources(plan,nativeOriginalLevel).filter(p=>p.end>at+1e-8&&p.start<end-1e-8);
    const songs=FlowCuts.songs(plan).filter(p=>p.end>at&&p.start<end&&!p.c.noSong&&(p.c.song||music));
    const voiceBus=automationBus(ac,musicGain,musicSettings.voicePoints,at,end);
    const musicBus=automationBus(ac,musicGain,musicSettings.musicPoints,at,end);
    run.cleanup.push(()=>{voiceBus.close();musicBus.close()});
    const players=[];
    const prepare=async(i)=>{
      if(i>=runs.length)return;
      const slot=runs[i], c=slot.c;
      if(c.kind==='image')return {medium:await img(c)};
      const ix=i%2;
      if(!players[ix]){
        const video=document.createElement('video');
        video.playsInline=true;video.preload='auto';
        const source=ac.createMediaElementSource(video);
        const level=ac.createGain();
        level.gain.value=0;
        source.connect(level);level.connect(voiceBus.node);
        players[ix]={medium:video,level};
        run.cleanup.push(()=>{
          video.pause();source.disconnect();level.disconnect();
          video.removeAttribute('src');video.load();
        });
      }
      const player=players[ix],video=player.medium;
      video.pause();
      if(video.getAttribute('src')!==c.url||video.readyState<2)
        await event(video,'loadeddata',()=>{video.src=c.url;video.load()});
      check(run);
      const time=c.start+Math.max(0,at-slot.start)*c.speed;
      if(Math.abs(video.currentTime-time)>.00001)
        await event(video,'seeked',()=>{video.currentTime=time});
      check(run);
      video.playbackRate=c.speed;
      return player;
    };
    const preload=i=>prepare(i).catch(e=>{if(!run.closed)run.error=e});
    const prepared=[preload(0),preload(1)];
    const buffers=await Promise.all(songs.map(p=>p.c.song?clipBuffer(p.c):musicBuffer));
    const retained=retainedRuns(plan).filter(r=>r.end>at&&r.at<end);
    const retainedBuffers=await Promise.all(retained.map(r=>retainedBuffer(r.sound)));
    let vi=0,lastDraw=-Infinity;
    for(let i=0;i<runs.length;i++){
      const group=runs[i],player=await prepared[i];
      check(run);
      const movie=group.c.kind==='video';
      const from=Math.max(at,group.start),until=Math.min(end,group.end);
      if(movie){
        const video=player.medium;
        if(!i){await video.play();check(run)}
        else video.play().catch(e=>{if(!run.closed&&e.name!=='AbortError')run.error=e});
      }
      if(!i){
        present(run,run.views[vi],at,player.medium);
        start(run);lastDraw=0;
        voiceBus.schedule(run.zero);musicBus.schedule(run.zero);
        retained.forEach((r,j)=>keep(run,scheduleRetained(ac,voiceBus.node,retainedBuffers[j],r,at,end,run.zero)));
        songs.forEach((s,j)=>{
          const a=Math.max(s.start,at),b=Math.min(end,s.end);
          keep(run,scheduleSong(ac,musicBus.node,buffers[j],s,a-s.start,b-a,plan.at(-1).end,run.zero+(a-at)));
        });
      }else prepared[i+1]=preload(i+1);
      if(movie){
        const g=player.level.gain,now=ac.currentTime,finish=run.zero+(until-at);
        g.cancelScheduledValues(now);
        const edge=Math.max(0,Math.min(.003,(finish-now)/2));
        g.setValueAtTime(i?0:group.volume,now);
        if(i)g.linearRampToValueAtTime(group.volume,now+edge);
        if(i<runs.length-1&&edge>0){
          g.setValueAtTime(group.volume,finish-edge);
          g.linearRampToValueAtTime(0,finish);
        }
      }
      while(true){
        check(run);
        const time=Math.max(from,at+(ac.currentTime-run.zero));
        if(time>=until-1e-7)break;
        while(vi+1<run.views.length&&time>=run.views[vi].end-1e-9)vi++;
        // Don't expose excluded source frames even when the media clock leads.
        const tick=Math.floor((time-at)*run.fps+1e-6);
        if((tick!==lastDraw||run.previous!==run.views[vi])&&
           (!movie||player.medium.currentTime<group.c.end-1e-6)){
          present(run,run.views[vi],time,player.medium);
          lastDraw=tick;
        }
        await nextPaint();
      }
      if(movie){player.medium.pause();player.level.gain.cancelScheduledValues(0);player.level.gain.value=0}
    }
  }

  async function play({t,list,plan=studioClipPlan(list),at=0,end=plan.at(-1).end,target=canvas,update,begin,overlays=[]}){
    assert(t);
    stop();
    if(end-at<1e-7)return;
    const pictures=FlowCuts.pictures(list);
    const rate=Number($('proFps').value)||30;
    const heavy=pictures.some(c=>needsPersonAI(c)||['rgb','blur','echo','shock'].includes(c.fxType));
    const fps=!begin&&heavy?Math.min(rate,30):rate;
    const views=FlowCuts.timeline(pictures,fps).filter(p=>p.end>at+1e-8&&p.start<end-1e-8);
    if(!views.length)return;
    const first=views[0],startPos=first.c.start+Math.max(0,at-first.start)*first.c.speed;
    v.pause();
    if(views.some(p=>needsPersonAI(p.c))){await loadPersonModel();assert(t)}
    let cache=begin?null:EffectPreview.schedule(views,at,end,false);
    if(cache){
      const label=target===canvas?'fxVisibleStatus':target.id==='cutCanvas'?'cutHint':'reelNote';
      const node=$(label),previous=node.textContent;
      const progress=p=>{
        const text='Pripravujem AI efekt · '+p+' %';
        if(target===canvas)fxNotice(text);else node.textContent=text;
      };
      progress(0);
      try{
        cache=await EffectPreview.ready(cache,target,pictures,t,progress);
        assert(t);
      }finally{
        if(t===token){
          if(target===canvas)fxNotice(previous);else node.textContent=previous;
        }
      }
    }
    try{
      if(!cache||!needsPersonAI(first.c)){
        await prepareFXPreview(first.c,startPos,t,target,pictures);assert(t);
      }else resetFX(first.c);
    }catch(error){if(cache)EffectPreview.idle(cache);throw error}
    const make=()=>active={t,plan,pictures,views,at,end,begin,target,fps,update,cache,heavy,overlays,
      index:Math.max(0,plan.findIndex(p=>p.end>at+1e-8)),nodes:new Set(),cleanup:[]};
    let run=make();
    try{
      if(!overlays.length&&!begin&&window.VideoDecoder&&views.some(p=>p.c.kind==='video')&&plan.length>1){
        try{await buffered(run);return}
        catch(e){
          check(run);
          if(run.started)throw e;
          stop();run=make();
        }
      }
      await native(run);
    }finally{if(active===run)stop()}
  }
  return {play,stop};
})();
