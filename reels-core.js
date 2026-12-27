/* Time values for titles, transitions and FX are in output seconds. Source
   in/out points stay in media seconds. No DOM, decoding or URL ownership here. */
(function (root) {
  'use strict';
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const length = c => (c.end - c.start) / c.speed;
  const impulses = { shock: .8, shake: .6, zoomfx: .6, light: 1.1 };
  const temporal = new Set(['ghost', 'neon', 'echo', 'blur']);
  const fxDefaults = {
    fxType: 'none', fxCount: 3, fxAlpha: 35, fxSpacing: 180, fxColor: '#ffffff',
    fxStrength: 55, fxBpm: 100, fxFrom: 0, fxTo: 0, fxMotion: true,
    fxAge: 0, fxX: 50, fxY: 50
  };
  const transitions = { none: 'Ostrý strih', whip: 'Švih', push: 'Nárazový zoom', burn: 'Filmový presvit', dip: 'Cez čiernu', white: 'Cez bielu', shutter: 'Clona' };
  const animations = { none: 'Bez animácie', slide: 'Výsuv', pop: 'Náraz', reveal: 'Odhalenie' };
  const accents = { whip: '#a9fc54', push: '#ac99ff', burn: '#ffac66', dip: '#8dd8ff', none: '#c4ccd9' };
  const styles = {
    drop:     ['push','pop',    ['zoomfx','rgb','shake','shock']],
    solar:    ['burn','reveal', ['light','none','light']],
    rush:     ['whip','slide',  ['blur','zoomfx','echo','shake']],
    street:   ['whip','slide'], sunset: ['burn','reveal'], slow: ['dip','reveal'],
    training: ['none','slide'], mono: ['dip','reveal'], action: ['push','pop'],
    night:    ['dip','slide'], reel: ['push','slide'], photo: ['burn','reveal'],
    clean:    ['none','none'], freerun: ['whip','pop'], finale: ['dip','reveal'],
    saltoghost: ['none','none'], freerunecho: ['whip','slide'], neontrick: ['push','pop'],
    impactwave: ['push','pop'], motionflow: ['burn','reveal']
  };
  // Preset metadata and timing share one source so the gallery, preview and
  // exported project use the same definitions. Times are in output seconds.
  const presets = [
    {id:'drop',name:'Beat Drop',tag:'RYTMUS / 120 BPM',desc:'Zoom, RGB, otras a vlna na dobu',look:'street',speeds:[1,1.5,1,.5],seconds:2,title:'ON THE BEAT',beats:4,bpm:120,contrast:105,split:true},
    {id:'solar',name:'Afterglow',tag:'FILM / 0,75–1×',desc:'Jantárové svetlo cez spomalený záber',look:'warm',speeds:[.75,1],seconds:3.5,title:'AFTERGLOW',motion:'drift',fade:.22,vignette:18},
    {id:'rush',name:'Parkour Rush',tag:'AKCIA / 0,75–2×',desc:'Švih, stopa pohybu a otras na záver',look:'street',speeds:[1,2,.75,1.5],seconds:1.75,times:[1.5,.9,2,1.2],title:'FULL SEND',saturation:110,split:true},
    {id:'street',name:'Street Flow',tag:'ULICA / 1–2×',desc:'Kontrast, krátke strihy a výrazný titulok',look:'street',speeds:[1,1.5,2],seconds:2.5,times:[2.5,1.75,1.25],title:'STREET FLOW',contrast:108,saturation:90,split:true},
    {id:'sunset',name:'Golden Hour',tag:'FILM / 0,75–1×',desc:'Zlaté tóny, jemný pohyb a zatmenie',look:'warm',speeds:[.75,1,.75],seconds:4,title:'GOLDEN HOUR',sepia:12,fade:.35,motion:'drift'},
    {id:'slow',name:'Slow Motion',tag:'TRIK / 0,5×',desc:'Polovičná rýchlosť bez pohybu kamery',look:'none',speeds:[.5],seconds:5,title:'IN MOTION',video:true},
    {id:'training',name:'Training Day',tag:'TRÉNING / 1×',desc:'Prirodzené farby a plná rýchlosť',look:'none',speeds:[1],seconds:4,title:'TRAINING DAY'},
    {id:'mono',name:'Black & White',tag:'MONO / 1×',desc:'Čiernobiely kontrast a čistý titulok',look:'mono',speeds:[1],seconds:3,title:'NO LIMITS',contrast:112},
    {id:'action',name:'Action Cut',tag:'AKCIA / 1,5–3×',desc:'Zrýchlenie a krátke nárazové strihy',look:'street',speeds:[1.5,2,3,1.5],seconds:1.5,times:[1.5,1,.7,1.2],title:'ACTION CUT',contrast:108,split:true},
    {id:'night',name:'Night Session',tag:'NOC / 1×',desc:'Chladné tiene, tlmené farby a vinetácia',look:'night',speeds:[1],seconds:3,title:'NIGHT SESSION',saturation:82,brightness:96,vignette:32},
    {id:'reel',name:'Reels Highlight',tag:'REELS / 9:16',desc:'Krátke momenty s voľbou miesta akcie',look:'street',speeds:[1,1.5,.75],seconds:3,times:[2,1.5,3],title:'HIGHLIGHTS',fade:.15},
    {id:'photo',name:'Photo Story',tag:'FOTKY / 3 s',desc:'Jemný pohyb, celý záber a mäkké pozadie',look:'warm',speeds:[1],seconds:3,title:'THE STORY',motion:'drift',fade:.2},
    {id:'clean',name:'Clean Edit',tag:'ČISTÝ STRIH / 1×',desc:'Pôvodné farby, ostré strihy, bez efektov',look:'none',speeds:[1],seconds:4,title:''},
    {id:'freerun',name:'Freerun Mix',tag:'FLOW / 0,75–2×',desc:'Striedanie rýchlosti a spomaleného triku',look:'street',speeds:[2,.75,1.25,.75],seconds:2.8,times:[1.25,2.8,1.5,2.8],title:'FREERUN MIX',split:true,video:true},
    {id:'finale',name:'Epic Finale',tag:'FINÁLE / 0,5×',desc:'Dlhší posledný záber s pomalým zatmením',look:'warm',speeds:[1,.75],seconds:2.5,title:'ONE MORE TRY',fade:.65,motion:'driftOut'},
    {id:'saltoghost',name:'Salto Ghost AI',fx:'ghost',tag:'AI / OSOBA',desc:'Až tri priehľadné stopy pohybu osoby',look:'none',speeds:[.75,1],seconds:5,title:''},
    {id:'freerunecho',name:'Freerun Echo',fx:'echo',tag:'ECHO / 1×',desc:'Tri posunuté kópie celého obrazu',look:'street',speeds:[1],seconds:4,title:''},
    {id:'neontrick',name:'Neon Trick',fx:'neon',tag:'AI / OSOBA',desc:'Limetkový obrys rozpoznanej osoby',look:'none',speeds:[1],seconds:4,title:''},
    {id:'impactwave',name:'Impact Wave',fx:'shock',tag:'DOPAD / 1×',desc:'Vlna v čase a na mieste, ktoré vyberieš',look:'street',speeds:[1],seconds:4,title:''},
    {id:'motionflow',name:'Motion Flow',fx:'blur',tag:'FILM / 1×',desc:'Krátka mäkká stopa pohybu v teplých tónoch',look:'warm',speeds:[1],seconds:4,title:''}
  ];
  const featured=presets.slice(0,3);
  const requiresVideo=p=>!!p.video||temporal.has(p.fx);
  const impactTypes=new Set(['shake','shock']);
  function visual(p) {
    const [transition,animation,cycle] = styles[p.id] || styles.clean;
    return {transition,animation,cycle,accent:accents[transition]};
  }
  function fxEnd(c) {
    const d = length(c);
    const stop = impulses[c.fxType];
    return Math.min(c.fxTo > 0 ? c.fxTo : d, d,
      stop ? (+c.fxFrom || 0) + Math.max(0, stop - (c.fxAge || 0)) : d);
  }

  // Intersect a source interval with the old timeline before retiming it.
  // A cut inside an impact must continue its decay instead of firing it again.
  function segment(c, start, end, speed = c.speed) {
    const n = {...c, start, end, speed, reelSource: null};
    const shift = (start - c.start) / c.speed, ratio = c.speed / speed;
    if(c.song){
      n.songAge=(c.songAge||0)+Math.max(0,shift-(c.songAt||0));
      if(c.songAt)n.songAt=Math.max(0,((c.songAt||0)-shift)*ratio);
    }
    const d = length(n);
    const slice = (from, to) => {
      const a = Math.max(0, ((from || 0) - shift) * ratio);
      const b = to > 0 ? Math.min(d, (to - shift) * ratio) : d;
      return b - a > 1e-7 ? [a, b >= d - 1e-7 ? 0 : b] : null;
    };
    if (c.overlay) {
      const t = slice(c.textFrom, c.textTo);
      if (t) {
        [n.textFrom,n.textTo] = t;
        n.titleAge = ((c.titleAge || 0) + Math.max(0, shift - (c.textFrom || 0))) * ratio;
      } else Object.assign(n, {overlay:'', textFrom:0, textTo:0, titleAge:0});
    }
    if (c.fxType && c.fxType !== 'none') {
      const t = slice(c.fxFrom, c.fxTo);
      n.fxAge = (c.fxAge || 0) + Math.max(0, shift - (c.fxFrom || 0));
      if (!t || (impulses[c.fxType] && n.fxAge >= impulses[c.fxType])) Object.assign(n, fxDefaults);
      else [n.fxFrom,n.fxTo] = t;
    }
    return n;
  }
  function parts(c, points, rates) {
    const retime = seconds => {
      const x = c.start + seconds*c.speed;
      return rates.reduce((time,rate,i) => time + Math.max(0,Math.min(x,points[i+1])-points[i])/rate,0);
    };
    const effectStart=retime(c.fxFrom || 0)-(c.fxAge || 0);
    const titleStart=retime(c.textFrom || 0)-(c.titleAge || 0);
    const songStart=retime(c.songAt||0);
    let elapsed=0;
    return rates.map((rate,i) => {
      const n = segment(c, points[i], points[i+1], rate);
      if(c.song){
        n.songAge=(c.songAge||0)+Math.max(0,elapsed-songStart);
        if(c.songAt)n.songAt=Math.max(0,songStart-elapsed);
      }
      if (i) { n.transition = 'none'; n.clipFadeIn = 0; }
      if (i !== rates.length-1) n.clipFadeOut = 0;
      if (n.overlay) n.titleAge=Math.max(0,elapsed-titleStart);
      if (impulses[c.fxType]) {
        const from=Math.max(0,effectStart-elapsed);
        const until=Math.min(length(n),effectStart+impulses[c.fxType]-elapsed,
          c.fxTo>0?retime(c.fxTo)-elapsed:Infinity);
        if (until-from<=1e-7) Object.assign(n,fxDefaults);
        else {
          for (const key of Object.keys(fxDefaults)) n[key]=c[key]??fxDefaults[key];
          n.fxFrom=from;n.fxAge=Math.max(0,elapsed-effectStart);
          n.fxTo=c.fxTo>0?until:0;
        }
      }
      elapsed+=length(n);
      return n;
    });
  }
  function sourceBounds(c) {
    const s = c.reelSource;
    if (s && s.in === c.start && s.out === c.end) return {start:s.start,end:s.end};
    return {start:c.start,end:c.end};
  }
  function setFX(c, type) {
    Object.assign(c, fxDefaults, {fxType:type});
    if (type === 'ghost') Object.assign(c,{fxColor:'original', fxAlpha:50,fxSpacing:140});
    if (type === 'neon') Object.assign(c,{fxColor:'#c8fa35',fxStrength:90});
    if (type === 'blur') Object.assign(c,{fxCount:3,fxSpacing:60,fxAlpha:60});
    if (type === 'echo') Object.assign(c,{fxCount:3,fxSpacing:120,fxAlpha:55});
    if (type === 'light') Object.assign(c,{fxColor:'#ff8146',fxStrength:75});
    if (type === 'shock') Object.assign(c,{fxColor:'#59baff',fxStrength:85,fxY:67});
  }
  function framing(c,p,fit){
    if(fit && fit!=='auto')return fit;
    // Remove only automatic framing when switching away from Photo Story.
    const original=c.reelSource&&c.reelSource.fit===c.fit?c.reelSource.originalFit:c.fit;
    return p.id==='photo'?'soft':original||'cover';
  }
  function timing(p,i,last,image,opts) {
    const finale=p.id==='finale' && last;
    const speed=image?1:finale ? .5 : p.speeds[i%p.speeds.length];
    const beat=+opts.bpm>0?60/clamp(+opts.bpm,40,200):0;
    const target=beat?beat*clamp(+opts.beats||4,1,16):finale?5.5:p.times?.[i%p.times.length]??p.seconds;
    return {speed,beat,target};
  }
  function gridLength(duration,elapsed,beat,phase=0){
    // Use absolute times to regain the beat after a short shot.
    if(!beat)return duration;
    const origin=phase%beat;
    const boundary=origin+Math.floor((elapsed+duration-origin)/beat+1e-7)*beat;
    return boundary-elapsed>=Math.min(.25,beat*.75)?Math.min(duration,boundary-elapsed):duration;
  }
  function impactTime(duration,elapsed,beat,phase,manual){
    const limit=Math.max(0,duration-.08);
    if(Number.isFinite(manual))return clamp(manual,0,limit);
    const t=Math.max(0,Math.min(duration*.58,duration-.42));
    if(!beat)return t;
    const nearest=phase+Math.round((elapsed+t-phase)/beat)*beat-elapsed;
    return nearest>=0&&nearest<=limit?nearest:0;
  }
  function styleShot(c,p,i,count,opts,elapsed){
    const style=visual(p),image=c.kind==='image',src=sourceBounds(c);
    const {speed,beat,target}=timing(p,i,i===count-1,image,opts);
    const available=(src.end-src.start)/speed;
    const duration=opts.keep?available:gridLength(Math.min(target,image?30:available),elapsed,beat,+opts.phase||0);
    const room=image?0:Math.max(0,src.end-src.start-duration*speed);
    const start=src.start+room*clamp(opts.positions?.[i]??0,0,1);
    const end=Math.min(image?30:src.end,start+duration*speed);
    const fit=framing(c,p,opts.fit), originalFit=framing(c,{});
    const n=segment(c,start,end,speed);
    // Slip changes the picture, not the chosen song in-point.
    if(c.song)n.songAge=c.songAge||0;
    Object.assign(n,fxDefaults,{
      reelSource:{start:src.start,end:src.end,in:start,out:end,fit,originalFit},
      fit,look:p.look,contrast:p.contrast??100,saturation:p.saturation??100,
      brightness:p.brightness??100,sepia:p.sepia??0,vignette:p.vignette??0,
      motion:opts.motion===false?'none':p.motion==='drift'&&i%2?'driftOut':p.motion||'none',
      transition:i?opts.transition??style.transition:'none',
      clipFadeIn:i?0:Math.min(p.fade||0,duration*.3),
      clipFadeOut:i===count-1?Math.min(p.fade||0,duration*.3):0
    });
    if(c.autoTitle&&c.overlay===c.autoTitle){
      Object.assign(n,{overlay:'',textFrom:0,textTo:0,textAnim:'none',titleAge:0});
    }
    n.autoTitle='';
    const title=(opts.title??p.title??'').trim();
    if(!i&&title&&(!n.overlay||opts.replaceTitle)){
      Object.assign(n,{overlay:title,autoTitle:title,textFrom:0,textTo:Math.min(1.8,duration),
        textSize:8,textColor:'#ffffff',textPos:'bottom',titleAge:0,
        textStyle:['mono','slow','solar','sunset','photo','training','finale','night'].includes(p.id)?'clean':'street',
        textAnim:style.animation});
    }
    let type=style.cycle?.[i%style.cycle.length]||p.fx||'none';
    if(p.id==='rush'&&i===count-1&&i>0)type='shake';
    if(image&&temporal.has(type))type=p.id==='rush'?'zoomfx':'none';
    if(opts.skipFX?.[i])type='none';
    if(type!=='none'){
      setFX(n,type);
      if(type==='rgb')n.fxTo=Math.min(.28,duration);
      if(impactTypes.has(type)){
        const mark=opts.impacts?.[i];
        n.fxFrom=impactTime(duration,elapsed,opts.keep?0:beat,+opts.phase||0,mark?.time);
        n.fxX=clamp(mark?.x??n.fxX,0,100);n.fxY=clamp(mark?.y??n.fxY,0,100);
      }
      if(type==='light')n.fxFrom=Math.max(0,(duration-1.1)*.5);
      if(temporal.has(type)&&type!=='neon'){
        // Keep enough history for short clips; never sample negative times.
        n.fxSpacing=Math.min(n.fxSpacing,Math.max(60,Math.floor(duration*1000/(n.fxCount+1))));
      }
    }
    return n;
  }
  // Draft clips share immutable media and URLs. Only 'apply' replaces the timeline.
  function plan(items,p,opts={}){
    if(requiresVideo(p)&&!items.some(c=>c.kind==='video'))throw Error('Táto šablóna potrebuje aspoň jedno video.');
    let elapsed=0;
    return items.map((c,i)=>{
      const n=styleShot(c,p,i,items.length,opts,elapsed);
      elapsed+=length(n);
      return n;
    });
  }
  // A single uninterrupted take can fill up to four slots. Never repeat frames
  // or create a sub-frame tail. Keep the two clocks (source and output) apart.
  function montage(items,p,opts={}){
    const c=items[0];
    if(!p.split||items.length!==1||c.kind!=='video'||opts.keep||opts.split===false)return plan(items,p,opts);
    const src=sourceBounds(c),cuts=[];
    let cursor=src.start,elapsed=0;
    for(let i=0;i<4;i++){
      const {speed,beat,target}=timing(p,i,false,false,opts);
      const duration=gridLength(Math.min(target,(src.end-cursor)/speed),elapsed,beat,+opts.phase||0);
      if(duration<Math.min(.45,target*.65)-1e-6)break;
      const end=Math.min(src.end,cursor+duration*speed);
      cuts.push({start:cursor,end,elapsed});
      cursor=end;elapsed+=duration;
      if(src.end-cursor<.1)break;
    }
    if(cuts.length<2)return plan(items,p,opts);
    const offset=Math.max(0,src.end-cursor)*clamp(opts.positions?.[0]??0,0,1);
    return cuts.map(({start,end,elapsed},i)=>{
      const part=segment(c,start+offset,end+offset,c.speed);
      part.fit=framing(c,{});
      if(c.song)part.songAge=(c.songAge||0)+elapsed;
      const n=styleShot(part,p,i,cuts.length,{...opts,keep:true},elapsed);
      if(n.song)n.songAge=part.songAge;
      if(p.id==='drop'&&impactTypes.has(n.fxType)){
        n.fxFrom=impactTime(length(n),elapsed,+opts.bpm>0?60/clamp(+opts.bpm,40,200):0,+opts.phase||0,opts.impacts?.[i]?.time);
      }
      return n;
    });
  }
  // Keep the source order and all shots. On a beat grid reduce the number
  // of beats first, then fit a shorter last interval if necessary.
  function limitedMontage(items,p,opts,limit){
    let out=montage(items,p,opts);
    if(!limit||opts.keep)return out;
    const total=list=>list.reduce((sum,c)=>sum+length(c),0);
    const step=opts.bpm?60/opts.bpm:0;
    if(total(out)<=limit+1e-6)return out;
    const cap=Math.max(1/30,limit/out.length);
    const beats=step?Math.floor(cap/step):0;
    if(beats>0){
      const onGrid=montage(items,p,{...opts,beats});
      if(total(onGrid)<=limit+1e-6)return onGrid;
    }
    const ratio=limit/total(out);
    return out.map((c,i)=>{
      const d=Math.max(1/30,length(c)*ratio);
      const n=segment(c,c.start,Math.min(c.end,c.start+d*c.speed));
      if(impactTypes.has(c.fxType)){
        const mark=opts.impacts?.[i];
        Object.assign(n,{fxType:c.fxType,fxStrength:c.fxStrength,fxColor:c.fxColor,
          fxX:c.fxX,fxY:c.fxY,fxFrom:impactTime(length(n),0,0,0,mark?.time)});
      }
      n.clipFadeOut=Math.min(c.clipFadeOut,d*.3);
      if(c.reelSource)n.reelSource={...c.reelSource,out:n.end};
      return n;
    });
  }
  // Music assigned to one source should continue across its internal edits.
  // Compute joins on the current timeline so a reorder or new song breaks them.
  function linkSongs(slots){
    for(let i=1;i<slots.length;i++){
      const left=slots[i-1],right=slots[i],a=left.c,b=right.c;
      if(!a.song||a.noSong||b.noSong||b.songAt||a.song.file!==b.song?.file||
        (a.songOffset||0)!==(b.songOffset||0)||(a.songLevel??70)!==(b.songLevel??70))continue;
      if(Math.abs((a.songAge||0)+left.end-left.start-(a.songAt||0)-(b.songAge||0))<1e-5){
        left.songContinues=true;right.songContinued=true;
      }
    }
    return slots;
  }
  // Local motion estimate on consecutive low-resolution luma samples. A global
  // exposure change or cut is poor evidence of a trick; prefer a sustained peak.
  function findMotion(samples){
    const scores=[];
    for(let i=1;i<samples.length;i++){
      const a=samples[i-1].pixels,b=samples[i].pixels;
      let avg=0,energy=0,active=0;
      for(let j=0;j<a.length;j++)avg+=b[j]-a[j];
      avg/=a.length;
      for(let j=0;j<a.length;j++){
        const d=Math.abs(b[j]-a[j]-avg);
        if(d>16)active++;
        energy+=clamp(d-10,0,70);
      }
      scores.push((energy/a.length)*Math.max(.05,1-active/a.length));
    }
    let best=.8,at=null;
    for(let i=1;i<scores.length;i++){
      const strength=Math.min(scores[i-1],scores[i])+.18*Math.max(scores[i-1],scores[i]);
      if(strength>best){best=strength;at=samples[i].time}
    }
    return at;
  }
  // Estimate tempo and phase from rising energy. Analyze at most 32 s of the
  // selected audio on-device. Return no guess on silence or unsteady input.
  function detectBeat(buffer,start=0,end=buffer.duration){
    const sr=buffer.sampleRate, hop=Math.round(sr/200), rate=sr/hop;
    const first=Math.max(0,Math.floor(sr*start)),limit=Math.min(buffer.length,sr*end,first+sr*32);
    if(limit-first<sr*3)return null;
    const signal=buffer.getChannelData(0),onsets=[];
    let low=0,avg=0;
    for(let i=first;i+hop<=limit;i+=hop){
      let energy=0;
      for(let j=i;j<i+hop;j++){
        const x=signal[j];low+=(x-low)*Math.min(1,950/sr);
        energy+=low*low+.2*x*x;
      }
      const rms=Math.sqrt(energy/hop);
      onsets.push(Math.max(0,rms-avg));
      avg+=.24*(rms-avg);
    }
    const peak=Math.max(...onsets);
    if(peak<.0002)return null;
    const attacks=onsets.map(x=>Math.max(0,Math.sqrt(x/peak)-.14));
    const power=attacks.reduce((acc,v)=>acc+v*v,0);
    if(power<1)return null;
    const scores=new Map();
    function score(period){
      const lag=Math.round(period);
      if(!scores.has(lag)){
        let dot=0;
        for(let i=lag;i<attacks.length;i++)dot+=attacks[i]*attacks[i-lag];
        scores.set(lag,dot/power);
      }
      return scores.get(lag);
    }
    let bpm=0,best=0;
    for(let candidate=65;candidate<=185;candidate+=.25){
      const lag=rate*60/candidate;
      const correlation=score(lag)+.6*score(lag*2)+.36*score(lag*3)+.2*score(lag*4);
      const weighted=correlation*(1-.09*Math.abs(Math.log2(candidate/115)));
      if(weighted>best){best=weighted;bpm=candidate}
    }
    if(best<.4)return null;
    bpm=Math.round(bpm);
    const period=rate*60/bpm;
    let phase=0,max=-1,mean=0;
    for(let offset=0;offset<period;offset++){
      let total=0;
      for(let i=offset;i<attacks.length;i+=period)total+=attacks[Math.round(i)]||0;
      mean+=total/period;
      if(total>max){phase=offset;max=total}
    }
    if(max<mean*1.45)return null;
    return {bpm,phase:phase/rate};
  }
  root.FlowReels = Object.freeze({detectBeat,length,segment,parts,sourceBounds,plan,fxDefaults,fxEnd,setFX,
    transitions,animations,impulses,temporal,visual,featured,presets,requiresVideo,impactTypes,montage,framing,findMotion,linkSongs,limitedMontage});
})(globalThis);
