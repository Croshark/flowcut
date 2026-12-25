/* Decrypt an owner-supplied music package only inside the browser. */
(function(){
'use strict';
const status=document.getElementById('status'),retry=document.getElementById('retry');
const token=new URLSearchParams(location.hash.slice(1));
const id=token.get('id')||'',key64=token.get('key')||'';
if(location.hash)history.replaceState(null,'',location.pathname);
let running=false;
function decodeKey(s){const b=atob(s.replace(/-/g,'+').replace(/_/g,'/')+'=');return Uint8Array.from(b,c=>c.charCodeAt(0))}
async function run(){
 if(running)return;running=true;retry.hidden=true;status.textContent='Načítavam tvoju skladbu…';
 try{
  if(!/^[a-f0-9]{32}$/.test(id)||! /^[A-Za-z0-9_-]{43}$/.test(key64))throw Error('Odkaz nie je úplný. Otvor celý súkromný odkaz z chatu.');
  const response=await fetch('./music/private/'+id+'.bin',{cache:'no-store',credentials:'omit'});
  if(!response.ok)throw Error('Súbor ešte nie je dostupný.');
  const encrypted=new Uint8Array(await response.arrayBuffer());if(encrypted.length<32||encrypted.length>FlowcutPersonalMusic.MAX+8192)throw Error('Neplatný veľkostný limit.');
  const key=await crypto.subtle.importKey('raw',decodeKey(key64),'AES-GCM',false,['decrypt']);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:encrypted.slice(0,12),additionalData:new TextEncoder().encode('FLOWCUT-MUSIC-V1')},key,encrypted.slice(12));
  if(plain.byteLength<5)throw Error('Neplatný súbor.');
  const length=new DataView(plain).getUint32(0);if(length<2||length>4096||length+4>=plain.byteLength)throw Error('Neplatný popis.');
  const meta=JSON.parse(new TextDecoder().decode(plain.slice(4,4+length)));if(meta.mime!=='audio/mpeg'||typeof meta.name!=='string')throw Error('Neplatný hudobný súbor.');
  const blob=new Blob([plain.slice(4+length)],{type:meta.mime});
  const item=await FlowcutPersonalMusic.save(blob,meta);
  status.textContent='Uložené ✓ '+item.title+' · '+item.artist+'. Nájdeš ju v Hudba → Moja knižnica.';
  if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
 }catch(e){status.textContent='Import sa nepodaril: '+(e.message||'Skús znova.');retry.hidden=!(id&&key64)}
 finally{running=false}
}
retry.onclick=run;run();
})();
