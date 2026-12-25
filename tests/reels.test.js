const test = require('node:test');
const assert = require('node:assert/strict');
require('../reels-core.js');
const R = globalThis.FlowReels;
const clip = {kind:'video', start:2, end:10, speed:1, panX:15, clipVolume:35, ...R.fxDefaults};
const clean = {id:'clean',look:'none',speeds:[1],seconds:4,title:''};
const [drop,solar,rush] = R.featured;

test('draft does not mutate sources or compound trims on template change',()=>{
  const source = Object.freeze({...clip});
  const [cut]=R.plan([source],drop,{positions:[.5]});
  assert.deepEqual([cut.start,cut.end,cut.fxType],[5,7,'zoomfx']);
  const [fresh]=R.plan([cut],clean);
  assert.deepEqual([fresh.start,fresh.end,fresh.fxType,fresh.overlay],[2,6,'none','']);
  assert.deepEqual([fresh.panX,fresh.clipVolume],[15,35]);
  assert.equal(source.reelSource,undefined);
});

test('manual cut establishes new bounds, user title survives',()=>{
  const [first]=R.plan([{...clip,overlay:'Môj názov',textFrom:.4,textTo:1.9}],drop);
  const manual=R.segment(first,2.2,3.8);
  const [next]=R.plan([manual],clean);
  assert.deepEqual([next.start,next.end,next.overlay],[2.2,3.8,'Môj názov']);
  assert.ok(Math.abs(next.textFrom-.2)<1e-6);
});

test('multiple shots honor the beat and transition settings',()=>{
  const result=R.plan(Array(4).fill(clip),drop,{bpm:120,beats:2,transition:'burn'});
  assert.deepEqual(result.map(R.length),[1,1,1,1]);
  assert.deepEqual(result.map(c=>c.transition),['none','burn','burn','burn']);
  assert.deepEqual(result.map(c=>c.fxType),['zoomfx','rgb','shake','shock']);
});

test('short shot is kept and next cut realigns to the grid',()=>{
  const result=R.plan([{...clip,end:2.2},clip],drop,{bpm:120,beats:4,phase:.1});
  assert.equal(result[0].end,2.2);
  assert.ok(Math.abs(result.reduce((sum,c)=>sum+R.length(c),0)-2.1)<1e-6);
});

test('image timing and unsupported temporal effects',()=>{
  const image={...clip,kind:'image',start:0,end:3};
  assert.throws(()=>R.plan([image],{...clean,fx:'ghost'}),/video/);
  const items=R.plan([image,clip],rush);
  assert.equal(items[0].speed,1);
  assert.equal(items[0].fxType,'zoomfx');
  assert.equal(R.plan([image],solar,{keep:true})[0].end,3);
});

test('split keeps a single impact and does not create internal fades',()=>{
  const c={...clip,fxType:'shock',fxFrom:1,transition:'push',clipFadeIn:.2,clipFadeOut:.4};
  const [left,right]=R.parts(c,[2,3.5,10],[1,1]);
  assert.equal(left.clipFadeOut,0);
  assert.equal(right.clipFadeIn,0);
  assert.equal(right.transition,'none');
  assert.equal(right.fxAge,.5);
  assert.ok(Math.abs(R.fxEnd(right)-.3)<1e-6);
  assert.equal(R.segment(c,4,10).fxType,'none');
});

test('speed ramp does not retrigger expired impulses on later shots',()=>{
  const c={...clip,start:0,end:5,fxType:'shock',fxFrom:2.53};
  const items=R.parts(c,[0,1,2,3,4,5],[1,.75,.5,1.25,2]);
  assert.equal(items.filter(x=>x.fxType==='shock').length,1);
  assert.ok(Math.abs(items[2].fxFrom-1.06)<1e-6);
});

test('trim and speed change retime title and effect in output seconds',()=>{
  const c={...clip,overlay:'Jump',textFrom:2,textTo:4,fxType:'echo',fxFrom:3,fxTo:6};
  const next=R.segment(c,3,10,2);
  assert.deepEqual([next.textFrom,next.textTo,next.fxFrom,next.fxTo],[.5,1.5,1,2.5]);
});

