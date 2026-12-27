/* The picture overlay is timed independently of the base edit and is always silent. */
const Broll=(()=>{
 'use strict';
 const epsilon=1e-8;
 function activeAt(items,time){
  for(let i=items.length-1;i>=0;i--){
   const item=items[i];
   if(time>=item.at-epsilon&&time<item.at+item.length-epsilon)return item;
  }
 }
 function spans(items,start,end){
  const marks=[...new Set([start,end,...items.flatMap(item=>[item.at,item.at+item.length])
   .filter(t=>t>start&&t<end)])].sort((a,b)=>a-b);
  const runs=[];
  for(let i=0;i<marks.length-1;i++){
   const at=marks[i], until=marks[i+1],item=activeAt(items,at);
   if(!item)continue;
   const prev=runs.at(-1);
   if(prev?.item===item&&prev.end===at)prev.end=until;
   else runs.push({item,start:at,end:until});
  }
  return runs;
 }
 function paint(target,media){
  const w=media.videoWidth||media.naturalWidth||media.width;
  const h=media.videoHeight||media.naturalHeight||media.height;
  if(!w||!h)throw Error('Chýba snímka prekrytia.');
  const scale=Math.max(target.width/w,target.height/h);
  const out=target.getContext('2d');
  out.drawImage(media,(target.width-w*scale)/2,(target.height-h*scale)/2,w*scale,h*scale);
 }
 function picturePlayer(item){
  const url=URL.createObjectURL(item.file);
  const video=item.kind==='video';
  const medium=video?document.createElement('video'):new Image();
  if(video){medium.muted=true;medium.playsInline=true;medium.preload='auto'}
  const ready=event(medium,video?'loadeddata':'load',()=>{medium.src=url});
  return {medium,video,async seek(time){
   await ready;
   if(video&&Math.abs(medium.currentTime-time)>.0001)
    await event(medium,'seeked',()=>{medium.currentTime=Math.max(0,Math.min(time,medium.duration-.00001))});
   return medium;
  },close(){
   if(video)medium.pause();
   medium.removeAttribute('src');if(video)medium.load();
   URL.revokeObjectURL(url);
  }};
 }
 const position=(item,time)=>item.offset+Math.max(0,time-item.at);
 let still,stillFile,stillQueue=Promise.resolve(),stillIndex=0;
 function clearPreview(){
  stillIndex++;
  still?.close();still=null;stillFile=null;
  stillQueue=Promise.resolve();
 }
 async function preview(time,t){
  const item=activeAt(broll,time);
  if(!item)return;
  const serial=++stillIndex;
  const job=stillQueue.then(async()=>{
   if(serial!==stillIndex||t!==token)return;
   if(stillFile!==item.file){
    still?.close();still=picturePlayer(item);stillFile=item.file;
   }
   try{
    const media=await still.seek(position(item,time));
    if(serial===stillIndex&&t===token){paint(canvas,media);updateFXMonitor()}
   }catch(error){if(serial===stillIndex&&t===token){clearPreview();throw error}}
  });
  stillQueue=job.catch(()=>{});
  return job;
 }

 function native(items,at,end,strict){
  const runs=spans(items,at,end);
  let index=0,live=null,next=null,closed=false;
  function prepare(run){
   const player=picturePlayer(run.item);
   const state={run,player,ready:false};
   state.task=player.seek(position(run.item,run.start)).then(()=>{state.ready=true})
    .catch(error=>{state.error=error});
   return state;
  }
  if(runs.length)live=prepare(runs[0]);
  return {
   async ready(){
    await live?.task;
    if(live?.error)throw live.error;
    if(!closed&&runs.length>1)next=prepare(runs[1]);
   },
   draw(target,time){
    while(live&&time>=live.run.end-epsilon){
     live.player.close();index++;
     live=next;next=null;
     if(runs[index+1])next=prepare(runs[index+1]);
    }
    if(!live||time<live.run.start-epsilon)return;
    if(live.error)throw live.error;
    if(!live.ready){
     if(strict)throw Error('Prekrytie sa nenačítalo včas. Skús režim PRO.');
     return;
    }
    if(live.player.video&&!live.started){
     live.started=true;
     live.player.medium.play().catch(error=>{if(!closed)live.error=error});
    }
    paint(target,live.player.medium);
   },
   close(){closed=true;live?.player.close();next?.player.close()}
  };
 }

 function precision(items,M,fps,frames,inputs,t){
  const runs=spans(items,0,frames/fps);
  let index=0,current=null;
  async function release(){
   const previous=current;current=null;
   previous?.player?.close();
   if(previous?.iterator)try{
    await qualityTimeout(Promise.resolve(previous.iterator.return()),3000,'Ukončenie prekrytia');
   }catch{}
  }
  async function start(run,k){
   const item=run.item;
   const state={run};
   current=state;
   if(item.kind==='image'){
    state.player=picturePlayer(item);
    state.medium=await state.player.seek(0);
    return;
   }
   if(!inputs.has(item.file))
    inputs.set(item.file,new M.Input({formats:M.ALL_FORMATS,source:new M.BlobSource(item.file)}));
   const track=await inputs.get(item.file).getPrimaryVideoTrack();
   if(!track||!await track.canDecode())throw Error('PRO nevie dekódovať prekrytie „'+item.file.name+'“.');
   const base=await track.getFirstTimestamp();
   const last=Math.min(frames,Math.ceil(run.end*fps-epsilon));
   const times=Array.from({length:last-k},(_,i)=>
    base+Math.min(item.offset+item.length-.000001,position(item,(k+i)/fps)+.000001));
   state.iterator=new M.CanvasSink(track,{poolSize:2}).canvasesAtTimestamps(times)[Symbol.asyncIterator]();
  }
  return {async draw(target,k){
   const at=k/fps;
   while(runs[index]&&at>=runs[index].end-epsilon)index++;
   const run=runs[index];
   if(current&&current.run!==run)await release();
   if(!run||at<run.start-epsilon)return;
   if(!current)await start(run,k);
   const media=current.medium||(await qualityTimeout(current.iterator.next(),25000,'Dekódovanie prekrytia')).value?.canvas;
   assert(t);
   if(!media)throw Error('Chýba snímka prekrytia „'+run.item.file.name+'“.');
   paint(target,media);
  },close:release};
 }
 return {preview,clearPreview,native,precision,activeAt,picturePlayer,paint};
})();
