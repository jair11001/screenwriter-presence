// Shared rAF spring integrator. Retains velocity when targets change.
const active=new Set();let raf=0,last=0;
function frame(now){const dt=Math.min(.032,(now-last)/1000);last=now;for(const s of active){s.step(dt);if(s.rest)active.delete(s)}raf=active.size?requestAnimationFrame(frame):0}
export class Spring{
 constructor(value=0,{stiffness=170,damping=22,mass=1,precision=.002,onUpdate}={}){Object.assign(this,{value,target:value,velocity:0,stiffness,damping,mass,precision,onUpdate,rest:true})}
 to(target){this.target=target;if(!this.rest)return;this.rest=false;active.add(this);if(!raf){last=performance.now();raf=requestAnimationFrame(frame)}}
 set(value){this.value=this.target=value;this.velocity=0;this.rest=true;active.delete(this);this.onUpdate?.(value)}
 step(dt){const n=Math.max(1,Math.ceil(dt/.004)),h=dt/n;for(let i=0;i<n;i++){const a=(-this.stiffness*(this.value-this.target)-this.damping*this.velocity)/this.mass;this.velocity+=a*h;this.value+=this.velocity*h}if(Math.abs(this.velocity)<this.precision&&Math.abs(this.value-this.target)<this.precision){this.value=this.target;this.velocity=0;this.rest=true}this.onUpdate?.(this.value)}
}
export function stopAllSprings(){active.clear();cancelAnimationFrame(raf);raf=0}
