'use strict';

// The editor's visible frame is the composited canvas, including transitions,
// text and effects. The hidden source video only contains one unedited clip.
const openFullVideo=(()=>{
  const viewer=$('screenViewer'), surface=$('screenSurface'), picture=$('screenPicture');
  const controls=$('screenTransport'), play=$('screenPlay'), seek=$('screenSeek'), clock=$('screenClock');
  const progress=document.createElement('span');
  progress.id='screenPreparation';
  progress.setAttribute('role','status');
  surface.append(progress);
  const home=canvas.parentElement, next=canvas.nextSibling;
  let raf, fade, inFullscreen=false, lastPlaying, original=null, copy=null;
  for(const id of ['previewExpand','finishedExpand'])$(id).innerHTML=svgIcon('expand');
  $('screenExit').innerHTML=svgIcon('close');

  function reveal(){
    clearTimeout(fade);
    surface.classList.remove('controls-hidden');
    if(!original&&playing)fade=setTimeout(()=>{
      if(playing&&!seek.matches(':active'))surface.classList.add('controls-hidden');
    },2600);
  }
  function update(){
    if(!viewer.open||original)return;
    if(lastPlaying!==playing){
      lastPlaying=playing;
      play.innerHTML=svgIcon(playing?'pause':'play');
      play.setAttribute('aria-label',playing?'Pozastaviť':'Prehrať');
      reveal();
    }
    const notice=$('fxVisibleStatus').textContent;
    const message=playing&&notice.startsWith('Pripravujem')?notice:'';
    if(progress.textContent!==message)progress.textContent=message;
    const at=Number($('projectSeek').value);
    if(!seek.matches(':active'))seek.value=at;
    const time=sec(at)+' / '+sec(Number(seek.max));
    if(clock.textContent!==time)clock.textContent=time;
    raf=requestAnimationFrame(update);
  }
  function toggle(){
    if(original)return;
    if(playing)$('stop').click();
    else playProject(Number($('projectSeek').value)<total()-.02);
    reveal();
  }
  function leave(){
    if(!viewer.open)return;
    cancelAnimationFrame(raf);
    progress.textContent='';
    clearTimeout(fade);
    if(copy){
      copy.pause();
      if(copy.readyState>=1)original.currentTime=copy.currentTime;
      copy.removeAttribute('src');copy.load();copy.remove();
      copy=null;original=null;
    }else{
      if(playing)$('stop').click();
      home.insertBefore(canvas,next);
    }
    if(document.fullscreenElement===surface)document.exitFullscreen().catch(()=>{});
    inFullscreen=false;
    viewer.close();
  }
  function enter(){
    surface.classList.remove('controls-hidden');
    controls.classList.toggle('hidden',!!original);
    viewer.showModal();
    // The full-viewport dialog also works when native fullscreen is unavailable.
    if(!original&&surface.requestFullscreen){
      try{surface.requestFullscreen().catch(()=>{})}catch{}
    }
  }
  $('previewExpand').onclick=()=>{
    if(viewer.open||!clips.length||busy)return;
    stopAudioTrim();
    picture.append(canvas);
    seek.max=total();
    lastPlaying=null;
    enter();
    update();
  };
  $('screenExit').onclick=leave;
  play.onclick=toggle;
  seek.oninput=()=>{
    if(playing)$('stop').click();
    studioSeek(Number(seek.value));
    reveal();
  };
  picture.onclick=()=>{if(!original){if(playing)reveal();else toggle()}};
  surface.addEventListener('pointermove',reveal);
  surface.addEventListener('focusin',reveal);
  viewer.addEventListener('keydown',e=>{
    if(!original&&e.code==='Space'&&e.target!==$('screenExit')){
      e.preventDefault();
      if(!e.repeat)toggle();
    }
  });
  document.addEventListener('fullscreenchange',()=>{
    if(document.fullscreenElement===surface)inFullscreen=true;
    else if(inFullscreen)leave();
  });
  viewer.addEventListener('cancel',e=>{e.preventDefault();leave()});

  async function expandVideo(video){
    if(viewer.open)return;
    if(video.webkitEnterFullscreen&&video.readyState>=1){
      try{video.webkitEnterFullscreen();return}catch{}
    }
    if(video.requestFullscreen){
      try{await video.requestFullscreen();return}catch{}
    }
    if(!video.isConnected||!video.closest('dialog[open]'))return;
    const resume=!video.paused;
    original=video;
    video.pause();
    copy=document.createElement('video');
    copy.controls=true;copy.playsInline=true;
    copy.src=video.currentSrc||video.src;
    copy.currentTime=video.currentTime;
    copy.muted=video.muted;copy.playbackRate=video.playbackRate;
    picture.append(copy);
    enter();
    if(resume)copy.play().catch(()=>{});
  }
  $('finishedExpand').onclick=()=>expandVideo($('finishedPreview'));
  return expandVideo;
})();
