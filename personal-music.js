/* FLOWCUT — private device music library. No upload or account. */
(function(){
'use strict';
const DB='flowcut-personal-music',STORE='tracks',MAX=35*1024*1024;
function open(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE,{keyPath:'id'})};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Knižnica je otvorená v inej karte.'))})}
async function request(mode,fn){const db=await open();try{return await new Promise((resolve,reject)=>{let tx=db.transaction(STORE,mode),r=fn(tx.objectStore(STORE));tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error||r.error);tx.onabort=()=>reject(tx.error||Error('Ukladanie prerušené.'))})}finally{db.close()}}
async function save(file,meta={}){
 if(!(file instanceof Blob)||file.size<1||file.size>MAX)throw Error('Skladba musí mať najviac 35 MB.');
 const bytes=await file.arrayBuffer();const digest=await crypto.subtle.digest('SHA-256',bytes);
 const id=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
 const name=String(meta.name||file.name||'Moja skladba.mp3').slice(0,200);
 const title=String(meta.title||name.replace(/\.[^.]+$/,'')).slice(0,200);
 const artist=String(meta.artist||'Vlastný súbor').slice(0,120);
 const type=String(meta.mime||file.type||'audio/mpeg');
 const item={id,name,title,artist,type,duration:Number(meta.duration)||0,blob:new Blob([bytes],{type}),addedAt:Date.now()};
 await request('readwrite',s=>s.put(item));return item;
}
const list=async()=>{const records=await request('readonly',s=>s.getAll());return records.sort((a,b)=>b.addedAt-a.addedAt)};
const remove=id=>request('readwrite',s=>s.delete(id));
window.FlowcutPersonalMusic={save,list,remove,MAX};
})();
