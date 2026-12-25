/* Precompute expensive frames off the playback clock. Only the most recent
   preview is retained. A new edit never reuses a stale picture. */
const EffectPreview=(()=>{
  const fps=30, budget=32*1024*1024;
  function size(target,count){
    const scale=Math.min(1,640/Math.max(target.width,target.height),
      Math.sqrt(budget/(4*count*target.width*target.height)));
    return [Math.max(1,Math.floor(target.width*scale)),Math.max(1,Math.floor(target.height*scale))];
  }
  function schedule(views,at,end,solo){
    const frames=new Map();
    for(const view of views){
      const c=view.c;
      if(!solo&&!needsPersonAI(c))continue;
      const a=solo?at:Math.max(at,view.start+(c.fxFrom||0));
      const b=solo?end:Math.min(end,view.start+FlowReels.fxEnd(c));
      const first=Math.max(0,Math.ceil((a-at)*fps-1e-8)),last=Math.ceil((b-at)*fps-1e-8);
      if(last<=first)continue;
      if(last-first+frames.size>120)return null;
      for(let k=first;k<last;k++)frames.set(k,{view,time:Math.max(0,at+k/fps-view.start)});
    }
    return frames.size?frames:null;
  }
  function release(frames){
    if(!frames)return;
    for(const item of frames.values())if(item.picture)item.picture.width=item.picture.height=0;
    frames.clear();
  }
  async function prepare(frames,target,list,t,report){
    const [width,height]=size(target,frames.size);
    let count=0,lastPaint=0;
    try{
      const groups=new Map();
      for(const entry of frames.values()){
        if(!groups.has(entry.view))groups.set(entry.view,[]);
        groups.get(entry.view).push(entry);
      }
      for(const [view,entries] of groups){
        const c=view.c;
        assert(t);
        const work=document.createElement('canvas');
        work.width=width;work.height=height;
        await prepareFXPreview(c,c.start+entries[0].time*c.speed,t,work,list);
        assert(t);
        async function render(entry,media){
          assert(t);
          draw(c,media,entry.time,false,work,list);
          entry.evidence=fxEvidence;
          const picture=document.createElement('canvas');
          picture.width=width;picture.height=height;
          picture.getContext('2d',{alpha:false}).drawImage(work,0,0);
          entry.picture=picture;
          count++;
          if(performance.now()-lastPaint>45||count===frames.size){
            report(Math.floor(count*100/frames.size));
            lastPaint=performance.now();
            await wait(0);assert(t);
          }
        }
        let input,index=0;
        if(c.kind==='video'&&window.VideoDecoder){
          try{
            const M=await qualityTimeout(loadPrecision(),2200,'Príprava snímok');assert(t);
            input=new M.Input({formats:M.ALL_FORMATS,source:new M.BlobSource(c.file)});
            const track=await input.getPrimaryVideoTrack(),base=await track.getFirstTimestamp();
            const w=await track.getDisplayWidth(),h=await track.getDisplayHeight();
            const edge=Math.min(Math.max(w,h),Math.max(width,height));
            const sink=new M.CanvasSink(track,{...(w>h?{width:edge}:{height:edge}),poolSize:2});
            const times=entries.map(e=>base+FlowCuts.sampleTime(c,e.time));
            for await(const sample of sink.canvasesAtTimestamps(times)){
              assert(t);
              if(!sample?.canvas)break;
              await render(entries[index],sample.canvas);
              index++;
            }
          }catch(e){assert(t);if(e.name==='SecurityError')throw e}
          finally{input?.dispose?.()}
        }
        // Local media seeking is also available offline, before WebCodecs loads.
        for(;index<entries.length;index++){
          assert(t);
          const entry=entries[index];
          await render(entry,await load(c,FlowCuts.sampleTime(c,entry.time)));
        }
        work.width=work.height=0;
      }
    }catch(e){release(frames);throw e}
  }
  // The key includes the source, timing, neighboring transitions and every
  // visual setting. Hold a single preview for rapid replay, never project data.
  let saved=null,expiry,nextId=0;
  const ids=new WeakMap();
  function sourceId(file){
    if(!ids.has(file))ids.set(file,++nextId);
    return ids.get(file);
  }
  function forget(){
    clearTimeout(expiry);
    if(saved)release(saved.frames);
    saved=null;
  }
  function idle(frames){
    if(saved?.frames===frames){
      clearTimeout(expiry);
      expiry=setTimeout(forget,45000);
    }
  }
  async function ready(frames,target,list,t,report){
    const key=JSON.stringify([target.width,target.height,
      [...frames.values()].map(e=>[list.indexOf(e.view.c),e.time]),
      list.map(({url,song,file,...settings})=>[sourceId(file),settings])]);
    if(saved?.key===key){
      clearTimeout(expiry);
      return saved.frames;
    }
    forget();
    await prepare(frames,target,list,t,report);
    assert(t);
    saved={frames,key};
    return frames;
  }
  function paint(entry,target){
    target.getContext('2d').drawImage(entry.picture,0,0,target.width,target.height);
    fxEvidence=entry.evidence;
    if(target===canvas)updateFXMonitor();
  }
  let restoreSize;
  function cancel(){
    restoreSize?.();
    restoreSize=null;
  }
  async function solo(c,start,end,t,reportFrame){
    let frames=schedule([{c,start:0}],start,end,true);
    if(!frames)throw Error('Príliš krátky úsek na náhľad.');
    const w=canvas.width,h=canvas.height;
    try{
      frames=await ready(frames,canvas,clips,t,p=>fxNotice('Pripravujem efekt · '+p+' %'));
      assert(t);
      const first=frames.get(0).picture;
      restoreSize=()=>{canvas.width=w;canvas.height=h;ctx.imageSmoothingQuality='high'};
      canvas.width=first.width;canvas.height=first.height;
      fxNotice('Prehrávam efekt · 30 FPS');
      let zero,shown=-1;
      while(true){
        const now=await new Promise(resolve=>requestAnimationFrame(resolve));
        assert(t);zero??=now;
        const elapsed=(now-zero)/1000;
        const k=Math.min(frames.size-1,Math.floor(elapsed*fps+.001));
        if(shown!==k){
          const entry=frames.get(k);
          paint(entry,canvas);shown=k;
          reportFrame(entry.time,entry.evidence);
        }
        if(elapsed>=end-start)break;
      }
      const last=frames.get(shown);
      cancel();
      paint(last,canvas);
    }finally{if(t===token)cancel();idle(frames)}
  }
  return {schedule,ready,idle,paint,solo,cancel};
})();