test('onset estimate recovers known pulse rates and phase',()=>{
  const rate=48000,seconds=12;
  for(const bpm of [75,100,120,128,165]){
    const data=new Float32Array(seconds*rate);
    for(let i=0;i<data.length;i++){
      const t=(i/rate-.12)%(60/bpm);
      if(t>=0&&t<.08)data[i]=Math.sin(t*440)*Math.exp(-t*45);
    }
    const result=R.detectBeat({sampleRate:rate,length:data.length,duration:seconds,getChannelData:()=>data});
    assert.equal(result.bpm,bpm);
    assert.ok(Math.abs(result.phase-.12)<.02);
  }
});

test('silence and very short selections do not invent tempo',()=>{
  const data=new Float32Array(48000*4);
  const audio={sampleRate:48000,length:data.length,duration:4,getChannelData:()=>data};
  assert.equal(R.detectBeat(audio),null);
  assert.equal(R.detectBeat(audio,2,3),null);
});

test('split keeps the clip song and follows elapsed playback time across speed changes',()=>{
  const song={file:{name:'example.mp3'}};
  const source=Object.freeze({...clip,song,songLevel:0,songOffset:3,songAge:1});
  const parts=R.parts(source,[2,4,8,10],[2,1,.5]);
  assert.deepEqual(parts.map(c=>c.songAge),[1,2,6]);
  for(const c of parts){
    assert.equal(c.song,song);
    assert.equal(c.songLevel,0);
    assert.equal(c.songOffset,3);
  }
  assert.equal(R.segment(source,5,8).songAge,4);
});

const preset=id=>R.presets.find(p=>p.id===id);
const long=Object.freeze({...clip,fit:'cover',start:.625,end:13.125,duration:20,overlay:''});
const still=Object.freeze({...clip,kind:'image',fit:'cover',start:0,end:3,duration:3});
const closeTo=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);

test('all twenty templates support bounded cuts on mixed, short and long sources',()=>{
  assert.equal(new Set(R.presets.map(p=>p.id)).size,20);
  const short=Object.freeze({...long,end:.8125});
  for(const p of R.presets){
    for(const input of [[long],[short],[long,short,still,long],[still,long]]){
      for(const opts of [{},{keep:true},{bpm:115,phase:.213,beats:2,positions:[.9,.4,.6,.4]}]){
        const out=R.montage(input,p,opts);
        if(opts.keep||input.length>1)assert.equal(out.length,input.length);
        for(const [i,c] of out.entries()){
          const src=input.length>1?input[i]:input[0];
          assert.ok(c.start>=src.start-1e-7);
          assert.ok(c.end<=(src.kind==='image'?30:src.end)+1e-7);
          assert.ok(Number.isFinite(R.length(c))&&R.length(c)>0);
          assert.ok(c.fxFrom>=0&&c.fxFrom<R.length(c));
          assert.ok(R.fxEnd(c)<=R.length(c));
          assert.ok(c.transition in R.transitions);
          assert.equal(c.clipVolume,35);
          if(c.kind==='image'){
            assert.equal(c.speed,1);
            assert.equal(R.temporal.has(c.fxType),false);
          }
          if(opts.keep){closeTo(c.start,src.start);closeTo(c.end,src.end)}
        }
        assert.equal(out[0].transition,'none');
      }
    }
    if(R.requiresVideo(p))assert.throws(()=>R.montage([still],p),/video/);
    else assert.equal(R.montage([still],p)[0].speed,1);
  }
});

