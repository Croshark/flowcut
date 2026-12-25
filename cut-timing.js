/* All edit points use half-open ranges. Keep the editor's clips intact, but
   play adjacent parts of a source as one stream whenever possible. */
(function(root){
  'use strict';
  const near=(a,b)=>Math.abs(a-b)<1e-7;
  const length=c=>(c.end-c.start)/c.speed;
  const same=(a,b,fields)=>fields.every(key=>a[key]===b[key]);
  const imageFields=['fit','look','brightness','contrast','saturation','sepia','zoom',
    'rotation','panX','panY','mirror','motion','vignette'];
  const textFields=['overlay','textStyle','textColor','textPos','textSize','textAnim','autoTitle'];
  const fxFields=['fxType','fxCount','fxAlpha','fxSpacing','fxColor','fxStrength','fxBpm','fxMotion','fxX','fxY'];
  function continuous(a,b){
    return !!a?.file && a.kind==='video' && b.kind==='video' && a.file===b.file &&
      a.speed===b.speed && near(a.end,b.start);
  }
  // Recover the original animation clock for a split. Never hide a transition
  // chosen by the user or overwrite an independent edit to the second part.
  function joinedPicture(a,b){
    if(!continuous(a,b)||a.clipFadeOut||b.clipFadeIn||
      (b.transition&&b.transition!=='none')||!same(a,b,imageFields))return null;
    const merged={...a,end:b.end,clipFadeOut:b.clipFadeOut};
    const offset=length(a);
    for(const text of [true,false]){
      const key=text?'text':'fx',from=key+'From',to=key+'To',age=text?'titleAge':'fxAge';
      const has=c=>text?!!c.overlay:!!c.fxType&&c.fxType!=='none';
      const fields=text?textFields:fxFields;
      if(has(a)&&has(b)){
        if(!same(a,b,fields)||a[to]||b[from]||
           !near((a[age]||0)+offset-(a[from]||0),b[age]||0))return null;
        merged[to]=b[to]?offset+b[to]:0;
      }else if(has(a)){
        if(!a[to])merged[to]=offset;
      }else if(has(b)){
        if(b[age])return null;
        for(const field of fields)merged[field]=b[field];
        merged[from]=offset+(b[from]||0);
        merged[to]=b[to]?offset+b[to]:0;
        merged[age]=0;
      }
    }
    return merged;
  }
  function pictures(items,indices){
    const out=[];
    for(const c of items){
      const combined=joinedPicture(out.at(-1),c);
      if(combined)out[out.length-1]=combined;
      else out.push(c);
      indices?.push(out.length-1);
    }
    // A ripple delete changes the source position, but the camera motion
    // should travel once over the surviving length, without zooming back.
    for(let i=0;i<out.length;){
      const c=out[i];
      let j=i+1,total=length(c);
      while(j<out.length&&c.kind==='video'&&c.motion&&c.motion!=='none'&&c.file&&
        out[j].file===c.file&&out[j].start>=out[j-1].end-1e-7&&same(c,out[j],imageFields)&&
        !out[j-1].clipFadeOut&&!out[j].clipFadeIn&&(!out[j].transition||out[j].transition==='none')){
        total+=length(out[j++]);
      }
      if(j>i+1){
        let offset=0;
        for(let k=i;k<j;k++){
          out[k]={...out[k],cameraOffset:offset,cameraDuration:total};
          offset+=length(out[k]);
        }
      }
      i=j;
    }
    return out;
  }
  function timeline(items,fps){
    let cursor=0;
    // Quantize the accumulated timeline only once, never round each part.
    const boundary=t=>Math.max(0,Math.ceil(t*fps-1e-8));
    return FlowReels.linkSongs(items.map((c,index)=>{
      const start=cursor,d=length(c);
      if(!Number.isFinite(d)||d<=0)throw Error('Neplatné trvanie klipu.');
      cursor+=d;
      return {c,index,start,end:cursor,length:d,first:boundary(start),last:boundary(cursor)};
    }));
  }
  function sampleTime(c,local){
    // Media timestamps may be rounded to microseconds. Stay on the intended
    // side of that boundary and never request an excluded outgoing frame.
    return Math.max(c.start,Math.min(c.end-.000001,c.start+local*c.speed+.000001));
  }
  function sources(plan,level){
    const out=[];
    for(const slot of plan){
      const prev=out.at(-1),volume=level(slot.c);
      if(prev&&continuous(prev.c,slot.c)&&prev.volume===volume){
        prev.c={...prev.c,end:slot.c.end};
        prev.end=slot.end;
        prev.length=prev.end-prev.start;
        prev.last=slot.last;
      }else out.push({...slot,volume});
    }
    return out;
  }
  function songs(plan){
    const out=[];
    for(const slot of plan){
      const prev=out.at(-1);
      const project=prev&&!prev.c.noSong&&!slot.c.noSong&&!prev.c.song&&!slot.c.song&&
        prev.c.songLevel===slot.c.songLevel;
      if(prev&&(slot.songContinued||project)){
        prev.end=slot.end;prev.length=prev.end-prev.start;
        prev.songContinues=slot.songContinues;
      }else out.push({...slot});
    }
    return out;
  }
  // Shift only music that was already continuous across this edit.
  // A later independent song selection keeps its own start point.
  function afterRemoval(plan,index,removed){
    const tail=[];
    let linked=true;
    for(const slot of plan.slice(index+1)){
      linked=linked&&slot.songContinued;
      tail.push(linked?{...slot.c,songAge:Math.max(0,slot.c.songAge-removed)}:slot.c);
    }
    return tail;
  }

  // Compare the same frames PRO will display. Slide both marks by an
  // integer number of output frames, without changing duration or music timing.
  function joinOptions(c,a,b,start,fps){
    const step=c.speed/fps,limit=Math.floor(fps*.1);
    const first=Math.ceil((start+(a-c.start)/c.speed)*fps-1e-8);
    const options=[];
    for(let i=-limit;i<=limit;i++){
      const delta=i*step,left=a+delta,right=b+delta;
      if(left<c.start+step-1e-8||right>c.end-step+1e-8)continue;
      const before=(first+i-1)/fps-start;
      const after=before+1/fps+(b-a)/c.speed;
      if(before<-1e-8||after>=length(c)-1e-8)continue;
      const times=[before-1/fps,before,after,after+1/fps].map(x=>
        Math.round(sampleTime(c,x)*1e6)/1e6);
      options.push({i,left,right,times});
    }
    return options;
  }
  function matchJoin(options,samples){
    let base,best;
    for(const option of options){
      const [a,b,c,d]=option.times.map(x=>samples.get(x));
      if(!a||!b||!c||!d)continue;
      let cost=0;
      for(let j=0;j<b.length;j++){
        const jump=c[j]-b[j];
        cost+=Math.abs(jump)+.5*Math.abs(jump-(b[j]-a[j]))+.5*Math.abs(jump-(d[j]-c[j]));
      }
      const score=cost/b.length+Math.abs(option.i)*.6;
      if(!option.i)base=score;
      if(!best||score<best.score)best={...option,score};
    }
    // Small differences can be noise. The manual edit wins ties.
    return best&&best.score+1<base*.94?best:null;
  }

  root.FlowCuts=Object.freeze({continuous,pictures,timeline,sampleTime,sources,songs,afterRemoval,joinOptions,matchJoin});
})(globalThis);
