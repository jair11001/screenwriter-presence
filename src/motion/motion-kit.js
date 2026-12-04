import { Spring, stopAllSprings } from './spring.js';
const reducedMQ=matchMedia('(prefers-reduced-motion: reduce)');
const fineMQ=matchMedia('(hover: hover) and (pointer: fine)');
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function initMotion({root=document,failSafeMs=2500}={}){
 const html=document.documentElement;
 if(reducedMQ.matches)return{scan(){},navigate:fn=>fn(),setFocus(){},destroy(){}};
 const ac=new AbortController(),{signal}=ac,timers=new Set(),cleanups=[];let raf=0;html.classList.add('m-on');
 const seg=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'grapheme'}):null;
 function splitInk(el){
  if(el.dataset.split)return;
  el.dataset.split='1';
  const value=el.textContent||'';
  el.setAttribute('aria-label',value);
  const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
  const nodes=[];
  while(walker.nextNode())nodes.push(walker.currentNode);
  nodes.forEach(node=>{
   const text=node.textContent||'',fragment=document.createDocumentFragment();
   [...(seg?[...seg.segment(text)].map(s=>s.segment):text)].forEach((ch,i)=>{
    const span=document.createElement('span');
    span.className='m-ch';span.setAttribute('aria-hidden','true');
    span.style.setProperty('--c',i);span.textContent=ch===' '?'\\u00a0':ch;
    fragment.appendChild(span);
   });
   node.parentNode?.replaceChild(fragment,node);
  });
 }
 const io=new IntersectionObserver(entries=>entries.forEach(e=>{if(!e.isIntersecting)return;e.target.classList.add('is-in');if(e.target.dataset.mCount!=null)countUp(e.target);io.unobserve(e.target)}),{threshold:.12,rootMargin:'0px 0px -6% 0px'});
 function countUp(el){const to=Number(el.dataset.mCount);if(!Number.isFinite(to))return;const t0=performance.now(),fmt=new Intl.NumberFormat('zh-CN');(function tick(now){const p=clamp((now-t0)/800,0,1);el.textContent=fmt.format(Math.round(to*(1-Math.pow(1-p,3))));if(p<1&&!signal.aborted)requestAnimationFrame(tick)})(t0)}
 function mountSmoke(canvas){import('./smoke.js').then(({initSmoke})=>{if(signal.aborted)return;const s=initSmoke(canvas);if(s)cleanups.push(s.destroy)}).catch(()=>{})}
 function scan(scope=root){scope.querySelectorAll('[data-m-group]').forEach(g=>[...g.querySelectorAll(':scope > [data-m]')].forEach((c,i)=>c.style.setProperty('--i',i)));scope.querySelectorAll('[data-m]:not([data-m-seen])').forEach(el=>{el.dataset.mSeen='1';if(el.dataset.m==='ink')splitInk(el);if(['rise','ink'].includes(el.dataset.m)||el.dataset.mCount!=null)io.observe(el)});scope.querySelectorAll('canvas[data-m-smoke]:not([data-m-seen])').forEach(c=>{c.dataset.mSeen='1';mountSmoke(c)});const timer=setTimeout(()=>scope.querySelectorAll('[data-m]:not(.is-in)').forEach(el=>el.classList.add('is-in')),failSafeMs);timers.add(timer)}
 if(fineMQ.matches){
  root.querySelectorAll('[data-m="stage"]').forEach(st=>{let tx=0,ty=0,x=0,y=0,running=false;const loop=()=>{x+=(tx-x)*.08;y+=(ty-y)*.08;st.style.setProperty('--x',x.toFixed(1)+'px');st.style.setProperty('--y',y.toFixed(1)+'px');if(Math.abs(tx-x)>.4||Math.abs(ty-y)>.4)raf=requestAnimationFrame(loop);else running=false};st.addEventListener('pointermove',e=>{const r=st.getBoundingClientRect();tx=e.clientX-r.left;ty=e.clientY-r.top;if(!running){running=true;raf=requestAnimationFrame(loop)}},{signal,passive:true})});
  const state=new WeakMap();const springsFor=(el,kind)=>{let s=state.get(el);if(s)return s;if(kind==='card'){const write=()=>{el.style.setProperty('--rx',s.rx.value.toFixed(2)+'deg');el.style.setProperty('--ry',s.ry.value.toFixed(2)+'deg');el.style.setProperty('--lift',s.lift.value.toFixed(2)+'px')};const cfg={stiffness:170,damping:20,onUpdate:write};s={rx:new Spring(0,cfg),ry:new Spring(0,cfg),lift:new Spring(0,cfg)}}else{const write=()=>{el.style.setProperty('--tx',s.x.value.toFixed(2)+'px');el.style.setProperty('--ty',s.y.value.toFixed(2)+'px')};const cfg={stiffness:320,damping:18,onUpdate:write};s={x:new Spring(0,cfg),y:new Spring(0,cfg)}}state.set(el,s);return s};
  root.addEventListener('pointermove',e=>{const card=e.target.closest?.('[data-m-card]');if(card){const r=card.getBoundingClientRect(),px=(e.clientX-r.left)/r.width,py=(e.clientY-r.top)/r.height;card.style.setProperty('--mx',(px*100).toFixed(1)+'%');card.style.setProperty('--my',(py*100).toFixed(1)+'%');const s=springsFor(card,'card');s.ry.to((px-.5)*8);s.rx.to((.5-py)*8);s.lift.to(-6);card.classList.add('is-hot')}const mg=e.target.closest?.('[data-m="magnet"]');if(mg){const r=mg.getBoundingClientRect(),s=springsFor(mg,'magnet');s.x.to(clamp((e.clientX-(r.left+r.width/2))*.25,-8,8));s.y.to(clamp((e.clientY-(r.top+r.height/2))*.25,-8,8))}},{signal,passive:true});
  root.addEventListener('pointerout',e=>{const card=e.target.closest?.('[data-m-card]');if(card&&!card.contains(e.relatedTarget)){const s=state.get(card);card.classList.remove('is-hot');if(s){s.rx.to(0);s.ry.to(0);s.lift.to(0)}}const mg=e.target.closest?.('[data-m="magnet"]');if(mg&&!mg.contains(e.relatedTarget)){const s=state.get(mg);if(s){s.x.to(0);s.y.to(0)}}},{signal});
 }
 function setFocus(on,scope=document.querySelector('.m-script')){html.classList.toggle('m-focus',on);if(!on||!scope)return;const mark=()=>{const a=getSelection()?.anchorNode,p=(a?.nodeType===3?a.parentElement:a)?.closest?.('.m-para');scope.querySelectorAll('.m-para.is-current').forEach(n=>n!==p&&n.classList.remove('is-current'));p?.classList.add('is-current')};document.addEventListener('selectionchange',mark,{signal});mark()}
 const navigate=fn=>document.startViewTransition?document.startViewTransition(fn):fn();
 scan();return{scan,navigate,setFocus,destroy(){ac.abort();io.disconnect();cancelAnimationFrame(raf);stopAllSprings();timers.forEach(clearTimeout);timers.clear();cleanups.splice(0).forEach(f=>f());html.classList.remove('m-on','m-focus')}};
}
