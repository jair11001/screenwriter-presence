// Login-success title card. Always removes its overlay, including failure/skip.
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;const EASE='cubic-bezier(.65,0,.35,1)';
export async function titleCard({text='第一场',sub='',hold=700}={},whileCovered=async()=>{}){
 if(reduced()){await whileCovered();return}
 const el=document.createElement('div');el.className='m-titlecard';el.setAttribute('aria-hidden','true');
 const big=Object.assign(document.createElement('div'),{className:'m-tc-text',textContent:text}),small=Object.assign(document.createElement('div'),{className:'m-tc-sub',textContent:sub});el.append(big,small);document.body.appendChild(el);
 let skip=()=>{};const holdWait=new Promise(res=>{const t=setTimeout(res,hold);skip=()=>{clearTimeout(t);res()}});
 el.addEventListener('click',()=>skip());const onKey=e=>{if(e.key==='Escape')skip()};document.addEventListener('keydown',onKey);
 try{await el.animate([{opacity:0},{opacity:1}],{duration:320,easing:EASE,fill:'forwards'}).finished;const ink=[{opacity:0,filter:'blur(14px)',transform:'translateY(.3em)'},{opacity:1,filter:'blur(0)',transform:'none'}];big.animate(ink,{duration:800,easing:'cubic-bezier(.16,1,.3,1)',fill:'forwards'});small.animate(ink,{duration:800,delay:260,easing:'cubic-bezier(.16,1,.3,1)',fill:'forwards'});await Promise.all([whileCovered(),holdWait]);await el.animate([{opacity:1},{opacity:0}],{duration:520,easing:EASE,fill:'forwards'}).finished}
 finally{document.removeEventListener('keydown',onKey);el.remove()}
}
