'use strict';

(()=>{
  const magic='FLOWCUT1', headerSize=12, manifestLimit=32*1024*1024;
  const dialog=document.createElement('dialog');
  dialog.className='cine-modal';
  dialog.innerHTML='<h2>Záloha projektov</h2><p role="status">Ulož zálohu do Súborov alebo obnov projekty zo zálohy.</p>'+
    '<button class="primary" data-backup="create">Pripraviť zálohu</button>'+
    '<button data-backup="restore">Obnoviť projekty zo súboru</button>'+
    '<button data-backup="save" class="hidden">Uložiť zálohu do Súborov</button>'+
    '<button data-backup="close">Zavrieť</button><input type="file" accept=".flowcut" hidden>';
  document.body.append(dialog);
  const control=name=>dialog.querySelector('[data-backup="'+name+'"]');
  const notice=dialog.querySelector('[role=status]'), input=dialog.querySelector('input');
  let backup,working=false;
  for(const id of ['cineProjects','studioProjectsList']){
    const button=studioNode('button','project-backup','Záloha projektov');
    button.type='button';
    $(id).before(button);
    button.onclick=()=>dialog.showModal();
  }
  function workingState(active){
    working=active;
    for(const button of dialog.querySelectorAll('button'))button.disabled=active;
  }
  function createBackup(projects){
    const assets=[],references=new Map(),parts=[];
    function reference(file){
      if(!(file instanceof Blob))throw Error('Projektu chýba zdrojový súbor.');
      if(!references.has(file)){
        references.set(file,assets.length);
        assets.push({name:file.name,type:file.type,size:file.size,lastModified:file.lastModified});
        parts.push(file);
      }
      return references.get(file);
    }
    const audio=song=>song&&({...song,file:reference(song.file)});
    const rows=projects.map(p=>({...p,music:audio(p.music),clips:p.clips.map(c=>
      ({...c,file:reference(c.file),song:audio(c.song),retainedSound:audio(c.retainedSound)}))}));
    const manifest=new TextEncoder().encode(JSON.stringify({assets,rows}));
    if(manifest.length>manifestLimit)throw Error('Záloha obsahuje príliš veľa metadát.');
    const header=new Uint8Array(headerSize);
    header.set(new TextEncoder().encode(magic));
    new DataView(header.buffer).setUint32(8,manifest.length);
    return new File([header,manifest,...parts],'Flowcut-'+new Date().toISOString().slice(0,10)+'.flowcut',
      {type:'application/octet-stream'});
  }
  async function restoreBackup(file){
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
    const audio=song=>song&&({...song,file:source(song.file)});
    const projects=rows.map(p=>{
      if(!p?.clips?.length||!Array.isArray(p.clips))throw Error('Záloha obsahuje neplatný projekt.');
      return {...p,id:crypto.randomUUID(),draft:false,music:audio(p.music),clips:p.clips.map(c=>{
        if(!['image','video'].includes(c?.kind)||![c.start,c.end,c.speed].every(Number.isFinite)||c.end<=c.start||c.speed<=0)
          throw Error('Záloha obsahuje neplatný klip.');
        return {...c,file:source(c.file),song:audio(c.song),retainedSound:audio(c.retainedSound)};
      })};
    });
    await store('readwrite',s=>{
      let request;
      for(const p of projects)request=s.add(p,'project:'+p.id);
      return request;
    });
    return projects.length;
  }
  control('create').onclick=async()=>{
    workingState(true);
    backup=null;
    control('save').classList.add('hidden');
    notice.textContent='Pripravujem zálohu…';
    try{
      if(!(await Drafts.flush()))throw Error('Rozpracovaný projekt sa nepodarilo uložiť.');
      const rows=(await store('readonly',s=>s.getAll())).filter(p=>p?.clips?.length);
      if(!rows.length)throw Error('V tomto úložisku nie sú žiadne projekty.');
      backup=createBackup(rows);
      control('save').classList.remove('hidden');
      notice.textContent='Pripravené na uloženie · '+rows.length+' uložených verzií a konceptov.';
    }catch(error){notice.textContent=error.message}
    finally{workingState(false)}
  };
  control('save').onclick=async()=>{
    if(!backup)return;
    try{
      if(navigator.canShare?.({files:[backup]})){
        await navigator.share({files:[backup]});
      }else{
        const url=URL.createObjectURL(backup),link=document.createElement('a');
        link.href=url;link.download=backup.name;link.click();
        setTimeout(()=>URL.revokeObjectURL(url),60000);
      }
    }catch(error){
      if(error.name!=='AbortError')notice.textContent='Zálohu sa nepodarilo uložiť. Skús znova.';
    }
  };
  control('restore').onclick=()=>{input.value='';input.click()};
  input.onchange=async()=>{
    if(working||!input.files[0])return;
    workingState(true);
    notice.textContent='Obnovujem projekty…';
    try{
      const count=await restoreBackup(input.files[0]);
      notice.textContent='Pridané projekty · '+count;
      await cineRefresh();
      if(studioProjectsDialog.open)await studioOpenProjects();
    }catch(error){notice.textContent='Obnova zlyhala. '+error.message}
    finally{workingState(false)}
  };
  control('close').onclick=()=>dialog.close();
  dialog.addEventListener('cancel',e=>{if(working)e.preventDefault()});
  dialog.addEventListener('close',()=>{backup=null;control('save').classList.add('hidden')});
})();
