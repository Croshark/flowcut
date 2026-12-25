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

/* Personal collections are encrypted at rest on Pages. The access code is
   supplied by the owner, never stored in the repository or a request URL. */
FlowcutPersonalMusic.unlockPair=async function(code){
 if(!/^[A-Za-z0-9_-]{22}$/.test(code))throw Error('Skontroluj kód kolekcie.');
 const raw=Uint8Array.from(atob(code.replace(/-/g,'+').replace(/_/g,'/')+'=='),c=>c.charCodeAt(0));
 const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
 const items=await Promise.all([0,1].map(async index=>{
  const hash=await crypto.subtle.digest('SHA-256',new Uint8Array([...raw,index]));
  const id=Array.from(new Uint8Array(hash,0,16),n=>n.toString(16).padStart(2,'0')).join('');
  const response=await fetch('./music/private/'+id+'.bin',{credentials:'omit'});
  if(!response.ok)throw Error('Skontroluj súkromný odkaz a pripojenie.');
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(bytes.length<32||bytes.length>FlowcutPersonalMusic.MAX+8192)throw Error('Neplatná veľkosť skladby.');
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),
    additionalData:new TextEncoder().encode('FLOWCUT-MUSIC-V1')},key,bytes.slice(12));
  const size=new DataView(plain).getUint32(0);
  if(size<2||size>4096||size+4>=plain.byteLength)throw Error('Neplatná kolekcia.');
  const meta=JSON.parse(new TextDecoder().decode(plain.slice(4,4+size)));
  if(meta.mime!=='audio/mpeg'||typeof meta.name!=='string')throw Error('Neplatná skladba.');
  return {meta,blob:new Blob([plain.slice(4+size)],{type:meta.mime})};
 }));
 const saved=[];
 for(const item of items)saved.push(await FlowcutPersonalMusic.save(item.blob,item.meta));
 return saved;
};
