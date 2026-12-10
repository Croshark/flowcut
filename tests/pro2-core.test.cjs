const assert=require('node:assert/strict');require('../pro2-core.js');const C=globalThis.FlowcutCore;
const track=C.timeline([{id:'a',start:1,end:3,speed:2,overlay:'A',textFrom:.2,textTo:.8,fxType:'ghost',fxFrom:.4,fxTo:0},{id:'b',start:0,end:2,speed:1}]);
assert.equal(track[0].duration,1);assert.equal(track[1].start,1);assert.equal(track[1].end,3);assert.deepEqual(track[0].text,{start:.2,end:.8});assert.deepEqual(track[0].fx,{start:.4,end:1});
assert.equal(C.timeline([{start:0,end:1,speed:1,fxType:'ghost',fxFrom:2,fxTo:3}])[0].fx,null);
const pose=(inv)=>{const a=Array.from({length:33},()=>({x:.5,y:.5,visibility:1}));for(const i of [11,12])a[i].y=inv?.65:.35;for(const i of [27,28])a[i].y=inv?.2:.8;return C.poseScore(a,1)};
assert.equal(C.poseScore([]),null);assert.equal(C.suggestTrick([{t:0,pose:pose(false)},{t:.125,pose:pose(false)}],3),null);
const r=C.suggestTrick([{t:0,pose:pose(false)},{t:1,pose:pose(true)},{t:1.125,pose:pose(true)},{t:2,pose:pose(false)}],3);assert.equal(r.from,.75);assert.equal(r.to,1.375);assert.equal(r.hits,2);
assert.equal(C.sourceWarning(512,910,30,1080,1920,60).length,2);assert.equal(C.sourceWarning(1080,1920,30,1080,1920,30).length,0);
console.log('FLOWCUT core tests passed');