test('one continuous take uses all four Beat Drop slots and the song clock stays continuous',()=>{
  const song={file:{}};
  const item={...long,song,songAge:3,songOffset:4,songLevel:19};
  const shots=R.montage([item],drop,{positions:[.75],bpm:120,beats:2});
  assert.deepEqual(shots.map(n=>n.fxType),['zoomfx','rgb','shake','shock']);
  assert.deepEqual(shots.map(n=>n.songAge),[3,4,5,6]);
  assert.ok(shots.every(c=>c.song===song&&c.songLevel===19&&c.songOffset===4));
  for(let i=1;i<shots.length;i++)closeTo(shots[i-1].end,shots[i].start);
  assert.ok(shots[0].start>item.start);
  const slots=R.linkSongs(shots.map((c,i)=>({c,start:i,end:i+1})));
  assert.deepEqual(slots.map(s=>!!s.songContinued),[false,true,true,true]);
  assert.deepEqual(slots.map(s=>!!s.songContinues),[true,true,true,false]);
  assert.equal(R.montage([item],drop,{split:false}).length,1);
  assert.equal(R.montage([item],drop,{keep:true})[0].end,item.end);
  assert.equal(R.montage([item],drop,{split:false,positions:[1]})[0].songAge,3);
  assert.equal(R.montage([item],drop,{split:false,positions:[1]})[0].songLevel,19);
});

test('actions align to beat phase, marked impact overrides timing and placement',()=>{
  const shots=R.montage(Array(4).fill(long),drop,{bpm:120,beats:4,phase:.2});
  let at=0;
  for(const c of shots){
    if(R.impactTypes.has(c.fxType))closeTo((at+c.fxFrom-.2)/.5,Math.round((at+c.fxFrom-.2)/.5));
    at+=R.length(c);
  }
  const [hit]=R.plan([long],preset('impactwave'),{impacts:[{time:1.75,x:32,y:84}]});
  assert.deepEqual([hit.fxFrom,hit.fxX,hit.fxY],[1.75,32,84]);
  const [late]=R.plan([long],preset('impactwave'),{impacts:[{time:50,x:-5,y:112}]});
  assert.deepEqual([late.fxX,late.fxY],[0,100]);assert.ok(late.fxFrom<R.length(late));
});

test('slow motion, night, finale and photo story match their style promises',()=>{
  const trio=[long,long,long];
  assert.deepEqual(R.plan(trio,preset('slow')).map(c=>c.speed),[.5,.5,.5]);
  assert.equal(R.plan(trio,preset('night'))[0].look,'night');
  const end=R.plan(trio,preset('finale'));
  assert.ok(R.length(end.at(-1))>R.length(end[0]));
  assert.equal(end.at(-1).speed,.5);
  assert.ok(end.at(-1).clipFadeOut>0);
  const [story]=R.plan([still],preset('photo'),{motion:false});
  assert.equal(story.fit,'soft');assert.equal(story.motion,'none');
  const [plain]=R.plan([story],preset('clean'));
  assert.deepEqual([plain.fit,plain.look,plain.fxType,plain.overlay],['cover','none','none','']);
  const mixed=R.plan([long,still,long],preset('saltoghost'),{skipFX:[true]});
  assert.deepEqual(mixed.map(x=>x.fxType),['none','none','ghost']);
});

test('motion estimate ignores flat exposures and locates moving detail',()=>{
  const frames=[0,5,0,20,25].map((n,time)=>({time,pixels:[n,n,n,n,n,n]}));
  assert.equal(R.findMotion(frames),null);
  frames[2].pixels=[0,220,220,0,0,0];
  assert.equal(R.findMotion(frames),2);
});

test('Auto Reel limits long timelines without looping short footage or dropping clip music',()=>{
  const items=Array.from({length:42},(_,i)=>({...long,song:{file:{}},songLevel:i}));
  for(const max of [15,30,45,60]){
    for(const bpm of [0,80,127]){
      const out=R.limitedMontage(items,drop,{bpm,beats:4},max);
      assert.equal(out.length,items.length);
      assert.ok(out.reduce((t,c)=>t+R.length(c),0)<=max+1e-6);
      out.forEach((c,i)=>{
        assert.equal(c.song,items[i].song);
        assert.equal(c.songLevel,i);
        assert.ok(c.fxFrom<R.length(c));
      });
    }
  }
  const short={...long,end:long.start+.3};
  closeTo(R.length(R.limitedMontage([short],drop,{},15)[0]),.3);
});
