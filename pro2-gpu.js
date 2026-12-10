/* Optional PixiJS compositor. CPU canvas remains the reference fallback. */
(function(root){
'use strict';
let app=null,P=null,pending=null,failed=false,cache=new Map(),mode='Canvas 2D';
function clear(){for(const t of cache.values())try{t.destroy(true)}catch{}cache.clear()}
async function init(){
 if(app||failed)return !!app;if(pending)return pending;
 pending=(async()=>{try{P=await import('https://cdn.jsdelivr.net/npm/pixi.js@8.14.0/+esm');const a=new P.Application();await a.init({width:16,height:16,preference:'webgl',backgroundAlpha:0,antialias:false,resolution:1,autoStart:false,preserveDrawingBuffer:true});app=a;a.stop();a.canvas.addEventListener('webglcontextlost',()=>{failed=true;app=null;clear();mode='Canvas 2D (GPU nedostupné)'});mode='PixiJS / WebGL';return true}catch(e){failed=true;mode='Canvas 2D (GPU nedostupné)';return false}})();return pending;
}
function render(layers,w,h,target){
 if(!app||!layers.length)return false;
 try{
  if(app.canvas.width!==w||app.canvas.height!==h)app.renderer.resize(w,h);
  const needed=new Set(layers.map(l=>l.image));
  for(const [im,t] of cache)if(!needed.has(im)){t.destroy(true);cache.delete(im)}
  for(const l of layers){let t=cache.get(l.image);if(!t){t=P.Texture.from(l.image);cache.set(l.image,t)}const sprite=new P.Sprite(t);sprite.width=w;sprite.height=h;sprite.alpha=l.alpha;app.stage.addChild(sprite)}
  app.renderer.render({container:app.stage,clear:true});
  target.drawImage(app.canvas,0,0,w,h);
  for(const child of app.stage.removeChildren())child.destroy();
  return true;
 }catch(e){try{for(const child of app.stage.removeChildren())child.destroy()}catch{}clear();failed=true;app=null;mode='Canvas 2D (GPU fallback)';return false}
}
root.FlowcutGPU={init,render,clear,mode:()=>mode};
})(globalThis);
