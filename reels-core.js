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
  const transitions = { none: 'Ostrý strih', whip: 'Švih', push: 'Nárazový zoom', burn: 'Filmový presvit', dip: 'Cez čiernu' };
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
  const featured = [
    {id:'drop',name:'Beat Drop',tag:'BEAT / 120 BPM',desc:'Zoom, RGB a otras v rytme',look:'street',speeds:[1,1.5,1,.5],seconds:2,title:'ON THE BEAT',beats:4,bpm:120,contrast:105},
    {id:'solar',name:'Afterglow',tag:'FILM / 0,75×',desc:'Teplý presvit a plynulý pohyb',look:'warm',speeds:[.75,1],seconds:3.5,title:'AFTERGLOW',motion:'in',fade:.22,vignette:20},
    {id:'rush',name:'Parkour Rush',tag:'TRICKS / 1×–2×',desc:'Švih, stopa pohybu a dopad',look:'street',speeds:[1,2,.75,1.5],seconds:1.75,title:'FULL SEND',saturation:110}
  ];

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
    if(c.song)n.songAge=(c.songAge||0)+shift;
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
    let elapsed=0;
    return rates.map((rate,i) => {
      const n = segment(c, points[i], points[i+1], rate);
      if(c.song)n.songAge=(c.songAge||0)+elapsed;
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
  // Draft clips share immutable media and URLs. Only 'apply' replaces the timeline.
  function plan(items, p, opts = {}) {
    const style = visual(p);
    const beat = opts.bpm ? 60/clamp(+opts.bpm,40,200) : 0;
    const target = beat ? beat*clamp(+opts.beats || 4,1,16) : p.seconds;
    const useVideo = items.some(c => c.kind === 'video');
    if (!useVideo && temporal.has(p.fx)) throw Error('Táto šablóna potrebuje aspoň jedno video.');
    let elapsed = 0;
    return items.map((c,i) => {
      const image = c.kind === 'image', src = sourceBounds(c);
      const speed = image ? 1 : p.speeds[i % p.speeds.length];
      const available = (src.end-src.start)/speed;
      let duration = opts.keep ? available : Math.min(target, image ? 30 : available);
      if (beat && !opts.keep) {
        // Find an absolute grid line. After a short source, the next shot
        // recovers the grid without looping, stretching or discarding media.
        const phase = (+opts.phase || 0) % beat;
        const endBeat = phase + Math.floor((elapsed+duration-phase)/beat + 1e-7)*beat;
        if (endBeat-elapsed >= Math.min(.25,beat*.75)) duration = endBeat-elapsed;
      }
      const room = image ? 0 : Math.max(0,src.end-src.start-duration*speed);
      const start = src.start + room*clamp(opts.positions?.[i] ?? 0,0,1);
      const end = Math.min(image ? 30 : src.end, start+duration*speed);
      const n = segment(c, start, end, speed);
      Object.assign(n, fxDefaults, {
        reelSource:{start:src.start,end:src.end,in:start,out:end},
        look:p.look, contrast:p.contrast??100, saturation:p.saturation??100,
        brightness:p.brightness??100, sepia:p.sepia??0, vignette:p.vignette??0,
        motion:p.motion === 'in' && i%2 ? 'out' : p.motion || 'none',
        transition:i ? opts.transition ?? style.transition : 'none',
        clipFadeIn:i ? 0 : Math.min(p.fade || 0,duration*.3),
        clipFadeOut:i===items.length-1 ? Math.min(p.fade || 0,duration*.3) : 0
      });
      if (c.autoTitle && c.overlay === c.autoTitle) {
        Object.assign(n,{overlay:'',textFrom:0,textTo:0,textAnim:'none',titleAge:0});
      }
      n.autoTitle = '';
      const title = (opts.title ?? p.title ?? '').trim();
      if (!i && title && (!n.overlay || opts.replaceTitle)) {
        Object.assign(n,{overlay:title,autoTitle:title,textFrom:0,textTo:Math.min(1.8,duration),
          textSize:8,textColor:'#ffffff',textPos:'bottom',titleAge:0,
          textStyle:['mono','slow','solar','sunset','photo'].includes(p.id)?'clean':'street',
          textAnim:style.animation});
      }
      let type = style.cycle?.[i % style.cycle.length] || p.fx || 'none';
      if (image && temporal.has(type)) type = p.id === 'rush' ? 'zoomfx' : 'none';
      if (type !== 'none') {
        setFX(n,type);
        if (type === 'rgb') n.fxTo = Math.min(.28, duration);
        if (type === 'shock' || type === 'shake') n.fxFrom = Math.max(0,Math.min(duration*.58,duration-.42));
        if (type === 'light') n.fxFrom = Math.max(0,(duration-1.1)*.5);
      }
      elapsed += length(n);
      return n;
    });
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
    transitions,animations,impulses,temporal,visual,featured});
})(globalThis);
