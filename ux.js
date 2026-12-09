/* Guided interface: additive, without replacing editor/export logic. */
(()=>{'use strict';
const get=id=>document.getElementById(id);
const hero=document.querySelector('.hero'),workspace=document.querySelector('.workspace');
if(!hero||!workspace)return;
const guide=document.createElement('nav');guide.className='flow-guide';guide.setAttribute('aria-label','Postup tvorby videa');
guide.innerHTML='<button class="flow-step current" data-flow="import"><span class="number">1</span><span class="step-copy"><strong>Pridať zábery</strong><small>Videá a fotky z iPhonu</small></span></button><button class="flow-step" data-flow="edit"><span class="number">2</span><span class="step-copy"><strong>Upraviť video</strong><small>Strih, text a hudba</small></span></button><button class="flow-step" data-flow="export"><span class="number">3</span><span class="step-copy"><strong>Exportovať</strong><small>Hotové video na Reels</small></span></button>';
hero.after(guide);
const hint=document.createElement('aside');hint.className='flow-help';hint.setAttribute('aria-live','polite');guide.after(hint);
const mobile=document.createElement('div');mobile.id='flow-mobile-actions';mobile.innerHTML='<button type="button" data-mobile="add">＋ Zábery</button><button type="button" data-mobile="edit">✂ Upraviť</button><button type="button" data-mobile="export">↑ Export</button>';document.body.append(mobile);
const hasClips=()=>!!document.querySelector('.clip');
const jump=(el)=>el?.scrollIntoView({behavior:'smooth',block:'start'});
function switchTab(name){const b=document.querySelector('[data-tab="'+name+'"]');b?.click();jump(document.querySelector('.workspace .panel:nth-child(2)'))}
function update(){
 const clips=hasClips(),out=!!get('result')&&!get('result').classList.contains('hidden');
 document.body.classList.toggle('flow-has-clips',clips);
 const active=out?'export':clips?'edit':'import';
 guide.querySelectorAll('[data-flow]').forEach((b,i)=>{const step=b.dataset.flow;b.classList.toggle('current',step===active);b.classList.toggle('done',(clips&&i===0)||(out&&i===1));b.setAttribute('aria-current',step===active?'step': 'false')});
 hint.innerHTML= !clips?'<div><strong>Začni jednoducho</strong><p>Vyber videá alebo fotky z telefónu. Potom ich upravíš v ďalšom kroku.</p></div><button id="flow-next">＋ Pridať</button>':out?'<div><strong>Video je pripravené!</strong><p>Nižšie nájdeš stiahnutie alebo zdieľanie hotového videa.</p></div><button id="flow-next">Zobraziť</button>':'<div><strong>Teraz uprav svoj zostrih</strong><p>Ťukni na klip v časovej osi. Vpravo alebo nižšie vyber Strih, Text či Hudbu.</p></div><button id="flow-next">Upraviť</button>';
 get('flow-next').onclick=()=>!clips?get('add')?.click():out?jump(get('result')):switchTab('cut');
 const timeline=get('timeline');if(timeline&&!clips&&!timeline.querySelector('.flow-empty')){timeline.innerHTML='<div class="flow-empty"><strong>Zatiaľ tu nemáš žiadne zábery</strong><span>Pridaj video alebo fotky a začni strihať.</span><br><button type="button" id="flow-empty-add">＋ Vybrať zábery</button></div>';get('flow-empty-add').onclick=()=>get('add')?.click()}
 mobile.querySelector('[data-mobile="export"]').disabled=!clips||get('export')?.disabled;
}
guide.addEventListener('click',e=>{const b=e.target.closest('[data-flow]');if(!b)return;if(b.dataset.flow==='import')jump(hero);if(b.dataset.flow==='edit')switchTab('cut');if(b.dataset.flow==='export'){if(hasClips())jump(get('quality')||get('export'));else jump(hero)}});
mobile.addEventListener('click',e=>{const b=e.target.closest('[data-mobile]');if(!b)return;if(b.dataset.mobile==='add')get('add')?.click();if(b.dataset.mobile==='edit')switchTab('cut');if(b.dataset.mobile==='export')get('export')?.click()});
const observer=new MutationObserver(()=>{clearTimeout(window.__flowRefresh);window.__flowRefresh=setTimeout(update,100)});if(get('timeline'))observer.observe(get('timeline'),{childList:true});if(get('result'))observer.observe(get('result'),{attributes:true,attributeFilter:['class']});if(get('export'))observer.observe(get('export'),{attributes:true,attributeFilter:['disabled']});update();
})();