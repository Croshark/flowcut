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
