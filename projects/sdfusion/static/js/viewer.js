'use strict';
const $ = s => document.querySelector(s);
const all = s => Array.from(document.querySelectorAll(s));
const cache = new Map(), pending = new Map();
const startAz = .625, startEl = .31;
let live = true;
const motion = $('#motion');
function motionState(){
  motion.textContent = live ? 'Ⅱ Pause' : '▷ Play';
  motion.setAttribute('aria-label',live ? 'Pause rotation' : 'Play rotation');
}
motionState();
motion.onclick = () => {live = !live; motionState()};
$('#cross').oninput = e => {
  $('#field').src='static/images/slice'+e.target.value+'.png';
  $('#position').textContent='Slice '+(+e.target.value+1)+' of 64';
};

// Packed triangle arrays load from local scripts so file:// and GitHub Pages work alike.
window.meshSource = (id,input) => {
  pending.get(id)?.(input);
};
function load(id){
  if(cache.has(id))return cache.get(id);
  const task = new Promise((ok,fail)=>{
    const script=document.createElement('script');
    pending.set(id,ok);
    script.src='static/meshes/'+id+'.js';
    script.onerror=()=>fail(new Error('Missing mesh '+id));
    script.onload=()=>script.remove();
    document.head.append(script);
  }).then(async str=>{
    const compressed=Uint8Array.from(atob(str),ch=>ch.charCodeAt(0));
    const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
    const bytes=await new Response(stream).arrayBuffer();
    const n=new DataView(bytes).getUint32(0,true);
    const p=new Float32Array(bytes,4,3*n), f=new Uint16Array(bytes,4+12*n);
    const normals=new Float32Array(3*n);
    const lo=[1,1,1],hi=[-1,-1,-1];
    for(let i=0;i<p.length;i++){
      const k=i%3; lo[k]=Math.min(lo[k],p[i]); hi[k]=Math.max(hi[k],p[i]);
    }
    for(let i=0;i<f.length;i+=3){
      const a=3*f[i],b=3*f[i+1],c=3*f[i+2];
      const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
      const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
      for(const j of [a,b,c]){
        normals[j]+=y*w-z*v; normals[j+1]+=z*u-x*w; normals[j+2]+=x*v-y*u;
      }
    }
    for(let i=0;i<p.length;i+=3){
      const len=Math.hypot(normals[i],normals[i+1],normals[i+2])||1;
      for(let k=0;k<3;k++){
        p[i+k]-=(hi[k]+lo[k])*.5;
        normals[i+k]/=len;
      }
    }
    return {p,f,normals};
  }).finally(()=>pending.delete(id));
  cache.set(id,task);
  return task;
}
function gpu(canvas,gl){
  const program=gl.createProgram();
  function shader(type,src){
    const s=gl.createShader(type); gl.shaderSource(s,src); gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);
  }
  shader(gl.VERTEX_SHADER,`
    attribute vec3 pos, n;
    uniform mat3 rot;
    uniform float scale;
    varying vec3 normal;
    void main(){
      vec3 p=rot*pos;
      gl_Position=vec4(p.xy*scale,-p.z,1.);
      normal=rot*n;
    }`);
  shader(gl.FRAGMENT_SHADER,`
    precision mediump float;
    varying vec3 normal;
    void main(){
      vec3 n=normalize(normal);
      if(n.z<0.) n=-n;
      float key=max(0.,dot(n,normalize(vec3(-.52,.76,.45))));
      float light=.26+.57*key+.12*n.z+.085*n.y;
      vec3 base=mix(vec3(.055,.12,.22),vec3(.70,.84,.965),light);
      float rim=pow(1.-clamp(n.z,0.,1.),3.);
      gl_FragColor=vec4(base+.085*rim,1.);
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
  const attributes=['pos','n'].map(name=>{
    const buf=gl.createBuffer(),a=gl.getAttribLocation(program,name);
    gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,3,gl.FLOAT,false,0,0);
    return buf;
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  const rot=gl.getUniformLocation(program,'rot'),scale=gl.getUniformLocation(program,'scale');
  let last;
  return (data,m,size)=>{
    if(last!==data){
      attributes.forEach((b,i)=>{
        gl.bindBuffer(gl.ARRAY_BUFFER,b);
        gl.bufferData(gl.ARRAY_BUFFER,i?data.normals:data.p,gl.STATIC_DRAW);
      });
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data.f,gl.STATIC_DRAW);last=data;
    }
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix3fv(rot,false,m);gl.uniform1f(scale,size);
    gl.drawElements(gl.TRIANGLES,data.f.length,gl.UNSIGNED_SHORT,0);
  };
}
// Barycentric depth buffer for browsers without hardware acceleration.
function software(canvas){
  const ctx=canvas.getContext('2d');
  let image,zbuf,proj;
  return ({p,f,normals:n},m,scale)=>{
    const w=canvas.width,h=w/2;
    if(!image||image.width!==w){ image=ctx.createImageData(w,w);zbuf=new Float32Array(w*w) }
    if(!proj||proj.length<p.length*4/3)proj=new Float32Array(p.length*4/3);
    const pix=image.data;
    pix.fill(0);zbuf.fill(-10);
    for(let j=0,k=0;j<p.length;j+=3,k+=4){
      const x=p[j],y=p[j+1],z=p[j+2],nx=n[j],ny=n[j+1],nz=n[j+2];
      proj[k]=h*(1+scale*(m[0]*x+m[3]*y+m[6]*z));
      proj[k+1]=h*(1-scale*(m[1]*x+m[4]*y+m[7]*z));
      proj[k+2]=m[2]*x+m[5]*y+m[8]*z;
      const a=m[0]*nx+m[3]*ny+m[6]*nz,b=m[1]*nx+m[4]*ny+m[7]*nz,c=m[2]*nx+m[5]*ny+m[8]*nz,sign=c<0?-1:1;
      proj[k+3]=.26+.57*Math.max(0,sign*(-.51*a+.74*b+.44*c))+.12*Math.abs(c)+.085*sign*b;
    }
    for(let i=0;i<f.length;i+=3){
      const a=f[i]*4,b=f[i+1]*4,c=f[i+2]*4,ax=proj[a],ay=proj[a+1],bx=proj[b],by=proj[b+1],cx=proj[c],cy=proj[c+1];
      const d=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
      if(Math.abs(d)<1e-7)continue;
      const l=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),r=Math.min(w-1,Math.max(ax,bx,cx));
      const top=Math.max(0,Math.ceil(Math.min(ay,by,cy))),bottom=Math.min(w-1,Math.max(ay,by,cy));
      for(let y=top;y<=bottom;y++)for(let x=l;x<=r;x++){
        const u=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/d,v=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/d,t=1-u-v;
        if(u<0||v<0||t<0)continue;
        const z=u*proj[a+2]+v*proj[b+2]+t*proj[c+2],idx=y*w+x;
        if(z<=zbuf[idx])continue;
        zbuf[idx]=z;
        const br=u*proj[a+3]+v*proj[b+3]+t*proj[c+3],k=idx*4;
        pix[k]=14+164*br;pix[k+1]=31+184*br;pix[k+2]=56+190*br;pix[k+3]=255;
      }
    }
    ctx.putImageData(image,0,0);
  };
}
function scene(canvas){
  const gl=canvas.getContext('webgl',{antialias:true,alpha:true,preserveDrawingBuffer:true});
  const render=gl?gpu(canvas,gl):software(canvas);
  const view={az:startAz,el:startEl,zoom:1,canvas,gl,visible:false};
  new IntersectionObserver(([e])=>{view.visible=e.isIntersecting;if(view.visible)view.draw()}).observe(canvas);
  new ResizeObserver(()=>view.draw()).observe(canvas);
  view.draw=()=>{
    if(!view.data)return;
    const w=Math.max(1,Math.round(canvas.clientWidth*(gl?Math.min(2.5,Math.max(1.7,devicePixelRatio)):1.45)));
    if(canvas.width!==w){canvas.width=w;canvas.height=w}
    const s=Math.sin(view.az),c=Math.cos(view.az),v=Math.sin(view.el),u=Math.cos(view.el);
    render(view.data,[c,-s*v,s*u,0,u,v,-s,-c*v,c*u],1.78*view.zoom);
  };
  view.set=async id=>{
    view.id=id;view.data=null;
    const poster=canvas.previousElementSibling;
    poster.src='static/images/'+id+'.webp';poster.hidden=false;poster.style.visibility='visible';
    canvas.style.opacity=0;
    try{
      const data=await load(id);
      if(view.id!==id)return;
      view.data=data; view.draw();canvas.style.opacity=1;poster.style.visibility='hidden';
    }catch(e){
      console.warn('Mesh preview unavailable',e);
      if(canvas.id==='mesh')$('#info').textContent='Static preview only. Use a current browser for 3D controls.';
    }
  };
  return view;
}

const chairs=all('#lineup a').map(a=>{
  const v=scene(a.querySelector('canvas'));v.set(a.dataset.model);return v;
});
const main=scene($('#mesh'));
let page=1,selected='b28',spin=false,drag=null;
const count=Object.keys(samples).length;
const key=i=>'b'+String(i).padStart(2,'0');
const num=id=>Number(id.slice(1));
const label=id=>'Sample '+String(num(id)).padStart(4,'0');
function thumbnails(){
  const size=count,offset=page*16;
  $('#subset').textContent='IDs '+String(offset).padStart(4,'0')+'–'+String(Math.min(size,offset+16)-1).padStart(4,'0')+' · '+size+' total';
  $('#thumbs').replaceChildren();
  $('#back').parentElement.hidden=size<=16;
  for(let i=offset;i<Math.min(size,offset+16);i++){
    const id=key(i);
    const b=document.createElement('button');
    b.dataset.id=id;b.setAttribute('aria-label',label(id));b.setAttribute('aria-pressed',id===selected);
    b.innerHTML='<img loading="lazy" src="static/images/'+id+'.webp" alt="">'+label(id).slice(-4);
    b.onclick=()=>choose(id); $('#thumbs').append(b);
  }
}
function flip(inc){
  const n=Math.ceil(count/16);page=(page+inc+n)%n;thumbnails();
}
function rotate(yes){
  spin=yes;$('#spin').textContent=spin?'Pause':'Rotate';$('#spin').setAttribute('aria-pressed',spin);
}
function reset(){rotate(false);main.az=startAz;main.el=startEl;main.zoom=1;main.draw()}
function choose(id){
  const redraw=page!==Math.floor(num(id)/16)||!$('#thumbs').childElementCount;
  selected=id;page=Math.floor(num(id)/16);
  if(redraw)thumbnails();
  else for(const b of all('#thumbs button'))b.setAttribute('aria-pressed',b.dataset.id===id);
  $('#label').textContent=label(id);
  const [parts,area,,faces]=samples[id];
  $('#info').textContent=faces.toLocaleString('en-US')+' faces · '+parts+' component'+(parts===1?'':'s')+' · '+area.toFixed(2)+'% in largest';
  main.set(id);reset();
}
for(const a of all('[data-model]'))a.onclick=()=>choose(a.dataset.model);
$('#forward').onclick=()=>flip(1);
$('#back').onclick=()=>flip(-1);
function step(d){choose(key((num(selected)+count+d)%count))}
$('#next').onclick=()=>step(1);
$('#previous').onclick=()=>step(-1);
$('#spin').onclick=()=>rotate(!spin);
$('#reset').onclick=reset;
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
function zoom(f){main.zoom=clamp(main.zoom*f,.58,3.6);main.draw()}
$('#plus').onclick=()=>zoom(1.18);
$('#minus').onclick=()=>zoom(1/1.18);
const mesh=$('#mesh');
mesh.onpointerdown=e=>{
  if(!e.isPrimary)return;
  rotate(false);mesh.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,az:main.az,el:main.el};
};
mesh.onpointermove=e=>{
  if(!drag||!e.isPrimary)return;
  main.az=drag.az-(e.clientX-drag.x)*.014;
  main.el=clamp(drag.el+(e.clientY-drag.y)*.012,-1.56,1.56);
  main.draw();
};
mesh.onlostpointercapture=()=>{drag=null};
mesh.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','Home'].includes(e.key))return;
  e.preventDefault();rotate(false);
  if(e.key==='Home')return reset();
  if(e.key.length===1)return zoom(e.key==='-'?1/1.18:1.18);
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')main.az+=e.key==='ArrowLeft'?.18:-.18;
  else main.el=clamp(main.el+(e.key==='ArrowUp'?-.14:.14),-1.56,1.56);
  main.draw();
};
mesh.addEventListener('wheel',e=>{
  if(document.activeElement!==mesh||e.ctrlKey)return;
  e.preventDefault();zoom(Math.exp(-e.deltaY*.0015));
},{passive:false});
choose(selected);
let then=0,phase=startAz;
function tick(now){
  const elapsed=now-then;
  if(elapsed>=(chairs[0].gl?32:68)){
    const dt=Math.min(.1,elapsed*.001);then=now;
    if(live&&chairs.some(v=>v.visible)){
      phase+=dt*.49;
      for(const v of chairs){v.az=phase;if(v.visible)v.draw()}
    }
    if(spin&&main.visible){main.az+=dt*.58;main.draw()}
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
