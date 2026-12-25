const test=require('node:test');
const assert=require('node:assert/strict');
require('../reels-core.js');
require('../cut-timing.js');

const C=globalThis.FlowCuts,R=globalThis.FlowReels;
const source=Object.freeze({
  id:'source',file:{},kind:'video',start:0,end:4,speed:1,transition:'none',
  motion:'in',clipFadeIn:.2,clipFadeOut:.4,zoom:100,clipVolume:75,
  ...R.fxDefaults,fxType:'echo',fxFrom:.05,fxTo:3.2,
  overlay:'Parkour',textFrom:.12,textTo:2,autoTitle:'Parkour',textAnim:'slide'
});
const level=c=>c.clipVolume;
const split=()=>R.parts(source,[0,.44,1.63,4],[1,1,1]);
test('a plain split recovers one visual clock and one source audio interval',()=>{
  const parts=split().map(Object.freeze), map=[];
  const views=C.pictures(parts,map);
  assert.deepEqual(map,[0,0,0]);
  assert.equal(views.length,1);
  for(const key of ['start','end','motion','clipFadeIn','clipFadeOut','fxFrom','fxTo','textFrom','textTo','autoTitle'])
    assert.equal(views[0][key],source[key],key);
  assert.equal(C.sources(C.timeline(parts,30),level).length,1);
  assert.equal(parts[0].end,.44);
});
test('user effects, transitions and per-clip volume remain independent',()=>{
  for(const patch of [{zoom:101},{transition:'dip'},{file:{}},{clipFadeIn:.2},{motion:'out'},{fxAlpha:10}]){
    const parts=split();Object.assign(parts[1],patch);
    assert.ok(C.pictures(parts).length>1);
  }
  const clips=split();
  clips[1].clipVolume=0;
  assert.equal(C.pictures(clips).length,1);
  assert.deepEqual(C.sources(C.timeline(clips,60),level).map(p=>p.volume),[75,0,75]);
});
test('a removed range skips source frames and carries the camera across the seam',()=>{
  const a={...source,end:1,clipFadeOut:0},b={...source,start:3,clipFadeIn:0};
  const views=C.pictures([a,b]);
  assert.equal(views.length,2);
  assert.deepEqual(views.map(c=>[c.cameraOffset,c.cameraDuration]),[[0,2],[1,2]]);
  for(const fps of [30,60]){
    const slots=C.timeline(views,fps);
    const frames=slots.flatMap(p=>Array.from({length:p.last-p.first},(_,k)=>
      Math.floor(C.sampleTime(p.c,(p.first+k)/fps-p.start)*fps)));
    assert.deepEqual(frames,Array.from({length:fps*2},(_,i)=>i<fps?i:i+2*fps));
  }
});
test('fractional edit points stay on the same global frame grid',()=>{
  const points=[0,.137,.677,.99,1.1,2.127,3.8,4];
  for(const fps of [30,60]){
    const plan=C.timeline(R.parts(source,points,points.slice(1).map(()=>1)),fps);
    let next=0;
    for(const slot of plan){
      assert.equal(slot.first,next);
      for(let k=slot.first;k<slot.last;k++){
        const at=C.sampleTime(slot.c,k/fps-slot.start);
        assert.equal(Math.floor(at*fps),k);
        assert.ok(at<slot.c.end);
        next++;
      }
    }
    assert.equal(next,fps*4);
  }
});
test('backing track plays once across edits, explicit overrides stay separate',()=>{
  const song={file:{}};
  const parts=R.parts({...source,song,songAge:1},[0,1.27,2,4],[1,1,1]);
  const combined=C.songs(C.timeline(parts,30));
  assert.equal(combined.length,1);
  assert.equal(combined[0].length,4);
  assert.equal(combined[0].c.songAge,1);
  parts[1].noSong=true;
  assert.equal(C.songs(C.timeline(parts,30)).length,3);
  assert.equal(C.songs(C.timeline(split(),30)).length,1);
});
test('join matching preserves duration, respects 100 ms and ignores ties',()=>{
  for(const fps of [30,60]){
    const options=C.joinOptions(source,1,3,0,fps);
    assert.equal(options.length,fps/5+1);
    const samples=new Map();
    for(const p of options){
      assert.ok(Math.abs(p.left-1)<.1000001);
      assert.ok(Math.abs(p.right-p.left-2)<1e-7);
      for(const t of p.times)samples.set(t,[0,0]);
    }
    assert.equal(C.matchJoin(options,samples),null);
    const edge=options.find(p=>p.i===0);
    samples.set(edge.times[2],[255,255]);
    const match=C.matchJoin(options,samples);
    assert.ok(match&&match.i!==0);
  }
});
test('a ripple edit moves only the music linked to the removed footage',()=>{
  const song={file:{}};
  const parts=R.parts({...source,song},[0,2,3,4],[1,1,1]);
  const independent={...parts[1],song:{file:{}},songAge:3};
  const plan=C.timeline([...parts,independent],30);
  const tail=C.afterRemoval(plan,0,.625);
  assert.deepEqual(tail.map(c=>c.songAge),[1.375,2.375,3]);
  assert.deepEqual(parts.map(c=>c.songAge),[0,2,3]);
});
