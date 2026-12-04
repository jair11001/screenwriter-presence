// Lazy WebGL atmosphere. Gracefully falls back to the stage CSS gradient.
const VERT='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAG=`precision mediump float;uniform vec2 uRes;uniform float uTime;uniform vec2 uMouse;uniform vec4 uRip[4];
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p*=2.;a*=.5;}return v;}
void main(){float asp=uRes.x/uRes.y;vec2 uv=gl_FragCoord.xy/uRes;vec2 p=vec2(uv.x*asp,uv.y);float t=uTime*.04;float f=fbm(p*2.2+vec2(t,-t*.7)+fbm(p*3.+t)*.6);vec3 col=vec3(.055,.078,.063)+vec3(.03,.04,.035)*f;vec2 m=vec2(uMouse.x/uRes.x*asp,uMouse.y/uRes.y);float d=distance(p,m);col+=vec3(.91,.77,.54)*exp(-d*d*5.5)*(.10+.12*f);for(int i=0;i<4;i++){vec4 r=uRip[i];if(r.w>.5){float age=uTime-r.z;vec2 rp=vec2(r.x/uRes.x*asp,r.y/uRes.y);float ring=smoothstep(.04,0.,abs(distance(p,rp)-age*.35))*exp(-age*1.6);col+=vec3(.91,.77,.54)*ring*(.35+.4*n(p*30.));}}col*=.55+.45*smoothstep(1.1,.2,distance(uv,vec2(.5)));col+=(h(gl_FragCoord.xy+uTime)-.5)*.03;gl_FragColor=vec4(col,1.);}`;
export function initSmoke(canvas,{maxDpr=1.75}={}){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return null;
 const gl=canvas.getContext('webgl',{antialias:false,alpha:false,powerPreference:'low-power'});if(!gl)return null;
 const compile=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);return gl.getShaderParameter(s,gl.COMPILE_STATUS)?s:null};
 const vs=compile(gl.VERTEX_SHADER,VERT),fs=compile(gl.FRAGMENT_SHADER,FRAG);if(!vs||!fs)return null;
 const prog=gl.createProgram();gl.attachShader(prog,vs);gl.attachShader(prog,fs);gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))return null;gl.useProgram(prog);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const loc=gl.getAttribLocation(prog,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
 const U={res:gl.getUniformLocation(prog,'uRes'),time:gl.getUniformLocation(prog,'uTime'),mouse:gl.getUniformLocation(prog,'uMouse'),rip:gl.getUniformLocation(prog,'uRip[0]')};
 const ac=new AbortController(),host=canvas.parentElement||canvas,rips=new Float32Array(16);let slot=0,w=1,h=1,dpr=1,raf=0,visible=true,dead=false;const t0=performance.now(),mouse={x:0,y:0,tx:0,ty:0};
 const resize=()=>{dpr=Math.min(devicePixelRatio||1,maxDpr);w=Math.max(1,Math.round(canvas.clientWidth*dpr));h=Math.max(1,Math.round(canvas.clientHeight*dpr));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}gl.viewport(0,0,w,h);mouse.x=mouse.tx=w*.4;mouse.y=mouse.ty=h*.6};
 const local=e=>{const r=canvas.getBoundingClientRect();return[(e.clientX-r.left)*dpr,(r.bottom-e.clientY)*dpr]};
 const ripple=(x,y)=>{const i=slot++%4*4;rips.set([x,y,(performance.now()-t0)/1000,1],i)};
 const draw=now=>{const t=(now-t0)/1000;mouse.x+=(mouse.tx-mouse.x)*.07;mouse.y+=(mouse.ty-mouse.y)*.07;for(let i=0;i<16;i+=4)if(rips[i+3]&&t-rips[i+2]>4)rips[i+3]=0;gl.uniform2f(U.res,w,h);gl.uniform1f(U.time,t);gl.uniform2f(U.mouse,mouse.x,mouse.y);gl.uniform4fv(U.rip,rips);gl.drawArrays(gl.TRIANGLES,0,3);raf=requestAnimationFrame(draw)};
 const sync=()=>{const run=visible&&!document.hidden&&!dead;if(run&&!raf)raf=requestAnimationFrame(draw);if(!run&&raf){cancelAnimationFrame(raf);raf=0}};
 const ro=new ResizeObserver(resize);ro.observe(canvas);const io=new IntersectionObserver(([e])=>{visible=e.isIntersecting;sync()});io.observe(canvas);
 document.addEventListener('visibilitychange',sync,{signal:ac.signal});
 host.addEventListener('pointermove',e=>{[mouse.tx,mouse.ty]=local(e)},{signal:ac.signal,passive:true});
 host.addEventListener('pointerdown',e=>ripple(...local(e)),{signal:ac.signal,passive:true});
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();dead=true;sync()},{signal:ac.signal});
 resize();sync();return{destroy(){ac.abort();ro.disconnect();io.disconnect();cancelAnimationFrame(raf);raf=0;dead=true;gl.getExtension('WEBGL_lose_context')?.loseContext()}};
}
