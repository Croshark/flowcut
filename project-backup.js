'use strict';

(()=>{
  const magic='FLOWCUT1', headerSize=12, manifestLimit=32*1024*1024;
  const dialog=document.createElement('dialog');
  dialog.className='cine-modal';
  dialog.innerHTML='<h2>Záloha projektov</h2><p role="status">Ulož zálohu do Súborov alebo obnov projekty zo zálohy.</p>'+
    '<label>Rozsah<select id="backupScope"><option value="">Všetky projekty</option></select></label>'+
    '<button class="primary" data-backup="create">Pripraviť zálohu</button>'+
    '<button data-backup="restore">Obnoviť projekty zo súboru</button>'+
    '<button data-backup="save" class="hidden">Uložiť ZIP do Súborov</button>'+
    '<a data-backup="download" class="hidden">Stiahnuť súbor .flowcut</a>'+
    '<div id="backupRestored"></div>'+
    '<button data-backup="close">Zavrieť</button><input type="file" hidden>';
  document.body.append(dialog);
  const control=name=>dialog.querySelector('[data-backup="'+name+'"]');
  const notice=dialog.querySelector('[role=status]'), input=dialog.querySelector('input');
  const scope=$('backupScope'),download=control('download');
  let backup,archive,url,working=false;
  async function show(){
    dialog.showModal();
    scope.replaceChildren(new Option('Všetky projekty',''));
    workingState(true);
    try{
      const {rows,limited}=await projectRows();
      for(const row of rows)scope.add(new Option((row.name||'Bez názvu')+(row.draft?' · koncept':''),projectKey(row)));
      notice.textContent=limited?'Uložené projekty sa nedajú načítať. Dostupná je záloha otvoreného projektu.':
        'Priprav zálohu projektov alebo otvor existujúcu zálohu.';
    }catch(error){notice.textContent=error.message}
    finally{workingState(false)}
  }
  const projectKey=p=>p.id?(p.draft?'draft:':'project:')+p.id:'legacy';
  async function projectRows(){
    const currentProject=clips.length?{...cineData(),selected:idx,cursor:scrubPosition,draft:true}:null;
    let rows,limited=false;
    try{rows=(await store('readonly',s=>s.getAll())).filter(p=>p?.clips?.length)}
    catch(error){
      if(!currentProject)throw error;
      limited=true;rows=[];
    }
    if(currentProject){
      const sameDraft=rows.findIndex(p=>p.draft&&p.id===currentProject.id);
      if(sameDraft>=0)rows[sameDraft]=currentProject;
      else if(!rows.some(p=>p.id===currentProject.id))rows.push(currentProject);
    }
    return {rows,limited};
  }
  for(const id of ['cineProjects','studioProjectsList']){
    const button=studioNode('button','project-backup','Záloha projektov');
    button.type='button';
    $(id).before(button);
    button.onclick=show;
  }
  function workingState(active){
    working=active;
    for(const control of dialog.querySelectorAll('button,select'))control.disabled=active;
  }
  function createBackup(projects){
    const assets=[],references=new Map(),parts=[];
    function reference(file){
      if(!(file instanceof Blob)||!file.size)throw Error('Niektorému projektu chýba zdrojový súbor. Vyber menší rozsah zálohy.');
      if(!references.has(file)){
        references.set(file,assets.length);
        assets.push({name:file.name,type:file.type,size:file.size,lastModified:file.lastModified});
        parts.push(file);
      }
      return references.get(file);
    }
    const media=item=>item&&({...item,file:reference(item.file)});
    const rows=projects.map(p=>({...p,music:media(p.music),broll:(p.broll||[]).map(media),clips:p.clips.map(c=>
      ({...c,file:reference(c.file),song:media(c.song),retainedSound:media(c.retainedSound)}))}));
    const manifest=new TextEncoder().encode(JSON.stringify({assets,rows}));
    if(manifest.length>manifestLimit)throw Error('Záloha obsahuje príliš veľa metadát.');
    const header=new Uint8Array(headerSize);
    header.set(new TextEncoder().encode(magic));
    new DataView(header.buffer).setUint32(8,manifest.length);
    const stamp=new Date().toISOString().slice(0,19).replace(/[T:]/g,'-');
    return new File([header,manifest,...parts],'Flowcut-'+stamp+'.flowcut',
      {type:'application/octet-stream'});
  }
  // Store one FLOWCUT entry in a standard ZIP. No media decompression or
  // full-file allocation is needed in the browser.
  async function makeZip(file,onProgress){
    const name=new TextEncoder().encode(file.name);
    if(file.size>0xffffffff-256)throw Error('Táto záloha je pre ZIP príliš veľká. Stiahni .flowcut alebo vyber jeden projekt.');
    const table=Uint32Array.from({length:256},(_,i)=>{
      for(let j=0;j<8;j++)i=i&1?(i>>>1)^0xedb88320:i>>>1;
      return i;
    });
    let crc=0xffffffff;
    const block=2*1024*1024;
    for(let start=0;start<file.size;start+=block){
      const bytes=new Uint8Array(await file.slice(start,start+block).arrayBuffer());
      for(const byte of bytes)crc=(crc>>>8)^table[(crc^byte)&255];
      onProgress(Math.min(100,Math.floor((start+bytes.length)*100/file.size)));
    }
    crc=(crc^0xffffffff)>>>0;
    const local=new Uint8Array(30+name.length),l=new DataView(local.buffer);
    l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);
    l.setUint32(14,crc,true);l.setUint32(18,file.size,true);l.setUint32(22,file.size,true);
    l.setUint16(26,name.length,true);local.set(name,30);
    const central=new Uint8Array(46+name.length),c=new DataView(central.buffer);
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);
    c.setUint32(16,crc,true);c.setUint32(20,file.size,true);c.setUint32(24,file.size,true);
    c.setUint16(28,name.length,true);central.set(name,46);
    const tail=new Uint8Array(22),t=new DataView(tail.buffer);
    t.setUint32(0,0x06054b50,true);t.setUint16(8,1,true);t.setUint16(10,1,true);
    t.setUint32(12,central.length,true);t.setUint32(16,local.length+file.size,true);
    return new File([local,file,central,tail],file.name.replace(/\.flowcut$/,'.zip'),{type:'application/zip'});
  }
  async function unpack(file){
    const first=await file.slice(0,4).arrayBuffer();
    if(first.byteLength!==4||new DataView(first).getUint32(0,true)!==0x04034b50)return file;
    const tailOffset=Math.max(0,file.size-65557);
    const last=new DataView(await file.slice(tailOffset).arrayBuffer());
    let footer=-1;
    for(let i=last.byteLength-22;i>=0;i--){
      if(last.getUint32(i,true)===0x06054b50&&i+22+last.getUint16(i+20,true)===last.byteLength){
        footer=i;break;
      }
    }
    const incomplete=()=>Error('ZIP je neúplný alebo poškodený. Stiahni ho do Súborov znova z pôvodného miesta.');
    if(footer<0)throw incomplete();
    const count=last.getUint16(footer+10,true);
    const size=last.getUint32(footer+12,true),offset=last.getUint32(footer+16,true);
    if(last.getUint16(footer+4,true)||last.getUint16(footer+6,true)||count===0xffff||size>manifestLimit)
      throw Error('Rozbaľ ZIP v Súboroch a vyber súbor .flowcut.');
    if(offset+size>tailOffset+footer)throw incomplete();
    const directory=await file.slice(offset,offset+size).arrayBuffer();
    const view=new DataView(directory), entries=[];
    for(let pos=0,i=0;i<count;i++){
      if(pos+46>size||view.getUint32(pos,true)!==0x02014b50)throw incomplete();
      const names=view.getUint16(pos+28,true),extra=view.getUint16(pos+30,true),comment=view.getUint16(pos+32,true);
      if(pos+46+names+extra+comment>size)throw incomplete();
      const name=new TextDecoder().decode(new Uint8Array(directory,pos+46,names));
      if(!name.startsWith('__MACOSX/')&&!name.split('/').pop().startsWith('._')&&/\.flowcut$/i.test(name))
        entries.push({flags:view.getUint16(pos+8,true),method:view.getUint16(pos+10,true),
          packed:view.getUint32(pos+20,true),length:view.getUint32(pos+24,true),start:view.getUint32(pos+42,true)});
      pos+=46+names+extra+comment;
    }
    if(entries.length!==1)throw Error(entries.length?'ZIP obsahuje viac záloh. Rozbaľ ho v Súboroch a vyber konkrétny .flowcut.':
      'V ZIP sa nenašiel súbor .flowcut.');
    const {flags,method,packed,length,start}=entries[0];
    if(flags&1)throw Error('ZIP je chránený heslom. Rozbaľ ho v Súboroch a vyber .flowcut.');
    const local=await file.slice(start,start+30).arrayBuffer(), header=new DataView(local);
    if(local.byteLength!==30||header.getUint32(0,true)!==0x04034b50)throw incomplete();
    const from=start+30+header.getUint16(26,true)+header.getUint16(28,true);
    if(!length||from+packed>offset||(method===0&&packed!==length))throw incomplete();
    const payload=file.slice(from,from+packed);
    if(method===0)return payload;
    let inflater;
    try{if(method===8)inflater=new DecompressionStream('deflate-raw')}catch{}
    if(!inflater)throw Error('Rozbaľ ZIP v Súboroch a vyber súbor .flowcut.');
    notice.textContent='Rozbaľujem ZIP…';
    const reader=payload.stream().pipeThrough(inflater).getReader(), parts=[];
    let decoded=0;
    try{
      while(true){
        const {value,done}=await reader.read();
        if(done)break;
        decoded+=value.byteLength;
        if(decoded>length){await reader.cancel();throw incomplete()}
        parts.push(value);
      }
    }finally{reader.releaseLock()}
    if(decoded!==length)throw incomplete();
    return new Blob(parts);
  }
  function reset(){
    backup=null;archive=null;
    control('save').classList.add('hidden');
    download.classList.add('hidden');
    download.removeAttribute('href');
    if(url){const old=url;setTimeout(()=>URL.revokeObjectURL(old),60000);url=null}
  }
  async function restoreBackup(file){
    file=await unpack(file);
    const header=await file.slice(0,headerSize).arrayBuffer();
    if(header.byteLength!==headerSize||new TextDecoder().decode(header.slice(0,8))!==magic)
      throw Error('Tento súbor nie je záloha Flowcutu.');
    const length=new DataView(header).getUint32(8);
    if(!length||length>manifestLimit||length>file.size-headerSize)throw Error('Záloha je neúplná.');
    const {assets,rows}=JSON.parse(await file.slice(headerSize,headerSize+length).text());
    if(!Array.isArray(assets)||!Array.isArray(rows)||!rows.length)throw Error('Záloha neobsahuje projekty.');
    let offset=headerSize+length;
    const files=assets.map(asset=>{
      if(!Number.isSafeInteger(asset?.size)||asset.size<=0||asset.size>file.size-offset)
        throw Error('Zálohe chýba zdrojový súbor.');
      const part=file.slice(offset,offset+asset.size,asset.type);
      offset+=asset.size;
      return new File([part],asset.name||'zdroj',{type:asset.type,lastModified:asset.lastModified});
    });
    if(offset!==file.size)throw Error('Záloha má neplatnú veľkosť.');
    const source=i=>{
      if(!Number.isInteger(i)||!files[i])throw Error('Záloha odkazuje na chýbajúci zdroj.');
      return files[i];
    };
    const media=item=>item&&({...item,file:source(item.file)});
    function project(p){
      if(!p?.clips?.length||!Array.isArray(p.clips))throw Error('Záloha obsahuje neplatný projekt.');
      return {...p,id:crypto.randomUUID(),draft:false,music:media(p.music),broll:(p.broll||[]).map(item=>{
        if(!['image','video'].includes(item?.kind)||![item.at,item.offset,item.length,item.duration].every(Number.isFinite)||
          item.at<0||item.offset<0||item.length<=0)throw Error('Záloha obsahuje neplatné prekrytie.');
        return media(item);
      }),clips:p.clips.map(c=>{
        if(!['image','video'].includes(c?.kind)||![c.start,c.end,c.speed].every(Number.isFinite)||c.end<=c.start||c.speed<=0)
          throw Error('Záloha obsahuje neplatný klip.');
        return {...c,file:source(c.file),song:media(c.song),retainedSound:media(c.retainedSound)};
      })};
    }
    const restored=[],failed=[];
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      notice.textContent='Obnovujem projekt '+(i+1)+' z '+rows.length+'…';
      try{
        const entry=project(row);
        await store('readwrite',s=>s.add(entry,'project:'+entry.id));
        restored.push(entry);
      }catch(error){
        const reason=error?.name==='QuotaExceededError'?'V úložisku Flowcutu už nie je dosť voľného miesta.':
          error?.name==='NotReadableError'||error?.name==='NotFoundError'?
            'Súbor sa nedá čítať. Najprv ho stiahni z iCloudu do zariadenia.':
            error?.message||'Uloženie projektu zlyhalo.';
        failed.push({name:row?.name||'Projekt '+(i+1),reason});
      }
    }
    return {restored,failed};
  }
  scope.onchange=()=>{
    reset();
    notice.textContent='Priprav zálohu pre vybraný rozsah.';
  };
  control('create').onclick=async()=>{
    workingState(true);
    reset();
    notice.textContent='Pripravujem zálohu…';
    try{
      const flushed=await Drafts.flush();
      let {rows,limited}=await projectRows();
      if(!flushed&&clips.length&&!rows.some(p=>p.draft&&p.id===cineProjectId)){
        rows.push({...cineData(),selected:idx,cursor:scrubPosition,draft:true});
      }
      if(scope.value)rows=rows.filter(p=>projectKey(p)===scope.value);
      if(!rows.length)throw Error('V tomto úložisku nie sú žiadne zvolené projekty.');
      backup=createBackup(rows);
      url=URL.createObjectURL(backup);
      download.href=url;
      download.download=backup.name;
      download.classList.remove('hidden');
      const detail=rows.length+' uložených verzií a konceptov · '+(backup.size/1048576).toFixed(1)+' MB';
      if(typeof navigator.share==='function'){
        try{
          archive=await makeZip(backup,p=>{notice.textContent='Pripravujem ZIP · '+p+' % · '+detail});
          control('save').classList.remove('hidden');
        }catch(error){
          notice.textContent='ZIP sa nepodarilo pripraviť. '+error.message+' K dispozícii je stiahnutie .flowcut.';
          return;
        }
      }
      notice.textContent=(limited?'Záloha obsahuje iba otvorený projekt · ':'Záloha pripravená · ')+detail;
    }catch(error){notice.textContent='Príprava zálohy zlyhala. '+error.message}
    finally{workingState(false)}
  };
  download.onclick=()=>{
    notice.textContent='Stiahnutú zálohu nájdeš v Súboroch v priečinku Stiahnuté.';
  };
  control('save').onclick=async()=>{
    if(!archive)return;
    try{
      if(navigator.canShare&&!navigator.canShare({files:[archive]}))
        throw Error('Tento prehliadač nedokáže zdieľať tento súbor.');
      await navigator.share({files:[archive]});
      notice.textContent='Skontroluj, či sa ZIP objavil v zvolenom priečinku v Súboroch.';
    }catch(error){
      notice.textContent=error.name==='AbortError'?'Ukladanie bolo zrušené. Môžeš skúsiť stiahnutie .flowcut.':
        'Ponuku uloženia sa nepodarilo otvoriť. Použi Stiahnuť súbor .flowcut alebo priprav zálohu jedného projektu.';
    }
  };
  control('restore').onclick=()=>{input.value='';input.click()};
  input.onchange=async()=>{
    if(working||!input.files[0])return;
    $('backupRestored').replaceChildren();
    workingState(true);
    notice.textContent='Obnovujem projekty…';
    try{
      const {restored,failed}=await restoreBackup(input.files[0]);
      const results=$('backupRestored');
      notice.textContent=restored.length?'Pridané projekty · '+restored.length+(failed.length?' · Neobnovené '+failed.length:''):
        'Z tejto zálohy sa nepodarilo obnoviť žiadny projekt.';
      for(const row of restored){
        const button=studioNode('button','', 'Otvoriť · '+(row.name||'Bez názvu'));
        button.type='button';
        button.onclick=()=>{
          dialog.close();
          if(studioProjectsDialog.open)studioProjectsDialog.close();
          Drafts.resume(row);
        };
        results.append(button);
      }
      for(const error of failed)results.append(studioNode('p','smallnote',error.name+' · '+error.reason));
      if(restored.length){
        await cineRefresh();
        if(studioProjectsDialog.open)await studioOpenProjects();
      }
    }catch(error){
      notice.textContent='Obnova zlyhala. '+(['NotFoundError','NotReadableError'].includes(error?.name)?
        'Súbor zatiaľ nie je dostupný. Stiahni ho v Súboroch do zariadenia a vyber znova.':error.message);
    }
    finally{workingState(false)}
  };
  control('close').onclick=()=>dialog.close();
  dialog.addEventListener('cancel',e=>{if(working)e.preventDefault()});
  dialog.addEventListener('close',()=>{reset();$('backupRestored').replaceChildren()});
})();
