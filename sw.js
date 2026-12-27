const CACHE='flowcut-pro-v036-audio-timeline';
const APP=['./','./project-backup.js','./transitions.js','./cutaway.js','./broll.js','./broll-ui.js','./audio-timeline.js','./mobile-tracks.js','./mobile-tracks.css','./index.html','./manifest.webmanifest','./icon.png','./icon-192.png',
  './music-library.css','./personal-music.js','./music-library.js','./ux.css','./ux.js','./music/catalog.json',
  './reels.css','./reels-core.js','./reels-render.js','./reels-ui.js','./cut-studio.js','./clip-mix.js','./cut-timing.js','./effect-preview.js','./playback.js','./drafts.js',
  './export-studio.css','./export-studio.js','./fullscreen.js'];
const SHELL=new Set(APP.map(p=>new URL(p,self.location.href).href));
const TOOLS=new Set([
  'https://cdn.jsdelivr.net/npm/mediabunny@1.65.2/+esm',
  'https://cdn.jsdelivr.net/npm/@mediabunny/aac-encoder@1.65.2/dist/bundles/mediabunny-aac-encoder.mjs',
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/deeplab_v3/float32/1/deeplab_v3.tflite',
  ...['vision_bundle.mjs','wasm/vision_wasm_internal.js','wasm/vision_wasm_internal.wasm',
    'wasm/vision_wasm_nosimd_internal.js','wasm/vision_wasm_nosimd_internal.wasm']
    .map(p=>'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/'+p)
]);
self.addEventListener('install',e=>e.waitUntil(
  caches.open(CACHE).then(c=>c.addAll(APP.map(p=>new Request(p,{cache:'reload'})))).then(()=>self.skipWaiting())
));
self.addEventListener('activate',e=>e.waitUntil(
  caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('flowcut-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())
));
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET'||(!SHELL.has(req.url)&&!TOOLS.has(req.url)))return;
  e.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const cached=await cache.match(req);
    if(TOOLS.has(req.url)&&cached)return cached;
    try{
      const response=await fetch(req);
      if(!response.ok&&cached)return cached;
      if(response.ok&&response.status===200)await cache.put(req,response.clone()).catch(()=>{});
      return response;
    }catch{ return cached||Response.error() }
  })());
});
