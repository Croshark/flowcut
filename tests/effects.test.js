const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const context=vm.createContext({
  document:{createElement:()=>({getContext:()=>({})})},
  needsPersonAI:c=>['neon','ghost'].includes(c.fxType),
  FlowReels:{fxEnd:c=>c.fxTo}
});
for(const name of ['reels-render','effect-preview']){
  vm.runInContext(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),context);
}
const render=vm.runInContext('ReelRender',context);
const fx=vm.runInContext('EffectPreview',context);
test('RGB split retains all original channel samples and clamps each row independently',()=>{
  for(const shift of [0,1,2,7,9]){
    const pixels=Uint8ClampedArray.from({length:8*7*4},(_,i)=>i);
    const copy=pixels.slice();
    render.shiftChannels(pixels,8,7,shift);
    for(let y=0;y<7;y++)for(let x=0;x<8;x++){
      const i=(y*8+x)*4;
      assert.deepEqual([...pixels.slice(i,i+4)],[
        copy[i-4*Math.min(shift,x)],copy[i+1],copy[i+2+4*Math.min(shift,7-x)],copy[i+3]
      ]);
    }
  }
});
test('effect preview advances on a 30 fps clock with exclusive endpoints',()=>{
  const p={c:{fxType:'rgb'},start:0};
  const frames=fx.schedule([p],.2,1.8,true);
  assert.equal(frames.size,48);
  assert.equal(frames.get(0).time,.2);
  assert.ok(frames.get(47).time<1.8);
  assert.equal(fx.schedule([p],.2,1.8,false),null);
});
test('AI ranges respect the starting cursor, adjacent cuts and memory cap',()=>{
  const views=[{c:{fxType:'neon',fxFrom:.5,fxTo:1},start:0},
    {c:{fxType:'ghost',fxFrom:0,fxTo:1.75},start:1}];
  const frames=fx.schedule(views,.8,2,false);
  assert.equal(frames.size,36);
  assert.equal(frames.get(5).view,views[0]);
  assert.equal(frames.get(6).view,views[1]);
  assert.equal(fx.schedule([{c:{fxType:'ghost',fxTo:6},start:0}],0,6,false),null);
});
