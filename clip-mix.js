'use strict';
// Clip overrides travel with the clip. Decoded PCM stays out of project snapshots.
const clipBuffers = new WeakMap();
async function clipBuffer(c) {
  const file = c.song?.file;
  if (!file) return null;
  let buffer = clipBuffers.get(file)?.deref();
  if (!buffer) {
    buffer = await ac.decodeAudioData(await file.arrayBuffer());
    if (typeof WeakRef === 'function') clipBuffers.set(file, new WeakRef(buffer));
  }
  return buffer;
}
function originalLevel(c) {
  if(c.sound==='off') return 0;
  return (c.song || c.noSong || !music ? 1 : musicSettings.videoVol/100)*(c.clipVolume??100)/100;
}
// The same time calculations drive realtime playback and the offline MP4 mix.
function scheduleSong(context, destination, buffer, slot, from, length, totalLength, when) {
  const c=slot.c, own=!!c.song;
  if(!buffer || c.noSong || length<=0) return null;
  const settings=own ? {...musicDefaults,musicOffset:c.songOffset||0,musicLoop:'yes',fadeIn:slot.songContinued?0:.025,fadeOut:slot.songContinues?0:.045} : musicSettings;
  const elapsed=own?from:slot.start+from;
  const {a,b}=audioBounds(buffer.duration,settings);
  const loop=settings.musicLoop==='yes', at=+settings.musicAt;
  const end=Math.min(own?slot.end-slot.start:totalLength,loop?Infinity:at+b-a);
  const begin=Math.max(elapsed,at), stop=Math.min(end,elapsed+length);
  const volume=(c.songLevel??settings.musicVol)/100;
  if(stop<=begin||b<=a||!volume)return null;
  const pos=a+((begin-at+(own?c.songAge||0:0))%(b-a)), start=when+begin-elapsed;
  const src=context.createBufferSource(), level=context.createGain();
  src.buffer=buffer; src.loop=loop; src.loopStart=a; src.loopEnd=b;
  src.connect(level); level.connect(destination);
  const fi=settings.fadeIn,fo=settings.fadeOut;
  const value=t=>volume*Math.min(1,fi?(t-at)/fi:1,fo?(end-t)/fo:1);
  level.gain.setValueAtTime(value(begin),start);
  const points=[at+fi,end-fo,stop];
  if(fi+fo>end-at)points.push(at+(end-at)*fi/(fi+fo));
  for(const t of [...new Set(points)].sort((x,y)=>x-y)){
    if(t>begin&&t<=stop)level.gain.linearRampToValueAtTime(value(t),start+t-begin);
  }
  src.start(start,pos);src.stop(start+stop-begin);
  return src;
}
function startMusicSegment(slot,from,length,totalLength,buffer){
  stopMusic();
  musicSource=scheduleSong(ac,musicGain,slot.c.song?buffer:musicBuffer,slot,from,length,totalLength,ac.currentTime);
}
