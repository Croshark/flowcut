/* FLOWCUT PRO 2.0 core: timeline, pose heuristics and export comparison.
   Original implementation; no third-party source copied. */
(function(root){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=(v,f=0)=>Number.isFinite(Number(v))?Number(v):f;
function timeline(clips){
 let cursor=0;
 return clips.map((c,index)=>{
  const speed=finite(c.speed,1),start=finite(c.start),end=finite(c.end),duration=speed>0?Math.max(0,(end-start)/speed):0;
  const from=cursor;cursor+=duration;
  function range(a,b){const x=clamp(finite(a),0,duration),y=clamp(finite(b)||duration,0,duration);return y>x?{start:from+x,end:from+y}:null}
  return {id:c.id,index,start:from,end:cursor,duration,text:c.overlay?range(c.textFrom,c.textTo):null,fx:c.fxType&&c.fxType!=='none'?range(c.fxFrom,c.fxTo):null};
 });
}
function poseScore(points,aspect=1){
 if(!points||points.length<33)return null;
 const good=i=>points[i]&&Number.isFinite(points[i].x)&&Number.isFinite(points[i].y)&&(points[i].visibility??1)>=.55&&(points[i].presence??1)>=.5;
 if(![11,12,23,24].every(good))return null;
 const avg=(a,b)=>({x:(points[a].x+points[b].x)*aspect/2,y:(points[a].y+points[b].y)/2});
 const sh=avg(11,12),hip=avg(23,24),dx=sh.x-hip.x,dy=sh.y-hip.y,len=Math.hypot(dx,dy);
 if(len<.025)return null;
 const inverted=dy/len,feet=[27,28].filter(good),feetAbove=feet.length?Math.max(...feet.map(i=>(hip.y-points[i].y)/len)):0;
 return {inverted,feetAbove,score:clamp(Math.max(0,inverted)*.8+clamp(feetAbove,0,1)*.2,0,1)};
}
function suggestTrick(samples,duration,step=.125){
 const hits=samples.filter(s=>s.pose&&s.pose.inverted>.28&&s.pose.score>.32);
 if(hits.length<2)return null;
 const groups=[];for(const hit of hits){const g=groups[groups.length-1];if(g&&hit.t-g[g.length-1].t<=step*2.6)g.push(hit);else groups.push([hit])}
 const best=groups.filter(g=>g.length>=2).sort((a,b)=>b.reduce((n,x)=>n+x.pose.score,0)-a.reduce((n,x)=>n+x.pose.score,0))[0];
 if(!best)return null;
 const peak=best.reduce((a,b)=>b.pose.score>a.pose.score?b:a);
 const from=Math.max(0,best[0].t-.25),to=Math.min(duration,best[best.length-1].t+.25);
 return {from,to,peak:peak.t,hits:best.length};
}
function sourceWarning(width,height,fps,outWidth,outHeight,outFps){
 const messages=[];
 if(width>0&&height>0&&(outWidth>width*1.05||outHeight>height*1.05))messages.push('Výstup môže zväčšovať zdrojový obraz. Vyššie rozlíšenie samo neobnoví detaily.');
 if(fps>0&&outFps>fps*1.08)messages.push('Vyššie FPS bez interpolácie nevytvoria nové fázy pohybu.');
 return messages;
}
root.FlowcutCore=Object.freeze({timeline,poseScore,suggestTrick,sourceWarning});
})(globalThis);
