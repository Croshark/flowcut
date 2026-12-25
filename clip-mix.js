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

// Reuse one demuxer for all edits of the same original, even when each
// timeline clip owns a separate blob URL.
async function openTracks(M,plan,inputs,t){
  for(const p of plan){
    assert(t);
    if(p.c.kind!=='video')continue;
    const file=p.c.file;
    if(!inputs.has(file))inputs.set(file,new M.Input({formats:M.ALL_FORMATS,source:new M.BlobSource(file)}));
    const track=await qualityTimeout(inputs.get(file).getPrimaryVideoTrack(),20000,'Otvorenie videa');
    if(!track||!await track.canDecode())throw Error('PRO nevie dekódovať '+file.name+'. Skús kompatibilný režim.');
    p.track=track;
    p.base=await track.getFirstTimestamp();
    assert(t);
  }
}

// The gain envelope belongs to the source interval, never the individual
// AAC packets. Ramp only at discontinuities, never between two halves of a split.
function sourceEnvelope(context,destination,slot,whole,origin){
  const level=context.createGain();
  const a=slot.start-origin, b=slot.end-origin;
  const edge=Math.min(.003,slot.length/2);
  const attack=slot.start>0?edge:0, release=slot.end<whole-1e-7?edge:0;
  const gain=level.gain, amount=slot.volume;
  const at=x=>amount*Math.max(0,Math.min(1,attack?(x-a)/attack:1,release?(b-x)/release:1));
  gain.setValueAtTime(at(0),0);
  if(a>0)gain.setValueAtTime(at(a),a);
  if(attack&&a+attack>0)gain.linearRampToValueAtTime(amount,a+attack);
  if(release){
    if(b-release>0)gain.setValueAtTime(amount,b-release);
    if(b>0)gain.linearRampToValueAtTime(0,b);
  }
  level.connect(destination);
  return level;
}

async function precisionAudio(M,plan,inputs,duration,t,origin=0){
  const end=origin+duration,whole=plan.at(-1).end;
  const active=p=>p.end>origin+1e-8&&p.start<end-1e-8;
  const pieces=FlowCuts.sources(plan,originalLevel).filter(p=>active(p)&&p.c.kind==='video'&&p.volume);
  const songs=FlowCuts.songs(plan).filter(p=>active(p)&&!p.c.noSong&&(p.c.song||music));
  const tracks=new Map();
  for(const {c} of pieces){
    assert(t);
    if(tracks.has(c.file))continue;
    const track=await inputs.get(c.file).getPrimaryAudioTrack();
    if(track){
      if(!await track.canDecode())throw Error('Zvuk zdrojového klipu nie je podporovaný. '+c.file.name);
      tracks.set(c.file,track);
    }
  }
  if(!songs.length&&!tracks.size)return null;
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  if(!Offline)throw Error('Zariadenie nepodporuje offline spracovanie zvuku.');
  if(duration>300)throw Error('PRO export so zvukom má zatiaľ limit 5 minút kvôli pamäti zariadenia.');
  const rate=48000,offline=new Offline(2,Math.max(1,Math.round(duration*rate)),rate);
  for(const slot of pieces){
    const c=slot.c,track=tracks.get(c.file);
    if(!track)continue;
    assert(t);
    const video=await inputs.get(c.file).getPrimaryVideoTrack();
    const base=await video.getFirstTimestamp();
    const first=base+c.start;
    const a=first+Math.max(0,origin-slot.start)*c.speed;
    const b=Math.min(base+c.end,first+(end-slot.start)*c.speed);
    const sink=new M.AudioBufferSink(track);
    const level=sourceEnvelope(offline,offline.destination,slot,whole,origin);
    for await(const chunk of sink.buffers(Math.max(0,a-.12),b)){
      assert(t);
      const from=Math.max(a,chunk.timestamp),to=Math.min(b,chunk.timestamp+chunk.buffer.duration);
      if(to<=from)continue;
      const src=offline.createBufferSource();
      src.buffer=chunk.buffer;src.playbackRate.value=c.speed;
      src.connect(level);
      const when=Math.max(0,slot.start-origin+(from-first)/c.speed);
      src.start(when,from-chunk.timestamp);
      src.stop(when+(to-from)/c.speed);
    }
  }
  if(songs.length){
    if(!ac)await audio();
    await prepareMusic();assert(t);
    for(const slot of songs){
      const buffer=slot.c.song?await clipBuffer(slot.c):musicBuffer;assert(t);
      const from=Math.max(origin,slot.start);
      scheduleSong(offline,offline.destination,buffer,slot,from-slot.start,
        Math.min(end,slot.end)-from,whole,from-origin);
    }
  }
  const mixed=await qualityTimeout(offline.startRendering(),60000,'Spracovanie zvuku');
  assert(t);
  let peak=0;
  for(let ch=0;ch<mixed.numberOfChannels;ch++){
    const data=mixed.getChannelData(ch);
    for(let i=0;i<data.length;i++)peak=Math.max(peak,Math.abs(data[i]));
  }
  if(peak>1){
    const scale=.98/peak;
    for(let ch=0;ch<mixed.numberOfChannels;ch++){
      const data=mixed.getChannelData(ch);
      for(let i=0;i<data.length;i++)data[i]*=scale;
    }
  }
  return mixed;
}
