/* One compositor for the template viewer, editor, playback and both exports. */
const ReelRender = (() => {
  'use strict';
  const unit = n => Math.max(0, Math.min(1,n));
  const ease = n => 1 - (1-unit(n))**3;
  const looks = {street:'contrast(1.3) saturate(.8)',mono:'grayscale(1) contrast(1.15)',warm:'sepia(.32) saturate(1.25)'};
  const copy = document.createElement('canvas'), back = copy.getContext('2d');
  function copyFrame(canvas) {
    if (copy.width !== canvas.width || copy.height !== canvas.height) {
      copy.width = canvas.width; copy.height = canvas.height;
    }
    back.drawImage(canvas,0,0);
  }

  // A cut is two independent, bounded half-motions. Scrubbing or seeking
  // directly to either side does not require decoding the neighboring shot.
  function transition(ctx, c, time, list) {
    const i = list.indexOf(c), duration = FlowReels.length(c);
    if (i < 0 || list.length < 2) return;
    const incoming = time < duration/2;
    const kind = incoming ? (i && c.transition) : list[i+1]?.transition;
    if (!kind || kind === 'none') return;
    const half = Math.min(duration*.42,kind === 'burn' ? .33 : ['dip','white','shutter'].includes(kind) ? .22 : .17);
    const t = unit(1-(incoming ? time : duration-time)/half);
    if (!t) return;
    const {width:w,height:h} = ctx.canvas;
    ctx.save();
    const power=t*t*(3-2*t);
    if (kind === 'dip' || kind === 'white') {
      ctx.globalAlpha=power;
      ctx.fillStyle=kind === 'white' ? '#fff' : '#000';
      ctx.fillRect(0,0,w,h);
    } else if (kind === 'shutter') {
      const edge=Math.ceil(h*power/2);
      ctx.fillStyle='#000';
      ctx.fillRect(0,0,w,edge);
      ctx.fillRect(0,h-edge,w,edge);
    } else if (kind === 'burn') {
      light(ctx, incoming ? 1-t/2 : t/2,1,'#ff9944');
    } else {
      copyFrame(ctx.canvas);
      const dir = incoming ? 1 : -1;
      const scale = 1+power*(kind === 'push' ? .24 : .34);
      const dx = kind === 'whip' ? dir*w*power*.16 : 0;
      for(let j=0;j<5;j++) {
        const a = 1 - j*.085, z = 1+(scale-1)*a;
        ctx.globalAlpha = j ? .2*t : 1;
        ctx.drawImage(copy, (w-w*z)/2+dx*a,(h-h*z)/2,w*z,h*z);
      }
    }
    ctx.restore();
  }

  function light(ctx, phase, strength, color) {
    const {width:w,height:h} = ctx.canvas;
    const k = Math.sin(unit(phase)*Math.PI)**2 * strength;
    const x = w*(phase*1.9-.45);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const bloom = ctx.createRadialGradient(x,h*.32,0,x,h*.32,Math.max(h,w)*.82);
    bloom.addColorStop(0,'#fffada'); bloom.addColorStop(.24,color); bloom.addColorStop(1,'transparent');
    ctx.fillStyle = bloom; ctx.globalAlpha = k; ctx.fillRect(0,0,w,h);
    const streak = ctx.createLinearGradient(x-w*.4,0,x+w*.4,h*.1);
    streak.addColorStop(0,'transparent'); streak.addColorStop(.48,'#fff8cd');
    streak.addColorStop(.54,'white'); streak.addColorStop(1,'transparent');
    ctx.fillStyle = streak; ctx.globalAlpha = k*.74; ctx.fillRect(0,0,w,h);
    ctx.restore();
  }

  function shock(ctx, phase, strength, color, x, y) {
    const {width:w,height:h} = ctx.canvas;
    const cx=w*x/100, cy=h*y/100, fade=(1-phase)**1.5*strength;
    const r=Math.max(1,Math.hypot(w,h)*.69*(1-(1-phase)**1.6));
    ctx.save();
    copyFrame(ctx.canvas);
    // Refract the picture in a narrow moving annulus around the impact.
    const band = w*.075;
    for(let i=0;i<5;i++){
      const radius = r+band*(i-2)/2.5;
      if(radius<=0) continue;
      const z=1+Math.sin((i+1)*Math.PI/6)*.092*fade;
      ctx.save();ctx.beginPath();ctx.arc(cx,cy,radius,0,2*Math.PI);
      ctx.arc(cx,cy,Math.max(0,radius-band*.42),0,2*Math.PI,true);ctx.clip('evenodd');
      ctx.drawImage(copy,cx*(1-z),cy*(1-z),w*z,h*z);ctx.restore();
    }
    ctx.strokeStyle=color;ctx.globalAlpha=fade;ctx.lineWidth=Math.max(1,w*.012*(1-phase));
    ctx.shadowColor=color;ctx.shadowBlur=w*.028;ctx.beginPath();ctx.arc(cx,cy,r,0,2*Math.PI);ctx.stroke();
    ctx.globalAlpha *= .47;ctx.lineWidth *= .5;ctx.beginPath();ctx.arc(cx,cy,r*.83,0,2*Math.PI);ctx.stroke();
    ctx.restore();
  }
  function title(ctx,c,time) {
    const from = +c.textFrom||0, to = +c.textTo||FlowReels.length(c);
    if (!c.overlay || time < from || time >= to) return;
    const {width:w,height:h} = ctx.canvas, style=c.textStyle||'street';
    const y=h*({top:.18,middle:.48,bottom:.745}[c.textPos]||.745);
    const font = size => (style==='street'?'italic 900':style==='clean'?'600':'900')+' '+size+'px system-ui';
    let size=Math.min(w*(c.textSize||7)/100,h*.18);
    ctx.save();
    ctx.font=font(size);
    const tw=ctx.measureText(c.overlay).width;
    size*=Math.min(1,w*.8/Math.max(1,tw+(style==='box' ? size*.7 : 0)));
    ctx.font=font(size);
    const width=ctx.measureText(c.overlay).width;
    const anim=c.textAnim, age=time-from+(c.titleAge||0);
    const a=unit(age/Math.min(.34,(to-from)*.42)), k=ease(a);
    ctx.translate(w*.48,y);
    if (anim && anim!=='none') {
      ctx.globalAlpha=unit(.12+age*18)*(c.autoTitle?unit((to-time)/Math.min(.16,(to-from)*.23)):1);
      if(anim==='slide') ctx.translate(-w*.26*(1-k),0);
      if(anim==='pop'){const z=.7+.3*k+.14*Math.sin(Math.PI*a);ctx.scale(z,z)}
      if(anim==='reveal'){
        ctx.beginPath();ctx.rect(-w*.48,-size,w*.96*k,size*2);ctx.clip();
      }
    }
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
    ctx.fillStyle=c.textColor||'#fff';ctx.strokeStyle='#101216';ctx.lineWidth=size*.115;
    if(style==='box'){
      ctx.fillStyle='#c7fa38';ctx.fillRect(-width/2-size*.35,-size*.75,width+size*.7,size*1.5);ctx.fillStyle='#101216';
    }else if(style==='outline'){
      ctx.strokeStyle=c.textColor||'#fff';ctx.lineWidth=size*.055;ctx.strokeText(c.overlay,0,0);
    }else{
      ctx.shadowColor='rgba(0,0,0,.7)';ctx.shadowBlur=size*.22;ctx.strokeText(c.overlay,0,0);
      ctx.shadowBlur=0;
    }
    if(style!=='outline') ctx.fillText(c.overlay,0,0);
    ctx.restore();
  }

  // Software fallback for browsers without CanvasRenderingContext2D.filter.
  // Build one affine RGB transform per grade, then apply it in one pass.
  function gradeFallback(ctx,p) {
    const gray=[.213,.715,.072], sepia=[[.393,.769,.189],[.349,.686,.168],[.272,.534,.131]];
    let rows = [[1,0,0,0],[0,1,0,0],[0,0,1,0]];
    function adjust(mult,offset=0){rows=rows.map(row=>row.map((v,i)=>mult*v+(i===3?offset:0)))}
    function blend(weights,t){
      if(!t)return;
      rows=rows.map((row,i)=>row.map((v,j)=>v*(1-t)+t*weights[i].reduce((n,k,l)=>n+k*rows[l][j],0)));
    }
    const saturation=n=>blend([gray,gray,gray],1-n), contrast=n=>adjust(n,127.5*(1-n));
    if(p.look==='street'){contrast(1.3);saturation(.8)}
    if(p.look==='mono'){saturation(0);contrast(1.15)}
    if(p.look==='warm'){blend(sepia,.32);saturation(1.25)}
    adjust(p.brightness/100);contrast(p.contrast/100);saturation(p.saturation/100);blend(sepia,p.sepia/100);
    const image=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height), bytes=image.data;
    const [x,y,z]=rows;
    for(let i=0;i<bytes.length;i+=4) {
      const r=bytes[i],g=bytes[i+1],b=bytes[i+2];
      bytes[i]=r*x[0]+g*x[1]+b*x[2]+x[3];
      bytes[i+1]=r*y[0]+g*y[1]+b*y[2]+y[3];
      bytes[i+2]=r*z[0]+g*z[1]+b*z[2]+z[3];
    }
    ctx.putImageData(image,0,0);
  }

  // A small downsampled plate stays inexpensive even on iPhones without
  // Canvas filters. The foreground and plate share rotation and mirroring.
  const plate=document.createElement('canvas'), plateCtx=plate.getContext('2d');
  function backdrop(ctx,m,mw,mh,p,cover){
    const {width:w,height:h}=ctx.canvas;
    const q=26/Math.max(w,h),pw=Math.round(w*q),ph=Math.round(h*q);
    if(plate.width!==pw||plate.height!==ph){plate.width=pw;plate.height=ph}
    plateCtx.save();
    plateCtx.fillStyle='#0a1018';plateCtx.fillRect(0,0,pw,ph);
    plateCtx.translate(pw/2,ph/2);plateCtx.rotate(p.rotation*Math.PI/180);
    if(p.mirror==='yes')plateCtx.scale(-1,1);
    const scale=cover*q*1.16;
    plateCtx.imageSmoothingQuality='high';
    plateCtx.drawImage(m,-mw*scale/2,-mh*scale/2,mw*scale,mh*scale);
    plateCtx.restore();
    ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    ctx.globalAlpha=.46;
    ctx.drawImage(plate,0,0,w,h);ctx.restore();
  }
  function night(ctx,w,h){
    ctx.save();
    ctx.globalCompositeOperation='multiply';
    ctx.fillStyle='#b9d6ff';ctx.fillRect(0,0,w,h);
    ctx.globalCompositeOperation='screen';
    ctx.fillStyle='#030b1a';ctx.fillRect(0,0,w,h);
    ctx.restore();
  }

  function frame(c,m,time,sampling,target,list) {
    const ctx=target.getContext('2d'), w=target.width, h=target.height;
    const mw=m.videoWidth||m.naturalWidth||m.width,mh=m.videoHeight||m.naturalHeight||m.height;
    if(!mw||!mh)return;
    const p={...proDefaults,...c},swap=Number(p.rotation)%180!==0;
    const duration=FlowReels.length(c);
    const phase=unit((time+(c.cameraOffset||0))/(c.cameraDuration||duration));
    const sx=w/(swap?mh:mw),sy=h/(swap?mw:mh),cover=Math.max(sx,sy);
    const soft=c.fit==='soft',smooth=phase*phase*(3-2*phase);
    let scale=(c.fit==='contain'||soft?Math.min(sx,sy):cover)*p.zoom/100;
    // With a full-frame matte the drift stays inside the safe image area.
    if(p.motion==='drift'||p.motion==='driftOut'){
      scale*=1+(soft?-.055:0)+.055*(p.motion==='drift'?smooth:1-smooth);
    }else if(p.motion==='in'||p.motion==='out')scale*=1+.25*(p.motion==='in'?phase:1-phase);
    ctx.fillStyle='#08090b';ctx.fillRect(0,0,w,h);
    if(soft)backdrop(ctx,m,mw,mh,p,cover);
    ctx.save();
    const grade=looks[p.look] || p.brightness!==100 || p.contrast!==100 || p.saturation!==100 || p.sepia!==0;
    if(grade && 'filter' in ctx)ctx.filter=((looks[p.look]||'')+' brightness('+p.brightness+'%) contrast('+p.contrast+'%) saturate('+p.saturation+'%) sepia('+p.sepia+'%)').trim();
    ctx.translate(w/2+w*p.panX/100,h/2+h*p.panY/100);ctx.rotate(p.rotation*Math.PI/180);
    if(p.mirror==='yes')ctx.scale(-1,1);
    ctx.drawImage(m,-mw*scale/2,-mh*scale/2,mw*scale,mh*scale);ctx.restore();
    if(grade && !('filter' in ctx))gradeFallback(ctx,p);
    if(p.look==='night')night(ctx,w,h);
    fxEvidence='';
    renderMotionFX(c,time,sampling,target,ctx);
    if(sampling)return;
    if(target===canvas)fxReport(c,time);
    if(p.vignette>0){
      const grad=ctx.createRadialGradient(w/2,h/2,Math.min(w,h)*.2,w/2,h/2,Math.hypot(w,h)/2);
      grad.addColorStop(0,'transparent');grad.addColorStop(1,'rgba(0,0,0,'+p.vignette/100+')');
      ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
    }
    title(ctx,c,time);
    transition(ctx,c,time,list);
    const opacity=Math.min(1,p.clipFadeIn?time/p.clipFadeIn:1,p.clipFadeOut?(duration-time)/p.clipFadeOut:1);
    if(opacity<1){ctx.fillStyle='rgba(0,0,0,'+(1-unit(opacity))+')';ctx.fillRect(0,0,w,h)}
  }
  // Shift channels in place. Traverse red backwards and blue forwards so
  // a 4K frame never needs a second pixel buffer or reads a shifted value.
  function shiftChannels(data,width,height,shift){
    if(!shift)return;
    const stride=width*4,delta=shift*4;
    for(let start=0;start<height*stride;start+=stride){
      const last=start+stride-4;
      for(let i=last;i>=start;i-=4)data[i]=data[Math.max(start,i-delta)];
      for(let i=start;i<=last;i+=4)data[i+2]=data[Math.min(last,i+delta)+2];
    }
  }
  return {frame,light,shock,shiftChannels};
})();
